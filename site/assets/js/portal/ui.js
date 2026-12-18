/* Shared portal building blocks: page scaffolding, status badges, dates, tables, confirmations and
 * error display. Every visible word comes from t()/md() so it stays editable. */

import { h, clear, openDialog, closeDialog, announce } from "../lib/dom.js";
import { call } from "../lib/api.js";
import { t, md, errorText, statusLabel, reasonText, applyImage, midSentence } from "../lib/content.js";
import { formatLocal, formatLocalShort, formatLocalDay, formatLocalBrief, formatDay, PROGRAM_TZ } from "/shared/time.mjs";
import { iconSvg } from "/shared/icons.mjs";
import { sessionWhen, sessionEnd } from "/shared/forms.mjs";
import { stageLogo } from "../lib/logo-motion.js";
import { errorPopup } from "../lib/error-popup.js";
import { popover } from "./popover.js";
import { wave } from "../lib/waves.js";

export const main = () => document.getElementById("main");

/* Drawing pages without a blank screen. The router calls arrive() when someone goes to a page: the page
 * they are leaving stays on screen (inert, marked busy, faintly dimmed if it takes a moment) until the new one is
 * ready, and the first page() after that is the new page. Its heading takes focus, and the scroll goes back to where
 * it was (Back and Forward) or to the top. A later page() for the same page (after saving something)
 * keeps the scroll and the focus where they are.
 *
 * A move within the same page — another of its views, a filter, the next email template — is `quiet` (the owner, 16
 * October 2026: "when I click on next to view the tempaltes, the entire page refreshes, I lose my place … try and
 * reduce this motion across the portal"): nothing dims, no skeleton, no fade, the page keeps its height while it is
 * redrawn so the scroll stays exactly where it was, and the control that was pressed keeps the focus. */
const arrival = { pending: false, scrollY: 0, quiet: false, focus: null, live: false };
let slowTimer = null;

export function arrive({ scrollY = 0, quiet = false, live = false } = {}) {
  arrival.pending = true;
  arrival.scrollY = scrollY;
  arrival.quiet = quiet || live;
  arrival.live = live;
  arrival.focus = quiet ? focusKey(document.activeElement) : null;
}

/* A page drawing itself again because its records changed (app.js › live), with nobody in the middle of anything on it:
 * quieter still than a quiet move. The focus stays wherever it is (outside the page, or its heading) and the scroll stays
 * put. When the redraw doesn't happen after all, cancelArrival() so the next page() is an ordinary one. */
export function cancelArrival() { arrival.pending = false; arrival.live = false; }

