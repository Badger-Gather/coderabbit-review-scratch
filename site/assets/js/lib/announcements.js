/* Announcements in the browser (site/shared/announcements.mjs says what they are; the server sends each page only
 * what shows there). Banners go across the top of the page until someone closes them, remembered in this browser by
 * the announcement's id and a fingerprint of its words. Pop-ups open a moment after the page does, one after another,
 * each time someone arrives or reloads (the owner, 16 October 2026: "everytime there is a reload the pop ups should
 * reappaer, and not if you are clicking through the pages"): this tab remembers which it has shown until a reload.
 * The homepage is the one exception to "one after another" (ruled 16 November 2026): there only the first pop-up
 * opens on arrival, and the rest are held — not shown, not marked — until a SPILL has been sent, when home.js shows
 * them with showHeldPopups; a SPILL never sent leaves them for a later visit.
 * Nothing about the visitor is sent anywhere. The same drawing is the preview in Tools › Announcements. */

import { h, openDialog, closeDialog } from "./dom.js";
import { t, value, applyImage } from "./content.js";
import { toHtml } from "/shared/markup.mjs";
import { iconSvg } from "/shared/icons.mjs";
import { annStamp } from "/shared/announcements.mjs";
import { stageLogo } from "./logo-motion.js";
import { wave } from "./waves.js";

const ICON = { plain: "bell", how: "info", break: "hand" };
const seenKey = (a) => `spill-ann:${a.id}:${annStamp(a)}`;
function seen(a) { try { return localStorage.getItem(seenKey(a)) === "1"; } catch { return false; } }
function markSeen(a) { try { localStorage.setItem(seenKey(a), "1"); } catch { /* storage off: it may show again */ } }

// The pop-ups this tab has shown since it arrived or last reloaded (sessionStorage: this tab only, gone when it closes).
const SHOWN = "spill-ann-shown";
const reloaded = (() => { try { return performance.getEntriesByType("navigation")[0]?.type === "reload"; } catch { return false; } })();
let shownReset = false;
function shownHere() {
  try {
    if (reloaded && !shownReset) { shownReset = true; sessionStorage.removeItem(SHOWN); }
    return new Set(JSON.parse(sessionStorage.getItem(SHOWN) || "[]"));
  } catch { return new Set(); }
}
function markShown(a) {
  try { sessionStorage.setItem(SHOWN, JSON.stringify([...shownHere(), seenKey(a)])); } catch { /* storage off: it may show again */ }
}
const external = (href) => /^https?:\/\//i.test(href);
const linkAttrs = (href) => (external(href) ? { href, target: "_blank", rel: "noopener" } : { href });

/* The page's banners and, when `popups`, its pop-ups this tab hasn't shown yet. Safe to call again: it redraws.
 * `limit` caps how many pop-ups open on their own; the rest are returned unshown, for showHeldPopups. */
export function showAnnouncements(list, { popups = true, limit = Infinity } = {}) {
  document.querySelectorAll(".ann-banners").forEach((el) => el.remove());
  const items = Array.isArray(list) ? list : [];
  const banners = items.filter((a) => a.style === "banner" && !seen(a));
  if (banners.length) {
    const wrap = h("div", { class: "ann-banners" }, banners.map((a) => bannerEl(a)));
    const after = document.getElementById("testing-bar") || document.querySelector(".skip-link");
    if (after) after.after(wrap); else document.body.prepend(wrap);
  }
  if (!popups) return [];
  // Not the page the pop-up's own button leads to: How It Works needs no pop-up about How It Works.
  const here = location.pathname;
  const shown = shownHere();
  const queue = items.filter((a) => a.style === "popup" && !shown.has(seenKey(a)) && !(a.link && a.link.href === here));
  const held = queue.splice(limit);
  runPopups(queue);
  return held;
}

/* Pop-ups one after another, each a moment after the last closes. If another pop-up is already open when the
 * moment comes (the tours are pop-ups too), this run stops and what was left waits for showHeldPopups or the
 * next visit. */
