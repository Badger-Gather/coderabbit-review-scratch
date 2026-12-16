/* Email links, copy first — the handler, RUN, not read.
 *
 * WHY THIS EXISTS. 12 November 2026: his ruling, from the three-site preview he approved,
 * that a press on an email address copies it and opens a small card (Copy again / Open in
 * mail app) instead of throwing a mail program open uninvited. The failure modes are all
 * quiet ones: a handler that rewrites the href breaks the no-script page underneath it; a
 * note that says "copied" on a denied clipboard teaches members to trust a copy that never
 * happened; a delegation that misses the framed email previews (nlFrame, mlaFrame) leaves
 * the one place members actually press addresses — the email itself — doing the old thing.
 *
 * WHY IT EXECUTES THE SOURCE RATHER THAN GREPPING IT. The section between EMAILCOPY-START
 * and EMAILCOPY-END in repo/assets/js/app.js is lifted whole and run against a small fake
 * DOM, the way p14 and p17 run the code they guard: what is asserted is what the browser
 * would do — the press is prevented, the clipboard is handed the bare address, the card
 * opens, the note follows the clipboard's answer and not the hope, Escape and a press
 * elsewhere close the card and hand the focus back. The two frame writers are asserted as
 * wired, and one case drives a press inside a bound frame document to prove the card
 * answers there too.
 *
 * NO SERVER, NO BROWSER, NO DATABASE — it belongs in the source pass that runs on every
 * change. The browser's part (the card really paints, in the top layer, at two widths) is
 * exercised against the folded preview when the feature was built and recorded in its
 * handoff; this file is the part that must never silently stop being true.
 */

import fs from "node:fs";
import { APP_JS, REPO } from "./where.mjs";
import path from "node:path";

const app = fs.readFileSync(APP_JS, "utf8");
const components = fs.readFileSync(path.join(REPO, "assets", "css", "components.css"), "utf8");
const intranet = fs.readFileSync(path.join(REPO, "assets", "css", "intranet.css"), "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nEmail links, copy first\n${"=".repeat(64)}`);

/* ------------------------------------------------------------------ the fake DOM
   Only what the lifted section touches, with the same semantics where it matters:
   closest() walks the parent chain, focus lands on the document's activeElement, and a
   temp anchor's click() is recorded rather than performed, so Open in mail app can be
   asserted without a mail program. There is no popover here: mailpopIsOpen's class and
   hidden fallback is the path this rig exercises, which is also the path an older
   browser takes. */
class El {
  constructor(tag, doc) {
    this.tagName = String(tag).toUpperCase();
    this.ownerDocument = doc || null;
    this.children = [];
    this.parentNode = null;
    this.className = "";
    this.id = "";
    this.attributes = {};
    this.listeners = {};
    this.style = {};
    this.textContent = "";
    this.innerHTML = "";
    this.hidden = false;
    this.value = "";
    this.readOnly = false;
    this.href = "";
    this.type = "";
    this.offsetWidth = 300;
    this.offsetHeight = 150;
    this._rect = { left: 10, top: 10, right: 110, bottom: 30, width: 100, height: 20 };
    this.selected = false;
    const self = this;
    const set = () => new Set(self.className.split(/\s+/).filter(Boolean));
    this.classList = {
      add: (c) => { const s = set(); s.add(c); self.className = [...s].join(" "); },
      remove: (c) => { const s = set(); s.delete(c); self.className = [...s].join(" "); },
      contains: (c) => set().has(c),
      toggle: (c) => { const s = set(); s.has(c) ? s.delete(c) : s.add(c); self.className = [...s].join(" "); },
    };
  }
  setAttribute(k, v) {
    this.attributes[k] = String(v);
    if (k === "id") this.id = String(v);
    if (k === "class") this.className = String(v);
  }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  removeChild(c) {
    const i = this.children.indexOf(c);
    if (i >= 0) this.children.splice(i, 1);
    c.parentNode = null;
    return c;
  }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  dispatch(type, ev) { (this.listeners[type] || []).slice().forEach((fn) => fn(ev)); }
  closest(sel) {
    let n = this;
    while (n) {
      if (sel === "a" && n.tagName === "A") return n;
      if (sel === "#mailpop" && n.id === "mailpop") return n;
      n = n.parentNode;
    }
    return null;
  }
  getBoundingClientRect() { return this._rect; }
  focus() { if (this.ownerDocument) this.ownerDocument.activeElement = this; }
  select() { this.selected = true; }
  matches() { return false; }
  click() {
    /* An activation bubbles, in the browser and therefore here: the temporary anchor
       mailpopOpenMail() clicks reaches the document listener it was built under, which
       is exactly the re-interception the MAILPOP.opening flag exists to refuse. */
    if (this.ownerDocument) this.ownerDocument.clickLog.push(this.href || "");
    const ev = { target: this, button: 0, defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; } };
    this.lastClickEvent = ev;
    this.dispatch("click", ev);
    if (this.ownerDocument) this.ownerDocument.dispatch("click", ev);
  }
  contains(other) {
    let n = other;
    while (n) { if (n === this) return true; n = n.parentNode; }
    return false;
  }
}
class Doc {
  constructor() {
    this.listeners = {};
    this.clickLog = [];
    this.execLog = [];
    this.execResult = true;
    this.activeElement = null;
    this.body = new El("body", this);
  }
  createElement(tag) { return new El(tag, this); }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  dispatch(type, ev) { (this.listeners[type] || []).slice().forEach((fn) => fn(ev)); }
  execCommand(cmd) { this.execLog.push(cmd); return this.execResult; }
  contains(node) { return this.body.contains(node); }
}
const winStub = () => ({
  innerWidth: 1280, innerHeight: 900, listeners: {},
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
});
const tick = () => new Promise((r) => setTimeout(r, 0));
/* The countdown runs on setTimeout and Date.now, both looked up as globals when they
   fire — so a scenario can swap in a hand-wound clock, open the card, and wind time
   forward in exact steps. Nothing inside a wound-clock scenario may await tick():
   promises are flushed as bare microtasks instead. */