/* How to find the pressed control again in the redrawn page: its id, its data-focus-key, or the address it goes to. */
const attr = (v) => String(v).replace(/["\\]/g, "\\$&");
function focusKey(el) {
  if (!el || el === document.body || !main().contains(el)) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  if (el.dataset && el.dataset.focusKey) return `[data-focus-key="${attr(el.dataset.focusKey)}"]`;
  const href = el.getAttribute && el.getAttribute("href");
  return href ? `a[href="${attr(href)}"]` : null;
}

/* Where the focus was when the page went still for loading (loading() › inert takes the focus away), so a page drawn
 * again over itself gives it back: to the same control if the new page has it, else to the heading. */
let heldFocus = null;

/* While a quiet move redraws, the page keeps the height it had, so the scroll has somewhere to stay. */
let heightHold = null;
function holdHeight(el) {
  clearTimeout(heightHold);
  el.style.minHeight = `${el.offsetHeight}px`;
  heightHold = setTimeout(() => { el.style.minHeight = ""; }, 1500);
}

export function page(title, ...children) {
  const el = main();
  const fresh = arrival.pending;
  const quiet = fresh && arrival.quiet;
  const live = fresh && arrival.live;
  arrival.pending = false;
  arrival.live = false;
  const held = heldFocus;
  const hadFocus = el.contains(document.activeElement) && document.activeElement !== el;
  const onHeading = document.activeElement && document.activeElement.id === "page-title";
  if (quiet) holdHeight(el);
  else if (fresh) { clearTimeout(heightHold); el.style.minHeight = ""; }
  done(el);
  clear(el);
  // The section's mark before the title, on the band (startBand below); shell.js › markChrome chose the icon.
  const mark = document.body.dataset.sectionIcon;
  const heading = h("h1", { tabindex: "-1", id: "page-title" },
    mark ? h("span", { class: "page-mark", "aria-hidden": "true", html: iconSvg(mark, { size: 26, strokeWidth: 2 }) }) : null, title);
  el.appendChild(heading);
  for (const c of children.flat()) if (c) el.appendChild(c);
  document.title = `${title} · ${t("portal.meta.title")}`;
  if (live) {
    el.classList.remove("page-enter");
    if (onHeading) heading.focus({ preventScroll: true });
    window.scrollTo({ top: arrival.scrollY || 0, behavior: "instant" });
  } else if (quiet) {
    el.classList.remove("page-enter");
    const again = arrival.focus && el.querySelector(arrival.focus);
    (again && !again.disabled ? again : heading).focus({ preventScroll: true });
    window.scrollTo({ top: arrival.scrollY || 0, behavior: "instant" });
  } else if (fresh) {
    el.classList.remove("page-enter");
    void el.offsetWidth;   // restart the fade for this page
    el.classList.add("page-enter");
    heading.focus({ preventScroll: true });
    window.scrollTo({ top: arrival.scrollY || 0, behavior: "instant" });
  } else if (hadFocus && !el.contains(document.activeElement)) {
    heading.focus({ preventScroll: true });
  } else if (held && (!document.activeElement || document.activeElement === document.body)) {
    const again = held.key && el.querySelector(held.key);
    (again && !again.disabled ? again : heading).focus({ preventScroll: true });
  }
  document.dispatchEvent(new CustomEvent("spill:page", { detail: { fresh, quiet, live } }));
  fitBand();
  return el;
}

/* The coloured band across the top of every page (the owner, 16 October 2026: "some of the waves and more color of pop
 * to appear in the portal as well … without disturbing functiaonlity or readaiblity"): the section's colour, pale, from
 * under the header to a set space (--band-pad) below the page's heading, and the announcement pop-ups' wave along its
 * lower edge, in the room portal.css leaves under the heading. It is drawn behind everything and only decorates. */
let bandWatch = null;
export function startBand() {
  const band = document.getElementById("portal-band");
  if (!band || bandWatch) return;
  band.appendChild(wave("portal-wave"));
  let resizeFrame = null;
  bandWatch = new ResizeObserver(() => {
    if (resizeFrame !== null) return;
    resizeFrame = requestAnimationFrame(() => { resizeFrame = null; fitBand(); });
  });
  bandWatch.observe(document.body);
  if (document.fonts) document.fonts.ready.then(() => fitBand());   // the title's own font can change its height
  fitBand();
}
const watched = new WeakSet();
export function fitBand() {
  const band = document.getElementById("portal-band");
  if (!band) return;
  const head = document.querySelector("#main > .title-row, #main > h1");
  // A page's views straight under its title share the band (menus.js › tabsMore): it ends under them instead.
  const next = head && head.nextElementSibling;
  const last = next && next.matches(".view-tabs") ? next : head;
  for (const el of [head, last]) if (el && bandWatch && !watched.has(el)) { watched.add(el); bandWatch.observe(el); }
  // Laid-out positions, not drawn ones, so nothing a page does as it arrives (#main.page-enter) can move the band.
  const top = pageTop(band);
  const pad = parseFloat(getComputedStyle(document.body).getPropertyValue("--band-pad")) || 18;
  const foot = last ? pageTop(last) + last.offsetHeight + pad : top + 56;
  band.style.setProperty("--band-h", `${Math.max(56, Math.round(foot - top))}px`);
}
function pageTop(el) { let y = 0; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; }

/* Icon buttons at the far end of the page's heading (the owner, 11 October 2026: "Override should actually be a
 * settings icon"). Call after page(). */
export function titleTools(...els) {
  const heading = document.getElementById("page-title");
  const list = els.flat().filter(Boolean);
  if (!heading || !list.length) return;
  const focused = document.activeElement === heading;
  const row = h("div", { class: "title-row" });
  heading.replaceWith(row);
  row.append(heading, h("div", { class: "title-tools" }, list));
  if (focused) heading.focus({ preventScroll: true });
  fitBand();
}

/* The shape of a page while it loads, drawn the way the page itself is drawn: a heading, a lead line,
 * then task cards at the task card's own size (work-ui.js > taskCard). The sign-in page is a narrow
 * centred column instead, and the router says which of the two is coming (setSkeletonKind below). */
const skBar = (cls) => h("div", { class: `sk ${cls}`, "data-keep": "" });
const skeletonPage = () => h("div", { class: "page-skeleton", "aria-hidden": "true" },
  skBar("sk-title"), skBar("sk-line"),
  [0, 1, 2].map(() => h("div", { class: "sk-task", "data-keep": "" },
    skBar("sk-dot"),
    h("div", { class: "sk-main", "data-keep": "" }, skBar("sk-t"), skBar("sk-m")),
    skBar("sk-btn"))));
const skeletonSignin = () => h("div", { class: "page-skeleton is-signin", "aria-hidden": "true" },
  skBar("sk-pill-c"),
  h("div", { class: "sk-panel", "data-keep": "" }, skBar("sk-hero"), skBar("sk-head"), skBar("sk-txt"), skBar("sk-txt2"), skBar("sk-bigbtn")),
  h("div", { class: "sk-panel", "data-keep": "" }, skBar("sk-head-l"), skBar("sk-txt-l"), skBar("sk-txt-l"), skBar("sk-btn-l")));
let skeletonKind = "page";
export function setSkeletonKind(kind) { skeletonKind = kind === "signin" ? "signin" : "page"; }
const skeleton = () => (skeletonKind === "signin" ? skeletonSignin() : skeletonPage());

/* Going to another page (the owner, 11 October 2026: "implement skeleton loading or some sort of transition animation
 * when you are flipping in between pages"): the page being left stays for SKELETON_AFTER_MS, so most pages replace it
 * directly, then the new page's skeleton takes its place until it arrives, and it comes up from faint, never from blank
 * (the owner, 16 October 2026: "better transitions … right now the entire page goes blank"). A quiet move never shows
 * a skeleton. */
const SKELETON_AFTER_MS = 700;
let skeletonTimer = null;

/* The page is on its way: keep what is there, show progress, and say so if it takes a while. */
export function loading() {
  const el = main();
  clearTimeout(slowTimer);
  clearTimeout(skeletonTimer);
  document.body.classList.add("is-loading");
  const status = document.getElementById("load-status");
  if (status) status.textContent = t("portal.loading");
  el.setAttribute("aria-busy", "true");
  el.toggleAttribute("data-quiet", arrival.pending && arrival.quiet);
  if (!el.childElementCount) el.appendChild(skeleton());
  else {
    const a = document.activeElement;
    if (a && a !== el && el.contains(a)) heldFocus = { key: focusKey(a) };
    el.inert = true;
    if (arrival.pending && !arrival.quiet) {
      skeletonTimer = setTimeout(() => {
        if (el.getAttribute("aria-busy") !== "true" || !arrival.pending) return;
        clear(el);
        el.appendChild(skeleton());
      }, SKELETON_AFTER_MS);
    }
  }
  slowTimer = setTimeout(() => {
    if (el.getAttribute("aria-busy") !== "true") return;
    const bar = document.getElementById("load-status");
    if (bar) bar.textContent = t("portal.loadingSlow");
    announce(t("portal.loadingSlow"));
  }, 6000);
}

export function done(el = main()) {
  heldFocus = null;
  clearTimeout(slowTimer);
  clearTimeout(skeletonTimer);
  document.body.classList.remove("is-loading");
  el.removeAttribute("aria-busy");
  el.removeAttribute("data-quiet");
  el.inert = false;
  const bar = document.getElementById("load-status");
  if (bar) bar.textContent = "";
}

/* The detail a refusal carries with it — the scenario a load stopped at, the
 * questions a form check marked, the error's own message — named here, in the
 * one box every error goes through, so the pop-up says which item failed
 * instead of the summary sentence alone (Nicholas, 25 November 2026). Only
 * what the server sent is shown; nothing is invented for a refusal that
 * carries no detail. */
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

export function errorBox(err) {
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

/* Supporters who can't be offered a SPILL: the server names each one and the reason (`ineligible`), and
 * says which step refused (`step`), so the message can say what puts it right and what to do next. */
const INELIGIBLE = ["fictional", "access", "role", "activation", "year", "unavailable", "away", "history", "forms_coverage", "forms_resource", "topic", "cap", "cap_month", "cap_sensitive"];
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

/* A refusal for want of a permission names the area it guards (the router sends `needs`), so the
 * person can say exactly what they were missing: the site's own short name for that place
 * (portal.denied.area.<cap>) where one exists, the permission's full name where it does not. */
function neededText(err) {
  const needs = err && err.code === "perm.denied" && err.body && Array.isArray(err.body.needs) ? err.body.needs : [];
  if (!needs.length) return "";
  const area = t(`portal.denied.area.${needs[0]}`) || t(`ops.perm.cap.${needs[0]}`);
  return area ? t("portal.denied.needs", { area }) : t("portal.denied.plain");
}


/* An error from an action, shown in the pop-up (17 November 2026) instead of a box at the top of
 * the page or in a corner of it, where it scrolled away unseen. The words are errorBox's, unchanged;
 * `where` is still accepted from the many places that pass the corner they used to draw in, and the
 * box is still returned for any that hold onto it. One exception: a `where` inside an open dialog —
 * the wizards' own problem area, where a refusal's recovery actions sit — is already in front of
 * the person and cannot scroll away, so the error still draws there, as it did before the pop-up. */
export function showError(err, where) {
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

/* A page that cannot be shown (access denied, page not found): the heading in the plain head
 * inside the band, then one centred group on the cream — the site's wave dividers bracketing a
 * card that holds the empty-state medallion, the words, and the ways back (Back filled, Back to
 * Today outlined). No letterhead. */
function statePage(heading, glyph, lines) {
  const back = h("button", { type: "button", class: "btn btn-primary" }, t("portal.back"));
  back.addEventListener("click", () => history.back());
  const el = page(heading,
    h("div", { class: "state-block" },
      h("hr", { "aria-hidden": "true" }),
      h("section", { class: "card state-card" },
        h("span", { class: "empty-note-mark state-mark", "aria-hidden": "true", html: iconSvg(glyph, { size: 32, strokeWidth: 2 }) }),
        h("div", { class: "state-words" }, ...lines),
        h("div", { class: "btn-row state-actions" }, back,
          h("a", { class: "btn btn-secondary", href: "#/" }, t("portal.failed.today")))),
      h("hr", { "aria-hidden": "true" })));
  const title = el.querySelector("#page-title");
  if (title) title.classList.add("plain-head");
  fitBand();
  return el;
}

/* A page this person's role doesn't include (a link from elsewhere, an old bookmark): say so plainly and
 * offer the way back. The server refuses the same things whatever is on screen. */
export function denied(err = null) {
  const need = neededText(err);
  return statePage(t("portal.denied.heading"), "lock", [
    h("p", {}, need || t("portal.denied.plain")),
    h("p", {}, t("portal.denied.contact")),
  ]);
}

/* No page at this address (a mistyped link, an old bookmark to a page that moved): the same state
 * treatment as access denied, with the signpost in the medallion. */
export function notFound() {
  return statePage(t("portal.notfound.heading"), "compass", [
    h("p", {}, t("portal.notfound.body")),
  ]);
}

/* A file made in the page (a CSV), saved by the browser as `filename`. */
export function downloadText(filename, text, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h("a", { href: url, download: filename, hidden: true });
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}

// The round badge on a .sticker note (base.css). Decorative: the words beside it say what it is.
export const stickerIcon = (key) => h("span", { class: "sticker-i", "aria-hidden": "true", html: iconSvg(key, { size: 18, strokeWidth: 2.2 }) });

/* Where switching who the portal is seen as lands, named once for both switches: starting a
 * view lands on Today ("/", today.js — the page the member themselves opens first, where the
 * testing tools' act-as lands too), and Back to My Admin Account lands on the Directory
 * ("/directory", people.js), where the Admin started from; app.js › exitViewAs takes its
 * landing from here. This portal has no "/dashboard" page: the first view-as build sent both
 * switches there, and each opened on the not-found page (the owner, 12 November 2026). */
export const VIEW_AS_LANDING = "/";
export const VIEW_AS_RETURN = "/directory";

/* View as (Admins only): start a read-only view of the portal as this person, then reload the
 * portal so every page is drawn as theirs. The server refuses anyone who is not an Admin; pages
 * draw this only for them. The worded button is the form everywhere; the Directory's cards ask
 * for { icon: true } — an eye in the card's corner, named by the same words (aria-label and
 * title), so the action reads the same to a screen reader and in the text editor. */
export function viewAsButton(ctx, personId, { icon = false } = {}) {
  const label = t("portal.viewas.button");
  const btn = icon
    ? h("button", { type: "button", class: "icon-btn viewas-icon", "aria-label": label, title: label },
      h("span", { class: "i", "aria-hidden": "true", html: iconSvg("eye", { size: 20, strokeWidth: 2 }) }))
    : h("button", { type: "button", class: "btn btn-secondary btn-small" }, label);
  btn.addEventListener("click", async () => {
    try {
      await call("admin.viewas.start", { personId });
      ctx.me = null;
      ctx.navigate(VIEW_AS_LANDING);
    } catch (e) { showError(e, main()); }
  });
  return btn;
}

export function notice(text, kind = "success", { dismissAfter = 0 } = {}) {
  const box = h("div", { class: `alert alert-${kind}`, role: "status" }, text);
  /* The peak-end ending (Q-1260, 12 December 2026): a success notice pulses once — 280ms,
   * base.css › .notice-pulse — and the badges and count pills already on the page trail it,
   * 50ms apart (base.css › .badge-trail), so the eye lands on what the success changed.
   * Capped at twelve so a badge-heavy page never ripples endlessly; reduced motion stills
   * both animations through base.css's global reduced-motion blocks. */
  if (kind === "success") {
    box.classList.add("notice-pulse");
    setTimeout(() => {
      const marks = [...document.querySelectorAll(".badge, .count-pill")].slice(0, 12);
      marks.forEach((el, i) => {
        el.style.animationDelay = `${i * 50}ms`;
        el.classList.add("badge-trail");
        setTimeout(() => { el.classList.remove("badge-trail"); el.style.animationDelay = ""; }, 400 + i * 50);
      });
    }, 0);
  }
  announce(text);
  // A confirmation that has done its job can clear itself away (the owner, 21 November 2026, of Today's
  // "Refreshed": "The refreshed should disappear after a while"). Opt-in per call: most notices are the
  // standing record of what happened (a purge's result, the setup page's opened-by line) and stay until
  // the page moves on. The fade is base.css › .alert.is-leaving; a box already gone when its turn comes
  // is left alone.
  if (dismissAfter > 0) setTimeout(() => {
    if (!box.isConnected) return;
    box.classList.add("is-leaving");
    setTimeout(() => box.remove(), 220);
  }, dismissAfter);
  return box;
}

/* The answer to a press on a control greyed by the claim lock: floating notes in the bottom corner
 * (portal.css › .claim-stack / .claim-toast), carrying the same words as the note at the top of
 * the case (coord.claim.first / coord.claim.other), so the two never disagree. The leadership
 * review answers its own greyed controls the same way, with its own words (leadership.js ›
 * assignHint, through cornerNote below): one stack, shared by both pages. The owner,
 * 25 November 2026: it must not interrupt — the notes appear in the corner, the page stays usable
 * behind them, and each clears itself after a few seconds (or by its close button). Every press
 * adds a NEW note in front of the ones already showing, up to three, and the older notes fan out
 * behind the front one like a deck of cards — the owner's shape, picked from rendered previews
 * the same day. A fourth press takes the oldest note out as the new one lands. Each note keeps
 * its own six-second clock. The controls stay disabled throughout — this only speaks for them.
 *
 * The stack lives here in ui.js, not in the coordinator area: pages outside that area answer
 * their own greyed controls with it too (Today's sort, the editors' limit buttons,
 * Announcements' Add), and a page that loads in every session must never import an area
 * module (areas.js) — the separation the areas test stands guard over. */
let claimStack = null;
const claimClocks = new Map();

function claimStackEl() {
  if (!claimStack) {
    claimStack = h("div", { class: "claim-stack" });
    /* Still reading them? The clocks wait — the claim note pop-up's manners, in
     * brief: hovering over the stack, or holding keyboard focus in it, holds every count where
     * it stands; leaving starts them all again. */
    claimStack.addEventListener("pointerenter", holdClaimClocks);
    claimStack.addEventListener("pointerleave", releaseClaimClocks);
    claimStack.addEventListener("focusin", holdClaimClocks);
    claimStack.addEventListener("focusout", releaseClaimClocks);
    document.body.appendChild(claimStack);
  }
  return claimStack;
}

function holdClaimClocks() {
  for (const id of claimClocks.values()) clearTimeout(id);
}

function releaseClaimClocks() {
  if (claimStack) for (const note of [...claimStack.children]) armClaimNote(note);
}

/* Where the stack stands for this note. Unanchored, it keeps its corner (portal.css ›
 * .claim-stack) — the claim piece's shape. Anchored (a press on a control greyed for a
 * reason of its own — the disabled-button answers: Exceptions' File button, the offers
 * chooser's Save, the editors' limit buttons, Today's sort), the stack stands against
 * the pressed control instead: just above it when the note fits there, just below it
 * when it does not, its left edge lined up with the control's and clamped inside the
 * screen. The note therefore never covers the control it explains, and never reaches
 * the corners the Safety Exit and the accessibility button own — on a short page the
 * corner stack did both (the owner, 7 December 2026). The placement is set when the
 * note opens; the note's own six-second span means it does not track scrolling. */
function placeClaimStack(anchor, frontNote = null) {
  if (!claimStack) return;
  if (!anchor || !anchor.isConnected) {
    claimStack.classList.remove("is-anchored");
    claimStack.style.left = "";
    claimStack.style.bottom = "";
    return;
  }
  claimStack.classList.add("is-anchored");
  const r = anchor.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  const w = Math.min(340, vw - 24);
  claimStack.style.left = `${Math.min(Math.max(r.left, 12), Math.max(12, vw - w - 12))}px`;
  const gap = 10;
  /* Above the control: the stack's bottom edge (the notes grow up from it) sits a gap
   * clear of the control's top. */
  claimStack.style.bottom = `${vh - r.top + gap}px`;
  if (frontNote) {
    const noteH = frontNote.offsetHeight;
    /* Not enough room above: stand the note below the control instead, its top a gap
     * clear of the control's bottom — the stack's bottom edge drops by the note's own
     * height to put it there. Clamped so the note stays on screen. */
    if (r.top - gap - noteH < 8) claimStack.style.bottom = `${Math.max(8, vh - (r.bottom + gap + noteH))}px`;
  }
}

/* One note in the corner stack: a title and the words under it. The case page's claimHint
 * (coordinator.js) and the leadership review's assignHint (leadership.js) speak for the
 * claim lock through it, and the disabled-button answers call it with their own words —
 * the stack, its fan, its clocks and its close button are the one component every page
 * shares. A caller with
 * the pressed control in hand passes it as the anchor, and the note stands against that
 * control (placeClaimStack above) instead of in the corner. */
export function cornerNote(title, text, anchor = null) {
  const stack = claimStackEl();
  placeClaimStack(anchor);
  const body = h("p", { class: "claim-toast-body" });
  body.textContent = text;
  const x = h("button", { type: "button", class: "icon-btn claim-toast-x", "aria-label": t("portal.close"), html: iconSvg("close", { size: 18 }) });
  const note = h("div", { class: "claim-toast is-entering" },
    x, h("p", { class: "claim-toast-title" }, title), body);
  x.addEventListener("click", () => dismissClaimNote(note));
  stack.appendChild(note);
  /* The note starts lowered and see-through; lifting that state over the next frames is what
   * makes it rise into place while the notes behind it glide back into the fan. */
  requestAnimationFrame(() => requestAnimationFrame(() => note.classList.remove("is-entering")));
  /* At most three: the oldest (back) note goes out as the new one lands. */
  while (stack.children.length > 3) dropClaimNote(stack.firstElementChild);
  layoutClaimStack();
  /* With the front note laid out its height is known, so an anchored stack can be
   * settled above or below its control (placeClaimStack). */
  placeClaimStack(anchor, note);
  armClaimNote(note);
  announce(`${title} ${text}`);
}

/* The front note is the stack's last child. Depth counts back from it — the fan's offsets in
 * portal.css read it — and only the front note can be pressed or tabbed to: the fanned notes
 * behind it are covers, not controls, and are hidden from assistive tech as its duplicates.
 * Closing the front note brings the next one forward. An emptied stack leaves the page. */
function layoutClaimStack() {
  if (!claimStack) return;
  const notes = [...claimStack.children];
  notes.forEach((note, i) => {
    const depth = notes.length - 1 - i;
    note.style.setProperty("--depth", String(depth));
    note.style.zIndex = String(10 + i);
    const front = depth === 0;
    note.classList.toggle("is-front", front);
    if (front) note.removeAttribute("aria-hidden"); else note.setAttribute("aria-hidden", "true");
    note.querySelector(".claim-toast-x").disabled = !front;
  });
  if (!notes.length) { claimStack.remove(); claimStack = null; }
}

/* Six seconds — the claim note pop-up's span — then the fade the self-clearing notices use. */
function armClaimNote(note) {
  clearTimeout(claimClocks.get(note));
  claimClocks.set(note, setTimeout(() => dismissClaimNote(note), 6000));
}

function dismissClaimNote(note) {
  if (!note || !note.isConnected || note.classList.contains("is-leaving")) return;
  clearTimeout(claimClocks.get(note));
  claimClocks.delete(note);
  note.classList.add("is-leaving");
  setTimeout(() => dropClaimNote(note), 220);
}

function dropClaimNote(note) {
  if (!note) return;
  clearTimeout(claimClocks.get(note));
  claimClocks.delete(note);
  note.remove();
  layoutClaimStack();
}

/* The See Email control's face, shared by the mail queue (ops.js) and Held Mail (reminders.js): the plain
 * envelope with a small pink disc at its top-right carrying the up-right arrow of the set's external-link
 * icon — the badge says the icon goes somewhere, rather than sitting as a label (the owner, 21 November
 * 2026, choosing this badge variant over a button chip and a pill). Decorative: the button around it
 * carries the "See Email" words for hover and screen readers. The arrow is drawn on the external icon's
 * own geometry (icons.mjs › external: its corner and diagonal), small enough that the icon's box outline
 * would only blur. */
export const seeEmailIcon = () => h("span", { class: "mail-see", "aria-hidden": "true" },
  h("span", { class: "i", html: iconSvg("mail", { size: 18, strokeWidth: 2 }) }),
  h("span", { class: "mail-see-badge", html: "<svg width=\"8\" height=\"8\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M14 4h6v6\"/><path d=\"M20 4l-9 9\"/></svg>" }));

export const when = (iso) => (iso ? formatLocal(iso) : "");
export const whenShort = (iso) => (iso ? formatLocalShort(iso) : "");
export const whenDay = (iso) => (iso ? formatLocalDay(iso) : "");
export const whenBrief = (iso) => (iso ? formatLocalBrief(iso) : "");

/* Days since last action (the owner, 20 October 2026; netlify/lib/last-action.mjs says what counts): a small line inside a
 * cell the list already has, in calendar days on the program's clock, the exact time on hover — and in a visually-hidden
 * line beside the visible words, so a screen reader, keyboard or touch user reaches the exact time too, not the
 * hover alone (SPL-05, 30 November 2026). Nothing when unknown. */
const dayNumber = (d) => {
  const [y, m, day] = new Intl.DateTimeFormat("en-CA", { timeZone: PROGRAM_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d).split("-").map(Number);
  return Date.UTC(y, m - 1, day) / 86400000;
};
export const daysSince = (iso, now = new Date()) => (iso ? Math.max(0, dayNumber(now) - dayNumber(new Date(iso))) : null);
export function sinceAction(iso) {
  const n = daysSince(iso);
  if (n === null) return null;
  const at = t("portal.since.at", { when: when(iso) });
  return h("span", { class: "since-action muted small", title: at },
    n === 0 ? t("portal.since.today") : n === 1 ? t("portal.since.one") : t("portal.since.many", { n: String(n) }),
    h("span", { class: "visually-hidden" }, at));
}

export function badge(group, status, kind = "") {
  const tone = kind || ({ flagged: "danger", held_flagged: "danger", closed_flagged: "danger", failed: "danger", uncertain: "warn", dispatch_failed: "danger", delivery_problem: "danger",
    approved_response: "ok", included: "ok", sent: "ok", closed: "ok", approved: "ok", active: "ok", completed: "ok", accepted: "primary", offered: "warn", submitted: "accent", submitted_confirmed: "accent", revision_requested: "warn" }[status] || "");
  return h("span", { class: `badge ${tone ? `badge-${tone}` : ""}` }, statusLabel(group, status));
}

/* The Applicants screen's stage tones, held here so Membership's onboarding list colours the identical stages
 * the identical way (the colour audit, 23 November 2026). A stage with no entry here (invited, declined,
 * withdrawn) stays plain, on both screens. */
export const APPLICANT_STAGE_TONE = { review: "warn", no_show: "danger", forms: "accent", connect: "primary", practice: "primary", active: "ok", declined: "", withdrawn: "" };

/* A simple accessible table. columns: [{label, cell: (row) => Node|string}] */
/* The Badger SPILL logo, as a small decoration (empty lists). Lists are redrawn often, so it moves only when clicked. */
export function spillArt(size = "small") {
  const img = h("img", { class: `spill-mark spill-mark-${size}`, src: size === "large" ? "/assets/img/logo-wide-480.webp" : "/assets/img/logo-wide-240.webp", alt: "",
    width: size === "large" ? 220 : 110, height: size === "large" ? 150 : 75 });
  applyImage(img, "portal.brandImage");
  return stageLogo(img);
}

/* Nothing here, said so you can't miss it (the owner, 16 October 2026: "Nobody is signed up for this session. and
 * Nobody is Ready for Practice right now. Should be more obvious"): a dashed panel in the section's colour with an
 * icon in a white circle, the words in bold, and what to do about it when there is something. */
export function emptyNote(text, { icon = "inbox", action = null } = {}) {
  return h("div", { class: "empty-note" },
    h("span", { class: "empty-note-mark", "aria-hidden": "true", html: iconSvg(icon, { size: 26, strokeWidth: 2 }) }),
    h("div", { class: "empty-note-body" }, h("p", {}, text), action));
}

/* A list's tools on one line (the owner, 16 October 2026: "the all page also looks cluttered, look at where else might
 * use some work, like the directory"): a search box with its icon, the filters as selects that name themselves by
 * their first option, then the count and anything else at the far end. Without visible labels each control carries
 * its name (aria-label), so a screen reader still hears what it is. `form`: a <form> to wrap them in, or none. */
export function listBar({ search = null, searchLabel = "", filters = [], end = [], form = null }) {
  if (search) { search.setAttribute("aria-label", searchLabel); if (!search.placeholder) search.placeholder = searchLabel; }
  const box = search ? h("span", { class: "search-box" }, h("span", { class: "i", "aria-hidden": "true", html: iconSvg("search", { size: 18, strokeWidth: 2.2 }) }), search) : null;
  const parts = [box, ...filters.filter(Boolean).map(([el, label]) => { el.setAttribute("aria-label", label); return el; }),
    h("span", { class: "list-bar-end" }, end.filter(Boolean))];
  if (form) { form.classList.add("list-bar"); form.append(...parts.filter(Boolean)); return form; }
  return h("div", { class: "list-bar" }, parts);
}

/* One resource picker behaviour for the three places a resource is chosen from the catalog — the
 * supporter's shared library, the supporter's recommend panel and the coordinator's package search.
 * All three search the same way, as the library first did: the search runs once when the picker
 * opens and again as the person types (Enter runs it at once), matches arrive ten at a time, and
 * Show More appends the next ten until every match is on screen. What a chosen resource does —
 * insert a link, recommend it, add it to a package — stays with each screen, which supplies its own
 * row; `params` carries a screen's own search terms, `firstPage` lets a screen put its own line
 * above a fresh set of results (the coordinator's stale-catalog warning), and a screen may supply
 * its own `search(page)` call instead — the library does, so the exact words it sends stay written
 * in its own section, where the privacy guard (test/explore-library.test.mjs) reads them. Returns
 * the Show More button for the screen to place under its results. A screen may instead pass
 * `limit`: only that many matches ever show and there is no Show More to place — the
 * coordinator's package search shows the top four only (the owner, 25 November 2026). */
export function resourcePicker({ input, results, out, moreKey, emptyKey = null, params = {}, search = null, firstPage = null, renderRow, limit = null }) {
  const PAGE_SIZE = limit || 10;
  const run = search || ((page) => call("resources.search", { q: input.value.trim(), page, pageSize: PAGE_SIZE, ...params }));
  const more = h("button", { type: "button", class: "btn btn-secondary", hidden: true }, t(moreKey));
  let pageNo = 0, total = 0, shown = 0;
  const load = async (reset) => {
    try {
      const r = await run(reset ? 1 : pageNo + 1);
      if (reset) {
        clear(results); shown = 0;
        if (firstPage) for (const node of firstPage(r)) if (node) results.appendChild(node);
      }
      pageNo = r.page; total = r.total;
      if (reset && !r.resources.length && emptyKey) results.appendChild(h("li", { class: "muted" }, t(emptyKey)));
      for (const res of r.resources) { results.appendChild(renderRow(res)); shown++; }
      more.hidden = limit ? true : shown >= total;
    } catch (e) { showError(e, out); }
  };
  let timer = null;
  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => load(true), 250); });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(timer); load(true); } });
  more.addEventListener("click", () => load(false));
  load(true);
  return more;
}

