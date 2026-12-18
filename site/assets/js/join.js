/* The applicant's private onboarding page (/join/).
 *
 * Opened from the link in every applicant email: the token is in the URL fragment (#t=…), removed from
 * the address bar at once and exchanged for a short session cookie, exactly like the SPILLer's response
 * page. The page shows one person's path — applied, training, onboarding forms, Connect account,
 * practice — with only the next thing to do made prominent. Forms open here (#form-<key>), so the
 * browser's Back button returns to the overview. */

import { call, loadBundle } from "./lib/api.js";
import { setContent, t, md, errorText, errorTextRef, applyImages } from "./lib/content.js";
import { h, $, $$, clear, announce } from "./lib/dom.js";
import { sessionWhen, DEFAULT_FORMS } from "/shared/forms.mjs";
import { iconSvg } from "/shared/icons.mjs";
import { formatLocal } from "/shared/time.mjs";
import { createForm } from "./lib/form-render.js";
import { formSheet, formParts, sheetBody, sheetFoot, doneSheet, sendForm, showProblems, arriveIn } from "./lib/form-flow.js";
import { errorPopup } from "./lib/error-popup.js";
import { mountCaptcha } from "./lib/captcha.js";
import { publicTestingBar } from "./lib/testing.js";
import { showAnnouncements } from "./lib/announcements.js";
import { stageLogos } from "./lib/logo-motion.js";
import { wirePolicyLinks } from "./lib/policy-popup.js";
import { wireBugReports } from "./lib/bug-report.js";
import { renderFundingLine, wireAsmLinks } from "./lib/funding.js";
import { pageBand } from "./lib/waves.js";

const main = () => $("#main");
let token = "";
let view = null;
let sample = null;          // on-page editing: a fictional view, never a real one
let bundle = null;

const fitBand = pageBand();   // the logo and the page's heading on the band, the waves under them
/* The heading and its opening words on the band (base.css › a page's band); a form's page has the logo there alone. */
const bandTop = (...nodes) => h("div", { class: "flow-top band-end" }, ...nodes);

function render(...nodes) {
  const m = clear(main());
  for (const n of nodes.flat()) if (n) m.appendChild(n);
  fitBand();
}
const focusTop = () => { window.scrollTo(0, 0); const hd = main().querySelector("h1"); if (hd) { hd.tabIndex = -1; hd.focus({ preventScroll: true }); } };

function applyChrome() {
  for (const el of $$("[data-copy]")) el.textContent = t(el.dataset.copy);
  for (const el of $$("[data-aria-label]")) el.setAttribute("aria-label", t(el.dataset.ariaLabel));
  applyImages();
  renderFundingLine();
  document.title = t("join.meta.title");
}

const card = (title, ...body) => h("section", { class: "card" }, h("h2", {}, title), ...body);

/* ---------------- the overview ---------------- */

function pathSteps(v) {
  const a = v.applicant;
  const done = {
    apply: true,
    training: v.trainingDone,
    forms: v.trainingDone && v.formsDone,
    connect: connectDone(a),
    practice: a.stage === "active",
    active: a.stage === "active",
  };
  const order = ["apply", "training", "forms", "connect", "practice", "active"];
  const now = order.find((k) => !done[k]);
  return h("ol", { class: "path" }, order.map((k, i) => {
    const state = done[k] ? "done" : k === now ? "now" : "later";
    return h("li", { class: `path-${state}`, "aria-current": state === "now" ? "step" : undefined },
      h("span", { class: "path-mark", "aria-hidden": "true" }, done[k] ? "✓" : String(i + 1)),
      h("span", { class: "path-text" }, t(`join.path.${k}`)),
      h("span", { class: "badge" }, t(`join.path.${state}`)));
  }));
}

