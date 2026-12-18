import { loadingItems } from "./lib/loading.js";
/* The public homepage: published copy and images, the intake form as a texting window and the
 * CAPTCHA. How it works, Confidentiality and the rest are pages of their own (info.js). The typed
 * message lives only in this page — never in browser storage — so a failed send keeps it on screen
 * and nothing confidential is left on the device; leaving the page with words in the box asks first. */

import { call, loadBundle, cachedBundle } from "./lib/api.js";
import { setContent, t, md, mdInline, value, errorText, errorTextRef, applyImages } from "./lib/content.js";
import { h, $, $$, clear, announce, openDialog, closeDialog } from "./lib/dom.js";
import { normalizeAddress } from "/shared/address.mjs";
import { iconSvg } from "/shared/icons.mjs";
import { INFO_PAGES, INFO_PAGE_IDS, infoPath, infoPageForPath, infoPage } from "/shared/pages.mjs";
import { wirePolicyLinks, openPolicyFromAddress, policyFor, policyStates } from "./lib/policy-popup.js";
import { wireBugReports } from "./lib/bug-report.js";
import { renderFundingLine, wireAsmLinks } from "./lib/funding.js";
import { resourceCard, pageIcon, wireInfoLinks, navIcons, setupMenu, offlineLine, setExplorePageState } from "./lib/info-pages.js";
import { publicTestingBar } from "./lib/testing.js";
import { showAnnouncements, showHeldPopups, announcementStates } from "./lib/announcements.js";
import { publicPencil, markPortalLink, portalSignedIn } from "./lib/edit-fab.js";
import { aiPolicyLink } from "./lib/ai-policy.js";
import { mountCaptcha } from "./lib/captcha.js";
import { stageLogos, stageLogo } from "./lib/logo-motion.js";
import { wave } from "./lib/waves.js";
import { safeNext } from "/shared/return-path.mjs";
import { CAMPUS } from "/shared/campus.generated.mjs";
import { pageReady } from "./lib/page-ready.js";
import { errorPopup } from "./lib/error-popup.js";
import { registerServiceWorker } from "./lib/register-sw.js";

const state = { intake: { open: false, minLength: 20, maxLength: 5000, captchaSiteKey: "", typingNote: true }, captchaToken: "", widget: null, nonce: newNonce(), announced: new Set(),
  formNode: null, view: "form", bundle: null, sending: false, heldPopups: [] };
/* The embed page (/embed) is this page's form alone, framed by another site: no top bar, hero,
 * crisis band, footer or sign-in pop-up to wire, no announcements over the form, no editor
 * pencil and no service worker. The form itself — its words, check, break and confirmation —
 * is the same code on both pages; the confirmation on the embed page adds one line (showSuccess). */