/* `big`: a list of SPILLs with nothing in it says so as Today does when you're all caught up (the owner, 17 October 2026:
 * "I need No SPILLs Here to be as stylized as you're all caught up"): the large moving logo and the words in the title
 * font. Other empty tables keep the small logo and a quiet line. */
/* On a phone, show a table's rows as stacked cards: each cell is labelled with its column heading. */
export function stackable(wrap) {
  if (!wrap || !wrap.querySelector) return wrap;
  const heads = [...wrap.querySelectorAll("thead th")].map((th) => th.textContent);
  if (!heads.length) return wrap;
  wrap.classList.add("stack-table");
  for (const tr of wrap.querySelectorAll("tbody tr")) [...tr.children].forEach((td, i) => td.setAttribute("data-label", heads[i] || ""));
  return wrap;
}

export function table(columns, rows, { caption = "", empty = t("portal.none"), big = false } = {}) {
  if (!rows.length && big) return h("div", { class: "empty-state today-empty empty-big" }, spillArt("large"), h("p", { class: "empty-title" }, empty));
  if (!rows.length) return h("div", { class: "empty-state" }, spillArt(), h("p", { class: "muted" }, empty));
  const tbody = h("tbody", {}, rows.map((r) => tableRow(columns, r)));
  /* Sorting (the owner, 6 December 2026: every table gets a way to sort — by name, by SSID, by
   * status, by dates, "etc."). A column that carries a `sort` value for each row gets a button
   * in its heading: pressing it orders the rows by that column, ascending, then descending,
   * then ascending again. The heading carries aria-sort and shows the arrow (base.css), and
   * the button's name says where the sort stands. Nothing is redrawn: the row elements
   * themselves move, so anything a screen hung on a row — a click that opens it, a tick, a
   * find box's hidden flag — stays with its row. Until someone presses one, the rows stand
   * exactly in the order the screen passed them in. A view choice only: no data changes. */
  let sortedBy = -1, sortDir = 1;
  const sortHeads = [];
  const heads = columns.map((c, i) => {
    if (!c.sort || typeof c.label !== "string") return h("th", { scope: "col", class: c.class || undefined }, c.label);
    const btn = h("button", { type: "button", class: "th-sort", "aria-label": t("portal.sort.by", { label: c.label }) }, c.label);
    const th = h("th", { scope: "col", class: c.class || undefined }, btn);
    sortHeads.push({ i, th, btn, label: c.label });
    btn.addEventListener("click", () => {
      if (sortedBy === i) sortDir = -sortDir; else { sortedBy = i; sortDir = 1; }
      for (const sh of sortHeads) {
        if (sh.i === i) { sh.th.setAttribute("aria-sort", sortDir === 1 ? "ascending" : "descending"); sh.btn.setAttribute("aria-label", t(sortDir === 1 ? "portal.sort.asc" : "portal.sort.desc", { label: sh.label })); }
        else { sh.th.removeAttribute("aria-sort"); sh.btn.setAttribute("aria-label", t("portal.sort.by", { label: sh.label })); }
      }
      const get = columns[i].sort;
      const order = rows.map((r, n) => ({ r, n })).sort((a, b) => compareSortValues(get(a.r), get(b.r), sortDir) || a.n - b.n);
      const byRow = new Map([...tbody.children].map((tr) => [tr.__row, tr]));
      for (const { r } of order) { const tr = byRow.get(r); if (tr) tbody.appendChild(tr); }
    });
    return th;
  });
  const wrap = h("div", { class: "table-wrap" },
    h("table", {},
      caption ? h("caption", { class: "visually-hidden" }, caption) : null,
      h("thead", {}, h("tr", {}, heads)),
      tbody));
  if (sortHeads.length) wrap.classList.add("has-sort");
  return wrap;
}