function sessionCard(e) {
  if (!e) return h("p", {}, t("join.training.none"));
  return h("div", { class: "session-card" }, h("strong", { "data-data": "" }, e.name), h("span", { class: "muted", "data-data": "" }, sessionWhen(e)),
    e.location ? h("p", { class: "muted" }, t("forms.session.where", { where: e.location })) : null);
}

function trainingCard(v) {
  const a = v.applicant;
  const out = h("div", { "aria-live": "polite" });
  const parts = [sessionCard(a.session)];
  if (a.attendance === "attended" || v.trainingDone) parts.push(h("p", { class: "alert alert-success" }, t("join.training.attended")));
  else if (a.attendance === "no_show") {
    parts.push(h("div", { class: "alert alert-info", html: md("join.training.noShow") }));
    if (!v.sessions.length) parts.push(h("div", { html: md("join.training.noneOpen") }));
  }
  else if (a.status === "applied") parts.push(h("p", { class: "muted" }, t("join.training.review")));
  if (v.canChangeSession && v.sessions.length) {
    // Missed it: choosing another session is the one thing to do, so the button glows.
    const missed = a.attendance === "no_show";
    const opener = h("button", { type: "button", class: missed ? "btn btn-primary btn-glow" : "btn btn-secondary" }, t(missed ? "join.training.rebook" : "join.training.change"));
    const chooser = h("div", { hidden: true });
    const radios = v.sessions.map((e, i) => {
      const id = `move-${i}`;
      return h("label", { class: "session-choice", for: id }, h("input", { type: "radio", name: "move", id, value: e.id, checked: e.chosen && !missed }),
        h("span", { class: "session-text" }, h("strong", { "data-data": "" }, e.name), h("span", { class: "session-when", "data-data": "" }, sessionWhen(e)),
          e.location ? h("span", { class: "session-where" }, t("forms.session.where", { where: e.location })) : null));
    });
    const save = h("button", { type: "submit", class: "btn btn-primary" }, t("join.training.save"));
    const cancel = h("button", { type: "button", class: "btn btn-secondary" }, t("join.training.cancel"));
    const f = h("form", { novalidate: true }, h("fieldset", {}, h("legend", {}, t("join.training.choose")), h("div", { class: "session-list" }, radios)), h("div", { class: "btn-row btn-row-end" }, cancel, save));
    chooser.appendChild(f);
    opener.addEventListener("click", () => { chooser.hidden = false; opener.hidden = true; const c = f.querySelector("input:checked") || f.querySelector("input"); if (c) c.focus(); });
    cancel.addEventListener("click", () => { chooser.hidden = true; opener.hidden = false; opener.focus(); });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const picked = f.querySelector("input:checked");
      if (!picked || sample) return;
      save.disabled = true; save.setAttribute("aria-busy", "true"); save.textContent = t("join.training.saving");
      try {
        const r = await call("join.session", { eventId: picked.value });
        await reload();
        const msg = r.unchanged ? t("join.training.savedQuiet") : t("join.training.saved");
        main().prepend(h("p", { class: "alert alert-success", role: "status" }, msg));
        announce(msg);
      } catch (err) { save.disabled = false; save.removeAttribute("aria-busy"); save.textContent = t("join.training.save"); errorPopup(errorTextRef(err)); }
    });
    parts.push(h("div", { class: "btn-row" }, opener), chooser);
  }
  parts.push(out);
  return card(t("join.training.heading"), ...parts);
}

