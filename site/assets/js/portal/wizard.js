/* A change made one question at a time, in a dialog. Every wizard ends the same way: the change
 * beside what is there now. Back and Cancel are always there, the button to press next glows,
 * and nothing is saved until the last step.
 *
 * openWizard({ title, steps, save, done }):
 *   steps  [{ label, build(state) → Node, fresh?, read?(state) → error text | null, ready?(state) → boolean }]
 *          `build` runs once, the first time a step shows (its inputs keep their values on Back),
 *          or every time when `fresh` is set (the review). `read` copies the step's answers into
 *          `state` and returns what is missing, if anything, so Next can say exactly what to do; a
 *          step that asks the server first (a preview) returns a promise of that instead.
 *          `ready` false (a review with nothing changed) moves the glow from Next to Back.
 *   save   async (state) → result; an error is shown in the dialog and nothing closes.
 *   done   (result) → after the dialog closes on a successful save.
 *   explain (error) → Node | null: more about a refusal, under the error message.
 * The server checks every change again; a wizard only makes the question easier. */

import { h, clear, t, openDialog, closeDialog, announce, errorBox, snapshotControls, controlsDirty, askDiscard } from "./ui.js";

let seq = 0;

/* A wizard word may arrive as a function that reads the wording when called: the content
 * editor calls an open dialog's redraw after a publish, and a function re-reads the new words
 * while a plain string keeps the ones from when the wizard opened. */
const words = (v) => (typeof v === "function" ? v() : v);

export function openWizard({ title, intro = "", steps, save, done = () => {}, explain = null, saveLabel, opener = null }) {
  const saveWords = saveLabel === undefined ? () => t("portal.wizard.save") : saveLabel;
  const id = `wz-${++seq}`;
  const state = {};
  const all = steps;
  const built = new Map();
  let at = 0;
  let shownAt = -1;
  let saving = false;

  const stepList = h("ol", { class: "wizard-steps" }, all.map((s, i) => h("li", { "data-i": String(i) },
    h("span", { class: "wz-n", "aria-hidden": "true" }, String(i + 1)), h("span", { class: "wz-label" }, words(s.label)))));
  const where = h("p", { class: "wizard-where", id: `${id}-where` });
  const body = h("div", { class: "wizard-body" });
  const problem = h("div", { class: "wizard-problem", "aria-live": "assertive" });
  const back = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.wizard.back"));
  const next = h("button", { type: "button", class: "btn btn-primary btn-glow btn-push" }, t("portal.wizard.next"));
  const cancel = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.cancel"));
  const titleEl = h("h2", { id: `${id}-title` }, words(title));
  const introNow = words(intro);
  const introEl = introNow ? h("p", { class: "wizard-intro" }, introNow) : null;
  const d = h("dialog", { id, class: "wizard", "aria-labelledby": `${id}-title`, "aria-describedby": `${id}-where` },
    h("div", { class: "dialog-head" }, titleEl),
    h("div", { class: "dialog-body" },
      introEl,
      stepList, where, body, problem,
      h("div", { class: "btn-row wizard-nav" }, cancel, back, next)));

  let result;
  /* The discard guard: each step's controls are remembered as the step first shows, so a
   * Cancel or Esc after any answer changed asks before the wizard throws the answers away. */
  const seen = new Map();
  let leftDirty = false;
  const noteControls = () => { for (const [el, was] of snapshotControls(body)) if (!seen.has(el)) seen.set(el, was); };
  const dirty = () => leftDirty || controlsDirty([...seen]);
  const show = (i) => {
    at = i;
    const s = all[i];
    clear(problem);
    for (const li of stepList.children) {
      const n = Number(li.dataset.i);
      li.classList.toggle("is-done", n < i);
      if (n === i) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    }
    where.textContent = t("portal.wizard.stepOf", { n: String(i + 1), total: String(all.length), step: words(s.label) });
    // A step about to be left is judged while its controls are still on the page: once the
    // next step takes its place they leave the document, and the guard could no longer see
    // that they changed. A step found changed stays counted for the rest of the wizard.
    if (controlsDirty([...seen])) leftDirty = true;
    if (s.fresh || !built.has(i)) built.set(i, h("div", { class: "wizard-step" }, s.build(state)));
    const stepEl = built.get(i);
    clear(body).appendChild(stepEl);
    /* Directional slides (Q-1262, 12 December 2026): the new step enters from the direction of
     * travel — Next from the right, Back from the left — inside the house duration band
     * (250ms ease-out, Q-1261), never on the first step, and never under reduced motion.
     * Focus movement below is unchanged: the slide is fire-and-forget, like the form arrive. */
    const dir = i > shownAt ? 1 : i < shownAt ? -1 : 0;
    shownAt = i;
    const lessMotion = (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)
      || document.documentElement.classList.contains("a11y-reduce-motion");
    if (dir !== 0 && !lessMotion && typeof stepEl.animate === "function") {
      stepEl.animate([
        { opacity: 0, transform: `translateX(${dir * 24}px)` },
        { opacity: 1, transform: "none" },
      ], { duration: 250, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" });
    }
    noteControls();
    back.hidden = i === 0;
    const ready = s.ready ? s.ready(state) : true;
    next.classList.toggle("btn-glow", ready);
    back.classList.toggle("btn-glow", !ready);
    const last = i === all.length - 1;
    next.textContent = last ? words(saveWords) : t("portal.wizard.next");
    const heading = body.querySelector("h3");
    if (heading) { heading.tabIndex = -1; heading.focus(); }
    else next.focus();
    announce(where.textContent);
  };
  const stop = (why) => {
    clear(problem).appendChild(typeof why === "string" ? h("p", { class: "alert alert-error", role: "alert" }, why) : errorBox(why));
    const bad = body.querySelector("[aria-invalid='true']") || body.querySelector("input, select, textarea");
    if (bad) bad.focus();
  };
  // A step that asks the server before moving on (a preview) returns a promise from `read`; Next says
  // it is checking until the answer comes, and a refusal is shown like any other problem.
  let checking = false;
  const ask = async (s) => {
    let r;
    try { r = s.read ? s.read(state) : null; } catch (error) { return error || t("errors.server.error"); }
    if (!r || typeof r.then !== "function") return r;
    checking = true;
    next.disabled = back.disabled = true;
    next.setAttribute("aria-busy", "true");
    const label = next.textContent;
    next.textContent = t("portal.wizard.checking");
    try { return await r; } catch (e) { return e || t("errors.server.error"); } finally {
      checking = false;
      next.disabled = back.disabled = false;
      next.removeAttribute("aria-busy");
      next.textContent = label;
    }
  };

  back.addEventListener("click", () => { if (!saving && !checking && at > 0) show(at - 1); });
  cancel.addEventListener("click", async () => {
    if (saving) return;
    if (dirty() && !(await askDiscard())) return;
    closeDialog(d);
  });
  d.addEventListener("cancel", async (e) => {
    if (saving) { e.preventDefault(); return; }
    if (dirty()) { e.preventDefault(); if (await askDiscard()) closeDialog(d); }
  });
  next.addEventListener("click", async () => {
    if (saving || checking) return;
    const s = all[at];
    const missing = await ask(s);
    if (!d.isConnected) return;   // cancelled while the server was checking
    if (missing) return stop(missing);
    if (at < all.length - 1) return show(at + 1);
    saving = true;
    next.disabled = back.disabled = cancel.disabled = true;
    next.setAttribute("aria-busy", "true");
    next.textContent = t("portal.wizard.saving");
    try {
      result = await save(state);
      saving = false;
      closeDialog(d);
    } catch (e) {
      saving = false;
      next.disabled = back.disabled = cancel.disabled = false;
      next.removeAttribute("aria-busy");
      next.textContent = words(saveWords);
      clear(problem).appendChild(e && e.code ? errorBox(e) : h("p", { class: "alert alert-error", role: "alert" }, (e && e.message) || t("errors.server.error")));
      const more = explain ? explain(e) : null;
      if (more) problem.appendChild(more);
    }
  });
  // Enter in a one-line answer moves on, as a form would.
  body.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.tagName === "INPUT" && !["checkbox", "radio", "button", "file"].includes(e.target.type)) { e.preventDefault(); next.click(); }
  });
  d.addEventListener("close", () => { d.remove(); if (result !== undefined) done(result); });

  /* The content editor redraws open dialogs after a publish (edit-layer.js): the wizard's own
   * words are read again — title, intro, the step list, the where line, and the buttons. The
   * steps' bodies are never rebuilt: their inputs keep what was typed. While a save or a
   * server check is running, the buttons are saying so, and the redraw leaves them alone. */
  d.redraw = () => {
    if (saving || checking) return;
    const tv = words(title);
    if (typeof tv === "string") titleEl.textContent = tv;
    if (introEl) { const iv = words(intro); if (typeof iv === "string") introEl.textContent = iv; }
    stepList.querySelectorAll(".wz-label").forEach((span, i) => { const v = words(all[i].label); if (typeof v === "string") span.textContent = v; });
    where.textContent = t("portal.wizard.stepOf", { n: String(at + 1), total: String(all.length), step: words(all[at].label) });
    back.textContent = t("portal.wizard.back");
    cancel.textContent = t("portal.cancel");
    next.textContent = at === all.length - 1 ? words(saveWords) : t("portal.wizard.next");
  };

  document.body.appendChild(d);
  openDialog(d, opener);
  show(0);
  // A replaced native dialog can restore its old focus after the new one opens.
  requestAnimationFrame(() => {
    if (d.isConnected && d.open && !d.contains(document.activeElement)) (body.querySelector("h3") || next).focus();
  });
  return d;
}