/* One comparison for table sorting: blanks stand last whichever way the sort runs; two
 * numbers compare as numbers; everything else compares as words, case-blind, with numbers
 * inside the words counted by value (so SSID 9 stands before SSID 10, and one date string
 * in the order dates are written stands before a later one). */
function compareSortValues(a, b, dir) {
  const blank = (v) => v === null || v === undefined || v === "";
  if (blank(a) || blank(b)) return blank(a) === blank(b) ? 0 : blank(a) ? 1 : -1;
  const c = typeof a === "number" && typeof b === "number" ? a - b
    : String(a).localeCompare(String(b), "en", { sensitivity: "base", numeric: true });
  return dir * c;
}

/* One row of a table() — also how a screen redraws a single row in place after acting on it.
 * A column may carry a `class`, laid on its heading and every cell (a tick column's hug of
 * the name column beside it, Membership's lists). */
export function tableRow(columns, r) {
  const tr = h("tr", {}, columns.map((c) => h("td", { class: c.class || undefined }, c.cell(r))));
  /* The record this row shows, kept on the row itself: a sort moves rows, and a find box
   * (Membership, Applicants, the Directory) matches rows to records through this, never
   * through a row's place in the table. */
  tr.__row = r;
  return tr;
}

/* In-page confirmation (no window.confirm): resolves true/false. Optional text input.
 * A part given as a function is called again whenever the page editor redraws the pop-up
 * (edit-layer.js › redrawPopups), so its words are traced and can be clicked to edit, and an
 * edit made in the editor shows here at once; a plain string is drawn once, as before. A body
 * given as a node is drawn once and left alone — it may hold a field whose state the caller
 * reads back — while a body function returning a fresh node replaces it on a redraw, so only
 * content with nothing to lose should be passed that way. */
