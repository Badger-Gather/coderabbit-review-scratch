/* RIGHTS-REQUEST JOBS — the automation that works a filed rights request end to end
 * (design: SPILL-RIGHTS-AUTOMATION-DESIGN-2026-12-05; the owner's approval, 6 December 2026).
 *
 * A job is created with its request (domain/rights.mjs › file) and worked here: by an
 * after-commit kick at filing, and by the five-minute worker as the backstop (worker.mjs,
 * deliberately not in SYNC_TASKS — this pass queues mail). One job per request, the
 * request id the idempotency key. Each step records only non-identifying results —
 * counts, case ids, timestamps, an error tag — never an address, never words from a
 * SPILL. The address is opened from the request's sealed copy only inside a step that
 * needs it, and is never written anywhere by this module.
 *
 * States: queued → running → verifying → complete, with held (a safety hold waits for
 * its blocker to clear), notice_pending (a customised notice waits for a person's words)
 * and failed (past retries; an Admin re-runs it from the Leadership screen). The internal
 * standard is seven days end to end, carried on the job as its deadline; alerts.mjs
 * raises the 48-hour and deadline alerts from these rows.
 *
 * Deletion is D-1: everything tied to the person's cases, not just the address link —
 * and it is not complete until the verification pass (§3.1 step 9) comes back empty:
 * the address matches no case, no queued or held mail for the person remains, and
 * Identity Sync has taken the erasure past its cursor, so the identity workbook no
 * longer holds the mapping either. Workbook lag means the job does not complete.
 */

import { SpillError, errTag } from "../errors.mjs";
import { tx } from "../db.mjs";
import { afterCommit } from "../after-commit.mjs";
import { config } from "../config.mjs";
import { randomToken, sha256Hex, hmacHex } from "../crypto.mjs";
import { openSecret, casesForAddress, purgeIdentity, prepareIdentity } from "../identity.mjs";
import { createRightsSession } from "../sessions.mjs";
import { enqueue, suppressWhere } from "../mail/queue.mjs";
import { preview as purgePreview } from "./purge.mjs";
import { syncTouch } from "../outbox.mjs";
import { audit } from "../audit.mjs";
import { siteOrigin } from "../testing-flag.mjs";
import { normalizeAddress } from "../../../site/shared/address.mjs";
import { head, effectiveSite } from "../content.mjs";
import { RIGHTS_PATH } from "./rights.mjs";

const MAX_JOBS_PER_RUN = 10;
const MAX_DELETIONS_PER_RUN = 3;
const MAX_ATTEMPTS = 8;
const DELIVERY_DAYS = 7;
const PROOF_DAYS = 7;
const iso = (d) => (d ? new Date(d).toISOString() : null);

/* The suppression hash (migration 095): an HMAC of the normalised address under the
 * dedicated suppression key, which lives only in the environment — apart from the
 * table it hashes into, and apart from the identity keys. The result cannot be read
 * back to an address; it can only answer "was this address erased?" for an import,
 * sync or restore path testing a candidate. It is a one-way code SPILL keeps under
 * its own control — never a name, never an address, and it never blocks a new SPILL. */
export function suppressionHash(address) {
  const key = config().suppressionKey;
  if (!key) throw new SpillError("config.missing", "SPILL_SUPPRESSION_KEY is not set", { status: 503 });
  const norm = normalizeAddress(address);
  if (!norm.ok) throw new SpillError("rights.bad_address", "address does not normalise");
  return hmacHex(key, `rights-suppression${norm.address}`);
}

/* Is this address on the suppression record? For the import, sync and restore paths
 * only (migration 095 records the rule): a yes means "do not recreate what this
 * person had erased" — it is never a reason to refuse the person anything. */
export async function isSuppressed(db, address) {
  const norm = normalizeAddress(address);
  if (!norm.ok || !config().suppressionKey) return false;
  const r = await db.query(`SELECT 1 FROM rights_suppressions WHERE address_hash = $1`, [suppressionHash(norm.address)]);
  return r.rows.length > 0;
}

/* Run fn inside a savepoint on the caller's transaction, so one case's erasure (or one
 * job) can fail and roll back without taking the run — or the cases already erased —
 * with it. */
async function attempt(db, name, fn) {
  await db.query(`SAVEPOINT ${name}`);
  try {
    const out = await fn();
    await db.query(`RELEASE SAVEPOINT ${name}`);
    return out;
  } catch (e) {
    await db.query(`ROLLBACK TO SAVEPOINT ${name}`);
    await db.query(`RELEASE SAVEPOINT ${name}`);
    throw e;
  }
}

/* Save a job's state. The steps column is written only when the caller passes steps:
 * a caller saving state alone (a retry's backoff, a failure's tag) must never write
 * the in-memory steps, which after a rolled-back pass describe work the database
 * no longer holds — the row would claim an erasure that was undone. */
async function saveJob(db, job, { state = null, steps = null, lastError = undefined, nextAttemptAt = undefined, completedAt = null } = {}) {
  if (steps) job.steps = steps;
  if (state) job.state = state;
  if (steps) {
    await db.query(
      `UPDATE rights_jobs SET state = $2, steps = $3, last_error = $4, next_attempt_at = $5,
         completed_at = COALESCE($6, completed_at), updated_at = NOW()
        WHERE id = $1`,
      [job.id, job.state, JSON.stringify(job.steps),
       lastError === undefined ? job.last_error : lastError,
       nextAttemptAt === undefined ? job.next_attempt_at : nextAttemptAt,
       completedAt]);
  } else {
    await db.query(
      `UPDATE rights_jobs SET state = $2, last_error = $3, next_attempt_at = $4,
         completed_at = COALESCE($5, completed_at), updated_at = NOW()
        WHERE id = $1`,
      [job.id, job.state,
       lastError === undefined ? job.last_error : lastError,
       nextAttemptAt === undefined ? job.next_attempt_at : nextAttemptAt,
       completedAt]);
  }
}

async function systemAudit(db, action, job, details = {}) {
  await audit(db, { actorId: null, actorKind: "system", action, targetType: "rights_job", targetId: job.id, details });
}

