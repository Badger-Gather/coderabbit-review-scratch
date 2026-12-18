/* Cow rain: the header mascot's one trick, at the owner's direction (7 December 2026). Three taps or clicks
 * on the header brand — the cow over the wordmark — inside a second, and the site's own cow picture rains
 * down the page. One or two taps are ordinary use of the home link and do nothing special. The rain is an
 * overlay only: it takes no clicks, moves nothing under it, clears itself away, and can be set off again
 * once it has finished. Nothing at all happens for anyone who asks for less motion, by the system setting
 * or by SPILL's own — the same dual check the homepage form uses. This is a deliberate exception to the
 * click-animation rule for the mascot itself; every other icon keeps that rule.
 *
 * The shape of the shower is the owner's correction of the same day: one even rain, not a scatter. Every
 * cow in a shower is the same size, starts from an even row of places across the width, and falls
 * straight down at the same speed — no spin, no drift, no random sizes. And the rain keeps out of the
 * header: the layer begins at the header's lower edge, measured from the header as it stands, so the
 * header and the mascot in it stay clear of the cows however tall the header is on the screen at hand. */

import { h } from "./dom.js";

const COW_SRC = "/assets/img/cow-480.webp";
const COW_COUNT = 24;
const TAP_WINDOW_MS = 1000;   // the whole triple tap, first tap to third, fits inside one second
const SWALLOW_MS = 600;       // a click arriving this soon after a counted tap belongs to the sequence
const TAP_KEY = "spill-cow-taps-v1";
/* One size for the whole shower: 72px on a wide screen, less on a narrow one so the herd still fits the
 * width (never under 44px) — every cow in a shower is identical either way. The picture's own proportions
 * (480×338, the size the site's markup gives it) set the height that travels with the width. */
const COW_MAX_W = 72, COW_MIN_W = 44;
const COW_H_PER_W = 338 / 480;
const FALL_SPEED = 0.32;      // px per millisecond, the same for every cow on every screen
const ORDER_STEP = 7;         // the columns start in a fixed interleaved order — every seventh column
                              // next — so neighbouring cows are never at the same height

const motionPreference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
const reduceMotion = () => !!motionPreference?.matches || document.documentElement.classList.contains("a11y-reduce-motion");

/* The tap count rides in session storage so a sequence survives the home link's own navigation: a first
 * tap on another page reloads the site at home, and the second and third taps land on the fresh page.
 * Storage failing (a browser that refuses it) only means the sequence has to happen on one page. */
function readTaps() {
  try {
    const t = JSON.parse(sessionStorage.getItem(TAP_KEY) || "null");
    if (t && typeof t.n === "number" && typeof t.first === "number" && typeof t.last === "number") return t;
  } catch { /* no storage: a fresh sequence */ }
  return { n: 0, first: 0, last: 0 };
}
function writeTaps(t) {
  try {
    if (t.n > 0) sessionStorage.setItem(TAP_KEY, JSON.stringify(t));
    else sessionStorage.removeItem(TAP_KEY);
  } catch { /* no storage: nothing to carry */ }
}

/* Watch one header brand link: count its taps, keep the sequence's later clicks from navigating away
 * before the rain can start, and set the rain off on the third. The first click is never touched — the
 * link home works exactly as it always has. */
export function watchBrand(link) {
  if (!link || link.dataset.cowWatch) return;
  link.dataset.cowWatch = "1";
  let swallowUntil = 0;
  const tap = () => {
    const now = Date.now();
    let t = readTaps();
    if (now - t.first > TAP_WINDOW_MS || now - t.last > TAP_WINDOW_MS) t = { n: 0, first: now, last: now };
    t.n += 1;
    t.last = now;
    if (t.n >= 2) swallowUntil = now + SWALLOW_MS;
    if (t.n >= 3) {
      writeTaps({ n: 0, first: 0, last: 0 });
      cowRain(link);
    } else {
      writeTaps(t);
    }
  };
  link.addEventListener("pointerdown", tap);
  link.addEventListener("click", (e) => {
    if (e.detail === 0) tap();   // keyboard activation arrives as a click with no pointer behind it
    if (Date.now() <= swallowUntil) e.preventDefault();
  });
}

let raining = false;

/* The rain itself: a fixed layer that starts at the header's lower edge — measured from the tapped
 * brand's own header as it stands, the way home.js and the portal coach measure the header, never a
 * hard-coded height — and runs to the bottom of the screen. No click can land on it. Inside, one even
 * shower: the cows stand in an even row of columns across the layer, each the same size, each falling
 * straight down at the same speed, fading in over the first cow-height of the fall. Their starts spread
 * evenly over one whole fall in a fixed interleaved column order, so at any moment the herd stands at
 * every height at once — an even shower, never a wave marching across in step. Each cow removes
 * itself when it lands, the layer removes itself after the last one, and the trick can be set off
 * again once it has finished. */
export function cowRain(from) {
  if (raining || reduceMotion() || !document.body || !document.body.animate) return;
  const header = (from && from.closest ? from.closest("header") : null)
    || document.querySelector("header.site-nav, .portal-header");
  const layerTop = header ? Math.max(0, Math.round(header.getBoundingClientRect().bottom)) : 0;
  raining = true;
  /* data-keep is the site's own mark for a div that must keep its box while it stands empty (the
   * empty-div rule in base.css would otherwise hide the layer in the moment before the first cow
   * lands in it, and the layer's width and height — the shower's measure — would read as nothing). */
  const layer = h("div", { class: "cow-rain", "aria-hidden": "true", "data-keep": "" });
  layer.style.top = `${layerTop}px`;
  document.body.append(layer);
  const W = layer.clientWidth, H = layer.clientHeight;
  const size = Math.max(COW_MIN_W, Math.min(COW_MAX_W, Math.floor(W / 10)));
  const cowH = Math.round(size * COW_H_PER_W);
  const duration = Math.round(H / FALL_SPEED);
  const step = Math.round(duration / COW_COUNT);   // the starts spread evenly over one whole fall
  let landed = 0;
  const settle = (cow) => {
    if (cow.dataset.landed) return;
    cow.dataset.landed = "1";
    cow.remove();
    if (++landed >= COW_COUNT) { layer.remove(); raining = false; }
  };
  for (let i = 0; i < COW_COUNT; i++) {
    const cow = h("img", { class: "cow-rain-cow", src: COW_SRC, alt: "", draggable: "false", width: String(size), height: String(cowH) });
    cow.style.width = `${size}px`;
    cow.style.left = `${Math.round(((i + 0.5) * W) / COW_COUNT - size / 2)}px`;
    layer.append(cow);
    const anim = cow.animate([
      { transform: "translate3d(0, 0, 0)", opacity: 0 },
      { transform: `translate3d(0, ${cowH}px, 0)`, opacity: 1, offset: Math.min(0.5, cowH / H) },
      { transform: `translate3d(0, ${H}px, 0)`, opacity: 1 },
    ], { duration, delay: ((i * ORDER_STEP) % COW_COUNT) * step, easing: "cubic-bezier(.45,.02,.75,.6)", fill: "backwards" });
    anim.onfinish = () => settle(cow);
    anim.oncancel = () => settle(cow);
  }
}
