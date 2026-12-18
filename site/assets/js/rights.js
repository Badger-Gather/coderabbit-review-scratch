/* The submitter rights request page (lib/domain/rights.mjs): reached only by an address
 * leadership hands out — it is linked from nowhere on the site. The page opens on the email
 * step; the emailed link returns with its token in the fragment, which never reaches a
 * server log or a Referer header, is removed from the address bar at once, and is exchanged
 * for a short session bound to the verified address. The address rides the session, never
 * this page's fields, so a request can only be filed for the address that was emailed. The
 * page never shows case content or whether any records exist: it takes the request and
 * hands it to leadership. The shell is the response page's (assets/js/response.js). */

import { call, loadBundle } from "./lib/api.js";
import { setContent, t, md, errorText, applyImages } from "./lib/content.js";
import { h, $, $$, clear } from "./lib/dom.js";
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
let captchaToken = "";
const fitBand = pageBand();   // the logo, the heading and its opening words on the band, the waves under them

/* `top`: the heading and its opening words, on the band; then the page. */
function render(top, ...nodes) {
  const m = clear(main());
  m.appendChild(h("div", { class: "response-top band-end" }, top));
  for (const n of nodes.flat()) if (n) m.appendChild(n);
  fitBand();
  m.focus({ preventScroll: true });   // the page opens at its top, the logo and the band in view
}

function showClosed() {
  render([h("h1", {}, t("rights.heading")), h("p", { class: "response-intro" }, t("rights.closed"))]);
  document.title = t("rights.meta.title");
}

/* The email step: the address the person submitted from, and nothing else. The answer is
 * the same whatever the address's history — its wording is one of the page's copy keys. */
function emailForm() {
  const email = h("input", { type: "email", id: "rights-email", autocomplete: "email", required: true });
  const out = h("div", { "aria-live": "polite" });
  const captcha = h("div", { id: "rights-captcha" });
  const sendBtn = h("button", { type: "submit", class: "btn btn-primary" }, t("rights.email.submit"));
  const form = h("form", { novalidate: true },
    h("div", { class: "field" }, h("label", { for: "rights-email" }, t("rights.email.label")), email),
    captcha,
    h("div", { class: "btn-row btn-row-end" }, sendBtn), out);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    sendBtn.disabled = true;
    sendBtn.setAttribute("aria-busy", "true");
    sendBtn.textContent = t("rights.email.sending");
    try { await call("rights.requestLink", { email: email.value, captchaToken }); out.replaceChildren(h("p", { class: "alert alert-success" }, t("rights.email.done"))); }
    catch (err) { errorPopup(errorText(err.code)); }
    finally { sendBtn.disabled = false; sendBtn.removeAttribute("aria-busy"); sendBtn.textContent = t("rights.email.submit"); }
  });
  mountCaptcha(captcha);
  return h("section", { class: "card" }, h("div", { html: md("rights.email.body") }), form);
}

/* The shared mount (lib/captcha.js), so this form's check carries the same failure note as
 * every other form, as the response page's lost-link form does. */
async function mountCaptcha(box) {
  const bundle = await loadBundle();
  const key = bundle.intake && bundle.intake.captchaSiteKey;
  if (!key) return;
  mountSharedCaptcha(box, key, (tok) => { captchaToken = tok; }, { id: "rights-captcha" });
}

function showStart(invalid = false) {
  const top = invalid
    ? [h("h1", {}, t("rights.invalid.heading")), h("div", { class: "response-intro", html: md("rights.invalid.body") })]
    : [h("h1", {}, t("rights.heading")), h("div", { class: "response-intro", html: md("rights.intro") })];
  render(top, emailForm());
}

/* The request form, reached only with a verified session: what is being asked for, and the
 * person's own words. No address field for their own address — the session carries it. A
 * correction may name a new address: it is shown only while Correct is chosen, and it is
 * the one field the automation acts on besides the kind — the records move to it only
 * when that address's own emailed link is opened (the two-mailbox proof). */
