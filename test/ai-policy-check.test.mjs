/* The AI Policy understanding check (the owner, 12 November 2026): a supporter answers three questions
 * about the Badger SPILL AI Policy before agreeing to it on SPILL. Every answer has to be right;
 * check-all-that-apply needs the exact set. The questions are the `policy.ai_check` setting — an Admin
 * edits them in Operations › Settings, the next taker sees the edit, and nobody already passed or
 * agreed is unverified by one. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId } from "./helpers.mjs";
import { AI_POLICY } from "../site/shared/ai-policy.mjs";
import { DEFAULT_AI_CHECK_QUESTIONS } from "../site/shared/ai-check.mjs";

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); });
after(async () => { await db.close(); await closeAdmin(); });

const ROBIN = "robin.newcomer@example.org";   // the fixture who has not agreed to the policy
const BLAKE = "blake.oneill@example.org";     // a supporter, agreed by fixture until cleared below
const ALEX = "alex.moreno@example.org";       // a supporter: no settings rights
const JORDAN = "jordan.rivera@example.org";   // a Response Coordinator: settings.program

const right = (questions = DEFAULT_AI_CHECK_QUESTIONS) =>
  Object.fromEntries(questions.map((q) => [q.id, q.options.filter((o) => o.correct).map((o) => o.id)]));
const agree = (ck) => api("policy.aiAgree", { version: AI_POLICY.version, agreed: true }, { cookie: ck });
const passes = async (email) => (await sql(`SELECT COUNT(*)::int AS n FROM policy_check_passes WHERE person_id = $1`, [await personId(email)]))[0].n;

let robinCk, blakeCk, jordanCk;
let edited;   // the question set as the Admin saves it in the edit test

test("before any attempt: agreeing is refused, and the questions arrive without their answers", async () => {
  robinCk = await sessionFor(ROBIN);
  const st = await api("policy.ai", {}, { cookie: robinCk });
  assert.equal(st.agreed, false);
  assert.equal(st.check.passed, false);
  assert.equal(st.check.questions.length, 3);
  assert.ok(!JSON.stringify(st.check.questions).includes("correct"), "which answers are right never leaves the server");
  assert.deepEqual(st.check.questions.map((q) => [q.id, q.type]), [["q1", "single"], ["q2", "multi"], ["q3", "single"]]);
  assert.equal(st.check.questions[0].text, DEFAULT_AI_CHECK_QUESTIONS[0].text, "the seeded questions are the owner's three");
  assert.equal((await agree(robinCk)).code, "policy.ai_check_required");
});

test("a failed attempt verifies nothing, and costs nothing to retake", async () => {
  const bad = right(); bad.q1 = ["a"];
  const res = await api("policy.aiCheck", { answers: bad }, { cookie: robinCk });
  assert.equal(res.passed, false);
  assert.equal(res.results.q1, false);
  assert.equal(res.results.q2, true, "the right ones are still counted right");
  assert.equal(await passes(ROBIN), 0, "no pass is recorded");
  assert.equal((await api("policy.ai", {}, { cookie: robinCk })).check.passed, false);
  assert.equal((await agree(robinCk)).code, "policy.ai_check_required", "agreeing is still refused");
});

test("check all that apply needs the exact set: a missing one fails it, and so does an extra one", async () => {
  const missing = right(); missing.q2 = ["a", "b"];
  const r1 = await api("policy.aiCheck", { answers: missing }, { cookie: robinCk });
  assert.equal(r1.passed, false);
  assert.equal(r1.results.q2, false, "leaving out 'polish the wording' fails the question");
  const extra = right(); extra.q2 = ["a", "b", "c", "d"];
  const r2 = await api("policy.aiCheck", { answers: extra }, { cookie: robinCk });
  assert.equal(r2.passed, false);
  assert.equal(r2.results.q2, false, "adding 'ask a Coordinator' fails it too");
  assert.equal(await passes(ROBIN), 0);
});

test("a pass is recorded once, opens agreeing, and a later failed retake takes nothing back", async () => {
  const res = await api("policy.aiCheck", { answers: right() }, { cookie: robinCk });
  assert.equal(res.passed, true, JSON.stringify(res));
  assert.deepEqual(res.results, { q1: true, q2: true, q3: true });
  assert.equal(await passes(ROBIN), 1);
  const auditRows = await sql(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'policy.ai_check_passed' AND actor_id = $1`, [await personId(ROBIN)]);
  assert.equal(auditRows[0].n, 1, "the pass is audited");
  const ok = await agree(robinCk);
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(ok.agreed, true);
  const again = await api("policy.aiCheck", { answers: { q1: ["a"], q2: [], q3: ["a"] } }, { cookie: robinCk });
  assert.equal(again.passed, false, "the retake itself is graded honestly");
  assert.equal((await api("policy.ai", {}, { cookie: robinCk })).check.passed, true, "the recorded pass stands");
  assert.equal(await passes(ROBIN), 1, "still recorded once");
});

test("the editor is an Admin's: a supporter can neither read nor save it", async () => {
  const alexCk = await sessionFor(ALEX);
  assert.equal((await api("ops.aiCheck", {}, { cookie: alexCk })).code, "perm.denied");
  assert.equal((await api("ops.aiCheck.save", { questions: DEFAULT_AI_CHECK_QUESTIONS, version: 0 }, { cookie: alexCk })).code, "perm.denied");
  jordanCk = await sessionFor(JORDAN);
  const cur = await api("ops.aiCheck", {}, { cookie: jordanCk });
  assert.equal(cur.version, 0, "nothing saved yet: the owner's three are the set");
  assert.deepEqual(cur.questions, JSON.parse(JSON.stringify(DEFAULT_AI_CHECK_QUESTIONS)));
});

test("an invalid set is refused, and so is a stale version", async () => {
  const two = JSON.parse(JSON.stringify(DEFAULT_AI_CHECK_QUESTIONS));
  two[0].options[0].correct = true;   // a single-choice question with two correct answers
  assert.equal((await api("ops.aiCheck.save", { questions: two, version: 0 }, { cookie: jordanCk })).code, "request.invalid");
  assert.equal((await api("ops.aiCheck.save", { questions: DEFAULT_AI_CHECK_QUESTIONS, version: 99 }, { cookie: jordanCk })).code, "version.conflict");
});

test("an Admin's edit — type changed, answer added — is what the next taker sees and is graded by", async () => {
  edited = JSON.parse(JSON.stringify(DEFAULT_AI_CHECK_QUESTIONS));
  edited[0].type = "multi";                       // Q1: multiple choice becomes check all that apply
  edited[0].options[0].correct = true;            // …and now two answers are correct (a and c)
  edited[2].options.push({ id: "e", text: "Allowed during finals week", correct: false });   // Q3 gains an answer
  const saved = await api("ops.aiCheck.save", { questions: edited, version: 0 }, { cookie: jordanCk });
  assert.equal(saved.version, 1, JSON.stringify(saved));

  blakeCk = await sessionFor(BLAKE);
  await sql(`DELETE FROM policy_acceptances WHERE person_id = $1`, [await personId(BLAKE)]);
  await sql(`DELETE FROM policy_check_passes WHERE person_id = $1`, [await personId(BLAKE)]);
  const st = await api("policy.ai", {}, { cookie: blakeCk });
  assert.equal(st.agreed, false);
  assert.equal(st.check.questions[0].type, "multi", "the next taker sees the type change");
  assert.equal(st.check.questions[2].options.length, 5, "and the added answer");

  const old = await api("policy.aiCheck", { answers: right() }, { cookie: blakeCk });
  assert.equal(old.passed, false, "the old right answers no longer pass");
  assert.equal(old.results.q1, false);
  const now = await api("policy.aiCheck", { answers: right(edited) }, { cookie: blakeCk });
  assert.equal(now.passed, true, "the edited set is what grades");
  assert.equal((await agree(blakeCk)).ok, true);
});

test("the edit unverified nobody: passes and agreements already recorded stand", async () => {
  const robin = await api("policy.ai", {}, { cookie: robinCk });
  assert.equal(robin.agreed, true, "Robin agreed under the old questions and still has");
  assert.equal(robin.check.passed, true, "Robin's pass stands too");
  assert.equal(await passes(ROBIN), 1);
  const history = await sql(`SELECT reason FROM settings_history WHERE key = 'policy.ai_check' ORDER BY version`);
  assert.equal(history.length, 1, "the save is in the setting's own history");
  assert.equal(history[0].reason, "AI Policy check questions changed");
  const changes = await sql(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'settings.change' AND target_id = 'policy.ai_check'`);
  assert.equal(changes[0].n, 1, "and in the audit log");
});