function formsCard(v) {
  const invited = v.applicant.status === "invited";
  // The next form to fill in glows gently, so it's the first thing the eye finds.
  const next = v.forms.find((f) => !f.locked && f.required && !f.done && !(f.where === "link" && f.link));
  const items = v.forms.map((f) => {
    let state;
    let action = null;
    if (!f.required && !f.done) state = t("join.forms.notNeeded");
    else if (f.locked) state = invited ? t("join.forms.lockedTraining") : t("join.forms.lockedInvite");
    else state = f.done ? t("join.forms.done") : t("join.forms.todo");
    if (!f.locked && f.where === "link" && f.link) {
      action = h("a", { class: "btn btn-secondary btn-small", href: f.link, target: "_blank", rel: "noopener noreferrer" }, t("forms.openElsewhere"));
    } else if (!f.locked) {
      action = h("a", { class: `btn ${f.done ? "btn-secondary" : "btn-primary"} btn-small${f === next ? " btn-glow" : ""}`, href: `#form-${f.key}` }, f.done ? t("join.forms.again") : t("join.forms.start"));
    }
    return h("li", { class: "form-item" },
      h("span", { "aria-hidden": "true" }, f.done ? "✓" : "○"),
      h("span", { class: "form-item-title", "data-data": "" }, f.title),
      h("span", { class: "form-item-state" }, state), action);
  });
  return card(t("join.forms.heading"),
    v.trainingDone && v.formsDone ? h("p", { class: "alert alert-success" }, t("join.forms.allDone")) : null,
    h("ul", { class: "form-list" }, items));
}

/* The Connect account: made once the forms are in (or when Membership presses the button). Until they
 * have signed in, the one thing to press glows. */
const connectDone = (a) => a.connected && (a.signedIn || a.connect !== "created");

function connectCard(v) {
  const a = v.applicant;
  const head = t("join.connect.heading");
  const portal = (glow) => h("p", {}, h("a", { class: `btn btn-primary${glow ? " btn-glow" : ""}`, href: "/portal/" }, t("join.connect.signin")));
  if (a.connected && a.connect === "created" && !a.signedIn) {
    const btn = h("button", { type: "button", class: "btn btn-primary btn-glow" }, t("join.connect.setup"));
    const out = h("div", { "aria-live": "polite" });
    btn.addEventListener("click", async () => {
      if (sample) return;
      btn.disabled = true; btn.setAttribute("aria-busy", "true");
      btn.textContent = t("join.connect.opening");
      try {
        const r = await call("join.connect_setup");
        if (r.url) { location.assign(r.url); return; }
        out.replaceChildren(h("p", { class: "alert alert-info", role: "status" }, t(r.ready ? "join.connect.ready" : "join.connect.existing")), portal(true));
        btn.hidden = true;
      } catch (err) {
        btn.disabled = false; btn.removeAttribute("aria-busy");
        btn.textContent = t("join.connect.setup");
        errorPopup(errorTextRef(err));
      }
    });
    return card(head, h("p", {}, t("join.connect.created")), h("div", { class: "btn-row btn-row-end" }, btn), out);
  }
  if (a.connected) return card(head, h("p", {}, t(a.connect === "existing" && !a.signedIn ? "join.connect.existing" : "join.connect.linked")), portal(!a.signedIn));
  if (a.connect === "test") return card(head, h("p", { class: "alert alert-info" }, t("join.connect.test")));
  if (a.connect === "queued") return card(head, h("p", { class: "alert alert-info" }, t("join.connect.queued")));
  if (v.trainingDone && v.formsDone && a.status === "invited") return card(head, h("p", { class: "alert alert-info" }, t("join.connect.waiting")));
  return card(head, h("div", { html: md("join.connect.body") }));
}

function withdrawCard(v) {
  const a = v.applicant;
  if (!["applied", "invited"].includes(a.status) || a.stage === "active") return null;
  const btn = h("button", { type: "button", class: "btn btn-danger" }, t("join.withdraw.button"));
  const box = h("div", { class: "inline-confirm", hidden: true });
  const yes = h("button", { type: "button", class: "btn btn-danger" }, t("join.withdraw.yes"));
  const no = h("button", { type: "button", class: "btn btn-secondary" }, t("join.withdraw.no"));
  box.append(h("div", { html: md("join.withdraw.confirm") }), h("div", { class: "btn-row btn-row-end" }, no, yes));
  btn.addEventListener("click", () => { box.hidden = false; btn.hidden = true; no.focus(); });
  no.addEventListener("click", () => { box.hidden = true; btn.hidden = false; btn.focus(); });
  yes.addEventListener("click", async () => {
    if (sample) return;
    yes.disabled = true; yes.setAttribute("aria-busy", "true");
    try {
      await call("join.withdraw", { confirm: true });
      await reload();
      main().prepend(h("p", { class: "alert alert-success", role: "status" }, t("join.withdraw.done")));
      announce(t("join.withdraw.done"));
    } catch (err) { yes.disabled = false; yes.removeAttribute("aria-busy"); errorPopup(errorTextRef(err)); }
  });
  return h("section", { class: "card card-quiet" }, h("h2", {}, t("join.withdraw.heading")), h("div", { class: "btn-row" }, btn), box);
}