function showForm() {
  const kinds = ["access", "correction", "deletion"].map((k, i) =>
    h("label", { class: "rights-kind" },
      h("input", { type: "radio", name: "rights-kind", value: k, ...(i === 0 ? { checked: true } : {}) }),
      " ", t(`rights.kind.${k}`)));
  const words = h("textarea", { id: "rights-words", rows: 8, maxlength: 2000, "aria-describedby": "rights-words-help" });
  const newAddress = h("input", { type: "email", id: "rights-new-address", autocomplete: "email" });
  const newAddressBlock = h("div", { class: "field", hidden: true },
    h("label", { for: "rights-new-address" }, t("rights.newAddress.label")),
    h("div", { class: "small", html: md("rights.newAddress.body") }),
    newAddress);
  const sendBtn = h("button", { type: "submit", class: "btn btn-primary" }, t("rights.submit"));
  const form = h("form", { novalidate: true },
    h("fieldset", { class: "rights-kinds" }, h("legend", {}, t("rights.kind.label")), ...kinds),
    h("div", { class: "field" }, h("label", { for: "rights-words" }, t("rights.words.label")),
      h("span", { class: "help", id: "rights-words-help" }, t("rights.words.help")), words),
    newAddressBlock,
    h("div", { class: "btn-row btn-row-end" }, sendBtn));
  form.addEventListener("change", () => {
    const kind = form.querySelector("input[name=rights-kind]:checked")?.value;
    newAddressBlock.hidden = kind !== "correction";
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    sendBtn.disabled = true;
    sendBtn.setAttribute("aria-busy", "true");
    sendBtn.textContent = t("rights.sending");
    try {
      const kind = form.querySelector("input[name=rights-kind]:checked")?.value;
      await call("rights.file", { kind, body: words.value, ...(kind === "correction" && newAddress.value.trim() ? { newAddress: newAddress.value.trim() } : {}) });
      showDone();
    } catch (err) { errorPopup(errorText(err.code)); }
    finally { sendBtn.disabled = false; sendBtn.removeAttribute("aria-busy"); sendBtn.textContent = t("rights.submit"); }
  });
  render([h("h1", {}, t("rights.form.heading")), h("div", { class: "response-intro", html: md("rights.form.body") })],
    h("section", { class: "card" }, form));
}

function showDone() {
  const closeBtn = h("button", { type: "button", class: "btn btn-primary" }, t("rights.close"));
  closeBtn.addEventListener("click", async () => {
    try { await call("rights.close"); } catch { /* already closed */ }
    showClosed();
  });
  render([h("h1", {}, t("rights.done.heading")), h("p", { class: "response-intro" }, t("rights.done.body"))],
    h("div", { class: "btn-row btn-row-end" }, closeBtn),
    h("p", { class: "ai-foot" }, aiPolicyLink()));
  document.title = t("rights.meta.title");
}

/* The access copy: reached by the delivery link in the records-ready email (#d=), which
 * exchanges for the access session; the document is then generated inside that session
 * and shown here — it was never stored assembled, and this page keeps no copy either.
 * Download saves the same words as a text file, made in the browser from what is shown.
 * One new link may be asked for from here; the server counts it. */
const day = (iso) => (iso ? new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "");

function accessText(doc) {
  const lines = [t("rights.access.heading"), "", t("rights.access.intro"), "", t("rights.access.facts"), ""];
  for (const c of doc.cases) {
    lines.push("", t("rights.access.case", { id: c.spillId }), t("rights.access.received", { at: day(c.receivedAt) }));
    if (c.topics.length) lines.push(t("rights.access.topic", { topics: c.topics.join(", ") }));
    lines.push(t("rights.access.stateLine", { state: t(`rights.access.state.${c.status}`) }));
    if (c.closedAt) lines.push(t("rights.access.closedLine", { at: day(c.closedAt) }));
    for (const m of c.originals) lines.push("", t("rights.access.yourWords"), m.body);
    for (const m of c.screened) lines.push("", t("rights.access.screened"), m.body);
    for (const m of c.statements) lines.push("", t("rights.access.statement", { at: day(m.at) }), m.body);
    if (c.replies.length) { lines.push("", t("rights.access.replies")); for (const r of c.replies) lines.push("", r.body); }
    if (c.sent) {
      lines.push("", t("rights.access.sent"));
      for (const b of c.sent.responses) lines.push("", b);
      if (c.sent.resources.length) { lines.push("", t("rights.access.resources")); for (const r of c.sent.resources) lines.push(`- ${r}`); }
    }
  }
  return lines.join("\n");
}