/* Queued or held mail addressed to this person, in either of the two shapes it takes:
 * submitter mail tied to one of their cases, and rights mail, whose recipient reference
 * is the sealed address itself — each row sealed separately, so the rows are found by
 * opening them (rights mail is rare and this runs only inside a rights job). */
async function rightsMailFor(db, address, statuses = ["queued", "held"]) {
  const rows = (await db.query(
    `SELECT id, recipient_ref FROM outbound_messages WHERE recipient_kind = 'rights' AND status = ANY($1)`, [statuses])).rows;
  const out = [];
  for (const r of rows) {
    try { if (openSecret(r.recipient_ref) === address) out.push(r.id); } catch { /* a row that will not open is not this person's */ }
  }
  return out;
}

async function suppressRightsMail(db, address) {
  const ids = await rightsMailFor(db, address);
  if (!ids.length) return 0;
  return suppressWhere(db, `id = ANY($1)`, [ids], "rights deletion in progress");
}

/* ---------- the match step, shared by all three kinds ---------- */

/* Which cases are this address's, right now. Already-erased cases cannot match — their
 * mapping is gone — so an access copy or a correction covers the records currently held,
 * and says so on its face. A second filing from the same address folds into the running
 * job (§3.4): other unfinished requests for the address are counted here, and the
 * deletion verification pass below is run against the address itself, so it covers
 * whatever they asked for too. */
async function matchStep(db, job, req, address) {
  if (job.steps.match) return job.steps.match.caseIds;
  const ids = await casesForAddress(db, address, { limit: 3000 });
  let folded = 0;
  const others = (await db.query(
    `SELECT r.email_enc FROM rights_requests r JOIN rights_jobs j ON j.request_id = r.id
      WHERE r.id <> $1 AND j.state NOT IN ('complete', 'failed') AND r.email_enc IS NOT NULL`, [req.id])).rows;
  for (const o of others) {
    try { if (openSecret(o.email_enc) === address) folded++; } catch { /* not this address */ }
  }
  job.steps.match = { count: ids.length, caseIds: ids, folded, at: iso(new Date()) };
  await saveJob(db, job, { steps: job.steps });
  return ids;
}

/* ---------- deletion ---------- */

/* One case's erasure, in one transaction (the caller holds a savepoint): the identity
 * mapping is purged first, so the tombstone stands whatever follows; then every row
 * tied to the case goes — messages of every version, responses and their drafts,
 * assignments, packages, reviews, replies, questions, events, receipts, links — and
 * the case row itself. Two tables keep a row but lose the link: the mail queue (its
 * rows are the record that mail was stopped) and triage. The tombstone keeps the case
 * id as a value (migration 095 dropped the foreign key for exactly this), so a later
 * restore still cannot recreate the mapping. */
async function eraseCase(db, caseId, purgeId) {
  const c = (await db.query(`SELECT spill_id FROM cases WHERE id = $1 FOR UPDATE`, [caseId])).rows[0];
  if (!c) return false;
  await purgeIdentity(db, caseId, purgeId, c.spill_id);
  await db.query(`DELETE FROM recommendation_sets WHERE assignment_id IN (SELECT id FROM assignments WHERE case_id = $1)`, [caseId]);
  await db.query(`DELETE FROM response_drafts WHERE assignment_id IN (SELECT id FROM assignments WHERE case_id = $1)`, [caseId]);
  await db.query(`DELETE FROM responses WHERE assignment_id IN (SELECT id FROM assignments WHERE case_id = $1)`, [caseId]);
  await db.query(`DELETE FROM inbound_messages WHERE case_id = $1`, [caseId]);
  await db.query(`UPDATE outbound_messages SET case_id = NULL, assignment_id = NULL WHERE case_id = $1`, [caseId]);
  await db.query(`DELETE FROM final_packages WHERE case_id = $1`, [caseId]);
  await db.query(`DELETE FROM assignments WHERE case_id = $1`, [caseId]);
  await db.query(`DELETE FROM leadership_reviews WHERE case_id = $1`, [caseId]);
  await db.query(`DELETE FROM case_checkins WHERE case_id = $1`, [caseId]);
  await db.query(`DELETE FROM case_questions WHERE case_id = $1`, [caseId]);
  await db.query(`DELETE FROM case_messages WHERE case_id = $1`, [caseId]);
  await db.query(`DELETE FROM intake_receipts WHERE case_id = $1`, [caseId]);
  await db.query(`DELETE FROM intake_dedupe WHERE case_id = $1`, [caseId]);
  await db.query(`DELETE FROM recipient_sessions WHERE case_id = $1`, [caseId]);
  await db.query(`DELETE FROM recipient_invitations WHERE case_id = $1`, [caseId]);
  await db.query(`DELETE FROM identity_reveals WHERE case_id = $1`, [caseId]);
  await db.query(`DELETE FROM supporter_strikes WHERE case_id = $1`, [caseId]);
  await db.query(`UPDATE triage_items SET case_id = NULL WHERE case_id = $1`, [caseId]);
  await db.query(`DELETE FROM identity.submitter_identities WHERE case_id = $1`, [caseId]);
  await db.query(`DELETE FROM case_events WHERE case_id = $1`, [caseId]);
  await db.query(`DELETE FROM cases WHERE id = $1`, [caseId]);
  await syncTouch(db, "identity", caseId);
  await syncTouch(db, "case_report", caseId);
  return true;
}

/* The verification pass (design §3.1 step 9): a deletion is not proven until every named
 * check comes back empty. Returns { ok } or { ok:false, waiting } — workbook lag is a
 * wait, not a failure: the job stays in verifying and the next run looks again. */