const EMBED = document.body.dataset.surface === "embed";
const motionPreference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
const reduceMotion = () => !!motionPreference?.matches || document.documentElement.classList.contains("a11y-reduce-motion");
motionPreference?.addEventListener("change", () => {
  if (!reduceMotion()) return;
  for (const a of document.getAnimations()) a.cancel();
  $(".card-cow")?.classList.remove("is-hello", "is-breathing");
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// An old link to "/#about" (and the rest) goes to the page that replaced the pop-up; "/#privacy", "/#terms" and
// "/#accessibility" open theirs here (lib/policy-popup.js).
{ const old = location.hash.slice(1); if (INFO_PAGE_IDS.includes(old) && !infoPage(old).policy) location.replace(infoPath(old) + location.search); }

function newNonce() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/* ---------------- published copy ---------------- */

/* A part of the message form. While intake is closed the form is out of the page (state.formNode), so a part is looked
 * for there too; a part that is missing never stops the rest of the page's words, the top bar's included. */
const formPart = (sel) => $(sel) || (state.formNode && state.formNode.querySelector(sel));

function applyCopy() {
  for (const el of $$("[data-copy]")) el.textContent = t(el.dataset.copy, { max: state.intake.maxLength, min: state.intake.minLength });
  for (const el of $$("[data-md]")) el.innerHTML = md(el.dataset.md);
  for (const el of $$("[data-md-inline]")) el.innerHTML = mdInline(el.dataset.mdInline);
  for (const el of $$("[data-placeholder]")) el.setAttribute("placeholder", t(el.dataset.placeholder));
  for (const el of $$("[data-aria-label]")) el.setAttribute("aria-label", t(el.dataset.ariaLabel));
  for (const el of $$("[data-title]")) el.setAttribute("title", t(el.dataset.title));
  applyImages();
  renderFundingLine();
  $(".card-cow").hidden = value("home.cow.visible") === false;
  // The logo carries the name, so the name is for screen readers only while the logo shows.
  // (The embed page has no top bar: these are looked for, never assumed.)
  const logoOn = value("home.brandImage.visible") !== false;
  const brandLogo = $(".site-brand-logo");
  if (brandLogo) brandLogo.hidden = !logoOn;
  const brandName = $(".site-brand-name");
  if (brandName) brandName.classList.toggle("visually-hidden", logoOn);
  const learnHow = $("[data-learn='how']");
  if (learnHow) learnHow.hidden = value("home.process.visible") === false;
  const aiNote = formPart("#spill-ai");
  if (aiNote) aiNote.replaceChildren(aiPolicyLink());
  // An odd number of cards: the last one takes the whole row, so none sits alone beside a gap.
  const grid = $(".learn-grid");
  if (grid) grid.toggleAttribute("data-odd", [...grid.children].filter((li) => !li.hidden).length % 2 === 1);
  for (const el of $$("[data-page-icon]")) el.innerHTML = iconSvg(pageIcon(el.dataset.pageIcon), { size: 26, strokeWidth: 2 });   // each page's own (editable) icon
  for (const el of $$(".learn-arrow")) el.innerHTML = iconSvg("arrow", { size: 18, strokeWidth: 2.4 });
  const learnChevron = $(".learn-chevron");
  if (learnChevron) learnChevron.innerHTML = iconSvg("chevron", { size: 22, strokeWidth: 2.6 });
  const loginGlyph = $(".login-glyph");
  if (loginGlyph) loginGlyph.innerHTML = iconSvg("jug", { size: 22, strokeWidth: 1.8 });
  const sendIcon = formPart(".send-icon");
  if (sendIcon) sendIcon.innerHTML = iconSvg("send", { size: 20, strokeWidth: 2.6 });
  navIcons();
  const order = value("home.sections.order");
  if (Array.isArray(order)) {
    const main = $("#main");
    for (const name of order) { const s = $(`[data-section='${name}']`, main); if (s) main.appendChild(s); }
    const learn = $("#learn");
    if (learn) main.appendChild(learn);   // the Learn more cards stay last, whatever the order
  }
  document.title = t("home.meta.title");
  const desc = $("meta[name='description']");
  if (desc) desc.setAttribute("content", t("home.meta.description"));
  $("#panel-close").setAttribute("aria-label", t("panel.close"));
  $("#panel-close").innerHTML = iconSvg("close", { size: 22 });
  const box = formPart("#spill-message");
  if (box) box.setAttribute("maxlength", String(state.intake.maxLength));
  if (box && box.isConnected) updateCounter();
}

/* ---------------- the message field ---------------- */

function grow(textarea) {
  // The bubble grows with the field: let the textarea take the height its content needs, never
  // shrinking below the size the writer dragged it to.
  const min = Number(textarea.dataset.minHeight || 0);
  textarea.style.height = "auto";
  textarea.style.height = `${Math.max(textarea.scrollHeight + 4, min)}px`;
}

function updateCounter() {
  const ta = $("#spill-message");
  const count = ta.value.length;
  const max = state.intake.maxLength;
  const left = max - count;
  const counter = $("#spill-message-counter");
  counter.textContent = t("home.form.counter", { count: count.toLocaleString(), max: max.toLocaleString() });
  counter.hidden = left > 500;   // only near the limit: one less line of small print
  for (const threshold of [200, 50, 0]) {
    if (left <= threshold && !state.announced.has(threshold)) {
      state.announced.add(threshold);
      announce(t("home.form.counter.near", { left: Math.max(0, left).toLocaleString() }));
    }
    if (left > threshold) state.announced.delete(threshold);
  }
}

/* The typing line (the owner, 4 December 2026): a plain line of form text —
 * home.form.message.typing, waiting hidden under the label in the texting thread — asks for
 * at least the shortest message, so supporters can respond. It appears about a second and a
 * half after a visitor arrives on the page, whether or not they write, and it stays. It is a
 * line of the form, not a message in the conversation. It appears once, is said once through
 * the polite announcer as it appears, and never takes the focus. One exception: while a field
 * error stands or the error pop-up is open, it appears in silence — the announcer is one
 * shared region and the last thing written wins, so the note must never speak over a problem
 * the visitor has to hear about first. Writing another SPILL after
 * sending hides it again (resetConversation) and the wait starts over, so it can appear
 * again. The intake.typing_note setting turns it off: off, it never appears and nothing else
 * changes. */
let typingNoteShown = false;
let typingNoteTimer = 0;
function showTypingNote() {
  typingNoteTimer = 0;
  if (typingNoteShown || state.intake.typingNote === false) return;
  const note = $("#spill-typing-note");
  if (!note || !note.isConnected) return;
  typingNoteShown = true;
  note.hidden = false;
  if (!errorStanding()) announce(note.textContent.trim());
}

/* A problem the visitor has to hear about first: a field error still shown under its field,
 * or the error pop-up still open. While either stands, the typing line appears in silence. */
function errorStanding() {
  if (document.querySelector("dialog.error-dialog")) return true;
  for (const id of ["#spill-email-error", "#spill-message-error", "#captcha-error"]) {
    const err = $(id);
    if (err && !err.hidden) return true;
  }
  return false;
}
function armTypingNote() {
  clearTimeout(typingNoteTimer);
  typingNoteTimer = 0;
  if (typingNoteShown || state.intake.typingNote === false) return;
  if (!state.intake.open || state.intake.onBreak || state.intake.notOpen) return;
  typingNoteTimer = setTimeout(showTypingNote, 1500);
}

/* ---------------- CAPTCHA ---------------- */

function renderCaptcha() {
  const box = $("#captcha");
  clear(box);
  state.captchaToken = "";
  const key = state.intake.captchaSiteKey;
  if (!key) return;
  state.captcha = mountCaptcha(box, key, (tok) => { state.captchaToken = tok; if (tok) hideError("captcha"); }, { id: "spill-captcha", action: "spill-intake" });
}

function resetCaptcha() {
  state.captchaToken = "";
  if (state.captcha) state.captcha.reset();
}

/* The form's working parts: the check, the box that grows as it fills, the character count
 * and the send itself. Wired when intake is open and on a break alike — on a break the form
 * stands whole and can be filled in, and submit() turns a press of SPILL into the break
 * notice's jiggle there. (armTypingNote keeps its own counsel: its line promises a reply,
 * so it stays quiet while nothing can be sent.) Idempotent: a change of state mid-visit
 * (refresh below) may ask again. */
let formWired = false;
function wireForm() {
  if (formWired) return;
  formWired = true;
  renderCaptcha();
  const ta = $("#spill-message");
  ta.addEventListener("input", () => { grow(ta); updateCounter(); if (ta.getAttribute("aria-invalid")) hideError("message"); });
  ta.addEventListener("mouseup", () => { ta.dataset.minHeight = String(ta.offsetHeight); });
  $("#spill-email").addEventListener("input", () => hideError("email"));
  $("#spill-form").addEventListener("submit", submit);
  armTypingNote();
  watchPrompt();
}

/* ---------------- validation and submission ---------------- */

function showError(name, text) {
  const err = $(`#${name === "captcha" ? "captcha" : `spill-${name}`}-error`);
  const input = name === "captcha" ? null : $(`#spill-${name}`);
  err.textContent = text;
  err.hidden = false;
  if (input) input.setAttribute("aria-invalid", "true");
}
function hideError(name) {
  const err = $(`#${name === "captcha" ? "captcha" : `spill-${name}`}-error`);
  if (err) { err.hidden = true; err.textContent = ""; }
  const input = name === "captcha" ? null : $(`#spill-${name}`);
  if (input) input.removeAttribute("aria-invalid");
}

function validate() {
  const problems = [];
  const email = $("#spill-email").value;
  const msg = $("#spill-message").value.trim();
  const addr = normalizeAddress(email);
  if (!addr.ok) problems.push(["email", errorText(addr.reason)]);
  if (!msg) problems.push(["message", errorText("message.required")]);
  else if (msg.length < state.intake.minLength) problems.push(["message", errorText("message.too_short")]);
  else if (msg.length > state.intake.maxLength) problems.push(["message", errorText("message.too_long")]);
  if (!state.captchaToken) problems.push(["captcha", errorText("captcha.required")]);
  for (const n of ["email", "message", "captcha"]) hideError(n);
  for (const [n, text] of problems) showError(n, text);
  if (problems.length) {
    const first = problems[0][0];
    (first === "captcha" ? $("#captcha input, #captcha iframe") || $("#captcha") : $(`#spill-${first}`)).focus?.();
    announce(problems.map((p) => p[1]).join(" "), { assertive: true });
  }
  return problems.length === 0;
}

const MESSAGE_DESCRIBED_BY = "spill-message-counter spill-message-error";
const FIELD_FOR = { "email.required": "email", "email.invalid": "email", "email.domain": "email", "message.required": "message",
  "message.too_short": "message", "message.too_long": "message", "captcha.required": "captcha", "captcha.failed": "captcha" };

/* Sending works like a text message. The words lift out of the box into a bubble on the right, marked
 * "Sending…"; only when the server has accepted the SPILL does the bubble say "Received" and Badger SPILL
 * answer (written support, not a live chat). If it fails, the bubble goes, the words are back in the box
 * exactly as typed and the reason is said; sending again uses the same draft id, so the server can never
 * record it twice. If intake closes (or a break starts) while someone is writing, they are told, and
 * what they wrote stays. */
async function submit(ev) {
  ev.preventDefault();
  if (breakFormLive) { jiggleBreakNote(); return; }
  if (state.sending) return;
  const formError = $("#form-error");
  formError.hidden = true;
  if (!validate()) return;
  const form = $("#spill-form");
  const ta = $("#spill-message");
  const btn = $("#spill-submit");
  const from = ta.getBoundingClientRect();
  state.sending = true;
  btn.disabled = true;
  btn.setAttribute("aria-busy", "true");
  const out = outgoing(ta.value.trim(), "sending");
  $(".chat-thread", form).appendChild(out);
  form.classList.add("is-sending");
  $("#spill-email").readOnly = true;
  flyIn(out, from);
  announce(t("home.form.sending"));
  try {
    const r = await call("intake.submit", { email: $("#spill-email").value, message: ta.value, captchaToken: state.captchaToken, nonce: state.nonce });
    setStatus(out, "received");
    await acknowledge(r.receipt.reference);
  } catch (e) {
    out.remove();
    form.classList.remove("is-sending");
    $("#spill-email").readOnly = false;
    resetCaptcha();
    if (e.code === "intake.closed" || e.code === "intake.break") { await intakeStopped(e.code === "intake.break"); return; }
    const field = FIELD_FOR[e.code];
    if (field) showError(field, errorText(e.code));
    // The field is focused first, so confirming the pop-up leaves the focus on it; the line the
    // form used to show at its foot is the pop-up's words now (17 November 2026).
    (field && field !== "captcha" ? $(`#spill-${field}`) : ta).focus();
    errorPopup(`${errorText(e.code)} ${t("home.form.retry")}${e.body && e.body.reference ? ` ${t("portal.reference", { id: e.body.reference })}` : ""}`.trim());
  } finally {
    state.sending = false;
    btn.disabled = false;
    btn.removeAttribute("aria-busy");
  }
}

/* A sent message: the bubble, and under it its state. A long one shows its first lines and opens fully. */
let outCount = 0;
function outgoing(text, status) {
  const id = `sent-text-${++outCount}`;
  const words = h("p", { class: "bubble-out-text", id, "data-data": "" }, text);
  const wrap = h("div", { class: "bubble-out-wrap" }, h("div", { class: "bubble bubble-out" }, words), h("p", { class: "bubble-status" }));
  setStatus(wrap, status);
  requestAnimationFrame(() => {
    if (words.scrollHeight <= words.clientHeight + 4) return;
    const more = h("button", { type: "button", class: "bubble-more", "aria-expanded": "false", "aria-controls": id }, t("home.form.expand"));
    more.addEventListener("click", () => {
      const open = !wrap.classList.contains("is-open");
      wrap.classList.toggle("is-open", open);
      more.setAttribute("aria-expanded", String(open));
      more.textContent = open ? t("home.form.collapse") : t("home.form.expand");
    });
    $(".bubble-out", wrap).appendChild(more);
  });
  return wrap;
}

function setStatus(wrap, status) {
  const line = clear($(".bubble-status", wrap));
  wrap.dataset.status = status;
  if (status === "sending") line.append(h("span", { class: "bubble-spinner", "aria-hidden": "true" }), h("span", {}, t("home.form.sending")));
  else line.append(h("span", { class: "bubble-tick", "aria-hidden": "true", html: iconSvg("check", { size: 16, strokeWidth: 2.8 }) }), h("span", {}, t("home.form.received")));
}

/* An incoming message arrives (the owner, 6 December 2026): Badger SPILL's side of the conversation
 * rises a little and fades in, the way a text lands — the "What's on your mind?" prompt when the
 * form first comes into view, and the answer when a SPILL has been received. A slide and a fade
 * only: a stretched arrival would warp the bubble's edges and words (the Directory switch lesson,
 * the same day). Nothing moves for anyone who asks for less motion, arriving never holds anything
 * up (it is fire-and-forget), and the prompt stays a real label throughout. */
function arriveIn(el) {
  if (!el || reduceMotion() || !el.animate) return;
  el.animate([
    { opacity: 0, transform: "translateY(10px)" },
    { opacity: 1, transform: "none" }],
  { duration: 250, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" });
}

/* The prompt arrives like the first text of the conversation: once, when it first comes into
 * view. A browser without an observer simply finds it there, as before. */
function watchPrompt() {
  const prompt = $("#spill-message-prompt");
  if (!prompt || reduceMotion() || !window.IntersectionObserver) return;
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    seen.disconnect();
    arriveIn(prompt);
  }, { threshold: 0.5 });
  seen.observe(prompt);
}

/* The words travel from the box to their bubble (not for anyone who asks for less motion). The
 * bubble keeps its own size on the way: it slides up out of the box and settles, fading in as it
 * comes — never stretched, for the same reason arriveIn only slides and fades. */
function flyIn(wrap, from) {
  const bubble = $(".bubble-out", wrap);
  if (reduceMotion() || !bubble.animate || !from || !from.width) return;
  const to = bubble.getBoundingClientRect();
  if (!to.width) return;
  const dx = from.left - to.left, dy = from.top - to.top;
  bubble.animate([
    { transform: `translate(${dx}px, ${dy}px)`, opacity: 0.3 },
    { transform: "none", opacity: 1 }],
  { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)", fill: "none" });
}

/* A received submission shows its receipt immediately; animation never invents a typing event. */
async function acknowledge(reference) {
  const form = $("#spill-form");
  form.classList.remove("is-sending");
  form.classList.add("is-sent");
  showSuccess(reference);
  // The SPILL is in, so the pop-ups this visit held back (lib/announcements.js) may show now.
  showHeldPopups(state.heldPopups);
  state.heldPopups = [];
}

function showSuccess(reference) {
  const form = $("#spill-form");
  const thread = $(".chat-thread", form);
  form.classList.add("is-sent");
  $("#spill-email").readOnly = true;
  const again = h("button", { type: "button", class: "btn btn-secondary" }, t("home.form.success.again"));
  const reply = h("div", { class: "bubble bubble-in success-reply sent-part", id: "success", tabindex: "-1" },
    h("h3", { class: "success-heading" }, t("home.form.success.heading")),
    h("div", { html: md("home.form.success.body", { reference }) }),
    h("div", { class: "success-async", html: md("home.form.success.async") },
      state.intake.expectHours > 0 ? h("div", { class: "success-when", html: md("home.form.success.when", { hours: String(state.intake.expectHours) }) }) : null));
  // On the embed page only, the confirmation ends with the invitation to SPILL's own site —
  // the person is looking at another site's page, where that site is not already in front of
  // them. The link takes the whole window there, never loads SPILL's site inside the frame.
  if (EMBED) {
    const visit = h("div", { class: "success-embed", html: md("home.form.success.embedVisit") });
    const a = visit.querySelector("a");
    if (a) { a.target = "_top"; a.rel = "noopener"; }
    reply.appendChild(visit);
  }
  thread.append(reply, h("div", { class: "success-again sent-part" }, again));
  arriveIn(reply);
  again.addEventListener("click", () => {
    resetConversation();
    form.reset();
    $("#spill-message").style.height = "";
    state.nonce = newNonce();
    state.announced.clear();
    updateCounter();
    resetCaptcha();
    $("#spill-email").focus();
  });
  reply.focus({ preventScroll: true });
  if (!reduceMotion()) reply.scrollIntoView({ block: "nearest", behavior: "smooth" });
  announce(t("home.form.success.heading"));
}

/* Back to an empty conversation: the sent bubble, the answer and any notice go. */
function resetConversation() {
  const form = $("#spill-form");
  if (!form) return;
  for (const el of $$(".bubble-out-wrap, .sent-part, .typing-dots, .status-note", form)) el.remove();
  const note = $("#spill-typing-note", form);
  if (note) note.hidden = true;
  typingNoteShown = false;
  armTypingNote();
  form.classList.remove("is-sending", "is-sent");
  $("#spill-email").readOnly = false;
}

/* Intake closed (or a break began) while this person was writing. Nothing was sent; the words stay. */
async function intakeStopped(onBreak) {
  if (onBreak) {
    state.intake = { ...state.intake, onBreak: true, open: false };
    showBreak({ interrupted: true });
  } else {
    state.intake = { ...state.intake, open: false };
    showClosedWhileWriting();
  }
  $("#spill-message").focus();
}

function showClosedWhileWriting() {
  const form = $("#spill-form");
  const thread = $(".chat-thread", form);
  for (const el of $$(".status-note", form)) el.remove();
  const note = h("div", { class: "bubble bubble-in status-note", role: "status" },
    h("div", { html: md("home.form.closed") }), h("p", { class: "status-kept", id: "closed-kept" }, t("home.form.closedKept")));
  thread.insertBefore(note, thread.firstChild);
  noSending({ keepWords: true, describedBy: "closed-kept" });
}

/* Nothing can be sent (a break, or messages stopped): the email, the check, the SPILL button and the notes
 * about sending go, and there is no box to write in. Words someone had already typed stay on screen,
 * read-only, so they can copy them; the notice above says so. */
const SEND_PARTS = ["#email-field", "#captcha-field", "#spill-submit", "#spill-agree", "#spill-ai"];
/* True while the break notice stands over the whole form (showBreak): the form keeps its
 * shape and can be filled in, and pressing SPILL jiggles the notice instead of sending.
 * Every other state that stops sending — noSending below, the holding page, a change of
 * view — turns it off again. */
let breakFormLive = false;
function noSending({ keepWords, describedBy }) {
  breakFormLive = false;
  $("#bubble").classList.add("is-break");
  for (const id of SEND_PARTS) $(id).hidden = true;
  $("#form-error").hidden = true;
  $(".chat-notes").hidden = true;
  $("#spill-message-prompt").classList.add("visually-hidden");
  $(".composer").hidden = !keepWords;
  const ta = $("#spill-message");
  ta.readOnly = true;
  ta.required = false;
  ta.setAttribute("aria-describedby", describedBy || "");
}

/* While someone has words in the box, check now and then that SPILLs are still being accepted, so they
 * hear about a pause before they press SPILL rather than after. */
function watchIntake() {
  /* The check stops after ten minutes without typing, as the portal's counts stop
   * after ten untouched minutes (portal/shell.js): a tab left open with unsent
   * words would otherwise ask every two minutes for ever, and each ask reads the
   * intake settings from the database, so it could never sleep. Typing again
   * asks at once. */
  let typed = Date.now();
  const back = () => {
    const away = Date.now() - typed >= 10 * 60 * 1000;
    typed = Date.now();
    if (away) check();
  };
  for (const type of ["pointerdown", "keydown", "touchstart"]) window.addEventListener(type, back, { passive: true, capture: true });
  const check = async () => {
    if (document.visibilityState !== "visible" || state.sending || state.view !== "form" || !hasUnsent() || !state.intake.open) return;
    if (Date.now() - typed >= 10 * 60 * 1000) return;
    if (document.body.classList.contains("edit-on")) return;
    try {
      const b = await fetch("/api/public/intake", { credentials: "same-origin", cache: "no-store" }).then((r) => r.json());
      if (!b || !b.ok || !b.intake) return;
      if (b.intake.onBreak) { state.intake = { ...state.intake, ...b.intake }; showBreak({ interrupted: true }); announce(t("home.break.heading")); }
      else if (!b.intake.open) { state.intake = { ...state.intake, open: false }; showClosedWhileWriting(); announce(t("home.form.closedKept")); }
    } catch { /* offline: the send itself will say so */ }
  };
  setInterval(check, 120000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") typed = Date.now(); check(); });
}

function closedNote() {
  return h("div", { class: "chat-thread" }, h("div", { class: "bubble bubble-in closed-note", html: md("home.form.closed") }));
}

/* ---------------- the one pop-up: support while Badger SPILL is on a break ---------------- */

function openBreakSupport(opener) {
  renderBreakSupport();
  const d = $("#panel");
  if (!d.open) openDialog(d, opener);
}

function renderBreakSupport() {
  $("#panel-title").textContent = t("home.break.resources");
  breakSupport(clear($("#panel-body")));
}

/* ---------------- on a break (vacation mode) ----------------
 * Nothing is sent, but the form keeps its whole shape (the owner, 7 December 2026): the email
 * field, the check, the SPILL button and the message box all stand and can be filled in, and
 * pressing SPILL jiggles the break notice instead of sending. The "What's on your mind?"
 * prompt does not show — the break notice stands in its place in the thread (the owner's
 * correction, later the same day). The support open right now is one tap away in a pop-up
 * rather than a long list on the page. */

async function breakSupport(body) {
  body.appendChild(h("div", { class: "alert alert-crisis", html: md("panel.resources.crisis") }));
  const list = h("ul", { class: "resource-list" }, ...loadingItems(t("panel.resources.loading"), 3, "li"));
  body.appendChild(list);
  // A new tab, so what has been written here stays here.
  body.appendChild(h("a", { class: "btn btn-secondary btn-small", href: infoPath("resources"), target: "_blank", rel: "noopener" }, t("home.break.more")));
  try {
    const r = await fetch("/api/public/resources?pageSize=4").then((x) => x.json());
    clear(list);
    for (const res of (r.resources || []).slice(0, 4)) list.appendChild(resourceCard(res));
    if (!list.children.length) list.appendChild(h("li", { class: "muted" }, t("panel.resources.empty")));
  } catch {
    clear(list).appendChild(h("li", { class: "muted" }, t("panel.resources.error")));
  }
}

/* The break is said as Badger SPILL's own message in the conversation: what is happening, when it ends
 * (only a date that is set and still to come), and support that is open now. If the break began while
 * someone was writing, it also says their words weren't sent; the words stay in the box below it,
 * and the box stays theirs to write in. */
function showBreak({ interrupted = false } = {}) {
  resetConversation();
  const note = $("#break-note");
  clear(note);
  note.hidden = false;
  if (interrupted) note.appendChild(h("p", { class: "break-unsent", id: "break-unsent", role: "status" }, t("home.break.notSent")));
  note.appendChild(h("h3", {}, t("home.break.heading")));
  note.appendChild(h("div", { html: md("home.break.body") }));
  const back = backOnDate();
  if (back) note.appendChild(h("p", { class: "break-back" }, h("strong", {}, t("home.break.backOn", { date: back }))));
  const support = h("button", { type: "button", class: "btn btn-primary btn-small", id: "break-support", "aria-haspopup": "dialog" },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg("hand", { size: 18, strokeWidth: 2.2 }) }), h("span", {}, t("home.break.resources")));
  support.addEventListener("click", () => openBreakSupport(support));
  // A new tab, so what has been written here stays here.
  const all = h("a", { class: "break-all", href: infoPath("resources"), target: "_blank", rel: "noopener" }, t("home.break.more"));
  note.appendChild(h("div", { class: "break-actions" }, support, all));
  const area = clear($("#form-area"));
  area.appendChild(state.formNode);
  state.formNode.hidden = false;
  breakForm();
}

/* On a break the form stands whole (the owner, 7 December 2026): every part of it is on the
 * page and the box can be written in, exactly as when intake is open — the one difference is
 * that pressing SPILL sends nothing. Whatever an earlier state hid or froze is put back.
 * The one part that does not stand is the "What's on your mind?" prompt: the break notice
 * takes its place in the thread, so the prompt is put away — visually hidden only, the same
 * treatment noSending gives it, so it stays the box's label for anyone reading by ear (the
 * owner's correction, later the same day). */
function breakForm() {
  breakFormLive = true;
  $("#bubble").classList.remove("is-break");
  for (const id of SEND_PARTS) $(id).hidden = false;
  $("#form-error").hidden = true;
  $(".chat-notes").hidden = false;
  $(".composer").hidden = false;
  $("#spill-message-prompt").classList.add("visually-hidden");
  const ta = $("#spill-message");
  ta.readOnly = false;
  ta.required = true;
  ta.setAttribute("aria-describedby", MESSAGE_DESCRIBED_BY);
}

/* Pressing SPILL on a break: nothing is sent, nothing is stored, and the words stay in the
 * box; the break notice jiggles so the eye goes to it, and its heading is announced again.
 * A visitor who asks for less motion (the system setting, or SPILL's own — reduceMotion
 * reads both) gets no jiggle: the notice is scrolled into view and outlined for a moment
 * instead, in the site's own focus outline. */
let flagTimer = 0;
function jiggleBreakNote() {
  const note = $("#break-note");
  if (!note || note.hidden) return;
  announce(t("home.break.heading"));
  if (reduceMotion()) {
    note.scrollIntoView({ block: "center", behavior: "auto" });
    note.classList.add("is-flagged");
    clearTimeout(flagTimer);
    flagTimer = setTimeout(() => note.classList.remove("is-flagged"), 1800);
    return;
  }
  note.scrollIntoView({ block: "center", behavior: "smooth" });
  note.animate([
    { transform: "translateX(0)" },
    { transform: "translateX(-7px)", offset: 0.18 },
    { transform: "translateX(6px)", offset: 0.38 },
    { transform: "translateX(-4px)", offset: 0.58 },
    { transform: "translateX(3px)", offset: 0.78 },
    { transform: "translateX(0)" },
  ], { duration: 480, easing: "ease-in-out" });
}

/* Not open yet (a campus still being set up): the holding page. The form is
 * present but sends nothing, the same as a break without the break's words. */
function showHolding() {
  resetConversation();
  const note = $("#break-note");
  clear(note);
  note.hidden = false;
  note.appendChild(h("h3", {}, t("home.holding.heading")));
  note.appendChild(h("div", { html: md("home.holding.body") }));
  const area = clear($("#form-area"));
  area.appendChild(state.formNode);
  state.formNode.hidden = false;
  noSending({ keepWords: false, describedBy: "" });
}

/* The reopening date, as words, only when one is set and it hasn't passed. */
function backOnDate() {
  const on = String(state.intake.backOn || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) return "";
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  if (on < today) return "";
  const d = new Date(`${on}T12:00:00`);
  return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" }).format(d);
}

/* "Submit a SPILL" in the top bar (and /#write from any other page): straight to the message box, or to
 * whatever stands in its place (the break notice, the closed note). */
function goToForm(e) {
  if (e) e.preventDefault();
  const nav = $(".site-nav");
  nav.classList.remove("menu-open");
  $("#nav-menu-btn").setAttribute("aria-expanded", "false");
  const ta = $("#spill-message");
  const target = ta && ta.isConnected && !ta.closest("[hidden]") ? ta : $("#form-area") || $("#main");
  target.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
  if (target === ta) ta.focus({ preventScroll: true });
  else { target.setAttribute("tabindex", "-1"); target.focus({ preventScroll: true }); }
  if (location.hash === "#write") history.replaceState(history.state, "", location.pathname + location.search);
}

function setupWrite() {
  if (EMBED) return;   // the top bar's SPILL link is homepage furniture; the embed page is the form already
  const link = $(".nav-spill");
  if (link) link.addEventListener("click", (e) => { if (!document.body.classList.contains("edit-on")) goToForm(e); });
  if (location.hash === "#write") requestAnimationFrame(() => goToForm());
}

/* Words in the form that haven't been sent are kept on this page: a link to one of the
 * information pages opens in a new tab instead, and anything else that would leave the page asks
 * first (the browser's own question). Nothing is saved anywhere, so this is all that stands between
 * a slip and losing them. */
function hasUnsent() {
  const form = $("#spill-form");
  if (document.body.classList.contains("edit-on") || !form || form.hidden || !form.isConnected || form.classList.contains("is-sent")) return false;
  return !!($("#spill-message").value.trim() || $("#spill-email").value.trim());
}

function guardUnsent() {
  document.addEventListener("click", (e) => {
    if (!hasUnsent() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || a.target || policyFor(a)) return;   // a policy opens over the page, so nothing written is lost
    const href = a.getAttribute("href");
    const url = href.startsWith("#") ? (INFO_PAGE_IDS.includes(href.slice(1)) ? infoPath(href.slice(1)) : null)
      : a.origin === location.origin && infoPageForPath(a.pathname) ? a.href : null;
    if (!url) return;
    e.preventDefault();
    e.stopPropagation();
    window.open(url, "_blank", "noopener");
  }, true);
  window.addEventListener("beforeunload", (e) => {
    if (!hasUnsent()) return;
    e.preventDefault();
    e.returnValue = "";
  });
}

/* ---------------- edit text on the page (content editors, /?edit=1) ---------------- */

function showView(view) {
  state.view = view;
  resetConversation();
  applyCopy();   // a previous view (the break) may have relabelled the message box
  const d = $("#panel");
  if (d.open) closeDialog(d);
  $("#break-note").hidden = true;
  $("#bubble").classList.remove("is-break");
  breakFormLive = false;
  for (const id of SEND_PARTS) $(id).hidden = false;
  $(".chat-notes").hidden = false;
  $(".composer").hidden = false;
  $("#spill-message-prompt").classList.remove("visually-hidden");
  const ta = $("#spill-message");
  ta.readOnly = false;
  ta.required = true;
  ta.setAttribute("aria-describedby", MESSAGE_DESCRIBED_BY);
  if (view === "break" || (state.intake.onBreak && view === "form")) return showBreak();
  const area = clear($("#form-area"));
  if (view === "closed" || (!state.intake.open && view === "form")) {
    area.appendChild(closedNote());
    return;
  }
  area.appendChild(state.formNode);
  state.formNode.hidden = false;
  for (const n of ["email", "message", "captcha"]) hideError(n);
  $("#form-error").hidden = true;
  if (view === "stopped") return showClosedWhileWriting();
  if (view === "errors") {
    showError("email", errorText("email.domain"));
    showError("message", errorText("message.too_short"));
    showError("captcha", errorText("captcha.required"));
    const fe = $("#form-error");
    fe.textContent = `${errorText("server.error")} ${t("home.form.retry")}`;
    fe.hidden = false;
  }
  if (view === "sent") showSuccess("SPILL-0042");
}

async function startEditing({ notes = false } = {}) {
  const { openEditLayer } = await import("./lib/edit-layer.js");
  await openEditLayer({
    surface: "home",
    rerender: async () => {
      applyCopy();
      const breakOpen = $("#panel").open;
      showView(state.view);
      if (breakOpen) openBreakSupport($("#break-support"));
      await publicTestingBar(state.bundle, { view: () => state.view });
    },
    states: [
      ...["form", "errors", "sent", "break", "closed", "stopped"].map((v) => ({ id: v, labelKey: `editor.onpage.homeState.${v}`, show: () => showView(v) })),
      { id: "break-support", labelKey: "editor.onpage.homeState.panel", labelVars: () => ({ panel: t("home.break.resources") }),
        show: () => { showView("break"); openBreakSupport($("#break-support")); } },
      { id: "learn", labelKey: "editor.onpage.homeState.panel", labelVars: () => ({ panel: t("home.learn.heading") }),
        show: () => { const d = $("#panel"); if (d.open) closeDialog(d); showView(["closed", "break"].includes(state.view) ? state.view : "form"); setLearnOpen(true); $("#learn").scrollIntoView({ block: "start" }); } },
      // Privacy, Terms and Accessibility open as the pop-ups visitors see; the announcements this page shows, as they
      // show; the other information pages are pages of their own, and choosing one opens it in the editor.
      ...policyStates(),
      ...announcementStates(state.bundle && state.bundle.announcements),
      ...INFO_PAGES.filter((p) => !p.policy).map((p) => ({ id: `page-${p.id}`, labelKey: "editor.onpage.homeState.page", labelVars: () => ({ page: t(`panel.${p.id}.title`) }),
        show: () => location.assign(`${p.path}?edit=1`) })),
      ...(state.bundle && state.bundle.testing && state.bundle.testing.on ? [{ id: "testing-note", labelKey: "editor.onpage.homeState.panel",
        labelVars: () => ({ panel: t("testing.note.heading") }),
        show: async () => { const d = $("#panel"); if (d.open) closeDialog(d); (await import("./lib/testing.js")).openNote(null, "edit"); } }] : []),
    ],
    startNotes: notes,
  });
}

function setLearnOpen(open) {
  $("#learn-toggle").setAttribute("aria-expanded", String(open));
  $("#learn-body").hidden = !open;
}

/* ---------------- the cow ----------------
 * It says hello once when it first comes into view (home.css: under five seconds, then still), breathes while a mouse
 * rests on it, and each click plays the next of three moves with a few hearts. A click mid-move starts the next move
 * from wherever the cow is, so it never jumps. Nothing moves for anyone who asks for less motion; the hearts only fade. */

const COW_MOVES = [
  { duration: 720, frames: [   // a hop: crouch, jump, land with a squash, settle
    { transform: "translate(0, 0) rotate(0deg) scale(1, 1)", easing: "ease-out" },
    { transform: "translate(0, 1px) rotate(0deg) scale(1.07, 0.92)", offset: 0.16, easing: "cubic-bezier(.2,.7,.4,1)" },
    { transform: "translate(0, -20px) rotate(0deg) scale(0.96, 1.06)", offset: 0.44, easing: "cubic-bezier(.6,0,.8,.4)" },
    { transform: "translate(0, 0) rotate(0deg) scale(1.09, 0.9)", offset: 0.66, easing: "ease-out" },
    { transform: "translate(0, 0) rotate(0deg) scale(0.98, 1.02)", offset: 0.82, easing: "ease-in-out" },
    { transform: "translate(0, 0) rotate(0deg) scale(1, 1)" }] },
  { duration: 760, frames: [   // a happy wiggle
    { transform: "translate(0, 0) rotate(0deg) scale(1, 1)", easing: "ease-in-out" },
    { transform: "translate(0, 0) rotate(-9deg) scale(1.04, 1.04)", offset: 0.12, easing: "ease-in-out" },
    { transform: "translate(0, 0) rotate(8deg) scale(1.04, 1.04)", offset: 0.3, easing: "ease-in-out" },
    { transform: "translate(0, 0) rotate(-6deg) scale(1.03, 1.03)", offset: 0.48, easing: "ease-in-out" },
    { transform: "translate(0, 0) rotate(4deg) scale(1.02, 1.02)", offset: 0.66, easing: "ease-in-out" },
    { transform: "translate(0, 0) rotate(-1.5deg) scale(1.01, 1.01)", offset: 0.84, easing: "ease-in-out" },
    { transform: "translate(0, 0) rotate(0deg) scale(1, 1)" }] },
  { duration: 900, frames: [   // a lean toward the message, then back with a little overshoot
    { transform: "translate(0, 0) rotate(0deg) scale(1, 1)", easing: "cubic-bezier(.3,.7,.4,1)" },
    { transform: "translate(-7px, 2px) rotate(-11deg) scale(1, 1)", offset: 0.3 },
    { transform: "translate(-7px, 2px) rotate(-11deg) scale(1, 1)", offset: 0.48, easing: "cubic-bezier(.4,0,.3,1.4)" },
    { transform: "translate(2px, 0) rotate(3deg) scale(1, 1)", offset: 0.74, easing: "ease-in-out" },
    { transform: "translate(0, 0) rotate(0deg) scale(1, 1)" }] },
];
const COW_HEART = '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 20.5S2 14.2 2 7.6A5 5 0 0 1 12 5a5 5 0 0 1 10 2.6c0 6.6-10 12.9-10 12.9z"/></svg>';

function setupCow() {
  const cow = $(".card-cow"), img = $(".card-cow-img");
  if (!cow || !img || !img.animate) return;
  let move = null, turn = 0;

  cow.addEventListener("click", () => {
    cowHearts(cow);
    if (reduceMotion()) return;
    const now = getComputedStyle(img).transform;
    const next = COW_MOVES[turn++ % COW_MOVES.length];
    const frames = next.frames.map((f) => ({ ...f }));
    if (now && now !== "none") frames[0].transform = now;
    if (move) move.cancel();
    move = img.animate(frames, { duration: next.duration });
    move.onfinish = () => { move = null; };
  });

  cow.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse" && !reduceMotion() && !cow.classList.contains("is-hello")) cow.classList.add("is-breathing");
  });
  // Stop between breaths, never halfway through one.
  cow.addEventListener("animationiteration", () => { if (!cow.matches(":hover")) cow.classList.remove("is-breathing"); });
  cow.addEventListener("animationend", () => cow.classList.remove("is-hello", "is-breathing"));

  if (reduceMotion() || !window.IntersectionObserver) return;
  const seen = new IntersectionObserver(async (entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    seen.disconnect();
    await img.decode().catch(() => {});
    await wait(400);
    cow.classList.remove("is-breathing");
    if (!reduceMotion()) cow.classList.add("is-hello");
  }, { threshold: 0.6 });
  seen.observe(cow);
}

