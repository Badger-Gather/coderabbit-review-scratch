/* Q-1260 (12 December 2026): SPILL's site-level mirror of the popover/dialog entrance+exit
 * primitive, the success pulse with its badge trail, and the instant theme switch. The values
 * are Nicholas's house values of 10 December 2026 (dialog scale .95 ruled 23:49 PST): popovers
 * 180ms in / 145ms out from the trigger, dialogs 200ms in / 160ms out, success pulse 250–300ms
 * with badges trailing 50ms apart, theme switch instant with every other transition intact.
 * These are static contract checks; the rendered pairs are the harness's job at set assembly. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("popovers and dialogs share the .95 entrance, exits about 20% shorter", () => {
  const css = read("site/assets/css/base.css");
  assert.match(css, /@keyframes pop-in \{ from \{ opacity: 0; transform: scale\(\.95\); \}/, "entrance starts at scale(.95) with a fade");
  assert.match(css, /\.is-pop \{ animation: pop-in 180ms ease-out; \}/, "popover entrance is 180ms ease-out");
  assert.match(css, /\.is-pop\.is-pop-leaving \{ animation: pop-out 145ms ease-in forwards; \}/, "popover exit is 145ms — shorter than its entrance");
  assert.match(css, /dialog\[open\] \{ animation: pop-in 200ms ease-out; \}/, "dialog entrance is 200ms ease-out from the same .95");
  assert.match(css, /dialog\.is-dialog-leaving \{ animation: pop-out 160ms ease-in forwards; \}/, "dialog exit is 160ms — shorter than its entrance");
});

test("popover.js grows the panel from its trigger and leaves toward it", () => {
  const js = read("site/assets/js/portal/popover.js");
  assert.match(js, /panel\.classList\.add\("is-pop"\)/, "panels carry the entrance class");
  assert.match(js, /panel\.style\.transformOrigin = `\$\{x\}px \$\{y\}px`/, "the transform origin is set at the trigger");
  assert.match(js, /opener\.getBoundingClientRect\(\)/, "the origin is measured from the opener");
  assert.match(js, /classList\.add\("is-pop-leaving"\)/, "closing runs the exit before hiding");
  assert.match(js, /setTimeout\(finish, 150\)/, "the panel hides only when its 145ms exit has run");
  assert.match(js, /reducedMotion\(\)\) \{ finish\(\); return; \}/, "reduced motion still hides a panel at once");
  assert.match(js, /close\(focus, instant = false\)/, "choosing an item can close the panel at once, behind the press");
});

test("dialogs exit through dom.js; Escape closes at once unless the dialog claims it", () => {
  const js = read("site/assets/js/lib/dom.js");
  assert.match(js, /addEventListener\("cancel"/, "Escape is wired per dialog");
  assert.match(js, /if \(e\.defaultPrevented\) return;/, "a dialog's own Escape policy (registered first) claims the key");
  assert.match(js, /clearTimeout\(dialog\._exitTimer\)/, "a reopen inside the exit window cancels the exit timer");
  assert.match(js, /classList\.add\("is-dialog-leaving"\)/, "closeDialog runs the exit class");
  assert.match(js, /setTimeout\(now, 165\)/, "the dialog closes only when its 160ms exit has run");
  assert.match(js, /if \(reduced\) \{ now\(\); return; \}/, "reduced motion still closes a dialog at once");
});

test("the success pulse is 250–300ms and badges trail it 50ms apart", () => {
  const css = read("site/assets/css/base.css");
  const ui = read("site/assets/js/portal/ui.js");
  assert.match(css, /\.alert-success\.notice-pulse \{ animation: success-pulse 280ms ease-out; \}/, "success pulse is 280ms, inside the 250–300ms band");
  assert.match(ui, /kind === "success"/, "only success notices pulse");
  assert.match(ui, /box\.classList\.add\("notice-pulse"\)/, "notice() itself carries the pulse");
  assert.match(ui, /i \* 50/, "each badge trails the one before by 50ms");
  assert.match(ui, /slice\(0, 12\)/, "the trail is capped, never a page-wide ripple");
});

test("the theme switch is instant, scoped to the switch, other transitions intact", () => {
  const css = read("site/assets/css/base.css");
  const js = read("site/assets/js/lib/a11y.js");
  assert.match(css, /html\.theme-switching \*, html\.theme-switching \*::before, html\.theme-switching \*::after \{ transition: none !important; \}/, "transitions are suppressed only under the switching class");
  assert.match(js, /themeChanges = themeAppliedOnce &&/, "the first apply — the page's starting theme — is not treated as a switch");
  assert.match(js, /classList\.add\("theme-switching"\)/, "a real theme change carries the class");
  assert.match(js, /classList\.remove\("theme-switching"\)/, "and the class comes off, so focus and hover transitions keep working");
  assert.doesNotMatch(css, /html\.a11y-theme-dark \*, html\.a11y-theme-dark \*::before/, "suppression is never keyed to the dark theme itself");
});
