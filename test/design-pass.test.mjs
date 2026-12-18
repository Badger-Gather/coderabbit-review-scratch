/* Design pass, 12 November 2026 (the owner's cross-site design direction): the four fixes are shared
 * styles and shared controls, so each is pinned where it lives — one rule or one control, not per page. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

test("every dropdown's arrow keeps clear of the right edge, from the one shared rule", () => {
  const base = read("site/assets/css/base.css");
  // The arrow is drawn by the site at a fixed inset: padding alone cannot move a browser-drawn
  // arrow (round 2 — the owner's "I still see an arrow hugging the edge" was measured at 4-6px).
  assert.match(base, /select \{ appearance: none; -webkit-appearance: none; padding-inline-end: 2\.6em;/);
  assert.match(base, /background-position: right 14px center;/);
  assert.match(base, /select\[multiple\], select\[size\]:not\(\[size="1"\]\) \{ appearance: auto;/);
  assert.match(base, /\.edit-bar-state select \{[^}]*padding: 4px 2\.6em 4px 10px;/);
  const portal = read("site/assets/css/portal.css");
  assert.match(portal, /\.list-bar > select \{[^}]*padding-inline: 16px 44px;/);
});

test("state badges: green is on, orange is paused or off, always with the word", () => {
  const base = read("site/assets/css/base.css");
  assert.match(base, /\.badge-ok \{[^}]*--c-success[^}]*background: color-mix\(in oklch, var\(--c-success\)/);
  assert.match(base, /\.badge-warn \{ background: color-mix\(in oklch, var\(--c-partial\)/);
  const controls = read("site/assets/js/portal/setting-controls.js");
  assert.match(controls, /badge \$\{box\.checked \? "badge-ok" : "badge-warn"\}/);
  assert.match(controls, /ops\.health\.on/);
  assert.match(controls, /ops\.health\.off/);
  const ops = read("site/assets/js/portal/ops.js");
  assert.match(ops, /r\.mail\.effective === "live" \? "badge-ok" : "badge-warn"/);
  assert.match(ops, /a\.enabled \? "badge-ok" : "badge-warn"/);
  const applicants = read("site/assets/js/portal/applicants.js");
  assert.match(applicants, /o\.open \? "badge-ok" : "badge-warn"/);
  const practice = read("site/assets/js/portal/editor/practice.js");
  assert.match(practice, /s\.active \? "badge-ok" : "badge-warn"/);
});

test("Operations settings: one setting per row", () => {
  const admin = read("site/assets/css/portal-admin.css");
  assert.match(admin, /\.settings-list \{ display: grid; grid-template-columns: minmax\(0, 1fr\);/);
});

test("the email editor's words stretch across the page", () => {
  const admin = read("site/assets/css/portal-admin.css");
  assert.match(admin, /\.tpl-editor \.split \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(admin, /\.tpl-editor \.email-side \{ display: grid;/);
});
