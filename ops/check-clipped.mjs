#!/usr/bin/env node
/* The clipped-content safeguard scan (the owner, 4 December 2026, over a screenshot of
 * Supporters › Membership › Onboarding whose Next Step column stood past the table box's
 * right edge: "Next step should not be cut off like that, prevent this from happening
 * again"; prevention layer 1 — layer 2 is the rendered probe,
 * test/clipped-content-browser.test.mjs).
 *
 * What it guards, from the source: the three stylesheet safeguards the fix stands on.
 *   - the table box (.table-wrap) still scrolls sideways, so on a narrow screen a wide
 *     table is reachable by scrolling the box — the pattern the portal has always used
 *     (portal-admin.css: "a table scrolls sideways; a button in it never breaks in two");
 *   - no rule hard-clips the box or its table (overflow: hidden), which would cut the
 *     last column off with no way to reach it at any width;
 *   - the wrap allowances stand: the line under a stage pill wraps like the rest of the
 *     cell text (.table-wrap .since-action), and an address breaks at its own joints —
 *     before its @ and after each dot (breakable, in portal/people.js) — so ordinary long
 *     content narrows its own column instead of pushing the last one out of sight;
 *   - a pill never wraps (the owner, 5 December 2026, over the Onboarding list's readiness
 *     chips standing as tall ovals): no rule lets a chip wrap inside a table — the wrap
 *     allowance of 4 December 2026 is gone, and the Record column it served is the stages
 *     as a fraction now, short enough to need no allowance.
 *   - the button-edge safeguards (the owner, 6 December 2026, the same table's button cut
 *     off again: "it is not permissible to have the button go off the edge"): Membership's
 *     lists and the Directory's people tables are drawn through stackable — a table inside
 *     its sideways-scrolling box at desktop widths, stacked labelled cards on a phone —
 *     the Record fraction takes the table's own size, and the row tick is the forms' 22px
 *     checkbox in a 44px target — each reported by name below if it goes missing. (The
 *     wide treatment that stacked Membership's lists at every width stood for a day on
 *     6 December 2026; the owner reversed it the same evening — "Tables are missing" —
 *     and the table form stands again, so this scan no longer guards the wide rules.)
 * A safeguard that goes missing is reported by name. What this layer cannot see —
 * whether the rendered tables actually fit at the standard width under production-
 * shaped content — is what layer 2 measures on the built page.
 *
 * Report only, like items 11 and 12 of ops/check.mjs: findings are printed as warnings
 * and never fail the check (owner ruling, 28 November 2026 — checks report, they never
 * block). */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");

/* The stylesheets the portal shell loads (site/portal/index.html) — the same set the
 * spacing scan reads. */
const PORTAL_CSS = ["base.css", "portal.css", "portal-coord.css", "portal-admin.css", "forms.css"];

/* The portal stylesheets as flat rules: comments stripped, @media and other at-rule
 * blocks flattened into their inner rules (a safeguard inside a media block still
 * counts; so does a hard clip). Each rule: { file, selector, body } with the selector
 * list split into its comma parts. */
function rules(root) {
  const out = [];
  const dir = path.join(root, "site", "assets", "css");
  for (const name of PORTAL_CSS) {
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) continue;
    const src = fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    let i = 0;
    const walk = () => {
      while (i < src.length) {
        const open = src.indexOf("{", i);
        if (open === -1) { i = src.length; return; }
        const selector = src.slice(i, open).trim();
        // Find this block's close, counting nested blocks.
        let depth = 1, j = open + 1;
        while (j < src.length && depth > 0) { if (src[j] === "{") depth++; else if (src[j] === "}") depth--; j++; }
        const body = src.slice(open + 1, j - 1);
        if (selector.startsWith("@")) { const save = i; i = open + 1; walkInner(body, name, out); i = save === i ? j : j; }
        else if (selector) for (const part of selector.split(",")) out.push({ file: name, selector: part.trim(), body });
        i = j;
      }
    };
    const walkInner = (text, fileName, acc) => {
      let k = 0;
      while (k < text.length) {
        const open = text.indexOf("{", k);
        if (open === -1) break;
        const selector = text.slice(k, open).trim();
        let depth = 1, j = open + 1;
        while (j < text.length && depth > 0) { if (text[j] === "{") depth++; else if (text[j] === "}") depth--; j++; }
        const body = text.slice(open + 1, j - 1);
        if (selector.startsWith("@")) walkInner(body, fileName, acc);
        else if (selector) for (const part of selector.split(",")) acc.push({ file: fileName, selector: part.trim(), body });
        k = j;
      }
    };
    walk();
  }
  return out;
}

