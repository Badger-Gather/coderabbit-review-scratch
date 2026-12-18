/* The walkthroughs: a card that moves from one part of the page to the next, a ring around each, everything else
 * dimmed (walk(), below). Two use it.
 *
 * The tutorials (help.js, tutorials.js): one for each task a coordinator or supporter does, the SPILL tutorial among
 * them, each walked through the screens it is about in the tutorials' practice copy (tutorial.js), so every step can be
 * shown filled in and nothing is real, saved or sent. The owner, 17 October 2026: "When you click How A SPILL Works the
 * tutorial doesn't actually activate" (away from a SPILL it had nothing to point at), and "when you are in a tutorial
 * the website should load into a testing environment for just the tutorial, show you everything and then have you
 * exit the testing environment". The SPILL tutorial is offered once, the first time a coordinator opens a SPILL
 * (coachPrompt), and opened from "Tutorial" above the steps, from Help in the More menu, or from Help & Tutorials.
 *
 * Show Me Around (shell.js openTour): Today, the three places, the bell, search, the pencil, Help & Tutorials and
 * More, each pointed at where it sits on the screen (the owner, 16 October 2026: "sometimes when I am taking the tour,
 * it doesn't actually walk me through the site" — both were cards in the middle of the screen until then).
 *
 * Whether each was offered is remembered on this device only (a convenience). Their words can be edited while they
 * are open: the on-page editor redraws them (d.redraw) and stays usable over them. */

import { h, t, openDialog, closeDialog, announce } from "./ui.js";
import { inSandbox } from "../lib/api.js";
import { iconSvg } from "/shared/icons.mjs";

const KEY = "spill.coach.v1";
export const coachSeen = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return true; } };
export const markCoachSeen = () => { try { localStorage.setItem(KEY, "1"); } catch { /* storage unavailable: fine */ } };
const shown = (el) => (el && el.getClientRects().length ? el : null);

/* Offered once, above the steps, to a coordinator who hasn't seen it on this device (never inside a tutorial).
 * `start` opens the SPILL tutorial. */
export function coachPrompt(start) {
  if (coachSeen() || inSandbox()) return null;
  const go = h("button", { type: "button", class: "btn btn-small btn-primary" }, t("coord.coach.start"));
  const later = h("button", { type: "button", class: "btn btn-small btn-quiet" }, t("portal.tour.later"));
  // One line (the owner, 28 November 2026): icon, heading and both actions in a single row
  // (portal.css › .coach-prompt), wrapping only where the row cannot fit. The descriptive line
  // that sat after the heading was removed later the same day, at the owner's direction; its words
  // (coord.coach.promptBody) still serve as the tutorial's summary in the tutorials list.
  const card = h("aside", { class: "card tour-prompt coach-prompt", "aria-labelledby": "coach-prompt-h" },
    h("span", { class: "i tour-i", "aria-hidden": "true", html: iconSvg("compass", { size: 26, strokeWidth: 2 }) }),
    h("h2", { id: "coach-prompt-h" }, t("coord.coach.promptHeading")), h("div", { class: "btn-row" }, go, later));
  go.addEventListener("click", (e) => { markCoachSeen(); card.remove(); start(e.currentTarget); });
  later.addEventListener("click", () => { markCoachSeen(); card.remove(); announce(t("coord.coach.whereLater")); });
  return card;
}

/* One walk: `stops` in order; `words(stop)` its heading and body (HTML); `locate(stop)` what it points at, or a promise
 * of it while a tutorial opens the screen it is on (null: the card waits in the middle of the screen); `extra` sits
 * under the counter; `doneLabel` names the last button; `keepOpen` lets it stay open while the page beneath changes. */
