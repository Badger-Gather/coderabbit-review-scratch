#!/usr/bin/env node
/* _run/db-to-git-20260828/apply2.mjs — the three follow-ups he ruled on 28 August, after the
 * first batch (commit 938cfc8) was live.
 *
 *   node _run/db-to-git-20260828/apply2.mjs            # plan only
 *   node _run/db-to-git-20260828/apply2.mjs --apply    # writes the file
 *
 * Same shape as apply.mjs: every edit is anchored to the exact text it replaces, asserted to
 * match exactly once, and skipped when already in place. All three are in
 * repo/assets/js/app.js.
 *
 *   1. "Open Payroll" on the Help page opens in a new tab, like every other button that leaves
 *      the intranet — any help-page button whose address starts with http:// or https:// does.
 *   2. The Business Development page's contact cards stop asking for the "Partnerships and
 *      Sponsorships" row (c7) he removed from the list on 19 August; two cards, no dead reference.
 *   3. The Home page's concerns strip button says "Concerns", matching the quick link and the
 *      card heading above it.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const APPLY = process.argv.includes("--apply");
const FILE = path.join(ROOT, "repo/assets/js/app.js");
let src = fs.readFileSync(FILE, "utf8");
let applied = 0, already = 0, refused = 0;
const countOf = (hay, needle) => { let n = 0, i = 0; while ((i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; } return n; };
function edit(label, from, to, times = 1) {
  const nFrom = countOf(src, from), nTo = countOf(src, to);
  if (nFrom === 0 && nTo >= times) { already++; console.log("  ALREADY  " + label); return; }
  if (nFrom !== times) { refused++; console.log(`  REFUSED  ${label} — expected ${times} match(es), found ${nFrom}`); return; }
  src = src.split(from).join(to); applied++; console.log("  APPLY    " + label);
}

console.log((APPLY ? "APPLYING to " : "PLAN ONLY (add --apply) for ") + FILE);

edit("Help page: an outside button opens in a new tab",
  `                return '<a class="btn btn-secondary btn-compact" href="' + esc(g.href) + '">' +
                  edb("help:" + esc(x.id) + ":go:" + slug(g.href), g.label) + icon("i-arrow") + "</a>";`,
  `                /* An address that leaves the intranet opens in a new tab, as every other outside
                   button on the site does — ruled 28 Aug 2026, the day "Open Payroll" became the
                   first help-page button to point outside. An in-site address (#/…) stays in tab. */
                var out = /^https?:\\/\\//i.test(String(g.href || ""));
                return '<a class="btn btn-secondary btn-compact" href="' + esc(g.href) + '"' +
                  (out ? ' target="_blank" rel="noopener"' : "") + ">" +
                  edb("help:" + esc(x.id) + ":go:" + slug(g.href), g.label) + icon("i-arrow") + "</a>";`);

edit("Business page: the contact rail asks for two rows, not the deleted Partnerships row",
  `    var whoDone = armWhoSlot(id, ["c3", "c7", "c12"]);`,
  `    var whoDone = armWhoSlot(id, ["c3", "c12"]);`);
edit("Business page: same list where the cards are painted",
  `      /* c3 payroll · c7 partnerships · c12 the injury row. c4 purchasing is deliberately
         absent — his ruling, and the first card answers it. */
      whoDone(function () { paintAreaPeopleWellness(id, res.people, ["c3", "c7", "c12"]); });`,
  `      /* c3 payroll · c12 the injury row. c4 purchasing (his ruling; the first card answers it)
         and c7 partnerships (removed from the list 19 Aug, reference dropped 28 Aug) are
         deliberately absent. */
      whoDone(function () { paintAreaPeopleWellness(id, res.people, ["c3", "c12"]); });`);

edit("Home page: the concerns strip button says \"Concerns\"",
  `edt("home:reportCta", "Reporting Options")`,
  `edt("home:reportCta", "Concerns")`);

console.log(`\n${applied} to apply · ${already} already in place · ${refused} refused`);
if (refused) { console.log("Nothing written: the file moved since 28 Aug."); process.exit(1); }
if (!APPLY) { console.log("Plan only. Run again with --apply."); process.exit(0); }
fs.writeFileSync(FILE, src);
console.log("wrote repo/assets/js/app.js. Now: fold · build · map · git add · commit · push.");
