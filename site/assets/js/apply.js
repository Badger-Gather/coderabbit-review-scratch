/* The Student Supporter application (/apply/).
 *
 * The form's introduction is a start page of its own (its title and introduction, ending in a Start
 * button), so Step 1 begins at the top of its own screen; it is not a step and shows no step row.
 * One section of the form per step, on the form sheet (lib/form-flow.js) with the steps named in a row;
 * a done step can be opened again from the row. The training session is one of the questions. Each step
 * is checked before moving on (the same check the server runs), so a problem is fixed where it happened,
 * not at the end. Answers are kept in this browser tab (sessionStorage) until the application is sent,
 * so a reload doesn't lose half an hour of writing; sending clears them.
 *
 * Whatever the server decides (a new application, or an address that applied already) the page says
 * the same thing: the private link is in the applicant's email. ?session=<id> (from a training card on
 * the homepage) chooses that session to start with. */

import { loadBundle, call } from "./lib/api.js";
import { setContent, t, md, errorText, errorTextRef, applyImages } from "./lib/content.js";
import { h, $, $$, clear, announce } from "./lib/dom.js";
import { iconSvg } from "/shared/icons.mjs";
import { questionByBind } from "/shared/forms.mjs";
import { createForm } from "./lib/form-render.js";
import { formSheet, formSteps, stepHeading, sheetBody, sheetFoot, doneSheet, reveal, arriveIn, sendOff } from "./lib/form-flow.js";
import { errorPopup } from "./lib/error-popup.js";
import { mountCaptcha } from "./lib/captcha.js";
import { publicTestingBar } from "./lib/testing.js";
import { showAnnouncements } from "./lib/announcements.js";
import { publicPencil } from "./lib/edit-fab.js";
import { stageLogos } from "./lib/logo-motion.js";
import { wirePolicyLinks } from "./lib/policy-popup.js";
import { wireBugReports } from "./lib/bug-report.js";
import { renderFundingLine, wireAsmLinks } from "./lib/funding.js";

const DRAFT = "spill.apply.draft";
const main = () => $("#main");
let info = null;          // GET /api/public/apply
let form = null;
let step = 0;
let started = false;      // the start page has been passed (or a draft resumed past it)
let captchaToken = "";
let captcha = null;
let captchaBox = null;
let editing = false;

const readDraft = () => { try { return JSON.parse(sessionStorage.getItem(DRAFT) || "null"); } catch { return null; } };
/* A draft counts as started when it holds any answer: a tick, a typed word, a chosen session. */
const draftHasAnswers = (draft) => Object.values((draft && draft.answers) || {}).some((v) =>
  v === true || (typeof v === "string" && v.trim() !== "") || (typeof v === "number" && v !== 0) ||
  (Array.isArray(v) && v.length > 0) || (v != null && typeof v === "object" && Object.keys(v).length > 0));
const writeDraft = () => { if (editing) return; try { sessionStorage.setItem(DRAFT, JSON.stringify({ answers: form.values(), step })); } catch { /* storage off: fine */ } };
const dropDraft = () => { try { sessionStorage.removeItem(DRAFT); } catch { /* fine */ } };

/* Every screen of the application starts with the way back to the SPILL website (the owner, 10 October 2026).
 * The answers so far stay in this browser's draft. */
function backHome() {
  return h("a", { class: "back-link", href: "/" },
    h("span", { class: "back-link-icon", "aria-hidden": "true", html: iconSvg("back", { size: 18, strokeWidth: 2.4 }) }), h("span", {}, t("apply.home")));
}

function render(...nodes) {
  const m = clear(main());
  m.appendChild(backHome());
  for (const n of nodes.flat()) if (n) m.appendChild(n);
}

function applyChrome() {
  for (const el of $$("[data-copy]")) el.textContent = t(el.dataset.copy);
  for (const el of $$("[data-aria-label]")) el.setAttribute("aria-label", t(el.dataset.ariaLabel));
  applyImages();
  renderFundingLine();
  document.title = t("apply.meta.title");
  const desc = $("meta[name='description']");
  if (desc) desc.setAttribute("content", t("apply.meta.description"));
}

/* ---------------- the steps ---------------- */

/* The start page: the form's title and introduction on their own screen, ending in a Start button.
 * The introduction is the form's own text, drawn exactly as it was when it headed Step 1, so it stays
 * editable the same way. No step row is shown: this page is not Step 1, and the step count stays
 * truthful. Pressing Start opens Step 1 at the top of its own screen. */