function cowHearts(cow) {
  if (reduceMotion() || cow.querySelectorAll(".cow-heart").length > 6) return;
  const still = reduceMotion();
  for (let i = 0; i < 3; i++) {
    const heart = h("span", { class: "cow-heart", "aria-hidden": "true", html: COW_HEART });
    heart.style.left = `${30 + i * 14 + Math.random() * 6}%`;
    cow.append(heart);
    const dx = (i - 1) * 14 + Math.random() * 8 - 4, tilt = (i - 1) * 12;
    const frames = still ? [{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }] : [
      { transform: `translate(0, 6px) rotate(${tilt}deg) scale(0.3)`, opacity: 0 },
      { transform: `translate(${dx * 0.3}px, -10px) rotate(${tilt}deg) scale(1)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${dx}px, -54px) rotate(${-tilt / 2}deg) scale(0.85)`, opacity: 0 }];
    const a = heart.animate(frames, { duration: still ? 900 : 1150 + i * 90, delay: i * 80, easing: "cubic-bezier(.2,.7,.3,1)", fill: "backwards" });
    a.onfinish = a.oncancel = () => heart.remove();
  }
}

/* ---------------- the portal sign-in pop-up ---------------- */

/* The portal sign-in (the owner, preview v6, 14 November 2026): a pop-up over this page, not a page of its
 * own. The Team Sign In jug in the header opens it here; the portal's sign-in route sends the visitor to
 * "/?signin=1" — carrying an error, the signed-out line, and where signing in returns to — so the route, and
 * everything that addresses it, still lands on this same screen. "Learn more" slides the invitation panel
 * in as part of the same pop-up: the pop-up grows and the composition moves left as the panel comes in;
 * "Show less" (or closing and reopening) returns it. Dismissal is the × and Esc, as the preview has it —
 * no backdrop click. Focus goes to the heading on open (the heading carries autofocus) and returns to the
 * opener on close (lib/dom.js › openDialog). */
