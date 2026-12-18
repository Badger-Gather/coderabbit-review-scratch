/* Q-1262 (12 December 2026): wizard directional slides and smooth fold height.
 * Next enters from the direction of travel, Back reversed, at the house band's 250ms
 * (never the video's 350ms); folds animate height to auto via interpolate-size.
 * Focus movement and the one-question pattern are the wizard's own and unchanged —
 * the slide is fire-and-forget WAAPI, stilled under reduced motion. Static contract
 * checks; rendered pairs are the harness's job at set assembly. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("wizard steps slide in the direction of travel, in the duration band", () => {
  const js = read("site/assets/js/portal/wizard.js");
  assert.match(js, /const dir = i > shownAt \? 1 : i < shownAt \? -1 : 0;/, "direction comes from travel, not from which button was pressed");
  assert.match(js, /translateX\(\$\{dir \* 24\}px\)/, "Next enters from the right, Back from the left");
  assert.match(js, /\{ duration: 250, easing: "cubic-bezier\(\.2,\.8,\.2,1\)", fill: "backwards" \}/, "the slide is 250ms — the house band, not 350ms");
  assert.doesNotMatch(js, /duration: 350/, "the video's 350ms never ships");
  assert.match(js, /if \(dir !== 0 && !lessMotion && typeof stepEl\.animate === "function"\)/, "the first step never slides, and reduced motion stills it");
  assert.match(js, /heading\.tabIndex = -1; heading\.focus\(\);/, "focus movement is the wizard's own, unchanged by the slide");
});

test("folds open smoothly to their natural height", () => {
  const css = read("site/assets/css/portal.css");
  assert.match(css, /details\.fold-card \{ interpolate-size: allow-keywords; \}/, "height may animate to and from auto");
  assert.match(css, /details\.fold-card::details-content \{ transition: height 0\.25s ease-out/, "::details-content carries the 250ms height transition");
  assert.match(css, /details\.fold-card\[open\]::details-content \{ height: auto; opacity: 1; \}/, "an open fold stands at its natural height");
  // Set-21 fix (13 December 2026): the discrete content-visibility step must not ride
  // in the shared transition — Chromium held freshly opened fold content at
  // content-visibility: hidden through the first frame after opening. It belongs only
  // to the closed side, whose after-change style governs the shrink on close.
  assert.doesNotMatch(css, /details\.fold-card::details-content \{ transition:[^}]*content-visibility/, "opening never waits on a content-visibility step");
  assert.match(css, /details\.fold-card:not\(\[open\]\)::details-content \{ transition:[^}]*content-visibility 0\.25s allow-discrete/, "closing keeps the step, on the closed side only");
});