async function verifyDeletion(db, job, address) {
  const erased = job.steps.erase?.doneCases || [];
  const heldIds = (job.steps.screen?.held || []).map((x) => x.caseId);
  const checks = {};
  const remaining = await casesForAddress(db, address, { limit: 3000 });
  checks.casesGone = remaining.every((id) => heldIds.includes(id));
  if (erased.length) {
    const left = Number((await db.query(`SELECT COUNT(*)::int AS n FROM cases WHERE id = ANY($1)`, [erased])).rows[0].n);
    checks.rowsGone = left === 0;
    // Submitter mail names its case as the recipient reference (queue.mjs resolves it
    // through the identity store), so the check reads the reference, not the case link
    // the erasure has already cut.
    const mail = Number((await db.query(
      `SELECT COUNT(*)::int AS n FROM outbound_messages WHERE recipient_kind = 'submitter' AND recipient_ref = ANY($1) AND status IN ('queued','held')`, [erased.map(String)])).rows[0].n);
    checks.mailClear = mail === 0;
  } else { checks.rowsGone = true; checks.mailClear = true; }
  checks.rightsMailClear = (await rightsMailFor(db, address)).length === 0;
  // Identity Sync: the job's identity touches must have passed the consumer's cursor,
  // which is the workbook having taken the erasure (reports.mjs › identityPull acks it).
  let syncPassed = true;
  if (erased.length) {
    const maxSeq = (await db.query(
      `SELECT MAX(seq) AS s FROM sync_outbox WHERE topic = 'identity' AND record_key = ANY($1)`, [erased.map(String)])).rows[0].s;
    if (maxSeq != null) {
      const cur = (await db.query(
        `SELECT acked_seq FROM sync_cursors WHERE consumer = 'identity-sync' AND topic = 'identity'`)).rows[0];
      syncPassed = !!cur && Number(cur.acked_seq) >= Number(maxSeq);
    }
  }
  checks.syncPassed = syncPassed;
  const failing = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
  const ok = failing.length === 0;
  // Workbook lag alone is a wait, not a failure: the job stays in verifying and the
  // next run looks again. Anything else failing is a failure of the erasure itself.
  return { ok, checks, waiting: !ok && failing.length === 1 && failing[0] === "syncPassed" ? "sync" : null };
}

async function runDeletion(db, job, req, now) {
  const address = openSecret(req.email_enc);
  const steps = job.steps;
  const ids = await matchStep(db, job, req, address);

  /* (1) Suppress first: nothing for this person is sent while the erasure runs —
   * submitter mail for their cases, and any rights mail for the address. */
  job._step = "suppress";
  if (!steps.suppress) {
    let submitterMail = 0;
    if (ids.length) submitterMail = await suppressWhere(db, `case_id = ANY($1) AND recipient_kind = 'submitter'`, [ids], "rights deletion in progress");
    const rightsMail = await suppressRightsMail(db, address);
    steps.suppress = { done: true, at: iso(now), submitterMail, rightsMail };
    await saveJob(db, job, { steps });
  }

  /* (2) The safety-hold screen, in the manual purge's own vocabulary (purge.mjs): a held
   * case is not touched, and one hold never blocks the person's other cases (D-5). The
   * screen is re-run whenever the job resumes, so a hold that has cleared is picked up. */
  job._step = "screen";
  const p = await purgePreview(db, { caseIds: ids, completedOnly: false, includeClosedFlagged: true });
  const heldNow = p.items.filter((i) => i.blockerCodes.length)
    .map((i) => ({ caseId: i.caseId, spillId: i.spillId, blockers: i.blockerCodes }));
  const heldIds = heldNow.map((x) => x.caseId);
  steps.screen = { done: true, at: iso(now), held: heldNow };
  steps.erase = steps.erase || { doneCases: [] };
  await saveJob(db, job, { steps });

  /* (3) Erasure, one transaction per case, under one purge record for the request. */
  const targets = ids.filter((id) => !heldIds.includes(id) && !steps.erase.doneCases.includes(id));
  if (targets.length && !steps.purgeId) {
    const rec = (await db.query(
      `INSERT INTO identity_purges (performed_by, selection, case_count, preview_hash, note, origin)
       VALUES (NULL, $1, 0, $2, '', 'rights_request') RETURNING id`,
      [JSON.stringify({ origin: "rights_request", request: req.id }), sha256Hex(`rights:${req.id}`)])).rows[0];
    steps.purgeId = rec.id;
    await saveJob(db, job, { steps });
  }
  job._step = "erase";
  for (const caseId of targets) {
    const erased = await attempt(db, "rj_case", () => eraseCase(db, caseId, steps.purgeId));
    if (erased) steps.erase.doneCases.push(caseId);
    await saveJob(db, job, { steps });
  }
  if (steps.purgeId) {
    await db.query(`UPDATE identity_purges SET case_count = $2 WHERE id = $1`, [steps.purgeId, steps.erase.doneCases.length]);
  }

  /* (5) The suppression record: hash, date, scope — nothing else (D-2). Written for
   * every completed erasure, whether it removed cases or found none left to remove. */
  if (!steps.suppression) {
    await db.query(
      `INSERT INTO rights_suppressions (address_hash, scope) VALUES ($1, 'erasure') ON CONFLICT (address_hash) DO NOTHING`,
      [suppressionHash(address)]);
    steps.suppression = { done: true, at: iso(now) };
    await saveJob(db, job, { steps });
  }

  /* (6) Backups and the ledger: the tombstones and the SPILL-ID ledger are written, the
   * sync touches are queued, and backups are beyond use — aged out by retention, never
   * edited. The step records that this is so. */
  if (!steps.ledger) {
    steps.ledger = { done: true, at: iso(now), note: "backups: beyond use, ledger updated" };
    await saveJob(db, job, { steps });
  }

  /* Held cases remain: the customised notice carries what was deleted and what is held
   * (D-5). Once that notice has been sent the job waits in held, re-checking each run;
   * when the last hold clears, the erasure above has already run on this pass and the
   * follow-up notice is prepared below. */
  if (heldNow.length) {
    if (steps.notice?.sentAt) {
      await saveJob(db, job, { state: "held", steps, nextAttemptAt: new Date(now.getTime() + 15 * 60000) });
    } else if (steps.notice?.reason !== "followup") {
      steps.notice = { reason: "held", since: iso(now), facts: {
        deleted: steps.erase.doneCases.length,
        held: heldNow.length,
        heldReasons: [...new Set(heldNow.flatMap((x) => x.blockers))],
      } };
      await saveJob(db, job, { state: "notice_pending", steps });
    }
    return;
  }

  /* (9) The verification pass gates completion — before any notice is sent. */
  job._step = "verify";
  await saveJob(db, job, { state: "verifying", steps });
  const v = await verifyDeletion(db, job, address);
  steps.verify = { done: v.ok, at: iso(now), checks: v.checks };
  await saveJob(db, job, { steps });
  if (!v.ok) {
    if (v.waiting === "sync") {
      await saveJob(db, job, { state: "verifying", steps, nextAttemptAt: new Date(now.getTime() + 5 * 60000) });
      return;
    }
    throw new SpillError("rights.verify_failed", "the deletion could not be proven complete");
  }

  /* (8) The confirmation notice. A held case that cleared takes the customised follow-up;
   * the standard notice goes only from this verified state (§3.5). */
  if (steps.notice?.reason === "followup" && !steps.notice.sentAt) {
    await saveJob(db, job, { state: "notice_pending", steps });
    return;
  }
  if (steps.notice?.reason === "held" && steps.notice?.sentAt && steps.erase.doneCases.length) {
    // The first notice already told the person about the hold; its clearing takes the
    // follow-up, written by a person like the first.
    steps.notice = { reason: "followup", since: iso(now), facts: { deleted: steps.erase.doneCases.length, held: 0, heldReasons: [] } };
    await saveJob(db, job, { state: "notice_pending", steps });
    return;
  }
  if (!steps.notice?.outboundId) {
    const enq = await enqueue(db, {
      kind: "rights_notice_deleted", dedupeKey: `rights_notice:${job.id}:standard`,
      recipient: { kind: "rights", ref: req.email_enc },
      vars: { case_count: String(steps.erase.doneCases.length) },
      isTest: req.is_test,
    });
    steps.notice = { kind: "standard", outboundId: enq.id, enqueuedAt: iso(now) };
    steps.strip = "pending";
    await saveJob(db, job, { steps });
  }
  await finalizeJob(db, job, req);
}

