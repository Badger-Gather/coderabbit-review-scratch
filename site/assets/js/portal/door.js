/* The portal's two signed-out doors (exposure fix 3, 30 November 2026).
 *
 * The portal's code now loads only after sign-in (ops/artifact.mjs keeps it out of the
 * published site; netlify/lib/router.mjs serves it to a validated session), so the two
 * screens a signed-out visitor can still reach — the master admin sign-in at /portal/a
 * and the set-password page — are drawn here, by this small public module the boot
 * loads instead of the portal core. The member sign-in is the homepage pop-up, as
 * before (boot.js sends a signed-out visitor there).
 *
 * The two screens are app.js's own renderMasterSignin and renderSetPassword, carried
 * over whole — same words (the same t() keys, read from the same public bundle, so the
 * wording cannot drift), same fields, same actions, same answers. The small building
 * blocks they use from portal/ui.js (done, the error box, notice, field, reqMark) are
 * carried over with them, for the same reason sso doors elsewhere keep their own form:
 * ui.js is part of the gated core now, and these two screens must work before any of
 * it loads. A change to either screen must be made in both places; the checks compare
 * the two doors' action names and word keys (test/exposure-fixes.test.mjs).
 *
 * Signing in hands over exactly as the core's own screens do: the master sign-in and
 * a spent activation replace the address with /portal/#/, where the boot finds the new
 * session and loads the core; a visitor who turns out to be signed in already (the
 * `me` answer the core's router would have taken) is handed to the core in place. */

import { call, loadBundle, BOOT_CALL_TIMEOUT_MS } from "../lib/api.js";
import { setContent, t, md, errorText, reasonText, applyImage, applyImages, midSentence } from "../lib/content.js";
import { bootFailed, markBooted } from "./boot-screen.js";
import { h, clear, announce } from "../lib/dom.js";
import { errorPopup } from "../lib/error-popup.js";
import { mountCaptcha } from "../lib/captcha.js";
import { stageLogo } from "../lib/logo-motion.js";
import { wirePolicyLinks } from "../lib/policy-popup.js";
import { wireBugReports } from "../lib/bug-report.js";
import { iconSvg } from "/shared/icons.mjs";
import { formatDay } from "/shared/time.mjs";

/* ---- the signed-out chrome: what app.js › renderChrome draws with nobody signed in ---- */

function chrome() {
  document.getElementById("brand-text").textContent = t("portal.brand");
  document.getElementById("brand").setAttribute("aria-label", t("portal.brandHome"));
  applyImages(document.querySelector(".portal-header"));
  stageLogo(document.querySelector("#brand img"));
  document.getElementById("skip-link").textContent = t("portal.skip");
  const footer = document.getElementById("footer-links");
  footer.setAttribute("aria-label", t("home.footer.links"));
  for (const id of ["nav", "tabbar"]) document.getElementById(id).setAttribute("aria-label", t("portal.nav.label"));
  for (const a of document.querySelectorAll(".portal-footer [data-copy]")) a.textContent = t(a.dataset.copy);
  document.body.classList.remove("signed-in");
}

/* ---- ui.js's building blocks, as app.js's two doors use them ---- */

const main = () => document.getElementById("main");

function done(el = main()) {
  document.body.classList.remove("is-loading");
  el.removeAttribute("aria-busy");
  el.removeAttribute("data-quiet");
  el.inert = false;
  const bar = document.getElementById("load-status");
  if (bar) bar.textContent = "";
}

function errorDetail(err) {
  const body = (err && err.body) || {};
  const nodes = [];
  if (body.scenario) nodes.push(h("p", {}, t("testing.load.stoppedAt", { scenario: String(body.scenario), name: String(body.scenarioName || "") })));
  if (Array.isArray(body.errors) && body.errors.length) {
    nodes.push(h("ul", {}, body.errors.filter((e) => e && (e.label || e.question)).map((e) => h("li", {}, `${e.label || e.question || ""}${e.row ? ` — ${e.row}` : ""}: ${reasonText(e.code || "")}`))));
  }
  if (body.detail) nodes.push(h("p", {}, String(body.detail)));
  return nodes;
}

