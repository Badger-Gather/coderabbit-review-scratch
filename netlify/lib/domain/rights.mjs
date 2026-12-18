/* SUBMITTER RIGHTS REQUESTS — the Privacy Policy §5 pathway (the owner's build, 5 December 2026).
 *
 * The policy promises a submitter can ask to see, correct, or delete what SPILL holds about
 * them. This is the way to make the ask. It is deliberately not advertised: the page it starts
 * on (RIGHTS_PATH) is in no navigation, list or index, and leadership hands the link to a
 * person directly.
 *
 * Verification is control of the mailbox, the same proof the SPILLer's private response link
 * relies on (site/shared/address.mjs): a permitted domain proves nothing about who owns a
 * mailbox, so the ask begins with an emailed link only that mailbox receives.
 *
 *   - requestLink answers identically whatever the typed address's history — the matching
 *     work runs after the answer (the action defers it, as recipient.lost does). An address
 *     matching no case's active identity mapping is sent nothing. Nothing on the page, in
 *     the email step's answer, or in the filed request's confirmation says whether records
 *     exist.
 *   - A link is sent only to the address on file, which is the typed address it matched —
 *     never to a different address. Sends to one address are capped per day, counted by a
 *     fingerprint that rotates daily (migration 094): it cannot profile a repeat submitter.
 *   - The link's token travels in the URL fragment, is stored only as a hash, is single-use,
 *     and expires in a day. Opening it exchanges for a short session bound to the verified
 *     address; the address itself travels sealed with the identity key (lib/identity.mjs),
 *     in the session row and the request row alike — never in a URL, a log, or this module's
 *     answers. The session files one request, for its own address only: the filed request
 *     takes its address from the session, never from anything the browser sends, and filing
 *     ends the session.
 *   - The page shows no case content and no identity data back — not even a count. A filed
 *     request is worked by the automation (domain/rights-jobs.mjs, migration 095): it
 *     stands on the Associate Directors' and Admins' Today lists (domain/work.mjs) and on
 *     the Leadership screen beside Concern Reports, which shows its state — Received,
 *     Working, Done, or Needs a person. A person stays in the work where the design puts
 *     one: writing the customised notice when a job cannot finish on the standard words,
 *     and re-running a job that failed past its retries.
 *
 * Handling follows concerns (domain/concerns.mjs): read under rights.read, handled under
 * rights.act, both fixed to the leadership duty set in permissions.mjs, so they reach the
 * Associate Directors and Admins and no one else — a platform session is refused them at the
 * router, as with concerns. Marking handled records who and when on the row; no reason is
 * asked. Unlike concerns, reads and handling here are written to the audit log (lib/audit.mjs)
 * — the log is non-identifying by construction, so a row names the reader, the action and the
 * request, never the address or the words.
 */

import { SpillError } from "../errors.mjs";
import { tx } from "../db.mjs";
import { afterCommit } from "../after-commit.mjs";
import { config, missingFor } from "../config.mjs";
import { randomToken, sha256Hex, hmacHex } from "../crypto.mjs";
import { sealSecret, openSecret, casesForAddress } from "../identity.mjs";
import { createRightsSession } from "../sessions.mjs";
import { enqueue } from "../mail/queue.mjs";
import { audit } from "../audit.mjs";
import { testingOn } from "../testing-flag.mjs";
import { siteOrigin } from "../testing-flag.mjs";
import { normalizeAddress } from "../../../site/shared/address.mjs";

export const RIGHTS_PATH = "/records-d5zqrrql6dlk05jwj9/";
export const KINDS = ["access", "correction", "deletion"];
export const MAX_WORDS = 2000;
const LINK_HOURS = 24;
const SENDS_PER_DAY = 3;

const words = (s) => String(s || "").replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
const nameOf = (p) => (p ? p.preferred_name || p.name || "" : "");
const iso = (d) => (d ? new Date(d).toISOString() : null);

