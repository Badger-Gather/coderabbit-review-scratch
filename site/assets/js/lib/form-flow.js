/* The form sheet (forms.css): how a form looks wherever it's filled in. The application (/apply/), the
 * onboarding forms (/join/ and Portal › My forms) and the editor's preview of each are drawn from these
 * pieces, so the preview shows a form the way an applicant sees it.
 *
 * A sheet has the form's title and introduction in a coloured head, the application's steps named in a
 * row under it, then a body (the questions, from lib/form-render.js) and a foot (the buttons). A form's
 * own words are data (data-data); the words round them come from the copy registry. */

import { h, clear } from "./dom.js";
import { errorPopup } from "./error-popup.js";
import { t } from "./content.js";
import { toHtml } from "/shared/markup.mjs";
import { wave } from "./waves.js";

/* The sheet: its head (the form's title and introduction, either may be left out) with the waves along its lower edge, as
 * the pop-ups' bands (forms.css › the form sheet), then `rest` in order. */
export function formSheet({ title = "", level = 1, titleId, intro = "" } = {}, ...rest) {
  const head = title || intro ? h("header", { class: "form-sheet-head" },
    title ? h(`h${level}`, { class: "form-sheet-title", id: titleId }, h("span", { "data-data": "" }, title)) : null,
    intro ? h("div", { class: "form-sheet-intro", "data-data": "", html: toHtml(intro) }) : null) : null;
  return h("div", { class: "form-sheet" }, head, head ? wave("sheet-wave") : null, ...rest);
}

export const sheetBody = (...children) => h("div", { class: "form-sheet-body" }, ...children);
export const sheetFoot = (...children) => h("div", { class: "form-sheet-foot btn-row" }, ...children);

/* The application's steps, named in a row. Steps before `current` are done. With onPick, a done step is a
 * button that goes back to it (with all: true every other step is, as in the editor's preview). */
export function formSteps(sections, current, { onPick = null, all = false } = {}) {
  const total = String(sections.length);
  return h("nav", { class: "form-steps-nav", "aria-label": t("apply.steps.label") },
    h("ol", { class: "form-steps" }, sections.map((s, i) => {
      const state = i < current ? "done" : i === current ? "now" : "later";
      const inner = [
        h("span", { class: "form-steps-mark", "aria-hidden": "true" }, state === "done" ? "✓" : String(i + 1)),
        h("span", { class: "form-steps-label" },
          s.heading ? h("span", { "data-data": "" }, s.heading) : t("apply.steps.count", { n: String(i + 1), total }),
          state === "done" ? h("span", { class: "visually-hidden" }, " ", t("apply.steps.done")) : null),
      ];
      const pick = onPick && i !== current && (all || state === "done");
      return h("li", { class: `is-${state}`, "aria-current": state === "now" ? "step" : undefined },
        pick ? h("button", { type: "button", class: "form-steps-btn", onclick: () => onPick(i) }, inner) : inner);
    })));
}

/* A step's heading: "Step 2 of 5" over the section's own heading, both inside the heading so they're read
 * together when it takes focus. */
export function stepHeading(sections, i, { level = 2, id } = {}) {
  const count = t("apply.steps.count", { n: String(i + 1), total: String(sections.length) });
  const heading = sections[i].heading;
  return h(`h${level}`, { class: "form-step-title", id, tabindex: "-1" },
    heading ? [h("span", { class: "form-step-of" }, count), " ", h("span", { "data-data": "" }, heading)] : count);
}

/* A form shown whole on one page (the onboarding forms): each section under its own heading, numbered when
 * there's more than one. */
export function formParts(sections, level = 2) {
  const many = sections.length > 1;
  return sections.map((s, i) => h("div", { class: "form-part" },
    s.heading ? h(`h${level}`, { class: "form-part-title" },
      many ? h("span", { class: "form-part-num", "aria-hidden": "true" }, String(i + 1)) : null, h("span", { "data-data": "" }, s.heading)) : null,
    s.node));
}

/* After sending: a heading from the copy, the form's own thank-you text, then `after` (links, buttons). */
export function doneSheet({ heading, level = 1, done = "" }, ...after) {
  return h("div", { class: "form-sheet is-done" },
    h("header", { class: "form-sheet-head" }, h(`h${level}`, { class: "form-sheet-title", tabindex: "-1" }, heading)), wave("sheet-wave"),
    h("div", { class: "form-sheet-body" }, done ? h("div", { class: "form-sheet-done", "data-data": "", html: toHtml(done) }) : null, ...after));
}

/* A box of problems, or a failure, brought into view with the focus on it. WebKit doesn't scroll to what a script
 * focuses, so it's scrolled to first; the portal's scroll-padding keeps it clear of the sticky header. */
export function reveal(box) {
  if (!box) return;
  box.tabIndex = -1;
  box.scrollIntoView({ block: "nearest" });
  box.focus({ preventScroll: true });
}