const INELIGIBLE = ["fictional", "access", "role", "activation", "year", "unavailable", "away", "history", "forms_coverage", "forms_resource", "topic", "cap"];
function ineligibleText(err) {
  const list = err && err.code === "assignment.supporter_ineligible" && err.body && Array.isArray(err.body.ineligible) ? err.body.ineligible : [];
  if (!list.length) return null;
  const why = (b) => t(`errors.ineligible.${INELIGIBLE.includes(b.reason) ? b.reason : "access"}`,
    { year: String(b.year || ""), minimum: String(b.minimum ?? ""), max: String(b.max ?? ""), from: formatDay(b.from), until: formatDay(b.until),
      sync: midSentence(t("ops.sync.now")), tab: t("ops.tab.health") });
  return [
    h("p", {}, t("errors.ineligible.some")),
    h("ul", {}, list.map((b) => h("li", {}, t("errors.ineligible.who", { name: b.name || b.assignment || t("errors.ineligible.someone"), why: why(b) })))),
    h("p", {}, t(err.body.step === "propose" ? "errors.ineligible.next.propose" : "errors.ineligible.next.approve")),
  ];
}

function neededText(err) {
  const needs = err && err.code === "perm.denied" && err.body && Array.isArray(err.body.needs) ? err.body.needs : [];
  if (!needs.length) return "";
  const area = t(`portal.denied.area.${needs[0]}`) || t(`ops.perm.cap.${needs[0]}`);
  return area ? t("portal.denied.needs", { area }) : t("portal.denied.plain");
}

function errorBox(err) {
  const code = (err && err.code) || "server.error";
  const need = neededText(err);
  const blocked = ineligibleText(err);
  const detail = errorDetail(err);
  /* The reference is the box's last line (the error-reference scheme, 4 December 2026):
   * after the message, the remedy it names and any detail the refusal carries. */
  const refLine = err && err.body && err.body.reference ? h("p", {}, t("portal.reference", { id: err.body.reference })) : null;
  if (blocked) return h("div", { class: "alert alert-error", role: "alert" }, ...blocked, ...detail, ...(refLine ? [refLine] : []));
  if (detail.length) return h("div", { class: "alert alert-error", role: "alert" }, h("p", {}, errorText(code) + (need ? ` ${need}` : "")), ...detail, ...(refLine ? [refLine] : []));
  return h("div", { class: "alert alert-error", role: "alert" }, errorText(code) + (need ? ` ${need}` : ""), ...(refLine ? [refLine] : []));
}

function showError(err, where) {
  const box = errorBox(err);
  const dialog = where && where.closest ? where.closest("dialog") : null;
  if (dialog && dialog.open) {
    clear(where);
    where.appendChild(box);
    announce(box.textContent, { assertive: true });
    return box;
  }
  errorPopup([...box.childNodes]);
  return box;
}

function notice(text, kind = "success", { dismissAfter = 0 } = {}) {
  const box = h("div", { class: `alert alert-${kind}`, role: "status" }, text);
  announce(text);
  if (dismissAfter > 0) setTimeout(() => {
    if (!box.isConnected) return;
    box.classList.add("is-leaving");
    setTimeout(() => box.remove(), 500);
  }, dismissAfter);
  return box;
}

const reqMark = () => h("span", { class: "req", "aria-hidden": "true" }, "*");
const FORM_CONTROL = new Set(["INPUT", "SELECT", "TEXTAREA"]);
const isRequired = (c) => !!(c && (c.required || c.getAttribute("aria-required") === "true"));
function needs(control) {
  if (control && FORM_CONTROL.has(control.tagName) && !control.required) control.setAttribute("aria-required", "true");
  return control;
}
function field(id, label, control, help = "", { required = false } = {}) {
  control.id = control.id || id;
  if (required) needs(control);
  if (help) control.setAttribute("aria-describedby", `${id}-help`);
  return h("div", { class: "field" }, h("label", { for: control.id }, label, required || isRequired(control) ? [" ", reqMark()] : null), control,
    help ? h("span", { class: "help", id: `${id}-help` }, help) : null);
}