export function walk({ stops, words, locate, extra = null, closeLabel, pos: posText, opener = null, onClose = null, className = "", doneLabel = "", keepOpen = false, movingLabel = "" }) {
  let i = 0;
  let target = null;
  let drawing = 0;

  // (an id, so base.css's rule hiding empty divs leaves it alone)
  const ring = h("div", { class: "coach-ring", id: "coach-ring", "aria-hidden": "true" });
  const pos = h("p", { class: "coach-pos" });
  const title = h("h2", { id: "coach-title", tabindex: "-1" });
  const body = h("div", { class: "coach-body", id: "coach-body" });
  const back = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("portal.steps.back"));
  const next = h("button", { type: "button", class: "btn btn-primary btn-small btn-push" });
  const close = h("button", { type: "button", class: "icon-btn coach-x", "aria-label": closeLabel, "data-tip": closeLabel,
    html: iconSvg("close", { size: 20, strokeWidth: 2.4 }) });
  // While a tutorial sets up or opens the next screen: a small spinner and what is happening.
  const moving = h("p", { class: "coach-moving", role: "status" }, h("span", { class: "coach-spinner", "aria-hidden": "true" }), h("span", {}, movingLabel));
  moving.hidden = true;
  const card = h("div", { class: "coach-card" },
    h("div", { class: "coach-top" }, pos, close), extra, moving, title, body,
    h("div", { class: "btn-row coach-buttons" }, back, next));
  const d = h("dialog", { class: `coach ${className}`.trim(), "aria-labelledby": "coach-title", "aria-describedby": "coach-body", "data-keep-open": keepOpen ? "" : null }, ring, card);

  // Where the card goes: under what it points at if there is room, else above it, else at the bottom —
  // above the pencil or the editing panel (on-top.js), which sit over the walkthrough, so they never
  // cover its buttons. That landing stands whenever it leaves what it points at uncovered. When it
  // would cover it — a tall panel in a short window, where the space the tools take at the bottom
  // leaves room neither under nor over the panel — the card looks for a landing that leaves it
  // uncovered: under, over, then beside, clear of the tools if one manages that too; and if every
  // landing covers some of it, the one that covers least.
  let placed = null;
  const place = () => {
    if (!target || !target.isConnected) return;
    const r = target.getBoundingClientRect();
    placed = { top: r.top, left: r.left, width: r.width, height: r.height };
    const pad = 6, gap = 14, vw = document.documentElement.clientWidth;
    const tools = [...d.querySelectorAll("[data-on-top]")].map((el) => el.getBoundingClientRect()).filter((b) => b.width && b.height);
    const vh = Math.min(window.innerHeight, ...tools.map((b) => b.top - 8));
    /* The ring moves by transform, never by top/left (Q-1261, 12 December 2026): its place is a
     * translate from the corner; its size is set outright, so only the move is composited. */
    Object.assign(ring.style, { transform: `translate(${r.left - pad}px, ${r.top - pad}px)`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    const ch = card.offsetHeight, cw = card.offsetWidth;
    let top = vh - ch - 12;
    if (r.bottom + pad + gap + ch <= vh - 12) top = r.bottom + pad + gap;
    else if (r.top - pad - gap - ch >= 12) top = r.top - pad - gap - ch;
    top = Math.max(12, top);
    let left = Math.min(Math.max(12, r.left), vw - cw - 12);
    const hit = (b, x) => b.left < x.right && b.right > x.left && b.top < x.bottom && b.bottom > x.top;
    const at = (top, left) => ({ top, left, right: left + cw, bottom: top + ch });
    if (hit(at(top, left), r)) {
      const full = window.innerHeight;
      const clampTop = (n) => Math.min(Math.max(12, n), Math.max(12, full - ch - 12));
      const clampLeft = (n) => Math.min(Math.max(12, n), Math.max(12, vw - cw - 12));
      const tries = [
        at(clampTop(r.bottom + pad + gap), clampLeft(r.left)),
        at(clampTop(r.top - pad - gap - ch), clampLeft(r.left)),
        at(clampTop(r.top), clampLeft(r.right + pad + gap)),
        at(clampTop(r.top), clampLeft(r.left - pad - gap - cw)),
      ];
      const clear = tries.filter((b) => !hit(b, r));
      const coverOf = (b, x) => Math.max(0, Math.min(b.right, x.right) - Math.max(b.left, x.left)) * Math.max(0, Math.min(b.bottom, x.bottom) - Math.max(b.top, x.top));
      const covered = (b) => coverOf(b, r);
      // A pointed-at thing that runs off the screen has no clear landing anywhere: the bottom
      // landing stands, so its heading stays in view at the top of the screen. Otherwise, when
      // every landing covers some of it, one that leaves its first line — its heading — in view
      // wins over one that covers less of its tail.
      const heading = { top: r.top, left: r.left, right: r.right, bottom: Math.min(r.bottom, r.top + 44) };
      const headed = tries.filter((b) => !coverOf(b, heading));
      const pick = clear.find((b) => !tools.some((tb) => hit(b, tb))) || clear[0]
        || (r.bottom > full - 12 || r.top < 12 ? null : (headed.length ? headed : tries).reduce((a, b) => (covered(b) < covered(a) ? b : a)));
      if (pick) { top = pick.top; left = pick.left; }
    }
    card.style.top = `${top}px`;
    card.style.left = `${left}px`;
  };
  let frame = 0;
  const soon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(place); };
  const resized = typeof ResizeObserver === "function" ? new ResizeObserver(soon) : null;
  // Scroll and resize events and the observers above do not catch every way the pointed-at
  // element moves: content above it on the page can grow or shrink after the ring is placed
  // (late-loading content, an editor redraw), which moves the element without resizing it and
  // without scrolling — the ring is left pointing at where the element was. While the walk is
  // open, watch the element's position each frame and land the ring again whenever it has moved.
  let tracking = 0;
  const track = () => {
    tracking = requestAnimationFrame(track);
    if (!target || !target.isConnected || !placed) return;
    const r = target.getBoundingClientRect();
    if (Math.abs(r.top - placed.top) > 0.5 || Math.abs(r.left - placed.left) > 0.5
      || Math.abs(r.width - placed.width) > 0.5 || Math.abs(r.height - placed.height) > 0.5) place();
  };

  // quiet: drawn again in place (new words from the editor), without moving focus or announcing. While a tutorial
  // opens the next screen the card says so and its buttons wait; only the newest press is drawn.
  const draw = async ({ quiet = false } = {}) => {
    const mine = ++drawing;
    const s = stops[i];
    // New words only (the editor): it points at the same thing, unless the page beneath was drawn again.
    let el = quiet && target && target.isConnected ? target : locate(s);
    if (el && typeof el.then === "function") {
      d.classList.add("is-moving");
      if (!target) d.classList.add("is-centred");
      moving.hidden = !movingLabel;
      back.disabled = next.disabled = true;
      try { el = await el; } catch { el = null; }
      if (mine !== drawing || !d.isConnected) return;
      d.classList.remove("is-moving");
      moving.hidden = true;
      back.disabled = next.disabled = false;
    }
    if (resized && target) resized.unobserve(target);
    target = shown(el);
    d.classList.toggle("is-centred", !target);
    pos.textContent = posText(String(i + 1), String(stops.length));
    const w = words(s);
    title.textContent = w.heading;
    body.innerHTML = w.html;
    back.hidden = i === 0;
    back.textContent = t("portal.steps.back");
    next.textContent = i === stops.length - 1 ? doneLabel || t("portal.tour.done") : t("portal.tour.next");
    card.style.top = card.style.left = "";
    if (target) {
      // Bring it into view near the top of the screen, then point at it. If the card would not
      // fit under it there, bring it higher — never above the sticky header — so the card can
      // land under what it points at instead of over it. A thing taller than the screen keeps
      // the usual view: no scroll puts its end on the screen, and its card captions it.
      const r0 = target.getBoundingClientRect();
      let aim = Math.min(140, window.innerHeight * 0.18);
      if (r0.height <= window.innerHeight - 24) {
        const need = window.innerHeight - 12 - card.offsetHeight - 20 - r0.height;
        if (need < aim) {
          const header = document.querySelector(".portal-header");
          aim = Math.max(header ? header.getBoundingClientRect().bottom + 12 : 12, need);
        }
      }
      window.scrollBy({ top: r0.top - aim, behavior: "instant" });
      if (resized) resized.observe(target);
      place();
    }
    if (quiet) return;
    title.focus();
    announce(body.textContent);
  };
  d.redraw = () => draw({ quiet: true });
  const go = (n) => { i = Math.max(0, Math.min(stops.length - 1, n)); draw(); };

  back.addEventListener("click", () => go(i - 1));
  next.addEventListener("click", () => { if (i < stops.length - 1) go(i + 1); else closeDialog(d); });
  close.addEventListener("click", () => closeDialog(d));
  d.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea, select, [data-on-top]")) return;
    if (e.key === "ArrowRight") { e.preventDefault(); if (i < stops.length - 1) go(i + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); if (i > 0) go(i - 1); }
  });
  window.addEventListener("scroll", soon, { passive: true });
  window.addEventListener("resize", soon);
  d.addEventListener("close", () => {
    drawing++;
    window.removeEventListener("scroll", soon);
    window.removeEventListener("resize", soon);
    if (resized) resized.disconnect();
    cancelAnimationFrame(frame);
    cancelAnimationFrame(tracking);
    if (onClose) onClose();
    d.remove();
  });
  document.body.appendChild(d);
  // The card's own size moves with its words (and the fonts they are set in): when it changes size,
  // land it again, as a change in the pointed-at element's size already does.
  if (resized) resized.observe(card);
  openDialog(d, opener || undefined);
  tracking = requestAnimationFrame(track);
  draw();
  return d;
}