/* The review: each change on its own row, what is there now beside what it will be. */
export function changeTable(rows) {
  const changed = rows.filter((r) => r.before !== r.after);
  if (!changed.length) return h("p", { class: "alert alert-info" }, t("portal.wizard.noChange"));
  return h("div", { class: "table-wrap" }, h("table", { class: "wizard-diff" },
    h("caption", { class: "visually-hidden" }, t("portal.wizard.reviewCaption")),
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("portal.wizard.col.what")), h("th", { scope: "col" }, t("portal.wizard.col.now")), h("th", { scope: "col" }, t("portal.wizard.col.after")))),
    h("tbody", {}, changed.map((r) => h("tr", {}, h("th", { scope: "row" }, r.label), h("td", { class: "wz-before" }, r.before), h("td", { class: "wz-after" }, h("strong", {}, r.after)))))));
}

/* A set of choices shown as large radio cards: [{ value, label, help }]. */
export function choiceCards(name, options, current) {
  const fs = h("fieldset", { class: "choice-cards" });
  for (const o of options) {
    const input = h("input", { type: "radio", name, id: `${name}-${o.value}`, value: o.value, checked: o.value === current });
    fs.appendChild(h("label", { class: "choice-card", for: input.id }, input,
      h("span", { class: "choice-text" }, h("strong", {}, o.label), o.help ? h("span", { class: "choice-help" }, o.help) : null)));
  }
  return { el: fs, value: () => (fs.querySelector("input:checked") || {}).value };
}