function showStart({ focus = true } = {}) {
  const def = info.form;
  const start = h("button", { type: "button", class: "btn btn-primary" }, t("apply.start"));
  start.addEventListener("click", () => { started = true; step = 0; showStep(); });
  render(formSheet({ title: def.title, intro: def.intro }, sheetFoot(start)));
  arriveIn(main().querySelector(".form-sheet"));
  document.title = t("apply.meta.title");
  if (focus) {
    window.scrollTo(0, 0);
    const title = main().querySelector(".form-sheet-title");
    if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
  }
}

function stepLabel(i) {
  const s = form.sections[i];
  return s.heading || t("apply.steps.count", { n: String(i + 1), total: String(form.sections.length) });
}

function showStep({ focus = true } = {}) {
  const def = info.form;
  const total = form.sections.length;
  const s = form.sections[step];
  const last = step === total - 1;
  const errors = h("div", { class: "step-errors" });
  const heading = stepHeading(form.sections, step, { id: "step-heading" });
  const back = step > 0 ? h("button", { type: "button", class: "btn btn-secondary" }, t("apply.back")) : null;
  const next = h("button", { type: "submit", class: last ? "btn btn-accent" : "btn btn-primary" },
    last ? t("apply.submit") : t("apply.next"));
  if (back) back.addEventListener("click", () => { step--; writeDraft(); showStep(); });

  captchaBox = null;
  let captchaPart = null;
  if (last && info.captchaSiteKey) {
    captchaBox = h("div", { class: "captcha-box", id: "apply-captcha" });
    captchaPart = h("div", {}, h("h3", {}, t("apply.captcha.heading")), captchaBox);
  }
  const noSessions = !info.sessions.length && (step === 0 || s.questionIds.includes((questionByBind(def, "session") || {}).id))
    ? h("div", { class: "alert alert-info", html: md("apply.noSessions") }) : null;

  const formEl = h("form", { class: "apply-step", novalidate: true, "aria-labelledby": "step-heading" },
    sheetBody(heading, noSessions, errors, s.node, captchaPart),
    sheetFoot(back, next));
  formEl.addEventListener("submit", (e) => { e.preventDefault(); last ? send(next, errors) : advance(errors); });

  render(
    formSheet({ title: def.title },
      formSteps(form.sections, step, { onPick: (i) => { step = i; writeDraft(); showStep(); } }),
      formEl),
    step === 0 ? h("p", { class: "small muted draft-note", html: md("apply.draftNote") }) : null);
  arriveIn(formEl.querySelector(".form-sheet-body"));
  if (captchaBox) captcha = mountCaptcha(captchaBox, info.captchaSiteKey, (tok) => { captchaToken = tok; }, { id: "apply-captcha" });
  document.title = t("apply.meta.step", { step: stepLabel(step) });
  if (focus) { window.scrollTo(0, 0); heading.focus({ preventScroll: true }); }
}

function problems(errors, where) {
  const shown = form.showErrors(errors);
  const box = form.errorSummary(shown);
  for (const a of [...box.querySelectorAll("a")]) a.replaceWith(document.createTextNode(a.textContent));
  clear(where);
  // The summary opens the error pop-up (17 November 2026); the line under each question stays.
  // The first question to fix is focused first, so confirming the pop-up leaves the focus on it.
  if (shown.length) form.focusQuestion(shown[0].question);
  errorPopup([...box.childNodes]);
}

function advance(errorsEl) {
  const errs = form.check(form.sections[step].questionIds);
  if (errs.length) return problems(errs, errorsEl);
  form.clearErrors();
  step++;
  writeDraft();
  showStep();
}

/* Jump to the first step with a problem and show it there. */
function backTo(errs) {
  const first = Math.min(...errs.map((e) => form.sectionOf(e.question)).filter((i) => i >= 0));
  if (Number.isFinite(first) && first !== step) { step = first; showStep({ focus: false }); }
  const where = $(".step-errors");
  problems(errs.filter((e) => form.sections[step].questionIds.includes(e.question)), where);
}

async function send(btn, errorsEl) {
  const all = form.check();
  if (all.length) return backTo(all);
  if (info.captchaSiteKey && !captchaToken) {
    const inp = captchaBox && captchaBox.querySelector("input");
    if (inp) inp.focus();
    errorPopup(errorText("captcha.required"));
    return;
  }
  btn.disabled = true; btn.setAttribute("aria-busy", "true");
  btn.textContent = t("apply.sending");
  const away = sendOff(errorsEl.closest(".form-sheet-body"));
  try {
    await call("apply.submit", { answers: form.values(), captchaToken });
    if (away) await away.finished.catch(() => {});
    dropDraft();
    showDone();
  } catch (err) {
    if (away) away.cancel();
    btn.disabled = false; btn.removeAttribute("aria-busy");
    btn.textContent = t("apply.submit");
    if (err.code === "form.invalid" && Array.isArray(err.body.errors) && err.body.errors.length) return backTo(err.body.errors);
    if (err.code === "applications.closed") return showClosed();
    if (err.code && err.code.startsWith("captcha.") && captcha) captcha.reset();
    clear(errorsEl);
    errorPopup(errorTextRef(err));
  }
}