function fakeClock() {
  const realST = globalThis.setTimeout, realCT = globalThis.clearTimeout, realNow = Date.now;
  let now = 1000000;
  let seq = 1;
  const timers = new Map();
  globalThis.setTimeout = (fn, ms) => { const id = seq++; timers.set(id, { fn, at: now + (ms || 0) }); return id; };
  globalThis.clearTimeout = (id) => { timers.delete(id); };
  Date.now = () => now;
  return {
    advance(ms) {
      const until = now + ms;
      for (;;) {
        let next = null;
        for (const [id, t] of timers) if (t.at <= until && (!next || t.at < next.t.at)) next = { id, t };
        if (!next) break;
        now = next.t.at;
        timers.delete(next.id);
        next.t.fn();
      }
      now = until;
    },
    restore() { globalThis.setTimeout = realST; globalThis.clearTimeout = realCT; Date.now = realNow; },
  };
}
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };
const fireWin = (M, type) => (M.win.listeners[type] || []).slice().forEach((fn) => fn({}));
const clickEv = (target, extra = {}) => Object.assign({
  target, button: 0, defaultPrevented: false,
  preventDefault() { this.defaultPrevented = true; },
}, extra);
const mailLink = (doc, href) => {
  const a = doc.createElement("a");
  a.setAttribute("href", href);
  doc.body.appendChild(a);
  return a;
};

/* ------------------------------------------------------------------ the lift */
const start = app.indexOf("/* EMAILCOPY-START */");
const end = app.indexOf("/* EMAILCOPY-END */");
check("the email-copy section is marked out in app.js", start >= 0 && end > start,
  `start ${start}, end ${end}`);
const section = start >= 0 && end > start ? app.slice(start, end) : "";

function build(navigatorStub, doc) {
  const win = winStub();
  const fn = new Function("document", "window", "navigator", "edt", "icon",
    section + "\nreturn { mailAddrOf, mailpopShow, mailpopClose, mailpopIsOpen, emailCopyLinks, emailCopyBindFrame, MAILPOP, win: window };");
  return fn(doc, win, navigatorStub, (k, d) => d, () => "<svg></svg>");
}

