/* make_changelog_md.mjs — build the change-log document from a releases file.
 *
 *   node tools/make_changelog_md.mjs changelog-v25-proposed.json CHANGELOG-v0.1-to-v25.md
 *
 * READS `changelog-v25-proposed.json`, NOT the site's own `repo/modules/changelog.json`.
 * Nicholas's instruction, 20 August 2026: *"Do not edit the site, I just want a list of all
 * the changes."* The site's page still holds its 23 entries, numbered v1 to v23, exactly as it
 * did before. The proposed file holds the 25-entry record he asked for — v1 to v8 renumbered
 * v0.1 to v0.8, plus v24 and v25 — and applying it to the site is a separate, deliberate step
 * that somebody else does. Pointing this script at the site file would regenerate a 23-entry
 * document and quietly lose v24 and v25.
 *
 * THE MARKDOWN IS GENERATED AND THE JSON IS THE SOURCE. Never hand-edit the .md: a second
 * hand-maintained copy of a list drifts from the first, which is the defect this repository has
 * already paid for in `current` (a stored version number that sat six versions behind the entry
 * one line below it) and in the `fixes`-for-`fixed` key mismatch that hid seven fixes in the
 * file, in the package and in every backup while nothing errored.
 *
 * Shape note: the four lists are members / admins / fixed / open, in that order, because that is
 * what renderChangelog() in repo/assets/js/app.js reads. Inventing a fifth field here does
 * nothing until the renderer is taught it, and ops/p6_changelog.mjs fails the build for a field
 * the page will never show.
 */
import fs from "node:fs";
const d = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const OUT = process.argv[3];

const L = [];
L.push("# Badger Supports Intranet — Change Log");
L.push("");
L.push("Every version from v0.1 to v25. v25 is the go-live version.");
L.push("");
L.push("**The site has not been changed.** Its Changes and Versions page still holds its 23 entries, numbered v1 to v23. This document is the proposed record; applying it to the site is a separate step.");
  L.push("");
  L.push("Generated from `changelog-v25-proposed.json` by `tools/make_changelog_md.mjs`. Edit that file and regenerate — never edit this document by hand.");
L.push("");
L.push(d.scheme);
L.push("");
L.push(d.policy);
L.push("");
L.push("---");
L.push("");
L.push("## Map");
L.push("");
L.push("| Version | Date | What it was | M | D | F | O |");
L.push("|---|---|---|---:|---:|---:|---:|");
const n = (r, k) => (r[k] || []).length || "";
for (const r of d.releases) {
  const t = r.title.replace(/\|/g, "\\|") + (r.reconstructed ? " *(reconstructed)*" : "");
  L.push(`| **${r.v}** | ${r.date} | ${t} | ${n(r, "members")} | ${n(r, "admins")} | ${n(r, "fixed")} | ${n(r, "open")} |`);
}
L.push("");
L.push("M = changes members see · D = changes directors see · F = fixed · O = still open.");
L.push("");
L.push("*(reconstructed)* — that version was packaged without notes. Its entry was written afterwards from the build record, not from the version's own record.");
L.push("");
L.push("---");
L.push("");

const SET = [["members", "For members"], ["admins", "For directors"], ["fixed", "Fixed"], ["open", "Still open"]];
for (const r of d.releases) {
  L.push(`## ${r.v} — ${r.title}`);
  L.push("");
  L.push(`${r.date}${r.reconstructed ? " · reconstructed from the build record" : ""}`);
  L.push("");
  for (const [k, label] of SET) {
    const a = r[k] || [];
    if (!a.length) continue;
    L.push(`**${label}**`);
    L.push("");
    for (const x of a) L.push(`- ${x}`);
    L.push("");
  }
  L.push("---");
  L.push("");
}

const total = d.releases.reduce((s, r) => s + SET.reduce((m, [k]) => m + (r[k] || []).length, 0), 0);
L.push(`${d.releases.length} versions · ${total} recorded changes · v0.1 to v25.`);
L.push("");
fs.writeFileSync(OUT, L.join("\n"));
console.log(`${OUT}: ${d.releases.length} versions, ${total} lines, ${fs.statSync(OUT).size} bytes`);