export function confirmDialog({ title, body = "", confirmLabel, cancelLabel, danger = false, input = null }) {
  return new Promise((resolve) => {
    const words = (v) => (typeof v === "function" ? v() : v);
    const confirmWords = confirmLabel === undefined ? () => t("portal.confirm") : confirmLabel;
    const cancelWords = cancelLabel === undefined ? () => t("portal.cancel") : cancelLabel;
    const field = input ? h(input.multiline ? "textarea" : "input", { id: "confirm-input", rows: input.multiline ? 4 : undefined, type: input.multiline ? undefined : "text", required: input.required || undefined, autocomplete: "off" }) : null;
    const titleEl = h("h2", { id: "confirm-title" }, words(title));
    let bodyText = null, bodyNodes = [];
    const asNodes = (v) => [v].flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false);
    const firstBody = words(body);
    if (firstBody) { if (typeof firstBody === "string") { bodyText = h("p", {}, firstBody); bodyNodes = [bodyText]; } else bodyNodes = asNodes(firstBody); }
    const labelText = input ? document.createTextNode(words(input.label)) : null;
    const cancelBtn = h("button", { type: "submit", value: "no", class: "btn btn-secondary", formnovalidate: true }, words(cancelWords));
    const confirmBtn = h("button", { type: "submit", value: "yes", class: `btn ${danger ? "btn-danger" : "btn-primary"}` }, words(confirmWords));
    const d = h("dialog", { "aria-labelledby": "confirm-title" },
      h("div", { class: "dialog-head" }, titleEl),
      h("form", { class: "dialog-body", method: "dialog" },
        ...bodyNodes,
        field ? h("div", { class: "field" }, h("label", { for: "confirm-input" }, labelText, input.required ? [" ", reqMark()] : null), field) : null,
        h("div", { class: "btn-row btn-row-end" }, cancelBtn, confirmBtn)));
    document.body.appendChild(d);
    // The discard guard: words or ticks changed since this dialog opened are asked about
    // before Cancel or Esc throws them away. A dialog with nothing changed closes as always.
    const openedWith = snapshotControls(d);
    const askFirst = (e) => {
      if (!controlsDirty(openedWith)) return;
      e.preventDefault();
      askDiscard().then((ok) => { if (ok) { d.returnValue = "no"; d.close(); } });
    };
    cancelBtn.addEventListener("click", askFirst);
    d.addEventListener("cancel", askFirst);
    // The page editor draws the pop-up again with the draft (edit-layer.js › redrawPopups), so
    // every word in it can be clicked. The field itself is never touched: what has been typed
    // in it, and the focus, stay where they are.
    d.redraw = () => {
      const tv = words(title);
      if (typeof tv === "string") titleEl.textContent = tv; else titleEl.replaceChildren(tv);
      if (bodyText) { const bv = words(body); if (typeof bv === "string") bodyText.textContent = bv; }
      else if (typeof body === "function" && bodyNodes.length) {
        const nv = words(body);
        const fresh = typeof nv === "string" ? [h("p", {}, nv)] : asNodes(nv);
        if (fresh.length && fresh[0] !== bodyNodes[0]) { bodyNodes[0].before(...fresh); for (const n of bodyNodes) n.remove(); bodyNodes = fresh; if (typeof nv === "string") bodyText = fresh[0]; }
      }
      if (labelText) labelText.nodeValue = words(input.label);
      cancelBtn.textContent = words(cancelWords);
      confirmBtn.textContent = words(confirmWords);
    };
    d.addEventListener("close", () => {
      const yes = d.returnValue === "yes";
      const val = field ? field.value.trim() : true;
      d.remove();
      if (yes && input && input.required && !val) return resolve(null);
      resolve(yes ? (field ? val : true) : (field ? null : false));
    });
    openDialog(d);
  });
}

/* The discard guard (the workflow review, 3 December 2026): a dialog or wizard holding words
 * or ticks changed from what it opened with asks before they are thrown away. snapshotControls
 * records every control's state under a root; controlsDirty says whether any differs now —
 * a control taken off the page since (a rebuilt wizard step) no longer counts. */
export function snapshotControls(root) {
  return [...root.querySelectorAll("input, select, textarea")].map((el) => [el, el.type === "checkbox" || el.type === "radio" ? el.checked : el.value]);
}
export function controlsDirty(snap) {
  return snap.some(([el, was]) => el.isConnected && (el.type === "checkbox" || el.type === "radio" ? el.checked !== was : el.value !== was));
}
/* The question itself. Its own dialog holds no controls, so the guard never fires inside it. */
export function askDiscard() {
  return confirmDialog({ title: () => t("portal.discard.title"), body: () => t("portal.discard.body"), confirmLabel: () => t("portal.discard.confirm"), danger: true });
}