function closeButton() {
  const b = h("button", { type: "button", class: "btn btn-secondary" }, t("join.close"));
  b.addEventListener("click", async () => {
    if (!sample) { try { await call("join.close"); } catch { /* already closed */ } }
    showClosed();
  });
  return h("div", { class: "btn-row btn-row-end" }, b);
}

function showView(v) {
  const a = v.applicant;
  const top = bandTop(h("h1", {}, t("join.heading", { name: a.firstName })), h("div", { class: "flow-intro", html: md("join.intro") }));
  const help = h("div", { class: "small muted", html: md("join.help") });
  if (a.status === "declined" || a.status === "withdrawn") {
    render(top, h("div", { class: "alert alert-info", html: md(`join.status.${a.status}`) }), help, closeButton());
    return;
  }
  render(top,
    a.status === "applied" ? h("p", { class: "alert alert-info" }, t("join.status.applied")) : null,
    card(t("join.path.heading"), pathSteps(v)),
    trainingCard(v),
    formsCard(v),
    connectCard(v),
    withdrawCard(v),
    help, closeButton());
  document.title = t("join.meta.title");
}

/* ---------------- one onboarding form ---------------- */

async function showForm(key) {
  let r;
  try { r = sample ? { form: sampleForm(key) } : await call("join.form", { form: key }); }
  catch (err) {
    if (err.code === "applicant.session_expired") return showInvalid();
    errorPopup(errorTextRef(err));
    return;
  }
  drawForm(key, r.form);
  focusTop();
}

/* `kept`: the answers and files of the same form drawn before, when it changed while it was open. */
function drawForm(key, f, kept = null) {
  const def = f.def;
  const errorsEl = h("div", {});
  const fm = createForm(def, {
    answers: kept ? kept.answers : f.answers, notRequired: f.notRequired, idPrefix: `form-${key}`,
    files: kept ? [...new Map([...(f.files || []), ...kept.files].map((x) => [x.id, x])).values()] : f.files,
    upload: sample ? null : async (q, file) => (await call("join.upload", { form: key, question: q.id, name: file.name, dataBase64: file.dataBase64 })).file,
  });
  const send = h("button", { type: "submit", class: "btn btn-primary" }, t("forms.submit"));
  const formEl = h("form", { novalidate: true, "aria-labelledby": "form-title" },
    sheetBody(f.lastSubmittedAt ? h("p", { class: "alert alert-info" }, t("forms.lastSent", { date: formatLocal(f.lastSubmittedAt) })) : null,
      errorsEl, formParts(fm.sections)),
    sheetFoot(send));
  if (sample) {
    // On-page editing: the check shows its problems, and nothing is sent.
    formEl.addEventListener("submit", (e) => { e.preventDefault(); const errs = fm.check(); if (errs.length) showProblems(fm, errorsEl, errs); });
  } else {
    sendForm(formEl, {
      form: f, fm, button: send, errorsEl,
      submit: (answers, commandId) => call("join.submit", { form: key, answers, commandId }),
      sent: (out) => {
        render(doneSheet({ heading: t("forms.sent"), done: out.done }, backLink(true)));
        focusTop();
        announce(t("forms.sent"));
      },
      failed: (err) => {
        if (err.code === "applicant.session_expired") { showInvalid(); return null; }
        clear(errorsEl);
        errorPopup(errorTextRef(err));
        return null;
      },
      reload: async () => (await call("join.form", { form: key })).form,
      redraw: (fresh, keep) => drawForm(key, fresh, keep),
    });
  }
  render(backLink(), formSheet({ title: def.title, titleId: "form-title", intro: def.intro }, formEl));
  arriveIn(formEl.querySelector(".form-sheet-body"));
  document.title = t("join.meta.form", { form: def.title });
  return { fm, errorsEl };
}

