/* Form sync actions — the workbook script's signed door, and the Admin › Form Sync page's
 * actions. The planner, the recency rule and the queue live in netlify/lib/formsync.mjs;
 * this file only wires them to the router and to the three effects that belong to other
 * modules (account creation through the roster import, a merge, an invitation), so those
 * modules' own rules and refusals govern them unchanged. */
import crypto from "node:crypto";
import { sql } from "../lib/db.mjs";
import { verifyFormSyncCall, formSyncSigned } from "../lib/form-sync-service.mjs";
import { cleanMark, markClean } from "../lib/quiet.mjs";
import { SETUP_NOT_OPEN } from "../lib/setup.mjs";
import { centreDisabled } from "../lib/centre-service.mjs";
import { FIELDS } from "../lib/fields.mjs";
import { csvCell } from "../lib/csv.mjs";
import {
  stageEvents, planSync, applyPlan, runAuto, listQueue, resolveQueueItem, syncStatus,
  syncSettings, saveSyncSettings,
} from "../lib/formsync.mjs";
import { peopleRoutes } from "./people.mjs";
import { inviteRoutes } from "./invites.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { syncOff } from "../lib/sync-off.mjs";

const ok = (extra) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });
/* This module's sentences are server text (netlify/lib/srvtext.mjs): a wording saved in the overrides
   document wins over the built-in as written, placeholders or not. Wired by the editability fix of
   3 December 2026 — until then this module's fmt ignored its key, so its ten sentences stood in the
   copy sheet with no editing path behind them. Unprimed, fmtSrv answers with the built-in — the same
   words the key-ignoring fmt here always produced. One sentence changes its answer by being wired,
   deliberately: MSG.merged's {address} now substitutes, as the sentence was written to do and the
   old fmt never did. */
const fmt = fmtSrv;
const MSG = {
  refused: () => fmt("srv:formsync:refused", "Unable to Sync. That delivery was refused."),
  badBatch: () => fmt("srv:formsync:bad-batch", "Unable to Sync. That batch could not be read."),
  stale: () => fmt("srv:formsync:stale", "Unable to Apply. A record changed after the preview. Run the sync again."),
  gone: () => fmt("srv:formsync:gone", "Unable to Apply. That preview is no longer there. Run the sync again."),
  settings: () => fmt("srv:formsync:settings", "Unable to Save. The settings changed. Reload and save again."),
  queueGone: () => fmt("srv:formsync:queue-gone", "That item is no longer open."),
  merged: (into) => fmt("srv:formsync:merged", "Unable to Resolve. That account was merged into {address}. Dismiss this item and run the preview again; the question is asked against the surviving record.", { address: into }),
  noAccount: () => fmt("srv:formsync:no-account", "Unable to Resolve. That account no longer exists. Dismiss this item."),
  badChoice: () => fmt("srv:formsync:bad-choice", "Unable to Resolve. That choice is not one this item offers."),
  badValue: () => fmt("srv:formsync:bad-value", "Unable to Save. That value is not one the field accepts."),
  off: () => fmt("srv:formsync:off", "Unable to Run. The form sync is off. It was turned off on 10 December 2026 and stays off until it is turned back on in the site's code."),
};

const LABEL = new Map(FIELDS.map((f) => [f.key, f.label]));

/* Account creation goes through the roster import's create-only path — the same door the
 * onboarding string's importer uses — so the duplicate guard, the field rules and the
 * welcome email's review queue are the import's own, not a second copy of them. Success is
 * read off the roster itself: the account is there, or it is not. */