function runPopups(queue) {
  const next = (wait) => setTimeout(() => {
    if (!queue.length || document.querySelector("dialog[open]")) return;   // never over another pop-up
    const a = queue.shift();
    markShown(a);
    openAnnouncement(a).addEventListener("close", () => next(350));
  }, wait);
  next(700);
}

/* The pop-ups a `limit` held back, shown now, one after another as pop-ups are. One that has since shown is
 * not shown twice. */
export function showHeldPopups(held) {
  const shown = shownHere();
  runPopups((Array.isArray(held) ? held : []).filter((a) => a && a.style === "popup" && !shown.has(seenKey(a))));
}

function bannerEl(a, { remember = true } = {}) {
  const close = h("button", { type: "button", class: "icon-btn ann-banner-close", "aria-label": t("home.ann.dismiss"), html: iconSvg("close", { size: 20 }) });
  const el = h("div", { class: `ann-banner ann-banner-${a.look}`, role: "region", "aria-label": a.title || t("home.ann.region"), "data-ann-id": a.id },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg(ICON[a.look] || "bell", { size: 22, strokeWidth: 2.2 }) }),
    h("p", { class: "ann-banner-text", ...own(a) }, a.title ? h("strong", {}, a.title) : null, a.title && a.body ? " " : null,
      a.body ? h("span", { html: toHtml(a.body, {}, { inlineOnly: true }) }) : null),
    a.link ? h("a", { class: "btn btn-small btn-secondary ann-banner-link", ...linkAttrs(a.link.href), ...own(a) }, a.link.label) : null,
    close);
  el.redraw = () => close.setAttribute("aria-label", t("home.ann.dismiss"));
  close.addEventListener("click", () => {
    if (remember) markSeen(a);
    const wrap = el.parentElement;
    el.remove();
    if (wrap && !wrap.children.length) wrap.remove();
  });
  return el;
}

/* The steps of How It Works, the same cards the How It Works page draws (home.process.steps), as a path. */
function howSteps() {
  const steps = value("home.process.steps") || [];
  if (!Array.isArray(steps) || !steps.length) return null;
  return h("ol", { class: "ann-steps", "data-edit-list": "home.process.steps" }, steps.map((s, i) => h("li", { class: "ann-step", style: `--i:${i}` },
    h("span", { class: "ann-step-n", "aria-hidden": "true" }, String(i + 1)),
    h("span", { class: "ann-step-card" },
      h("span", { class: "i", "aria-hidden": "true", html: iconSvg(s.icon || "info", { size: 26, strokeWidth: 2 }) }),
      h("strong", {}, s.title || ""),
      s.text ? h("span", { class: "ann-step-text", html: toHtml(s.text, {}, { inlineOnly: true }) }) : null))));
}

/* One announcement as a pop-up: the Badger SPILL logo (moving, as everywhere: lib/logo-motion.js) beside the title on
 * a pastel band that laps over the words in a soft wave. `opener` gets focus back when it closes (the preview button,
 * in Settings). */
