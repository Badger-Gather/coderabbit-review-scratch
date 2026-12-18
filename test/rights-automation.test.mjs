/* RIGHTS-REQUEST AUTOMATION (built 6 December 2026 on the 094 feature).
 *
 * What is proven here, per the design's own standard — a deletion is not proven until
 * the verification pass's named checks come back empty:
 *   - a deletion erases the case and everything tied to it, writes the tombstone and
 *     the suppression record, and does NOT complete until Identity Sync has taken the
 *     erasure (workbook lag holds the job in verifying); only then does the standard
 *     notice go out, and the request strips itself after the notice is sent;
 *   - a held SPILL is not touched: the job waits on a customised notice, the notice is
 *     written and sent by a handler (and only by rights.act), the job then waits in
 *     held, and when the hold clears the rest is erased and a follow-up notice
 *     completes it;
 *   - an access copy is delivered by a one-time link, is assembled inside the session
 *     (original, screened version, and the sent response), allows one re-issue, and an
 *     access session cannot file;
 *   - a correction attaches the person's statement verbatim, and an address change
 *     happens only on the second mailbox's proof — or not at all when the proof link
 *     lapses, which the notice then says;
 *   - a step that fails leaves the job retrying, and the job resumes and completes
 *     once the cause is gone;
 *   - the suppression record never blocks a new SPILL from the same address.
 */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sessionFor, sql, cookieValue, setSettingRaw, mailTo, outbox, drain, service, SERVICE } from "./helpers.mjs";
import { newCase, caseReadyToSend } from "./flow.mjs";

process.env.SPILL_SUPPRESSION_KEY = "test-suppression-key-0123456789abcdef";

const AD = "priya.natarajan@example.org";
const RC = "jordan.rivera@example.org";
const ACCOUNT = "fictional.rightsauto.master@example.org";
const START = "fictional-start-rightsauto";

const DEL = "fictional.autodel@wisc.edu";
const HELD = "fictional.autoheld@wisc.edu";
const ACC = "fictional.autoaccess@wisc.edu";
const COR = "fictional.autocorrect@wisc.edu";
const NEW = "fictional.autonew@wisc.edu";
const EXP = "fictional.autoexp@wisc.edu";
const EXPNEW = "fictional.autoexpnew@wisc.edu";
const FAIL = "fictional.autofail@wisc.edu";
const STMT = "ZQX-correction-words-4417 the date in my SPILL is wrong.";

let db;
before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  db = await freshDatabase(); await loadApp(); await seed();
  await seedMasterAccount(ACCOUNT, START);
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
});
after(async () => { await db.close(); await closeAdmin(); });

const tokenFrom = (msg, frag) => new RegExp(`#${frag}=([A-Za-z0-9_-]{20,200})`).exec(msg.text || "")?.[1];