/* A person's title: their highest role alone, without "SPILL" in it (the owner, 16 October 2026: "when someone has
 * multiple roles, only show the highest one, for example Admin. Don't include things like Badger SPILL in the title
 * name"). Highest: Admin, then Associate Director, then the coordinators in SPILL's usual order, then Student
 * Supporter. The role tools (Operations › Roles & Permissions) still list every role a person holds. */
export const ROLE_ORDER = ["master", "spill_admin", "spill_admin_title", "associate_director", "membership_coordinator", "operations_coordinator",
  "response_coordinator", "technical_coordinator", "supporter"];
export const topRole = (roles) => ROLE_ORDER.find((r) => (roles || []).includes(r)) || (roles || [])[0] || null;
export const roleTitle = (roles) => { const r = topRole(roles); return r ? t(`portal.role.${r}`) : ""; };

export function section(title, ...children) {
  return h("section", { class: "card", "aria-labelledby": slug(title) }, h("h2", { id: slug(title) }, title), ...children);
}
const slug = (s) => "s-" + String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);

/* The sealed document (the owner, 4 December 2026): a page that is an instrument to read and
 * agree to — the AI Policy — is set as one document in a narrow,
 * centred panel on the panel cream, lifted by the soft float shadow, with a shield medallion
 * straddling its top edge like a seal; the same family as the concern form's sealed panel.
 * Inside, the document's own sections run on as one document, the parts below it are ruled
 * parts of the same panel (sealPart), and a held agreement closes the document as its own seal
 * block (sealRecord). The rules live with the .doc-seal block at the foot of portal.css. */
export function sealedDoc(...children) {
  return h("section", { class: "card doc-seal" },
    h("span", { class: "doc-seal-mark", "aria-hidden": "true", html: iconSvg("shield", { size: 22, strokeWidth: 2 }) }),
    ...children);
}

/* A ruled part at the foot of a sealed document: the part's heading, then its content. */
export function sealPart(title, ...children) {
  return h("div", { class: "doc-seal-foot" }, h("h2", {}, title), ...children);
}

/* The agreement record as a sealed document's closing block: bordered, centred, the shield
 * above the heading. */
export function sealRecord(title, ...children) {
  return h("div", { class: "doc-seal-record" },
    h("span", { class: "doc-seal-record-mark", "aria-hidden": "true", html: iconSvg("shield", { size: 20, strokeWidth: 2 }) }),
    h("h2", {}, title), ...children);
}

/* A card folded to its title until it is opened: what the step at hand doesn't need (the owner, 16 October 2026: "only
 * show relevant information to the current step, while the rest should be hidden by default. Try and reduce information
 * overload"). `open` shows it unfolded, for the page where it is the step at hand. */
export function foldCard(title, open, ...children) {
  return h("details", { class: "card fold-card", open: open || undefined }, h("summary", {}, h("strong", {}, title)), ...children);
}

/* Land on the setting or section an address names (?set=<address>, the links portal search and the
 * pages' own Change links carry): the one landing every settings surface uses. The addressed thing
 * carries the address in data-setting — a setting's card, a section's fold, an area fold, or the button
 * that opens the change (Recruitment's wizards). data-setting is a word list, so one element can answer
 * for more than one address (the Recruitment availability button changes two settings). Open the fold
 * it is, and every fold around it, mark it, bring it into view and put focus where editing starts: the
 * thing itself when it is a control, else its first control. An address that names nothing on this page
 * lands nowhere, quietly. */
export function landOnSetting(address) {
  if (!address) return;
  setTimeout(() => {
    const el = document.querySelector(`[data-setting~="${address}"]`);
    if (!el) return;
    let d = el;
    while (d) { if (d.tagName === "DETAILS") d.open = true; d = d.parentElement; }
    el.classList.add("edit-field-found");
    el.scrollIntoView({ block: "center" });
    // Where editing starts: the thing itself when it is a control, else its first control that can
    // actually be reached — not a disabled one, and not one inside a fold within the fold that is
    // still closed (the deadline policies' new-policy form). A fold with no reachable control yet
    // takes focus on its own summary, the control that opens the rest of it.
    const reachable = (node) => {
      if (node.disabled) return false;
      let p = node.parentElement;
      while (p && p !== el) { if (p.tagName === "DETAILS" && !p.open) return false; p = p.parentElement; }
      return true;
    };
    let ctl = el.matches("input, select, textarea, button") ? el
      : [...el.querySelectorAll("input, select, textarea, button")].find(reachable);
    if (!ctl && el.tagName === "DETAILS") ctl = el.querySelector(":scope > summary");
    if (ctl) ctl.focus({ preventScroll: true });
  }, 0);
}

/* Take the reader to something their click just produced further down the page — the package
 * preview is the first user: scroll it into view and let it glow once, briefly, so the eye lands
 * on it. A repeat click restarts both. Whoever asks for less motion is simply landed on it: no
 * travelling, no glow. */
export function revealPreview(el) {
  if (!el) return;
  const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
  if (reduced) return;
  el.classList.remove("preview-glow");
  void el.offsetWidth; // a repeat production restarts the glow rather than inheriting its tail
  el.classList.add("preview-glow");
  clearTimeout(el._previewGlowTimer);
  el._previewGlowTimer = setTimeout(() => el.classList.remove("preview-glow"), 2100);
}

/* Render an email preview safely: sandboxed iframe, no scripts, no same-origin. */
export function emailFrame(html, { title = t("portal.mailPreview.frameTitle"), width = "100%", height = 640 } = {}) {
  return h("iframe", { title, sandbox: "", srcdoc: html, style: { width, height: `${height}px`, border: "2px solid var(--c-outline)", borderRadius: "14px", background: "#fff" } });
}

/* Two of a journey's waits read as Today's do, so each is one key (portal.work.waiting.*). */
const JOURNEY_WAIT = { membership: "portal.work.waiting.membership", coordinator: "portal.work.waiting.coordinator" };

/* Secondary help folded away: one line of instruction shows (the step's hint); the rest is here. */
export function helpTip(html) {
  if (!html || !String(html).trim()) return null;
  return h("details", { class: "help-tip" }, h("summary", {}, t("portal.helpTip")), h("div", { class: "help-tip-body", html }));
}

/* A required field's red asterisk, after its label. The asterisk is decoration (hidden from screen
 * readers); the control itself says it is required (required or aria-required), and that is what a screen
 * reader announces. */
export const reqMark = () => h("span", { class: "req", "aria-hidden": "true" }, "*");
const FORM_CONTROL = new Set(["INPUT", "SELECT", "TEXTAREA"]);
export const isRequired = (c) => !!(c && (c.required || c.getAttribute("aria-required") === "true"));
/* Mark a control required for assistive technology without turning on the browser's own validation
 * (these forms check themselves and say exactly what is missing). */
export function needs(control) {
  if (control && FORM_CONTROL.has(control.tagName) && !control.required) control.setAttribute("aria-required", "true");
  return control;
}

export function field(id, label, control, help = "", { required = false } = {}) {
  control.id = control.id || id;
  if (required) needs(control);
  if (help) control.setAttribute("aria-describedby", `${id}-help`);
  return h("div", { class: "field" }, h("label", { for: control.id }, label, required || isRequired(control) ? [" ", reqMark()] : null), control,
    help ? h("span", { class: "help", id: `${id}-help` }, help) : null);
}

export { h, clear, t, md, statusLabel, reasonText, announce, openDialog, closeDialog, midSentence };
export { readState, isRouterOwnedError } from "../lib/read-state.js";
export { errorPopup };

/* ---------------- step by step, or everything at once ----------------
 * One task (a supporter's assignment, a coordinator's SPILL) as numbered steps: only the step in view
 * is shown, with Back / Next, and the step that needs doing now is marked. "View the full form" shows
 * every step on one page instead; that choice is remembered on this device only (a convenience, never
 * needed). Every step's content is built once and only hidden, so a half-written response or a
 * half-built package survives moving between steps.
 *
 * steps: [{ id, label, hint?, state: "done" | "now" | "todo" | "locked", lockedText?, body: [Node], onShow? }]
 * onShow runs once, the first time a step is on screen (to fetch what only that step needs).
 *
 * quietNext: the step's own main button is the next thing to do (it glows), so moving between steps is
 * a quiet button, there is no "Next" into a step that hasn't opened yet, and a step looked at out of
 * turn offers one glowing way back to the step to do now. A step may set primaryNext to keep its own
 * Next button primary despite quietNext (the case page's Offer step, placement audit Finding 4:
 * its forward button carries the emphasis in the step footer; Back stays secondary). hintLead puts
 * "Now:" before a hint. help: { label, onclick } adds a button beside the full-form toggle
 * (the SPILL walkthrough). footAction: a step's own main action (the Offer step's Save button),
 * placed in the footer between Back and Next so the step's actions read as one bar; in the full
 * form such a footer stays visible with only the action showing, since the step's work would
 * otherwise lose its button. One filled button in the bar (the owner, 25 November 2026): while
 * the footAction is itself the filled (primary) button, the bar's Next button renders secondary;
 * when the action is quiet or there is none, Next keeps the fill primaryNext / quietNext give it. */