/* ---------- access ---------- */

/* The access copy, assembled fresh from what is held at this moment and never stored
 * assembled (§3.2): the person's own words in every version, the screened version (D-3),
 * any statement they have had attached by a correction, the replies they emailed in, and
 * the response that was sent to them — with the facts of each SPILL. Nothing about
 * another person, no staff names or ids, no review or leadership material: the copy is
 * built only from the tables a submitter's own record lives in. */
export async function buildAccessDocument(db, req, address) {
  const ids = await casesForAddress(db, address, { limit: 3000 });
  const cases = [];
  for (const caseId of ids) {
    const c = (await db.query(
      `SELECT id, spill_id, status, received_at, closed_at, final_sent_at, primary_topic, secondary_topic
         FROM cases WHERE id = $1`, [caseId])).rows[0];
    if (!c) continue;
    const topics = (await db.query(`SELECT key, label FROM topics WHERE key = ANY($1)`, [[c.primary_topic, c.secondary_topic].filter(Boolean)])).rows;
    const topicLabel = (k) => (topics.find((t) => t.key === k) || {}).label || k;
    const messages = (await db.query(
      `SELECT kind, version, body, created_at FROM case_messages WHERE case_id = $1 ORDER BY kind, version`, [caseId])).rows;
    const replies = (await db.query(
      `SELECT body_text, received_at FROM inbound_messages WHERE case_id = $1 AND from_kind = 'recipient' ORDER BY received_at`, [caseId])).rows;
    let sent = null;
    const pkg = (await db.query(
      `SELECT response_ids, resources FROM final_packages WHERE case_id = $1 AND status = 'sent' ORDER BY created_at DESC LIMIT 1`, [caseId])).rows[0];
    if (pkg) {
      const byId = new Map();
      if (pkg.response_ids.length) {
        const rows = (await db.query(`SELECT id, body FROM responses WHERE id = ANY($1)`, [pkg.response_ids])).rows;
        for (const r of rows) byId.set(r.id, r.body);
      }
      sent = {
        responses: pkg.response_ids.map((id) => byId.get(id)).filter(Boolean),
        resources: (pkg.resources || []).map((r) => (r.snapshot && (r.snapshot.title || r.snapshot.name)) || r.resourceId || "").filter(Boolean),
      };
    }
    cases.push({
      spillId: c.spill_id, status: c.status,
      receivedAt: iso(c.received_at), closedAt: iso(c.closed_at), sentAt: iso(c.final_sent_at),
      topics: [c.primary_topic, c.secondary_topic].filter(Boolean).map(topicLabel),
      originals: messages.filter((m) => m.kind === "original").map((m) => ({ version: m.version, body: m.body, at: iso(m.created_at) })),
      screened: messages.filter((m) => m.kind === "screened").map((m) => ({ version: m.version, body: m.body, at: iso(m.created_at) })),
      statements: messages.filter((m) => m.kind === "submitter_statement").map((m) => ({ version: m.version, body: m.body, at: iso(m.created_at) })),
      replies: replies.map((r) => ({ body: r.body_text, at: iso(r.received_at) })),
      sent,
    });
  }
  return { filedAt: iso(req.filed_at), cases };
}

async function runAccess(db, job, req, now) {
  const address = openSecret(req.email_enc);
  const steps = job.steps;
  await matchStep(db, job, req, address);
  /* Assembled once here to prove the copy can be built; the assembly is discarded, and
   * the copy the person downloads is assembled again inside their delivery session. */
  job._step = "assemble";
  if (!steps.assemble) {
    const doc = await buildAccessDocument(db, req, address);
    steps.assemble = { done: true, at: iso(now), cases: doc.cases.length };
    await saveJob(db, job, { steps });
  }
  job._step = "deliver";
  if (!steps.deliver) {
    const token = randomToken(32);
    const d = (await db.query(
      `INSERT INTO rights_deliveries (request_id, token_hash, email_enc, expires_at, is_test)
       VALUES ($1, $2, $3, NOW() + ($4 * INTERVAL '1 day'), $5) RETURNING id`,
      [req.id, sha256Hex(token), req.email_enc, DELIVERY_DAYS, req.is_test])).rows[0];
    await enqueue(db, {
      kind: "rights_notice_access_ready", dedupeKey: `rights_access:${job.id}:1`,
      recipient: { kind: "rights", ref: req.email_enc },
      vars: { link_expiry_days: String(DELIVERY_DAYS) },
      sealedVars: { private_link: `${(await siteOrigin(db))}${RIGHTS_PATH}#d=${token}` },
      isTest: req.is_test,
    });
    steps.deliver = { done: true, at: iso(now), deliveryId: d.id };
    steps.verify = { done: true, at: iso(now), checks: { assembled: true, deliveryQueued: true } };
    await saveJob(db, job, { steps });
  }
  await finalizeJob(db, job, req);
}