/* ---------------- the other states ---------------- */

function showDone() {
  const def = info.form;
  render(doneSheet({ heading: t("apply.done.heading"), done: def.done },
    h("p", { class: "small muted" }, t("apply.done.again"), " ", h("a", { href: "/join/" }, t("apply.done.lost"))),
    h("p", {}, h("a", { class: "btn btn-primary", href: "/" }, t("apply.done.home")))));
  document.title = t("apply.meta.step", { step: t("apply.done.heading") });
  window.scrollTo(0, 0);
  main().querySelector("h1").focus();
  announce(t("apply.done.heading"));
}

function showClosed() {
  render(h("h1", { tabindex: "-1" }, t("apply.closed.heading")), h("div", { class: "flow-intro", html: md("apply.closed.body") }),
    h("p", { style: { textAlign: "center" } }, h("a", { class: "btn btn-primary", href: "/" }, t("apply.done.home"))));
}

function showUnavailable() {
  render(h("h1", {}, t("apply.closed.heading")), h("p", { class: "alert alert-error", role: "alert" }, t("apply.unavailable")));
}

function build(answers) {
  form = createForm(info.form, { answers, sessions: info.sessions, emailDomains: info.emailDomains, idPrefix: "apply", onChange: writeDraft });
}

/* ---------------- edit text on the page (content editors, /apply/?edit=1) ---------------- */

async function startEditing(bundle, { notes = false } = {}) {
  const { openEditLayer } = await import("./lib/edit-layer.js");
  editing = true;
  let view = "form";
  const show = { start: () => showStart({ focus: false }), form: () => { step = 0; showStep({ focus: false }); }, last: () => { step = form.sections.length - 1; showStep({ focus: false }); },
    done: showDone, closed: showClosed };
  await openEditLayer({
    surface: "apply",
    rerender: async () => { applyChrome(); build({}); show[view](); await publicTestingBar(bundle); },
    states: Object.keys(show).map((id) => ({ id, labelKey: `editor.onpage.applyState.${id}`, show: () => { view = id; show[id](); } })),
    startNotes: notes,
  });
}

(async () => {
  wirePolicyLinks();   // Privacy, Terms and Accessibility open as pop-ups
  wireBugReports();   // Report a Bug, in the footer
  wireAsmLinks();   // the ASM name in the funding line opens its pop-up
  const bundle = await loadBundle();
  setContent(bundle.content || {});
  applyChrome();
  stageLogos();
  publicTestingBar(bundle);
  showAnnouncements(bundle.announcements, { popups: false });
  $("#loading [data-loading-copy]").textContent = t("apply.loading");
  try {
    const r = await fetch("/api/public/apply", { credentials: "same-origin" }).then((x) => x.json());
    if (!r || !r.ok) throw new Error("load");
    info = r;
  } catch {
    return showUnavailable();
  }
  const editMode = new URLSearchParams(location.search).has("edit");
  if (!info.open && !editMode) return showClosed();
  const draft = editMode ? null : readDraft();
  const answers = { ...((draft && draft.answers) || {}) };
  const sq = questionByBind(info.form, "session");
  const wanted = new URLSearchParams(location.search).get("session");
  if (sq && wanted && info.sessions.some((e) => e.id === wanted) && !answers[sq.id]) answers[sq.id] = wanted;
  build(answers);
  step = draft && Number.isInteger(draft.step) ? Math.min(Math.max(0, draft.step), form.sections.length - 1) : 0;
  /* A draft that has already started resumes at its step, as it always has — it is not held behind
   * the start page. The start page is only for someone who has not begun: no draft, or a draft still
   * at Step 1 with no answers in it. In the editor the first step shows, as before, with the start
   * page one of the editor's states. */
  started = editMode || (draft != null && (step > 0 || draftHasAnswers(draft)));
  if (started) showStep({ focus: false }); else showStart({ focus: false });
  if (editMode) startEditing(bundle);
  // The pencil opens the form's editor with fictional samples, never over someone's own answers.
  publicPencil(call, (opts) => (editMode ? startEditing(bundle, opts || {}) : location.assign("/apply/?edit=1")));
})();