async function verifiedCookieFor(email) {
  // Every test files from the same address, and the link step is capped per network
  // address per hour (ratelimit.mjs): clear the rights buckets so one test's filings
  // do not spend another's allowance.
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'rights.%'`);
  await api("rights.requestLink", { email, captchaToken: "ok" });
  // The link request does its matching work after the answer (the action defers it), so
  // the email lands a moment later: poll the drain until it does.
  let msg = null;
  for (let i = 0; i < 40 && !msg; i++) {
    await drain();
    msg = mailTo(email).find((m) => m.subject === "Your Badger SPILL request link" && tokenFrom(m, "t"));
    if (!msg) await new Promise((r) => setTimeout(r, 50));
  }
  assert.ok(msg, `a verification email reached ${email}`);
  const r = await api("rights.exchange", { token: tokenFrom(msg, "t") });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, "__Host-spill_rights");
}

async function fileRequest(email, body) {
  const cookie = await verifiedCookieFor(email);
  const filed = await api("rights.file", body, { cookie });
  assert.equal(filed.ok, true, JSON.stringify(filed));
  const rows = await sql(`SELECT * FROM rights_requests WHERE kind = $1 ORDER BY filed_at DESC LIMIT 1`, [body.kind]);
  return rows[0];
}

const jobOf = async (requestId) => (await sql(`SELECT * FROM rights_jobs WHERE request_id = $1`, [requestId]))[0];

async function runJobs() {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { processRightsJobs } = await import("../netlify/lib/domain/rights-jobs.mjs");
  // Thirty minutes on: a verifying job's wait for the sync, and a retry's backoff, are due
  // by the next worker run — the tests stand in for those runs, clock included.
  return tx((t) => processRightsJobs(t, new Date(Date.now() + 30 * 60000)));
}

/* Identity Sync takes the erasure: pull the changes (the real consumer path), then ack
 * to the outbox's current end — the cursor row is the workbook's receipt. */
async function ackIdentity() {
  await service("identity.pull", { cursor: null }, SERVICE.identity);
  await sql(
    `INSERT INTO sync_cursors (consumer, topic, acked_seq, acked_at) VALUES ('identity-sync', 'identity', (SELECT COALESCE(MAX(seq), 0) FROM sync_outbox), NOW())
       ON CONFLICT (consumer, topic) DO UPDATE SET acked_seq = EXCLUDED.acked_seq, acked_at = NOW()`);
}

const closeCase = (caseId) => sql(`UPDATE cases SET status = 'closed', closed_at = NOW() WHERE id = $1`, [caseId]);

test("deletion: erasure is total, completion waits for Identity Sync, the notice follows, the request strips itself", async () => {
  const c = await newCase({ email: DEL });
  await closeCase(c.caseId);
  await drain();
  const req = await fileRequest(DEL, { kind: "deletion", body: "delete what you hold about me" });

  // The filing kick ran the job: the erasure is done, but the job must not be complete —
  // Identity Sync has not taken the erasure yet (the verification pass's workbook check).
  let job = await jobOf(req.id);
  assert.equal(job.state, "verifying", `job waits for the sync, got ${job.state}`);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM cases WHERE id = $1`, [c.caseId]))[0].n, 0, "the case row is gone");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM case_messages WHERE case_id = $1`, [c.caseId]))[0].n, 0, "every message version is gone");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM identity.submitter_identities WHERE case_id = $1`, [c.caseId]))[0].n, 0, "the identity mapping row is gone");
  const tomb = await sql(`SELECT * FROM identity_tombstones WHERE case_id = $1`, [c.caseId]);
  assert.equal(tomb.length, 1, "the tombstone outlives the case row, holding the case id as a value");
  assert.equal((await sql(`SELECT origin FROM identity_purges WHERE id = $1`, [tomb[0].purge_id]))[0].origin, "rights_request");
  assert.equal(mailTo(DEL).filter((m) => m.subject === "Your Badger SPILL records request is complete").length, 0, "no notice before the verification passes");

  await ackIdentity();
  await runJobs();
  job = await jobOf(req.id);
  assert.equal(job.state, "complete", `job completes once the sync has taken the erasure, got ${job.state}`);
  assert.equal(job.steps.verify.done, true);
  assert.deepEqual(Object.values(job.steps.verify.checks), [true, true, true, true, true], "every named check came back empty");
  const { suppressionHash } = await import("../netlify/lib/domain/rights-jobs.mjs");
  const sup = await sql(`SELECT * FROM rights_suppressions WHERE address_hash = $1`, [suppressionHash(DEL)]);
  assert.equal(sup.length, 1, "the suppression record stands: hash, date, scope — nothing else");
  assert.deepEqual(Object.keys(sup[0]).sort(), ["address_hash", "created_at", "id", "scope"]);
  assert.equal((await sql(`SELECT status FROM rights_requests WHERE id = $1`, [req.id]))[0].status, "handled");

  await drain();
  const notice = mailTo(DEL).find((m) => m.subject === "Your Badger SPILL records request is complete");
  assert.ok(notice, "the standard deletion notice was sent");
  assert.match(notice.text, /one-way scrambled code/, "the notice discloses the kept code in plain words");
  assert.doesNotMatch(notice.text, /anonymous|deidentified/i, "the kept code is never called anonymous or deidentified");

  await runJobs();
  const stripped = (await sql(`SELECT email_enc, body FROM rights_requests WHERE id = $1`, [req.id]))[0];
  assert.equal(stripped.email_enc, null, "the request stripped its sealed address after the notice was sent");
  assert.equal(stripped.body, null, "the request stripped the filer's words");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM rights_sessions WHERE filed_request_id = $1`, [req.id]))[0].n, 0, "the filing session's chain is gone");

  // The suppression record never blocks the person: a new SPILL from the same address
  // is taken exactly as before.
  const again = await newCase({ email: DEL });
  assert.ok(again.caseId, "a new SPILL from the erased address is accepted");
});

test("held SPILL: nothing is touched, a handler's notice carries it, and clearing the hold finishes the deletion", async () => {
  const c = await newCase({ email: HELD });   // awaiting_screening: the workflow is still open
  await drain();
  const req = await fileRequest(HELD, { kind: "deletion", body: "delete what you hold about me" });
  let job = await jobOf(req.id);
  assert.equal(job.state, "notice_pending", `a held case takes the customised track, got ${job.state}`);
  assert.equal(job.steps.notice.reason, "held");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM cases WHERE id = $1`, [c.caseId]))[0].n, 1, "the held case is untouched");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM case_messages WHERE case_id = $1`, [c.caseId]))[0].n >= 1, true, "its messages are untouched");

  const { noticesWaiting } = await import("../netlify/lib/domain/rights.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  assert.equal((await tx((t) => noticesWaiting(t))).count, 1, "the Today notices count sees the waiting notice");

  // Only rights.act may write or send; a Coordinator is refused both.
  const rc = await sessionFor(RC);
  assert.equal((await api("rights.noticeDraft", { requestId: req.id, words: "words" }, { cookie: rc })).ok, false);
  assert.equal((await api("rights.noticeSend", { requestId: req.id }, { cookie: rc })).ok, false);

  const ad = await sessionFor(AD);
  const words = "One of your SPILLs is still being worked on, so it cannot be deleted yet. It will be deleted as soon as that work closes, and we will write to you again then.";
  assert.equal((await api("rights.noticeDraft", { requestId: req.id, words }, { cookie: ad })).ok, true);
  assert.equal((await api("rights.noticeSend", { requestId: req.id }, { cookie: ad })).ok, true);
  await drain();
  const custom = mailTo(HELD).find((m) => m.subject === "About your Badger SPILL records request");
  assert.ok(custom, "the customised notice was sent inside its fixed frame");
  assert.match(custom.text, /still being worked on/, "the handler's words are in it");
  job = await jobOf(req.id);
  assert.equal(job.state, "held", "after the notice, the job waits in held");
  const auditRows = await sql(`SELECT action FROM audit_log WHERE action LIKE 'rights.notice%' ORDER BY id`);
  assert.ok(auditRows.some((r) => r.action === "rights.notice.send"), "the send is audited");
  assert.ok(!JSON.stringify(auditRows).includes("still being worked on"), "the audit log never carries the words");

  // The hold clears; the next runs erase the rest and ask for the follow-up notice.
  await closeCase(c.caseId);
  await runJobs();
  await ackIdentity();
  await sql(`UPDATE rights_jobs SET next_attempt_at = NOW() - INTERVAL '1 minute' WHERE id = $1`, [job.id]);
  await runJobs();
  job = await jobOf(req.id);
  assert.equal(job.state, "notice_pending", `the clearing takes the follow-up notice, got ${job.state}`);
  assert.equal(job.steps.notice.reason, "followup");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM cases WHERE id = $1`, [c.caseId]))[0].n, 0, "the held case is now erased");

  assert.equal((await api("rights.noticeDraft", { requestId: req.id, words: "The SPILL that was held has now been deleted as well." }, { cookie: ad })).ok, true);
  assert.equal((await api("rights.noticeSend", { requestId: req.id }, { cookie: ad })).ok, true);
  job = await jobOf(req.id);
  assert.equal(job.state, "complete", "the follow-up notice completes the job");
  await drain();
  await runJobs();
  assert.equal((await sql(`SELECT email_enc FROM rights_requests WHERE id = $1`, [req.id]))[0].email_enc, null, "the request strips itself once the follow-up has been sent");
});

