/* Q-1266 (12 December 2026): SPILL's site-level typography foundations — reserved bold width
 * on current-page links, text-box trim on buttons, hyphenation in narrow columns. Already
 * compliant and not regressed: underline offset, fluid clamp headlines, curly quotes in copy
 * (checked in the audit, untouched here). Static contract checks; rendered pairs are the
 * harness's job at set assembly. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("current-page links reserve their bold width, so the row never shifts", () => {
  const css = read("site/assets/css/home.css");
  const js = read("site/assets/js/lib/info-pages.js");
  assert.match(css, /\.site-links a \{[^}]*padding: 10px 18px;/, "every nav link carries the pill's side padding, current or not");
  assert.doesNotMatch(css, /a\[aria-current="page"\] \{[^}]*padding-inline/, "the current page no longer adds padding of its own");
  assert.match(css, /\.site-links \.nav-t::after \{ content: attr\(data-text\); font-weight: 700;[^}]*visibility: hidden; \}/, "an invisible bold copy reserves the width");
  assert.match(js, /class: "nav-t", "data-text":/, "navIcons wraps each link's words with their own text as data-text");
});

test("button labels are centred on their cap height where supported", () => {
  const css = read("site/assets/css/base.css");
  assert.match(css, /\.btn \{[^}]*text-box: trim-both cap alphabetic; \}/, ".btn carries text-box trim");
  assert.match(css, /\.btn \{[^}]*line-height: 1\.2;/, "the padding/line-height centring remains as the fallback");
});

test("narrow columns hyphenate; the anywhere fallback stays for unbreakable words", () => {
  const portal = read("site/assets/css/portal.css");
  const base = read("site/assets/css/base.css");
  assert.match(portal, /\.receipt-meta \{[^}]*overflow-wrap: anywhere; hyphens: auto; \}/, "receipt meta hyphenates and keeps its fallback");
  assert.match(portal, /\.account-name \{ hyphens: auto; \}/, "the account popover's narrow name column hyphenates");
  assert.match(base, /\.ann-step-text \{ hyphens: auto; \}/, "announcement step text hyphenates");
});
