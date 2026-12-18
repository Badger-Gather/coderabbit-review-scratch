/* Practice SPILL from the workbook through review to Membership activation — under the owner's
 * ruling of 24 November 2026, Practice SPILL is Admin-only: the workbook's verified actor executes
 * only with Admin standing, a plain trainee can no longer accept or answer a practice SPILL (the
 * portal refuses, and an email reply is filed as an exception that changes nothing), and readiness
 * still counts practice, so a trainee who cannot complete it cannot be activated. The data an
 * attempt leaves behind is kept throughout. Fictional accounts only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, drain, outbox, service, SERVICE, setSettingRaw, personId, wiscAlias } from "./helpers.mjs";
import { decisionDueAt } from "../site/shared/time.mjs";

let db; const S = {};
const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const KID = "test-kid-1";
function idToken(email, { aud = "test-client.apps.googleusercontent.com", exp = Math.floor(Date.now() / 1000) + 600 } = {}) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const head = enc({ alg: "RS256", kid: KID, typ: "JWT" });
  const body = enc({ iss: "https://accounts.google.com", aud, email, email_verified: true, exp, iat: exp - 600 });
  const sig = crypto.sign("RSA-SHA256", Buffer.from(`${head}.${body}`), privateKey).toString("base64url");
  return `${head}.${body}.${sig}`;
}

before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("mail.mode", "live");
  const g = await import("../netlify/lib/google-id.mjs");
  const jwk = { ...publicKey.export({ format: "jwk" }), kid: KID, alg: "RS256", use: "sig" };
  g.setGoogleFetch(async () => ({ json: async () => ({ keys: [jwk] }) }));
  S.harper = await personId("harper.quinn@example.org");
  S.indigo = await personId("indigo.reyes@example.org");
  S.jules = await personId("jules.bennett@example.org");
  S.jordan = await personId("jordan.rivera@example.org");
  // Morgan Lee (Membership Coordinator) holds SPILL Admin standing in this file — the confirmed
  // label — so the workbook and portal sends below are an Admin's. Nobody else here holds it.
  S.morgan = await personId("morgan.lee@example.org");
  await sql(`UPDATE people SET intranet_roles = array_append(intranet_roles, 'SPILL Admin') WHERE id = $1`, [S.morgan]);
  await sql(`INSERT INTO role_confirmations (person_id, role, status, decided_at, note) VALUES ($1, 'spill_admin', 'confirmed', NOW(), 'fictional')`, [S.morgan]);
});
after(async () => { await db.close(); await closeAdmin(); });

test("options list only ready trainees; preview shows recipients and the rule-based deadline", async () => {
  const o = await service("practice.options", {}, SERVICE.sync);
  assert.equal(o.ok, true);
  const ready = o.readyTrainees.map((t) => t.personRef).sort();
  assert.deepEqual(ready, [S.harper, S.indigo].sort(), "Jules (incomplete) is not ready");
  S.scenario = o.scenarios[0].versionId;
  S.policy = o.currentPolicyVersionId;
  const pv = await service("practice.preview", { personRefs: [S.harper], scenarioVersionId: S.scenario, reviewerRef: S.morgan, policyVersionId: S.policy }, SERVICE.sync);
  assert.equal(pv.ok, true, JSON.stringify(pv));
  assert.equal(pv.recipients[0].email, "harper.quinn@example.org");
  assert.ok(pv.email.text.includes("12 hours after this email is sent"));
  assert.ok(pv.email.text.includes("I’ve been having a really hard time adjusting to college"), "the owner's scenario");
});

test("an unverified workbook actor becomes a portal confirmation; a verified Admin executes once", async () => {
  const payload = { personRefs: [S.indigo], scenarioVersionId: S.scenario, reviewerRef: S.morgan, policyVersionId: S.policy };
  const pend = await service("practice.command", { commandId: "11111111-aaaa-bbbb-cccc-000000000001", ...payload, actor: { claimedEmail: "morgan.lee@example.org" } }, SERVICE.sync);
  assert.equal(pend.status, "needs_portal_confirmation");
  assert.match(pend.confirmUrl, /#\/practice-send\/confirm\//);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM practice_attempts`))[0].n, 0, "nothing sent on a claimed address");
  // A Google token for someone without the capability is refused: a plain supporter, and — since
  // 24 November 2026 — a Response Coordinator too. Practice belongs to the Admin tier alone.
  const refused = await service("practice.command", { commandId: "11111111-aaaa-bbbb-cccc-000000000002", ...payload, actor: { idToken: idToken("alex.moreno@example.org") } }, SERVICE.sync);
  assert.equal(refused.code, "practice.not_permitted");
  const refusedRc = await service("practice.command", { commandId: "11111111-aaaa-bbbb-cccc-000000000004", ...payload, actor: { idToken: idToken("jordan.rivera@example.org") } }, SERVICE.sync);
  assert.equal(refusedRc.code, "practice.not_permitted");
  // A token for the wrong audience is not proof.
  const wrongAud = await service("practice.command", { commandId: "11111111-aaaa-bbbb-cccc-000000000003", ...payload, actor: { idToken: idToken("morgan.lee@example.org", { aud: "someone-else" }) } }, SERVICE.sync);
  assert.equal(wrongAud.status, "needs_portal_confirmation");
  // Verified, with SPILL Admin standing: executes; repeats are duplicates, including from the portal.
  const body = { commandId: "22222222-aaaa-bbbb-cccc-000000000001", personRefs: [S.harper], scenarioVersionId: S.scenario, reviewerRef: S.morgan, policyVersionId: S.policy, actor: { idToken: idToken("morgan.lee@example.org") } };
  const first = await service("practice.command", body, SERVICE.sync);
  assert.equal(first.status, "executed", JSON.stringify(first));
  assert.match(first.attempts[0].practiceId, /^PRAC-\d{4}$/);
  const again = await service("practice.command", body, SERVICE.sync);
  assert.equal(again.status, "duplicate");
  const portalRepeat = await api("practice.send", { commandId: body.commandId, personRefs: body.personRefs, scenarioVersionId: S.scenario, reviewerRef: S.morgan, policyVersionId: S.policy }, { cookie: await sessionFor("morgan.lee@example.org") });
  assert.equal(portalRepeat.status, "duplicate");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM practice_attempts WHERE person_id = $1`, [S.harper]))[0].n, 1);
  await drain();
  const mails = outbox.filter((m) => m.to === "harper.quinn@example.org" && m.subject.startsWith("Your Practice SPILL"));
  assert.equal(mails.length, 1, "one practice email");
  assert.ok(mails[0].text.includes("Once you accept, you’ll have"));
  const a = (await sql(`SELECT * FROM practice_attempts WHERE person_id = $1`, [S.harper]))[0];
  assert.equal(a.status, "offered");
  // The decision window from the send, moved out of the overnight window when it lands there (G7).
  const pol = (await sql(`SELECT * FROM deadline_policies WHERE id = $1`, [a.policy_id]))[0];
  assert.equal(new Date(a.decision_due_at).toISOString(), decisionDueAt(new Date(a.offer_sent_at), a.decision_hours, pol).toISOString());
  assert.equal(a.accepted_at, null);
  S.attempt = a;
  // The portal confirmation of the pending workbook request, by the signed-in Admin.
  const conf = await api("practice.confirmPending", { commandId: "11111111-aaaa-bbbb-cccc-000000000001" }, { cookie: await sessionFor("morgan.lee@example.org") });
  assert.equal(conf.status, "executed", JSON.stringify(conf));
  const conf2 = await api("practice.confirmPending", { commandId: "11111111-aaaa-bbbb-cccc-000000000001" }, { cookie: await sessionFor("morgan.lee@example.org") });
  assert.equal(conf2.status, "duplicate");
});

test("practice is invisible to live work: no live sequence, no live counts, no live case access", async () => {
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM cases`))[0].n, 0);
  // The value, not its driver type: the real driver returns a bigint as the string "1" and the
  // local pglite driver returns the number 1, so the comparison is numeric (as the count above).
  assert.equal(Number((await sql(`SELECT next_value FROM id_sequences WHERE name = 'spill'`))[0].next_value), 1);
  const ck = await sessionFor("harper.quinn@example.org");
  const me = await api("me", {}, { cookie: ck });
  assert.equal(me.caps.includes("assignment.own"), false, "trainee cannot reach live assignments");
  assert.equal(me.practiceOpen, true, "the open attempt is still on her record");
  assert.equal((await api("supporter.assignments", {}, { cookie: ck })).code, "perm.denied");
});

test("a plain trainee is refused everywhere: the portal, an email reply, and review by a coordinator", async () => {
  // By email: the reply is filed as an exception and the attempt does not move.
  const offerMsg = outbox.find((m) => m.to === "harper.quinn@example.org" && m.subject.startsWith("Your Practice SPILL"));
  const thread = (await sql(`SELECT provider_thread_id FROM outbound_messages WHERE id = $1`, [offerMsg.id]))[0].provider_thread_id;
  const r = await service("mail.inbound", { message: { gmailMessageId: "prac-accept-1", gmailThreadId: thread, from: await wiscAlias("harper.quinn@example.org"), subject: "Re: practice",
    date: new Date().toISOString(), authenticationResults: "dmarc=pass header.from=wisc.edu", plainBody: "accept" } }, SERVICE.mail);
  assert.equal(r.disposition, "exception", JSON.stringify(r));
  const filed = (await sql(`SELECT classification, status, reason FROM inbound_messages WHERE practice_attempt_id = $1`, [S.attempt.id]))[0];
  assert.deepEqual([filed.classification, filed.status, filed.reason], ["refused", "exception", "practice.closed"]);
  let a = (await sql(`SELECT * FROM practice_attempts WHERE id = $1`, [S.attempt.id]))[0];
  assert.equal(a.status, "offered", "the email reply changed nothing");
  assert.equal(a.accepted_at, null);
  // In the portal: her own practice actions refuse, and so does a coordinator's review.
  const ck = await sessionFor("harper.quinn@example.org");
  assert.equal((await api("practice.mine", {}, { cookie: ck })).code, "perm.denied");
  assert.equal((await api("practice.accept", { id: a.id }, { cookie: ck })).code, "perm.denied");
  assert.equal((await api("practice.submit", { id: a.id, body: "Fictional practice response." }, { cookie: ck })).code, "perm.denied");
  const rc = await sessionFor("jordan.rivera@example.org");
  assert.equal((await api("practice.reviewQueue", {}, { cookie: rc })).code, "perm.denied");
  assert.equal((await api("practice.feedback.draft", { attemptId: a.id, decision: "approve", feedback: "Well done." }, { cookie: rc })).code, "perm.denied");
  // The attempt and its mail are kept, exactly as they were.
  a = (await sql(`SELECT * FROM practice_attempts WHERE id = $1`, [S.attempt.id]))[0];
  assert.equal(a.status, "offered");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM practice_responses WHERE attempt_id = $1`, [a.id]))[0].n, 0);
  await drain();
  assert.equal(outbox.filter((m) => m.subject.startsWith("Feedback on your Practice SPILL")).length, 0, "no feedback was ever sent");
});

test("readiness still counts practice: a trainee who cannot complete it cannot be activated", async () => {
  const mc = await sessionFor("morgan.lee@example.org");
  // Harper's practice SPILL stands offered and, without Admin standing, she cannot move it.
  const refusedHarper = await api("member.activate", { personId: S.harper }, { cookie: mc });
  assert.equal(refusedHarper.code, "membership.evidence_incomplete", JSON.stringify(refusedHarper));
  assert.ok(refusedHarper.missing.includes("practice"));
  // Jules is not ready either: activation refused with the missing list.
  const refused = await api("member.activate", { personId: S.jules }, { cookie: mc });
  assert.equal(refused.code, "membership.evidence_incomplete");
  assert.ok(refused.missing.includes("practice"));
  // A Response Coordinator cannot activate.
  assert.equal((await api("member.activate", { personId: S.harper }, { cookie: await sessionFor("jordan.rivera@example.org") })).code, "perm.denied");
  await drain();
  assert.equal(outbox.filter((m) => m.subject === "You’re a registered Student Supporter!").length, 0, "nobody was registered");
});