/* ---------------- the master admin sign-in (app.js › renderMasterSignin) ---------------- */

/* /portal/a: the master admin sign-in — an account name and a password, nothing else. The fields are the
 * same rounded entry as the homepage's email; the password can be shown while typing; a password
 * manager can fill both (named, with the usual autocomplete hints); pasting works; Enter signs in. The
 * server answers every failure the same way (and limits attempts); when the deployment isn't set up it
 * names the missing settings. After two failures against the account the server also asks for the
 * verification check (the CAPTCHA gate): the reply names it, and only then does the check appear. */
async function renderMasterSignin(params = new URLSearchParams()) {
  done();
  markBooted();
  const user = h("input", { type: "text", id: "master-user", name: "username", class: "entry", autocomplete: "username", autocapitalize: "none", spellcheck: "false", required: true, maxlength: 80 });
  const pass = h("input", { type: "password", id: "master-password", name: "password", class: "entry", autocomplete: "current-password", required: true, maxlength: 200 });
  const eye = h("button", { type: "button", class: "entry-eye", "aria-pressed": "false", "aria-controls": "master-password" });
  const drawEye = () => {
    const shown = pass.type === "text";
    eye.setAttribute("aria-pressed", String(shown));
    eye.setAttribute("aria-label", shown ? t("portal.signin.master.hide") : t("portal.signin.master.show"));
    eye.dataset.tip = eye.getAttribute("aria-label");
    eye.innerHTML = iconSvg(shown ? "eyeoff" : "eye", { size: 20, strokeWidth: 2 });
  };
  eye.addEventListener("click", () => { pass.type = pass.type === "password" ? "text" : "password"; drawEye(); pass.focus(); });
  drawEye();
  const out = h("div", { "aria-live": "polite", class: "signin-out" });
  /* The verification check, mounted only when a reply names it (the gate, above). Each attempt needs
   * a fresh token — the check's tokens work once — so it is reset after every try. */
  const captchaBox = h("div", { class: "captcha-box master-captcha", hidden: true });
  let captcha = null;
  let captchaToken = "";
  const showCaptcha = (key) => {
    captchaBox.hidden = false;
    if (!captcha) captcha = mountCaptcha(captchaBox, key || "", (tok) => { captchaToken = tok; }, { id: "master-captcha" });
  };
  const label = h("span", {}, t("portal.signin.master.submit"));
  const submit = h("button", { type: "submit", class: "btn btn-primary signin-connect" }, h("span", { class: "btn-spinner", "aria-hidden": "true" }), label);
  const err = params.get("error");
  const heading = h("h1", { tabindex: "-1", id: "page-title", class: "signin-heading" }, t("portal.signin.master.heading"));
  const problem = (input, text) => {
    for (const i of [user, pass]) i.removeAttribute("aria-invalid");
    if (input) input.setAttribute("aria-invalid", "true");
    clear(out).appendChild(h("div", { class: "alert alert-error", role: "alert" }, text));
  };
  const form = h("form", { class: "stack master-form", novalidate: true, method: "post", action: "#" },
    field("master-user", t("portal.signin.master.user"), user),
    h("div", { class: "field" }, h("label", { for: "master-password" }, t("portal.signin.master.password"), " ", reqMark()), h("div", { class: "entry-wrap" }, pass, eye)),
    captchaBox,
    h("div", { class: "signin-actions" }, submit), out);
  for (const i of [user, pass]) i.addEventListener("input", () => { i.removeAttribute("aria-invalid"); });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!user.value.trim()) { problem(user, t("portal.signin.master.needUser")); user.focus(); return; }
    if (!pass.value) { problem(pass, t("portal.signin.master.needPassword")); pass.focus(); return; }
    if (captcha && !captchaToken) { problem(null, errorText("captcha.required")); return; }
    clear(out);
    submit.disabled = true;
    submit.setAttribute("aria-busy", "true");
    form.classList.add("is-busy");
    for (const i of [user, pass]) i.readOnly = true;
    label.textContent = t("portal.signin.master.working");
    try {
      await call("auth.master", { user: user.value, password: pass.value, ...(captchaToken ? { captchaToken } : {}) }, { persistent: true });
      label.textContent = t("portal.signin.master.opening");
      location.replace("/portal/#/");
      return;
    } catch (x) {
      pass.value = "";
      if (x.code === "config.missing" && x.body && Array.isArray(x.body.missing)) problem(null, t("portal.signin.master.missing", { names: x.body.missing.join(", ") }));
      else { showError(x, out); pass.setAttribute("aria-invalid", "true"); }
      if (x.body && x.body.captchaRequired) showCaptcha(x.body.captchaSiteKey);
      if (captcha) captcha.reset();
      (user.value ? pass : user).focus();
    }
    submit.disabled = false;
    submit.removeAttribute("aria-busy");
    form.classList.remove("is-busy");
    for (const i of [user, pass]) i.readOnly = false;
    label.textContent = t("portal.signin.master.submit");
  });
  /* The two code doors (lib/master-codes.mjs), folded under the sign-in form: activation for an
   * account's first sign-in, recovery for a forgotten password. Each fold is the sign-in form's
   * shape — account, the code, a new password — and the server answers their failures the same
   * way it answers the sign-in's, CAPTCHA gate included, so each fold carries the check too,
   * shown when a reply names it. A spent activation opens the first session, like the sign-in;
   * a spent recovery sets the password and leaves the person to sign in with it. */
  const codeFold = ({ idp, summary, action, doneNote = "" }) => {
    const fUser = h("input", { type: "text", id: `${idp}-user`, class: "entry", autocomplete: "username", autocapitalize: "none", spellcheck: "false", required: true, maxlength: 80 });
    const fCode = h("input", { type: "text", id: `${idp}-code`, class: "entry", autocomplete: "one-time-code", autocapitalize: "characters", spellcheck: "false", required: true, maxlength: 60 });
    const fPass = h("input", { type: "password", id: `${idp}-password`, class: "entry", autocomplete: "new-password", required: true, maxlength: 200 });
    const fOut = h("div", { "aria-live": "polite", class: "signin-out" });
    const fCaptchaBox = h("div", { class: "captcha-box master-captcha", hidden: true });
    let fCaptcha = null, fToken = "";
    const fShowCaptcha = (key) => { fCaptchaBox.hidden = false; if (!fCaptcha) fCaptcha = mountCaptcha(fCaptchaBox, key || "", (tok) => { fToken = tok; }, { id: `${idp}-captcha` }); };
    const fSubmit = h("button", { type: "submit", class: "btn btn-primary" }, t("portal.signin.master.codeSubmit"));
    const fForm = h("form", { class: "stack master-form", novalidate: true, method: "post", action: "#" },
      field(`${idp}-user`, t("portal.signin.master.user"), fUser),
      field(`${idp}-code`, t("portal.signin.master.code"), fCode),
      field(`${idp}-password`, t("portal.signin.master.newPassword"), fPass),
      fCaptchaBox,
      h("div", { class: "signin-actions" }, fSubmit), fOut);
    fForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!fUser.value.trim()) { fUser.focus(); return; }
      if (!fCode.value.trim()) { fCode.focus(); return; }
      if (!fPass.value) { fPass.focus(); return; }
      if (fCaptcha && !fToken) { clear(fOut).appendChild(h("div", { class: "alert alert-error", role: "alert" }, errorText("captcha.required"))); return; }
      clear(fOut);
      fSubmit.disabled = true;
      try {
        await call(action, { user: fUser.value, code: fCode.value, password: fPass.value, ...(fToken ? { captchaToken: fToken } : {}) }, { persistent: true });
        if (action === "auth.master.activate") { location.replace("/portal/#/"); return; }
        fCode.value = ""; fPass.value = "";
        clear(fOut).appendChild(notice(doneNote));
      } catch (x) {
        showError(x, fOut);
        if (x.body && x.body.captchaRequired) fShowCaptcha(x.body.captchaSiteKey);
        if (fCaptcha) fCaptcha.reset();
      }
      fSubmit.disabled = false;
    });
    const fold = h("details", { class: "fold" }, h("summary", {}, summary), h("div", { class: "fold-body stack" }, fForm));
    fold.addEventListener("toggle", () => { if (fold.open && !fUser.value) fUser.value = user.value; });
    return fold;
  };
  const activateFold = codeFold({ idp: "master-activate", summary: t("portal.signin.master.activateSummary"), action: "auth.master.activate" });
  const recoverFold = codeFold({ idp: "master-recover", summary: t("portal.signin.master.recoverSummary"), action: "auth.master.recover", doneNote: t("portal.signin.master.recovered") });
  const formCol = h("div", { class: "signin-formcol" },
    heading,
    err ? h("div", { class: "alert alert-error", role: "alert" }, errorText(err) + (params.get("ref") ? ` ${t("portal.reference", { id: params.get("ref") })}` : "")) : null,
    params.get("signedout") ? notice(t("portal.signin.signedOut")) : null,
    h("div", { class: "signin-lede", html: md("portal.signin.master.body") }),
    form,
    activateFold,
    recoverFold,
    h("p", { class: "signin-alt" }, h("a", { href: "/portal/" }, t("portal.signin.master.connect"))));
  const masterLogo = h("img", { class: "signin-logo", src: "/assets/img/logo-wide-480.webp", srcset: "/assets/img/logo-wide-480.webp 480w, /assets/img/logo-wide-720.webp 720w", sizes: "240px", alt: "", width: 240, height: 164 });
  applyImage(masterLogo, "portal.brandImage");
  const pane = h("div", { class: "signin-pane" },
    stageLogo(masterLogo),
    h("p", { class: "signin-secure" }, h("span", { class: "signin-tick", html: iconSvg("shield", { size: 22, strokeWidth: 2.1 }) }), h("span", {}, t("portal.signin.master.security"))));
  const back = h("a", { class: "back-link", href: "/" }, h("span", { class: "back-link-icon", html: iconSvg("back", { size: 18, strokeWidth: 2.4 }) }), h("span", {}, t("portal.signin.home")));
  clear(document.getElementById("main")).appendChild(h("div", { class: "signin-wrap" }, back, h("div", { class: "card signin-card" }, formCol, pane)));
  document.title = `${t("portal.signin.master.heading")} · ${t("portal.meta.title")}`;
  document.body.classList.add("is-signin");
  window.scrollTo(0, 0);
  heading.focus({ preventScroll: true });
}

