/* netlify/actions/policies.mjs — the Policy Index (POLICY-INDEX, 14 November 2026).

   The register of every policy that governs Badger Supports: our own (the
   Constitution, the Bylaws, Board Policies I–XXVII) and the external authorities
   that bind us. Design: POLICY-INDEX-DESIGN-2026-11-14.md. The shared rule set —
   validation, search, browse order, the spreadsheet plan — is
   netlify/lib/policies.mjs, so the page, the single-record editor and the bulk
   upload can never disagree about what an entry is.

   PERMISSIONS (his decisions, 14 November 2026). Every signed-in member may search,
   browse, read a policy's full text and see its update history. Super admins alone
   add and edit entries, mark reviews, run the spreadsheet round-trip, and configure
   the Google Doc sync. Bulk tools live with the index, here.

   WRITES AND THE RECORD. Every write returns `_log` with the entry as it stood, and
   the router writes it to the shared edits log. A change to an own policy's TEXT
   also writes a row to policy_revisions with the full before/after text: the edits
   log shape-redacts long strings by its own standing rule, so the revisions table
   is where the complete text record lives, and policyHistory serves both.

   DIRECT EDITING + SYNC (his direction, 14 November 2026, 22:07 CST; DIRECTION
   REVERSED by his ruling, 15 November 2026, 11:45 CST). Own policies' metadata is
   edited here; external entries are link-out only and their text fields are
   forced empty on save. The TEXT of an own entry that maps to a section of the
   governing Doc is edited in the Doc alone: policySave and the bulk apply refuse
   a body change for a mapped entry, and the Apps Script poller brings the Doc's
   text here. An own entry with no Doc section yet keeps its text editable here
   until it is mapped; a text change on one still leaves its revision.

   THE DOC IS THE MASTER (the same ruling). The poller posts Doc-side changes to
   policySyncFromDoc (the shared key is its credential), which applies them —
   the Doc wins, always — under the contract in netlify/lib/policies.mjs.
   Nothing in Connect sends policy text anywhere: the Connect → Doc writer, its
   queue and the two-way build's conflict machinery were retired by the ruling
   (migration 063). */

import {
  POLICY_FIELDS, POLICY_EDITOR_FIELDS, validatePolicy, shapePolicy, searchPolicies,
  sortForBrowse, nextIndexNo, nextReviewFor, nextTermFor, planImport, applyImport,
  policyTextHash, GOVERNING_DOC_ID,
} from "../lib/policies.mjs";
import crypto from "node:crypto";
import { sql, asMaintenance, asCheckIn } from "../lib/db.mjs";
import { markActivity, cleanMark, markClean, quietStore } from "../lib/quiet.mjs";
import { kvGet, kvSet, shortId } from "../lib/store.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { recordServiceWrite } from "../lib/editlog.mjs";
import { SETUP_NOT_OPEN } from "../lib/setup.mjs";
import { centreDisabled } from "../lib/centre-service.mjs";
import { syncOff } from "../lib/sync-off.mjs";

/* The Doc → Connect direction (POLICY-SYNC-TWO-WAY, 15 November 2026) writes in this
   name: policy_revisions.edited_by / the edits log's actor for a text that arrived
   from the governing Doc, so the update history reads "Google Doc" where a person's
   name would otherwise stand. */
const DOC_SYNC_ACTOR = "google-doc-sync";
const DOC_SYNC_NAME = "Google Doc";
import { VOL_SENDER, VOL_FROM_NAME } from "../lib/volcore.mjs";
import { MAIL_COLOR, MAIL_FONT, MAIL_SITE, mailEsc, mailShell } from "../lib/mailtpl.mjs";
import {
  polMechanismFor, polLibraryDate, polSysDate, polHistoryPrint, polEcfrDate, polFrHit,
  polPageHash, polVersionDate, polFetchText, polFetchJson,
  POLF_SYS_INDEX_URL, POLF_ECFR_VERSIONS, POLF_FR_URL,
} from "../lib/polfresh.mjs";

const ok = (x) => ({ ok: true, ...x });
const bad = (error) => ({ ok: false, error });

async function allRows() {
  const rows = await sql`SELECT * FROM policy_index ORDER BY id`;
  return rows.map(shapePolicy);
}

/* The member shape: no admin notes, no policy text (the list is a finding aid;
   the text travels with policyGet). */
function publicShape(e) {
  const { notes, body, ...rest } = e;
  return rest;
}

/* ---------- the sync configuration ---------- */

/* The one-row sync configuration. Since the direction reversal (15 November
   2026) only the shared KEY is read: it is the credential the Apps Script
   poller presents to policySyncMappings / policySyncFromDoc. The url column is
   the retired Connect → Doc writer's address — nothing reads it any more, and
   it is kept only so the row's shape (and the settings action's answer) does
   not change under the other readers of this table. */
async function syncConfig() {
  const rows = await sql`SELECT url, key FROM policy_sync_config WHERE id = 1`;
  return rows.length ? { url: rows[0].url || "", key: rows[0].key || "" } : { url: "", key: "" };
}

/* CF-35: the poller's key is compared the SPILL door's way — a timing-safe
   equality over the two keys' hashes (safeEqual in netlify/lib/spill-service.mjs
   compares hashes of the presented signature the same way) — and an unconfigured
   sync and a wrong key answer identically, so the door does not announce
   whether it is configured. */
const POL_SYNC_UNAVAILABLE = "policy sync is not available";
function polKeyOk(presented, configured) {
  if (!configured) return false;
  const a = crypto.createHash("sha256").update(String(presented || ""), "utf8").digest();
  const b = crypto.createHash("sha256").update(String(configured), "utf8").digest();
  return crypto.timingSafeEqual(a, b);
}

/* CONNECT-QUIET-HANDLER-BACKSTOP (8 December 2026): the two sync doors answer
   quietly too, under the same rules as the three timers (netlify/lib/quiet.mjs).
   Their credential is the shared key, and the key lives in the register — a
   quiet call cannot read it without waking the database it exists to spare.
   So the note store holds the key's HASH, never the key, under
   "keyhash/policy-sync", and a quiet call proves the caller's key against that
   hash with the same timing-safe comparison polKeyOk makes. The hash is
   re-seeded from the register row on every real run of either door and on
   every settings save, so it cannot drift from the register by more than the
   one call that re-seeds it; a save is what turns a rotated key, and the save
   re-seeds in the same run, so the old key stops answering from notes at the
   moment it stops being the key. A missing note, a failed read or an
   unconfigured sync proves nothing, and the call goes to the database exactly
   as before. */
const POL_KEYHASH_NOTE = "keyhash/policy-sync";
async function noteSyncKey(configured) {
  try {
    const store = await quietStore();
    if (!store) return;
    const hash = configured ? crypto.createHash("sha256").update(String(configured), "utf8").digest("hex") : "";
    await store.setJSON(POL_KEYHASH_NOTE, { hash });
  } catch { /* a note that cannot be written simply never answers */ }
}
async function syncKeyProven(presented) {
  try {
    if (!presented) return false;
    const store = await quietStore();
    if (!store) return false;
    const note = await store.get(POL_KEYHASH_NOTE, { type: "json" });
    if (!note || !note.hash) return false;
    const a = crypto.createHash("sha256").update(String(presented), "utf8").digest();
    const b = Buffer.from(String(note.hash), "hex");
    return b.length === a.length && crypto.timingSafeEqual(a, b);
  } catch { return false; }
}

/* One arrival's note key: the section it names and the text it carries, hashed
   the register's own way (policyTextHash), so two arrivals share a note
   exactly when the run below would call them the same arrival. */
function polArrivalKey(tab, anchor, text) {
  return crypto.createHash("sha256")
    .update(`${tab}\n${anchor}\n${policyTextHash(text)}`, "utf8").digest("hex");
}

