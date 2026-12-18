/* Email links in the portal copy the address instead of opening a mail program (the owner, 12 November 2026,
 * approved from a preview of all three sites): a press on any mailto: link copies the address and opens a small
 * pop-up saying so — "Email address copied", the address, and two icon buttons side by side (copy again;
 * open in mail app — each named for a screen reader and on hover) for anyone who did
 * want their mail program. The href stays a real mailto:, so without script the press opens the mail program as
 * it always has, and a press with a modifier key held does too, as a link behaves. Portal only: this module is
 * imported by the portal's app.js alone; no public page loads it or its styles (portal.css).
 *
 * The pop-up keeps popover.js's manners — one at a time, Escape closes it and gives the focus back, a press or
 * focus outside closes it — but can't use popover() itself: that is wired to known buttons, and a mailto: link
 * can be any element any page draws at any time, so the press is caught on the document and the opener is
 * whoever was pressed. Where the Clipboard API is missing or refuses, the pop-up says so truthfully: no tick,
 * "Copy the address", and the address in a field, already selected, to copy by hand.
 *
 * Left alone it also closes by itself, six seconds after it opens; hovering over it, keyboard focus on one
 * of its controls, or a hidden tab pauses that count where it stands, and a press inside it stops the
 * clock for good — while scrolling away closes it whatever the clock says. The clock's workings sit below,
 * beside the pop-up they govern. */

import { h } from "../lib/dom.js";
import { t } from "../lib/content.js";
import { iconSvg } from "/shared/icons.mjs";

let pop = null, noteIcon = null, noteText = null, addrBox = null, copyBtn = null, openLink = null;
let opener = null, address = "", openedAt = 0, openSeq = 0;

/* The self-close clock (the owner, 12 November 2026). Six seconds — a breath longer than the five seconds
 * toast guidance treats as standard, because this pop-up carries an address to read and two actions to
 * choose from. The pauses answer WCAG 2.2.1 (timing adjustable): the limit is never sprung on someone
 * still reading or working in the pop-up, and everything in it stays available the whole time it is open.
 * dismissLeft is what remains of the six seconds; a pause banks it rather than restarting it. */
const AUTO_DISMISS_MS = 6000;
let dismissTimer = null, dismissEndsAt = 0, dismissLeft = 0, clockStopped = false;
const clockPauses = new Set();

const isOpen = () => !!pop && !pop.hidden;

/* The address a mailto: href carries: no scheme, no ?subject= tail, decoded. The whole href is kept for
 * Open in mail app, so a subject or body the link carries still reaches the mail program. */
function addressOf(a) {
  const raw = (a.getAttribute("href") || "").slice(7).split("?")[0];
  try { return decodeURIComponent(raw); } catch { return raw; }
}

/* Copy, the modern way first, then the older selected-field way; false when neither works, so the pop-up can
 * offer the address to copy by hand instead of claiming it copied. */
async function tryCopy(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* refused: fall through to the older way */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed; left:0; bottom:0; width:2em; height:2em; opacity:0; pointer-events:none;";
    document.body.appendChild(ta);
    ta.select();
    const ok = typeof document.execCommand === "function" && document.execCommand("copy");
    ta.remove();
    return !!ok;
  } catch { return false; }
}