test("access: the copy is delivered by a one-time link and assembled inside the session", async () => {
  const s = await caseReadyToSend({ email: ACC });
  await sql(`UPDATE final_packages SET status = 'sent' WHERE case_id = $1`, [s.caseId]);
  await sql(`UPDATE cases SET status = 'sent', final_sent_at = NOW() WHERE id = $1`, [s.caseId]);
  await drain();
  const req = await fileRequest(ACC, { kind: "access", body: "send me a copy of my records" });
  const job = await jobOf(req.id);
  assert.equal(job.state, "complete", `the access job completes on delivery, got ${job.state}`);

  await drain();
  const ready = mailTo(ACC).find((m) => m.subject === "Your Badger SPILL records are ready" && tokenFrom(m, "d"));
  assert.ok(ready, "the delivery email carries the one-time link");
  const ex = await api("rights.accessExchange", { token: tokenFrom(ready, "d") });
  assert.equal(ex.ok, true, JSON.stringify(ex));
  const cookie = cookieValue(ex.setCookies, "__Host-spill_rights");
  const doc = await api("rights.accessDocument", {}, { cookie });
  assert.equal(doc.ok, true, JSON.stringify(doc));
  assert.equal(doc.document.cases.length, 1, "the copy holds the one SPILL");
  const mine = doc.document.cases[0];
  assert.equal(mine.spillId, s.spillId);
  assert.equal(mine.originals[0].body, s.message, "the person's own words are in the copy");
  assert.ok(mine.screened.length >= 1, "the screened version is in the copy (D-3)");
  assert.ok(mine.sent && mine.sent.responses.length >= 1, "the sent response is in the copy");
  assert.ok(!JSON.stringify(doc.document).includes("submitted_by"), "no staff identifiers ride along");

  const again = await api("rights.accessExchange", { token: tokenFrom(ready, "d") });
  assert.equal(again.ok, false, "the delivery link is spent by its exchange");

  const reissue = await api("rights.accessReissue", {}, { cookie });
  assert.equal(reissue.ok, true, JSON.stringify(reissue));
  const reissue2 = await api("rights.accessReissue", {}, { cookie });
  assert.equal(reissue2.ok, false, "one re-issue only");
  assert.equal(reissue2.code, "rights.reissue_used");

  const filed = await api("rights.file", { kind: "deletion", body: "sneak" }, { cookie });
  assert.equal(filed.ok, false, "an access session cannot file a request");
});

