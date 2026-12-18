/* Signed server-to-server operations (docs/contracts/SERVICE-API.md). Each op names the single scope
 * it needs; the router has already verified the signature, timestamp and nonce.
 *
 * The timed calls let the database sleep (lib/quiet.mjs). An op marked `calm` changes nothing when it finds nothing to
 * do: it sets `after.touched` to the rows it changed, and `after.clean` to what it found when that was nothing. Its
 * `quiet` answers from that clean mark without the database, or returns null to go to the database as before. Every
 * other op counts as a write, and its run spoils every clean mark. */

import { SpillError } from "../lib/errors.mjs";
import { audit } from "../lib/audit.mjs";
import { tx } from "../lib/db.mjs";
import { claim, nextDue, recordResult, reconcile } from "../lib/mail/queue.mjs";
import { noteTransportClaim } from "../lib/mail/wake.mjs";
import { markSuccess, markFailure } from "../lib/health.mjs";
import { verifyGoogleIdToken } from "../lib/google-id.mjs";
import { personByEmail, loadPrincipal } from "../lib/people.mjs";
import { ingestEvents } from "../lib/domain/readiness.mjs";
import { workbookTraining, workbookApplications, workbookFormResponses } from "../lib/domain/applicants.mjs";
import * as reports from "../lib/domain/reports.mjs";
import * as practice from "../lib/domain/practice.mjs";
import * as membership from "../lib/domain/membership.mjs";
import { processInbound, applyBounce } from "../lib/domain/inbound.mjs";
import * as migration from "../lib/domain/migration.mjs";
import { driveWaiting, driveCopied, driveBacklog } from "../lib/domain/forms.mjs";
import { MAIL_SCOPES, isTestTransport, testReplyAddress, ownMessages, healthName } from "../lib/mail/transports.mjs";
import { siteOrigin } from "../lib/testing-flag.mjs";
import { cleanMark, beat, note, markPresence } from "../lib/quiet.mjs";

const VERSION = "2026-10-07.1";

/* Who pressed the workbook button? A Google-signed identity token is proof; a bare claimed address
 * is not, and turns the request into a portal confirmation. */
async function verifiedActor(db, actor, cap) {
  if (actor && actor.idToken) {
    const email = await verifyGoogleIdToken(actor.idToken);
    if (email) {
      const person = await personByEmail(db, email);
      if (person) {
        const principal = await loadPrincipal(db, person.id);
        if (principal && principal.has(cap)) return { principal };
        return { refused: true };
      }
    }
  }
  return { needsPortal: true, claimedEmail: actor && (actor.claimedEmail || "") };
}

async function pending(db, kind, commandId, payload, claimedEmail) {
  if (!/^[A-Za-z0-9-]{8,80}$/.test(String(commandId || ""))) throw new SpillError("request.invalid", "missing command id", { status: 400 });
  await db.query(`INSERT INTO pending_commands (command_id, kind, payload, claimed_email, expires_at) VALUES ($1,$2,$3,$4, NOW() + INTERVAL '2 days')
                  ON CONFLICT (command_id) DO NOTHING`, [commandId, kind, JSON.stringify(payload), String(claimedEmail || "").slice(0, 200)]);
  const path = kind === "practice.send" ? `practice-send/confirm/${encodeURIComponent(commandId)}` : `membership/confirm/${encodeURIComponent(commandId)}`;
  return { status: "needs_portal_confirmation", confirmUrl: `${(await siteOrigin(db))}/portal/#/${path}` };
}

