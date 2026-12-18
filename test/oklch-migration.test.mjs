/* Q-1300, 12 December 2026: colour interpolation moved from sRGB to OKLCH. Endpoint and token
 * colours did not change — only the space mixes and gradients interpolate through. This test
 * pins the method: no sRGB mix returns in scope, every colour gradient carries the OKLCH hint,
 * and the one named remainder stays the only one. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

const CSS_FILES = fs.readdirSync(path.join(root, "site/assets/css"))
  .filter((f) => f.endsWith(".css"))
  .map((f) => `site/assets/css/${f}`);
// CSS colour values carried as strings in JS: style, not colour computation.
const JS_STYLE_FILES = [
  "site/assets/js/lib/process-vector.js",
  "site/assets/js/portal/people.js",
];
/* The one remainder, allow-listed with its reason: site/shared/email-waves.mjs computes GIF
 * colours in JS (its mix() mirrors the old sRGB mix for the email wave picture, whose derived
 * colour is baked into the picture's name). It is colour computation, not a CSS mix, so the
 * CSS method change does not reach it. */
const REMAINDER = "site/shared/email-waves.mjs";

test("no color-mix(in srgb) remains in the in-scope CSS and JS style files", () => {
  for (const f of [...CSS_FILES, ...JS_STYLE_FILES]) {
    assert.ok(!read(f).includes("color-mix(in srgb"), `${f} still mixes in srgb`);
  }
});

test("the email-waves remainder is the only srgb mix left under site/", () => {
  const hits = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(css|js|mjs)$/.test(e.name) && fs.readFileSync(p, "utf8").includes("color-mix(in srgb")) {
        hits.push(path.relative(root, p));
      }
    }
  };
  walk(path.join(root, "site"));
  assert.deepEqual(hits, [REMAINDER]);
});

test("every colour gradient interpolates in oklch; only the mask gradient is exempt", () => {
  for (const f of CSS_FILES) {
    for (const line of read(f).split("\n")) {
      if (!line.includes("gradient(") || line.includes("mask-image")) continue;
      assert.ok(line.includes("in oklch"), `${f}: gradient without OKLCH hint: ${line.trim().slice(0, 80)}`);
    }
  }
});

test("endpoint token colours are the unchanged defaults", () => {
  const base = read("site/assets/css/base.css");
  assert.match(base, /--c-primary: #7aaac6; --c-ink: #2a374b; --c-accent: #e6a0ca; --c-bg: #f2ebe1; --c-surface: #ffffff;/);
  assert.match(base, /--c-muted: #4a5568; --c-link: #1f5a80; --c-button-text: #2a374b; --c-focus: #1f5a80; --c-danger: #a1262b;/);
  assert.match(base, /--c-success: #256a46; --c-panel: #fffaf3;/);
  assert.match(base, /html\.a11y-theme-dark \{\s+--c-bg: #1d2536; --c-surface: #283144; --c-panel: #333e55; --c-ink: #e9edf5; --c-primary: #87b2cf;/);
});