const stepMemory = new Map();
let stepperMenuSeq = 0;
const prefKey = (area) => `spill.fullView.${area}`;
function readPref(area) { try { return localStorage.getItem(prefKey(area)) === "1"; } catch { return false; } }
function writePref(area, on) { try { localStorage.setItem(prefKey(area), on ? "1" : "0"); } catch { /* storage unavailable: fine */ } }

export function stepper({ area, recordId, status, steps, start, quietNext = false, hintLead = false, help = null, calm = false }) {
  const memKey = `${area}:${recordId}`;
  const remembered = stepMemory.get(memKey);
  let current = remembered && remembered.status === status && steps.some((s) => s.id === remembered.step) ? remembered.step : start;
  let full = readPref(area);
  const toggle = h("button", { type: "button", class: "btn btn-secondary btn-small stepper-toggle", "aria-pressed": String(full) });
  const list = h("ol", { class: "stepper-list" });
  const panels = new Map();
  const items = new Map();
  const shown = new Set();
  const nowStep = steps.find((s) => s.state === "now");

  steps.forEach((s, i) => {
    // A step carrying an icon (s.icon) is a record to read, not a step in the process (the case
    // page's Messages and History), so its panel heading is its name alone: no "Step n of total"
    // count line counts it as one of the process steps.
    const heading = s.icon
      ? h("h2", { class: "step-heading", tabindex: "-1", id: `step-${s.id}-h` }, s.label)
      : h("h2", { class: "step-heading", tabindex: "-1", id: `step-${s.id}-h` },
        h("span", { class: "step-count" }, t("portal.steps.count", { n: String(i + 1), total: String(steps.length) })), " ", s.label);
    const nav = h("div", { class: `step-foot btn-row${s.footAction ? " has-foot-action" : ""}` });
    if (i > 0) nav.appendChild(h("button", { type: "button", class: "btn btn-secondary step-back", onclick: () => go(steps[i - 1].id) }, t("portal.steps.back")));
    if (s.footAction) nav.appendChild(s.footAction);
    const following = steps[i + 1];
    const toNow = quietNext && nowStep && nowStep !== s;
    // nextHold: this step is not finished, so moving on is not offered yet — the forward buttons
    // render disabled and the step's own line says what is left. Only a step that sets it is held.
    if (following && !s.noNext && !(quietNext && following.state === "locked") && !(toNow && following === nowStep)) {
      // One filled button in the bar: a footAction that is itself filled (btn-primary) owns the
      // emphasis, so Next goes quiet; a quiet or absent action leaves Next filled as before.
      // A footAction can arrive wrapped (the claim piece's claim-hint span, coordinator.js):
      // the filled button it carries is what owns the bar's emphasis.
      const footFilled = !!(s.footAction && s.footAction.classList
        && (s.footAction.classList.contains("btn-primary") || !!s.footAction.querySelector?.(".btn-primary")));
      const nextClass = !footFilled && !(quietNext && !s.primaryNext) ? "btn-primary" : "btn-secondary";
      nav.appendChild(h("button", { type: "button", class: `btn ${nextClass} step-next`, disabled: !!s.nextHold, onclick: () => go(following.id) }, t("portal.steps.next", { step: following.label })));
    }
    // calm: something else on the page is the thing to press first (a SPILL to claim), so this doesn't glow too.
    if (toNow) nav.appendChild(h("button", { type: "button", class: `btn btn-primary${calm ? "" : " btn-glow"} step-tonow`, disabled: !!s.nextHold, onclick: () => go(nowStep.id) }, t("portal.steps.toNow", { step: nowStep.label })));
    if (s.nextHold) nav.appendChild(h("p", { class: "step-hold" }, s.nextHold));
    const body = s.state === "locked" ? [h("p", { class: "alert alert-info" }, s.lockedText || t("portal.steps.locked"))] : s.body;
    const hint = s.hint ? h("p", { class: "step-hint sticker" }, stickerIcon("arrow"), hintLead ? [h("strong", {}, t("portal.steps.nowLead")), " "] : null, s.hint) : null;
    const panel = h("section", { class: `step-panel card step-${s.state}`, id: `step-${s.id}`, "aria-labelledby": heading.id },
      heading, hint, ...(body || []), nav);
    // A section nested in a step is a sub-part of it: its heading becomes a level 3 heading.
    for (const h2 of panel.querySelectorAll("section.card > h2")) {
      if (h2 === heading) continue;
      const h3 = h("h3", { id: h2.id, class: h2.className || undefined }, ...h2.childNodes);
      h2.replaceWith(h3);
    }
    panels.set(s.id, panel);
    const mark = s.state === "done" ? h("span", { class: "step-mark step-mark-done" }, h("span", { "aria-hidden": "true" }, "✓ "), t("portal.steps.state.done"))
      : s.state === "now" ? h("span", { class: "step-mark step-mark-now" }, t("portal.steps.state.now"))
      : s.state === "locked" ? h("span", { class: "step-mark" }, t("portal.steps.state.locked")) : null;
    // A step can carry an icon instead of a number (s.icon): the case page's Messages and History
    // is a record to read, not a step in the process, so it is not numbered.
    const disc = s.icon
      ? h("span", { class: "step-num step-icon", "aria-hidden": "true", html: iconSvg(s.icon, { size: 20, strokeWidth: 2 }) })
      : h("span", { class: "step-num", "aria-hidden": "true" }, String(i + 1));
    const b = h("button", { type: "button", class: "stepper-item", onclick: () => go(s.id) },
      disc, h("span", { class: "step-label" }, s.label), mark);
    items.set(s.id, b);
    // A record step's item carries step-record so the connector line into it can stay un-greened
    // (portal.css): the step before it finishing does not complete a path into the record.
    list.appendChild(h("li", { class: `step-${s.state}${s.icon ? " step-record" : ""}` }, b));
  });

  function draw(focus) {
    toggle.textContent = full ? t("portal.steps.oneAtATime") : t("portal.steps.fullForm");
    toggle.setAttribute("aria-pressed", String(full));
    wrap.classList.toggle("is-full", full);
    for (const [id, p] of panels) p.hidden = !full && id !== current;
    for (const s of steps) if (!panels.get(s.id).hidden && !shown.has(s.id)) { shown.add(s.id); if (s.onShow) s.onShow(); }
    for (const [id, b] of items) { if (!full && id === current) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); }
    // On a phone the step list scrolls sideways: bring the step in view into sight.
    const li = items.get(current) && items.get(current).parentElement;
    if (li && list.scrollWidth > list.clientWidth) requestAnimationFrame(() => { list.scrollLeft = Math.max(0, li.offsetLeft - list.offsetLeft - 16); });
    if (focus) {
      const p = panels.get(current);
      const hd = p && p.querySelector(".step-heading");
      if (full && p) p.scrollIntoView({ block: "start" });
      if (hd) hd.focus({ preventScroll: full });
    }
  }
  function go(id) {
    current = id;
    stepMemory.set(memKey, { status, step: id });
    draw(true);
  }
  toggle.addEventListener("click", () => { full = !full; writePref(area, full); draw(false); announce(full ? t("portal.steps.fullShown") : t("portal.steps.oneShown")); });

  const helpBtn = help ? h("button", { type: "button", class: "btn btn-secondary btn-small stepper-help", "data-coach": "coach-open", onclick: help.onclick },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg("help", { size: 18, strokeWidth: 2 }) }), help.label) : null;
  // Where a walkthrough is offered (the case page), the bar's two tools — the tutorial and the
  // Expand toggle — sit behind one settings button (the owner, 28 November 2026), in the portal's
  // own menu pattern (popover.js, as menus.js builds page menus). The menu holds the same two
  // buttons under their own names, doing what they did; only their dress changes. Without a
  // walkthrough the Expand toggle stands on its own, as it always has.
  let tools = toggle;
  if (help) {
    helpBtn.className = "menu-item stepper-help";
    toggle.className = "menu-item stepper-toggle";
    const settingsLabel = t("portal.nav.moreTools");
    const gear = h("button", { type: "button", class: "tool-btn menu-btn stepper-menu-btn", "aria-label": settingsLabel, "data-tip": settingsLabel },
      h("span", { class: "i", "aria-hidden": "true", html: iconSvg("gear", { size: 20, strokeWidth: 2.2 }) }));
    const panel = h("div", { class: "popover menu-panel page-menu", id: `stepper-menu-${++stepperMenuSeq}`, role: "group", "aria-label": settingsLabel },
      h("ul", {}, h("li", {}, helpBtn), h("li", {}, toggle)));
    const ctl = popover(panel, [gear], { onOpen: () => { const f = panel.querySelector("button"); if (f) f.focus(); } });
    panel.addEventListener("click", (e) => { if (e.target.closest("button")) ctl.close(false, true); });
    tools = h("div", { class: "tool page-menu-wrap" }, gear, panel);
  }
  const wrap = h("div", { class: "stepper", "data-area": area },
    h("div", { class: "stepper-bar" },
      h("nav", { class: "stepper-nav", "aria-label": t("portal.steps.navLabel") }, list),
      h("div", { class: "stepper-tools" }, tools)),
    ...panels.values());
  // The walkthrough shows a step without moving focus (its own card has focus), then puts back the one
  // that was in view.
  wrap.showStep = (id) => { if (!panels.has(id)) return null; current = id; stepMemory.set(memKey, { status, step: id }); draw(false); return panels.get(id); };
  wrap.currentStep = () => current;
  draw(false);
  return wrap;
}