/* The local account form (standalone identity, multi-campus Phase 2 W2): an email + password
 * door under the campus IdP's, on a campus whose config allows local accounts. Its behaviour
 * mirrors the master sign-in's: a busy submit, one error line whatever failed, and the
 * verification check when the server asks for it (after repeated failures). */
function localSigninForm(next) {
  const email = h("input", { type: "email", id: "signin-local-email", autocomplete: "username", required: true });
  const pass = h("input", { type: "password", id: "signin-local-pass", autocomplete: "current-password", required: true });
  const out = h("div", { "aria-live": "polite", class: "signin-out" });
  const label = h("span", {}, t("portal.signin.local.submit"));
  const submit = h("button", { type: "submit", class: "btn btn-primary signin-connect" }, h("span", { class: "btn-spinner", "aria-hidden": "true" }), label);
  const captchaBox = h("div", { class: "signin-local-captcha" });
  const form = h("form", { class: "signin-local", method: "post" },
    h("h2", { class: "signin-local-heading" }, t("portal.signin.local.heading")),
    h("div", { class: "field" }, h("label", { for: "signin-local-email" }, t("portal.signin.local.email")), email),
    h("div", { class: "field" }, h("label", { for: "signin-local-pass" }, t("portal.signin.local.password")), pass),
    captchaBox,
    h("p", { class: "signin-actions" }, submit), out);
  let captchaToken = "";
  let captcha = null;
  const showCaptcha = (siteKey) => {
    if (captcha) return;
    captcha = mountCaptcha(captchaBox, siteKey, (tok) => { captchaToken = tok; }, { id: "signin-local-captcha", action: "spill-signin" });
  };
  const showError = (msg) => { out.replaceChildren(h("div", { class: "alert alert-error", role: "alert" }, msg)); announce(msg); };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!email.value.trim()) { showError(t("portal.signin.local.needEmail")); email.focus(); return; }
    if (!pass.value) { showError(t("portal.signin.local.needPassword")); pass.focus(); return; }
    submit.disabled = true; submit.setAttribute("aria-busy", "true"); form.classList.add("is-busy");
    for (const i of [email, pass]) i.readOnly = true;
    label.textContent = t("portal.signin.local.working");
    try {
      await call("auth.local", { email: email.value, password: pass.value, ...(captchaToken ? { captchaToken } : {}) }, { persistent: true });
      label.textContent = t("portal.signin.local.opening");
      location.assign(next || "/portal/");
      return;
    } catch (x) {
      pass.value = "";
      showError(errorTextRef(x));
      if (x.body && x.body.captchaRequired) showCaptcha(x.body.captchaSiteKey);
      if (captcha) captcha.reset();
      pass.focus();
    }
    submit.disabled = false; submit.removeAttribute("aria-busy"); form.classList.remove("is-busy");
    for (const i of [email, pass]) i.readOnly = false;
    label.textContent = t("portal.signin.local.submit");
  });
  return form;
}