/* The conversation feel (the owner, 6 December 2026): the same two beats as the homepage's
 * texting form, in the sheet's own dress. A form's questions arrive — a short rise and fade, like
 * an incoming message — and on Send the sheet's body lifts and fades while the answers are on
 * their way, like a message sent; the done sheet then takes over, as it always has. Nothing moves
 * for anyone who asks for less motion (the system setting, or the site's own setting carried on
 * <html>), arriving is fire-and-forget, and the lift runs beside the request, never instead of
 * it: the answers are sent first and the lift is only waited out afterwards, so sending is never
 * held up by it — and a failure cancels it, so the form is simply there again. A slide and a fade
 * only, never a stretch (the Directory switch lesson, the same day). */
const lessMotion = () => !!((window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  || document.documentElement.classList.contains("a11y-reduce-motion"));

export function arriveIn(el) {
  if (!el || lessMotion() || !el.animate) return;
  el.animate([
    { opacity: 0, transform: "translateY(10px)" },
    { opacity: 1, transform: "none" }],
  { duration: 250, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" });
}

/* The send's lift. Returns the animation (or null when nothing moves); cancel it when the send
 * fails, so the body is back exactly as it was. */
export function sendOff(el) {
  if (!el || lessMotion() || !el.animate) return null;
  return el.animate([
    { transform: "none", opacity: 1 },
    { transform: "translateY(-10px)", opacity: 0 }],
  { duration: 200, easing: "cubic-bezier(.3,.7,.4,1)", fill: "forwards" });
}

/* `errors` shown on their questions, and listed in the error pop-up (17 November 2026): the
 * summary used to be drawn at the top of the form, where it was missed; the line under each
 * question stays. The first question to fix is focused before the pop-up opens, so confirming
 * the pop-up leaves the focus on it. The summary's links to their questions become plain words
 * in the pop-up — the lines under the questions do that job once it is confirmed. `errorsEl` is
 * still cleared of any earlier summary. */
export function showProblems(fm, errorsEl, errors, { lead } = {}) {
  const shown = fm.showErrors(errors);
  const box = fm.errorSummary(shown, lead ? { lead } : {});
  for (const a of [...box.querySelectorAll("a")]) a.replaceWith(document.createTextNode(a.textContent));
  clear(errorsEl);
  if (shown.length) fm.focusQuestion(shown[0].question);
  return errorPopup([...box.childNodes]);
}

const stable = (v) => (Array.isArray(v) ? `[${v.map(stable).join(",")}]`
  : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(",")}}`
  : JSON.stringify(v));
const newCommandId = () => (crypto.randomUUID ? crypto.randomUUID() : `cmd-${Date.now()}-${Math.random().toString(16).slice(2)}`);

/* The Send of a form shown whole on one page (the onboarding forms, on /join/ and in Portal › My forms).
 *  - Pressed again while it is sending, it does nothing; the button keeps the focus, marked unavailable.
 *  - It waits for any file still going up, so the file just chosen is the one sent, then checks the answers here.
 *  - The answers go with a command id, the same one for the same answers, so a Send repeated after its answer
 *    was lost on the way back is the same response at the server, not a second one.
 *  - When the server finds a problem and `reload` gives a different form (it was changed while open), the caller
 *    draws that one with the answers and files kept (`redraw` returns its { fm, errorsEl }), and its problems are
 *    listed under a line saying the form changed.
 *  - Any other failure is drawn by `failed(err)`, which returns what to bring into view (null when it drew a
 *    page of its own), and Send can be pressed again.
 * opts: form (as given), fm, button, errorsEl, submit(answers, commandId) → out, sent(out), failed(err),
 *       reload() → form, redraw(form, { answers, files }) → { fm, errorsEl } */
export function sendForm(formEl, { form, fm, button, errorsEl, submit, sent, failed, reload = null, redraw = null }) {
  let pending = false;
  let last = null;    // { print, id }: the answers last sent and their command id
  const busy = (on) => {
    pending = on;
    if (on) button.setAttribute("aria-disabled", "true"); else button.removeAttribute("aria-disabled");
    button.textContent = t(on ? "forms.sending" : "forms.submit");
  };
  const shape = (f) => JSON.stringify([f.def, f.notRequired || []]);
  formEl.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (pending) return;
    busy(true);
    const failedUploads = await fm.settled();
    if (failedUploads.length) { busy(false); showProblems(fm, errorsEl, failedUploads); return; }
    const errs = fm.check();
    if (errs.length) { busy(false); showProblems(fm, errorsEl, errs); return; }
    const answers = fm.values();
    const print = stable(answers);
    if (!last || last.print !== print) last = { print, id: newCommandId() };
    const away = sendOff(formEl.querySelector(".form-sheet-body") || formEl);
    let out;
    try { out = await submit(answers, last.id); }
    catch (err) {
      if (away) away.cancel();
      if (err.code === "form.invalid" && err.body && Array.isArray(err.body.errors)) {
        const fresh = reload ? await reload().catch(() => null) : null;
        busy(false);
        if (fresh && redraw && shape(fresh) !== shape(form)) {
          const next = redraw(fresh, { answers: fm.values(), files: fm.files() });
          showProblems(next.fm, next.errorsEl, next.fm.check(), { lead: t("forms.changed") });
          return;
        }
        showProblems(fm, errorsEl, err.body.errors);
        return;
      }
      busy(false);
      reveal(failed(err));
      return;
    }
    if (away) await away.finished.catch(() => {});
    sent(out);
  });
}
