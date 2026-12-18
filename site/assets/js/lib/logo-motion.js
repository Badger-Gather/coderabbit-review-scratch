/* The Badger SPILL logo, moving. The picture is shown twice and cut along the edge of the milk (base.css), so the
 * bottle with the cow on it tips about its mouth while the spilled milk stays on the floor, glugs, ripples and
 * splashes. Only transforms and opacity move, so the browser animates it without redrawing.
 *
 * The logo moves only on a click, like every other marked icon: a logo inside a link glugs on a click, and any
 * other logo says hello on its first click and plays the next of three moves on each click after that. Coming
 * into view, a pointer over it and keyboard focus never move it. Nothing moves for anyone who asks for less
 * motion. A picture other than the logo (an editor's choice) is left as it is, and a logo an editor later
 * replaces goes back to a plain picture. The header brand's logo is watched for one more thing — three
 * quick taps on it rain cows (cow-rain.js), the mascot's deliberate exception to the click rule. */

import { h } from "./dom.js";
import { watchBrand } from "./cow-rain.js";

const LOGO_SRC = /\/assets\/img\/logo-wide-(240|288|480|720)\.(?:png|webp)(\?.*)?$/;
const motionPreference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
const reduceMotion = () => !!motionPreference?.matches;
const isLogo = (img) => img.tagName === "IMG" && LOGO_SRC.test(img.getAttribute("src") || "") && !img.getAttribute("alt");

// Each move: its length, the bottle's tilt in degrees and the milk's stretch [x, y] at points through it (fractions
// of the move), and when the puddle ripples or splashes (with how many drops).
const MOVES = {
  hello: { duration: 3400,   // tips to pour, glugs twice while it holds, settles with a little rock
    tilt: [[0, 0], [0.16, 4], [0.3, 3.4], [0.42, 4.2], [0.56, 3.6], [0.72, -1.4], [0.84, 0.6], [0.93, -0.2], [1, 0]],
    milk: [[0, 1, 1], [0.18, 1.03, 1.07], [0.3, 1.01, 1.02], [0.44, 1.04, 1.08], [0.58, 1.01, 1.02], [0.74, 0.99, 0.98], [1, 1, 1]],
    ripples: [0.2, 0.46], splashes: [] },
  glug: { duration: 1100,    // one glug, for a pointer or the keyboard reaching the link
    tilt: [[0, 0], [0.3, 3], [0.62, -1], [0.82, 0.4], [1, 0]],
    milk: [[0, 1, 1], [0.34, 1.03, 1.06], [0.7, 0.995, 0.99], [1, 1, 1]],
    ripples: [0.3], splashes: [] },
  splash: { duration: 1300,  // a quick tip and drops jumping out of the puddle
    tilt: [[0, 0], [0.18, 2.5], [0.45, -0.8], [0.7, 0.3], [1, 0]],
    milk: [[0, 1, 1], [0.2, 1.04, 1.08], [0.5, 0.99, 0.98], [1, 1, 1]],
    ripples: [0.2], splashes: [[0.18, 3]] },
  seesaw: { duration: 1200,  // rocks on its mouth like a seesaw
    tilt: [[0, 0], [0.18, 6], [0.42, -3], [0.62, 2], [0.8, -0.8], [1, 0]],
    milk: [[0, 1, 1], [0.2, 1.03, 1.07], [0.44, 0.99, 0.97], [0.64, 1.02, 1.04], [1, 1, 1]],
    ripples: [0.2], splashes: [] },
  pour: { duration: 1800,    // tips right up and empties a little more
    tilt: [[0, 0], [0.2, 8], [0.4, 7.2], [0.6, 7.6], [0.78, -1.6], [0.9, 0.5], [1, 0]],
    milk: [[0, 1, 1], [0.22, 1.05, 1.1], [0.36, 1.02, 1.03], [0.5, 1.06, 1.12], [0.64, 1.01, 1.02], [0.8, 0.99, 0.98], [1, 1, 1]],
    ripples: [0.25, 0.5], splashes: [[0.25, 2], [0.5, 3]] },
};
const CLICK_MOVES = ["splash", "seesaw", "pour"];

const staged = new WeakMap();
/* A preference change cancels active and delayed decoration without changing the picture. */
motionPreference?.addEventListener("change", () => {
  if (!reduceMotion()) return;
  for (const stage of document.querySelectorAll(".logo-stage")) {
    for (const a of stage.getAnimations({ subtree: true })) a.cancel();
    const state = staged.get(stage);
    if (state) { state.anims.clear(); state.busyUntil = 0; }
    for (const part of stage.querySelectorAll(".logo-ripple, .logo-drop")) part.remove();
  }
});
/* Every logo on the page (a page calls this once its own text and pictures are in place). */
export function stageLogos(root = document) {
  for (const img of root.querySelectorAll("img")) if (isLogo(img)) stageLogo(img);
}