/* The backup sign-in form (23 November 2026): a Connect campus's second door. The
 * person types their address; the button takes them to /api/auth/backup, which hands
 * the address to Google as the sign-in hint and matches the verified address against
 * SPILL's own roster. It is a plain navigation, not a fetch — Google's pages are the
 * middle of the trip. The form is built only after a Connect sign-in attempt has
 * failed (setupSigninPop names the signal) and only when the public bundle says the
 * door is set up to run (netlify/actions/public.mjs). In that failure state the form
 * is the whole door (the owner, 23 November 2026, later): no heading and no helper
 * text — the error line above it says why, and the form itself is only the email
 * field, under the owner's own label, and its button. */
function backupSigninForm(next) {
  const email = h("input", { type: "email", id: "signin-backup-email", autocomplete: "username", required: true });
  const out = h("div", { "aria-live": "polite", class: "signin-out" });
  const submit = h("button", { type: "submit", class: "btn btn-secondary signin-connect" }, t("portal.signin.backup.submit"));
  const form = h("form", { class: "signin-local signin-backup" },
    h("div", { class: "field" }, h("label", { for: "signin-backup-email" }, t("portal.signin.backup.email")), email),
    h("p", { class: "signin-actions" }, submit), out);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const em = email.value.trim().toLowerCase();
    if (!em) { out.replaceChildren(h("div", { class: "alert alert-error", role: "alert" }, t("portal.signin.backup.needEmail"))); email.focus(); return; }
    location.assign(`/api/auth/backup?email=${encodeURIComponent(em)}&next=${encodeURIComponent(next)}`);
  });
  return form;
}