/* Exchange a delivery link for the short access session bound to its request. The token
 * is spent by the exchange, as a filing link is. */
export async function exchangeDelivery(db, token) {
  if (!token || typeof token !== "string" || token.length > 200) throw new SpillError("link.invalid", "invalid link", { status: 400 });
  const d = (await db.query(`SELECT * FROM rights_deliveries WHERE token_hash = $1`, [sha256Hex(token)])).rows[0];
  if (!d || d.used_at) throw new SpillError("link.invalid", "invalid link", { status: 400 });
  if (new Date(d.expires_at) <= new Date()) throw new SpillError("link.expired", "link expired", { status: 410 });
  const spent = await db.query(`UPDATE rights_deliveries SET used_at = NOW() WHERE id = $1 AND used_at IS NULL RETURNING id`, [d.id]);
  if (!spent.rows.length) throw new SpillError("link.invalid", "invalid link", { status: 400 });
  const job = (await db.query(`SELECT * FROM rights_jobs WHERE request_id = $1`, [d.request_id])).rows[0];
  if (job) {
    job.steps.opened = { at: iso(new Date()) };
    await saveJob(db, job, { steps: job.steps });
  }
  return createRightsSession(db, { emailEnc: d.email_enc, purpose: "access", accessRequestId: d.request_id });
}

/* The document itself, inside the delivery session: generated at this moment, recorded
 * with a timestamp only. */
export async function accessDocument(db, session) {
  if (!session || session.purpose !== "access" || !session.access_request_id) {
    throw new SpillError("rights.session_expired", "rights session ended", { status: 401 });
  }
  const req = (await db.query(`SELECT * FROM rights_requests WHERE id = $1`, [session.access_request_id])).rows[0];
  if (!req) throw new SpillError("rights.not_found", "not found", { status: 404 });
  const doc = await buildAccessDocument(db, req, openSecret(session.email_enc));
  const job = (await db.query(`SELECT * FROM rights_jobs WHERE request_id = $1`, [req.id])).rows[0];
  if (job) {
    job.steps.generated = { at: iso(new Date()) };
    await saveJob(db, job, { steps: job.steps });
  }
  return doc;
}

/* One re-issue, asked for from the download page itself (§3.2): a fresh link to the
 * same verified address. */
export async function reissueDelivery(db, session) {
  if (!session || session.purpose !== "access" || !session.access_request_id) {
    throw new SpillError("rights.session_expired", "rights session ended", { status: 401 });
  }
  const req = (await db.query(`SELECT * FROM rights_requests WHERE id = $1`, [session.access_request_id])).rows[0];
  if (!req) throw new SpillError("rights.not_found", "not found", { status: 404 });
  const job = (await db.query(`SELECT * FROM rights_jobs WHERE request_id = $1`, [req.id])).rows[0];
  if (!job) throw new SpillError("rights.not_found", "not found", { status: 404 });
  if (job.steps.reissue) throw new SpillError("rights.reissue_used", "a new link has already been sent for this request", { status: 409 });
  /* The one re-issue is claimed in a single statement, so two calls racing cannot
   * both mint a link: the second finds the claim already recorded. The claim is the
   * re-issue record itself; if anything below fails, the action's transaction rolls
   * the claim back with it. */
  job.steps.reissue = { count: 1, at: iso(new Date()) };
  const claim = await db.query(
    `UPDATE rights_jobs SET steps = $2, updated_at = NOW() WHERE id = $1 AND NOT (steps ? 'reissue') RETURNING id`,
    [job.id, JSON.stringify(job.steps)]);
  if (!claim.rows.length) throw new SpillError("rights.reissue_used", "a new link has already been sent for this request", { status: 409 });
  const token = randomToken(32);
  await db.query(
    `INSERT INTO rights_deliveries (request_id, token_hash, email_enc, expires_at, is_test)
     VALUES ($1, $2, $3, NOW() + ($4 * INTERVAL '1 day'), $5)`,
    [req.id, sha256Hex(token), req.email_enc, DELIVERY_DAYS, req.is_test]);
  await enqueue(db, {
    kind: "rights_notice_access_ready", dedupeKey: `rights_access:${job.id}:2`,
    recipient: { kind: "rights", ref: req.email_enc },
    vars: { link_expiry_days: String(DELIVERY_DAYS) },
    sealedVars: { private_link: `${(await siteOrigin(db))}${RIGHTS_PATH}#d=${token}` },
    isTest: req.is_test,
  });
  return {};
}

/* ---------- correction ---------- */

/* The correction (design §3.3): the person's own statement is attached verbatim to each
 * of their SPILLs as a submitter_statement, labelled and dated, shown beside the
 * original wherever the original is shown; the original is never edited. An address
 * change is the only other automatic act, and only on the two-mailbox proof: the new
 * address is emailed its own one-time link, and only opening it re-keys the records.
 * A statement that attaches nowhere — no records are currently held — cannot be
 * answered by the standard words, so it waits for a person's (reason: judgement). */
