/* Q-1261 (12 December 2026): SPILL's duration band, ledge-press gaps, claim-toast easing,
 * tooltip skip-delay, sub-44px hit areas, transform-not-left, and masked tab-strip edges.
 * Values from the 10 December 2026 animation audit's fix list (spill.md §4–7,
 * spill-extension.md): exits 450→200ms, announcement steps 450/90→250/30ms, home arrive
 * 420→250ms, form arrive 380→250ms with send-off exactly 20% shorter, Directory stagger
 * 10→30ms/person capped, claim-toast overshoot removed at 300ms. Static contract checks;
 * rendered pairs are the harness's job at set assembly. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("the duration band: no in-scope 450/420/380ms everyday duration remains", () => {
  const base = read("site/assets/css/base.css");
  const portal = read("site/assets/css/portal.css");
  const home = read("site/assets/js/home.js");
  const flow = read("site/assets/js/lib/form-flow.js");
  assert.match(base, /\.alert\.is-leaving \{ opacity: 0; transition: opacity 0\.2s ease; \}/, "alert exit fade is 200ms");
  assert.match(portal, /\.claim-toast\.is-leaving \{ opacity: 0; transition: opacity 0\.2s ease; \}/, "claim-toast exit fade is 200ms");
  assert.match(base, /ann-in 0\.25s ease-out both; animation-delay: calc\(var\(--i, 0\) \* 30ms/, "announcement steps run 250ms with a 30ms stagger");
  assert.match(home, /\{ duration: 250, easing: "cubic-bezier\(\.2,\.8,\.2,1\)", fill: "backwards" \}/, "home arrive is 250ms");
  assert.match(home, /\{ duration: 300, easing: "cubic-bezier\(\.2,\.8,\.2,1\)", fill: "none" \}/, "home bubble settle is 300ms");
  assert.match(flow, /\{ duration: 250, easing: "cubic-bezier\(\.2,\.8,\.2,1\)", fill: "backwards" \}/, "form arrive is 250ms");
  assert.match(flow, /\{ duration: 200, easing: "cubic-bezier\(\.3,\.7,\.4,1\)", fill: "forwards" \}/, "form send-off is 200ms — exactly 20% shorter than its arrive");
  const ui = read("site/assets/js/portal/ui.js");
  assert.match(ui, /setTimeout\(\(\) => box\.remove\(\), 220\)/, "a self-clearing notice is removed as its 200ms fade ends");
  assert.match(ui, /setTimeout\(\(\) => dropClaimNote\(note\), 220\)/, "a claim note is removed as its 200ms fade ends");
});

test("Directory stagger is 30ms a person, capped at 150ms", () => {
  const people = read("site/assets/js/portal/people.js");
  assert.match(people, /Math\.min\(i \* 30, 150\)/, "30ms per person, capped");
  assert.doesNotMatch(people, /Math\.min\(i \* 10, 70\)/, "the old 10ms/70ms stagger is gone");
});

test("press gaps are filled in the ledge idiom, never a scale", () => {
  const base = read("site/assets/css/base.css");
  const portal = read("site/assets/css/portal.css");
  for (const [css, sel] of [[base, ".icon-btn"], [portal, ".menu-item"], [portal, ".segmented-btn"], [portal, ".help-fab"]]) {
    assert.match(css, new RegExp(sel.replace(".", "\\.") + ":active \\{ transform: translateY\\(1px\\); \\}"), `${sel} sinks 1px on press — SPILL's ledge, not Connect's scale`);
  }
  assert.doesNotMatch(portal, /\.menu-item:active \{[^}]*scale/, "no press scale on menu items");
});

test("the claim-toast has no overshoot left and runs 300ms", () => {
  const portal = read("site/assets/css/portal.css");
  assert.doesNotMatch(portal, /cubic-bezier\(0\.21, 1\.02, 0\.55, 1\.08\)/, "the overshoot bezier is gone");
  assert.match(portal, /transition: transform 0\.3s cubic-bezier\(0\.16, 1, 0\.3, 1\), opacity 0\.3s ease;/, "ease-out without y > 1, at 300ms");
});

test("tooltip skip-delay: first waits, the warm row does not", () => {
  const portal = read("site/assets/css/portal.css");
  const shell = read("site/assets/js/portal/shell.js");
  assert.match(portal, /\[data-tip\]:hover::after, \.portal-header \[data-tip\]:focus-visible::after \{ opacity: 1; transition-delay: 0\.35s; \}/, "a cold tooltip still waits 0.35s");
  assert.match(portal, /html\.tip-warm \.portal-header \[data-tip\]:hover::after/, "a warm row's tooltips skip the delay");
  assert.match(shell, /classList\.add\("tip-warm"\)/, "shell.js warms the row when a header tooltip is reached");
  assert.match(shell, /setTimeout\(\(\) => document\.documentElement\.classList\.remove\("tip-warm"\), 1500\)/, "and the row cools again");
});

test("the sub-44px hit-area exceptions are 44px; Safety Exit is untouched", () => {
  const portal = read("site/assets/css/portal.css");
  const info = read("site/assets/css/info.css");
  const base = read("site/assets/css/base.css");
  assert.match(portal, /\.pill-toggle \{[^}]*min-height: 44px;/, "pill-toggle is 44px");
  assert.match(portal, /\.receipt-copy \{ min-height: 44px;/, "receipt-copy is 44px");
  assert.match(portal, /\.receipt-view \{ margin-left: auto; min-height: 44px;/, "receipt-view is 44px");
  assert.match(portal, /\.today-sort \{[^}]*min-height: 44px;/, "today-sort is 44px");
  assert.match(portal, /\.today-fresh \{[^}]*min-height: 44px;/, "today-fresh is 44px");
  assert.match(info, /\.res-clear \{ min-height: 44px;/, "res-clear is 44px");
  assert.doesNotMatch(base, /\.safety-exit \{[^}]*min-height: 44px/, "the Safety Exit keeps its ruled 32px corner size — flagged, never silently grown");
});

test("coach ring and ready-bar move by transform, not layout properties", () => {
  const portal = read("site/assets/css/portal.css");
  const coach = read("site/assets/js/portal/coach.js");
  const app = read("site/assets/js/portal/app.js");
  assert.match(portal, /\.coach-ring \{[^}]*transition: transform 0\.25s ease; \}/, "the ring transitions transform only");
  assert.doesNotMatch(portal, /transition: top 0\.25s ease, left 0\.25s ease/, "no top/left transition remains on the ring");
  assert.match(coach, /transform: `translate\(\$\{r\.left - pad\}px, \$\{r\.top - pad\}px\)`/, "coach.js places the ring by translate");
  assert.match(portal, /\.ready-bar > span \{[^}]*transform: scaleX\(0\);[^}]*transition: transform \.3s ease; \}/, "the ready bar fills by scaleX");
  assert.match(app, /transform:scaleX\(\$\{pct \/ 100\}\)/, "app.js drives the bar by scaleX, not width");
});

test("tab strips carry static masked edges", () => {
  const portal = read("site/assets/css/portal.css");
  const admin = read("site/assets/css/portal-admin.css");
  const mask = /mask-image: linear-gradient\(to right, transparent, black 24px, black calc\(100% - 24px\), transparent\);/;
  assert.match(portal, mask, "the subnav strip fades at its edges");
  assert.match(admin, mask, "the tab bar fades at its edges");
});