/* A transport reports only on its own messages (mail/transports.mjs). Someone else's is "unknown". */
async function ownMessage(db, service, id) {
  const r = await db.query(`SELECT 1 FROM outbound_messages WHERE id = $1 AND ${ownMessages(service.scopes)}`, [String(id || "")]);
  if (!r.rows.length) throw new SpillError("not_found", "unknown message", { status: 404 });
}
/* Workbook Sync's topics as a clean mark compares them. */
const topicsOf = (body) => (Array.isArray(body.topics) ? body.topics.map(String).sort() : []);
const sameTopics = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);
const cursorOf = (body) => Number(body.cursor || 0) || 0;
/* Workbook Sync 13.7.0 sends a floor per topic (a topic whose rows failed to apply keeps
 * its own); older bodies carry one cursor for every topic. Either way this is the map a
 * clean mark is compared against. */
const cursorsOf = (body) => {
  const out = {};
  for (const t of topicsOf(body)) {
    const v = body.cursors && typeof body.cursors === "object" ? Number(body.cursors[t]) : NaN;
    out[t] = Number.isFinite(v) ? v : cursorOf(body);
  }
  return out;
};
const sameCursors = (mark, body) => {
  const named = topicsOf(body);
  if (!mark.cursors) {
    /* A mark taken before per-topic cursors holds one cursor every topic shared. */
    if (!named.length) return cursorOf(body) === (Number(mark.cursor) || 0);
    return Object.values(cursorsOf(body)).every((v) => v === (Number(mark.cursor) || 0));
  }
  if (!named.length) {
    /* A body that names no topics asks for every topic at its one shared cursor; only a
     * mark that itself covered every topic (it names none) can answer for all of them. */
    if ((mark.topics || []).length) return false;
    return Object.values(mark.cursors).every((v) => (Number(v) || 0) === cursorOf(body));
  }
  const map = cursorsOf(body);
  return Object.keys(map).length === Object.keys(mark.cursors).length
    && Object.keys(map).every((t) => (Number(mark.cursors[t]) || 0) === map[t]);
};
const cursorStrings = (map) => Object.fromEntries(Object.entries(map).map(([t, v]) => [t, String(v)]));

async function ownReference(db, service, reference, rfcMessageId) {
  const r = await db.query(`SELECT 1 FROM outbound_messages WHERE (id = $1 OR ($2::text IS NOT NULL AND rfc_message_id = $2)) AND ${ownMessages(service.scopes)}`,
    [String(reference || ""), rfcMessageId || null]);
  return r.rows.length > 0;
}

async function pong({ service }) { return { serverTime: new Date().toISOString(), version: VERSION, scopes: service.scopes }; }
const projectOf = (body) => String(body.project || "unknown").replace(/[^a-z0-9-]/gi, "").slice(0, 40);
const checkIn = (body, service) => ({ version: String(body.version || "").slice(0, 20), triggers: Array.isArray(body.triggers) ? body.triggers.slice(0, 20) : [], key: service.keyId });
const accountOf = (body) => String(body.account || "").trim().toLowerCase();