function caseSection(c) {
  const parts = [
    h("h2", {}, t("rights.access.case", { id: c.spillId })),
    h("p", { class: "small muted" }, t("rights.access.received", { at: day(c.receivedAt) })),
  ];
  if (c.topics.length) parts.push(h("p", { class: "small muted" }, t("rights.access.topic", { topics: c.topics.join(", ") })));
  parts.push(h("p", { class: "small muted" }, t("rights.access.stateLine", { state: t(`rights.access.state.${c.status}`) })));
  if (c.closedAt) parts.push(h("p", { class: "small muted" }, t("rights.access.closedLine", { at: day(c.closedAt) })));
  for (const m of c.originals) parts.push(h("h3", {}, t("rights.access.yourWords")), h("div", { class: "prewrap" }, m.body));
  for (const m of c.screened) parts.push(h("h3", {}, t("rights.access.screened")), h("div", { class: "prewrap" }, m.body));
  for (const m of c.statements) parts.push(h("h3", {}, t("rights.access.statement", { at: day(m.at) })), h("div", { class: "prewrap" }, m.body));
  if (c.replies.length) {
    parts.push(h("h3", {}, t("rights.access.replies")));
    for (const r of c.replies) parts.push(h("div", { class: "prewrap" }, r.body));
  }
  if (c.sent) {
    parts.push(h("h3", {}, t("rights.access.sent")));
    for (const b of c.sent.responses) parts.push(h("div", { class: "prewrap" }, b));
    if (c.sent.resources.length) {
      parts.push(h("h3", {}, t("rights.access.resources")));
      parts.push(h("ul", {}, c.sent.resources.map((r) => h("li", {}, r))));
    }
  }
  return h("section", { class: "card" }, ...parts);
}

async function showAccess() {
  let doc;
  try { doc = (await call("rights.accessDocument")).document; }
  catch { return showStart(true); }
  const out = h("div", { "aria-live": "polite" });
  const downloadBtn = h("button", { type: "button", class: "btn btn-primary" }, t("rights.access.download"));
  downloadBtn.addEventListener("click", () => {
    const blob = new Blob([accessText(doc)], { type: "text/plain;charset=utf-8" });
    const a = h("a", { href: URL.createObjectURL(blob), download: "badger-spill-records.txt" });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  const reissueBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("rights.access.reissue"));
  reissueBtn.addEventListener("click", async () => {
    reissueBtn.disabled = true;
    try {
      await call("rights.accessReissue");
      out.replaceChildren(h("p", { class: "alert alert-success" }, t("rights.access.reissueDone")));
    } catch (err) {
      reissueBtn.disabled = false;
      out.replaceChildren(h("p", { class: "alert alert-error" }, errorText(err.code)));
    }
  });
  render([h("h1", {}, t("rights.access.heading")), h("div", { class: "response-intro", html: md("rights.access.intro") })],
    h("section", { class: "card" }, h("div", { html: md("rights.access.facts") })),
    doc.cases.length ? doc.cases.map(caseSection) : h("section", { class: "card" }, h("p", {}, t("rights.access.none"))),
    h("div", { class: "btn-row btn-row-end" }, reissueBtn, downloadBtn),
    out,
    h("p", { class: "ai-foot" }, aiPolicyLink()));
  document.title = t("rights.access.heading");
}

/* The proof landing: the new address's link (#p=) is opened, the records are re-keyed,
 * and this page simply confirms it. The notice of the completed correction goes to the
 * first address. */
function showProof() {
  render([h("h1", {}, t("rights.proof.heading")), h("p", { class: "response-intro" }, t("rights.proof.body"))],
    h("p", { class: "ai-foot" }, aiPolicyLink()));
  document.title = t("rights.proof.heading");
}

function applyChrome() {
  for (const el of $$("[data-copy]")) el.textContent = t(el.dataset.copy);
  applyImages();
  renderFundingLine();
  document.title = t("rights.meta.title");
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
  $("#loading [data-loading-copy]").textContent = t("rights.loading");
  const m = /[#&]t=([A-Za-z0-9_-]{20,200})/.exec(location.hash);
  if (m) {
    const token = m[1];
    history.replaceState(null, "", location.pathname);   // the token leaves the address bar at once
    try { await call("rights.exchange", { token }); }
    catch { return showStart(true); }
    return showForm();
  }
  const d = /[#&]d=([A-Za-z0-9_-]{20,200})/.exec(location.hash);
  if (d) {
    const token = d[1];
    history.replaceState(null, "", location.pathname);
    try { await call("rights.accessExchange", { token }); }
    catch { return showStart(true); }
    return showAccess();
  }
  const p = /[#&]p=([A-Za-z0-9_-]{20,200})/.exec(location.hash);
  if (p) {
    const token = p[1];
    history.replaceState(null, "", location.pathname);
    try { await call("rights.proveAddress", { token }); }
    catch { return showStart(true); }
    return showProof();
  }
  showStart();
})();
