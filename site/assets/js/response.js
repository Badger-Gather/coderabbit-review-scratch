/* The SPILLer's private view of the approved responses and resources.
 *
 * The emailed link carries a token in the URL fragment (#t=…), which never reaches a server log or
 * a Referer header. This page removes it from the address bar at once, exchanges it for a short
 * session cookie bound to this one package, and shows exactly what was approved and sent. Opening it
 * changes nothing about the SPILL. */

import { call, loadBundle } from "./lib/api.js";
import { setContent, t, md, errorText, errorTextRef, applyImages } from "./lib/content.js";
import { h, $, $$, clear, announce } from "./lib/dom.js";
import { safeHref, plainAddress } from "/shared/markup.mjs";
import { iconSvg } from "/shared/icons.mjs";
import { SAMPLE_DATA } from "/shared/sample-data.mjs";
import { publicTestingBar } from "./lib/testing.js";
import { errorPopup } from "./lib/error-popup.js";
import { aiPolicyLink } from "./lib/ai-policy.js";
import { stageLogos } from "./lib/logo-motion.js";
import { wirePolicyLinks } from "./lib/policy-popup.js";
import { wireBugReports } from "./lib/bug-report.js";
import { renderFundingLine, wireAsmLinks } from "./lib/funding.js";
import { mountCaptcha as mountSharedCaptcha } from "./lib/captcha.js";
import { pageBand } from "./lib/waves.js";

const main = () => $("#main");
let token = "";
let captchaToken = "";
let feedbackOn = false;
const fitBand = pageBand();   // the logo, the heading and its opening words on the band, the waves under them

/* `top`: the heading and its opening words, on the band; then the page. */
function render(top, ...nodes) {
  const m = clear(main());
  m.appendChild(h("div", { class: "response-top band-end" }, top));
  for (const n of nodes.flat()) if (n) m.appendChild(n);
  fitBand();
  m.focus({ preventScroll: true });   // the page opens at its top, the logo and the band in view
}

function resourceBlock(snapshot, { note = "", withdrawn = false, current = null } = {}) {
  const d = snapshot || {};
  const href = safeHref((d.action && d.action.url) || d.url || "");
  const rows = [];
  const add = (label, v) => { if (v) rows.push(h("dt", {}, label), h("dd", {}, v)); };
  add(t("response.resources.goodFor"), d.bestFor);
  add(t("response.resources.nextStep"), d.nextStep);
  add(t("response.resources.hours"), d.hours);
  add(t("response.resources.cost"), d.cost && (d.cost.note || d.cost.code));
  const contact = [];
  if (d.contact && d.contact.phone) contact.push(h("a", { href: `tel:${String(d.contact.phone).replace(/[^0-9+]/g, "")}` }, d.contact.phone));
  const email = plainAddress(d.contact && d.contact.email);
  if (email) contact.push(h("a", { href: `mailto:${email}` }, email));
  const box = h("article", { class: "resource" },
    h("h3", {}, d.name || ""),
    d.summary ? h("p", {}, d.summary) : null,
    rows.length ? h("dl", {}, rows) : null,
    contact.length ? h("p", {}, ...contact.flatMap((c, i) => (i ? [" · ", c] : [c]))) : null,
    note ? h("p", { class: "note" }, note) : null,
    withdrawn ? h("p", { class: "alert alert-info small" }, t("response.resources.unavailable")) : null,
    href && !withdrawn ? h("p", {}, h("a", { href, target: "_blank", rel: "noopener noreferrer" }, h("span", { "data-data": "" }, d.name), h("span", { "aria-hidden": "true" }, " →"))) : null);
  if (current) {
    const holder = h("div", { class: "resource-current", hidden: true },
      h("p", { class: "small muted" }, t("response.resources.currentLabel")), resourceBlock(current));
    const toggle = h("button", { type: "button", class: "btn btn-secondary btn-small", "aria-expanded": "false" }, t("response.resources.showCurrent"));
    toggle.addEventListener("click", () => { holder.hidden = !holder.hidden; toggle.setAttribute("aria-expanded", String(!holder.hidden)); });
    box.appendChild(toggle);
    box.appendChild(holder);
  }
  return box;
}

