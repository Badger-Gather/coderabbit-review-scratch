/* Q-1299 (12 December 2026): concentric radius + icon-weight pairing — the radius/icon part of
 * Q-1270 (its SC2). On nested surfaces the child's radius is derived as outer radius minus
 * padding through the theme token layer, and an icon's stroke is paired to the weight of the
 * text it sits beside. Static contract checks; rendered pairs are the harness's job at set
 * assembly. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("the concentric derivation lives in the token layer, floored at zero", () => {
  const base = read("site/assets/css/base.css");
  assert.match(base, /--r-nested-s2: max\(0px, var\(--r-card\) - var\(--s2\)\);/,
    "inner radius = card radius minus the --s2 inset, derived from the theme tokens");
  assert.match(base, /Concentric radius \(Q-1299[^]*?inner radius =\s*\n?\s*\*?\s*outer radius − the padding/,
    "the derivation rule is documented at the token it governs");
  assert.match(base, /--s2: var\(--sp\);/, "the inset step still derives from the theme's spacing unit");
});

test("popover menu items derive their radius from the popover's card radius", () => {
  const portal = read("site/assets/css/portal.css");
  assert.match(portal, /\.popover \{[^}]*border-radius: var\(--r-card\); padding: var\(--s3\);/,
    "the popover's own radius is the card token, not a fixed 18px step");
  assert.match(portal, /\.menu-panel \{[^}]*padding: var\(--s2\);/,
    "the menu-panel variant that holds menu items is padded by --s2");
  assert.match(portal, /\.menu-item \{[^}]*border-radius: var\(--r-nested-s2\);/,
    "menu items use the derived inner radius (18 − 8 = 10px at the default theme)");
  assert.doesNotMatch(portal, /\.menu-item \{[^}]*border-radius: 12px;/,
    "the menu item's old fixed radius step is gone");
});

test("search result rows derive their radius from their panel's card radius", () => {
  const portal = read("site/assets/css/portal.css");
  assert.match(portal, /\.search-results \{[^}]*border-radius: var\(--r-card\); padding: var\(--s2\);/,
    "the search panel's radius is the card token and its padding is --s2");
  assert.match(portal, /\.search-group a \{[^}]*border-radius: var\(--r-nested-s2\);/,
    "result rows use the derived inner radius (18 − 8 = 10px at the default theme)");
});

test("the edit menu and its items are the same nested pair", () => {
  const base = read("site/assets/css/base.css");
  assert.match(base, /\.edit-fab-menu \{[^}]*padding: var\(--s2\);[^}]*border-radius: var\(--r-card\);/,
    "the edit menu's radius is the card token and its padding is on the spacing scale at --s2");
  assert.match(base, /\.edit-fab-item \{[^}]*border-radius: var\(--r-nested-s2\);/,
    "edit menu items use the derived inner radius");
});

test("icon stroke is paired to the adjacent font weight, and the rule is written in its CSS", () => {
  const base = read("site/assets/css/base.css");
  const icons = read("site/shared/icons.mjs");
  assert.match(base, /icon-weight pairing \(Q-1299[^]*?stroke is paired to the weight/,
    "the pairing rule is named in the CSS it governs");
  assert.match(base, /\.btn svg, \.btn-spill svg, \.tabbar a svg, \.tab-bar a svg, \.portal-subnav a svg,\s*\n?\.site-links a\[aria-current="page"\] svg, \.edit-fab-item\.is-primary svg \{ stroke-width: 2\.2; \}/,
    "bold (700) contexts — buttons, tab bars, sub-navigation, the current-page link — pair with a 2.2 stroke");
  assert.match(icons, /strokeWidth = 1\.9/, "the icon set's default stroke, paired with regular (400) text, stands");
  assert.match(icons, /Icon-weight pairing \(Q-1299/, "icons.mjs points at the pairing rule in the CSS");
});

test("surfaces outside the nested pairs keep their own radius", () => {
  const base = read("site/assets/css/base.css");
  assert.match(base, /\.safety-exit \{[^}]*border-radius: var\(--r-button\);/,
    "the Safety Exit keeps the button radius (and its 32px height is untouched)");
  assert.match(base, /\.alert \{ border-radius: 14px;/, "alerts, not a nested pair in scope, keep their radius");
  assert.match(base, /dialog \{[^}]*border-radius: 24px;/, "dialogs, not a nested pair in scope, keep their radius");
});