/* CF-34: the own entry, if any, already holding a (tab, anchor) pair. */
async function polMapHolder(tab, anchor, exceptId) {
  if (!tab) return null;
  const rows = await sql`SELECT id, index_no, citation FROM policy_index
                         WHERE scope = 'own' AND doc_tab = ${tab} AND doc_anchor = ${anchor}
                           AND id <> ${Number(exceptId) || 0}`;
  return rows[0] || null;
}

async function actorName(session) {
  const rows = await sql`SELECT name FROM people WHERE username = ${session.u}`;
  return (rows[0] && rows[0].name) || session.u;
}

/* ---------- the freshness check (POLICY-FRESHNESS, 15 November 2026) ----------
   The monthly check on the external entries, from the research in
   EXTERNAL-POLICY-FRESHNESS-RESEARCH-2026-11-15.md and Nicholas's six rulings of
   15 November 2026 (10:35 CST): build the tiered checker; monthly; a detected newer
   version flags the entry and emails its owner; the page-only entries are watched for
   page changes too; page-only entries carry a termly human review on top.

   The mechanisms live in netlify/lib/polfresh.mjs. The run rides the mail sender's
   ordinary beats, the KnowledgeBase sweep's arrangement (netlify/actions/content.mjs):
   no new timer, no new service — polClaimable runs the beat at its head, polNextDue
   tells the sender's check when a quiet answer stops being true, and the settings row
   in kv holds the last run, the next due date and the pass in progress. One beat works
   a bounded slice of the register (a production function call is short, and the
   register is ~60 fetches), so a pass completes over several beats inside its month;
   the Index tools' Run check now works the same queue by hand.

   THE REGISTER IS NEVER REWRITTEN. The sweep records what a source said in
   policy_freshness and flags; a person reads the new version, updates the entry, and
   marks it reviewed — that act (or a save whose recorded version reaches the source's)
   confirms the seen state as the new baseline and clears the flag. A source that
   cannot be read or dated is 'unreachable' — Couldn't check, a first-class state,
   never silently Current.

   THE OWNER EMAIL. A flag queues one pol_alert per flagged entry to the entry's
   owner: the register's owner field resolved first against the people table (an owner
   who is a Connect member is emailed at their account address), then against the
   owner address book a super admin keeps in the Index tools (the external bodies —
   SSFC, the Office of Compliance — have no Connect account). An owner that resolves
   nowhere flags without an email, and the run summary names the entry. The email is a
   mail_outbox row like every other automatic kind: approved as queued, from
   directors@, handed to the sender only through polClaimable, so the bulk-send hold
   counts it with everything else about to go out. */

const POLF_KEY = "policy_freshness";
const POLF_EVERY_MS = 30 * 24 * 60 * 60 * 1000;   /* monthly */
const POLF_BEAT_MS = 6500;
const POLF_BEAT_MAX = 20;
export const POL_ALERT_KIND = "pol_alert";
let polSweepRunning = false;

function polfSettingsView(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  return {
    owners: r.owners && typeof r.owners === "object" ? r.owners : {},
    updatedBy: String(r.updatedBy || ""),
    lastRunAt: r.lastRunAt || null,
    nextDueAt: r.nextDueAt || null,
    lastSummary: r.lastSummary || null,
    cursor: Number(r.cursor) || 0,
    pass: r.pass || null,
  };
}
async function polfReadSettings() { return polfSettingsView(await kvGet(POLF_KEY, null)); }
async function polfWriteSettings(view, by) {
  await kvSet(POLF_KEY, { ...view, updatedBy: by || view.updatedBy || "" });
}
function polOwnersText(owners) {
  return Object.keys(owners || {}).sort().map((k) => `${k} = ${owners[k]}`).join("\n");
}
function polParseOwners(textIn) {
  const owners = {};
  const errors = [];
  for (const line of String(textIn || "").split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const at = t.indexOf("=");
    const name = at === -1 ? "" : t.slice(0, at).trim();
    const addr = at === -1 ? "" : t.slice(at + 1).trim();
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) {
      errors.push(`'${t.slice(0, 40)}' is not in the form Owner = address`);
      continue;
    }
    owners[name] = addr;
  }
  return { owners, errors };
}
async function polfSettingsOut(view) {
  const acct = view.updatedBy || "";
  const active = acct ? await sql`SELECT username FROM people WHERE username = ${acct} AND active = TRUE` : [];
  /* CF-19: a due date that has passed with no pass in flight is an overdue check,
     named as its own field so the Index tools can say so instead of the missed
     month passing silently. */
  const overdueSince = !view.pass && view.nextDueAt && Date.parse(view.nextDueAt) <= Date.now()
    ? view.nextDueAt : null;
  return {
    lastRunAt: view.lastRunAt, nextDueAt: view.nextDueAt, lastSummary: view.lastSummary,
    ownersText: polOwnersText(view.owners), accountOk: !!active.length, overdueSince,
  };
}

/* The display state, computed once here so the register and the policy page can never
   disagree: a flag outranks a failed check, a failed check outranks a due review. The
   stored check_state is the check's own verdict; Review due is the termly cycle's,
   derived from the entry's next_review at read time. */
function polFreshShape(entry, row, today) {
  let state = row ? (row.check_state || "never") : "never";
  if (state === "current" || state === "never") {
    /* CF-31: a review date in the past is a shown state for ANY entry — the
       page-hash externals keep their "review" (Review due), and every other
       entry, our own included, derives "overdue". A flag (newer / changed /
       unreachable) outranks it, as it outranked Review due. */
    if (entry.status !== "Retired" && entry.next_review && entry.next_review < today) {
      const mech = polMechanismFor(entry);
      state = mech && mech.kind === "page-hash" ? "review" : "overdue";
    }
  }
  return {
    state,
    source_version: row ? (row.source_version || "") : "",
    last_checked: row && row.last_checked_at ? new Date(row.last_checked_at).toISOString().slice(0, 10) : "",
    note: row ? (row.check_note || "") : "",
  };
}
async function polFreshMap() {
  const rows = await sql`SELECT * FROM policy_freshness`;
  return new Map(rows.map((r) => [Number(r.policy_id), r]));
}

/* A person's review — or a save whose recorded version reaches the source's — confirms
   the source as it stands: the flag clears and the seen state becomes the baseline. */
async function polConfirmSeen(policyId) {
  await sql`UPDATE policy_freshness SET check_state = 'current', check_note = '',
              confirmed_key = source_key, baseline_hash = page_hash,
              flagged_at = NULL, updated_at = NOW()
            WHERE policy_id = ${policyId} AND check_state IN ('newer', 'changed')`;
}

/* Where a flag email goes: the register's owner, resolved against the people table
   first, then the Index tools' address book. "" when the owner resolves nowhere. */
async function polOwnerAddress(owner, settings) {
  const o = String(owner || "").trim();
  if (!o) return "";
  const people = await sql`SELECT username FROM people WHERE active = TRUE
                           AND (LOWER(name) = LOWER(${o}) OR username = LOWER(${o})) LIMIT 1`;
  if (people.length) return people[0].username;
  const book = settings.owners || {};
  for (const k of Object.keys(book)) if (k.toLowerCase() === o.toLowerCase()) return book[k];
  return "";
}

/* What one flag email says, drawn once here: the Templates screen previews this same
   drawing (polAlertSample) with fictional facts. The wording is server text, editable
   in Admin › Mail › Email Templates. */