/* ---------------- optional feedback ----------------
 * A rating and a testimonial, each its own request into its own table, neither tied to this SPILL,
 * this session or the other (netlify/actions/feedback.mjs). Sending one never hides the other.
 * A session rates once (owner ruling, 7 December 2026): a session that has already rated is
 * shown the rating's thanks state, while the testimonial stays open to it. */

function ratingForm({ sent = false } = {}) {
  const out = h("div", { "aria-live": "polite" });
  if (sent) out.appendChild(h("p", { class: "alert alert-success" }, t("response.feedback.rating.thanks")));
  const choices = [1, 2, 3, 4, 5].map((n) => {
    const r = h("input", { type: "radio", name: "rating", id: `rating-${n}`, value: String(n) });
    return h("label", { class: "pill-choice", for: `rating-${n}` }, r, h("span", {}, t(`response.feedback.rating.${n}`)));
  });
  const submit = h("button", { type: "submit", class: "btn btn-secondary" }, t("response.feedback.rating.submit"));
  const form = h("form", { class: "feedback-form", novalidate: true },
    h("fieldset", {}, h("legend", {}, t("response.feedback.rating.legend")), h("div", { class: "rating-row" }, choices)),
    h("div", { class: "btn-row btn-row-end" }, submit), out);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const picked = form.querySelector("input[name='rating']:checked");
    if (!picked) { out.replaceChildren(h("p", { class: "field-error", role: "alert" }, t("response.feedback.rating.choose"))); return; }
    submit.disabled = true; submit.setAttribute("aria-busy", "true");
    submit.textContent = t("response.feedback.sending");
    try {
      await call("recipient.rate", { rating: Number(picked.value) });
      form.replaceChildren(h("p", { class: "alert alert-success", role: "status" }, t("response.feedback.rating.thanks")));
      announce(t("response.feedback.rating.thanks"));
    } catch (err) {
      errorPopup(errorTextRef(err));
    } finally { submit.disabled = false; submit.removeAttribute("aria-busy"); submit.textContent = t("response.feedback.rating.submit"); }
  });
  return sent ? h("div", { class: "feedback-form" }, out) : form;
}

function testimonialForm({ sent = false } = {}) {
  if (sent) return h("div", { class: "feedback-form" }, h("p", { class: "alert alert-success" }, t("response.feedback.testimonial.thanks")));
  const text = h("textarea", { id: "testimonial-text", rows: 5, maxlength: 1200, "aria-describedby": "testimonial-help" });
  const consent = h("input", { type: "checkbox", id: "testimonial-consent" });
  const out = h("div", { "aria-live": "polite" });
  const submit = h("button", { type: "submit", class: "btn btn-secondary" }, t("response.feedback.testimonial.submit"));
  const form = h("form", { class: "feedback-form", novalidate: true },
    h("div", { class: "field" }, h("label", { for: "testimonial-text" }, t("response.feedback.testimonial.label")),
      h("span", { class: "help", id: "testimonial-help" }, t("response.feedback.testimonial.help")), text),
    h("label", { class: "check field", for: "testimonial-consent" }, consent, h("span", {}, t("response.feedback.testimonial.consent"))),
    h("div", { class: "btn-row btn-row-end" }, submit), out);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    submit.disabled = true; submit.setAttribute("aria-busy", "true");
    submit.textContent = t("response.feedback.sending");
    try {
      await call("recipient.testimonial", { text: text.value, consent: consent.checked });
      form.replaceChildren(h("p", { class: "alert alert-success", role: "status" }, t("response.feedback.testimonial.thanks")));
      announce(t("response.feedback.testimonial.thanks"));
    } catch (err) {
      errorPopup(errorTextRef(err));
      (err.code === "feedback.consent" ? consent : text).focus();
    } finally { submit.disabled = false; submit.removeAttribute("aria-busy"); submit.textContent = t("response.feedback.testimonial.submit"); }
  });
  return form;
}