async function setupSigninPop() {
  const dlg = $("#signin-pop");
  if (!dlg || dlg.dataset.wired) return;
  dlg.dataset.wired = "1";
  const shell = $("#signin-pop-shell"), wrap = $("#signin-pop-panelwrap"), learn = $("#signin-pop-learn");
  const params = new URLSearchParams(location.search);
  const next = safeNext(params.get("next"));
  $("#signin-pop-auth").href = `/api/auth/login?next=${encodeURIComponent(next)}`;
  $("#signin-pop-auth-icon").innerHTML = iconSvg("jug", { size: 22, strokeWidth: 2 });
  $("#signin-pop-notice-icon").innerHTML = iconSvg("jug", { size: 24, strokeWidth: 2 });
  $("#signin-pop-jugmark").innerHTML = iconSvg("jug", { size: 36, strokeWidth: 2 });
  $("#signin-pop-wave").replaceChildren(wave("signin-wave"));
  $("#signin-pop-learn-label").textContent = t("portal.signin.learnMore");
  $("#signin-pop-learn-arrow").innerHTML = iconSvg("arrow", { size: 16, strokeWidth: 2.4 });
  const closeBtn = $("#signin-pop-close");
  closeBtn.innerHTML = iconSvg("close", { size: 22 });
  closeBtn.setAttribute("aria-label", t("panel.close"));
  closeBtn.addEventListener("click", () => closeDialog(dlg));
  // The panel's own steps (preview v6): an outline icon circle each, no numbers; the first two
  // steps carry a line of text beside the title, the last two their titles alone.
  const steps = value("portal.signin.panel.steps");
  if (Array.isArray(steps)) $("#signin-pop-steps").replaceChildren(...steps.map((s) => h("li", { class: "signin-step" },
    h("span", { class: "signin-step-i", "aria-hidden": "true", html: iconSvg(s.icon || "pencil", { size: 20, strokeWidth: 2 }) }),
    h("span", { class: "signin-step-text" }, h("strong", {}, s.title || ""), s.text ? ` — ${s.text}` : ""))));
  const apply = $("#signin-pop-apply");
  if (state.bundle && state.bundle.applications && state.bundle.applications.open) { apply.href = "/apply/"; apply.textContent = t("portal.signin.apply.short"); }
  else { apply.href = "/get-involved/"; apply.textContent = t("portal.signin.apply.closed"); }
  // What the route carried here: an error to show, or the signed-out line.
  const body = $(".signin-body", dlg), actions = $(".signin-actions", dlg);
  const failed = params.get("error");
  if (failed) body.insertBefore(h("div", { class: "alert alert-error", role: "alert" }, errorText(failed) + (params.get("ref") ? ` ${t("portal.reference", { id: params.get("ref") })}` : "")), actions);
  else if (params.get("signedout")) { const msg = t("portal.signin.signedOut"); body.insertBefore(h("div", { class: "alert alert-success", role: "status" }, msg), actions); announce(msg); }
  // Standalone identity (Phase 2, W2): on a campus with no Connect, the door is the campus's own —
  // its IdP through the same /api/auth/login anchor, and, where the campus allows them, local
  // accounts under it. A Connect instance builds none of this; its pop-up is exactly as it was.
  if (CAMPUS.providers && CAMPUS.providers.identity === "standalone") {
    if (!(CAMPUS.identity && CAMPUS.identity.oidc)) $("#signin-pop-auth").style.display = "none";
    if (CAMPUS.identity && CAMPUS.identity.localAccounts) body.appendChild(localSigninForm(next));
  }
  // The backup door (23 November 2026): hidden by default (the owner, 23 November 2026:
  // the door appears only after a clear indication of failure on Connect, never by
  // default). The indications the code can genuinely see are the ones the failed round
  // trip itself leaves on this page, and since the owner's widening (2 December 2026)
  // there are two. error=auth.intranet_unavailable: Connect did not answer — the code
  // netlify/lib/intranet.mjs throws when SPILL's server-to-server call to Connect
  // cannot complete (Connect unreachable, the call timed out, or Connect answering a
  // failure). error=auth.state_mismatch: Connect answered and SPILL refused the
  // answer — the signed proof did not check out (verifyAssertion in
  // netlify/lib/intranet.mjs: no assertion, or its signature, audience, nonce or
  // method wrong; the callback's own method check in netlify/actions/auth.mjs), or
  // the round trip's state did not match. On 1 December 2026 the second kind kept the
  // door hidden through a real outage: Connect answered, SPILL refused what it sent,
  // and the only code on the page was auth.state_mismatch. The callback carries the
  // code back here (netlify/actions/auth.mjs). A refusal of the person (not on the
  // roster, inactive, suspended, no SPILL access) is decided after the proof has
  // checked out, carries its own code, and never reveals the door; neither does the
  // Admin door's own refusal (auth.master_failed). A door the bundle says is not set
  // up to run never appears even on those failures.
  if (CAMPUS.providers && CAMPUS.providers.identity === "connect" && CAMPUS.identity && CAMPUS.identity.backup
    && state.bundle && state.bundle.signin && state.bundle.signin.backup
    && (failed === "auth.intranet_unavailable" || failed === "auth.state_mismatch")) {
    // The verified failure swaps the doors (the owner, 23 November 2026, later): the
    // Authenticate button and its row go away, and the pop-up keeps the error line
    // and the backup form — the email field and its button, nothing else.
    actions.remove();
    body.appendChild(backupSigninForm(next));
  }
  // Learn more: the panel slides in within the same pop-up; while it is closed it is inert, as the preview's is.
  // The invitation line itself is the same toggle (the owner, 16 November 2026): both controls carry
  // aria-expanded and either one opens or closes the panel.
  const invite = $("#signin-pop-invite");
  const setPanel = (open) => {
    shell.classList.toggle("is-open", open);
    learn.classList.toggle("is-open", open);
    learn.setAttribute("aria-expanded", String(open));
    if (invite) invite.setAttribute("aria-expanded", String(open));
    $("#signin-pop-learn-label").textContent = t(open ? "portal.signin.showLess" : "portal.signin.learnMore");
    if (open) wrap.removeAttribute("inert"); else wrap.setAttribute("inert", "");
  };
  const togglePanel = () => setPanel(!shell.classList.contains("is-open"));
  learn.addEventListener("click", togglePanel);
  if (invite) invite.addEventListener("click", togglePanel);
  dlg.addEventListener("close", () => setPanel(false));
  // The logo is the admin door: five taps in two seconds open the master sign-in (no visible admin link).
  const logoBtn = $("#signin-pop-logo");
  stageLogo(logoBtn.querySelector("img"));
  let taps = [];
  logoBtn.addEventListener("click", () => {
    const now = Date.now();
    taps = taps.filter((x) => now - x < 2000); taps.push(now);
    if (taps.length >= 5) location.assign("/portal/a");
  });
  // Openers: the header's Team Sign In jug (a signed-in visitor's jug still goes to the portal — the
  // verified answer markPortalLink paints by decides here too, so the label and the routing can
  // never disagree), and arrival from the sign-in route. A click that lands while the check is
  // still on its way waits for the answer rather than guessing from the hint cookie.
  const openPop = (opener) => { if (!dlg.open) openDialog(dlg, opener || null); };
  for (const jug of $$(".login-icon")) jug.addEventListener("click", (e) => {
    if (!/(?:^|;\s*)spill_portal=1/.test(document.cookie)) { e.preventDefault(); openPop(jug); return; }
    e.preventDefault();
    portalSignedIn(call).then((yes) => { if (yes) location.assign(jug.href); else openPop(jug); });
  });
  if (params.has("signin") && !params.has("edit")) openPop(null);
  // Development only: the fictional accounts, in their own pop-up over this one — the portal build's
  // list and dialog, unchanged (a person is their email here, with their intranet roles beside it).
  if (state.bundle && state.bundle.dev) {
    const list = h("ul", { class: "dev-people" });
    try {
      const r = await call("/api/auth/dev");
      for (const p of r.people || []) {
        list.appendChild(h("li", {}, h("a", { href: `/api/auth/dev?as=${encodeURIComponent(p.email)}&next=${encodeURIComponent(next)}` }, p.name),
          " ", h("span", { class: "muted small" }, (p.intranet_roles || []).join(", ") || t("portal.signin.devNoRole"))));
      }
    } catch { /* dev only */ }
    const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("panel.close"), html: iconSvg("close", { size: 22 }) });
    const devDlg = h("dialog", { class: "dev-signin-dialog", "aria-labelledby": "dev-signin-title" },
      h("div", { class: "dialog-head" }, h("h2", { id: "dev-signin-title" }, t("portal.signin.devHeading")), close),
      h("div", { class: "dialog-body" }, h("p", {}, t("portal.signin.devBody")), list));
    close.addEventListener("click", () => closeDialog(devDlg));
    devDlg.addEventListener("click", (e) => { if (e.target === devDlg) closeDialog(devDlg); });
    const open = h("button", { type: "button", class: "btn btn-secondary btn-small dev-signin-open" }, t("portal.signin.devHeading"));
    open.addEventListener("click", () => openDialog(devDlg, open));
    $("#signin-pop-dev").append(h("p", { class: "dev-signin" }, open), devDlg);
  }
}

