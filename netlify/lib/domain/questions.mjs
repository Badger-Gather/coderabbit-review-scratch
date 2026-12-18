/* QUESTIONS — a Student Supporter asks the coordinators something about a SPILL they are working on, and reads the
 * answer on their assignment (the owner, 19 October 2026: "a student supporter can flag a SPILL if they just have a
 * general question that needs answering, there should be an email template to the coordinator, and a email template
 * when there is response back").
 *
 * It is not the Flag. A flag sends a SPILL to leadership and away from supporters for good (CLAUDE.md rule 7); a question
 * leaves the SPILL exactly where it is. Nothing here changes a case or an assignment.
 *
 *   ask       the supporter, from an assignment of theirs that is still live on a SPILL still with supporters. At most
 *             OPEN_MAX open at once on one assignment. The SPILL's coordinator is emailed (question_asked); while
 *             nobody is working on it, everyone who can manage its offers (case.dispatch) is.
 *   withdraw  the supporter, while it is still open.
 *   answer    anyone who can manage the SPILL's offers, while it is open and the SPILL isn't flagged. The supporter is
 *             emailed (question_answered).
 *
 * A question can quote the SPILL, so it and its answer are kept like a response: shown in the portal only. The two
 * emails carry the SPILL and assignment IDs and a portal link, never the words; an audit row or Today item never
 * carries them either. Neither email names the assignment to the mail queue (no assignmentId) and each has its own reply
 * token, not the assignment's: inbound.mjs reads a reply as a response by either, so a reply to one of these must never
 * be. It reaches Replies & exceptions like any reply nobody expected.
 *
 * Operations › Settings switches it (questions.enabled; the owner, 19 October 2026: "Have this Q&A feature be something
 * that can be toggled on or off"). Off, nobody can ask; a question already asked can still be answered or withdrawn,
 * and its emails still go, so nobody is left waiting. */

import { SpillError } from "../errors.mjs";
import { caseEvent } from "../audit.mjs";
import { enqueue, hooks } from "../mail/queue.mjs";
import { holdersOf, canUse } from "../access.mjs";
import { siteOrigin } from "../testing-flag.mjs";
import { firstName } from "./assignments.mjs";
import { getSetting } from "../settings.mjs";

export const MAX_WORDS = 2000;
export const OPEN_MAX = 3;
// An assignment its supporter has accepted and is working on, or has handed in and may still be asked
// about. Never "offered": questions open once the supporter has taken the SPILL on — the decision
// screen carries no questions section (the owner, 21 November 2026).
export const LIVE = ["accepted", "revision_requested", "submitted", "approved_response"];
const FLAGGED = ["flagged", "closed_flagged"];
const ANSWERS = "case.dispatch";

export const askingOn = async (db) => (await getSetting(db, "questions.enabled", true)) === true;

const words = (s) => String(s || "").replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
const nameOf = (p) => (p ? p.preferred_name || p.name || "" : "");

function bounded(text, what) {
  const w = words(text);
  if (!w) throw new SpillError(`question.no_${what}`, `write the ${what} first`);
  if (w.length > MAX_WORDS) throw new SpillError("question.too_long", `at most ${MAX_WORDS} characters`);
  return w;
}

/* Who hears about a new question: the SPILL's coordinator while they can still answer it, else everyone who can. */
async function answerers(db, c, askedBy) {
  if (c.current_coordinator && c.current_coordinator !== askedBy && (await canUse(db, c.current_coordinator, ANSWERS))) {
    return (await db.query(`SELECT id, name, preferred_name FROM people WHERE id = $1`, [c.current_coordinator])).rows;
  }
  return (await holdersOf(db, ANSWERS)).filter((p) => p.id !== askedBy);
}

export async function ask(db, actor, { assignmentId, question }) {
  const a = (await db.query(
    `SELECT a.id, a.assignment_id, a.person_id, a.status, a.case_id, c.status AS case_status, c.spill_id, c.is_test, c.current_coordinator
       FROM assignments a JOIN cases c ON c.id = a.case_id WHERE a.id = $1 FOR UPDATE OF a`, [assignmentId])).rows[0];
  if (!a || a.person_id !== actor.personId) throw new SpillError("assignment.not_found", "not found", { status: 404 });
  if (FLAGGED.includes(a.case_status) || a.status === "held_flagged") throw new SpillError("case.flagged", "this SPILL is with leadership");
  if (a.case_status !== "cleared" || !LIVE.includes(a.status)) throw new SpillError("question.closed", "questions can be asked only while you're working on this SPILL", { status: 409 });
  if (!(await askingOn(db))) throw new SpillError("question.off", "asking questions is switched off", { status: 409 });
  const text = bounded(question, "question");
  const open = (await db.query(`SELECT COUNT(*)::int AS n FROM case_questions WHERE assignment_id = $1 AND status = 'open'`, [a.id])).rows[0].n;
  if (open >= OPEN_MAX) throw new SpillError("question.too_many", `at most ${OPEN_MAX} questions can wait for an answer at once`, { status: 409 });
  const q = (await db.query(
    `INSERT INTO case_questions (case_id, assignment_id, asked_by, question) VALUES ($1,$2,$3,$4) RETURNING id, asked_at`,
    [a.case_id, a.id, actor.personId, text])).rows[0];
  await caseEvent(db, a.case_id, "question_asked", { actorId: actor.personId, details: { assignment: a.assignment_id, question: q.id } });
  const origin = await siteOrigin(db);
  const to = await answerers(db, a, actor.personId);
  for (const p of to) {
    await enqueue(db, {
      kind: "question_asked", dedupeKey: `question_asked:${q.id}:${p.id}`, caseId: a.case_id, isTest: a.is_test, createdBy: actor.personId,
      recipient: { kind: "person", ref: p.id }, data: { questionId: q.id },
      vars: { first_name: firstName(p), spill_id: a.spill_id, assignment_id: a.assignment_id, portal_link: `${origin}/portal/#/cases/${a.case_id}?questions=1` },
    });
  }
  return { id: q.id, askedAt: q.asked_at, told: to.length };
}

