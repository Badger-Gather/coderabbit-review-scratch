/* THE SERVER'S OWN ANSWER KEY for the training tracks' Quick Checks.
 *
 * TRAINING-GATE, 14 November 2026. Until today a Quick Check was graded by the page that
 * presented it: the module data served to the browser carried each question's correct
 * answer, `wireQuiz` in repo/assets/js/app.js counted right answers in the page, and the
 * only write the server ever saw was the item tick once the page decided the section was
 * done. There was no answer field in the API at all, so a member who sent the tick
 * directly completed the check — and with it, through the batch door, the whole
 * requirement — without answering a question (CONNECT-TRAINING-GATE-AUDIT-2026-11-13).
 *
 * This file is where the key now lives. The effective check for a module is resolved
 * exactly the way the client's own `modQuiz` resolves it — a director's edited copy in
 * the `quizov` store when a non-empty one is stored, the module's authored copy
 * otherwise — except that both halves of that rule are read HERE, from stores only the
 * server holds: `quizov` is a kv row, and the authored copies live in the gated content
 * (netlify/lib/builtin-content.mjs), which the publish build derives into this bundle
 * and refuses to copy to the CDN. `quizCheck` (netlify/actions/training.mjs) grades
 * against what this file returns and is the only writer of a check's progress row;
 * content.mjs refuses the tick on both item doors and no longer serves the `answer`
 * field to a member at all (see moduleContent and the `quiz` read there).
 *
 * THE PASS BAR IS THE TRACK'S OWN. A track carries `quizPassBar` in its data: unset or
 * true means every question right; false (the competencies track) means every question
 * ANSWERED, right or wrong — that track was configured to unlock on answering, and this
 * change moves WHO decides from the page to the server without moving WHAT is decided.
 * Grading still reports each answer's correctness either way, because the page's
 * feedback — the explanation after a right or a wrong pick — is built on it. */

import { kvGet } from "./store.mjs";
import { gatedContentOf } from "./builtin-content.mjs";

/* The check a (track, module) pair presents, with the track's pass bar — or null when
   that module has no check to answer: an unknown track, an unknown module, or a module
   whose authored copy and edited copy are both empty. */
export async function effectiveQuiz(trackId, moduleId) {
  const track = gatedContentOf(String(trackId || ""));
  if (!track || !Array.isArray(track.modules)) return null;
  const mod = track.modules.find((m) => m && m.id === String(moduleId || ""));
  if (!mod) return null;
  const store = (await kvGet("quizov", {})) || {};
  const ov = store[`${trackId}:${moduleId}`];
  const quiz = (Array.isArray(ov) && ov.length) ? ov : (Array.isArray(mod.quiz) ? mod.quiz : []);
  if (!quiz.length) return null;
  return { quiz, passBar: track.quizPassBar !== false };
}

/* Grade one set of picks against the check. `answers` is aligned with the question
   list by position, the same alignment the page renders by: an entry is the index of
   the option picked, or null (or absent) for a question not yet answered. The verdict
   per question is true, false, or null for unanswered — the page marks a wrong pick
   and shows that question's wrong-answer explanation from the false, exactly as it
   used to from its own comparison, and learns nothing it did not learn before: a
   member could always discover a right answer by trying each option and reading the
   feedback. What they could never legitimately do is have the completion RECORDED
   without the server reaching the pass below. */
export function gradeQuiz(quiz, answers) {
  const picks = Array.isArray(answers) ? answers : [];
  const results = quiz.map((q, i) => {
    const p = picks[i];
    if (p == null) return null;
    return Number(p) === Number(q && q.answer);
  });
  return {
    results,
    right: results.filter((r) => r === true).length,
    answered: results.filter((r) => r !== null).length,
    total: quiz.length,
  };
}

/* Whether a graded set passes, under the track's own bar (see the header): with the
   bar, every question right; without it, every question answered. */
export const quizPassed = (grade, passBar) =>
  passBar ? grade.right === grade.total : grade.answered === grade.total;

/* Whether a set of picks is shaped like an answer to this check at all: an array no
   longer than the question list, every entry either unanswered or the index of an
   option that question actually offers. Anything else is not a bad score — it is not
   an answer set, and quizCheck refuses it rather than grading a shape it was never
   shown. */
export function answersFit(quiz, answers) {
  if (!Array.isArray(answers) || answers.length > quiz.length) return false;
  return answers.every((p, i) => {
    if (p == null) return true;
    const n = Number(p);
    return Number.isInteger(n) && n >= 0 && n < ((quiz[i] && quiz[i].options) || []).length;
  });
}
