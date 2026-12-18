/* THE AI POLICY UNDERSTANDING CHECK — three questions a Student Supporter answers about the Badger SPILL
 * AI Policy (site/shared/ai-policy.mjs) before they can agree to it (the owner, 12 November 2026).
 *
 * The questions are DATA, not code: they live in the `policy.ai_check` setting (netlify/lib/settings.mjs;
 * Operations › Settings › AI Policy Check Questions), and the three below are only what members get until
 * an Admin saves a change. An Admin can change each question's type (multiple choice ↔ check all that
 * apply), its answers and which are correct, and how many answers it has. Edits apply to the next person
 * who takes the check; a pass already recorded — and an agreement already made — is never taken back by an
 * edit. This module is shared by both sides: the server grades with it and the editors validate with it, so
 * the check a member sees is the check that is graded. Which answers are correct never leaves the server:
 * the portal is sent publicAiCheckQuestions(), the same questions with the marks stripped. */

export const AI_CHECK_LIMITS = { questions: 8, options: 8, text: 600, option: 300 };

export const DEFAULT_AI_CHECK_QUESTIONS = Object.freeze([
  { id: "q1", type: "single",
    text: "You’re writing a response and get stuck on how to start. What does the policy allow?",
    options: [
      { id: "a", text: "Ask AI for a few opening lines, then continue yourself", correct: false },
      { id: "b", text: "Get ideas from AI but write every word yourself", correct: false },
      { id: "c", text: "Pause, re-read the SPILL, and ask a Coordinator or fellow responder for help", correct: true },
      { id: "d", text: "Use AI this once if the SPILL is difficult", correct: false },
    ] },
  { id: "q2", type: "multi",
    text: "Which of these count as using AI under the policy?",
    options: [
      { id: "a", text: "Having AI draft a paragraph you then adjust", correct: true },
      { id: "b", text: "Asking AI for ideas or an outline", correct: true },
      { id: "c", text: "Pasting your finished draft into AI to polish the wording", correct: true },
      { id: "d", text: "Asking a Coordinator to read your draft", correct: false },
    ] },
  { id: "q3", type: "single",
    text: "A responder writes a full response alone, then runs it through an AI editor to fix grammar and flow. Under the policy, this is:",
    options: [
      { id: "a", text: "Allowed, because the ideas were theirs", correct: false },
      { id: "b", text: "Allowed if they disclose it", correct: false },
      { id: "c", text: "Prohibited — editing with AI is prohibited, the same as drafting", correct: true },
      { id: "d", text: "Allowed for final responses only", correct: false },
    ] },
]);

const ID = /^[a-z0-9-]{1,40}$/;
const str = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max;

/* What is wrong with a set of questions, in plain words; [] when it can be saved and used. */
export function aiCheckRefusals(value) {
  if (!Array.isArray(value)) return ["not a list of questions"];
  if (!value.length) return ["at least one question"];
  if (value.length > AI_CHECK_LIMITS.questions) return [`at most ${AI_CHECK_LIMITS.questions} questions`];
  const out = [];
  const qids = new Set();
  value.forEach((q, i) => {
    const n = `question ${i + 1}`;
    if (!q || typeof q !== "object" || Array.isArray(q)) { out.push(`${n}: not a question`); return; }
    const extra = Object.keys(q).filter((k) => !["id", "type", "text", "options"].includes(k));
    if (extra.length) out.push(`${n}: unknown ${extra.join(", ")}`);
    if (typeof q.id !== "string" || !ID.test(q.id)) out.push(`${n}: id`);
    else if (qids.has(q.id)) out.push(`${n}: the same id twice`);
    else qids.add(q.id);
    if (!["single", "multi"].includes(q.type)) out.push(`${n}: type`);
    if (!str(q.text, AI_CHECK_LIMITS.text)) out.push(`${n}: text`);
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > AI_CHECK_LIMITS.options) {
      out.push(`${n}: between 2 and ${AI_CHECK_LIMITS.options} answers`); return;
    }
    const oids = new Set();
    let correct = 0;
    q.options.forEach((o, j) => {
      const m = `${n}, answer ${j + 1}`;
      if (!o || typeof o !== "object" || Array.isArray(o)) { out.push(`${m}: not an answer`); return; }
      const oextra = Object.keys(o).filter((k) => !["id", "text", "correct"].includes(k));
      if (oextra.length) out.push(`${m}: unknown ${oextra.join(", ")}`);
      if (typeof o.id !== "string" || !ID.test(o.id)) out.push(`${m}: id`);
      else if (oids.has(o.id)) out.push(`${m}: the same id twice`);
      else oids.add(o.id);
      if (!str(o.text, AI_CHECK_LIMITS.option)) out.push(`${m}: text`);
      if (typeof o.correct !== "boolean") out.push(`${m}: correct`);
      else if (o.correct) correct++;
    });
    if (q.type === "single" && correct !== 1) out.push(`${n}: a multiple choice question needs exactly one correct answer`);
    if (q.type === "multi" && correct < 1) out.push(`${n}: a check-all-that-apply question needs at least one correct answer`);
  });
  return out;
}

export const validAiCheckQuestions = (value) => aiCheckRefusals(value).length === 0;

/* The questions as a member may see them: the words and the choices, never which are correct. */
export function publicAiCheckQuestions(questions) {
  return questions.map((q) => ({ id: q.id, type: q.type, text: q.text, options: q.options.map((o) => ({ id: o.id, text: o.text })) }));
}

/* Grade one attempt. `answers` maps a question id to the answer ids chosen. A question is right only
 * when the chosen set is exactly the correct set: for check-all-that-apply, a missing one fails it and
 * so does an extra one. Every question right is a pass. */
export function gradeAiCheck(questions, answers) {
  const results = {};
  let passed = true;
  for (const q of questions) {
    const chosen = new Set(Array.isArray(answers && answers[q.id]) ? answers[q.id].map(String) : []);
    const correct = new Set(q.options.filter((o) => o.correct).map((o) => o.id));
    const ok = chosen.size === correct.size && [...chosen].every((id) => correct.has(id));
    results[q.id] = ok;
    if (!ok) passed = false;
  }
  return { passed, results };
}