async function createAccount(session, acct) {
  /* CF-38 backstop — an address already held as somebody's alias is never the import's to
   * create under: adminAddAlias refuses the same collision in the other direction. The
   * planner resolves aliases before it ever proposes a create; this covers an alias added
   * between the preview and the apply. */
  const alias = await sql`SELECT username FROM person_alias WHERE alias = ${acct.email}`;
  if (alias.length) {
    return { ok: false, error: `That address already signs in to ${alias[0].username} — it is that account's second address, so no new account is made.` };
  }
  const mapped = acct.mapped || {};
  const keys = Object.keys(mapped).filter((k) => LABEL.has(k) && k !== "username");
  const header = ["Email", ...keys.map((k) => LABEL.get(k))];
  const row = [acct.email, ...keys.map((k) => mapped[k])];
  const csv = header.map(csvCell).join(",") + "\n" + row.map(csvCell).join(",");
  const r = await peopleRoutes.adminImportPeople.run({ body: { csv, createOnly: true, apply: true, only: [acct.email] }, session });
  const made = (await sql`SELECT 1 FROM people WHERE username = ${acct.email}`).length > 0;
  if (made) return { ok: true };
  const problems = (r && (r.problems || (r.rows && r.rows[0] && r.rows[0].problems))) || [];
  return { ok: false, error: (Array.isArray(problems) && problems[0]) || (r && r.error) || "The import refused the row." };
}

const effects = {
  createAccount,
  mergePeople: (session, keep, absorb) => peopleRoutes.adminMergePeople.run({ body: { keep, absorb }, session }),
  createInvite: (session, body) => inviteRoutes.adminInviteCreate.run({ body, session }),
  cancelInvite: (session, id) => inviteRoutes.adminInviteAct.run({ body: { id, act: "cancel" }, session }),
};

/* The plan as the page may see it: the same groups the preview shows, with the queue items
 * the apply would file. Internal snapshots stay server-side. */
function planForClient(plan) {
  return { id: plan.id, mode: plan.mode, settings: plan.settings, createdAt: plan.createdAt,
    accounts: plan.accounts, fills: plan.fills, proposals: plan.proposals,
    queueItems: (plan.queueItems || []).map((i) => ({ kind: i.kind, email: i.email, username: i.username, payload: i.payload })),
    held: plan.held,
    counts: { accounts: plan.accounts.length, fills: plan.fills.length, proposals: plan.proposals.length,
      queue: plan.queueItems.length, held: plan.held.length } };
}

/* ---------------- the script's door, answered quietly when there is nothing to do ----------------
 * CONNECT-HARDENING, 9 December 2026 — the fifth caller under the quiet rules
 * (netlify/lib/quiet.mjs), closing the last timer route that could reach the database
 * with no Blobs answer in between (CONNECT-AWAKE-INVESTIGATION-2026-12-09 §4).
 *
 * The proof: this door's key is a signature over the request's headers and exact body
 * (netlify/lib/form-sync-service.mjs), and formSyncSigned checks it without the
 * database and without spending the nonce — the router hands the quiet function the
 * request and its raw text for exactly this. A call whose signature does not prove,
 * like a call with no batch, is never answered from a note.
 *
 * The note is keyed by the batch itself — the signing key's id and a hash of the batch
 * exactly as sent — the policySyncFromDoc discipline: a note can only ever repeat the
 * answer for the very batch that earned it. A changed answer inside a familiar event,
 * or a different batch altogether, has no note and reads live.
 *
 * A run leaves the note only when it can prove the automated run would have done
 * nothing: the batch staged nothing new (stageEvents asks first, so a re-delivery
 * writes nothing), and formSyncIdle() finds none of the planner's three inputs
 * waiting. Any write anywhere in the site spoils the note by the quiet layer's own
 * rule, so a note can never outlive a change to anything the planner reads; a change
 * made straight in SQL is picked up at the 09:00 Madison boundary, as with every note.
 * One consequence, stated plainly: a push answered from a note, and a push settled as
 * a no-op, file no form_sync_runs row — the runs list on the Admin › Form Sync page
 * names the pushes that planned or applied something, and the script's own log keeps
 * every push. */
const normEmail = (v) => String(v || "").trim().toLowerCase();
const isEmail = (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);

/* The batch as a note key: object keys sorted, so two sendings of one batch — the
 * script's retries send the same body — hash alike however the JSON was spaced. */
function stableJson(v) {
  if (Array.isArray(v)) return "[" + v.map(stableJson).join(",") + "]";
  if (v && typeof v === "object") {
    return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + stableJson(v[k])).join(",") + "}";
  }
  return JSON.stringify(v) ?? "null";
}
const batchKey = (keyId, events) =>
  String(keyId) + "|" + crypto.createHash("sha256").update(stableJson(events), "utf8").digest("hex");