/* ---------------- onboarding as one journey ----------------
 * application → training → forms → Connect account → practice → activation. Each step is done, now,
 * still to come, or held up; the step happening now says what it is and who acts next. Display only:
 * whether someone is eligible to move on is decided where it always was (readiness, membership).
 *
 * steps: [{ id, state: "done" | "now" | "todo" | "blocked", who?, href?, note?, extra?, goBtn?, remindBtn? }]; self: the person is
 * looking at their own journey ("you"). */
export const JOURNEY = ["application", "training", "forms", "connect", "practice", "activation"];

/* Whether the step someone is on waits on the person looking (journey's "Your Turn"), from what they can do. */
const TURN = { membership: ["applicants.manage", "membership.activate", "membership.year"], coordinator: ["practice.send"], reviewer: ["practice.review"] };
export const yourTurn = (ctx, now) => !!(now && TURN[now.who] && ctx.can(...TURN[now.who]));

export function journey(steps, { self = false, yours = false } = {}) {
  const by = Object.fromEntries(steps.map((s) => [s.id, s]));
  const list = h("ol", { class: "journey-steps" });
  JOURNEY.forEach((id, i) => {
    const s = by[id] || { id, state: "todo" };
    list.appendChild(h("li", { class: `j-step j-${s.state}`, "aria-current": s.state === "now" || s.state === "blocked" ? "step" : undefined },
      h("span", { class: "j-dot", "aria-hidden": "true" }, s.state === "done" ? "✓" : s.state === "blocked" ? "!" : String(i + 1)),
      h("span", { class: "j-label" }, t(`portal.journey.step.${id}`)),
      h("span", { class: "j-state" }, t(`portal.journey.state.${s.state}`))));
  });
  const now = steps.find((s) => s.state === "blocked") || steps.find((s) => s.state === "now");
  const all = JOURNEY.every((id) => by[id] && by[id].state === "done");
  // The step's way on and the reminder's button share the box's one action row when the page gave the
  // step either (applicants.js, membership.js): the reminder's line stands in extra as its own line, and
  // its button lands here, beside the step's own. With neither, the way on stands as it always has.
  const goLink = now && now.href ? h("a", { class: "btn btn-small btn-primary", href: now.href }, t(`portal.journey.go.${now.id}`)) : null;
  const actionRow = now && (now.remindBtn || now.goBtn) ? h("div", { class: "btn-row journey-actions-row" }, now.goBtn || goLink, now.remindBtn || null)
    : goLink ? h("p", {}, goLink) : null;
  const next = now ? h("div", { class: `journey-next sticker${now.state === "blocked" ? " sticker-stop is-blocked" : ""}` },
    stickerIcon(now.state === "blocked" ? "alert" : "arrow"),
    h("p", {}, h("strong", {}, t("portal.journey.nextLabel")), " ", t(`portal.journey.now.${now.id}`)),
    // Your own step needs no "who": the Next line already says what to do (the owner, 10 October 2026). For staff, who
    // it is waiting on, plainly, and "Your Turn" when that is whoever is looking (the owner, 16 October 2026: "give
    // clearer indications on the applicant pages, what something is waiting on").
    now.who && !(self && now.who === "applicant") ? (self ? h("p", { class: "muted" }, t(`portal.journey.whoSelf.${now.who}`))
      : h("p", { class: `journey-waiting${yours ? " is-yours" : ""}` }, h("span", { class: "i", "aria-hidden": "true", html: iconSvg(yours ? "arrow" : "clock", { size: 18, strokeWidth: 2.2 }) }),
        h("strong", {}, t(JOURNEY_WAIT[now.who] || `portal.journey.waiting.${now.who}`)), yours ? h("span", { class: "badge badge-accent" }, t("portal.journey.yourTurn")) : null)) : null,
    now.extra || null,
    now.note ? h("p", { class: "journey-note" }, now.note) : null,
    actionRow)
    : all ? h("p", { class: "journey-next sticker" }, stickerIcon("check"), t("portal.journey.complete")) : null;
  return h("div", { class: "journey" }, list, next);
}

/* Your own training (me.training): the session you're signed up for, or the open ones with a way to
 * register. Registering happens on Connect, where the session lives. */
export function trainingBox(tr) {
  if (!tr) return null;
  // Several sessions are a choice, so their buttons are plain; one alone is the thing to do.
  const lead = !tr.mine && tr.options.length === 1;
  const card = (e, register) => h("li", { class: "training-card" },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg("calendar", { size: 22, strokeWidth: 2.2 }) }),
    h("span", { class: "training-text" },
      h("strong", { "data-data": "" }, e.name),
      h("span", { "data-data": "" }, sessionWhen(e)),
      e.location ? h("span", { class: "muted small", "data-data": "" }, e.location) : null),
    register ? (e.signupUrl
      ? h("a", { class: `btn btn-small ${lead ? "btn-primary" : "btn-secondary"}`, href: e.signupUrl, target: "_blank", rel: "noopener" }, t("portal.training.register"), h("span", { class: "visually-hidden" }, `: ${e.name}`))
      : h("span", { class: "muted small" }, t("portal.training.askMembership"))) : null);
  if (tr.mine) return h("div", { class: "training-box" }, h("p", { class: "training-head" }, h("strong", {}, t("portal.training.mine"))), h("ul", { class: "training-list" }, card(tr.mine, false)),
    h("p", { class: "muted small" }, t("portal.training.mineHelp")));
  return h("div", { class: "training-box" }, h("p", { class: "training-head" }, h("strong", {}, t("portal.training.options"))),
    tr.options.length ? [h("p", { class: "muted small" }, t("portal.training.optionsHelp")), h("ul", { class: "training-list" }, tr.options.map((e) => card(e, true)))]
      : h("p", { class: "muted" }, t("portal.training.none")));
}

/* Where someone is on the journey, from what Applications and Membership already know: an applicant's
 * stage (review, invited, no_show, forms, connect, practice, active), their Connect account, and once
 * they have a SPILL record their practice stage and readiness. Display only. */
const PRACTICE_WHO = { ready: "coordinator", offered: "applicant", accepted: "applicant", revision_requested: "applicant", submitted: "reviewer", declined: "coordinator" };

export function onboardingSteps({ stage = null, connect = "", personStage = null, readiness = null } = {}) {
  let at = null, who = null, note = "";
  if (stage === "review") { at = "application"; who = "membership"; }
  else if (stage === "invited") { at = "training"; who = "applicant"; }
  else if (stage === "no_show") { at = "training"; who = "membership"; note = t("portal.journey.note.noShow"); }
  else if (stage === "forms") { at = "forms"; who = "applicant"; }
  else if (stage === "connect") { at = "connect"; who = "membership"; if (["failed", "inactive"].includes(connect)) note = t(`portal.work.blocker.connect.${connect}`); }
  else if (stage === "active" || personStage === "active") at = null;
  else if (personStage === "awaiting_activation") { at = "activation"; who = "membership"; }
  else if (personStage && PRACTICE_WHO[personStage]) { at = "practice"; who = PRACTICE_WHO[personStage]; if (personStage === "declined") note = t("portal.journey.note.practiceDeclined"); }
  else if (readiness) {
    const r = readiness.requirements;
    at = r.training && r.training.required && !r.training.done ? "training" : "forms";
    who = "applicant";
  } else { at = "practice"; who = "coordinator"; }
  const idx = at ? JOURNEY.indexOf(at) : JOURNEY.length;
  return JOURNEY.map((id, i) => ({ id, state: i < idx ? "done" : i > idx ? "todo" : note ? "blocked" : "now", who: i === idx ? who : undefined, note: i === idx ? note : "" }));
}

/* Whether an application waits on whoever is looking (a row of applicants.list, or one of Membership's): the step it is
 * on is theirs to do (yourTurn), apart from a Connect account already on its way; or the training session it was booked
 * on has ended and nobody has checked them in. Display only, for Next Needing You and the Membership list's buttons. */
export function applicantNeedsYou(ctx, x) {
  if (x.stage === "connect" && !["", "failed"].includes(x.connect || "")) return false;
  const steps = onboardingSteps({ stage: x.stage, connect: x.connect || "", personStage: x.practiceStage || null });
  if (yourTurn(ctx, steps.find((s) => s.state === "blocked") || steps.find((s) => s.state === "now"))) return true;
  const ended = x.stage === "invited" && x.attendance === "rsvp" && x.session ? sessionEnd(x.session) : null;
  return !!ended && ended.getTime() < Date.now() && ctx.can("applicants.manage");
}