function build() {
  if (pop) return;
  noteIcon = h("span", { class: "mail-copy-icon", "aria-hidden": "true" });
  noteText = h("span", {});
  const note = h("p", { class: "mail-copy-note", id: "mail-copy-note", role: "status" }, noteIcon, noteText);
  addrBox = h("div", {});
  copyBtn = h("button", { type: "button", class: "btn mail-copy-copy", "aria-label": t("portal.mailCopy.copyAgain"),
    title: t("portal.mailCopy.copyAgain"), html: iconSvg("copy", { size: 20 }), onclick: onCopyPress });
  openLink = h("a", { class: "btn mail-copy-open", "aria-label": t("portal.mailCopy.open"), title: t("portal.mailCopy.open"),
    html: iconSvg("mail", { size: 20 }), onclick: () => closePop(false) });
  const x = h("button", { type: "button", class: "icon-btn mail-copy-x", "aria-label": t("portal.close"),
    html: iconSvg("close", { size: 18 }), onclick: () => closePop(true) });
  pop = h("div", { class: "mail-copy-pop", role: "dialog", "aria-labelledby": "mail-copy-note", tabindex: "-1", hidden: true },
    x, note, addrBox, h("div", { class: "mail-copy-row" }, copyBtn, openLink));
  /* The clock's manners, wired once with the pop-up itself: hovering over it pauses the count, leaving
   * resumes it; focus on one of its controls pauses it too — the opening focus, which lands on the pop-up
   * itself, does not, so the clock still runs for a pop-up nobody has taken up. A press inside stops the
   * clock for good; a keyboard press on a control clicks without a pointer, so both events count. */
  pop.addEventListener("pointerenter", () => { clockPauses.add("hover"); syncClock(); });
  pop.addEventListener("pointerleave", () => { clockPauses.delete("hover"); syncClock(); });
  pop.addEventListener("focusin", (e) => { if (e.target !== pop) { clockPauses.add("focus"); syncClock(); } });
  pop.addEventListener("focusout", (e) => {
    if (!e.relatedTarget || !pop.contains(e.relatedTarget)) { clockPauses.delete("focus"); syncClock(); }
  });
  pop.addEventListener("pointerdown", stopClockForGood);
  pop.addEventListener("click", stopClockForGood);
}

/* Draw the pop-up for the copy's outcome: a tick and "copied" only when the copy happened. In the by-hand
 * state the address is a field, so it can be selected and copied; the button offers the copy again under its
 * plain name, not "again" for a copy that never happened. */
function paint(ok) {
  pop.classList.toggle("is-manual", !ok);
  noteIcon.innerHTML = iconSvg(ok ? "check" : "mail", { size: 20 });
  noteText.textContent = t(ok ? "portal.mailCopy.copied" : "portal.mailCopy.manual");
  const copyName = t(ok ? "portal.mailCopy.copyAgain" : "portal.mailCopy.copy");
  copyBtn.setAttribute("aria-label", copyName);
  copyBtn.title = copyName;
  addrBox.replaceChildren(ok
    ? h("p", { class: "mail-copy-addr" }, address)
    : h("input", { class: "mail-copy-addr-input", type: "text", readonly: "", value: address, "aria-label": t("portal.mailCopy.manual") }));
}

async function onCopyPress() {
  const input = addrBox.querySelector("input");
  if (input) {   // the by-hand state: select the field and let the copy command take it from there
    input.focus(); input.select();
    let ok = false;
    try { ok = typeof document.execCommand === "function" && !!document.execCommand("copy"); } catch { /* stays by hand */ }
    if (ok) paint(true);
    return;
  }
  paint(await tryCopy(address));
}

/* Beside the link that was pressed, wholly on screen; on a phone, centred across the width. Above the link
 * when below would run off the foot of the window. */
function place(a) {
  const r = a.getBoundingClientRect();
  pop.style.visibility = "hidden";
  pop.hidden = false;
  const w = pop.offsetWidth, hgt = pop.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, edge = 12, gap = 8;
  const left = vw < 560 ? (vw - w) / 2 : Math.min(Math.max(edge, r.left), Math.max(edge, vw - w - edge));
  let top = r.bottom + gap;
  if (top + hgt > vh - edge) top = Math.max(edge, r.top - gap - hgt);
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
  pop.style.visibility = "";
}

function stopClock() {
  if (dismissTimer) { clearTimeout(dismissTimer); dismissTimer = null; }
}

/* Keep the self-close count in step with where things stand: retired for good once a press inside stops
 * it; paused while any pause holds, banking what is left rather than restarting it; otherwise counting
 * down to a quiet close — no focus is handed back, the reader has simply moved on. */
