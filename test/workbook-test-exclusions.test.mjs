/* Set 0 of the Testing Mode redesign (audit W1–W4): the operational workbook and the centre
 * console must never see test work. A test SPILL (cases.is_test), work on it, a fictional
 * trainee's practice, and mail linked to a test SPILL stay out of case_report,
 * assignment_report, practice_report and inbound_report — at the row builder and in the
 * snapshot key set — while the same rows for real work still flow. Practice mail to a
 * fictional trainee is flagged test mail, so Testing Mode captures it instead of sending it.
 * Both ways are asserted for every report. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { freshDatabase, closeAdmin, loadApp, seed, sql, service, SERVICE, setSettingRaw, personId } from "./helpers.mjs";
import { newCase, screenAndClear, offer, RC } from "./flow.mjs";

let db, pool, tx;
const S = {};
const cmd = () => `wb-test-${crypto.randomBytes(6).toString("hex")}`;

before(async () => {
  db = await freshDatabase();
  ({ viaPool: pool, tx } = await import("../netlify/lib/db.mjs"));
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
  // A practice send names a reviewer who can review practice; since 24 November 2026 that is the
  // Admin tier alone, so Jordan Rivera holds SPILL Admin standing (the confirmed label) in this file.
  const jordanId = await personId(RC);
  await sql(`UPDATE people SET intranet_roles = array_append(intranet_roles, 'SPILL Admin') WHERE id = $1`, [jordanId]);
  await sql(`INSERT INTO role_confirmations (person_id, role, status, decided_at, note) VALUES ($1, 'spill_admin', 'confirmed', NOW(), 'fictional')`, [jordanId]);
});
after(async () => { await db.close(); await closeAdmin(); });

test("setup: a real SPILL with an assignment, and a test SPILL with an assignment", async () => {
  const { buildRow } = await import("../netlify/lib/domain/reports.mjs");

  const rc = await newCase();
  S.realCaseId = rc.caseId;
  S.realSpillId = rc.spillId;
  await screenAndClear(rc.caseId);
  await offer(rc.caseId, 2);
  S.realAssignmentId = (await sql(`SELECT id FROM assignments WHERE case_id = $1 ORDER BY slot LIMIT 1`, [rc.caseId]))[0].id;

  const { recordIntake } = await import("../netlify/lib/domain/cases.mjs");
  const intake = await tx((d) => recordIntake(d, {
    address: "fictional.workbook@example.org",
    message: "This is a fictional SPILL written only for the workbook exclusion test. I have been feeling far from home this term and I am not sure who to talk to about it, so I am writing it down here to see how the words look.",
    nonce: null, isTest: true,
  }));
  S.testCaseId = intake.caseId;
  const tc = (await sql(`SELECT is_test, spill_id FROM cases WHERE id = $1`, [S.testCaseId]))[0];
  assert.equal(tc.is_test, true);
  S.testSpillId = tc.spill_id;

  const sup = (await sql(`SELECT person_id, ssid FROM assignments WHERE id = $1`, [S.realAssignmentId]))[0];
  S.testAssignmentId = (await sql(
    `INSERT INTO assignments (assignment_id, case_id, person_id, ssid, slot, type, status, reply_token)
     VALUES ($1, $2, $3, $4, 1, 'Initial', 'offered', $5) RETURNING id`,
    [`WB-TEST-${crypto.randomBytes(4).toString("hex")}`, S.testCaseId, sup.person_id, sup.ssid,
     `wbtok-${crypto.randomBytes(8).toString("hex")}`]))[0].id;

  assert.ok(await buildRow(pool(), "case_report", S.realCaseId), "the real SPILL builds a workbook row");
  assert.equal(await buildRow(pool(), "case_report", S.testCaseId), null, "the test SPILL builds no workbook row");
  assert.ok(await buildRow(pool(), "assignment_report", S.realAssignmentId), "the real assignment builds a workbook row");
  assert.equal(await buildRow(pool(), "assignment_report", S.testAssignmentId), null, "an assignment on a test SPILL builds no workbook row");
});

test("inbound mail: linked to a test SPILL stays out; real and unlinked mail still flows", async () => {
  const { buildRow } = await import("../netlify/lib/domain/reports.mjs");
  const put = async (tag, caseId) => (await sql(
    `INSERT INTO inbound_messages (provider_message_id, received_at, from_kind, case_id, classification, status)
     VALUES ($1, NOW(), 'recipient', $2, 'reply', 'triage') RETURNING id`,
    [`wb-test-${tag}-${crypto.randomBytes(4).toString("hex")}`, caseId]))[0].id;
  S.inboundReal = await put("real", S.realCaseId);
  S.inboundTest = await put("test", S.testCaseId);
  S.inboundFree = await put("free", null);

  assert.ok(await buildRow(pool(), "inbound_report", S.inboundReal), "mail on a real SPILL builds a workbook row");
  assert.equal(await buildRow(pool(), "inbound_report", S.inboundTest), null, "mail on a test SPILL builds no workbook row");
  assert.ok(await buildRow(pool(), "inbound_report", S.inboundFree), "unlinked mail still builds a workbook row");

  // Unlinked mail carrying its own test marker (migration 080 — the scenario world's
  // unmatched mail) stays out too: unlinked alone no longer means real.
  const marked = (await sql(
    `INSERT INTO inbound_messages (provider_message_id, received_at, from_kind, case_id, classification, status, is_test)
     VALUES ($1, NOW(), 'unknown', NULL, 'unmatched', 'exception', TRUE) RETURNING id`,
    [`wb-test-marked-${crypto.randomBytes(4).toString("hex")}`]))[0].id;
  assert.equal(await buildRow(pool(), "inbound_report", marked), null, "unlinked test mail builds no workbook row");
});

test("practice: a fictional trainee's attempt stays out and its mail is flagged test; a real trainee's flows", async () => {
  const { buildRow } = await import("../netlify/lib/domain/reports.mjs");
  const { sendCommand } = await import("../netlify/lib/domain/practice.mjs");
  const opts = await service("practice.options", {}, SERVICE.sync);
  assert.equal(opts.ok, true, JSON.stringify(opts).slice(0, 200));
  const jordan = await personId(RC);
  const harper = await personId("harper.quinn@example.org");
  const indigo = await personId("indigo.reyes@example.org");
  const send = (trainee) => tx((d) => sendCommand(d, {
    commandId: cmd(), actorId: jordan, personRefs: [trainee],
    scenarioVersionId: opts.scenarios[0].versionId, reviewerRef: jordan, policyVersionId: opts.currentPolicyVersionId,
  }));

  const real = await send(harper);
  S.realAttemptId = real.attempts[0].attemptId;
  assert.ok(await buildRow(pool(), "practice_report", S.realAttemptId), "a real trainee's attempt builds a workbook row");
  const realMail = (await sql(`SELECT is_test FROM outbound_messages WHERE practice_attempt_id = $1 AND kind = 'practice_assignment'`, [S.realAttemptId]))[0];
  assert.equal(realMail.is_test, false, "a real trainee's practice mail is not test mail");

  await sql(`UPDATE people SET account_kind = 'fixture' WHERE id = $1`, [indigo]);
  const fx = await send(indigo);
  S.fxAttemptId = fx.attempts[0].attemptId;
  assert.equal(await buildRow(pool(), "practice_report", S.fxAttemptId), null, "a fictional trainee's attempt builds no workbook row");
  const fxMail = (await sql(`SELECT is_test FROM outbound_messages WHERE practice_attempt_id = $1 AND kind = 'practice_assignment'`, [S.fxAttemptId]))[0];
  assert.equal(fxMail.is_test, true, "a fictional trainee's practice mail is flagged test mail, so it is captured, never sent");

  // The later practice mail carries the same flag. (The attempt is put in the offered state
  // directly: in live mail mode the dispatcher never claims test mail, so no send happens here.)
  const { accept, submit, draftFeedback, approveFeedback } = await import("../netlify/lib/domain/practice.mjs");
  await sql(`UPDATE practice_attempts SET status = 'offered', decision_due_at = NOW() + INTERVAL '12 hours' WHERE id = $1`, [S.fxAttemptId]);
  await tx((d) => accept(d, { personId: indigo }, { attemptId: S.fxAttemptId }));
  const accMail = (await sql(`SELECT is_test FROM outbound_messages WHERE practice_attempt_id = $1 AND kind = 'practice_accepted'`, [S.fxAttemptId]))[0];
  assert.equal(accMail.is_test, true, "the acceptance email to a fictional trainee is test mail");
  await sql(`UPDATE practice_attempts SET response_due_at = NOW() + INTERVAL '12 hours' WHERE id = $1`, [S.fxAttemptId]);
  await tx((d) => submit(d, { attemptId: S.fxAttemptId, actorId: indigo, body: "A fictional practice response written for the workbook exclusion test." }));
  const fb = await tx((d) => draftFeedback(d, { personId: jordan }, { attemptId: S.fxAttemptId, decision: "revise", feedback: "Fictional feedback written for the workbook exclusion test." }));
  await tx((d) => approveFeedback(d, { personId: jordan }, { feedbackId: fb.id }));
  const fbMail = (await sql(`SELECT is_test FROM outbound_messages WHERE practice_attempt_id = $1 AND kind = 'practice_feedback'`, [S.fxAttemptId]))[0];
  assert.equal(fbMail.is_test, true, "the feedback email to a fictional trainee is test mail");
});

test("snapshots: the pulled sets carry the real rows and none of the test rows", async () => {
  const { snapshot } = await import("../netlify/lib/domain/reports.mjs");
  const pull = (topic) => snapshot(pool(), { topic, limit: 2000 });

  const cases = await pull("case_report");
  assert.equal(cases.total, 1, "one SPILL is workbook-visible: the real one");
  assert.equal(cases.rows[0]["SPILL ID"], S.realSpillId);

  const asg = await pull("assignment_report");
  assert.ok(asg.total > 0, "the real SPILL's assignments are pulled");
  assert.ok(asg.rows.every((r) => r["SPILL ID"] === S.realSpillId), "no assignment on the test SPILL is pulled");

  const prac = await pull("practice_report");
  assert.equal(prac.total, 1, "one practice attempt is workbook-visible: the real trainee's");
  assert.equal(prac.rows[0]["Practice ID"], (await sql(`SELECT practice_id FROM practice_attempts WHERE id = $1`, [S.realAttemptId]))[0].practice_id);

  const inb = await pull("inbound_report");
  assert.equal(inb.total, 2, "two inbound messages are workbook-visible: the real SPILL's and the unlinked one");
  assert.ok(inb.rows.every((r) => r["SPILL ID"] !== S.testSpillId), "no mail on the test SPILL is pulled");
});

test("centre status: the counts leave out fictional people and test SPILLs", async () => {
  const centre = crypto.generateKeyPairSync("ed25519");
  const channel = await import("../netlify/lib/domain/central-channel.mjs");
  channel.setChannelKeyForTest(centre.publicKey.export({ format: "jwk" }).x);
  const FIELDS = ["v", "kind", "id", "campus", "admin", "issuedAt"];
  let seq = 0;
  const status = () => {
    const payload = { v: 1, kind: "spill-central-status", id: `wb-${++seq}`, campus: "uw-madison", admin: "Pat Platform", issuedAt: new Date().toISOString() };
    const ordered = {}; for (const f of FIELDS) ordered[f] = payload[f];
    return { payload, signature: crypto.sign(null, Buffer.from(JSON.stringify(ordered), "utf8"), centre.privateKey).toString("base64url") };
  };

  const total = Number((await sql(`SELECT COUNT(*) AS n FROM people`))[0].n);
  const out = await channel.applyStatus(pool(), status(), { cfg: { id: "uw-madison" } });
  assert.equal(out.ok, true, JSON.stringify(out).slice(0, 200));
  assert.equal(out.counts.people, total - 1, "the one fictional person (fixture, from the practice test) is not counted");
  assert.equal(out.counts.casesOpen, 1, "two SPILLs are open; only the real one is counted");
});