/* The day's fingerprint for one address, for the send cap only: an HMAC under the identity
 * key over the day and the address. It is stable within a day and meaningless the next. */
function dayRef(address) {
  const missing = missingFor("identity");
  if (missing.length) throw new SpillError("config.missing", `identity keys missing: ${missing.join(", ")}`, { status: 503 });
  const c = config();
  const day = new Date().toISOString().slice(0, 10);
  return hmacHex(c.submitterHmacKeys[c.submitterHmacActive], `rights-verify${day}${address}`);
}

/* Ask for the verification link. Called after the answer has gone (the action defers it), so
 * its timing tells the asker nothing. Sends at most one email, to the address on file. */
export async function requestLink(db, rawAddress) {
  const norm = normalizeAddress(rawAddress);
  if (!norm.ok) return;
  const address = norm.address;
  const ids = await casesForAddress(db, address, { limit: 3000 });
  if (!ids.length) return;
  const ref = dayRef(address);
  const sent = Number((await db.query(
    `SELECT COUNT(*)::int AS n FROM rights_verifications WHERE email_day_ref = $1 AND created_at > NOW() - INTERVAL '1 day'`, [ref])).rows[0].n);
  if (sent >= SENDS_PER_DAY) return;
  const token = randomToken(32);
  const sealed = sealSecret(address);
  const isTest = await testingOn(db);
  await db.query(
    `INSERT INTO rights_verifications (token_hash, email_enc, email_day_ref, expires_at, is_test)
     VALUES ($1, $2, $3, NOW() + ($4 * INTERVAL '1 hour'), $5)`,
    [sha256Hex(token), sealed, ref, LINK_HOURS, isTest]);
  await enqueue(db, {
    kind: "rights_link", dedupeKey: `rights_link:${sha256Hex(token).slice(0, 16)}`,
    recipient: { kind: "rights", ref: sealed },
    vars: { link_expiry_hours: String(LINK_HOURS) },
    sealedVars: { private_link: `${(await siteOrigin(db))}${RIGHTS_PATH}#t=${token}` },
    isTest,
  });
}

/* Exchange a link's token for the short session bound to its verified address. The token is
 * spent by the exchange: one link files at most one request. */
export async function exchange(db, token) {
  if (!token || typeof token !== "string" || token.length > 200) throw new SpillError("link.invalid", "invalid link", { status: 400 });
  const v = (await db.query(`SELECT * FROM rights_verifications WHERE token_hash = $1`, [sha256Hex(token)])).rows[0];
  if (!v || v.used_at) throw new SpillError("link.invalid", "invalid link", { status: 400 });
  if (new Date(v.expires_at) <= new Date()) throw new SpillError("link.expired", "link expired", { status: 410 });
  const spent = await db.query(
    `UPDATE rights_verifications SET used_at = NOW() WHERE id = $1 AND used_at IS NULL RETURNING id`, [v.id]);
  if (!spent.rows.length) throw new SpillError("link.invalid", "invalid link", { status: 400 });
  return createRightsSession(db, { emailEnc: v.email_enc, verificationId: v.id });
}

/* File the request. The address comes from the verified session; the browser's word for who
 * it is counts for nothing here. Filing ends the session (sessions.mjs marks the row).
 * A correction may carry one more thing: the new address the person asks to move their
 * records to, given in the form's own field — never read out of their words. It is sealed
 * the same way and used only by the correction job's two-mailbox proof (rights-jobs.mjs).
 * Filing also creates the request's job (migration 095): the request id is the job's
 * idempotency key, the deadline is the design's seven days from filing, and an after-commit
 * kick starts the runner at once; the five-minute worker is the backstop, not the trigger. */