function feedbackSection({ ratingSent = false, testimonialSent = false } = {}) {
  const intro = md("response.feedback.intro");
  return h("section", { class: "feedback", id: "feedback", "aria-labelledby": "feedback-heading" },
    h("h2", { id: "feedback-heading", tabindex: "-1" }, t("response.feedback.heading")),
    intro ? h("div", { html: intro }) : null,
    h("div", { class: "feedback-note sticker sticker-help" }, h("span", { class: "sticker-i", "aria-hidden": "true", html: iconSvg("lock", { size: 18, strokeWidth: 2.2 }) }),
      h("div", { html: md("response.feedback.notLinked") })),
    ratingForm({ sent: ratingSent }),
    testimonialForm({ sent: testimonialSent }),
    t("response.feedback.notMonitored") ? h("p", { class: "small muted" }, t("response.feedback.notMonitored")) : null);
}

function showView(v, { feedbackSent = false } = {}) {
  const sent = v.sentAt ? new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", month: "long", day: "numeric", year: "numeric" }).format(new Date(v.sentAt)) : "";
  const closeBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("response.close"));
  closeBtn.addEventListener("click", async () => {
    try { await call("recipient.close"); } catch { /* already closed */ }
    showClosed();
  });
  render([h("h1", {}, t("response.heading")), h("div", { class: "response-intro", html: md("response.intro", { sent_date: sent }) })],
    // The responses read like the replies in a text thread: who it is from, then the message.
    h("section", { class: "replies" }, h("h2", {}, t("response.responses.heading")),
      v.responses.map((r, i) => h("article", { class: "reply" },
        h("h3", { class: "reply-from" }, t("response.responseLabel", { n: i + 1 })), h("div", { class: "reply-bubble response-body" }, r.body)))),
    v.resources.length ? h("section", {}, h("h2", {}, t("response.resources.heading")), h("p", { class: "small muted resources-as-sent" }, t("response.resources.asSent")),
      v.resources.map((r) => resourceBlock(r.asSent, { note: r.note, withdrawn: r.withdrawn, current: r.current }))) : null,
    h("section", { class: "one-time" }, h("h2", {}, t("response.oneTime.heading")), h("div", { html: md("response.oneTime.body") }),
      h("p", {}, h("a", { href: "/" }, t("response.newSpill")))),
    h("div", { class: "alert alert-crisis", html: md("response.crisis") }),
    feedbackOn ? feedbackSection({ ratingSent: feedbackSent || !!v.rated, testimonialSent: feedbackSent }) : null,
    h("div", { class: "btn-row btn-row-end" }, closeBtn),
    h("p", { class: "ai-foot" }, aiPolicyLink()));
  document.title = t("response.meta.title");
}

function showClosed() {
  render([h("h1", {}, t("response.heading")), h("p", { class: "response-intro" }, t("response.closed"))]);
}

function lostForm() {
  const email = h("input", { type: "email", id: "lost-email", autocomplete: "email", required: true });
  const out = h("div", { "aria-live": "polite" });
  const captcha = h("div", { id: "lost-captcha" });
  const lostBtn = h("button", { type: "submit", class: "btn btn-primary" }, t("response.lost.submit"));
  const form = h("form", { novalidate: true },
    h("div", { class: "field" }, h("label", { for: "lost-email" }, t("response.lost.email")), email),
    captcha,
    h("div", { class: "btn-row btn-row-end" }, lostBtn), out);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    lostBtn.disabled = true;
    lostBtn.setAttribute("aria-busy", "true");
    lostBtn.textContent = t("response.lost.sending");
    try { await call("recipient.lost", { email: email.value, captchaToken }); out.replaceChildren(h("p", { class: "alert alert-success" }, t("response.lost.done"))); }
    catch (err) { errorPopup(errorTextRef(err)); }
    finally { lostBtn.disabled = false; lostBtn.removeAttribute("aria-busy"); lostBtn.textContent = t("response.lost.submit"); }
  });
  mountCaptcha(captcha);
  return h("section", { class: "card" }, h("h2", {}, t("response.lost.heading")), h("div", { html: md("response.lost.body") }), form);
}

