/* The icon-motion rules are enforced in code, not only described in the handoff: dom.js marks the
 * retained set and a click is its one trigger — each click plays the single marked icon closest to
 * the click point — base.css refuses to animate an unmarked icon, the logo keeps all its moves and
 * moves only on a click too, and How It Works hover motion is limited to the retained stage icons
 * and to the icon itself. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("only the inventoried state and action icons are marked for motion", () => {
  const dom = read("site/assets/js/lib/dom.js");
  const block = dom.match(/const ICON_MOTION_KEYS = new Set\(\[([\s\S]*?)\]\);/);
  assert.ok(block, "dom.js names the retained icon set");
  const keys = [...block[1].matchAll(/"([A-Za-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(keys, [
    "alert", "bell", "check", "clock", "download", "eye", "eyeoff", "flag", "flask", "jug", "lock",
    "pulse", "refresh", "send", "shield", "upload",
  ]);
  assert.match(dom, /addEventListener\("click", \(e\) => playClosestIcon\(e\.clientX, e\.clientY\)\)/, "a click is the one trigger, playing the marked icon closest to the click point");
  assert.doesNotMatch(dom, /IntersectionObserver/, "appearing on screen never moves a marked icon");
  assert.doesNotMatch(dom, /pointerenter/, "hover never replays a marked icon");
  assert.doesNotMatch(dom, /focusin/, "keyboard focus never replays a marked icon");
});

test("the logo keeps all its moves and moves only on a click", () => {
  const logo = read("site/assets/js/lib/logo-motion.js");
  assert.doesNotMatch(logo, /IntersectionObserver/, "the logo never moves for coming into view");
  assert.doesNotMatch(logo, /pointerenter/, "the logo never glugs for a pointer reaching its link");
  assert.doesNotMatch(logo, /addEventListener\("focus"/, "the logo never glugs for keyboard focus");
  assert.match(logo, /addEventListener\("click"/, "a click is the logo's one trigger");
  for (const move of ["hello", "glug", "splash", "seesaw", "pour"]) {
    assert.match(logo, new RegExp(`${move}: \\{ duration`), `the ${move} move still ships`);
  }
});

test("CSS and How It Works motion honour the same inventory", () => {
  const css = read("site/assets/css/base.css");
  assert.match(css, /svg\.i-press:not\(\[data-i-motion="play"\]\)/, "an unmarked icon stays still even with the press class");

  const motion = read("site/assets/js/lib/process-motion.js");
  assert.doesNotMatch(motion, /a-stage|how-uhs-heart|onHover/, "How It Works adds no separate stage or UHS icon hover motion");
  assert.match(motion, /playedRoots/, "the delivery illustration still plays only once for a root");
  assert.match(motion, /IntersectionObserver/, "the delivery illustration is visibility-driven");
});