function backLink(primary = false) {
  return h("p", {}, h("a", { class: primary ? "btn btn-primary" : "back-link", href: "#" }, primary ? "" : h("span", { class: "back-link-icon", "aria-hidden": "true", html: iconSvg("back", { size: 18, strokeWidth: 2.4 }) }), t("join.form.back")));
}

/* ---------------- link problems ---------------- */

function showClosed() {
  render(bandTop(h("h1", {}, t("join.meta.title")), h("p", { class: "flow-intro" }, t("join.closed"))));
}

function lostForm() {
  let captchaToken = "";
  const email = h("input", { type: "email", id: "lost-email", autocomplete: "email", required: true });
  const out = h("div", { "aria-live": "polite" });
  const box = h("div", { class: "captcha-box" });
  const form = h("form", { novalidate: true },
    h("div", { class: "field" }, h("label", { for: "lost-email" }, t("join.lost.email")), email), box,
    h("div", { class: "btn-row btn-row-end" }, h("button", { type: "submit", class: "btn btn-primary" }, t("join.lost.submit"))), out);
  const key = bundle && bundle.intake && bundle.intake.captchaSiteKey;
  const captcha = mountCaptcha(box, key, (tok) => { captchaToken = tok; }, { id: "lost-captcha" });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (sample) return;
    try { await call("join.lost", { email: email.value, captchaToken }); out.replaceChildren(h("p", { class: "alert alert-success", role: "status" }, t("join.lost.done"))); }
    catch (err) { captcha.reset(); errorPopup(errorTextRef(err)); }
  });
  return h("section", { class: "card" }, h("h2", {}, t("join.lost.heading")), h("div", { html: md("join.lost.body") }), form);
}

function showExpired() {
  const out = h("div", { "aria-live": "polite" });
  const btn = h("button", { type: "button", class: "btn btn-primary" }, t("join.expired.button"));
  btn.addEventListener("click", async () => {
    btn.disabled = true; btn.setAttribute("aria-busy", "true");
    if (!sample) { try { await call("join.renew", { token }); } catch { /* the same answer either way */ } }
    out.replaceChildren(h("p", { class: "alert alert-success" }, t("join.expired.done")));
    announce(t("join.expired.done"));
  });
  render(bandTop(h("h1", {}, t("join.expired.heading")), h("div", { class: "flow-intro", html: md("join.expired.body") })), h("div", { class: "btn-row btn-row-end" }, btn), out, lostForm());
}

function showInvalid() {
  render(bandTop(h("h1", {}, t("join.invalid.heading")), h("div", { class: "flow-intro", html: md("join.invalid.body") })), lostForm());
}

/* ---------------- moving around ---------------- */

async function reload() {
  view = sample || (await call("join.view")).view;
  showView(view);
}

async function onHash() {
  const m = /^#form-([a-z_]+)$/.exec(location.hash);
  if (m) return showForm(m[1]);
  if (!view) return;
  try { await reload(); } catch (err) { return err.code === "applicant.session_expired" ? showInvalid() : showClosed(); }
  focusTop();
}

/* ---------------- edit text on the page (/join/?edit=1): fictional samples only ---------------- */