function polAlertDraw(entry, flag) {
  let subject, text;
  if (flag.state === "newer") {
    subject = fmtSrv("srv:pol:alert-subject-newer",
      "Policy check: {citation} has a newer version at its source", { citation: entry.citation });
    text = fmtSrv("srv:pol:alert-body-newer",
      "The monthly policy check found a newer version of {title} ({citation}). The source now states: {seen}. The register records: {recorded}. Open Executive > Policies in Connect, read the new version, and update the entry — marking it reviewed clears this flag. The entry itself has not been changed.",
      { title: entry.title, citation: entry.citation, seen: flag.sourceVersion || "a newer version",
        recorded: entry.version || "no version recorded" });
  } else {
    subject = fmtSrv("srv:pol:alert-subject-changed",
      "Policy check: the page for {citation} has changed", { citation: entry.citation });
    text = fmtSrv("srv:pol:alert-body-changed",
      "The monthly policy check found that the page {title} ({citation}) points to has changed since it was last reviewed. The change may be small. Open Executive > Policies in Connect, read the page, and mark the entry reviewed if the entry still stands. The entry itself has not been changed.",
      { title: entry.title, citation: entry.citation });
  }
  /* WF265-60: a link line to the Policies pane under the paragraph. */
  const link = MAIL_SITE + "/#/module/policies";
  const linkWords = fmtSrv("srv:pol:alert-link", "Open Policies");
  const fullText = text + "\n\n" + linkWords + ": " + link;
  /* THE FRAME (EMAIL-STYLE, 15 November 2026): the standard Connect mail frame (mailShell in
     netlify/lib/mailtpl.mjs) — this alert used to go out as a single unstyled paragraph. The
     wording is the same srv:pol: text, and the plain-text half is that text, unchanged. */
  const html = mailShell(subject,
    '<p style="margin:0 0 12px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:22px;color:' + MAIL_COLOR.ink + ';">' +
    mailEsc(text) + "</p>" +
    '<p style="margin:0 0 12px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:22px;color:' + MAIL_COLOR.ink + ';">' +
    '<a href="' + mailEsc(link) + '" style="color:' + MAIL_COLOR.link + ';font-weight:700;text-decoration:underline;">' + mailEsc(linkWords) + "</a></p>", "", false);
  return { subject, text: fullText, html };
}

/* WF265-63: one pass's flags for ONE owner, drawn as a single email listing each entry —
   the report-digest pattern. Each entry keeps its own polAlertDraw words; the digest
   subject counts them. */
function polDigestDraw(list) {
  const parts = list.map((f) => polAlertDraw(f.entry, f.flag));
  const subject = fmtSrv("srv:pol:alert-subject-digest", "Policy check: {n} entries need review", { n: list.length });
  const text = parts.map((d) => d.text).join("\n\n");
  const html = mailShell(subject,
    parts.map((d) => '<p style="margin:0 0 12px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:22px;color:' + MAIL_COLOR.ink + ';">' +
      mailEsc(d.text) + "</p>").join(""), "", false);
  return { subject, text, html };
}
export function polAlertSample() {
  return polAlertDraw(
    { title: "Fictional External Policy", citation: "UW-0000", version: "rev. 2025-01-01" },
    { state: "newer", sourceVersion: "2026-01-01" });
}

/* Queue one flag's email, or count why not. One email per flag per distinct source
   state: the dedupe key carries the entry, the flag and the source key, so a later
   pass that finds the same flag still standing queues nothing new — and a source that
   moves again carries a new key and emails again. */
/* The address a flag email goes to, or "" with the reason counted on the pass. */
async function polAlertTarget(entry, settings, pass) {
  const addr = await polOwnerAddress(entry.owner, settings);
  if (!addr) {
    pass.noOwner.push(`${entry.index_no} \u00b7 ${entry.title} (owner: ${entry.owner || "\u2014"})`);
    return "";
  }
  const acct = settings.updatedBy || "";
  const active = acct ? await sql`SELECT username FROM people WHERE username = ${acct} AND active = TRUE` : [];
  if (!active.length) { pass.noAccount += 1; return ""; }
  return addr;
}

async function polQueueAlert(entry, flag, settings, pass) {
  const addr = await polAlertTarget(entry, settings, pass);
  if (!addr) return 0;
  const acct = settings.updatedBy || "";
  const { subject, text, html } = polAlertDraw(entry, flag);
  const key = `pol:${entry.id}:${flag.state}:${flag.key}`;
  /* CF-37 — a FAILED row under this flag's dedupe key no longer blocks the alert for good:
     it is put back in the queue with the words as they now stand and counted as queued.
     (While its tries last, the transport's own retry already returns it; this is for the
     row that has spent them, or whose refusal was about the address and has since been
     fixed.) A row in any other state still dedupes as before. */
  const revived = await sql`
    UPDATE mail_outbox SET state = 'approved', send_after = NOW(), error = '', tries = 0, closed_at = NULL,
                           to_addr = ${addr}, subject = ${subject}, html = ${html}, body = ${text}
     WHERE dedupe_key = ${key} AND state = 'failed'
    RETURNING id`;
  if (revived.length) return 1;
  const rows = await sql`
    INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                             meta, dedupe_key, reply_to, from_name, subject, html, body)
    VALUES (${"m-" + shortId(12)}, ${POL_ALERT_KIND}, ${acct}, ${addr}, 'approved', ${acct}, ${acct},
            NOW(), NOW(), ${JSON.stringify({ policy: entry.id, state: flag.state })}::jsonb, ${key},
            ${VOL_SENDER}, ${VOL_FROM_NAME}, ${subject}, ${html}, ${text})
    ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`;
  return rows.length;
}

/* WF265-63: send the pass's collected flags — one email per owner. A single-flag
   owner goes through polQueueAlert itself, keeping its failed-row revival; a
   multi-flag owner gets one digest row whose key carries every entry key, so a
   source that moves again produces a new digest and a standing one does not. */
async function polFlushAlerts(pass, settings) {
  const groups = pass.alertGroups || {};
  let sent = 0;
  for (const addr of Object.keys(groups)) {
    const list = groups[addr];
    if (!list.length) continue;
    if (list.length === 1) {
      const f = list[0];
      sent += await polQueueAlert({ ...f.entry, id: f.id }, f.flag, settings, pass);
      continue;
    }
    const acct = settings.updatedBy || "";
    const { subject, text, html } = polDigestDraw(list);
    const key = "pol:digest:" + addr + ":" + list.map((f) => f.key).sort().join("|");
    const rows = await sql`
      INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                               meta, dedupe_key, reply_to, from_name, subject, html, body)
      VALUES (${"m-" + shortId(12)}, ${POL_ALERT_KIND}, ${acct}, ${addr}, 'approved', ${acct}, ${acct},
              NOW(), NOW(), ${JSON.stringify({ digest: list.map((f) => f.key) })}::jsonb, ${key},
              ${VOL_SENDER}, ${VOL_FROM_NAME}, ${subject}, ${html}, ${text})
      ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`;
    sent += rows.length;
  }
  pass.alertGroups = {};
  return sent;
}

/* Check one entry and record the outcome. `pass` accumulates the run's counts across
   beats; `cache` carries the one SYS index fetch a pass shares. */