async function runCorrection(db, job, req, now) {
  const address = openSecret(req.email_enc);
  const steps = job.steps;
  const ids = await matchStep(db, job, req, address);

  job._step = "statement";
  if (!steps.statement) {
    let attached = 0;
    for (const caseId of ids) {
      await attempt(db, "rj_stmt", async () => {
        const v = (await db.query(
          `SELECT COALESCE(MAX(version), 0) + 1 AS v FROM case_messages WHERE case_id = $1 AND kind = 'submitter_statement'`, [caseId])).rows[0].v;
        await db.query(
          `INSERT INTO case_messages (case_id, kind, version, body, reviewed_for_identifiers)
           VALUES ($1, 'submitter_statement', $2, $3, TRUE)`, [caseId, v, req.body]);
      });
      attached++;
    }
    steps.statement = { done: true, at: iso(now), attached };
    await saveJob(db, job, { steps });
    if (!attached) {
      steps.notice = { reason: "judgement", since: iso(now), facts: { attached: 0 } };
      await saveJob(db, job, { state: "notice_pending", steps });
      return;
    }
  }

  if (!req.new_email_enc) {
    if (!steps.address) { steps.address = { state: "not_asked" }; await saveJob(db, job, { steps }); }
  job._step = "address";
  } else if (!steps.address) {
    const token = randomToken(32);
    await db.query(
      `INSERT INTO rights_address_proofs (job_id, token_hash, new_email_enc, expires_at)
       VALUES ($1, $2, $3, NOW() + ($4 * INTERVAL '1 day'))`,
      [job.id, sha256Hex(token), req.new_email_enc, PROOF_DAYS]);
    await enqueue(db, {
      kind: "rights_address_proof", dedupeKey: `rights_proof:${job.id}:1`,
      recipient: { kind: "rights", ref: req.new_email_enc },
      vars: { link_expiry_days: String(PROOF_DAYS) },
      sealedVars: { private_link: `${(await siteOrigin(db))}${RIGHTS_PATH}#p=${token}` },
      isTest: req.is_test,
    });
    steps.address = { state: "waiting", at: iso(now) };
    // The job waits for the proof; the runner looks again when the link would have
    // expired, and completes the correction statement-only if it was never used.
    await saveJob(db, job, { steps, nextAttemptAt: new Date(now.getTime() + PROOF_DAYS * 86400000) });
    return;
  } else if (steps.address.state === "waiting") {
    // Resumed after the proof window: the link was never used.
    steps.address = { state: "expired", at: iso(now) };
    await saveJob(db, job, { steps, nextAttemptAt: null });
  }

  /* The standard notice, with the address line the outcome calls for. The verification
   * is the attachment itself: every matched SPILL carries the statement. */
  const attachedRows = ids.length
    ? Number((await db.query(
        `SELECT COUNT(DISTINCT case_id)::int AS n FROM case_messages WHERE kind = 'submitter_statement' AND case_id = ANY($1)`, [ids])).rows[0].n)
    : 0;
  steps.verify = { done: attachedRows >= (steps.statement?.attached || 0), at: iso(now), checks: { statementsAttached: attachedRows } };
  if (!steps.verify.done) throw new SpillError("rights.verify_failed", "the statement could not be found on every SPILL");
  if (!steps.notice?.outboundId) {
    /* The address line is editor copy (rights.notice.addressChanged / .addressExpired in
     * the public set), read from the published site words like the alert emails read
     * theirs — the design's §3.6 wording, changeable in the editor like every other word
     * of the notice. */
    const copy = effectiveSite((await head(db, "site")).data);
    const addressChangeLine = steps.address?.state === "proven"
      ? String(copy["rights.notice.addressChanged"] || "")
      : steps.address?.state === "expired"
        ? String(copy["rights.notice.addressExpired"] || "")
        : "";
    const enq = await enqueue(db, {
      kind: "rights_notice_correction", dedupeKey: `rights_notice:${job.id}:standard`,
      recipient: { kind: "rights", ref: req.email_enc },
      vars: { case_count: String(steps.statement?.attached || 0), address_change_line: addressChangeLine },
      isTest: req.is_test,
    });
    steps.notice = { kind: "standard", outboundId: enq.id, enqueuedAt: iso(now) };
    await saveJob(db, job, { steps });
  }
  await finalizeJob(db, job, req);
}

/* Prove the new address (the #p= link): opening it is the second mailbox's proof.
 * The re-key happens here, in this exchange's transaction — a new salt, reference and
 * sealed address per case, the old mapping replaced in the same step — and the job is
 * kicked to finish the correction and send its notice. */
export async function proveAddress(db, token) {
  if (!token || typeof token !== "string" || token.length > 200) throw new SpillError("link.invalid", "invalid link", { status: 400 });
  const p = (await db.query(`SELECT * FROM rights_address_proofs WHERE token_hash = $1`, [sha256Hex(token)])).rows[0];
  if (!p || p.used_at) throw new SpillError("link.invalid", "invalid link", { status: 400 });
  if (new Date(p.expires_at) <= new Date()) throw new SpillError("link.expired", "link expired", { status: 410 });
  const spent = await db.query(`UPDATE rights_address_proofs SET used_at = NOW() WHERE id = $1 AND used_at IS NULL RETURNING id`, [p.id]);
  if (!spent.rows.length) throw new SpillError("link.invalid", "invalid link", { status: 400 });
  const job = (await db.query(`SELECT * FROM rights_jobs WHERE id = $1`, [p.job_id])).rows[0];
  if (!job) throw new SpillError("rights.not_found", "not found", { status: 404 });
  const req = (await db.query(`SELECT * FROM rights_requests WHERE id = $1`, [job.request_id])).rows[0];
  /* The proof counts only while the job is waiting for it. A job that already
   * completed statement-only after the window closed keeps the answer it sent —
   * a late opening of the link must not move the records after the person was
   * told their address was unchanged. The throw rolls the token spend back with
   * the rest of this transaction. */
  if (!req || job.state === "complete" || job.state === "failed" || job.steps?.address?.state !== "waiting") {
    throw new SpillError("link.invalid", "invalid link", { status: 400 });
  }
  const oldAddress = openSecret(req.email_enc);
  const newAddress = openSecret(p.new_email_enc);
  const ids = await casesForAddress(db, oldAddress, { limit: 3000 });
  let rekeyed = 0;
  for (const caseId of ids) {
    await attempt(db, "rj_rekey", async () => {
      const prepared = prepareIdentity(newAddress);
      const u = await db.query(
        `UPDATE identity.submitter_identities
            SET salt = $2, submitter_ref = $3, email_enc = $4, enc_key_version = $5, hmac_key_version = $6
          WHERE case_id = $1 AND purged_at IS NULL RETURNING case_id`,
        [caseId, prepared.salt, prepared.ref, prepared.emailEnc, prepared.encVersion, prepared.macVersion]);
      if (!u.rows.length) return;
      await db.query(`UPDATE cases SET submitter_ref = $2, updated_at = NOW() WHERE id = $1`, [caseId, prepared.ref]);
      await syncTouch(db, "identity", caseId);
      rekeyed++;
    });
  }
  job.steps.address = { state: "proven", at: iso(new Date()), rekeyed };
  // Back to queued: a waiting job is claimed by its next_attempt_at, and the proof —
  // not a timer — is what this job was waiting for.
  await saveJob(db, job, { state: "queued", steps: job.steps, nextAttemptAt: null });
  await systemAudit(db, "rights.job.address_proven", job, { rekeyed });
  afterCommit("rights-job", async () => { await tx((t) => processRightsJobs(t)); });
  return {};
}

