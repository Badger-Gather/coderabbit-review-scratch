/* A Student Supporter's question about a SPILL (netlify/lib/domain/questions.mjs; the owner, 19 October 2026): asked
 * from a live assignment of their own, the SPILL's coordinator emailed with IDs and a link and never the words, answered
 * after a preview, the supporter emailed the same way. A reply to either email is never read as a response. With
 * leadership, nothing more is answered and the emails stand down. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, drain, outbox, setSettingRaw, personId } from "./helpers.mjs";
import { newCase, screenAndClear, offer, caseDetail, RC } from "./flow.mjs";

const OTHER_RC = "sam.okafor@example.org";
const QUESTION = "Fictional: the writer mentions a roommate twice — should my response speak to that, or stay with feeling far from home?";
const ANSWER = "Fictional: stay with what they asked about, and you can name the roommate gently.";

let db; const S = {};
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "paused");
  S.c = await newCase({ email: "fictional.questions@wisc.edu" });
  await screenAndClear(S.c.caseId);   // Jordan takes it: they are the SPILL's coordinator now
  await setSettingRaw("mail.mode", "live");
  S.asg = (await offer(S.c.caseId, 3)).filter((a) => a.email !== OTHER_RC);
  S.ck = await sessionFor(S.asg[0].email);
});
after(async () => { await db.close(); await closeAdmin(); });

const sentSince = (n) => outbox.slice(n);

test("a supporter asks from their live assignment; only the SPILL's coordinator is emailed, and never the question", async () => {
  // While the offer is still undecided there is no questions section and no asking (the owner,
  // 21 November 2026): the read says so, and the ask itself refuses. Accepting opens both.
  const undecided = await api("supporter.assignment", { id: S.asg[0].id }, { cookie: S.ck });
  assert.equal(undecided.canAsk, false);
  assert.deepEqual(undecided.questions, []);
  assert.equal((await api("supporter.question.ask", { id: S.asg[0].id, question: QUESTION }, { cookie: S.ck })).code, "question.closed");
  assert.equal((await api("supporter.accept", { id: S.asg[0].id }, { cookie: S.ck })).ok, true);
  const mark = outbox.length;
  assert.equal((await api("supporter.question.ask", { id: S.asg[0].id, question: "   " }, { cookie: S.ck })).code, "question.no_question");
  assert.equal((await api("supporter.question.ask", { id: S.asg[0].id, question: "x".repeat(2001) }, { cookie: S.ck })).code, "question.too_long");
  // Someone else's assignment is not theirs to ask from.
  assert.equal((await api("supporter.question.ask", { id: S.asg[1].id, question: QUESTION }, { cookie: S.ck })).code, "assignment.not_found");
  const r = await api("supporter.question.ask", { id: S.asg[0].id, question: QUESTION }, { cookie: S.ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.told, 1, "the coordinator working on it");
  S.q = r.id;
  await drain();
  const mail = sentSince(mark).filter((m) => m.subject.includes("a question about"));
  assert.equal(mail.length, 1);
  assert.equal(mail[0].to, RC);
  assert.ok(mail[0].text.includes(S.c.spillId) && mail[0].text.includes(S.asg[0].assignment_id));
  assert.equal(mail[0].text.includes("roommate"), false, "never the question");
  assert.equal(mail[0].text.includes("far from home"), false, "never the SPILL");
  const row = (await sql(`SELECT assignment_id, recipient_kind FROM outbound_messages WHERE kind = 'question_asked'`))[0];
  assert.equal(row.assignment_id, null, "a reply to it can't be read as a response");

  const own = await api("supporter.assignment", { id: S.asg[0].id }, { cookie: S.ck });
  assert.equal(own.canAsk, true);
  assert.deepEqual(own.questions.map((q) => [q.status, q.question]), [["open", QUESTION]]);
  const history = await sql(`SELECT details FROM case_events WHERE case_id = $1 AND event = 'question_asked'`, [S.c.caseId]);
  assert.equal(JSON.stringify(history).includes("roommate"), false, "the history keeps IDs only");
});

test("Today: the coordinator has it to answer, the other coordinator sees who has it, the supporter sees it waiting", async () => {
  const mine = (await api("work.today", {}, { cookie: await sessionFor(RC) })).items.find((x) => x.key === `question:${S.q}`);
  assert.equal(mine.state, "action");
  assert.equal(mine.ref, S.c.spillId);
  assert.equal(JSON.stringify(mine).includes("roommate"), false);
  const other = (await api("work.today", {}, { cookie: await sessionFor(OTHER_RC) })).items.find((x) => x.key === `question:${S.q}`);
  assert.equal(other.state, "waiting", "Jordan is on it");
  const theirs = (await api("work.today", {}, { cookie: S.ck })).items.find((x) => x.key === `myquestion:${S.q}`);
  assert.equal(theirs.state, "waiting");
});

test("nobody working on the SPILL: everyone who manages its offers is told; three open at once is the most", async () => {
  const rc = await sessionFor(RC);
  const d = await caseDetail(S.c.caseId, rc);
  assert.equal((await api("coord.claim", { caseId: S.c.caseId, version: d.case.version, personId: null }, { cookie: rc })).ok, true);
  const two = await api("supporter.question.ask", { id: S.asg[0].id, question: "Fictional second question." }, { cookie: S.ck });
  assert.equal(two.ok, true, JSON.stringify(two));
  assert.ok(two.told >= 2, "each Response Coordinator");
  // The rows' ids are taken now, while they are still queued: once a row settles, its stored data —
  // the question id included — is dropped with its sealed values (security audit S-7, 2026-11-12).
  const twoMail = await sql(`SELECT id FROM outbound_messages WHERE kind = 'question_asked' AND render_spec->'data'->>'questionId' = $1`, [two.id]);
  assert.equal((await api("supporter.question.ask", { id: S.asg[0].id, question: "Fictional third question." }, { cookie: S.ck })).ok, true);
  assert.equal((await api("supporter.question.ask", { id: S.asg[0].id, question: "Fictional fourth question." }, { cookie: S.ck })).code, "question.too_many");
  // Withdrawing one makes room, and its email to the coordinators stands down if it hasn't gone.
  await setSettingRaw("mail.mode", "paused");
  const pull = await api("supporter.question.withdraw", { questionId: two.id }, { cookie: S.ck });
  assert.equal(pull.ok, true, JSON.stringify(pull));
  assert.equal((await api("supporter.question.withdraw", { questionId: two.id }, { cookie: S.ck })).code, "question.not_open");
  await setSettingRaw("mail.mode", "live");
  await drain();
  const st = await sql(`SELECT DISTINCT status FROM outbound_messages WHERE id = ANY($1)`, [twoMail.map((x) => x.id)]);
  assert.deepEqual(st.map((x) => x.status), ["suppressed"]);
});

test("a coordinator answers after the preview; the supporter is emailed without the words and reads it on the assignment", async () => {
  const rc = await sessionFor(OTHER_RC);
  const d = await caseDetail(S.c.caseId, rc);
  assert.ok(d.questions.some((q) => q.id === S.q && q.status === "open" && q.question === QUESTION));
  assert.equal((await api("coord.question.answer", { questionId: S.q, answer: "" }, { cookie: rc })).code, "question.no_answer");
  // A Student Supporter can't answer.
  assert.equal((await api("coord.question.answer", { questionId: S.q, answer: ANSWER }, { cookie: S.ck })).code, "perm.denied");
  const pv = await api("coord.question.answer", { questionId: S.q, answer: ANSWER, preview: true }, { cookie: rc });
  assert.equal(pv.ok, true, JSON.stringify(pv));
  assert.equal(pv.previews.length, 1);
  assert.equal(pv.previews[0].kind, "question_answered");
  assert.equal((await sql(`SELECT status FROM case_questions WHERE id = $1`, [S.q]))[0].status, "open", "a preview changes nothing");
  const mark = outbox.length;
  assert.equal((await api("coord.question.answer", { questionId: S.q, answer: ANSWER }, { cookie: rc })).ok, true);
  assert.equal((await api("coord.question.answer", { questionId: S.q, answer: ANSWER }, { cookie: rc })).code, "question.not_open");
  await drain();
  const mail = sentSince(mark).filter((m) => m.subject.startsWith("Your question was answered"));
  assert.equal(mail.length, 1);
  assert.equal(mail[0].to, S.asg[0].email);
  assert.equal(mail[0].text.includes("roommate"), false, "never the question or the answer");
  const out = (await sql(`SELECT assignment_id, reply_token FROM outbound_messages WHERE kind = 'question_answered'`))[0];
  const asg = (await sql(`SELECT reply_token FROM assignments WHERE id = $1`, [S.asg[0].id]))[0];
  assert.equal(out.assignment_id, null);
  assert.notEqual(out.reply_token, asg.reply_token, "a reply to it is never read as their response");
  const own = await api("supporter.assignment", { id: S.asg[0].id }, { cookie: S.ck });
  const q = own.questions.find((x) => x.id === S.q);
  assert.deepEqual([q.status, q.answer, q.answeredBy], ["answered", ANSWER, "Sam"]);
  const done = (await api("work.today", {}, { cookie: S.ck })).items.find((x) => x.key === `done:answer:${S.q}`);
  assert.equal(done.state, "done");
});

test("switched off in Settings: nobody can ask, and a question already asked can still be answered", async () => {
  const rc = await sessionFor(RC);
  const listed = (await api("ops.settings", {}, { cookie: rc })).settings.find((s) => s.key === "questions.enabled");
  assert.ok(listed && listed.value === true && listed.editable, "on to start, and a Response Coordinator can change it");
  const waiting = await api("supporter.question.ask", { id: S.asg[0].id, question: "Fictional question before the switch." }, { cookie: S.ck });
  assert.equal(waiting.ok, true, JSON.stringify(waiting));
  const off = await api("ops.settings.apply", { changes: [{ key: "questions.enabled", value: false, version: listed.version }], reason: "Fictional: trying it off." }, { cookie: rc });
  assert.equal(off.ok, true, JSON.stringify(off));
  assert.equal((await api("supporter.question.ask", { id: S.asg[0].id, question: "Fictional." }, { cookie: S.ck })).code, "question.off");
  const own = await api("supporter.assignment", { id: S.asg[0].id }, { cookie: S.ck });
  assert.deepEqual([own.canAsk, own.askingOff], [false, true]);
  assert.ok(own.questions.some((q) => q.id === waiting.id && q.status === "open"), "what they asked stays");
  assert.equal((await api("coord.question.answer", { questionId: waiting.id, answer: ANSWER }, { cookie: rc })).ok, true);
  await setSettingRaw("questions.enabled", true);
  assert.equal((await api("supporter.assignment", { id: S.asg[0].id }, { cookie: S.ck })).canAsk, true);
});

test("flagged: the supporter can't ask, nothing is answered, and every waiting email stands down", async () => {
  const open = await api("supporter.question.ask", { id: S.asg[0].id, question: "Fictional question before the flag." }, { cookie: S.ck });
  assert.equal(open.ok, true);
  // Row ids first, for the same reason as above: a suppressed row no longer carries its question id.
  const openMail = await sql(`SELECT id FROM outbound_messages WHERE kind LIKE 'question_%' AND render_spec->'data'->>'questionId' = $1`, [open.id]);
  await setSettingRaw("mail.mode", "paused");
  const rc = await sessionFor(RC);
  const d = await caseDetail(S.c.caseId, rc);
  const f = await api("coord.flag", { caseId: S.c.caseId, version: d.case.version, reason: "Fictional flag reason.", urgency: "Urgent" }, { cookie: rc });
  assert.equal(f.ok, true, JSON.stringify(f));
  assert.equal((await api("supporter.question.ask", { id: S.asg[0].id, question: "Fictional." }, { cookie: S.ck })).code, "case.flagged");
  assert.equal((await api("coord.question.answer", { questionId: open.id, answer: ANSWER }, { cookie: rc })).code, "case.flagged");
  const waiting = await sql(`SELECT status FROM outbound_messages WHERE id = ANY($1)`, [openMail.map((x) => x.id)]);
  assert.ok(waiting.length && waiting.every((x) => x.status === "suppressed"));
  const own = await api("supporter.assignment", { id: S.asg[0].id }, { cookie: S.ck });
  assert.equal(own.questions, undefined, "nothing about the SPILL reaches them now");
  assert.equal((await api("work.today", {}, { cookie: rc })).items.some((x) => x.key === `question:${open.id}`), false);
  await setSettingRaw("mail.mode", "live");
});

test("asking about someone else's question, or withdrawing it, is refused", async () => {
  const other = await sessionFor(S.asg[1].email);
  assert.equal((await api("supporter.question.withdraw", { questionId: S.q }, { cookie: other })).code, "question.not_found");
  assert.ok(await personId(S.asg[1].email));
});