function syncClock() {
  if (!isOpen() || clockStopped) { stopClock(); return; }
  if (clockPauses.size) {
    if (dismissTimer) { dismissLeft = Math.max(0, dismissEndsAt - Date.now()); stopClock(); }
    return;
  }
  if (!dismissTimer && dismissLeft > 0) {
    dismissEndsAt = Date.now() + dismissLeft;
    dismissTimer = setTimeout(() => { dismissTimer = null; closePop(false); }, dismissLeft);
  }
}

/* A fresh count for a fresh opening: the full six seconds, nothing banked, and no pause but a hidden
 * tab's — a press that opens the pop-up in a background tab shouldn't find it already gone on return. */
function startClock() {
  clockStopped = false;
  clockPauses.clear();
  if (document.hidden) clockPauses.add("hidden");
  dismissLeft = AUTO_DISMISS_MS;
  syncClock();
}

/* A press inside the pop-up is the reader taking it up: the clock stops for good, and from then on the
 * pop-up closes only on purpose — its ×, Escape, or scrolling away. */
function stopClockForGood() {
  if (!isOpen() || clockStopped) return;
  clockStopped = true;
  stopClock();
}

async function open(a) {
  build();
  const mine = ++openSeq;
  opener = a;
  address = addressOf(a);
  openLink.setAttribute("href", a.getAttribute("href"));
  // A link inside an open dialog needs the pop-up in that dialog with it: a modal dialog is drawn above
  // everything outside it, pop-up included.
  const host = a.closest("dialog[open]") || document.body;
  if (pop.parentNode !== host) host.appendChild(pop);
  const ok = await tryCopy(address);
  if (mine !== openSeq) return;   // a later press already replaced this one
  paint(ok);
  place(a);
  openedAt = Date.now();
  startClock();
  if (ok) pop.focus();
  else { const input = addrBox.querySelector("input"); if (input) { input.focus(); input.select(); } }
}

function closePop(focusBack) {
  stopClock();
  clockStopped = false; clockPauses.clear(); dismissLeft = 0;
  if (!isOpen()) return;
  pop.hidden = true;
  if (focusBack && opener && opener.isConnected) opener.focus();
  opener = null;
}

async function onClick(e) {
  if (isOpen() && pop.contains(e.target)) return;   // the pop-up's own controls behave as drawn
  const a = e.target && e.target.closest ? e.target.closest("a") : null;
  if (a && /^mailto:/i.test(a.getAttribute("href") || "")) {
    // A modified press (new tab, new window, save as) opens the mail program, as a link does; so does a press
    // another handler has already claimed.
    if (e.defaultPrevented || e.button > 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    await open(a);
    return;
  }
  if (isOpen() && (!opener || !opener.contains(e.target))) closePop(false);   // a press anywhere else closes it
}

export function wireMailCopy() {
  document.addEventListener("click", onClick);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && isOpen()) closePop(true); });
  /* Focus that lands around the pop-up hasn't left it (the same reasoning as popover.js): a press on the page
   * can land the focus on #main, which stays open below; Tab moving on to other work closes it. */
  document.addEventListener("focusin", (e) => {
    if (!isOpen() || pop.contains(e.target) || e.target === opener) return;
    if (e.target.contains && e.target.contains(pop)) return;
    if (e.target.closest && e.target.closest("dialog")) return;
    closePop(false);
  });
  window.addEventListener("resize", () => closePop(false));
  window.addEventListener("hashchange", () => closePop(false));
  // A tab the reader has switched away from pauses the count; coming back resumes it with what was left.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clockPauses.add("hidden"); else clockPauses.delete("hidden");
    syncClock();
  });
  // The pop-up is fixed where it opened; scrolling moves the link away from it, so it closes — always:
  // no pause holds it and a press inside doesn't save it. A breath of grace first: opening it can itself
  // shift the page (the focus moving, a phone's collapsing address bar).
  window.addEventListener("scroll", () => { if (isOpen() && Date.now() - openedAt > 300) closePop(false); }, { capture: true, passive: true });
}