async function polCheckOne(entry, settings, pass, cache) {
  const mech = polMechanismFor(entry);
  if (!mech) return;
  const prevRows = await sql`SELECT * FROM policy_freshness WHERE policy_id = ${entry.id}`;
  const prev = prevRows[0] || null;
  const first = !prev;
  const today = new Date().toISOString().slice(0, 10);
  let seen = null;   /* { key, display, fr? } from a dated / history / API source */
  let hash = "";     /* the watched page's text hash */
  let note = "";     /* why this entry could not be checked, in plain words */
  try {
    if (mech.kind === "uw-library") {
      const r = await polFetchText(entry.source_url);
      if (r.error) note = `The policy page did not answer (status ${r.status || 0}).`;
      else {
        const d = polLibraryDate(r.text);
        if (d) seen = { key: d, display: d };
        else note = "No revised date was found on the page.";
      }
    } else if (mech.kind === "sys-index") {
      if (cache.sysText === undefined) {
        const r = await polFetchText(POLF_SYS_INDEX_URL);
        cache.sysText = r.error ? "" : r.text;
        cache.sysError = r.error ? (r.status || 0) : 0;
      }
      if (cache.sysError) note = `The UW System policy index did not answer (status ${cache.sysError}).`;
      else {
        const d = polSysDate(cache.sysText, mech.sys);
        if (d) seen = { key: d, display: d };
        else note = `No revised date for SYS ${mech.sys} was found in the index.`;
      }
    } else if (mech.kind === "history") {
      const r = await polFetchText(entry.source_url);
      if (r.error) note = `The policy page did not answer (status ${r.status || 0}).`;
      else {
        const h = polHistoryPrint(r.text);
        if (h) seen = { key: h.fingerprint, display: h.latest };
        else note = "No amendment history was found on the page.";
      }
    } else if (mech.kind === "ecfr") {
      const r = await polFetchJson(`${POLF_ECFR_VERSIONS(mech.title)}?part=${encodeURIComponent(mech.part)}`);
      if (r.error) note = `The eCFR did not answer (status ${r.status || 0}).`;
      else {
        const d = polEcfrDate(r.json);
        if (!d) note = `The eCFR lists no version date for ${mech.label}.`;
        else {
          seen = { key: d, display: `${mech.label}, version of ${d}` };
          /* The Federal Register catches a rule published but not yet codified. Its
             failure never decides the state — the eCFR's answer stands. */
          const confirmed = (prev && prev.confirmed_key) || polVersionDate(entry.version) || "";
          if (confirmed) {
            const fr = await polFetchJson(POLF_FR_URL(mech.title, mech.part, confirmed));
            if (!fr.error) {
              const hit = polFrHit(fr.json, confirmed);
              if (hit) seen = { key: d, display: `Federal Register rule of ${hit.date} (${hit.number})`, fr: hit };
            }
          }
        }
      }
    } else { /* page-hash */
      const r = await polFetchText(entry.source_url);
      if (r.error) note = `The page did not answer (status ${r.status || 0}).`;
      else hash = polPageHash(r.text);
    }
  } catch (e) {
    note = "The check could not be completed.";
  }
  pass.checked += 1;

  let state;
  let sourceKey = prev ? prev.source_key : "";
  let sourceVersion = prev ? prev.source_version : "";
  let confirmedKey = prev ? prev.confirmed_key : "";
  let pageHash = hash || (prev ? prev.page_hash : "");
  let baselineHash = prev ? prev.baseline_hash : "";
  if (note) {
    state = "unreachable";
    pass.unreachable += 1;
  } else if (mech.kind === "page-hash") {
    sourceKey = ""; sourceVersion = "";
    if (first) { baselineHash = hash; state = "current"; }
    else state = hash !== baselineHash ? "changed" : "current";
  } else {
    sourceKey = seen.key;
    sourceVersion = seen.display;
    if (first) {
      const recorded = polVersionDate(entry.version);
      if (recorded && mech.kind !== "history") {
        confirmedKey = recorded;
        state = seen.key > recorded || seen.fr ? "newer" : "current";
      } else {
        /* No recorded version to compare against: this first sighting is the baseline. */
        confirmedKey = seen.key;
        state = "current";
      }
    } else {
      const advanced = mech.kind === "history" ? seen.key !== confirmedKey : seen.key > confirmedKey;
      state = advanced || seen.fr ? "newer" : "current";
    }
  }
  const isFlag = state === "newer" || state === "changed";
  if (state === "newer") pass.newer += 1;
  if (state === "changed") pass.changed += 1;
  const wasFlag = !!prev && (prev.check_state === "newer" || prev.check_state === "changed");
  const keyNow = mech.kind === "page-hash" ? pageHash : sourceKey;
  const keyWas = prev ? (mech.kind === "page-hash" ? prev.page_hash : prev.source_key) : "";
  const flaggedAt = isFlag
    ? (wasFlag && prev.flagged_at ? prev.flagged_at : new Date())
    : (state === "current" ? null : (prev ? prev.flagged_at : null));
  await sql`
    INSERT INTO policy_freshness (policy_id, mechanism, source_version, source_key, confirmed_key,
      page_hash, baseline_hash, check_state, check_note, last_checked_at, flagged_at, updated_at)
    VALUES (${entry.id}, ${mech.kind}, ${sourceVersion}, ${sourceKey}, ${confirmedKey},
      ${pageHash}, ${baselineHash}, ${state}, ${note}, NOW(), ${flaggedAt}, NOW())
    ON CONFLICT (policy_id) DO UPDATE SET
      mechanism = EXCLUDED.mechanism, source_version = EXCLUDED.source_version,
      source_key = EXCLUDED.source_key, confirmed_key = EXCLUDED.confirmed_key,
      page_hash = EXCLUDED.page_hash, baseline_hash = EXCLUDED.baseline_hash,
      check_state = EXCLUDED.check_state, check_note = EXCLUDED.check_note,
      last_checked_at = NOW(), flagged_at = EXCLUDED.flagged_at, updated_at = NOW()`;

  /* A watched entry with no cycle yet takes the termly one (his ruling 6) — the one
     register write the check makes, and it only ever fills a blank. */
  if (mech.kind === "page-hash" && !entry.review_cycle) {
    const next = entry.next_review || nextTermFor(entry.last_reviewed || today);
    await sql`UPDATE policy_index SET review_cycle = 'termly', next_review = ${next || null} WHERE id = ${entry.id}`;
    pass.cyclesSet += 1;
  }

  if (isFlag && (!wasFlag || keyNow !== keyWas)) {
    /* WF265-63: flags are grouped by owner address and sent as one email per owner
       when the pass completes (polFlushAlerts), not one email per entry. The group
       rides on the pass, so a pass split across beats still digests whole. */
    const addr = await polAlertTarget(entry, settings, pass);
    if (addr) {
      pass.alertGroups = pass.alertGroups || {};
      const g = pass.alertGroups[addr] || (pass.alertGroups[addr] = []);
      g.push({ entry: { title: entry.title, citation: entry.citation, version: entry.version, owner: entry.owner, index_no: entry.index_no },
               flag: { state, sourceVersion, key: keyNow }, id: entry.id,
               key: `pol:${entry.id}:${state}:${keyNow}` });
    }
  }
}

/* THE CHECK ITSELF. Works the register from the pass cursor until the pass completes
   or this call's budget runs out; a completed pass stamps the run and sets the next
   due date a month out. Answers the pass totals so far. */
async function polFreshSweepNow() {
  const startedAt = Date.now();
  const settings = await polfReadSettings();
  const emailedBefore = settings.pass && typeof settings.pass === "object" ? (Number(settings.pass.emailed) || 0) : 0;
  const entries = (await allRows())
    .filter((e) => e.scope === "external" && e.status !== "Retired");
  const pass = settings.pass && typeof settings.pass === "object"
    ? settings.pass
    : { startedAt: new Date().toISOString(), checked: 0, newer: 0, changed: 0,
        unreachable: 0, emailed: 0, noOwner: [], noAccount: 0, cyclesSet: 0 };
  let cursor = Math.min(Number(settings.cursor) || 0, entries.length);
  const cache = {};
  let worked = 0;
  while (cursor < entries.length) {
    if (worked > 0 && (worked >= POLF_BEAT_MAX || Date.now() - startedAt > POLF_BEAT_MS)) break;
    await polCheckOne(entries[cursor], settings, pass, cache);
    cursor += 1;
    worked += 1;
  }
  const done = cursor >= entries.length;
  if (done) pass.emailed += await polFlushAlerts(pass, settings);
  const next = { ...settings, cursor: done ? 0 : cursor, pass: done ? null : pass };
  if (done) {
    next.lastRunAt = new Date().toISOString();
    next.nextDueAt = new Date(Date.now() + POLF_EVERY_MS).toISOString();
    next.lastSummary = {
      at: next.lastRunAt, checked: pass.checked, newer: pass.newer, changed: pass.changed,
      unreachable: pass.unreachable, emailed: pass.emailed, noOwner: pass.noOwner,
      noAccount: pass.noAccount, cyclesSet: pass.cyclesSet,
    };
  }
  await polfWriteSettings(next, settings.updatedBy);
  return { checked: pass.checked, flagged: pass.newer + pass.changed, passComplete: done, emailed: pass.emailed - emailedBefore };
}