export async function withdraw(db, actor, { questionId }) {
  const q = (await db.query(`SELECT id, case_id, asked_by, status FROM case_questions WHERE id = $1 FOR UPDATE`, [questionId])).rows[0];
  if (!q || q.asked_by !== actor.personId) throw new SpillError("question.not_found", "not found", { status: 404 });
  if (q.status !== "open") throw new SpillError("question.not_open", "this question has already been answered or withdrawn", { status: 409 });
  await db.query(`UPDATE case_questions SET status = 'withdrawn', withdrawn_at = NOW() WHERE id = $1`, [q.id]);
  await caseEvent(db, q.case_id, "question_withdrawn", { actorId: actor.personId, details: { question: q.id } });
  return {};
}

export async function answer(db, actor, { questionId, answer: reply }) {
  const q = (await db.query(
    `SELECT q.id, q.case_id, q.assignment_id, q.asked_by, q.status, c.status AS case_status, c.is_test, a.assignment_id AS assignment_ref
       FROM case_questions q JOIN cases c ON c.id = q.case_id JOIN assignments a ON a.id = q.assignment_id WHERE q.id = $1 FOR UPDATE OF q`, [questionId])).rows[0];
  if (!q) throw new SpillError("question.not_found", "not found", { status: 404 });
  // With leadership, nothing more reaches the supporter about this SPILL (rule 7).
  if (FLAGGED.includes(q.case_status)) throw new SpillError("case.flagged", "this SPILL is with leadership");
  if (q.status !== "open") throw new SpillError("question.not_open", "this question has already been answered or withdrawn", { status: 409 });
  const text = bounded(reply, "answer");
  await db.query(`UPDATE case_questions SET status = 'answered', answer = $2, answered_by = $3, answered_at = NOW() WHERE id = $1`, [q.id, text, actor.personId]);
  await caseEvent(db, q.case_id, "question_answered", { actorId: actor.personId, details: { assignment: q.assignment_ref, question: q.id } });
  const p = (await db.query(`SELECT id, name, preferred_name FROM people WHERE id = $1`, [q.asked_by])).rows[0];
  await enqueue(db, {
    kind: "question_answered", dedupeKey: `question_answered:${q.id}`, caseId: q.case_id, isTest: q.is_test,
    createdBy: actor.personId, recipient: { kind: "person", ref: q.asked_by }, data: { questionId: q.id },
    vars: { first_name: firstName(p), assignment_id: q.assignment_ref, assignment_link: `${(await siteOrigin(db))}/portal/#/assignments/${q.assignment_id}` },
  });
  return {};
}

const view = (r) => ({ id: r.id, question: r.question, askedAt: r.asked_at, status: r.status, answer: r.answer || "", answeredAt: r.answered_at,
  answeredBy: r.answered_by ? nameOf({ name: r.answerer_name, preferred_name: r.answerer_pref }) : "", withdrawnAt: r.withdrawn_at });

/* The supporter's own questions on one assignment, oldest first. */
export async function forAssignment(db, assignmentId) {
  return (await db.query(
    `SELECT q.*, ap.name AS answerer_name, ap.preferred_name AS answerer_pref FROM case_questions q LEFT JOIN people ap ON ap.id = q.answered_by
      WHERE q.assignment_id = $1 ORDER BY q.asked_at`, [assignmentId])).rows.map(view);
}

/* Every question on a SPILL, for its coordinators: open first, then the rest, newest first. */
export async function forCase(db, caseId) {
  return (await db.query(
    `SELECT q.*, a.assignment_id AS assignment_ref, p.name AS asker_name, p.preferred_name AS asker_pref, ap.name AS answerer_name, ap.preferred_name AS answerer_pref
       FROM case_questions q JOIN assignments a ON a.id = q.assignment_id JOIN people p ON p.id = q.asked_by LEFT JOIN people ap ON ap.id = q.answered_by
      WHERE q.case_id = $1 ORDER BY (q.status = 'open') DESC, q.asked_at DESC`, [caseId])).rows
    .map((r) => ({ ...view(r), assignmentId: r.assignment_ref, askedBy: nameOf({ name: r.asker_name, preferred_name: r.asker_pref }) }));
}

/* ---------- the two emails stand down once they no longer help ---------- */

const questionOf = async (db, msg) => {
  const id = msg.render_spec && msg.render_spec.data && msg.render_spec.data.questionId;
  if (!id) return null;
  return (await db.query(
    `SELECT q.status, c.status AS case_status, a.status AS assignment_status FROM case_questions q JOIN cases c ON c.id = q.case_id
       JOIN assignments a ON a.id = q.assignment_id WHERE q.id = $1`, [id])).rows[0] || null;
};

hooks.preSend.question_asked = async (db, msg) => {
  const q = await questionOf(db, msg);
  if (!q) return { suppress: "question missing" };
  if (FLAGGED.includes(q.case_status)) return { suppress: "case flagged for leadership review" };
  if (q.status !== "open") return { suppress: "already answered or withdrawn" };
  return null;
};

hooks.preSend.question_answered = async (db, msg) => {
  const q = await questionOf(db, msg);
  if (!q) return { suppress: "question missing" };
  if (FLAGGED.includes(q.case_status) || q.assignment_status === "held_flagged") return { suppress: "case flagged for leadership review" };
  if (["cancelled", "withdrawn_proposal"].includes(q.assignment_status)) return { suppress: "this assignment is no longer open" };
  return null;
};