/* ---------------- the set-password page (app.js › renderSetPassword) ---------------- */

/* /portal/#/set-password: the link carries a one-time token; this page asks for the
 * new password and nothing else, and setting it signs the person in. The form is the master
 * sign-in's shape. On a Connect instance the action behind it refuses as not set up, so the
 * page can be reached but never used. */
async function renderSetPassword(params = new URLSearchParams()) {
  done();
  markBooted();
  const token = params.get("token") || "";
  const pass = h("input", { type: "password", id: "setpass-password", name: "password", class: "entry", autocomplete: "new-password", required: true, maxlength: 256 });
  const eye = h("button", { type: "button", class: "entry-eye", "aria-pressed": "false", "aria-controls": "setpass-password" });
  const drawEye = () => {
    const shown = pass.type === "text";
    eye.setAttribute("aria-pressed", String(shown));
    eye.setAttribute("aria-label", shown ? t("portal.signin.master.hide") : t("portal.signin.master.show"));
    eye.dataset.tip = eye.getAttribute("aria-label");
    eye.innerHTML = iconSvg(shown ? "eyeoff" : "eye", { size: 20, strokeWidth: 2 });
  };
  eye.addEventListener("click", () => { pass.type = pass.type === "password" ? "text" : "password"; drawEye(); pass.focus(); });
  drawEye();
  const out = h("div", { "aria-live": "polite", class: "signin-out" });
  const label = h("span", {}, t("portal.setpassword.submit"));
  const submit = h("button", { type: "submit", class: "btn btn-primary signin-connect" }, h("span", { class: "btn-spinner", "aria-hidden": "true" }), label);
  const heading = h("h1", { tabindex: "-1", id: "page-title", class: "signin-heading" }, t("portal.setpassword.heading"));
  const problem = (input, text) => {
    pass.removeAttribute("aria-invalid");
    if (input) input.setAttribute("aria-invalid", "true");
    clear(out).appendChild(h("div", { class: "alert alert-error", role: "alert" }, text));
  };
  const form = h("form", { class: "stack master-form", novalidate: true, method: "post", action: "#" },
    h("div", { class: "field" }, h("label", { for: "setpass-password" }, t("portal.setpassword.password"), " ", reqMark()), h("div", { class: "entry-wrap" }, pass, eye)),
    h("div", { class: "signin-actions" }, submit), out);
  pass.addEventListener("input", () => { pass.removeAttribute("aria-invalid"); });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!pass.value) { problem(pass, t("portal.setpassword.needPassword")); pass.focus(); return; }
    clear(out);
    submit.disabled = true;
    submit.setAttribute("aria-busy", "true");
    form.classList.add("is-busy");
    pass.readOnly = true;
    label.textContent = t("portal.setpassword.working");
    try {
      await call("auth.local.set", { token, password: pass.value }, { persistent: true });
      location.replace("/portal/#/");
      return;
    } catch (x) {
      pass.value = "";
      showError(x, out);
      pass.setAttribute("aria-invalid", "true");
      pass.focus();
    }
    submit.disabled = false;
    submit.removeAttribute("aria-busy");
    form.classList.remove("is-busy");
    pass.readOnly = false;
    label.textContent = t("portal.setpassword.submit");
  });
  const formCol = h("div", { class: "signin-formcol" },
    heading,
    h("div", { class: "signin-lede", html: md("portal.setpassword.body") }),
    form);
  const back = h("a", { class: "back-link", href: "/" }, h("span", { class: "back-link-icon", html: iconSvg("back", { size: 18, strokeWidth: 2.4 }) }), h("span", {}, t("portal.signin.home")));
  clear(document.getElementById("main")).appendChild(h("div", { class: "signin-wrap" }, back, h("div", { class: "card signin-card" }, formCol)));
  document.title = `${t("portal.setpassword.heading")} · ${t("portal.meta.title")}`;
  document.body.classList.add("is-signin");
  window.scrollTo(0, 0);
  heading.focus({ preventScroll: true });
}