/* The beat: run the check when its month has come (or a pass is mid-flight), and never
   let it fail the caller. The mail sender's checks call polClaimable, which calls this
   first — the KnowledgeBase sweep's arrangement. */
export async function polBeat() {
  if (polSweepRunning) return;
  const settings = await polfReadSettings();
  if (!settings.pass && settings.nextDueAt && Date.parse(settings.nextDueAt) > Date.now()) return;
  polSweepRunning = true;
  try {
    /* CF-19, quiet layer: the beat runs on any authenticated sender check-in, but a monthly
       pass is a check-in, not a change — its settings stamp and freshness rows must not spoil
       the notes that let the timers rest (db.mjs: asCheckIn). The one mail-relevant thing a
       pass can do is queue flag alerts; when it does, activity is marked by name below. */
    const swept = await asCheckIn(() => polFreshSweepNow());
    if (swept && swept.emailed > 0) await markActivity("pol_alert");
  }
  catch (e) { console.error("policy freshness check failed:", e && e.message); }
  finally { polSweepRunning = false; }
}
export async function polNextDue() {
  const settings = await polfReadSettings();
  return settings.nextDueAt || null;
}
/* The flag emails that may go: approved pol_alert rows. The beat that drives the check
   runs at this one's head, like the review queue's. */
export async function polClaimable(max) {
  await polBeat();
  const rows = await sql`SELECT id FROM mail_outbox WHERE kind = ${POL_ALERT_KIND} AND state = 'approved'
                         AND held_at IS NULL AND send_after <= NOW() ORDER BY send_after, id
                         LIMIT ${Math.max(0, Math.trunc(Number(max) || 0))}`;
  return rows.map((r) => r.id);
}


/* A text change on an own entry leaves a full before/after record. */
async function recordRevision(entry, beforeBody, actor, actorName) {
  await sql`INSERT INTO policy_revisions (policy_id, body_before, body_after, edited_by, edited_by_name)
            VALUES (${entry.id}, ${beforeBody}, ${entry.body}, ${actor}, ${actorName})`;
}

/* ---------- the Doc → Connect direction (POLICY-SYNC-TWO-WAY, 15 November 2026;
   the only direction since the reversal later that day) ---------- */

/* Apply a text that arrived from the governing Doc: the body changes, the baseline
   moves to it, a revision records the before/after in the Doc's name, and the edits
   log gets the service row the router cannot write for a session-less call (the
   recordServiceWrite pattern, as Badger SPILL's service writes use). */
async function applyDocText(entry, text, hIn) {
  const beforeBody = entry.body;
  const rows = await sql`
    UPDATE policy_index SET body = ${text}, sync_state = 'synced', synced_at = NOW(),
      sync_body_hash = ${hIn}, updated_at = NOW(), updated_by = ${DOC_SYNC_ACTOR}
    WHERE id = ${entry.id} RETURNING *`;
  const next = shapePolicy(rows[0]);
  await recordRevision(next, beforeBody, DOC_SYNC_ACTOR, DOC_SYNC_NAME);
  await recordServiceWrite({
    actor: DOC_SYNC_ACTOR, name: DOC_SYNC_NAME, action: "policySyncFromDoc",
    target: `policy ${entry.index_no}`,
    summary: `${entry.index_no} (${entry.citation}) — policy text updated from the Google Doc`,
    prev: { sync_body_hash: policyTextHash(beforeBody) }, next: { sync_body_hash: hIn },
  });
  return next;
}