/* ---------------- the decoration's draw ---------------- */

/* The homepage's decoration is drawn fresh on every arrival (the owner, 5 December 2026): each shape
 * keeps its own zone at the page's sides, and its heart is placed at random inside that zone, so no
 * two visits wear the same arrangement, while the arrangement's rules never change — the form's own
 * stretch stays the quietest on the page, no heart sits behind the words, neighbouring hearts keep
 * their distance, and the lowest shapes end inside the page. The zones are measured from the form
 * card itself rather than reckoned as fractions of the screen, so on a wide screen the flanking
 * shapes hug the form instead of stranding at the screen's far edges; the draws for the shapes
 * nearest the form lean toward it. Each shape is also given the drift its keyframes follow
 * (home.css › the decor layer): a few pixels aimed at the form's heart, so the whole field breathes
 * toward the form; and its place in the pulse that travels from the page's edges inward and arrives
 * at the form last — the --pd delay home.css's pulse reads, set here by distance from the form,
 * farthest first. Places are set in pixels, and each shape's fractional place inside its zone is
 * kept, so the re-placement below can follow the page when Learn More opens or the window changes
 * size — easing to the new place instead of jumping to it. A screen too narrow to hold the shapes
 * clear of the column keeps the sheet's settled places — the draw simply does not run; the embed
 * page, which carries no decoration layer, is skipped the same way. The research behind the round
 * is at SPILL-HOMEPAGE-BLOB-GUIDANCE-RESEARCH-2026-12-05 in the workspace. */

/* The shapes' zones, measured from the page as it stands: each shape's side band and vertical
 * span, in the layer's own pixels. The first two shapes flank the hero, the next two the form,
 * then the crisis card's pair, the Learn More pair, and the footer's pair, whose span is capped
 * so the shape ends inside the page. Null for a page with no form card, or a screen too narrow
 * to hold the shapes clear of the column. */
function decorZones(layer) {
  const card = $(".chat");
  if (!card) return null;
  const W = layer.clientWidth, H = layer.clientHeight;
  if (W < 760 || H < 400) return null;
  const base = layer.getBoundingClientRect();
  const rel = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left - base.left, right: r.right - base.left, top: r.top - base.top, bottom: r.bottom - base.top };
  };
  const form = rel(card);
  const header = rel($("header.site-nav"));
  const crisis = rel($(".crisis"));
  const learn = rel($(".learn"));
  const formH = form.bottom - form.top;
  const spans = [
    [H * 0.07, H * 0.20], [H * 0.05, H * 0.17],
    [form.top + formH * 0.30, form.bottom - 24], [form.top + formH * 0.35, form.bottom - 16],
    crisis ? [crisis.top - 24, crisis.bottom - 48] : [H * 0.58, H * 0.70],
    crisis ? [crisis.top - 8, crisis.bottom - 30] : [H * 0.56, H * 0.68],
    learn ? [learn.top + 6, learn.bottom + 36] : [H * 0.72, H * 0.84],
    learn ? [learn.top + 26, learn.bottom + 56] : [H * 0.74, H * 0.86],
    [H - 330, null], [H - 310, null],
  ];
  /* Which side each shape stands on, in the sheet's order: the pink pair high at the sides, the
   * blue pair beside the form (right, then left), and a pair for each stretch below. */
  const SIDES = [true, false, false, true, true, false, true, false, true, false];
  /* One shape's zone: its side band — the heart stays out of the form's column, with the shape's
   * soft body allowed to wash toward the card but its heart never behind it, and at the page's
   * own edge the whole shape stays inside, so no draw can slice a shape on any side — and its
   * span, clamped so the shape ends inside the page. Null when the band is too thin. */
  const zoneFor = (i, r) => {
    const left = SIDES[i];
    const lo = left ? r + 8 : form.right + r * 0.30;
    const hi = left ? form.left - r * 0.30 : W - r - 8;
    if (hi - lo < 30) return null;
    let [top, bottom] = spans[i];
    if (bottom === null) bottom = H - r - 14;
    /* The header stands in front of the layer's top stretch — sticky, and nearly opaque — so a
     * heart drawn against the page's very top leaves its shape sliced at the header's lower
     * border: every span's top also keeps the whole shape below the header's foot. */
    top = Math.max(top, r + 4, header ? header.bottom + r + 2 : 0);
    bottom = Math.min(bottom, H - r - 14);
    if (bottom < top) bottom = top;
    return { lo, hi, top, bottom, left };
  };
  return { W, H, form, zoneFor };
}

/* Where each shape stands, kept for the re-placement below: a drawn shape's place as the
 * fractions of its zone it landed at; a shape left at the sheet's place, as fractions of the
 * layer. decorSize is the layer's size at the last placement. */
let decorPlaced = [];
let decorSize = null;

/* A heart clamped to stand wholly inside the layer, on the zone rule's own margins (8 at the
 * sides, 4 at the top, 14 at the foot). On an axis where the shape is wider than those margins
 * leave, the heart stands at the layer's middle of that axis instead. */
function decorInside(x, y, r, W, H) {
  const clamp = (v, lo, hi) => (hi < lo ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
  return [clamp(x, r + 8, W - r - 8), clamp(y, r + 4, H - r - 14)];
}

function scatterDecor() {
  const layer = $(".home-decor");
  if (!layer) return;
  const z = decorZones(layer);
  if (!z) return;
  const { form } = z;
  const fx = (form.left + form.right) / 2, fy = (form.top + form.bottom) / 2;
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);
  /* A draw between lo and hi leaning toward one end: the nearer of two draws to that end. */
  const draw = (lo, hi, lean) => {
    if (lean === undefined) return rand(lo, hi);
    const a = rand(lo, hi), b = rand(lo, hi);
    return Math.abs(a - lean) <= Math.abs(b - lean) ? a : b;
  };
  const placed = [];
  decorPlaced = [];
  const drawn = $$(".home-blob", layer).map((el, i) => {
    const r = el.offsetWidth / 2;
    const zone = z.zoneFor(i, r);
    if (!zone) return null;   // too thin a band: the sheet's settled place stands for this shape
    const { lo, hi, top, bottom, left } = zone;
    /* The shapes nearest the form lean toward it; the rest draw plain. */
    const leanX = i < 4 ? (left ? hi : lo) : undefined;
    const leanY = i < 4 ? fy : undefined;
    let x = 0, y = 0;
    for (let attempt = 0; attempt < 9; attempt++) {
      x = draw(lo, hi, leanX);
      y = draw(top, bottom, leanY);
      if (!placed.some((p) => Math.hypot(p.x - x, p.y - y) < 0.55 * (p.r + r))) break;
    }
    placed.push({ x, y, r });
    const dist = Math.hypot(fx - x, fy - y);
    const mag = rand(5, 9);
    el.style.left = x.toFixed(1) + "px";
    el.style.top = y.toFixed(1) + "px";
    el.style.setProperty("--dx", (dist ? (fx - x) / dist * mag : 0).toFixed(1) + "px");
    el.style.setProperty("--dy", (dist ? (fy - y) / dist * mag : 0).toFixed(1) + "px");
    decorPlaced[i] = { el, fx: hi > lo ? (x - lo) / (hi - lo) : 0, fy: bottom > top ? (y - top) / (bottom - top) : 0 };
    return { el, dist };
  }).filter(Boolean);
  /* The pulse's order: farthest from the form first, the form's own flankers last. The delays span
   * less than the pulse's cycle, so the swell runs inward once and rests before it runs again. */
  drawn.sort((a, b) => b.dist - a.dist).forEach((d, rank) => d.el.style.setProperty("--pd", (rank * 0.75).toFixed(2) + "s"));
}