/* The shared mount (lib/captcha.js), so this form's check carries the same failure note as every
 * other form: if the check can't load or draw, the note offers a retry and names the staffed way
 * through — a person to email instead (audit SPL-03). This page's own mount drew the widget with
 * no failure note at all. */
async function mountCaptcha(box) {
  const bundle = await loadBundle();
  const key = bundle.intake && bundle.intake.captchaSiteKey;
  if (!key) return;
  mountSharedCaptcha(box, key, (tok) => { captchaToken = tok; }, { id: "lost-captcha" });
}

function showExpired() {
  const out = h("div", { "aria-live": "polite" });
  const btn = h("button", { type: "button", class: "btn btn-primary" }, t("response.expired.button"));
  btn.addEventListener("click", async () => {
    btn.disabled = true; btn.setAttribute("aria-busy", "true");
    try { await call("recipient.renew", { token }); } catch { /* same answer either way */ }
    out.replaceChildren(h("p", { class: "alert alert-success" }, t("response.expired.done")));
    announce(t("response.expired.done"));
  });
  render([h("h1", {}, t("response.expired.heading")), h("div", { class: "response-intro", html: md("response.expired.body") })], h("div", { class: "btn-row btn-row-end" }, btn), out, lostForm());
}

function showInvalid() {
  render([h("h1", {}, t("response.invalid.heading")), h("div", { class: "response-intro", html: md("response.invalid.body") })], lostForm());
}

function applyChrome() {
  for (const el of $$("[data-copy]")) el.textContent = t(el.dataset.copy);
  for (const el of $$("[data-aria-label]")) el.setAttribute("aria-label", t(el.dataset.ariaLabel));
  applyImages();
  renderFundingLine();
  document.title = t("response.meta.title");
}

/* Edit text on the page (content editors, /response/?edit=1): a fictional sample package and the
 * page's other states, never a real one — no token is read or exchanged in this mode. */
const SAMPLE_VIEW = {
  sentAt: "2026-10-10T15:00:00Z",
  responses: SAMPLE_DATA.responses,
  resources: SAMPLE_DATA.resources.map((r) => ({ asSent: r.snapshot, note: r.note, withdrawn: false, current: null })),
};

async function startEditing() {
  const { openEditLayer } = await import("./lib/edit-layer.js");
  let view = "view";
  feedbackOn = true;   // always shown while editing, so its words can be changed
  const show = { view: () => showView(SAMPLE_VIEW), feedbackSent: () => showView(SAMPLE_VIEW, { feedbackSent: true }),
    expired: showExpired, invalid: showInvalid, closed: showClosed };
  const bundle = await loadBundle();
  await openEditLayer({
    surface: "response",
    rerender: async () => { applyChrome(); show[view](); await publicTestingBar(bundle); },
    states: Object.keys(show).map((id) => ({ id, labelKey: `editor.onpage.responseState.${id}`, show: () => { view = id; show[id](); } })),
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
  feedbackOn = !!(bundle.feedback && bundle.feedback.enabled);
  publicTestingBar(bundle);
  $("#loading [data-loading-copy]").textContent = t("response.loading");
  // The email's "tell us how it went" link adds s=feedback after the token: go straight there.
  const toFeedback = /[#&]s=feedback\b/.test(location.hash);
  if (new URLSearchParams(location.search).has("edit") && !/[#&]t=/.test(location.hash)) {
    showView(SAMPLE_VIEW);
    return startEditing();
  }
  const m = /[#&]t=([A-Za-z0-9_-]{20,200})/.exec(location.hash);
  if (m) {
    token = m[1];
    history.replaceState(null, "", location.pathname);   // the token leaves the address bar at once
    try { await call("recipient.exchange", { token }); }
    catch (e) {
      if (e.code === "link.expired" || e.code === "link.revoked") return showExpired();
      return showInvalid();
    }
  }
  try {
    const r = await call("recipient.view");
    showView(r.view);
  } catch {
    return showInvalid();
  }
  const fb = toFeedback && $("#feedback-heading");
  if (fb) { fb.scrollIntoView({ block: "start" }); fb.focus({ preventScroll: true }); }
})();