export const policyRoutes = {

  /* ---------- policyList · tier `user` ----------
     The browse/search read. No query: the visible register (Active + Under review)
     in governing-rank browse order. A query: the KB-style search over the same set.
     Retired and Draft entries never appear here; an old citation still resolves
     through policyGet. */
  policyList: {
    tier: "user",
    async run({ body }) {
      const rows = (await allRows()).filter((e) => e.status === "Active" || e.status === "Under review");
      const q = String((body && body.q) || "").trim();
      const found = q ? searchPolicies(rows, q) : sortForBrowse(rows);
      return ok({ entries: found.map(publicShape) });
    },
  },

  /* ---------- policyGet · tier `user` ----------
     One entry, any status, WITH its full text — the reading view. */
  policyGet: {
    tier: "user",
    async run({ body }) {
      const rows = await sql`SELECT * FROM policy_index WHERE id = ${Number(body && body.id) || 0}`;
      if (!rows.length) return bad(fmtSrv("srv:policy:gone", "That policy is not in the index."));
      const e = shapePolicy(rows[0]);
      const { notes, ...entry } = e;
      if (entry.scope === "external") {
        const fr = await sql`SELECT * FROM policy_freshness WHERE policy_id = ${entry.id}`;
        entry.fresh = polFreshShape(entry, fr[0] || null, new Date().toISOString().slice(0, 10));
      }
      return ok({ entry });
    },
  },

  /* ---------- policyHistory · tier `user` ----------
     The update record for one policy: text revisions with the full before/after,
     merged with the edits log's rows for this entry (who, when, what changed). */
  policyHistory: {
    tier: "user",
    async run({ body }) {
      const rows = await sql`SELECT id, index_no FROM policy_index WHERE id = ${Number(body && body.id) || 0}`;
      if (!rows.length) return bad(fmtSrv("srv:policy:gone", "That policy is not in the index."));
      const target = `policy ${rows[0].index_no}`;
      const revs = await sql`SELECT edited_at AS ts, edited_by_name AS who, body_before, body_after
                             FROM policy_revisions WHERE policy_id = ${rows[0].id} ORDER BY edited_at DESC LIMIT 50`;
      const logs = await sql`SELECT ts, actor_name AS who, label, summary FROM edits
                             WHERE target = ${target} ORDER BY ts DESC LIMIT 50`;
      const items = [
        ...revs.map((r) => ({ ts: r.ts, who: r.who, kind: "text", before: r.body_before, after: r.body_after })),
        ...logs.map((r) => ({ ts: r.ts, who: r.who, kind: "change", label: r.label, summary: r.summary })),
      ].sort((a, b) => (a.ts < b.ts ? 1 : -1)).slice(0, 50);
      return ok({ items });
    },
  },

  /* ---------- policyAdminList · tier `super` ---------- */
  policyAdminList: {
    tier: "super",
    async run() {
      const rows = await allRows();
      const fmap = await polFreshMap();
      const today = new Date().toISOString().slice(0, 10);
      const entries = sortForBrowse(rows).map((e) => ({
        ...e,
        fresh: polFreshShape(e, fmap.get(e.id) || null, today),
      }));
      return ok({ entries });
    },
  },

  /* ---------- policySave · tier `super` ----------
     The single-record editor. A create takes the next index number in its category;
     an edit can never change the number. External entries are link-out only: their
     text and Doc-mapping fields are forced empty. An own entry whose text changed
     leaves a revision — unless the entry maps to the governing Doc, whose text is
     the Doc's alone: a body change for a mapped entry is refused, here and in the
     bulk apply, so the refusal does not depend on which door an editor uses. */
  policySave: {
    tier: "super",
    async run({ body, session }) {
      const raw = (body && body.entry) || {};
      const v = validatePolicy(raw);
      if (v.errors.length) {
        return bad(fmtSrv("srv:policy:invalid", "That entry could not be saved: {problems}", { problems: v.errors.join("; ") }));
      }
      const value = v.value;
      if (value.scope === "external") { value.body = ""; value.doc_tab = ""; value.doc_anchor = ""; }
      const actor = session.u;
      const id = Number(raw.id) || 0;
      /* CF-34: a (tab, anchor) pair maps to ONE own entry. A save that would give
         a pair another own entry already holds is refused, here and in the bulk
         apply, so the poller's lookup can never meet two rows. */
      if (value.scope === "own" && value.doc_tab) {
        const holder = await polMapHolder(value.doc_tab, value.doc_anchor, id);
        if (holder) {
          return bad(fmtSrv("srv:policy:map-duplicate", "Another entry ({which}) already maps to that section of the Google Doc.", { which: `${holder.index_no} (${holder.citation})` }));
        }
      }

      if (!id) {
        const existing = await allRows();
        const indexNo = nextIndexNo(existing, value.category, value.scope);
        const rows = await sql`
          INSERT INTO policy_index (index_no, title, citation, scope, authority, category, owner, approver,
            status, summary, body, keywords, source_url, source_location, doc_tab, doc_anchor, version,
            approved_date, effective_date, last_reviewed, next_review, review_cycle, supersedes,
            superseded_by, applies_to, notes, created_by, updated_by, sync_state)
          VALUES (${indexNo}, ${value.title}, ${value.citation}, ${value.scope}, ${value.authority},
            ${value.category}, ${value.owner}, ${value.approver}, ${value.status}, ${value.summary},
            ${value.body}, ${value.keywords}, ${value.source_url}, ${value.source_location},
            ${value.doc_tab}, ${value.doc_anchor}, ${value.version},
            ${value.approved_date || null}, ${value.effective_date || null},
            ${value.last_reviewed || null}, ${value.next_review || null}, ${value.review_cycle},
            ${value.supersedes}, ${value.superseded_by}, ${value.applies_to}, ${value.notes},
            ${actor}, ${actor}, ${value.scope === "own" && value.doc_tab ? "pending" : "none"})
          RETURNING *`;
        const entry = shapePolicy(rows[0]);
        return ok({ entry, _log: { target: `policy ${entry.index_no}`, prev: null, next: entry } });
      }

      const before = await sql`SELECT * FROM policy_index WHERE id = ${id}`;
      if (!before.length) return bad(fmtSrv("srv:policy:gone", "That policy is not in the index."));
      const prev = shapePolicy(before[0]);
      /* The Doc-master rule: an own entry that maps to a section of the governing
         Doc takes its text from the Doc, never from here. Metadata saves ride
         through untouched — only a body that differs from the stored one is
         refused. An entry being made external leaves the mapping altogether
         (its text fields are forced empty above), so it is not refused. */
      if (value.scope === "own" && prev.scope === "own" && prev.doc_tab && value.body !== prev.body) {
        return bad(fmtSrv("srv:policy:doc-mastered", "This policy's text is edited in the Google Doc, not here."));
      }
      /* CF-33: the mapping itself is not an ordinary editable field. A save that
         clears or changes doc_tab / doc_anchor on an own entry that has one —
         including a save that makes the entry external, which clears both — is
         refused: unmapping is not done here. */
      if (prev.scope === "own" && prev.doc_tab &&
          (value.scope !== "own" || value.doc_tab !== prev.doc_tab || value.doc_anchor !== prev.doc_anchor)) {
        return bad(fmtSrv("srv:policy:unmap", "That entry's Google Doc mapping cannot be changed or cleared here — unmapping is not done here."));
      }
      const rows = await sql`
        UPDATE policy_index SET title = ${value.title}, citation = ${value.citation}, scope = ${value.scope},
          authority = ${value.authority}, category = ${value.category}, owner = ${value.owner},
          approver = ${value.approver}, status = ${value.status}, summary = ${value.summary},
          body = ${value.body}, keywords = ${value.keywords}, source_url = ${value.source_url},
          source_location = ${value.source_location}, doc_tab = ${value.doc_tab}, doc_anchor = ${value.doc_anchor},
          version = ${value.version},
          approved_date = ${value.approved_date || null}, effective_date = ${value.effective_date || null},
          last_reviewed = ${value.last_reviewed || null}, next_review = ${value.next_review || null},
          review_cycle = ${value.review_cycle}, supersedes = ${value.supersedes},
          superseded_by = ${value.superseded_by}, applies_to = ${value.applies_to}, notes = ${value.notes},
          updated_at = NOW(), updated_by = ${actor}
        WHERE id = ${id} RETURNING *`;
      const entry = shapePolicy(rows[0]);
      if (entry.scope === "own" && prev.body !== entry.body) {
        await recordRevision(entry, prev.body, actor, await actorName(session));
      }
      /* CF-33: an edit that newly maps an entry stands 'pending' like a mapped
         create, until the first sync arrival confirms its text. */
      if (entry.scope === "own" && entry.doc_tab && !prev.doc_tab) {
        await sql`UPDATE policy_index SET sync_state = 'pending' WHERE id = ${id}`;
        entry.sync_state = "pending";
      }
      if (entry.scope === "external" && prev.sync_state !== "none") {
        await sql`UPDATE policy_index SET sync_state = 'none' WHERE id = ${id}`;
        entry.sync_state = "none";
      }
      if (entry.scope === "external") {
        /* A save whose recorded version reaches the version the source states
           confirms it, exactly as a review does. */
        const fr = await sql`SELECT check_state, source_key FROM policy_freshness WHERE policy_id = ${id}`;
        if (fr.length && fr[0].check_state === "newer") {
          const rec = polVersionDate(entry.version);
          const seenDate = polVersionDate(fr[0].source_key);
          if (rec && seenDate && rec >= seenDate) await polConfirmSeen(id);
        }
      }
      return ok({ entry, _log: { target: `policy ${entry.index_no}`, prev, next: entry } });
    },
  },

  /* ---------- policyReviewed · tier `super` ---------- */
  policyReviewed: {
    tier: "super",
    async run({ body, session }) {
      const before = await sql`SELECT * FROM policy_index WHERE id = ${Number(body && body.id) || 0}`;
      if (!before.length) return bad(fmtSrv("srv:policy:gone", "That policy is not in the index."));
      const prev = shapePolicy(before[0]);
      const today = new Date().toISOString().slice(0, 10);
      const cycle = prev.review_cycle || (prev.scope === "own" ? "spring" : "");
      const next = nextReviewFor(today, cycle);
      const rows = await sql`
        UPDATE policy_index SET last_reviewed = ${today}, next_review = ${next || null},
          updated_at = NOW(), updated_by = ${session.u}
        WHERE id = ${prev.id} RETURNING *`;
      const entry = shapePolicy(rows[0]);
      /* A review is also the freshness act: the reviewer has read the source as it
         stands, so a flag on this entry clears and the seen state is confirmed. */
      if (entry.scope === "external") await polConfirmSeen(entry.id);
      return ok({ entry, _log: { target: `policy ${entry.index_no}`, prev, next: entry } });
    },
  },

  /* ---------- policyExport · tier `super` ----------
     The register as spreadsheet rows (arrays, POLICY_FIELDS order) with the
     snapshot stamp the staleness guard compares against. */
  policyExport: {
    tier: "super",
    async run() {
      const rows = await allRows();
      return ok({
        cols: POLICY_FIELDS.slice(),
        rows: rows.map((r) => POLICY_FIELDS.map((f) => (f === "id" ? r.id : r[f] || ""))),
        downloadedAt: new Date().toISOString(),
        /* AUD-001's rule: an export is an act, not a look — the router logs it. */
        _log: { export: true, target: "policy-index", next: { entries: rows.length } },
      });
    },
  },

  /* ---------- policyBulkPreview · tier `super` ---------- */
  policyBulkPreview: {
    tier: "super",
    async run({ body }) {
      const header = Array.isArray(body && body.header) ? body.header.map(String) : [];
      const rowsIn = Array.isArray(body && body.rows) ? body.rows : [];
      const plan = planImport(header, rowsIn, await allRows(), String((body && body.downloadedAt) || ""));
      return ok({ plan });
    },
  },

  /* ---------- policyBulkApply · tier `super` ----------
     Re-derives the plan from the same rows and applies it only if it is identical
     to the previewed one (the hash). Text changes on own entries leave revisions,
     exactly as a single-record save does — with the same Doc-master limit: a file
     that changes the text of an entry mapped to the governing Doc is refused
     whole, before anything is written, because that text is edited in the Doc. */
  policyBulkApply: {
    tier: "super",
    async run({ body, session }) {
      const planIn = (body && body.plan) || {};
      const header = Array.isArray(planIn.header) ? planIn.header.map(String) : [];
      const rowsIn = Array.isArray(planIn.rows) ? planIn.rows : [];
      const existing = await allRows();
      const plan = planImport(header, rowsIn, existing, String(planIn.downloadedAt || ""));
      if (!planIn.hash || plan.hash !== planIn.hash || plan.fileError) {
        return bad(fmtSrv("srv:policy:changed", "The index changed since that preview, or the preview is out of date. Preview the file again."));
      }
      const beforeById = new Map(existing.map((e) => [e.id, e]));
      const docLocked = plan.updates.filter((u) => {
        const prev = beforeById.get(u.id);
        return prev && prev.scope === "own" && prev.doc_tab && u.changes && u.changes.body;
      });
      if (docLocked.length) {
        const names = docLocked.map((u) => { const p = beforeById.get(u.id); return `${p.index_no} (${p.citation})`; }).join(", ");
        return bad(fmtSrv("srv:policy:doc-mastered-bulk", "Nothing was applied. The file changes the text of {which} — that text is edited in the Google Doc, not in Connect.", { which: names }));
      }
      /* CF-33: a file that clears or changes the Doc mapping of an entry that
         has one is refused whole, as the single-record save refuses it. */
      const unmapped = plan.updates.filter((u) => {
        const prev = beforeById.get(u.id);
        return prev && prev.scope === "own" && prev.doc_tab &&
          (u.value.scope !== "own" || u.value.doc_tab !== prev.doc_tab || u.value.doc_anchor !== prev.doc_anchor);
      });
      if (unmapped.length) {
        const names = unmapped.map((u) => { const p = beforeById.get(u.id); return `${p.index_no} (${p.citation})`; }).join(", ");
        return bad(fmtSrv("srv:policy:unmap-bulk", "Nothing was applied. The file changes or clears the Google Doc mapping of {which} — unmapping is not done here.", { which: names }));
      }
      /* CF-34: the file may not leave two own entries holding one (tab, anchor)
         pair — neither against the register as it stands nor within itself. */
      const pairOf = (e) => (e.scope === "own" && e.doc_tab) ? `${e.doc_tab}\u0000${e.doc_anchor}` : "";
      const pairHolder = new Map();
      for (const e of existing) { const k = pairOf(e); if (k) pairHolder.set(k, e); }
      let dupName = "";
      for (const u of plan.updates) {
        const k = pairOf(u.value);
        if (!k) continue;
        const h = pairHolder.get(k);
        if (h && h.id !== u.id) { dupName = `${h.index_no} (${h.citation})`; break; }
        pairHolder.set(k, { id: u.id, index_no: (beforeById.get(u.id) || {}).index_no || "", citation: u.value.citation });
      }
      if (!dupName) {
        for (const c of plan.creates) {
          const k = pairOf(c.value);
          if (!k) continue;
          const h = pairHolder.get(k);
          if (h) { dupName = `${h.index_no} (${h.citation})`; break; }
          pairHolder.set(k, { id: 0, index_no: "", citation: c.value.citation });
        }
      }
      if (dupName) {
        return bad(fmtSrv("srv:policy:map-duplicate-bulk", "Nothing was applied. The file maps an entry to a Google Doc section another entry ({which}) already maps to.", { which: dupName }));
      }
      const applied = await applyImport(sql, plan, session.u);
      /* CF-33: an update that newly maps an entry stands 'pending' until the
         first sync arrival confirms its text (creates are stamped in applyImport). */
      for (const u of plan.updates) {
        const prev = beforeById.get(u.id);
        if (prev && !prev.doc_tab && u.value.scope === "own" && u.value.doc_tab) {
          await sql`UPDATE policy_index SET sync_state = 'pending' WHERE id = ${u.id}`;
        }
      }
      const logs = [];
      const after = await allRows();
      const afterById = new Map(after.map((e) => [e.id, e]));
      const touched = [
        ...plan.updates.map((u) => u.id),
        ...applied.newIds,
      ];
      for (const tid of touched) {
        const entry = afterById.get(tid);
        if (!entry) continue;
        const prev = beforeById.get(tid) || null;
        const prevFields = {};
        if (prev) {
          for (const f of POLICY_EDITOR_FIELDS) {
            if (String(prev[f] ?? "") !== String(entry[f] ?? "")) prevFields[f] = prev[f];
          }
        }
        logs.push({
          action: "policyBulkApply",
          body: { id: entry.id },
          result: { ok: true, _log: { target: `policy ${entry.index_no}`, prev: prev ? prevFields : null, next: entry } },
        });
        if (entry.scope === "own" && (!prev || prev.body !== entry.body) && entry.body) {
          await recordRevision(entry, prev ? prev.body : "", session.u, await actorName(session));
        }
      }
      const out = ok({ applied });
      if (logs.length) out._logs = logs;
      return out;
    },
  },

  /* ---------- policySyncSettings · tier `super` ----------
     The shared key the Apps Script poller presents (the url column is the retired
     writer's address, still stored and returned so the row's shape is unchanged).
     The key is never returned — only whether one is set. A call carrying a key
     or a url is a save; a call carrying neither only reads. Saving returns a
     _log with the key withheld by shape. */
  policySyncSettings: {
    tier: "super",
    async run({ body }) {
      const cfg = await syncConfig();
      /* CF-32: the retired writer's url is neither accepted nor returned — the
         column and its stored value are left untouched; only the key is read
         or saved here. */
      /* `off` (sync-off.mjs, 10 December 2026): the settings pane reads it and says
         the sync is off. The key itself stays stored and saveable — the off state
         is in the code, not in a setting, so no save here can turn the sync on. */
      if (!body || body.key === undefined) { await noteSyncKey(cfg.key); return ok({ hasKey: !!cfg.key, off: syncOff("policy") }); }
      const key = String(body.key || "").trim();
      await sql`INSERT INTO policy_sync_config (id, key) VALUES (1, ${key})
                ON CONFLICT (id) DO UPDATE SET key = CASE WHEN EXCLUDED.key = '' THEN policy_sync_config.key ELSE EXCLUDED.key END`;
      await noteSyncKey(key || cfg.key);
      return ok({ hasKey: !!(key || cfg.key), off: syncOff("policy"), _log: { target: "policy-sync", prev: { hasKey: !!cfg.key }, next: { hasKey: !!(key || cfg.key) } } });
    },
  },

  /* ---------- policySyncMappings · tier `public`, the shared key is the credential ----------
     The Apps Script poller's map: every own entry that names a section of the
     governing Doc. The poller asks for this rather than keeping its own copy, so the
     register stays the mapping's only home. Nothing here a signed-out stranger can
     use: without the key the answer is a refusal, and with it the answer is tab and
     heading names the Doc itself shows anyone who opens it. */
  policySyncMappings: {
    tier: "public",
    /* The backstop's note: the mapping changes only when the register does, and
       every register change made in the site spoils the note, so the noted
       answer is the register's own answer until the next change, deploy or
       morning. The key is proved against the seeded hash (noteSyncKey above),
       never from the register. */
    async quiet({ body, deploy, token }) {
      if (!body || !(await syncKeyProven(body.key))) return null;
      /* OFF (sync-off.mjs): a proven caller is answered the refusal here, from the
       * note store, so an off sync's poll costs no database call at all. */
      if (syncOff("policy")) return bad(POL_SYNC_UNAVAILABLE);
      const mark = await cleanMark("pol-mappings", "register", deploy, token);
      return mark ? ok(mark.reply) : null;
    },
    async run({ body, quiet }) {
      /* OFF (sync-off.mjs): first, before the stored key is read — the refusal is
       * the answer an unconfigured instance has always given, and the poller
       * logs it and goes away. */
      if (syncOff("policy")) return bad(POL_SYNC_UNAVAILABLE);
      const cfg = await syncConfig();
      await noteSyncKey(cfg.key);
      if (!polKeyOk(body && body.key, cfg.key)) return bad(POL_SYNC_UNAVAILABLE);
      /* CENTRE DISABLE (Phase 5 fix round): a signed door, gated after its
       * key check like the form-sync door, in the closed-instance shape. */
      if (await centreDisabled()) return { ok: false, error: fmtSrv("srv:setup:not-open", SETUP_NOT_OPEN), setup: true };
      const rows = (await allRows()).filter((e) => e.scope === "own" && e.doc_tab);
      const reply = {
        docId: GOVERNING_DOC_ID,
        mappings: rows.map((e) => ({ indexNo: e.index_no, citation: e.citation, tab: e.doc_tab, anchor: e.doc_anchor })),
      };
      if (quiet && quiet.token !== undefined) {
        await markClean("pol-mappings", "register", quiet.token, quiet.deploy, { reply });
      }
      return ok(reply);
    },
  },

  /* ---------- policySyncFromDoc · tier `public`, the shared key is the credential ----------
     A section of the governing Doc changed, and the Apps Script poller is handing
     Connect the new text. One comparison settles it (the contract in
     netlify/lib/policies.mjs): a text that hashes to the body's hash is already
     here — a no-op that heals the baseline; any other text applies, because the
     Doc is the master and a mapped entry's body cannot have moved in Connect.
     The poller still sends its own marker as baseHash; Connect no longer needs
     it and does not read it. Answers are for the script's log, so they are plain
     words, not member-facing copy. */
  policySyncFromDoc: {
    tier: "public",
    /* The backstop's note: an arrival whose text is already here is a no-op,
       and the note is keyed by the arrival itself, so it can only ever repeat
       the no-op answer for the very text that earned it — a changed text, a
       remapped section or any change made in the site goes to the database. */
    async quiet({ body, deploy, token }) {
      if (!body || !(await syncKeyProven(body.key))) return null;
      /* OFF (sync-off.mjs): as the mappings door — the refusal, from the note store. */
      if (syncOff("policy")) return bad(POL_SYNC_UNAVAILABLE);
      const tab = String(body.tab || "");
      if (!tab) return null;
      const mark = await cleanMark("pol-fromdoc", polArrivalKey(tab, String(body.anchor || ""), String(body.text || "")), deploy, token);
      return mark ? ok(mark.reply) : null;
    },
    async run({ body, quiet }) {
      /* OFF (sync-off.mjs): first, before the stored key is read. */
      if (syncOff("policy")) return bad(POL_SYNC_UNAVAILABLE);
      const cfg = await syncConfig();
      await noteSyncKey(cfg.key);
      if (!polKeyOk(body && body.key, cfg.key)) return bad(POL_SYNC_UNAVAILABLE);
      /* CENTRE DISABLE (Phase 5 fix round): as policySyncMappings above. */
      if (await centreDisabled()) return { ok: false, error: fmtSrv("srv:setup:not-open", SETUP_NOT_OPEN), setup: true };
      const tab = String(body.tab || "");
      const anchor = String(body.anchor || "");
      const text = String(body.text || "");
      if (!tab) return bad("missing tab");
      const rows = await sql`SELECT * FROM policy_index WHERE scope = 'own' AND doc_tab = ${tab} AND doc_anchor = ${anchor}`;
      if (!rows.length) return bad("no entry maps to that section");
      /* CF-34: two rows holding one pair is a register fault the save doors now
         refuse to create; if one somehow stands, the arrival is refused whole
         rather than landing on whichever row the database returns first. */
      if (rows.length > 1) return bad("more than one entry maps to that section");
      const entry = shapePolicy(rows[0]);
      const hIn = policyTextHash(text);

      if (hIn === policyTextHash(entry.body)) {
        /* Connect already carries this text. Heal the baseline and the state, and
           record nothing: no words changed hands. The heal writes only when the
           baseline actually differs — a repeat arrival whose baseline already
           matches changed nothing, and writing the same values again would
           count as a change and spoil every note, this arrival's included, for
           a timestamp's sake (CONNECT-QUIET-HANDLER-BACKSTOP, 8 December 2026).
           Such a run leaves the arrival's note instead, and the same arrival is
           answered from it until the next change, deploy or morning. */
        const reply = { applied: false, noop: true, indexNo: entry.index_no };
        if (String(rows[0].sync_body_hash || "") !== hIn || entry.sync_state !== "synced") {
          await sql`UPDATE policy_index SET sync_body_hash = ${hIn}, sync_state = 'synced', synced_at = NOW()
                    WHERE id = ${entry.id}`;
        } else if (quiet && quiet.token !== undefined) {
          await markClean("pol-fromdoc", polArrivalKey(tab, anchor, text), quiet.token, quiet.deploy, { reply });
        }
        return ok(reply);
      }

      await applyDocText(entry, text, hIn);
      return ok({ applied: true, indexNo: entry.index_no });
    },
  },

  /* ---------- policyFreshSettings · tier `super` ----------
     The freshness check's settings: the owner address book (one "Owner = address"
     per line — the external bodies a flag email can go to when the owner is not a
     Connect member), with the last run's summary riding along. Saving returns a _log
     with the addresses withheld by shape (counts only). The saving account is the
     account the flag emails are queued under — the sender hands them out only while
     it is active, the review queue's arrangement. */
  policyFreshSettings: {
    tier: "super",
    async run({ body, session }) {
      const cur = await polfReadSettings();
      if (!body || body.ownersText === undefined) return ok({ view: await polfSettingsOut(cur) });
      const { owners, errors } = polParseOwners(body.ownersText);
      if (errors.length) {
        return bad(fmtSrv("srv:pol:owners-invalid", "Those owner addresses could not be saved: {problems}", { problems: errors.join("; ") }));
      }
      await polfWriteSettings({ ...cur, owners }, session.u);
      const next = await polfReadSettings();
      return ok({
        view: await polfSettingsOut(next),
        _log: { target: "policy-freshness", prev: { owners: Object.keys(cur.owners).length }, next: { owners: Object.keys(owners).length } },
      });
    },
  },

  /* ---------- policyFreshRun · tier `super` ----------
     Work the freshness check now, the same bounded pass the monthly beat works;
     a pass that needs more beats says so (passComplete false) and the next press —
     or the sender's next check-in — continues it. */
  policyFreshRun: {
    tier: "super",
    async run() {
      const r = await asMaintenance(() => polFreshSweepNow());
      const s = await polfReadSettings();
      return ok({
        checked: r.checked, flagged: r.flagged, passComplete: r.passComplete,
        lastRunAt: s.lastRunAt, nextDueAt: s.nextDueAt, summary: s.lastSummary,
      });
    },
  },
};