function sampleView(kind) {
  const session = { id: "sample", name: "Student Supporter Training", date: "2026-10-14", start: "18:00", end: "20:00", location: "Fictional Hall, Room 100" };
  const attended = kind === "attended" || kind === "connect";
  const missed = kind === "missed";
  const forms = ["topic_form", "resource_form", "onboarding_form"].map((key, i) => ({ key, title: DEFAULT_FORMS[key].title, where: "spill", link: "", opens: "training",
    required: true, done: kind === "connect" || (attended && i === 0), at: null, locked: !attended }));
  return {
    applicant: { ref: "AP-SAMPLE00", name: "Sam Example", firstName: "Sam", email: "sam.example@example.org", status: kind === "applied" ? "applied" : kind === "declined" ? "declined" : "invited",
      attendance: attended ? "attended" : missed ? "no_show" : "rsvp", appliedAt: "2026-10-01T15:00:00Z", session, sessionId: "sample",
      connected: kind === "connect", connect: kind === "connect" ? "created" : "", signedIn: false, stage: null },
    trainingDone: attended, sessions: attended ? [] : missed ? [{ ...session, id: "sample-2", date: "2026-10-21" }] : [{ ...session, chosen: true }, { ...session, id: "sample-2", date: "2026-10-21" }],
    canChangeSession: !attended, forms, formsDone: kind === "connect", intranetOrigin: "",
  };
}
function sampleForm(key) {
  return { key, version: 0, def: DEFAULT_FORMS[key] || DEFAULT_FORMS.topic_form, answers: {}, lastSubmittedAt: null, lastRef: null, files: [], notRequired: [] };
}

async function startEditing() {
  const { openEditLayer } = await import("./lib/edit-layer.js");
  let state = "invited";
  const show = {
    invited: () => { sample = sampleView("invited"); showView(sample); },
    missed: () => { sample = sampleView("missed"); showView(sample); },
    attended: () => { sample = sampleView("attended"); showView(sample); },
    form: () => { sample = sampleView("attended"); showForm("onboarding_form"); },
    connect: () => { sample = sampleView("connect"); showView(sample); },
    applied: () => { sample = sampleView("applied"); showView(sample); },
    declined: () => { sample = sampleView("declined"); showView(sample); },
    expired: () => { sample = sampleView("invited"); showExpired(); },
    invalid: () => { sample = sampleView("invited"); showInvalid(); },
    closed: () => { sample = sampleView("invited"); showClosed(); },
  };
  await openEditLayer({
    surface: "join",
    rerender: async () => { applyChrome(); show[state](); await publicTestingBar(bundle); },
    states: Object.keys(show).map((id) => ({ id, labelKey: `editor.onpage.joinState.${id}`, show: () => { state = id; show[id](); } })),
  });
}

(async () => {
  wirePolicyLinks();   // Privacy, Terms and Accessibility open as pop-ups
  wireBugReports();   // Report a Bug, in the footer
  wireAsmLinks();   // the ASM name in the funding line opens its pop-up
  bundle = await loadBundle();
  setContent(bundle.content || {});
  applyChrome();
  stageLogos();
  publicTestingBar(bundle);
  showAnnouncements(bundle.announcements, { popups: false });
  $("#loading [data-loading-copy]").textContent = t("join.loading");
  if (new URLSearchParams(location.search).has("edit") && !/[#&]t=/.test(location.hash)) {
    sample = sampleView("invited");
    showView(sample);
    return startEditing();
  }
  const m = /[#&]t=([A-Za-z0-9_-]{20,200})/.exec(location.hash);
  if (m) {
    token = m[1];
    history.replaceState(null, "", location.pathname);   // the token leaves the address bar at once
    try { await call("join.exchange", { token }); }
    catch (e) {
      if (e.code === "link.expired" || e.code === "link.revoked") return showExpired();
      return showInvalid();
    }
  }
  window.addEventListener("hashchange", onHash);
  try { view = (await call("join.view")).view; }
  catch { return showInvalid(); }
  if (/^#form-/.test(location.hash)) return showForm(location.hash.slice(6));
  showView(view);
})();