/* Would the automated run find anything at all? The planner's three inputs, asked as
 * existence questions (netlify/lib/formsync.mjs › planSync, materialiseWebsiteApplications,
 * planAcceptedOrphans): events waiting to be planned; website submissions not yet
 * materialised as events; and an accepted application with no account and no open
 * invitation, which the standing sweep files as a question on every plan. The sweep's
 * question is asked WITHOUT the open-item exception fileQueueItems keeps: an apply
 * holding that question still turns the application's event over to "queued", so a
 * plan with one in it is not the no-op the note describes, and the push reads live. */
async function formSyncIdle() {
  if ((await sql`SELECT 1 FROM form_sync_events WHERE status IN ('staged', 'planned') LIMIT 1`).length) return false;
  if ((await sql`SELECT 1 FROM public_form_submissions s
                  WHERE s.form IN ('staff-application', 'volunteer-application')
                    AND NOT EXISTS (SELECT 1 FROM form_sync_events e
                                     WHERE e.source_event_id = 'connect:form:' || s.ref) LIMIT 1`).length) return false;
  const orphans = await sql`SELECT s.answers FROM hiring_application_state st
                              JOIN public_form_submissions s ON s.ref = st.ref
                             WHERE st.decision = 'accepted' AND st.account_username IS NULL`;
  for (const sub of orphans) {
    const email = normEmail((sub.answers || {}).email);
    if (!isEmail(email)) continue;
    if ((await sql`SELECT 1 FROM people WHERE username = ${email} LIMIT 1`).length) continue;
    if ((await sql`SELECT 1 FROM account_invites WHERE lower(username) = ${email}
                     AND state IN ('sent', 'held') LIMIT 1`).length) continue;
    return false;
  }
  return true;
}