/* ---------- completion, the strip, and the customised notice ---------- */

/* A job is complete: its request is handled (by the system — handled_by stays empty and
 * the audit row names the job), and a deletion's request is marked for its strip, which
 * runs only once the notice has actually been sent (finishStrips). */
async function finalizeJob(db, job, req) {
  if (job.kind === "deletion") job.steps.strip = "pending";
  await saveJob(db, job, { state: "complete", steps: job.steps, completedAt: new Date(), nextAttemptAt: null, lastError: null });
  await db.query(
    `UPDATE rights_requests SET status = 'handled', handled_at = NOW(), version = version + 1
      WHERE id = $1 AND status = 'open'`, [req.id]);
  await systemAudit(db, "rights.job.complete", job, { kind: job.kind });
}

/* Step 7 of the deletion (§3.1): once the notice has been sent, the request strips
 * itself — the sealed address and the filer's words go, and the filing session's chain
 * with them — leaving the kind, the dates, the case counts and the purge id. */
async function finishStrip(db, job) {
  const noticeId = job.steps.notice?.outboundId;
  if (!noticeId) return;
  const m = (await db.query(`SELECT status FROM outbound_messages WHERE id = $1`, [noticeId])).rows[0];
  if (!m || !["sent", "suppressed"].includes(m.status)) return;
  const sessions = (await db.query(
    `SELECT verification_id FROM rights_sessions WHERE filed_request_id = $1`, [job.request_id])).rows;
  await db.query(`DELETE FROM rights_sessions WHERE filed_request_id = $1`, [job.request_id]);
  const vids = sessions.map((s) => s.verification_id).filter(Boolean);
  if (vids.length) await db.query(`DELETE FROM rights_verifications WHERE id = ANY($1)`, [vids]);
  await db.query(`UPDATE rights_requests SET email_enc = NULL, body = NULL, new_email_enc = NULL WHERE id = $1`, [job.request_id]);
  job.steps.strip = "done";
  await saveJob(db, job, { steps: job.steps });
  await systemAudit(db, "rights.job.strip", job, {});
}

/* The handler's draft for a customised notice: kept on the job until it is sent, never
 * in the audit log — the log records who saved and who sent, never the words. */
export async function saveNoticeDraft(db, principal, { requestId, words } = {}) {
  const job = await jobForRequest(db, requestId);
  if (job.state !== "notice_pending") throw new SpillError("rights.notice_not_pending", "this request is not waiting for a notice", { status: 409 });
  const text = String(words || "").trim();
  if (text.length > 4000) throw new SpillError("rights.notice_too_long", "at most 4000 characters");
  job.steps.notice = { ...(job.steps.notice || {}), draft: text };
  await saveJob(db, job, { steps: job.steps });
  await audit(db, { actorId: principal.personId, action: "rights.notice.draft", targetType: "rights_request", targetId: requestId });
  return {};
}

/* Send the customised notice: the fixed frame (the rights_notice_custom template) with
 * the handler's words in it, to the verified address. What happens next is the notice's
 * reason: a first held notice leaves the job waiting in held; a follow-up or a
 * judgement notice completes the job; a failure notice leaves the job failed, where an
 * Admin's re-run is the way back. */
export async function sendNotice(db, principal, { requestId } = {}) {
  const job = await jobForRequest(db, requestId);
  if (job.state !== "notice_pending") throw new SpillError("rights.notice_not_pending", "this request is not waiting for a notice", { status: 409 });
  const req = (await db.query(`SELECT * FROM rights_requests WHERE id = $1`, [job.request_id])).rows[0];
  const notice = job.steps.notice || {};
  const words = String(notice.draft || "").trim();
  if (!words) throw new SpillError("rights.notice_empty", "write the notice first");
  const seq = (notice.seq || 0) + 1;
  const enq = await enqueue(db, {
    kind: "rights_notice_custom", dedupeKey: `rights_notice_custom:${job.id}:${seq}`,
    recipient: { kind: "rights", ref: req.email_enc },
    vars: { handler_words: words, request_kind_line: { access: "see", correction: "correct", deletion: "delete" }[job.kind] || "see" },
    isTest: req.is_test,
  });
  job.steps.notice = { ...notice, draft: "", sentAt: iso(new Date()), sentBy: principal.personId, outboundId: enq.id, seq };
  await audit(db, { actorId: principal.personId, action: "rights.notice.send", targetType: "rights_request", targetId: requestId });
  if (notice.reason === "held") {
    await saveJob(db, job, { state: "held", steps: job.steps, nextAttemptAt: new Date(Date.now() + 15 * 60000) });
  } else if (notice.reason === "failed") {
    await saveJob(db, job, { state: "failed", steps: job.steps });
  } else {
    // followup (a held deletion, now fully erased and verified) or judgement (a
    // correction the standard words could not answer): the work is done; the notice
    // was the last of it.
    if (job.kind === "deletion" && !job.steps.verify?.done) {
      const v = await verifyDeletion(db, job, openSecret(req.email_enc));
      job.steps.verify = { done: v.ok, at: iso(new Date()), checks: v.checks };
      if (!v.ok) { await saveJob(db, job, { steps: job.steps }); throw new SpillError("rights.verify_failed", "the deletion could not be proven complete"); }
    }
    await finalizeJob(db, job, req);
  }
  return {};
}

