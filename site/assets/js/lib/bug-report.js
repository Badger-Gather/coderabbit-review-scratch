/* Report a Bug: the link in every footer opens this (the owner, 16 October 2026: "an option on the spill website to
 * report a bug both publicly and on the portal, look at how connect does this"). netlify/lib/bugs.mjs says what is kept.
 * On the website it names nobody, whoever is signed in, and asks for the verification check; in the portal it goes with
 * the staff member's name. No words beyond the box's label and the buttons (the owner, the same day: "Reduce the amount
 * of text on the report a bug, in fact have no text"). The page goes as its path only (the server drops the rest too). */

import { h, openDialog, closeDialog } from "./dom.js";
import { t, errorText, errorTextRef } from "./content.js";
import { call, cachedBundle, loadBundle } from "./api.js";
import { mountCaptcha } from "./captcha.js";
import { errorPopup } from "./error-popup.js";
import { iconSvg } from "/shared/icons.mjs";

const MAX = 2000;

/* Every [data-report-bug] on the page opens the form (not while the page's words are being edited). Once per page.
 * `portal`: true, or a function saying whether someone is signed in (the portal's sign-in page sends the website's). */
export function wireBugReports({ portal = false } = {}) {
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (document.body.classList.contains("edit-on")) return;
    const a = e.target.closest && e.target.closest("[data-report-bug]");
    if (!a) return;
    e.preventDefault();
    openBugReport({ portal: typeof portal === "function" ? portal() : portal, opener: a });
  });
}

export async function openBugReport({ portal = false, opener = null } = {}) {
  document.querySelectorAll("dialog.bug-dialog").forEach((d) => closeDialog(d));
  const words = h("textarea", { id: "bug-words", rows: 6, maxlength: MAX });
  const out = h("div", { "aria-live": "polite" });
  const captchaBox = portal ? null : h("div", { class: "bug-captcha" });
  let token = "";
  const send = h("button", { type: "submit", class: "btn btn-primary" }, t("home.bug.send"));
  const cancel = h("button", { type: "button", class: "btn btn-secondary" }, t("home.bug.cancel"));
  const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("home.bug.close"), html: iconSvg("close", { size: 22 }) });
  const labelEl = h("label", { for: "bug-words" }, t("home.bug.label"));
  const titleEl = h("h2", { id: "bug-title" }, t("home.bug.heading"));
  let sentP = null;
  let doneBtn = null;
  const form = h("form", { class: "dialog-body stack", novalidate: true },
    h("div", { class: "field" }, labelEl, words),
    captchaBox,
    out,
    h("div", { class: "btn-row btn-row-end" }, cancel, send));
  const d = h("dialog", { class: "bug-dialog", "aria-labelledby": "bug-title" },
    h("div", { class: "dialog-head" }, titleEl, close),
    form);
  /* The content editor redraws open dialogs after a publish (edit-layer.js): the frame's
   * words are read again, before the send and after it. What was typed is never touched. */
  d.redraw = () => {
    titleEl.textContent = t("home.bug.heading");
    close.setAttribute("aria-label", t("home.bug.close"));
    if (doneBtn) {
      if (sentP) sentP.textContent = t("home.bug.sent");
      doneBtn.textContent = t("home.bug.done");
    } else {
      labelEl.textContent = t("home.bug.label");
      send.textContent = t("home.bug.send");
      cancel.textContent = t("home.bug.cancel");
    }
  };
  for (const b of [cancel, close]) b.addEventListener("click", () => closeDialog(d));
  d.addEventListener("close", () => d.remove());
  document.body.appendChild(d);
  openDialog(d, opener);
  words.focus();

  let captcha = { reset() {} };
  if (captchaBox) {
    const bundle = cachedBundle() || (await loadBundle().catch(() => null));
    const siteKey = bundle && bundle.intake ? bundle.intake.captchaSiteKey : "";
    captcha = mountCaptcha(captchaBox, siteKey, (tok) => { token = tok; }, { id: "bug-captcha" });
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = words.value.trim();
    if (text.length < 10) { out.replaceChildren(h("p", { class: "alert alert-error", role: "alert" }, errorText("bug.describe"))); words.focus(); return; }
    if (captchaBox && !token) { out.replaceChildren(h("p", { class: "alert alert-error", role: "alert" }, errorText("captcha.required"))); return; }
    send.disabled = true; send.setAttribute("aria-busy", "true");
    try {
      const page = portal ? location.hash : location.pathname;
      await call(portal ? "portal.bug.report" : "bug.report", { words: text, page, ...(portal ? {} : { captchaToken: token }) });
      const done = h("button", { type: "button", class: "btn btn-primary" }, t("home.bug.done"));
      done.addEventListener("click", () => closeDialog(d));
      sentP = h("p", { role: "status" }, t("home.bug.sent"));
      doneBtn = done;
      form.replaceChildren(sentP, h("div", { class: "btn-row btn-row-end" }, done));
      done.focus();
    } catch (err) {
      captcha.reset();
      send.disabled = false; send.removeAttribute("aria-busy");
      errorPopup(errorTextRef(err));
    }
  });
}
