/* Q-1298 (12 December 2026): the dvh remainder from Q-1270's SC3, plus forced-colours
 * support. Every 100vh sizing in the three touched sheets now stands as the codebase's
 * own pair — the 100vh line as the fallback, the same declaration in 100dvh after it —
 * so mobile browser chrome no longer resizes dialogs, popovers and shells against the
 * wrong height, and older browsers keep the fallback. Forced colours (Windows High
 * Contrast) get system-colour rules on the interactive surfaces in base.css, the sheet
 * every page loads. Static contract checks; rendered pairs (incl. a forced-colours
 * capture if the harness supports it) are the harness's job at set assembly. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const declarations = (css) => {
  const out = [];
  const re = /([\w-]+)\s*:\s*([^;{}]+);/g;
  let m;
  while ((m = re.exec(css)) !== null) out.push({ prop: m[1], value: m[2].trim() });
  return out;
};
const TOUCHED = ["site/assets/css/base.css", "site/assets/css/portal.css", "site/assets/css/portal-coord.css"];

test("every 100vh sizing in the touched sheets is paired with its 100dvh twin", () => {
  let vhCount = 0;
  for (const rel of TOUCHED) {
    const decls = declarations(stripComments(read(rel)));
    decls.forEach((d, i) => {
      if (d.value.includes("100vh") && !d.value.includes("100dvh")) {
        vhCount += 1;
        const next = decls[i + 1];
        assert.ok(next, `${rel}: ${d.prop}: ${d.value} has no following declaration`);
        assert.equal(next.prop, d.prop, `${rel}: the declaration after ${d.prop}: ${d.value} must be its dvh twin`);
        assert.equal(next.value, d.value.replaceAll("100vh", "100dvh"), `${rel}: dvh twin of ${d.prop}: ${d.value}`);
      }
    });
  }
  assert.equal(vhCount, 22, "the 21 measured 100vh uses on the base, plus the one fallback this build adds for the a11y dialog's previously dvh-only sizing");
});

test("the sign-in panel keeps its 550ms height timing — dvh changed the sizing only", () => {
  const css = stripComments(read("site/assets/css/base.css"));
  assert.match(css, /\.signin-pop-shell\.is-open \.signin-pop-panelwrap \{[^}]*height: min\(600px, calc\(100vh - 200px\)\); height: min\(600px, calc\(100dvh - 200px\)\); transition: height 0\.55s cubic-bezier\(0\.32, 0\.72, 0\.24, 1\);/,
    "the panelwrap pairs its dvh height and keeps the 0.55s transition untouched");
});

test("forced colours: interactive surfaces name the system colours in base.css", () => {
  const css = stripComments(read("site/assets/css/base.css"));
  const block = css.match(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/);
  assert.ok(block, "base.css carries a @media (forced-colors: active) block");
  const rules = block[1];
  for (const colour of ["Canvas", "CanvasText", "ButtonFace", "ButtonText", "LinkText", "Highlight", "HighlightText", "GrayText"]) {
    assert.ok(rules.includes(colour), `the forced-colours block names ${colour}`);
  }
  assert.match(rules, /forced-color-adjust: auto/, "interactive surfaces stay opted into system adjustment");
  assert.match(rules, /\.btn[^{]*\{[^}]*background-color: ButtonFace; color: ButtonText/, "buttons take ButtonFace/ButtonText");
  assert.match(rules, /a \{ color: LinkText; \}/, "links take LinkText");
  assert.match(rules, /input, select, textarea \{[^}]*background-color: Canvas; color: CanvasText/, "fields take Canvas/CanvasText");
  assert.match(rules, /dialog[^{]*\{[^}]*background-color: Canvas/, "dialogs take Canvas");
  assert.match(rules, /\[aria-current="page"\][^{]*\{[^}]*background-color: Highlight; color: HighlightText/, "the current/selected thing takes Highlight");
  assert.match(rules, /:focus-visible \{ outline-color: Highlight; \}/, "the focus outline takes Highlight");
});