/* ------------------------------------------------------------------ static wiring */
check("boot installs the delegation beside the fragment jumps",
  /bareFragmentJumps\(\);\s*\n\s*emailCopyLinks\(\);/.test(app));
check("both framed email previews hand their frame to the binder",
  (app.match(/emailCopyBindFrame\(f\);/g) || []).length === 2,
  `found ${(app.match(/emailCopyBindFrame\(f\);/g) || []).length}`);
check("the card has its skin in components.css", /\.mailpop\s*\{/.test(components));
check("the two buttons are the copy and mail icons, one size in one row",
  /copyBtn\.innerHTML = icon\("i-copy"\)/.test(section) &&
  /openBtn\.innerHTML = icon\("i-mail"\)/.test(section) &&
  /\.mailpop-copy, \.mailpop-open \{/.test(components));
check("the card's untouched allowance is pinned at six seconds",
  /var MAILPOP_CLOSE_MS = 6000;/.test(section));
check("the card never prints", /\.mailpop\{display:none !important\}/.test(intranet.replace(/\s+/g, " ")) ||
  intranet.includes(".popup-ov,.mailpop{display:none !important}"));

/* ------------------------------------------------------------------ scenario A: the clipboard answers */
{
  const doc = new Doc();
  const calls = [];
  const nav = { clipboard: { writeText: (t) => { calls.push(t); return Promise.resolve(); } } };
  const M = build(nav, doc);
  M.emailCopyLinks();

  check("the address is lifted out of the href, query and escapes and all",
    M.mailAddrOf("mailto:emily.au@badgersupports.org") === "emily.au@badgersupports.org" &&
    M.mailAddrOf("mailto:a@b.org?subject=Hi%20there") === "a@b.org" &&
    M.mailAddrOf("MAILTO:a%40b.org") === "a@b.org" &&
    M.mailAddrOf("https://example.org") === "");

  const a = mailLink(doc, "mailto:emily.au@badgersupports.org?subject=Hello");
  const ev = clickEv(a);
  doc.dispatch("click", ev);
  await tick();
  check("a plain press is intercepted, not followed", ev.defaultPrevented === true);
  check("the clipboard is handed the bare address, once",
    calls.length === 1 && calls[0] === "emily.au@badgersupports.org", JSON.stringify(calls));
  check("the href itself is never rewritten",
    a.getAttribute("href") === "mailto:emily.au@badgersupports.org?subject=Hello");
  const P = M.MAILPOP;
  check("the card opens as a dialog, addressed by its note",
    !!P.el && M.mailpopIsOpen() && P.el.getAttribute("role") === "dialog" &&
    P.el.getAttribute("aria-labelledby") === "mailpop-note");
  check("the card carries the approved words",
    P.noteText.textContent === "Email address copied" &&
    P.copyBtn.getAttribute("aria-label") === "Copy again" && P.copyBtn.title === "Copy again" &&
    P.openBtn.getAttribute("aria-label") === "Open in mail app" && P.openBtn.title === "Open in mail app" &&
    P.copyBtn.textContent === "" && P.openBtn.textContent === "" &&
    P.addrEl.value === "emily.au@badgersupports.org" &&
    P.live.textContent === "Email address copied",
    `note reads "${P.noteText.textContent}"`);
  check("opening the card moves the focus into it", doc.activeElement === P.copyBtn);
  check("the card is placed in pixels, not left at the sheet's centre",
    /px$/.test(P.el.style.left || "") && /px$/.test(P.el.style.top || ""));

  P.copyBtn.dispatch("click", { target: P.copyBtn, button: 0 });
  await tick();
  check("Copy again copies again", calls.length === 2 && calls[1] === "emily.au@badgersupports.org");

  P.openBtn.dispatch("click", { target: P.openBtn, button: 0 });
  await tick();
  check("Open in mail app activates the ORIGINAL href, query string and all",
    doc.clickLog.includes("mailto:emily.au@badgersupports.org?subject=Hello"),
    JSON.stringify(doc.clickLog));
  check("…and that activation is not re-intercepted by the delegation it bubbles through",
    calls.length === 2, `clipboard calls grew to ${calls.length}`);
  check("…and the card closes behind it", !M.mailpopIsOpen());
  check("closing hands the focus back to the link", doc.activeElement === a);

  doc.dispatch("click", clickEv(a));
  await tick();
  doc.dispatch("keydown", { key: "Escape", defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } });
  check("Escape closes the card", !M.mailpopIsOpen());

  doc.dispatch("click", clickEv(a));
  await tick();
  const elsewhere = doc.createElement("div");
  doc.body.appendChild(elsewhere);
  doc.dispatch("click", clickEv(elsewhere));
  check("a press anywhere else closes the card", !M.mailpopIsOpen());

  doc.dispatch("click", clickEv(a));
  await tick();
  check("the card reopens after a click away", M.mailpopIsOpen());
  M.mailpopClose();

  const before = calls.length;
  const evMod = clickEv(a, { ctrlKey: true });
  doc.dispatch("click", evMod);
  const evMid = clickEv(a, { button: 1 });
  doc.dispatch("click", evMid);
  await tick();
  check("a modified or middle press is the member's own business",
    !evMod.defaultPrevented && !evMid.defaultPrevented && calls.length === before && !M.mailpopIsOpen());

  const web = mailLink(doc, "https://example.org");
  const evWeb = clickEv(web);
  doc.dispatch("click", evWeb);
  check("an ordinary web link is untouched", !evWeb.defaultPrevented && !M.mailpopIsOpen());

  doc.body.classList.add("el-editing");
  const evEdit = clickEv(a);
  doc.dispatch("click", evEdit);
  doc.body.classList.remove("el-editing");
  await tick();
  check("in edit mode a press on a link belongs to the editor",
    !evEdit.defaultPrevented && !M.mailpopIsOpen());
}

/* ------------------------------------------- scenario B: the clipboard refuses, the legacy path answers */
for (const [label, nav] of [
  ["the clipboard refuses", { clipboard: { writeText: () => Promise.reject(new Error("denied")) } }],
  ["there is no clipboard API", {}],
]) {
  const doc = new Doc();
  doc.execResult = true;
  const M = build(nav, doc);
  M.emailCopyLinks();
  const a = mailLink(doc, "mailto:directors@badgersupports.org");
  doc.dispatch("click", clickEv(a));
  await tick();
  check(`when ${label}, a successful legacy copy still earns the copied note`,
    M.MAILPOP.noteText.textContent === "Email address copied" && doc.execLog.includes("copy"),
    `note reads "${M.MAILPOP.noteText.textContent}", exec ${JSON.stringify(doc.execLog)}`);
  M.mailpopClose();
}

/* ------------------------------------------- scenario C: no copy happens at all — the note must not claim one */
{
  const doc = new Doc();
  doc.execResult = false;
  const nav = { clipboard: { writeText: () => Promise.reject(new Error("denied")) } };
  const M = build(nav, doc);
  M.emailCopyLinks();
  const a = mailLink(doc, "mailto:directors@badgersupports.org");
  doc.dispatch("click", clickEv(a));
  await tick();
  const P = M.MAILPOP;
  check("a failed copy opens the card anyway, with the truthful note",
    M.mailpopIsOpen() && P.noteText.textContent === "Copy the email address" &&
    P.live.textContent === "Copy the email address",
    `note reads "${P.noteText.textContent}"`);
  check("…the tick is hidden and the address is left selected to copy by hand",
    P.check.style.display === "none" && P.addrEl.selected === true &&
    P.addrEl.value === "directors@badgersupports.org");
  M.mailpopClose();
}

/* ------------------------------------------- scenario D: a press inside a framed email preview */
{
  const doc = new Doc();
  const calls = [];
  const nav = { clipboard: { writeText: (t) => { calls.push(t); return Promise.resolve(); } } };
  const M = build(nav, doc);
  M.emailCopyLinks();
  const frameDoc = new Doc();
  const frame = new El("iframe", doc);
  frame.contentDocument = frameDoc;
  doc.body.appendChild(frame);
  M.emailCopyBindFrame(frame);
  frame.dispatch("load", {});
  const a = mailLink(frameDoc, "mailto:nicholas@badgersupports.org");
  const ev = clickEv(a);
  frameDoc.dispatch("click", ev);
  await tick();
  check("a press on an address inside a framed preview is intercepted there",
    ev.defaultPrevented === true && calls.length === 1 && calls[0] === "nicholas@badgersupports.org" &&
    M.mailpopIsOpen() && M.MAILPOP.addrEl.value === "nicholas@badgersupports.org",
    `calls ${JSON.stringify(calls)}, note "${M.MAILPOP.noteText.textContent}"`);
  frameDoc.dispatch("keydown", { key: "Escape", defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } });
  check("Escape inside the frame closes the card too", !M.mailpopIsOpen());
}