/* ---------------- which door, and the words first ---------------- */

function parseHash() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [path, query = ""] = raw.split("?");
  return { path, params: new URLSearchParams(query) };
}

(async () => {
  const bundle = await loadBundle();
  setContent(bundle.content || {});
  document.title = t("portal.meta.title");
  wirePolicyLinks();   // Privacy, Terms and Accessibility in the footer open as pop-ups
  wireBugReports({ portal: () => document.body.classList.contains("signed-in") });
  chrome();
  const { path, params } = parseHash();
  if (path === "/set-password") { await renderSetPassword(params); return; }
  /* The sign-in route itself is public in the core's table, so it draws without asking
   * who this is; any other address at the master door asks first, as the core's router
   * does — a session that answers is handed to the core in place, and a refusal names
   * its error over the form, the way the router's send has always named it. */
  if (path === "/signin") { await renderMasterSignin(params); return; }
  let me = null;
  try { me = await call("me", {}, { persistent: true, timeoutMs: BOOT_CALL_TIMEOUT_MS }); } catch (e) {
    /* A wait past the boot's limit, and a fault on the server's side, are the
     * boot's own states (boot-screen.js), not errors over the sign-in form
     * (blank-screen fixes, 4 December 2026). */
    if (e && e.code === "timeout") { bootFailed("slow", e.body && e.body.reference); return; }
    if (e && (e.code === "server.error" || e.status >= 500)) { bootFailed("server", e.body && e.body.reference); return; }
    const p = new URLSearchParams(e && e.code && e.code !== "auth.required" && e.code !== "auth.expired" ? `error=${e.code}` : "");
    if (p.get("error") && e && e.body && e.body.reference) p.set("ref", e.body.reference);
    await renderMasterSignin(p);
    return;
  }
  if (me) { await import("./app.js"); return; }
  await renderMasterSignin(params);
})().catch((e) => { console.error("portal door failed:", e); if (!window.__spillBooted) bootFailed("failed"); });