/* One logo: returns what now stands in its place (the logo in parts, or the picture itself when it isn't the logo). */
export function stageLogo(img) {
  const already = img.closest && img.closest(".logo-stage");
  if (already) return already;
  if (!isLogo(img) || !img.animate) return img;
  const stage = h("span", { class: `${img.className} logo-stage`.trim() });
  stage.hidden = img.hidden;
  const s = { bottle: img, className: img.className, anims: new Map(), busyUntil: 0 };
  const milk = img.cloneNode();
  for (const a of ["id", "data-img", "hidden"]) milk.removeAttribute(a);
  milk.className = "logo-layer logo-milk";
  milk.setAttribute("aria-hidden", "true");
  s.milk = milk;
  img.className = "logo-layer logo-bottle";
  img.hidden = false;
  if (img.parentNode) img.replaceWith(stage);
  stage.append(img, milk);
  staged.set(stage, s);

  // An editor changing the picture: a new logo size keeps the parts in step; any other picture ends the parts.
  s.watch = new MutationObserver(() => {
    if (!isLogo(img)) { unstage(stage); return; }
    for (const a of ["src", "srcset", "sizes"]) { if (img.hasAttribute(a)) milk.setAttribute(a, img.getAttribute(a)); else milk.removeAttribute(a); }
  });
  s.watch.observe(img, { attributes: true, attributeFilter: ["src", "srcset", "sizes", "alt"] });

  const link = stage.parentNode && stage.parentNode.closest ? stage.parentNode.closest("a, button") : null;
  if (link) {
    link.addEventListener("click", () => { if (performance.now() > s.busyUntil) play(stage, "glug"); });
    // The header brand keeps one extra trick of its own: three quick taps on it rain cows (cow-rain.js).
    if (link.matches(".site-brand, .portal-brand")) watchBrand(link);
  } else {
    stage.classList.add("is-playful");
    let clicks = 0;
    stage.addEventListener("click", () => {
      play(stage, clicks === 0 ? "hello" : CLICK_MOVES[(clicks - 1) % CLICK_MOVES.length]);
      clicks += 1;
    });
  }
  return stage;
}

function unstage(stage) {
  const s = staged.get(stage);
  if (!s) return;
  staged.delete(stage);
  s.watch.disconnect();
  for (const a of s.anims.values()) a.cancel();
  s.bottle.className = s.className;
  s.bottle.hidden = stage.hidden;
  stage.replaceWith(s.bottle);
}

/* A move starts from wherever the logo is, so a click in the middle of one never makes it jump. */
function play(stage, name) {
  const s = staged.get(stage);
  if (!s) return;
  const m = MOVES[name];
  if (reduceMotion()) return;
  const parts = [
    [s.bottle, m.tilt.map(([offset, deg]) => ({ offset, transform: `rotate(${deg}deg)`, easing: "ease-in-out" }))],
    [s.milk, m.milk.map(([offset, x, y]) => ({ offset, transform: `scale(${x}, ${y})`, easing: "ease-in-out" }))]];
  for (const [el, frames] of parts) {
    const now = getComputedStyle(el).transform;
    if (now && now !== "none") frames[0].transform = now;
    if (s.anims.has(el)) s.anims.get(el).cancel();
    s.anims.set(el, el.animate(frames, { duration: m.duration }));
  }
  s.busyUntil = performance.now() + m.duration;
  for (const at of m.ripples) setTimeout(() => ripple(stage), at * m.duration);
  for (const [at, count] of m.splashes) setTimeout(() => splash(stage, count), at * m.duration);
}

/* A ring spreading across the puddle (for less motion: the ring only fades in and out). */
function ripple(stage, still = false) {
  if (reduceMotion() || !stage.isConnected || stage.querySelectorAll(".logo-ripple").length > 3) return;
  const r = h("span", { class: "logo-ripple", "aria-hidden": "true" });
  stage.append(r);
  const a = still
    ? r.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.3 }, { opacity: 0 }], { duration: 900 })
    : r.animate([{ transform: "scale(0.25)", opacity: 0.9 }, { transform: "scale(1.15)", opacity: 0 }], { duration: 750, easing: "cubic-bezier(.2,.7,.3,1)" });
  a.onfinish = a.oncancel = () => r.remove();
}

/* Drops of milk jumping out of the puddle and falling back. Distances are in the drop's own size, so they scale with
 * the logo. */
function splash(stage, count) {
  if (reduceMotion() || !stage.isConnected || stage.querySelectorAll(".logo-drop").length > 8) return;
  for (let i = 0; i < count; i++) {
    const drop = h("span", { class: "logo-drop", "aria-hidden": "true" });
    drop.style.left = `${86 + i * 3 + Math.random() * 2}%`;
    stage.append(drop);
    const dx = (i - (count - 1) / 2) * 140 + Math.random() * 60 - 30, up = 260 + Math.random() * 140;
    const a = drop.animate([
      { transform: "translate(0, 0) scale(0.4)", opacity: 0, easing: "cubic-bezier(.2,.7,.4,1)" },
      { transform: `translate(${dx * 0.55}%, -${up}%) scale(1)`, opacity: 1, offset: 0.45, easing: "cubic-bezier(.5,0,.8,.5)" },
      { transform: `translate(${dx}%, 20%) scale(0.6)`, opacity: 0 }],
    { duration: 760 + i * 60, delay: i * 40, fill: "backwards" });
    a.onfinish = a.oncancel = () => drop.remove();
  }
}
