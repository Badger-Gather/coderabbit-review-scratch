/* Q-1206 (accessibility audit F-4 to F-13, 6 December 2026): the Medium and Low findings that
 * code and CSS can settle, stated as standing checks. F-1 and F-3 (the Highs) and F-9/F-13 were
 * established as already closed on production 56bade31 in the build handoff
 * (~/workspace/SPILL-Q1206-BUILD-HANDOFF-2026-12-13.md §1) and are not re-asserted here;
 * F-6 and F-7 are geometry findings proven by the axe rig run recorded in that handoff.
 * These checks read the shipped files only — no browser, no database. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function lum([r, g, b]) {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
const hex = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
function ratio(fgHex, bgHex) {
  const a = lum(hex(fgHex)), b = lum(hex(bgHex));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
const mixOver = (fg, alpha, bg) => fg.map((v, i) => Math.round(v * alpha + bg[i] * (1 - alpha)));
const toHex = (rgb) => rgb.map((v) => v.toString(16).padStart(2, "0")).join("");

test("F-4: the Partial tone colour reaches 4.5:1 as text on white, the page background and its own tint", () => {
  const base = read("site/assets/css/base.css");
  const light = base.slice(0, base.indexOf("--c-partial:", base.indexOf("--c-partial:") + 1)); // first (light) declaration
  const m = /--c-partial:\s*#([0-9a-f]{6})/i.exec(light);
  assert.ok(m, "the light theme declares --c-partial");
  const partial = m[1];
  assert.ok(ratio(partial, "ffffff") >= 4.5, `on white: ${ratio(partial, "ffffff").toFixed(2)}`);
  assert.ok(ratio(partial, "f2ebe1") >= 4.5, `on the page background: ${ratio(partial, "f2ebe1").toFixed(2)}`);
  const tint = toHex(mixOver(hex(partial), 0.17, [255, 255, 255])); // .why-score.why-tone-part's disc
  assert.ok(ratio(partial, tint) >= 4.5, `on its own 17% tint: ${ratio(partial, tint).toFixed(2)}`);
});

test("F-5: the record button's visible fraction leads its accessible name", () => {
  const js = read("site/assets/js/portal/people.js");
  assert.ok(js.includes("`${frac}: ${t(\"member.record.open\""),
    "recordCell prefixes the aria-label with the visible fraction, so the name contains the label a voice-control user sees");
});

test("F-8: the designed focus outline is on by default in the visitor prefs", async () => {
  const { A11Y_DEFAULTS, validateA11yPrefs } = await import("../site/shared/a11y-prefs.mjs");
  assert.equal(A11Y_DEFAULTS.focusOutline, true);
  assert.equal(validateA11yPrefs(null).focusOutline, true, "no stored choice still draws the outline");
  assert.equal(validateA11yPrefs(JSON.stringify({ v: 1, focusOutline: false })).focusOutline, false,
    "an explicit choice to turn it off still wins");
});

test("F-10: the sign-in pop-up logo button is named and not hidden from assistive technology", () => {
  const html = read("site/index.html");
  const m = /<button[^>]*id="signin-pop-logo"[^>]*>/.exec(html);
  assert.ok(m, "the logo button exists");
  assert.ok(!/aria-hidden/.test(m[0]), "not aria-hidden");
  assert.ok(/data-aria-label="portal\.brand"/.test(m[0]), "named from the editable portal.brand text");
});

test("F-11: the named programmatic-focus headings no longer suppress the outline", () => {
  const base = read("site/assets/css/base.css");
  const info = read("site/assets/css/info.css");
  const admin = read("site/assets/css/portal-admin.css");
  for (const sel of [".reminder-process:focus", ".status-main:focus", ".signin-heading:focus"])
    assert.ok(!new RegExp(sel.replace(/\./g, "\\.") + "[^}]*\\{[^}]*outline: none").test(base), `${sel} is not suppressed in base.css`);
  assert.ok(!/\.signin-pop \.signin-heading:focus\s*\{\s*outline: none/.test(base), "the sign-in heading rule is not suppressed");
  for (const sel of [".explore-stage-title:focus", ".explore-catalog-title:focus", ".res-count:focus"])
    assert.ok(!info.includes(`${sel} { outline: none; }`), `${sel} is not suppressed in info.css`);
  for (const sel of [".wizard-step h3:focus", ".setup-step-title:focus"])
    assert.ok(!admin.includes(`${sel} { outline: none; }`), `${sel} is not suppressed in portal-admin.css`);
});

test("F-12: the composer resting border reaches 3:1 against the surface it sits on and the page behind it", () => {
  const home = read("site/assets/css/home.css");
  const m = /\.composer \{[^}]*border: 2px solid color-mix\(in srgb, var\(--c-outline\) (\d+)%, transparent\)/.exec(home);
  assert.ok(m, "the composer border is declared with the outline colour at a stated strength");
  const blended = toHex(mixOver([42, 55, 75], Number(m[1]) / 100, [255, 255, 255])); // --c-outline is --c-ink #2a374b, over the white surface
  assert.ok(ratio(blended, "ffffff") >= 3, `against white: ${ratio(blended, "ffffff").toFixed(2)}`);
  assert.ok(ratio(blended, "f2ebe1") >= 3, `against the page background: ${ratio(blended, "f2ebe1").toFixed(2)}`);
});
