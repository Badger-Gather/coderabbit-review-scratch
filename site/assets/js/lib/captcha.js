/* The verification check on the forms: Cloudflare Turnstile. The server hands out the
 * deployment's configured key — in testing mode too (the owner, 7 December 2026) — so the
 * element is the real check, solved the real way. The token goes to the server with the form;
 * the server's check is the one that counts. While a token is held the box carries
 * data-captcha-passed, so the state is visible on the page (the walkthrough and the browser
 * tests wait on it). */

import { h } from "./dom.js";
import { t, mdInline } from "./content.js";

let scriptLoading = null;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve();
  if (!scriptLoading) {
    scriptLoading = new Promise((resolve) => {
      window.spillTurnstileReady = () => resolve();
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=spillTurnstileReady";
      s.async = true;
      s.onerror = () => { scriptLoading = null; };
      document.head.appendChild(s);
    });
  }
  return scriptLoading;
}

/* Fills `box`; onToken(token) is called with a token, or "" when it expires. Returns { reset }. */
export function mountCaptcha(box, siteKey, onToken, { id = "captcha", action = undefined } = {}) {
  if (!siteKey) return { reset() {} };
  let widget = null;
  const give = (tok) => { if (tok) box.setAttribute("data-captcha-passed", "true"); else box.removeAttribute("data-captcha-passed"); onToken(tok); };
  // Never a blank box: if Cloudflare's check can't load or draw (blocked, offline, a key that doesn't list
  // this address), say so and offer to try again. The server still refuses the form without a token, so the
  // note also names the staffed way through: a person the blocked visitor can email instead (audit SPL-03).
  const trouble = h("p", { class: "alert alert-warn captcha-trouble", role: "alert", hidden: true }, t("home.form.captcha.trouble"), " ");
  const retry = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("home.form.captcha.retry"));
  trouble.append(retry, " ", h("span", { class: "captcha-help", html: mdInline("home.form.captcha.help") }));
  const holder = h("div", { class: "captcha-host", "data-keep": "" });
  box.append(holder, trouble);
  const fail = () => { give(""); trouble.hidden = false; };
  const draw = () => {
    trouble.hidden = true;
    try {
      if (widget !== null) { window.turnstile.reset(widget); return; }
      widget = window.turnstile.render(holder, { sitekey: siteKey, theme: "light", ...(action ? { action } : {}), callback: (tok) => { trouble.hidden = true; give(tok); },
        "expired-callback": () => give(""), "error-callback": () => { fail(); return true; } });
    } catch { fail(); }
  };
  const timer = setTimeout(() => { if (!window.turnstile) fail(); }, 12000);
  loadTurnstile().then(() => { clearTimeout(timer); draw(); });
  retry.addEventListener("click", () => (window.turnstile ? draw() : location.reload()));
  return { reset() { give(""); if (widget !== null && window.turnstile) window.turnstile.reset(widget); } };
}