test("correction: the statement attaches verbatim, and the address moves only on the second mailbox's proof", async () => {
  const c = await newCase({ email: COR });
  await drain();
  const req = await fileRequest(COR, { kind: "correction", body: STMT, newAddress: NEW });
  let job = await jobOf(req.id);
  assert.equal(job.steps.statement.attached, 1, "the statement was attached by the job");
  const stmt = await sql(`SELECT * FROM case_messages WHERE case_id = $1 AND kind = 'submitter_statement'`, [c.caseId]);
  assert.equal(stmt.length, 1);
  assert.equal(stmt[0].body, STMT, "the person's words, verbatim");
  const original = await sql(`SELECT body FROM case_messages WHERE case_id = $1 AND kind = 'original'`, [c.caseId]);
  assert.equal(original[0].body, c.message, "the original is never edited");

  await drain();
  const proof = mailTo(NEW).find((m) => m.subject === "Confirm your new email address for your Badger SPILL records" && tokenFrom(m, "p"));
  assert.ok(proof, "the proof link went to the NEW address");
  assert.equal(mailTo(COR).filter((m) => tokenFrom(m, "p")).length, 0, "no proof link went to the old address");

  const { casesForAddress } = await import("../netlify/lib/identity.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  assert.deepEqual(await tx((t) => casesForAddress(t, NEW)), [], "nothing sits under the new address before the proof");
  const proven = await api("rights.proveAddress", { token: tokenFrom(proof, "p") });
  assert.equal(proven.ok, true, JSON.stringify(proven));
  assert.deepEqual(await tx((t) => casesForAddress(t, NEW)), [c.caseId], "the records now sit under the new address");
  assert.deepEqual(await tx((t) => casesForAddress(t, COR)), [], "and no longer under the old one");

  job = await jobOf(req.id);
  assert.equal(job.state, "complete", `the correction completes after the proof, got ${job.state}`);
  await drain();
  const notice = mailTo(COR).find((m) => m.subject === "Your Badger SPILL correction is recorded");
  assert.ok(notice, "the correction notice went to the verified (first) address");
  assert.match(notice.text, /now the new address you confirmed/, "and says the address moved");
});

test("correction: an unused proof link completes the correction statement-only, and the notice says so", async () => {
  const c = await newCase({ email: EXP });
  await drain();
  const req = await fileRequest(EXP, { kind: "correction", body: "the topic of my SPILL is wrong", newAddress: EXPNEW });
  let job = await jobOf(req.id);
  assert.equal(job.steps.address.state, "waiting", "the job waits for the proof");
  await sql(`UPDATE rights_jobs SET next_attempt_at = NOW() - INTERVAL '1 minute' WHERE id = $1`, [job.id]);
  await runJobs();
  job = await jobOf(req.id);
  assert.equal(job.state, "complete", `the correction completes statement-only, got ${job.state}`);
  assert.equal(job.steps.address.state, "expired");
  await drain();
  const notice = mailTo(EXP).find((m) => m.subject === "Your Badger SPILL correction is recorded");
  assert.ok(notice);
  assert.match(notice.text, /link to confirm your new address was not used/, "the notice says the address is unchanged");
  const { casesForAddress } = await import("../netlify/lib/identity.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  assert.deepEqual(await tx((t) => casesForAddress(t, EXP)), [c.caseId], "the records stayed under the first address");
  // The link itself is still inside its own seven days — but the job is finished, and
  // its answer has been sent. A late opening must not move the records now.
  const proofMail = mailTo(EXPNEW).find((m) => m.subject === "Confirm your new email address for your Badger SPILL records");
  assert.ok(proofMail, "the proof email was sent");
  const token = proofMail.text.match(/#p=([A-Za-z0-9_-]+)/)[1];
  const { proveAddress } = await import("../netlify/lib/domain/rights-jobs.mjs");
  await assert.rejects(tx((t) => proveAddress(t, token)), /invalid link/, "a late proof is refused once the job has completed");
  assert.deepEqual(await tx((t) => casesForAddress(t, EXP)), [c.caseId], "the records still stayed under the first address");
  assert.deepEqual(await tx((t) => casesForAddress(t, EXPNEW)), [], "nothing moved to the new address");
});

test("a failing step leaves the job retrying, and it resumes and completes when the cause is gone", async () => {
  const c = await newCase({ email: FAIL });
  await closeCase(c.caseId);
  await drain();
  const { resetConfig } = await import("../netlify/lib/config.mjs");
  const key = process.env.SPILL_SUPPRESSION_KEY;
  delete process.env.SPILL_SUPPRESSION_KEY;
  resetConfig();
  let req;
  try {
    req = await fileRequest(FAIL, { kind: "deletion", body: "delete what you hold about me" });
  } finally {
    process.env.SPILL_SUPPRESSION_KEY = key;
    resetConfig();
  }
  let job = await jobOf(req.id);
  assert.equal(job.state, "running", `the job waits to retry, got ${job.state}`);
  assert.equal(job.attempts, 1, "the failed attempt is recorded");
  assert.ok(job.last_error, "with its error tag");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM cases WHERE id = $1`, [c.caseId]))[0].n, 1, "the failed pass rolled back: the case stands");

  await sql(`UPDATE rights_jobs SET next_attempt_at = NOW() - INTERVAL '1 minute' WHERE id = $1`, [job.id]);
  await runJobs();
  await ackIdentity();
  await sql(`UPDATE rights_jobs SET next_attempt_at = NOW() - INTERVAL '1 minute' WHERE id = $1`, [job.id]);
  await runJobs();
  job = await jobOf(req.id);
  assert.equal(job.state, "complete", `the job resumed and completed, got ${job.state}`);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM cases WHERE id = $1`, [c.caseId]))[0].n, 0, "and the erasure landed on the retry");

  // The guards around the notice and re-run doors.
  const ad = await sessionFor(AD);
  assert.equal((await api("rights.noticeSend", { requestId: req.id }, { cookie: ad })).code, "rights.notice_not_pending");
  assert.equal((await api("rights.rerun", { requestId: req.id }, { cookie: ad })).code, "rights.job_not_failed");
});