/* An Admin's re-run of a failed job (design §3.5): back to queued with a clean slate of
 * attempts; the steps already done stand, so the job resumes where it stopped. */
export async function rerunJob(db, principal, { requestId } = {}) {
  const job = await jobForRequest(db, requestId);
  if (job.state !== "failed") throw new SpillError("rights.job_not_failed", "only a failed job can be re-run", { status: 409 });
  job.attempts = 0;
  await db.query(`UPDATE rights_jobs SET attempts = 0 WHERE id = $1`, [job.id]);
  await saveJob(db, job, { state: "queued", steps: job.steps, lastError: null, nextAttemptAt: null });
  await audit(db, { actorId: principal.personId, action: "rights.job.rerun", targetType: "rights_request", targetId: requestId });
  return {};
}

async function jobForRequest(db, requestId) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(requestId || ""))) {
    throw new SpillError("rights.not_found", "not found", { status: 404 });
  }
  const job = (await db.query(`SELECT * FROM rights_jobs WHERE request_id = $1`, [requestId])).rows[0];
  if (!job) throw new SpillError("rights.not_found", "not found", { status: 404 });
  return job;
}

/* ---------- failure and the runner ---------- */

/* A step that throws: the job keeps what it had done, and retries with backoff — the
 * next run, then hourly — for up to a day of attempts. Past that it stops: the notice
 * goes to a person (reason: failed), the Admin alert fires from the job's state, and
 * the Leadership screen shows Needs a person with the failed step named. */
async function recordFailure(db, job, e, now) {
  const attempts = (job.attempts || 0) + 1;
  await db.query(`UPDATE rights_jobs SET attempts = $2 WHERE id = $1`, [job.id, attempts]);
  const tag = errTag(e);
  const ageMs = now.getTime() - new Date(job.created_at).getTime();
  if (attempts >= MAX_ATTEMPTS || ageMs > 24 * 3600000) {
    if (job.steps.notice?.reason === "failed" && job.steps.notice?.sentAt) {
      await saveJob(db, job, { state: "failed", lastError: tag, nextAttemptAt: null });
    } else {
      job.steps.notice = { reason: "failed", since: iso(now), facts: { step: job._step || "work", error: tag } };
      job.steps.failedStep = job._step || "work";
      await saveJob(db, job, { state: "notice_pending", steps: job.steps, lastError: tag, nextAttemptAt: null });
    }
    await systemAudit(db, "rights.job.failed", job, { error: tag, step: job._step || "work" });
    return;
  }
  const wait = attempts <= 1 ? 5 * 60000 : 3600000;
  await saveJob(db, job, { state: "running", lastError: tag, nextAttemptAt: new Date(now.getTime() + wait) });
}

async function runJob(db, job, now) {
  const req = (await db.query(`SELECT * FROM rights_requests WHERE id = $1`, [job.request_id])).rows[0];
  if (!req) { await saveJob(db, job, { state: "failed", lastError: "request_missing", nextAttemptAt: null }); return; }
  if (job.state === "complete") { await finishStrip(db, job); return; }
  if (!req.email_enc) { await saveJob(db, job, { state: "failed", lastError: "request_stripped", nextAttemptAt: null }); return; }
  if (job.state === "queued") await saveJob(db, job, { state: "running" });
  if (job.kind === "deletion") await runDeletion(db, job, req, now);
  else if (job.kind === "access") await runAccess(db, job, req, now);
  else if (job.kind === "correction") await runCorrection(db, job, req, now);
}

/* Work the waiting jobs. Called by the worker (inside its own transaction) and by the
 * after-commit kick at filing (in a transaction of its own, from domain/rights.mjs).
 * Deletion jobs are rate-limited per run (§3.4); a job that throws is recorded on its
 * own row and never stops the run. */
export async function processRightsJobs(db, now = new Date()) {
  const jobs = (await db.query(
    `SELECT * FROM rights_jobs
      WHERE state = 'queued'
         OR (state = 'held' AND (next_attempt_at IS NULL OR next_attempt_at <= $1))
         OR (state = 'running' AND next_attempt_at IS NOT NULL AND next_attempt_at <= $1)
         OR (state = 'verifying' AND next_attempt_at IS NOT NULL AND next_attempt_at <= $1)
         OR (state = 'complete' AND steps->>'strip' = 'pending')
      ORDER BY created_at LIMIT 50`, [now])).rows;
  const out = { processed: 0, completed: 0, held: 0, failed: 0 };
  let deletions = 0;
  for (const job of jobs) {
    if (out.processed >= MAX_JOBS_PER_RUN) break;
    if (job.kind === "deletion" && job.state !== "complete" && deletions >= MAX_DELETIONS_PER_RUN) continue;
    if (job.kind === "deletion" && job.state !== "complete") deletions++;
    try {
      await attempt(db, "rj_job", () => runJob(db, job, now));
      out.processed++;
      const after = (await db.query(`SELECT state FROM rights_jobs WHERE id = $1`, [job.id])).rows[0];
      if (after?.state === "complete") out.completed++;
      if (after?.state === "held") out.held++;
      if (after?.state === "failed") out.failed++;
    } catch (e) {
      out.processed++;
      // The job's pass rolled back to its savepoint: re-read the row before recording
      // the failure, so the failure is written against the steps the database holds,
      // not the in-memory steps of a pass that no longer happened.
      try {
        const fresh = (await db.query(`SELECT * FROM rights_jobs WHERE id = $1`, [job.id])).rows[0];
        if (fresh) { fresh._step = job._step; await recordFailure(db, fresh, e, now); }
      } catch { /* the next run reads the job as it stands */ }
    }
  }
  return out;
}