/* Shapes the draw did not place — a band too thin, or a screen too narrow for the draw — keep
 * the sheet's settled places. Each is recorded as fractions of the layer and pinned in pixels at
 * the spot it already stands — or the nearest spot wholly inside the layer, where the sheet's
 * spot crosses the layer's edge — so the re-placement below treats it the same as a drawn shape.
 * A shape's layout place is its heart's place: the sheet centres each shape on its left/top (the
 * -50% translation), and offsetLeft/offsetTop read that place with no drift mixed in. */
function pinDecorSheet() {
  const layer = $(".home-decor");
  if (!layer) return;
  const W = layer.clientWidth, H = layer.clientHeight;
  if (!W || !H) return;
  $$(".home-blob", layer).forEach((el, i) => {
    if (decorPlaced[i]) return;
    /* The sheet's places are fractions of the layer, settled against the size the sheet was
     * drawn for: on a narrower or shorter page a fraction can set a heart where the shape's
     * body crosses the layer's edge, and the layer's overflow slices it there. The pinned
     * heart is the sheet's own, moved the least distance that leaves the shape whole. */
    const [x, y] = decorInside(el.offsetLeft, el.offsetTop, el.offsetWidth / 2, W, H);
    decorPlaced[i] = { el, sheet: true, fx: x / W, fy: y / H };
    el.style.left = x + "px";
    el.style.top = y + "px";
  });
  decorSize = { W, H };
}

/* The re-placement: when the page's height changes under the shapes — Learn More opening or
 * closing, the message box growing as a visitor writes, the window changing size — each shape is
 * placed again, at the fraction of its zone (or of the layer, for a sheet shape) that it already
 * holds, and the move is eased over just under a second. A shape whose zone has not moved — the
 * pairs beside the hero, the form and the crisis card, when only what stands below them grows —
 * does not move at all; the shapes below the change glide to their new places, their drift and
 * pulse untouched. Before this, places were stored as fractions of the layer's height, so a
 * change of height rescaled every shape's place in the one frame: the jump the owner reported on
 * opening Explore Badger SPILL (6 December 2026), each shape teleporting by its own fraction of
 * the growth — the lowest by more than 600px. Under reduced motion the site's own rules
 * (base.css) take every transition away, so there the re-placement lands at once, as a state
 * change should. */
function relayoutDecor() {
  const layer = $(".home-decor");
  if (!layer || !decorSize) return;
  const W = layer.clientWidth, H = layer.clientHeight;
  if (W === decorSize.W && H === decorSize.H) return;
  decorSize = { W, H };
  const z = decorZones(layer);
  for (let i = 0; i < decorPlaced.length; i++) {
    const rec = decorPlaced[i];
    if (!rec) continue;
    const el = rec.el;
    let x, y;
    if (rec.sheet) {
      /* A sheet shape's fractions can carry it across the layer's edge at a new size, the same
       * crossing pinDecorSheet guards against: the whole shape stands inside. */
      [x, y] = decorInside(rec.fx * W, rec.fy * H, el.offsetWidth / 2, W, H);
    } else {
      const zone = z ? z.zoneFor(i, el.offsetWidth / 2) : null;
      if (zone) {
        x = zone.lo + rec.fx * (zone.hi - zone.lo);
        y = zone.top + rec.fy * (zone.bottom - zone.top);
      } else {
        /* No zone at this size — the draw is off (a screen too narrow for it), or this shape's
         * band has closed as the window narrowed. Leaving the shape at its old pixel place
         * strands it across the layer's edge, sliced by the overflow; stand it wholly inside
         * instead, at the spot nearest where it was. Its recorded zone fractions are untouched,
         * so a later size that reopens its band places it from them again. */
        [x, y] = decorInside(el.offsetLeft, el.offsetTop, el.offsetWidth / 2, W, H);
      }
    }
    if (Math.abs(x - el.offsetLeft) < 1 && Math.abs(y - el.offsetTop) < 1) continue;
    el.style.transition = "left 0.9s ease, top 0.9s ease";
    el.style.left = x.toFixed(1) + "px";
    el.style.top = y.toFixed(1) + "px";
    clearTimeout(el._decorEase);
    el._decorEase = setTimeout(() => { el.style.transition = ""; }, 950);
  }
}

/* The layer stands as tall as the page, so watching it catches every change of the page's
 * height or width. Placing the shapes never resizes the layer, so the watch cannot feed itself. */
function watchDecor() {
  const layer = $(".home-decor");
  if (!layer || typeof ResizeObserver !== "function") return;
  new ResizeObserver(() => relayoutDecor()).observe(layer);
}

/* ---------------- start ---------------- */

/* Drawn at once from the words this tab last loaded, as the information pages are (info.js), so arriving here from
 * another page doesn't show an empty page first (lib/page-ready.js); the fresh words follow (refresh). */
function start(bundle) {
  state.bundle = bundle;
  setExplorePageState(bundle && bundle.explore && bundle.explore.state);
  setContent(bundle.content || {});
  state.intake = { ...state.intake, ...(bundle.intake || {}) };
  applyCopy();
  offlineLine(bundle);
  stageLogos();
  state.formNode = $("#spill-form");

  setupMenu();
  setupCow();
  if (state.intake.notOpen) {
    showHolding();
  } else if (state.intake.onBreak) {
    showBreak();
    wireForm();
  } else if (!state.intake.open) {
    clear($("#form-area")).appendChild(closedNote());
  } else {
    wireForm();
  }

  $("#panel-close").addEventListener("click", () => closeDialog($("#panel")));
  $("#panel").addEventListener("click", (e) => { if (e.target === e.currentTarget) closeDialog(e.currentTarget); });
  setupSigninPop();
  // A link to "#privacy", "#confidential"… inside any text goes to that page.
  wireInfoLinks();
  setupWrite();
  guardUnsent();
  // "Learn more about Badger SPILL" is closed until clicked (the embed page has no such section).
  const learnToggle = $("#learn-toggle");
  if (learnToggle) learnToggle.addEventListener("click", () => setLearnOpen(learnToggle.getAttribute("aria-expanded") !== "true"));
  publicTestingBar(bundle, { view: () => ($("#panel").open ? "break-support" : state.view) });
  scatterDecor();
  pinDecorSheet();
  watchDecor();
}

/* The fresh words after a start from this tab's copy: the text again, and the form if SPILL opened, closed or went on a
 * break since (rare). One that opened is drawn by loading the page again, unless something is already written. */
function refresh(bundle) {
  const before = state.intake;
  state.bundle = bundle;
  setContent(bundle.content || {});
  state.intake = { ...state.intake, ...(bundle.intake || {}) };
  applyCopy();
  offlineLine(bundle);
  const now = state.intake;
  if (!!before.notOpen !== !!now.notOpen) { if (now.notOpen) { showHolding(); return; } if (!hasUnsent()) { location.reload(); return; } }
  if (!!before.onBreak === !!now.onBreak && !!before.open === !!now.open) return;
  if (now.onBreak) { showBreak(); wireForm(); }
  else if (!now.open) { if (state.view === "form" && hasUnsent()) showClosedWhileWriting(); else clear($("#form-area")).appendChild(closedNote()); }
  else if (!hasUnsent()) location.reload();
}

(async () => {
  wirePolicyLinks();   // Privacy, Terms and Accessibility open as pop-ups
  wireBugReports();   // Report a Bug, in the footer
  wireAsmLinks();   // the ASM name in the funding line opens its pop-up
  const editing = !EMBED && new URLSearchParams(location.search).has("edit");
  const early = editing ? null : cachedBundle();
  if (!EMBED) registerServiceWorker();   // the framed page installs nothing on the host's behalf
  if (early) { start(early); pageReady(); }
  const bundle = await loadBundle();
  if (!early) start(bundle);
  else if (JSON.stringify(early) !== JSON.stringify(bundle)) refresh(bundle);
  pageReady();
  watchIntake();
  if (editing) startEditing();
  // One pop-up on arrival; the rest are held until a SPILL is sent (acknowledge shows them).
  // Never on the embed page: nothing opens over the form inside someone else's page.
  else if (!EMBED && !openPolicyFromAddress() && !new URLSearchParams(location.search).has("signin")) state.heldPopups = showAnnouncements(bundle.announcements, { limit: 1 });
  // A content editor signed in to the portal on this browser gets the pencil here too, without a special link.
  if (!EMBED) {
    markPortalLink(call, t("home.login.back"));
    publicPencil(call, startEditing);
  }
})();