export function openAnnouncement(a, { opener = null } = {}) {
  const close = h("button", { type: "button", class: "icon-btn ann-close", "aria-label": t("home.ann.close"), html: iconSvg("close", { size: 22 }) });
  const ok = h("button", { type: "button", class: `btn ${a.link ? "btn-secondary" : "btn-primary"}` }, t("home.ann.gotIt"));
  const logo = h("img", { class: "ann-logo", src: "/assets/img/logo-wide-480.webp", alt: "", width: 240, height: 164, decoding: "async",
    srcset: "/assets/img/logo-wide-240.webp 240w, /assets/img/logo-wide-288.webp 288w, /assets/img/logo-wide-480.webp 480w, /assets/img/logo-wide-720.webp 720w", sizes: "150px" });
  applyImage(logo, "home.annImage");
  const title = h("h2", { id: "ann-title", ...(a.title ? own(a) : {}) }, a.title || t("home.ann.region"));
  const steps = a.look === "how" ? h("div", { class: "ann-steps-wrap" }, howSteps()) : null;
  const d = h("dialog", { class: `ann-dialog ann-look-${a.look}`, "aria-labelledby": "ann-title", "data-ann-id": a.id },
    close,
    h("div", { class: "ann-top" }, h("div", { class: "ann-hero" }, logo, title), wave("ann-wave")),
    h("div", { class: "ann-inner" },
      a.body ? h("div", { class: "ann-text", html: toHtml(a.body), ...own(a) }) : null,
      steps,
      h("div", { class: "btn-row ann-actions" }, a.link ? h("a", { class: "btn btn-primary", ...linkAttrs(a.link.href), ...own(a) }, a.link.label) : null, ok)));
  // The page editor draws the pop-up's own words again (edit-layer.js › redrawPopups), so they can be clicked too.
  d.redraw = () => {
    close.setAttribute("aria-label", t("home.ann.close"));
    ok.textContent = t("home.ann.gotIt");
    if (!a.title) title.textContent = t("home.ann.region");
    if (steps) steps.replaceChildren(...[howSteps()].filter(Boolean));
  };
  for (const b of [close, ok]) b.addEventListener("click", () => closeDialog(d));
  d.addEventListener("click", (e) => { if (e.target === d) closeDialog(d); });   // a click on the dimmed page around it
  d.addEventListener("close", () => d.remove());
  document.body.appendChild(d);
  stageLogo(logo);
  openDialog(d, opener);
  return d;
}

/* An announcement's own words (its title, text and button) are written in its form in Operations › Settings ›
 * Announcements, not in the website's text: in the page editor, a click on them opens that form (edit-layer.js). */
function own(a) { return { "data-data": "", "data-edit-announcement": a.id }; }

/* For the page editor: each announcement this page can show, as a view in its list. */
export function announcementStates(list) {
  return (Array.isArray(list) ? list : []).map((a) => ({
    id: `ann-${a.id}`, labelKey: a.style === "popup" ? "editor.onpage.homeState.popup" : "editor.onpage.homeState.banner",
    labelVars: () => ({ name: a.title || t("home.ann.region") }),
    show: () => {
      document.querySelectorAll("dialog.ann-dialog[open], dialog.policy-dialog[open]").forEach((d) => closeDialog(d));
      if (a.style === "popup") openAnnouncement(a);
      else { showBanner(a); window.scrollTo({ top: 0 }); }
    },
  }));
}

/* One banner across the top, as visitors see it, whether or not this browser closed it before (the page editor). */
function showBanner(a) {
  document.querySelectorAll(`.ann-banner[data-ann-id="${CSS.escape(a.id)}"]`).forEach((el) => el.remove());
  let wrap = document.querySelector(".ann-banners:not(.is-preview)");
  if (!wrap) {
    wrap = h("div", { class: "ann-banners" });
    const after = document.getElementById("testing-bar") || document.querySelector(".skip-link");
    if (after) after.after(wrap); else document.body.prepend(wrap);
  }
  wrap.appendChild(bannerEl(a, { remember: false }));
}

/* After its form saved it: the announcement drawn again wherever it is showing. */
export function redrawAnnouncement(a) {
  for (const d of document.querySelectorAll(`dialog.ann-dialog[data-ann-id="${CSS.escape(a.id)}"]`)) {
    const open = d.open;
    if (open) closeDialog(d); else d.remove();
    if (open && a.style === "popup") openAnnouncement(a);
  }
  for (const el of document.querySelectorAll(`.ann-banner[data-ann-id="${CSS.escape(a.id)}"]`)) el.replaceWith(bannerEl(a, { remember: false }));
}

/* The preview in Settings: a banner shown at the top of the page (or `into` a box), without remembering anything. */
export function previewBanner(a, { into = null } = {}) {
  document.querySelectorAll(".ann-banners.is-preview").forEach((el) => el.remove());
  const wrap = h("div", { class: "ann-banners is-preview" }, bannerEl(a, { remember: false }));
  if (into) into.replaceChildren(wrap); else document.body.prepend(wrap);
  wrap.scrollIntoView({ block: into ? "nearest" : "start" });
  return wrap;
}
