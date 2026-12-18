/* Operations › Settings › AI Policy Check Questions: the questions a Student Supporter answers about
 * the Badger SPILL AI Policy before agreeing to it (site/shared/ai-check.mjs). The whole set saves at
 * once, against the version it was loaded at, so two people editing can't overwrite each other; the
 * server checks the set again. Until the first save, the owner's three questions are the set. */

import { call } from "../lib/api.js";
import { h, t, foldCard, notice, cornerNote, showError, field } from "./ui.js";

const copyOf = (v) => JSON.parse(JSON.stringify(v));

export async function aiCheckSection() {
  let state;
  try { state = await call("ops.aiCheck"); } catch { return null; }
  let questions = copyOf(state.questions);
  let version = state.version;
  const salt = Math.random().toString(36).slice(2, 6);
  let seq = 0;
  const freshId = (prefix, taken) => {
    let id;
    do { id = `${prefix}-${salt}-${++seq}`; } while (taken.has(id));
    return id;
  };

  const body = h("div", { class: "stack" });
  const out = h("div", { "aria-live": "polite" });
  const save = h("button", { type: "button", class: "btn btn-primary" }, t("ops.aiCheck.save"));
  let loaded = JSON.stringify(questions);
  const refreshSave = () => { save.hidden = JSON.stringify(questions) === loaded; };
  save.hidden = true;
  // A fold on Operations › Settings, closed until opened (the owner, 21 November 2026: everything
  // there collapsed except the wizards); ops.js gives the fold its address (policy.ai_check), and
  // the shared landing opens it when a link names it.
  const sec = foldCard(t("ops.aiCheck.heading"), false, h("p", { class: "help" }, t("ops.aiCheck.help")), body, out,
    h("div", { class: "btn-row btn-row-end" }, save));
  sec.addEventListener("input", refreshSave);
  sec.addEventListener("change", refreshSave);

  /* A button greyed by the check's own limits (one question at least, two answers at
   * least, eight of either at most — shared/ai-check.mjs) is answered with why when
   * pressed, the claim piece's way (ui.js › cornerNote): the wrap takes the
   * press the disabled button cannot. A live button is returned as it stands. */
  const hinted = (b, why) => {
    if (!b.disabled) return b;
    const wrap = h("span", { class: "claim-hint" }, b);
    wrap.addEventListener("click", () => cornerNote(b.textContent, why, wrap));
    return wrap;
  };

  function draw() {
    const cards = questions.map((q, qi) => {
      const typeGroup = h("fieldset", { class: "field" }, h("legend", {}, t("ops.aiCheck.type")),
        ["single", "multi"].map((m) => h("label", { class: "check" }, h("input", { type: "radio", name: `aicheck-type-${q.id}`, value: m, checked: q.type === m }), h("span", {}, t(`ops.aiCheck.type.${m}`)))));
      typeGroup.addEventListener("change", () => {
        const picked = typeGroup.querySelector("input:checked");
        q.type = picked ? picked.value : q.type;
        if (q.type === "single") {
          let seen = false;
          for (const o of q.options) { if (o.correct && seen) o.correct = false; seen = seen || o.correct; }
        }
        draw();
      });
      const text = h("textarea", { id: `aicheck-text-${q.id}`, rows: 2, maxlength: 600 }, q.text);
      text.addEventListener("input", () => { q.text = text.value; });
      const removeQ = h("button", { type: "button", class: "btn btn-small btn-secondary", disabled: questions.length <= 1 }, t("ops.aiCheck.removeQuestion"));
      removeQ.addEventListener("click", () => { questions = questions.filter((x) => x !== q); draw(); });
      const optionRows = q.options.map((o, oi) => {
        const oText = h("input", { type: "text", value: o.text, maxlength: 300, "aria-label": t("ops.aiCheck.answerText", { n: String(oi + 1) }) });
        oText.addEventListener("input", () => { o.text = oText.value; });
        const oCorrect = h("input", { type: q.type === "single" ? "radio" : "checkbox", checked: o.correct, name: `aicheck-correct-${q.id}` });
        oCorrect.addEventListener("change", () => {
          if (q.type === "single") { for (const x of q.options) x.correct = x === o; draw(); }
          else o.correct = oCorrect.checked;
        });
        const removeO = h("button", { type: "button", class: "btn btn-small btn-secondary", disabled: q.options.length <= 2 }, t("ops.aiCheck.removeAnswer"));
        removeO.addEventListener("click", () => { q.options = q.options.filter((x) => x !== o); draw(); });
        return h("div", {}, oText,
          h("div", { class: "btn-row" }, h("label", { class: "check" }, oCorrect, h("span", {}, t("ops.aiCheck.correct"))), hinted(removeO, t("ops.aiCheck.keepTwoAnswers"))));
      });
      const addO = h("button", { type: "button", class: "btn btn-small btn-secondary", disabled: q.options.length >= 8 }, t("ops.aiCheck.addAnswer"));
      addO.addEventListener("click", () => {
        q.options.push({ id: freshId("o", new Set(q.options.map((x) => x.id))), text: "", correct: false });
        draw();
      });
      return h("article", { class: "card stack" },
        h("div", { class: "btn-row" }, h("strong", {}, t("ops.aiCheck.question", { n: String(qi + 1) })), hinted(removeQ, t("ops.aiCheck.keepOneQuestion"))),
        typeGroup,
        field(`aicheck-text-${q.id}`, t("ops.aiCheck.questionText"), text),
        ...optionRows, h("div", {}, hinted(addO, t("ops.aiCheck.maxAnswers"))));
    });
    const addQ = h("button", { type: "button", class: "btn btn-small btn-secondary", disabled: questions.length >= 8 }, t("ops.aiCheck.addQuestion"));
    addQ.addEventListener("click", () => {
      const qid = freshId("q", new Set(questions.map((x) => x.id)));
      const taken = new Set();
      questions.push({ id: qid, type: "single", text: "", options: [
        { id: freshId("o", taken), text: "", correct: true }, { id: freshId("o", taken), text: "", correct: false }] });
      draw();
    });
    body.replaceChildren(...cards, h("div", {}, hinted(addQ, t("ops.aiCheck.maxQuestions"))));
    refreshSave();
  }

  save.addEventListener("click", async () => {
    save.disabled = true;
    try {
      const r = await call("ops.aiCheck.save", { questions, version });
      version = r.version;
      loaded = JSON.stringify(questions);
      refreshSave();
      out.replaceChildren(notice(t("ops.aiCheck.saved", { n: String(r.version) })));
    } catch (e) {
      showError(e, out);
      if (e && e.code === "version.conflict") {
        try { const fresh = await call("ops.aiCheck"); questions = copyOf(fresh.questions); version = fresh.version; loaded = JSON.stringify(questions); draw(); } catch { /* keep the local copy */ }
      }
    }
    save.disabled = false;
  });

  draw();
  return sec;
}