export const serviceOps = {
  ping: { scope: "*", calm: true, quiet: pong, run: pong },

  "sync.heartbeat": {
    scope: "*",
    calm: true,
    async quiet({ body, service }) {
      return (await beat(`apps-script.${projectOf(body)}`, checkIn(body, service))) ? {} : null;
    },
    async run({ db, body, service }) {
      await markSuccess(db, `apps-script.${projectOf(body)}`, { details: checkIn(body, service) });
      return {};
    },
  },

  /* ---- Workbook Sync ---- */
  "sync.pull": {
    scope: "ops:sync",
    calm: true,
    async quiet({ body, service, deploy }) {
      const mark = await cleanMark("sync.pull", service.keyId, deploy);
      if (!mark || !sameTopics(mark.topics, topicsOf(body)) || !sameCursors(mark, body)) return null;
      await note("pull/workbook-sync", { topics: topicsOf(body) });
      return { cursor: String(mark.cursor), cursors: cursorStrings(mark.cursors || cursorsOf(body)), more: false, changes: [] };
    },
    async run({ db, body, after }) {
      const out = await reports.pull(db, { consumer: "workbook-sync", cursor: body.cursor, cursors: body.cursors, topics: body.topics, limit: body.limit });
      /* The mark keeps the reply's own cursor and floors: for a body that names no topics
       * they cover every topic, which the request alone cannot say, and with floors that
       * diverge the reply's cursor is their maximum, not the request's shared minimum —
       * a quiet answer must read exactly as this one did. */
      if (!out.changes.length && !out.more) after.clean = { cursor: Number(out.cursor) || 0, cursors: Object.fromEntries(Object.entries(out.cursors || {}).map(([t, v]) => [t, Number(v) || 0])), topics: topicsOf(body) };
      return out;
    },
  },
  "sync.ack": {
    scope: "ops:sync",
    calm: true,
    /* Acknowledging a pull that found nothing, at the cursor it already had, changes nothing. */
    async quiet({ body, service, deploy }) {
      if ((Number(body.appliedCount) || 0) !== 0 || (Array.isArray(body.errors) && body.errors.length)) return null;
      const mark = await cleanMark("sync.pull", service.keyId, deploy);
      if (!mark || !sameTopics(mark.topics, topicsOf(body)) || !sameCursors(mark, body)) return null;
      if (!(await beat("apps-script.workbook-sync.ack", { applied: 0, errors: 0 }))) return null;
      await note("ack/workbook-sync", { cursor: cursorOf(body), cursors: topicsOf(body).length ? cursorsOf(body) : (mark.cursors || {}), topics: topicsOf(body) });
      return {};
    },
    async run({ db, body }) {
      await reports.ack(db, { consumer: "workbook-sync", cursor: body.cursor, cursors: body.cursors, topics: body.topics, errors: body.errors });
      await markSuccess(db, "apps-script.workbook-sync.ack", { details: { applied: Number(body.appliedCount) || 0, errors: (body.errors || []).length } });
      return {};
    },
  },
  "sync.snapshot": { scope: "ops:sync", async run({ db, body }) { return await reports.snapshot(db, { topic: body.topic, offset: body.offset, limit: body.limit }); } },

  /* ---- Uploads copied to the Badger Supports Google Drive (Workbook Sync; SERVICE-API.md §3) ---- */
  "files.pending": {
    scope: "ops:files",
    calm: true,
    async quiet({ service, deploy }) { return (await cleanMark("files.pending", service.keyId, deploy)) ? { files: [], more: false } : null; },
    async run({ db, body, after }) {
      const out = await driveWaiting(db, { limit: body.limit });
      if (!out.files.length) after.clean = {};
      return out;
    },
  },
  "files.ack": {
    scope: "ops:files",
    async run({ db, body }) {
      const r = await driveCopied(db, body.results);
      const backlog = await driveBacklog(db);
      if (r.failed && !r.copied) await markFailure(db, "apps-script.workbook-sync.drive", new Error(`${r.failed} upload(s) could not be copied to Google Drive`));
      else await markSuccess(db, "apps-script.workbook-sync.drive", { details: { ...r, ...backlog } });
      return { ...r, ...backlog };
    },
  },

  "readiness.events": {
    scope: "ops:readiness",
    async run({ db, body }) {
      // A readiness event is someone using the intranet: the Connect sync may have something to bring over.
      await markPresence();
      const events = Array.isArray(body.events) ? body.events.slice(0, 500) : [];
      // An Applications-tab row carries its answers (detail.row) so SPILL can make the application; its evidence keeps none of them.
      const evidence = events.map((e) => (e && e.detail && e.detail.row ? { ...e, detail: { ...e.detail, row: undefined } } : e));
      const results = await ingestEvents(db, evidence, { source: "workbook" });
      // An application in the workbook's Applications tab that SPILL hasn't got is made as Import makes it (applicants.mjs).
      const made = await workbookApplications(db, events);
      // The other forms' rows are filed as responses, once the application above has had its chance to make their owner known (applicants.mjs).
      const filed = await workbookFormResponses(db, events);
      // A Training Check-In tick moves the application on, as Came does on Training Check-In (applicants.mjs).
      await workbookTraining(db, events, results);
      await markSuccess(db, "apps-script.readiness", { details: { received: events.length, applied: results.filter((r) => r.status === "applied").length, applications: made.added, responses: filed.added } });
      return { results, applications: made.added, responses: filed.added };
    },
  },

  /* ---- Practice from the Administration workbook ---- */
  "practice.options": { scope: "practice:command", async run({ db }) { return await practice.options(db); } },
  "practice.preview": { scope: "practice:command", async run({ db, body }) { return await practice.preview(db, body); } },
  "practice.command": {
    scope: "practice:command", tx: false,
    async run({ body }) {
      return await tx(async (db) => {
        const prior = (await db.query(`SELECT result FROM command_results WHERE command_id = $1`, [String(body.commandId || "")])).rows[0];
        if (prior) return { ...prior.result, status: "duplicate" };
        const payload = { personRefs: body.personRefs, scenarioVersionId: body.scenarioVersionId, reviewerRef: body.reviewerRef, policyVersionId: body.policyVersionId };
        const who = await verifiedActor(db, body.actor, "practice.send");
        if (who.refused) throw new SpillError("practice.not_permitted", "this account cannot send practice SPILLs");
        if (who.needsPortal) return await pending(db, "practice.send", body.commandId, payload, who.claimedEmail);
        const result = await practice.sendCommand(db, { ...payload, commandId: body.commandId, actorId: who.principal.personId, source: "workbook" });
        await audit(db, { actorId: who.principal.personId, action: "practice.workbook_command", targetType: "command", targetId: body.commandId, details: { verifiedBy: "google-id-token" } });
        return result;
      });
    },
  },
  "membership.activateCommand": {
    scope: "membership:command", tx: false,
    async run({ body }) {
      return await tx(async (db) => {
        const who = await verifiedActor(db, body.actor, "membership.activate");
        if (who.refused) throw new SpillError("perm.denied", "this account cannot approve activation");
        if (who.needsPortal) return await pending(db, "membership.activate", body.commandId, { personRef: body.personRef }, who.claimedEmail);
        return await membership.activate(db, who.principal, { personId: body.personRef, commandId: body.commandId });
      });
    },
  },

  /* ---- One-time migration from the v12 workbooks (a separate, short-lived key) ---- */
  "migration.importSupporters": {
    scope: "migration:import",
    async run({ db, body, service }) {
      return await migration.importSupporters(db, Array.isArray(body.rows) ? body.rows : [], { dryRun: body.dryRun !== false, keyId: service.keyId });
    },
  },
  "migration.setSequences": {
    scope: "migration:import",
    async run({ db, body, service }) {
      return await migration.setSequences(db, { spillFormat: body.spillFormat, nextSpill: body.nextSpill, nextSsid: body.nextSsid, dryRun: body.dryRun !== false, keyId: service.keyId });
    },
  },

  /* ---- Mail Transport ---- *
   * The live transport (mail:transport) or a test transport (mail:test): mail/transports.mjs. Each sees
   * only its own messages, so neither reports on, or searches its Sent folder for, what the other sent. */
  "mail.claim": {
    scope: MAIL_SCOPES,
    calm: true,
    /* Nothing was due at the last claim, nothing has been written since, and nothing queued has come due. */
    async quiet({ body, service, deploy }) {
      const test = isTestTransport(service.scopes) ? testReplyAddress(body.account) : null;
      if (isTestTransport(service.scopes) && !test) return null;
      const mark = await cleanMark("mail.claim", service.keyId, deploy);
      if (!mark || mark.inline !== (body.inline === true) || mark.account !== accountOf(body)) return null;
      if (!(await beat(`${healthName(service.scopes)}.claim`, { claimed: 0, mode: mark.mode, inline: body.inline === true }))) return null;
      const out = { mode: mark.mode, messages: [] };
      return test ? { ...out, test: true, replyTo: test } : { ...out, test: false };
    },
    async run({ db, body, service, after }) {
      let test = null;
      if (isTestTransport(service.scopes)) {
        const replyTo = testReplyAddress(body.account);
        if (!replyTo) throw new SpillError("mail.test_account", "a test transport must say which @badgersupports.org or @wisc.edu account it runs as", { status: 400 });
        test = { account: accountOf(body), replyTo };
      }
      /* gate: the send pace (lib/mail/cadence.mjs) — this claim is the one production send path, so
       * it is the one that honours the batch window; every other claim caller is a test or a sink. */
      const { touched, ...out } = await claim(db, { max: Math.min(25, Number(body.max) || 10), leaseSeconds: Math.min(600, Math.max(30, Number(body.leaseSeconds) || 120)), worker: String(body.worker || "mail-transport").slice(0, 40),
        inline: body.inline === true, test, gate: true });
      // Whether it attaches pictures (logo and waves) itself: Mail Transport 13.1.0 and later say so (mail/logo.mjs).
      await markSuccess(db, `${healthName(service.scopes)}.claim`, { details: { claimed: out.messages.length, mode: out.mode, inline: body.inline === true } });
      /* A claim is the transport checking in: while a wake drain (lib/mail/wake.mjs) still
       * owes messages, this check-in settles them and dispatches the next wake. The live
       * transport only — a test transport's claims say nothing about real mail. The wake
       * never fails the claim: noteTransportClaim swallows its own errors. */
      if (!isTestTransport(service.scopes)) await noteTransportClaim(db, { claimed: out.messages.length });
      after.touched = touched;
      if (!touched) after.clean = { mode: out.mode, inline: body.inline === true, account: accountOf(body), nextDue: await nextDue(db) };
      // The transport learns its role from every claim, sending or not: a test transport's inbox scan reads only replyTo.
      return test ? { ...out, test: true, replyTo: test.replyTo } : { ...out, test: false };
    },
  },
  "mail.result": {
    scope: MAIL_SCOPES,
    async run({ db, body, service }) {
      if (!["sent", "failed", "uncertain"].includes(body.outcome)) throw new SpillError("request.invalid", "outcome", { status: 400 });
      await ownMessage(db, service, body.id);
      return await recordResult(db, { id: String(body.id), attempt: Number(body.attempt), outcome: body.outcome, gmailMessageId: body.gmailMessageId,
        gmailThreadId: body.gmailThreadId, rfcMessageId: body.rfcMessageId, error: body.error });
    },
  },
  "mail.uncertainList": {
    scope: MAIL_SCOPES,
    calm: true,
    async quiet({ service, deploy }) { return (await cleanMark("mail.uncertainList", service.keyId, deploy)) ? { messages: [] } : null; },
    async run({ db, service, after }) {
      const messages = (await db.query(
        `SELECT m.id, m.id AS reference, (SELECT MAX(claimed_at) FROM outbound_attempts a WHERE a.message_id = m.id) AS "claimedAt"
           FROM outbound_messages m WHERE m.status = 'uncertain' AND ${ownMessages(service.scopes)} ORDER BY m.updated_at LIMIT 50`)).rows;
      if (!messages.length) after.clean = {};
      return { messages };
    },
  },
  "mail.reconcile": {
    scope: MAIL_SCOPES,
    async run({ db, body, service }) {
      await ownMessage(db, service, body.id);
      return await reconcile(db, { id: String(body.id), found: !!body.found, gmailMessageId: body.gmailMessageId, gmailThreadId: body.gmailThreadId, rfcMessageId: body.rfcMessageId });
    },
  },
  "mail.inbound": {
    scope: MAIL_SCOPES,
    async run({ db, body, service }) {
      const r = await processInbound(db, body.message || {}, { testOnly: isTestTransport(service.scopes) });
      await markSuccess(db, `${healthName(service.scopes)}.inbound`);
      return r;
    },
  },
  "mail.bounce": {
    scope: MAIL_SCOPES,
    async run({ db, body, service }) {
      if (!(await ownReference(db, service, body.originalReference, body.rfcMessageId))) return { matched: false };
      return { matched: await applyBounce(db, { reference: body.originalReference, rfcMessageId: body.rfcMessageId, kind: body.kind, detail: body.detail }) };
    },
  },

  /* ---- Identity Sync (NC-2, ruled 21 November 2026: the quiet treatment and cursored reads, as
   * sync.pull and sync.ack already have them) ---- */
  "identity.pull": {
    scope: "identity:sync",
    calm: true,
    /* No changes past the mark's cursor, asked at that same cursor: the pull that found nothing
     * would find nothing again, and answers "no changes" without the database. */
    async quiet({ body, service, deploy }) {
      const mark = await cleanMark("identity.pull", service.keyId, deploy);
      if (!mark || cursorOf(body) !== (Number(mark.cursor) || 0)) return null;
      return { cursor: String(mark.cursor), more: false, changes: [] };
    },
    async run({ db, body, after }) {
      const out = await reports.identityPull(db, { cursor: body.cursor, limit: body.limit });
      if (!out.changes.length && !out.more) after.clean = { cursor: Number(out.cursor) || 0 };
      return out;
    },
  },
  "identity.ack": {
    scope: "identity:sync",
    calm: true,
    /* Acknowledging a pull that found nothing, at the cursor it already had, changes nothing. */
    async quiet({ body, service, deploy }) {
      if ((Number(body.appliedCount) || 0) !== 0 || (Array.isArray(body.errors) && body.errors.length)) return null;
      const mark = await cleanMark("identity.pull", service.keyId, deploy);
      if (!mark || cursorOf(body) !== (Number(mark.cursor) || 0)) return null;
      return {};
    },
    async run({ db, body }) {
      await db.query(`INSERT INTO sync_cursors (consumer, topic, acked_seq, acked_at, last_errors) VALUES ('identity-sync','identity',$1,NOW(),$2)
                      ON CONFLICT (consumer, topic) DO UPDATE SET acked_seq = GREATEST(sync_cursors.acked_seq, $1), acked_at = NOW(), last_errors = $2`,
        [Number(body.cursor) || 0, JSON.stringify((body.errors || []).slice(0, 20))]);
      return {};
    },
  },
  "identity.tombstones": {
    scope: "identity:sync",
    calm: true,
    /* A cursor-less call (the script as first installed) is never answered here: it is owed the
     * whole table, which only the database run can promise. */
    async quiet({ body, service, deploy }) {
      if (body.cursor === undefined || body.cursor === null) return null;
      const mark = await cleanMark("identity.tombstones", service.keyId, deploy);
      if (!mark || cursorOf(body) !== (Number(mark.cursor) || 0)) return null;
      return { purged: [], cursor: String(mark.cursor), more: false };
    },
    async run({ db, body, after }) {
      const out = await reports.identityTombstones(db, { cursor: body.cursor, limit: body.limit });
      if (body.cursor !== undefined && body.cursor !== null && !out.purged.length && !out.more) after.clean = { cursor: Number(out.cursor) || 0 };
      return out;
    },
  },
  "identity.ledger": {
    scope: "identity:sync",
    calm: true,
    async quiet({ body, service, deploy }) {
      if (body.cursor === undefined || body.cursor === null) return null;
      const mark = await cleanMark("identity.ledger", service.keyId, deploy);
      if (!mark || cursorOf(body) !== (Number(mark.cursor) || 0)) return null;
      return { purges: [], cursor: String(mark.cursor), more: false };
    },
    async run({ db, body, after }) {
      const out = await reports.identityLedger(db, { cursor: body.cursor, limit: body.limit });
      if (body.cursor !== undefined && body.cursor !== null && !out.purges.length && !out.more) after.clean = { cursor: Number(out.cursor) || 0 };
      return out;
    },
  },
};