export const formSyncRoutes = {
  /* ---------------- the script's door ----------------
   * { events: [ … ] } — staged, then (when the settings allow) planned and applied in
   * automated mode. The reply carries each event's fate, as SPILL's readiness endpoint
   * answers its script: stored new / already, then what the run did with the batch. */
  formSyncPush: {
    tier: "public",
    /* The note described above: the signature proved without the database, and the
     * noted reply for this very batch, while nothing has written since it was left. */
    async quiet({ body, req, rawBody, deploy, token }) {
      if (!body || !Array.isArray(body.events) || !req || rawBody == null) return null;
      const signed = formSyncSigned(req, rawBody);
      if (!signed) return null;
      /* OFF (sync-off.mjs, 10 December 2026): a proven push is answered the refusal
       * here — after its signature, so this door still answers nothing it cannot
       * prove is its caller's, and before any note is read, so an off sync's push
       * costs no database call of any kind. The workbook reads every refusal the
       * same way: it keeps its rows. */
      if (syncOff("form")) return no(MSG.refused());
      const mark = await cleanMark("form-sync", batchKey(signed.keyId, body.events), deploy, token);
      if (!mark || !mark.reply) return null;
      return ok(mark.reply);
    },
    async run({ body, req, rawBody, quiet }) {
      /* OFF (sync-off.mjs): first, before the nonce is spent — spending it is a
       * database write, and a sync that is off makes none. An unverified caller
       * gets the same refusal it has always had, so the order tells it nothing. */
      if (syncOff("form")) return no(MSG.refused());
      const keyId = await verifyFormSyncCall(req, rawBody);
      if (!keyId) return no(MSG.refused());
      /* CENTRE DISABLE (Phase 5 fix round): a signed door like the others —
       * gated here, after the key check, so an unverified caller still gets
       * this door's own refusal and only a verified one learns the instance
       * is centre-disabled, in the doors' closed-instance shape. */
      if (await centreDisabled()) return { ok: false, error: fmt("srv:setup:not-open", SETUP_NOT_OPEN), setup: true };
      if (!body || !Array.isArray(body.events)) return no(MSG.badBatch());
      const staged = await stageEvents(body.events);
      /* Nothing new staged, and nothing waiting for the planner: the automated run
       * would plan an empty plan and apply zero of everything — the full path's own
       * answer, given without its bookkeeping writes (the plan it keeps, the runs row
       * it files), which are what would spoil the note this run leaves. */
      if (quiet && quiet.token !== undefined
          && staged.every((s) => s.stored !== "new")
          && (await formSyncIdle())) {
        const reply = { staged, run: { fills: 0, filed: 0, held: 0 } };
        await markClean("form-sync", batchKey(keyId, body.events), quiet.token, quiet.deploy, { reply });
        return ok(reply);
      }
      /* The automated run always plans — that is what files the queue — and applies its
       * fills only when the setting allows (runAuto reads it). */
      const run = await runAuto({ effects });
      const applied = run && run.applied && run.applied.ok ? run.applied.results : null;
      return ok({ staged, run: applied ? { fills: applied.fills, filed: applied.filed, held: applied.held } : null });
    },
  },

  /* ---------------- the page ---------------- */
  adminFormSyncStatus: {
    tier: "admin",
    async run() { return ok(await syncStatus()); },
  },
  adminFormSyncPreview: {
    tier: "admin",
    async run() {
      /* OFF (sync-off.mjs): the pane's Run Sync is the sync running by hand, and a
       * sync that is off does not run by hand either. The queue desk below stays
       * open — what already arrived can still be read and resolved by a person. */
      if (syncOff("form")) return no(MSG.off());
      const plan = await planSync({ mode: "manual" });
      return ok({ plan: planForClient(plan) });
    },
  },
  adminFormSyncApply: {
    tier: "admin",
    async run({ body, session }) {
      if (syncOff("form")) return no(MSG.off());
      const r = await applyPlan({ planId: String((body || {}).planId || ""), session,
        fills: !body || body.fills !== false,
        proposalIds: body && Array.isArray(body.proposalIds) ? body.proposalIds.map(String) : [],
        createAccountEmails: body && Array.isArray(body.createAccountEmails) ? body.createAccountEmails.map(String) : [],
        effects });
      if (!r.ok) return no(r.error === "stale" ? MSG.stale() : MSG.gone());
      return ok({ results: r.results, _log: { summary: `form sync apply: ${r.results.fills} fill(s), ${r.results.proposals} change(s), ${r.results.accounts.length} account(s), ${r.results.filed} queued` } });
    },
  },
  adminFormSyncQueue: {
    tier: "admin",
    async run({ body }) {
      const status = body && body.status === "closed" ? "resolved" : "open";
      const items = await listQueue({ status: status === "resolved" ? "resolved" : "open" });
      if (status === "resolved") {
        const dismissed = await listQueue({ status: "dismissed" });
        return ok({ items: [...items, ...dismissed].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))) });
      }
      return ok({ items });
    },
  },
  adminFormSyncResolve: {
    tier: "admin",
    async run({ body, session }) {
      const b = body || {};
      const r = await resolveQueueItem({ id: String(b.id || ""), choice: String(b.choice || ""),
        session, extra: b.extra && typeof b.extra === "object" ? b.extra : {}, effects });
      if (!r.ok) {
        if (r.error === "gone") return no(MSG.queueGone());
        if (r.error === "merged") return no(MSG.merged(r.mergedInto || ""));
        if (r.error === "no-account") return no(MSG.noAccount());
        if (r.error === "stale") return no(MSG.stale());
        if (r.error === "invalid") return no(MSG.badValue());
        if (r.error === "unknown choice") return no(MSG.badChoice());
        return no(String(r.error || MSG.badChoice()));
      }
      return ok({ resolution: r.resolution, _log: { summary: `form sync queue: ${String(b.choice || "")}` } });
    },
  },
  adminFormSyncSettings: {
    tier: "admin",
    async run() { return ok({ settings: await syncSettings() }); },
  },
  adminFormSyncSaveSettings: {
    tier: "super",
    async run({ body, session }) {
      const b = body || {};
      const r = await saveSyncSettings({ titlesOnly: b.titlesOnly, autoApplyFills: b.autoApplyFills }, Number(b.expectedVersion));
      if (!r.ok) return no(MSG.settings());
      return ok({ settings: r.settings, _log: { target: "form_sync_settings",
        summary: `form sync settings: titles only ${r.settings.titlesOnly ? "on" : "off"}, automated fills ${r.settings.autoApplyFills ? "on" : "off"}` } });
    },
  },
};