/* The class tokens of one selector part, in order (".table-wrap .chip" -> [".table-wrap", ".chip"]). */
const classesOf = (selector) => selector.match(/\.[a-zA-Z0-9_-]+/g) || [];
/* True when the part's classes contain the chain in order (a descendant chain, other
 * classes allowed between). */
const hasChain = (selector, chain) => {
  const classes = classesOf(selector);
  let at = 0;
  for (const want of chain) { const found = classes.indexOf(want, at); if (found === -1) return false; at = found + 1; }
  return true;
};
const declares = (body, prop, values) => {
  for (const decl of body.split(";")) {
    const [p, v] = decl.split(":").map((x) => (x || "").trim());
    if (p === prop && values.includes(v)) return true;
  }
  return false;
};

export function clippedFindings(root = ROOT) {
  const findings = [];
  const all = rules(root);
  const wrapRules = all.filter((r) => classesOf(r.selector).includes(".table-wrap"));

  // The box still scrolls sideways: a rule on .table-wrap itself allows overflow-x.
  const scrolls = wrapRules.some((r) => classesOf(r.selector).length === 1
    && (declares(r.body, "overflow-x", ["auto", "scroll"]) || declares(r.body, "overflow", ["auto", "scroll"])));
  if (!scrolls) findings.push("no stylesheet rule lets .table-wrap scroll sideways (overflow-x: auto) — a wide table on a narrow screen would have no way to be reached");

  // Nothing hard-clips the box or its table.
  for (const r of wrapRules) {
    if (declares(r.body, "overflow", ["hidden"]) || declares(r.body, "overflow-x", ["hidden"])) {
      findings.push(`${r.file} — "${r.selector}" clips its table box (overflow: hidden): the last column would be cut off with no way to reach it`);
    }
  }

  // The in-table wrap allowance stands: the line under a stage pill wraps like the rest
  // of the cell text.
  const allowances = [
    { chain: [".table-wrap", ".since-action"], prop: "white-space", values: ["normal"], what: "the line under a stage pill inside a table does not wrap (no white-space: normal under .table-wrap) — its one-line width pushes its table wider than its box again" },
  ];
  for (const a of allowances) {
    const stands = all.some((r) => hasChain(r.selector, a.chain) && declares(r.body, a.prop, a.values));
    if (!stands) findings.push(a.what);
  }

  // A pill never wraps inside a table (the owner, 5 December 2026): no rule lets a chip
  // wrap under .table-wrap — the 4 December 2026 allowance stood the Record column's
  // chips as tall ovals, and that column is a fraction now.
  const chipWraps = all.some((r) => hasChain(r.selector, [".table-wrap", ".chip"]) && declares(r.body, "white-space", ["normal"]));
  if (chipWraps) findings.push("a stylesheet rule lets a chip wrap inside a table (white-space: normal under .table-wrap) — chips stand as tall ovals again; a pill keeps its one line");

  // An address breaks at its joints: breakable (portal/people.js, shared by both person
  // lists) still offers a break before the @ and after a dot.
  const peopleFile = path.join(root, "site", "assets", "js", "portal", "people.js");
  const peopleSrc = fs.existsSync(peopleFile) ? fs.readFileSync(peopleFile, "utf8") : "";
  const at = peopleSrc.indexOf("export const breakable");
  const stmt = at === -1 ? "" : peopleSrc.slice(at, peopleSrc.indexOf(";", at));
  if (!(stmt.includes("wbr") && stmt.includes("(?=") && stmt.includes("(?<="))) {
    findings.push("addresses in the person lists do not break at their joints (breakable in portal/people.js offers no @ or dot break point) — a long address pushes its table wider than its box again");
  }

  /* The button-edge safeguards (the owner, 6 December 2026, over the Onboarding list's
   * "Send Practice SPILL" button cut off at the table's right edge: "it is not permissible
   * to have the button go off the edge"). The wrap allowances above were not enough for a
   * nine-column table, so for a day the Onboarding lists stacked as labelled cards at
   * every width (stackable's wide treatment); the owner reversed that the same evening
   * ("Tables are missing") and the table form stands again. What guards the button now
   * is what guards it on every portal table: the list is drawn through stackable, so on
   * a phone its rows stack as cards, and at desktop widths the table stands inside its
   * box, which scrolls sideways — the button is never cut off by the screen, and layer 2
   * still reports any button standing past its box. The Record fraction reads at the
   * table's own size, and the row tick is the forms' own checkbox size in a 44px target.
   * Each safeguard is reported by name if it goes missing; the rendered half — whether
   * any action button on any screen actually stands past its container or the screen —
   * is layer 2, the same probe. */

  // Membership draws its lists through stackable, and the Directory's people tables
  // likewise, so on a phone their rows stack as labelled cards instead of pushing a
  // control out of the box.
  const memberFile = path.join(root, "site", "assets", "js", "portal", "membership.js");
  const memberSrc = fs.existsSync(memberFile) ? fs.readFileSync(memberFile, "utf8") : "";
  if (!memberSrc.includes("stackable(table(cols")) {
    findings.push("Membership's lists are not drawn through stackable (portal/membership.js) — on a phone their rows scroll sideways inside the box again");
  }
  if (!peopleSrc.includes("stackable(table(cols")) {
    findings.push("the Directory's people tables are not drawn through stackable (portal/people.js) — on a phone their rows scroll sideways inside the box again");
  }

  // The Record fraction reads at the table's own size (the owner, 6 December 2026: "the
  // 6/7 on record is too small").
  const fracSized = all.some((r) => hasChain(r.selector, [".table-wrap", ".record-frac"]) && declares(r.body, "font-size", ["inherit"]));
  if (!fracSized) findings.push("the Record fraction does not take the table's own size (no font-size: inherit under .table-wrap .record-frac in portal.css) — as a button it falls back to the browser's 13px button font again");

  // The row tick is the forms' own checkbox size in a 44px target (the owner, 6 December
  // 2026: "the option to select multiple rows is too small").
  const tickTarget = all.some((r) => hasChain(r.selector, [".table-wrap", ".col-pick", ".pick-cell"]) && declares(r.body, "min-width", ["44px"]) && declares(r.body, "min-height", ["44px"]));
  if (!tickTarget) findings.push("the row tick's tap target is missing (no 44px .pick-cell under .table-wrap .col-pick in portal-admin.css) — selecting rows is a 13px target again");
  const tickSized = all.some((r) => hasChain(r.selector, [".table-wrap", ".col-pick"]) && r.selector.includes("checkbox") && declares(r.body, "width", ["22px"]) && declares(r.body, "height", ["22px"]));
  if (!tickSized) findings.push("the row tick is not the forms' checkbox size (no 22px checkbox rule under .table-wrap .col-pick in portal-admin.css) — it falls back to the browser's 13px box again");
  return findings;
}

if (process.argv[1] && url.pathToFileURL(process.argv[1]).href === import.meta.url) {
  const found = clippedFindings();
  for (const f of found) console.log(`warn  [clipped] ${f}`);
  console.log(`clipped: table safeguards scanned, ${found.length} finding(s)`);
}
