/* build_changelog_semver.mjs — turn the consolidated markdown into the page's own data shape.
 *
 *   node tools/build_changelog_semver.mjs CHANGELOG-consolidated-source.md changelog-v1.0.0-proposed.json
 *
 * GENERATED, NOT TRANSCRIBED. 220 bullets retyped by hand is 220 chances to drop one, and the
 * last time a page was built from a written extraction of its prototype rather than the
 * prototype itself it lost four blocks and thirty conformance items followed. The markdown is
 * the source; this reads it.
 *
 * WHAT IT DECIDES, and each one is a ruling Nicholas gave on 20 August 2026:
 *
 *   the numbering   Eight versions replace twenty-three. The old numbers are GONE — no mapping
 *                   line, no "was v22" beside anything. His words: "Renumber, old numbers gone."
 *   the guesswork   No `reconstructed` field on any entry, and no sentence about it in the
 *                   scheme note. His words: "I don't need that tag." The three assertions in
 *                   ops/p6_changelog.mjs that enforced it are retired by the port script, and
 *                   retired deliberately rather than left to fail.
 *   the dates       The page's own style, ranges kept: "2-20 August 2026", not "2026-08-02 to
 *                   2026-08-20". Matches every other date on the site.
 *   the tone        DERIVED from the version number, never typed: patch when the third number moves, major
 *                   for any other version at 1.0.0 or above (v1.1.0 included), minor below it. Corrected 6 Oct 2026:
 *                   this said "major for x.0.0", which toneOf() below and ops/p6_changelog.mjs never did. The tone is the release
 *                   weight and the version number already states the release weight; typing it
 *                   twice is the `current` field all over again, which drifted six versions.
 */

import fs from "node:fs";

const [, , SRC, OUT] = process.argv;
if (!SRC || !OUT) { console.error("usage: build_changelog_semver.mjs <source.md> <out.json>"); process.exit(1); }

const md = fs.readFileSync(SRC, "utf8");
/* Parse ONLY below the release history heading. Above it sits a "Recommended release template"
   fenced block containing a fake `## v1.1.0` and three fake bullets, and a parser that reads the
   whole file invents a ninth release out of documentation. */
const body = md.split("\n## Release history\n")[1];
if (!body) { console.error("REFUSED: no '## Release history' heading in " + SRC); process.exit(1); }

const HEAD = { "Member-facing changes": "members", "Director and administrator changes": "admins", "Fixes": "fixed", "Known issues": "open" };
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/* "2026-08-20" -> "20 August 2026" · "2026-08-02 to 2026-08-20" -> "2-20 August 2026"
   A range inside one month collapses to one month name, which is what the page already does
   for "25-26 July 2026" and "28-29 July 2026". A range crossing a month keeps both. */
function pageDate(raw) {
  const s = raw.trim();
  const one = (iso) => { const [y, m, d] = iso.split("-").map(Number); return { y, m, d }; };
  const fmt = (p) => `${p.d} ${MONTH[p.m - 1]} ${p.y}`;
  let m = /^(\d{4}-\d{2}-\d{2})\s+to\s+(\d{4}-\d{2}-\d{2})$/.exec(s);
  if (m) {
    const a = one(m[1]), b = one(m[2]);
    if (a.y === b.y && a.m === b.m) return `${a.d}–${b.d} ${MONTH[a.m - 1]} ${a.y}`;
    if (a.y === b.y) return `${a.d} ${MONTH[a.m - 1]} – ${b.d} ${MONTH[b.m - 1]} ${b.y}`;
    return `${fmt(a)} – ${fmt(b)}`;
  }
  m = /^Before\s+(\d{4}-\d{2}-\d{2})$/.exec(s);
  if (m) return "Before " + fmt(one(m[1]));
  m = /^(\d{4}-\d{2}-\d{2})$/.exec(s);
  if (m) return fmt(one(m[1]));
  return s;                                   // anything unrecognised passes through unchanged
}

/* The release weight IS the version number. One fact, one place. */
function toneOf(v) {
  const [maj, , pat] = v.replace(/^v/, "").split(".").map(Number);
  if (pat > 0) return "patch";
  if (maj >= 1) return "major";
  return "minor";
}

const releases = [];
let cur = null, key = null;
for (const line of body.split("\n")) {
  let m = /^## (v\d+\.\d+\.\d+)\s+—\s+(.+?)\s*$/.exec(line);
  if (m) { cur = { v: m[1], date: "", title: m[2], tone: toneOf(m[1]) }; releases.push(cur); key = null; continue; }
  if (!cur) continue;
  m = /^### (.+?)\s*$/.exec(line);
  if (m) { key = HEAD[m[1].trim()] || null; if (key && !cur[key]) cur[key] = []; continue; }
  if (line.startsWith("- ") && key) { cur[key].push(line.slice(2).trim()); continue; }
  if (!cur.date && line.trim() && !line.startsWith("#") && !line.startsWith("-") && !line.startsWith("|") && line.trim() !== "---") {
    cur.date = pageDate(line); continue;
  }
}

/* ---------- guards. A generator that quietly produces less than its source is the failure
     mode this whole file exists to avoid, so it refuses rather than reports. ---------- */
const fail = (m) => { console.error("REFUSED: " + m); process.exit(1); };
if (releases.length !== 8) fail(`parsed ${releases.length} releases, expected 8`);
for (const r of releases) {
  if (!r.date) fail(`${r.v} has no date`);
  if (!r.title) fail(`${r.v} has no title`);
  if (!["members", "admins", "fixed", "open"].some((k) => (r[k] || []).length)) fail(`${r.v} says nothing`);
  if ("reconstructed" in r) fail(`${r.v} carries a reconstructed flag; his ruling was to drop it`);
}
/* Every bullet in the source is in the output. Counted from the markdown a second time, by a
   different route than the parse above, so a parser bug cannot agree with itself. */
const srcBullets = body.split("\n").filter((l) => l.startsWith("- ")).length;
const outBullets = releases.reduce((a, r) => a + ["members", "admins", "fixed", "open"].reduce((b, k) => b + (r[k] || []).length, 0), 0);
if (srcBullets !== outBullets) fail(`${srcBullets} bullets in the source, ${outBullets} in the output`);

const live = JSON.parse(fs.readFileSync("repo/modules/changelog.json", "utf8"));
const out = {
  id: live.id,
  title: live.title,
  note: live.note,
  scheme: "Versions have three numbers. The middle number goes up for substantial new work, the "
    + "last one for fixes and maintenance, and the first one only for a change that means "
    + "people have to do something differently. v1.0.0 is the first release the organisation "
    + "went live on; everything below it was built before launch. Not every package or "
    + "deployment gets a version — only a release worth telling people about.",
  policy: live.policy,
  releases,
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n");
console.log(`${OUT}`);
console.log(`  ${releases.length} releases · ${outBullets} bullets · ${fs.statSync(OUT).size} bytes`);
for (const r of releases) {
  const c = ["members", "admins", "fixed", "open"].map((k) => (r[k] || []).length);
  console.log(`  ${r.v.padEnd(8)} ${String(r.date).padEnd(22)} ${r.tone.padEnd(6)} M${c[0]} D${c[1]} F${c[2]} O${c[3]}`);
}