export async function file(db, session, { kind, body, newAddress } = {}) {
  if (session.purpose && session.purpose !== "file") throw new SpillError("rights.session_expired", "rights session ended", { status: 401 });
  if (session.filed_request_id) throw new SpillError("rights.already_filed", "this link has already filed a request", { status: 409 });
  if (!KINDS.includes(kind)) throw new SpillError("rights.bad_kind", "say what you are asking for");
  const text = words(body);
  if (!text) throw new SpillError("rights.no_words", "write what you are asking for first");
  if (text.length > MAX_WORDS) throw new SpillError("rights.too_long", `at most ${MAX_WORDS} characters`);
  let newEmailEnc = null;
  if (kind === "correction" && newAddress != null && String(newAddress).trim() !== "") {
    const norm = normalizeAddress(String(newAddress));
    if (!norm.ok) throw new SpillError("rights.bad_new_address", "that new address does not look like an email address");
    if (norm.address === openSecret(session.email_enc)) throw new SpillError("rights.bad_new_address", "that is the address your records are already under");
    newEmailEnc = sealSecret(norm.address);
  }
  const isTest = await testingOn(db);
  const r = await db.query(
    `INSERT INTO rights_requests (kind, body, email_enc, new_email_enc, is_test) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [kind, text, session.email_enc, newEmailEnc, isTest]);
  // The spend is atomic, as the exchange's is: the session row is claimed only while it
  // still carries no request, so two filings racing on one session cannot both land — the
  // loser's claim matches no row, its filing throws, and its transaction (this insert
  // included) rolls back. The check on the session object above is the polite path; this
  // guard is the proof (tier-2 review, 5 December 2026).
  const spent = await db.query(`UPDATE rights_sessions SET filed_request_id = $1, revoked_at = NOW() WHERE id = $2 AND filed_request_id IS NULL RETURNING id`, [r.rows[0].id, session.id]);
  if (!spent.rows[0]) throw new SpillError("rights.already_filed", "this link has already filed a request", { status: 409 });
  await db.query(
    `INSERT INTO rights_jobs (request_id, kind, deadline_at, is_test) VALUES ($1, $2, NOW() + INTERVAL '7 days', $3)
       ON CONFLICT (request_id) DO NOTHING`,
    [r.rows[0].id, kind, isTest]);
  // The kick (design §3.0): the runner starts when this filing commits. A dynamic import
  // keeps the two domain modules out of a static cycle — rights-jobs reads this module's
  // path and kinds. Outside a request nothing is deferred and the worker picks the job up.
  afterCommit("rights-job", async () => {
    const { processRightsJobs } = await import("./rights-jobs.mjs");
    await tx((t) => processRightsJobs(t));
  });
  return {};
}

const ROW = `r.id, r.kind, r.body, r.email_enc, r.filed_at, r.status, r.handled_at, r.is_test, r.version,
  hd.name AS handler_name, hd.preferred_name AS handler_preferred,
  j.state AS job_state, j.steps AS job_steps, j.deadline_at AS job_deadline, j.last_error AS job_error, j.id AS job_id`;

function shape(r) {
  const steps = r.job_steps || {};
  return {
    id: r.id, kind: r.kind, body: r.body,
    // The address is the handlers' to see — they answer the request at it, and a deletion is
    // run against it — and it reaches nobody else: this list is rights.read's alone. A row
    // that will not decrypt stops the read rather than guess (fail closed, as identity.mjs).
    // A completed deletion has stripped its own request (rights-jobs.mjs): the sealed
    // address and the filer's words are gone by design, and the row says so with nulls.
    email: r.email_enc ? openSecret(r.email_enc) : null,
    filedAt: iso(r.filed_at),
    status: r.status,
    handledBy: r.handled_at ? nameOf({ name: r.handler_name, preferred_name: r.handler_preferred }) : null,
    handledAt: iso(r.handled_at),
    isTest: !!r.is_test,
    version: r.version,
    // The automation's state, in the design's words: Received, Working, Done, or Needs a
    // person. A request with no job (filed before the automation) reads as Received until
    // a person handles it. The notice fields carry only what the handler needs to write
    // the customised notice: the pre-filled facts, never the draft's audit trail.
    job: r.job_id ? {
      state: r.job_state,
      deadlineAt: iso(r.job_deadline),
      lastError: r.job_error,
      held: Array.isArray(steps.screen?.held) ? steps.screen.held.map((x) => ({ spillId: x.spillId, blockers: x.blockers })) : [],
      noticeReason: steps.notice?.reason || null,
      noticeFacts: steps.notice?.facts || null,
      noticeDraft: steps.notice?.draft || "",
      deletedCount: steps.erase?.doneCases?.length ?? null,
      caseCount: steps.match?.count ?? null,
    } : null,
  };
}

/* Every request, open first, newest first within each state. Read under rights.read only; the
 * read itself is audited (who looked, when — never what they saw). */
export async function list(db, principal) {
  const rows = (await db.query(
    `SELECT ${ROW} FROM rights_requests r
       LEFT JOIN people hd ON hd.id = r.handled_by
       LEFT JOIN rights_jobs j ON j.request_id = r.id
      ORDER BY (r.status = 'open') DESC, r.filed_at DESC LIMIT 500`)).rows;
  await audit(db, { actorId: principal.personId, action: "rights.list", targetType: "rights_request", targetId: "", details: { count: rows.length } });
  return rows.map(shape);
}

/* How many requests are waiting, and when the newest was filed, for the handlers' Today list.
 * The producer in domain/work.mjs asks for rights.read before it calls this. */
export async function openWaiting(db) {
  const r = (await db.query(
    `SELECT COUNT(*)::int AS n, MAX(filed_at) AS latest, COUNT(*) FILTER (WHERE is_test)::int AS test_n
       FROM rights_requests WHERE status = 'open'`)).rows[0];
  return { count: r.n, latestAt: iso(r.latest), allTest: r.n > 0 && r.test_n === r.n };
}

/* How many customised notices are waiting for a person's words, and when the oldest was
 * filed, for the handlers' Today list (design §3.6, decision D-6): the Today item is the
 * lasting record of a notice that waits. The producer in domain/work.mjs asks for
 * rights.read before it calls this. */
export async function noticesWaiting(db) {
  const r = (await db.query(
    `SELECT COUNT(*)::int AS n, MIN(r.filed_at) AS oldest, COUNT(*) FILTER (WHERE j.is_test)::int AS test_n
       FROM rights_jobs j JOIN rights_requests r ON r.id = j.request_id
      WHERE j.state = 'notice_pending'`)).rows[0];
  return { count: r.n, latestAt: iso(r.oldest), allTest: r.n > 0 && r.test_n === r.n };
}

/* Mark one request handled: who and when, on the row, under a version lock, and in the audit
 * log. Nothing else is recorded — no note, no reason. */
export async function markHandled(db, principal, { requestId, version } = {}) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(requestId || ""))) {
    throw new SpillError("rights.not_found", "not found", { status: 404 });
  }
  const r = await db.query(
    `UPDATE rights_requests SET status = 'handled', handled_by = $2, handled_at = NOW(), version = version + 1
      WHERE id = $1 AND version = $3 AND status = 'open' RETURNING id`,
    [requestId, principal.personId, Number(version)]);
  if (!r.rows.length) {
    const cur = (await db.query(`SELECT status FROM rights_requests WHERE id = $1`, [requestId])).rows[0];
    if (!cur) throw new SpillError("rights.not_found", "not found", { status: 404 });
    if (cur.status !== "open") throw new SpillError("rights.handled", "this request is already handled", { status: 409 });
    throw new SpillError("version.conflict", "someone changed this request just now; look again", { status: 409 });
  }
  await audit(db, { actorId: principal.personId, action: "rights.handle", targetType: "rights_request", targetId: requestId });
  return {};
}