/* --------------------------- scenario E: the card dismisses itself, on his terms
   His ruling, later on 12 November 2026: the card goes away on its own once it has had
   time to be read — six seconds untouched — but a hover or keyboard focus inside it
   pauses the clock with the time left kept, a press inside it stops the clock for good,
   and scrolling it or its link out of sight closes it at once, regardless of any of
   that. A hidden tab spends nothing. Each case below winds the fake clock by hand. */
{
  const clock = fakeClock();
  const nav = () => ({ clipboard: { writeText: () => Promise.resolve() } });
  try {
    /* untouched: the full six seconds, neither a moment less nor more */
    {
      const doc = new Doc();
      const M = build(nav(), doc);
      M.emailCopyLinks();
      const a = mailLink(doc, "mailto:emily.au@badgersupports.org");
      doc.dispatch("click", clickEv(a));
      await flush();
      const P = M.MAILPOP;
      check("the opened card starts with the full six seconds banked",
        M.mailpopIsOpen() && P.autoLeft === 6000, `autoLeft ${P.autoLeft}`);
      clock.advance(5999);
      check("untouched, the card is still up a moment before six seconds", M.mailpopIsOpen());
      clock.advance(1);
      check("untouched, the card closes itself at six seconds", !M.mailpopIsOpen());
    }
    /* hover: the clock pauses, and the time left is the time kept */
    {
      const doc = new Doc();
      const M = build(nav(), doc);
      M.emailCopyLinks();
      const a = mailLink(doc, "mailto:emily.au@badgersupports.org");
      doc.dispatch("click", clickEv(a));
      await flush();
      const P = M.MAILPOP;
      clock.advance(2000);
      P.el.dispatch("pointerenter", {});
      clock.advance(10000);
      check("hovering the card holds it open long past six seconds", M.mailpopIsOpen());
      P.el.dispatch("pointerleave", {});
      clock.advance(3999);
      check("the hover spent nothing: four banked seconds remain after it", M.mailpopIsOpen());
      clock.advance(1);
      check("…and the card closes when the banked time runs out", !M.mailpopIsOpen());
    }
    /* focus: the member's own focus pauses; the focus the card places on opening does not */
    {
      const doc = new Doc();
      const M = build(nav(), doc);
      M.emailCopyLinks();
      const a = mailLink(doc, "mailto:emily.au@badgersupports.org");
      doc.dispatch("click", clickEv(a));
      await flush();
      const P = M.MAILPOP;
      P.el.dispatch("focusin", { target: P.copyBtn });
      clock.advance(6000);
      check("the focus the card itself places on opening does not defeat the six seconds",
        !M.mailpopIsOpen());
      doc.dispatch("click", clickEv(a));
      await flush();
      P.el.dispatch("focusin", { target: P.openBtn });
      clock.advance(10000);
      check("keyboard focus the member moves inside the card pauses the clock", M.mailpopIsOpen());
      P.el.dispatch("focusout", { relatedTarget: null });
      clock.advance(5999);
      check("focus leaving hands the clock back, unspent", M.mailpopIsOpen());
      clock.advance(1);
      check("…and it closes six seconds after the focus left", !M.mailpopIsOpen());
    }
    /* a press inside: the clock stops for good; Escape still answers */
    {
      const doc = new Doc();
      const M = build(nav(), doc);
      M.emailCopyLinks();
      const a = mailLink(doc, "mailto:emily.au@badgersupports.org");
      doc.dispatch("click", clickEv(a));
      await flush();
      const P = M.MAILPOP;
      P.el.dispatch("click", { target: P.addrEl, button: 0 });
      check("a press inside the card marks it engaged", P.engaged === true);
      clock.advance(60000);
      check("engaged, the card is still up a minute later", M.mailpopIsOpen());
      doc.dispatch("keydown", { key: "Escape", defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } });
      check("Escape still closes an engaged card at once", !M.mailpopIsOpen());
    }
    /* Copy again is a press inside like any other: it copies, and the card stays */
    {
      const doc = new Doc();
      const calls = [];
      const M = build({ clipboard: { writeText: (t) => { calls.push(t); return Promise.resolve(); } } }, doc);
      M.emailCopyLinks();
      const a = mailLink(doc, "mailto:emily.au@badgersupports.org");
      doc.dispatch("click", clickEv(a));
      await flush();
      const P = M.MAILPOP;
      P.copyBtn.dispatch("click", { target: P.copyBtn, button: 0 });
      await flush();
      /* In the browser the button's press bubbles to the card's own listener; this rig
         does not bubble, so the same press is handed to the card directly. */
      P.el.dispatch("click", { target: P.copyBtn, button: 0 });
      clock.advance(60000);
      check("Copy again copies again and the card stays up",
        calls.length === 2 && M.mailpopIsOpen(), `calls ${calls.length}`);
      M.mailpopClose();
    }
    /* scrolled out of sight: gone at once, engaged or not */
    {
      const doc = new Doc();
      const M = build(nav(), doc);
      M.emailCopyLinks();
      const a = mailLink(doc, "mailto:emily.au@badgersupports.org");
      doc.dispatch("click", clickEv(a));
      await flush();
      fireWin(M, "scroll");
      check("a scroll that leaves both in view changes nothing", M.mailpopIsOpen());
      M.MAILPOP.el.dispatch("click", { target: M.MAILPOP.addrEl, button: 0 });
      a._rect = { left: 10, top: -500, right: 110, bottom: -480, width: 100, height: 20 };
      fireWin(M, "scroll");
      check("scrolled out of sight, the card closes even after a press inside", !M.mailpopIsOpen());
      const b = mailLink(doc, "mailto:directors@badgersupports.org");
      doc.dispatch("click", clickEv(b));
      await flush();
      b._rect = { left: 10, top: -500, right: 110, bottom: -480, width: 100, height: 20 };
      fireWin(M, "scroll");
      check("…and an untouched card scrolled out of sight closes the same way", !M.mailpopIsOpen());
    }
    /* a hidden tab spends nothing */
    {
      const doc = new Doc();
      const M = build(nav(), doc);
      M.emailCopyLinks();
      const a = mailLink(doc, "mailto:emily.au@badgersupports.org");
      doc.dispatch("click", clickEv(a));
      await flush();
      doc.hidden = true;
      doc.dispatch("visibilitychange", {});
      clock.advance(10000);
      check("while the tab is hidden the countdown does not run", M.mailpopIsOpen());
      doc.hidden = false;
      doc.dispatch("visibilitychange", {});
      clock.advance(6000);
      check("the clock resumes when the tab is seen again", !M.mailpopIsOpen());
    }
    /* the × closes at once, with the clock still full */
    {
      const doc = new Doc();
      const M = build(nav(), doc);
      M.emailCopyLinks();
      const a = mailLink(doc, "mailto:emily.au@badgersupports.org");
      doc.dispatch("click", clickEv(a));
      await flush();
      const x = M.MAILPOP.el.children[0];
      x.dispatch("click", { target: x, button: 0 });
      check("the × still closes the card instantly", !M.mailpopIsOpen());
    }
  } finally {
    clock.restore();
  }
}

console.log(`\n${pass} passed, ${fail} failed\n`);
