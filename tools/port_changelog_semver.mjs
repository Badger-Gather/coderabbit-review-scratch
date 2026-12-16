/* port_changelog_semver.mjs — ONE COMMAND. Puts the eight-version changelog on the page and
 * teaches the check that guards it the new numbering.
 *
 *     node tools/port_changelog_semver.mjs           apply it
 *     node tools/port_changelog_semver.mjs --dry     say what it would do, change nothing
 *
 * Written 20 August 2026 because other sessions were building in this folder at the time and
 * the two files this touches had to stay untouched until somebody chose the moment. Nothing
 * here has been run against the real files; it was proved against copies in a scratch tree.
 *
 * IT REFUSES RATHER THAN REPORTS, in five places, because this is the one operation in the
 * changelog's life that rewrites every entry at once:
 *
 *   1. the live page must still hold the 23 entries this was written against. If another
 *      session has already changed it, the port stops rather than overwriting their work —
 *      the exact failure this repository has already paid for once, when a whole-file re-dump
 *      taken before somebody else's commit silently reverted Home.
 *   2. the check must still be the unpatched one. Four anchors and one bounded region are
 *      each matched exactly once; zero or two means the file moved and the patch would land wrong.
 *   3. the incoming data must be 8 releases and 220 bullets.
 *   4. BOTH FILES ARE COPIED ASIDE FIRST, under a timestamp, before a byte is written.
 *   5. the check is run afterwards, and ANY failure rolls both files back automatically. A
 *      port that leaves the page half-changed is worse than one that never started.
 *
 * HIS FOUR RULINGS, 20 August 2026, each of which this encodes:
 *   old numbers gone · no guesswork tag anywhere · the page's own date style with ranges kept ·
 *   other sessions are building, so this waits for one command rather than editing in place.
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const DRY = process.argv.includes("--dry");

const DATA = path.join(ROOT, "repo", "modules", "changelog.json");
const GATE = path.join(ROOT, "ops", "p6_changelog.mjs");
const NEW = path.join(ROOT, "changelog-v1.0.0-proposed.json");

const say = (s) => console.log(s);
const stop = (m) => { console.error("\n  REFUSED  " + m + "\n\nNothing was written.\n"); process.exit(1); };

say(`\nChangelog port — 23 versions become 8${DRY ? "   (dry run)" : ""}\n${"=".repeat(62)}\n`);

/* ---------- 1. is the page still what this was written against? ---------- */
const live = JSON.parse(fs.readFileSync(DATA, "utf8"));
if (live.releases.length !== 23)
  stop(`the page holds ${live.releases.length} versions, not the 23 this port was written against.\n`
     + `           Somebody has already changed it. Read it before deciding what to do.`);
if (live.releases[0].v !== "v23")
  stop(`the newest version on the page is ${live.releases[0].v}, not v23.`);
say(`  ok   the page still holds its 23 versions, newest v23`);

/* ---------- 2. is the incoming data whole? ---------- */
if (!fs.existsSync(NEW)) stop(`${path.relative(ROOT, NEW)} is missing. Build it first:\n`
  + `           node tools/build_changelog_semver.mjs CHANGELOG-consolidated-source.md changelog-v1.0.0-proposed.json`);
const next = JSON.parse(fs.readFileSync(NEW, "utf8"));
const K = ["members", "admins", "fixed", "open"];
const bullets = next.releases.reduce((a, r) => a + K.reduce((b, k) => b + (r[k] || []).length, 0), 0);
if (next.releases.length !== 8) stop(`the incoming file holds ${next.releases.length} versions, expected 8`);
if (bullets !== 220) stop(`the incoming file holds ${bullets} bullets, expected 220`);
if (next.releases.some((r) => "reconstructed" in r)) stop(`an incoming entry carries a guesswork tag; his ruling was to drop it`);
say(`  ok   the incoming file holds 8 versions and 220 changes, no guesswork tags`);

/* ---------- 3. the five anchors in the check ---------- */
const EDITS = [
  { name: "the version pattern",
    old: `check("every version is numbered vN", vs.every((v) => /^v\\d+[a-z]?$/.test(v)), vs.join(" "));`,
    new: `/* NUMBERING CHANGED 20 August 2026, at go-live, and written here rather than worked around.\n`
       + `   Twenty-three counting numbers became eight three-part ones, and the old numbers are GONE —\n`
       + `   his ruling, given the trade stated plainly. Anything that quoted v22 no longer resolves.\n\n`
       + `   \`/^v\\\\d+[a-z]?$/\` rejects "v1.0.0" outright, which is the honest half of what this change\n`
       + `   broke. The other half was silent: see the sort key below. */\n`
       + `check("every version is a three-part number",\n`
       + `  vs.every((v) => /^v\\d+\\.\\d+\\.\\d+$/.test(v)), vs.join(" "));` },

  { name: "the sort key",
    old: `const num = (v) => Number(String(v).replace(/[^\\d]/g, ""));`,
    new: `/* THE QUIET BREAK, and the reason this is a rewrite rather than a widened regex.\n`
       + `   The old key was \`Number(String(v).replace(/[^\\\\d]/g, ""))\` — it deleted the dots. Under the\n`
       + `   new numbering that gives v1.0.0 = 100 and v0.7.0 = 70, so the order comes out RIGHT, by\n`
       + `   accident, for exactly as long as no minor number reaches ten: v0.10.0 also flattens to 100\n`
       + `   and collides with v1.0.0. The list would have silently sorted wrong on the tenth release\n`
       + `   and no assertion would have said a word. A check that passes by accident has already\n`
       + `   stopped working. Compare the three numbers as three numbers. */\n`
       + `const parts = (v) => String(v).replace(/^v/, "").split(".").map(Number);\n`
       + `const num = (v) => { const [a, b, c] = parts(v); return a * 1e6 + b * 1e3 + c; };` },

  { name: "the gap walk",
    old: `const nums = vs.map(num);\nconst missing = [];\nfor (let n = Math.min(...nums); n <= Math.max(...nums); n++) if (!nums.includes(n)) missing.push("v" + n);\ncheck("a gap in the numbering is explained on the page, not left to be noticed",\n  missing.length === 0 || /gap/i.test(String(data.scheme || "")),\n  missing.length ? \`\${missing.join(", ")} missing, and the scheme note does not mention gaps\` : "no gaps");\nconsole.log(\`         (gaps, deliberate: \${missing.join(", ") || "none"})\`);`,
    new: `/* RETIRED AND REPLACED, not deleted. The old walk stepped one whole number at a time from the\n`
       + `   lowest version to the highest, which is meaningless now: from v0.1.0 to v1.0.0 it would ask\n`
       + `   after eighty-three versions that were never meant to exist. What it was FOR — no silent\n`
       + `   hole in the sequence — still matters, so it is asserted the way three-part numbers\n`
       + `   actually move: one position at a time, everything to its right back to zero. That catches\n`
       + `   a typo'd version and a skipped release, which is what the walk caught. */\n`
       + `const bad = [];\n`
       + `for (let i = vs.length - 1; i > 0; i--) {\n`
       + `  const [a, b, c] = parts(vs[i]), [x, y, z] = parts(vs[i - 1]);\n`
       + `  const ok = (x === a + 1 && y === 0 && z === 0) || (x === a && y === b + 1 && z === 0) || (x === a && y === b && z === c + 1);\n`
       + `  if (!ok) bad.push(\`\${vs[i]} -> \${vs[i - 1]}\`);\n`
       + `}\n`
       + `check("the sequence steps one position at a time, with nothing skipped",\n`
       + `  bad.length === 0, bad.join(" · "));\n\n`
       + `/* THE TONE IS THE VERSION NUMBER. It decides the colour of the band on the card, and the\n`
       + `   version number already states the release weight — so a typed tone is a second copy of a\n`
       + `   fact one line above it, which is precisely what the stored \\\`current\\\` was before it drifted\n`
       + `   six versions. tools/build_changelog_semver.mjs derives it; this refuses a hand-typed one\n`
       + `   that disagrees. */\n`
       + `const toneOf = (v) => { const [a, , c] = parts(v); return c > 0 ? "patch" : a >= 1 ? "major" : "minor"; };\n`
       + `const wrongTone = data.releases.filter((r) => (r.tone || "minor") !== toneOf(r.v));\n`
       + `check("every release's weight matches its version number",\n`
       + `  wrongTone.length === 0,\n`
       + `  wrongTone.map((r) => \`\${r.v} says \${r.tone}, its number says \${toneOf(r.v)}\`).join(" · "));` },

  { name: "the numbering paragraph",
    old: `check("the page explains where the record starts",\n  /record starts|starts at/i.test(String(data.scheme || "")), String(data.scheme || "").slice(0, 90));`,
    new: `/* REPLACED. There is nothing odd about where the record starts any more — it starts at the\n`
       + `   first version and runs unbroken. What a reader now needs from that paragraph is which\n`
       + `   version was the launch, because "v0.7.0" and "v1.0.0" look alike and only one of them\n`
       + `   means the site went live. Whoever renumbers next has to keep saying so. */\n`
       + `const firstProd = [...data.releases].reverse().find((r) => parts(r.v)[0] >= 1);\n`
       + `check("the numbering paragraph names the version the site went live on",\n`
       + `  !!firstProd && String(data.scheme || "").includes(firstProd.v),\n`
       + `  firstProd ? \`expected \${firstProd.v} in the scheme note\` : "no production version in the list");` },

];

let gate = fs.readFileSync(GATE, "utf8");
for (const e of EDITS) {
  const n = gate.split(e.old).length - 1;
  if (n !== 1) stop(`${e.name}: matched ${n} times in the check, expected exactly 1.\n`
    + `           The file has moved since this port was written. Do not force it.`);
}
say(`  ok   all four anchors in the check match exactly once`);

/* THE THREE GUESSWORK ASSERTIONS ARE CUT AS A REGION, not commented out and not matched one by
   one. Commenting was tried first and failed on its own terms: the block being wrapped contains
   comment blocks of its own, so the first inner `*` `/` closed the wrapper early and the file
   stopped parsing. Matching each check individually is worse — they share `num()` and a helper,
   and three separate exact matches is three chances to be off by a brace.

   So the edit is BOUNDED BY THE FILE'S OWN MARKERS: everything from the rule's own opening
   comment to the closing tally line goes, and what is written back in its place is one note and
   one assertion. Both markers must appear exactly once and in that order, or nothing is written.
   The lines removed are in git; they are not lost, they are retired. */
const CUT_FROM = "/* RULE CHANGED 31 July 2026, by Nicholas, deliberately and not by evasion.";
const CUT_TO = "console.log(`\\n${pass} passed, ${fail} failed\\n`);";
if (gate.split(CUT_FROM).length - 1 !== 1) stop("the guesswork rule's opening comment was not found exactly once");
if (gate.split(CUT_TO).length - 1 !== 1) stop("the check's closing tally line was not found exactly once");
if (gate.indexOf(CUT_FROM) > gate.indexOf(CUT_TO)) stop("the check's markers are out of order");
say(`  ok   the guesswork region's two markers found, in order`);

const WITHDRAWN = `/* RULE WITHDRAWN 20 August 2026, by Nicholas, deliberately — read all of this before putting
   any of it back.

   Three assertions lived here and all three are gone: that nothing below the recorded versions
   may be claimed unless it is marked reconstructed, that every reconstructed entry says so in
   words as well as in colour, and that the reconstructed set is exactly the eleven numbers that
   had no notes. They existed because on 31 July he asked for eleven blank version numbers to be
   filled in from the build record and "subtly noted with a different colour", and a
   reconstruction that is not marked is fiction in a release note.

   On 20 August, shown that the eight-version rewrite absorbs those entries and drops the
   marking, he said: "I don't need that tag." So the rule goes, and it goes ALL THE WAY. What
   replaces it is the single assertion below — that no entry carries the flag at all. A concept
   half-applied is worse than either state here: the renderer still draws the tag if it finds
   one, so a single re-added flag would mark one entry as uncertain and leave seven equally
   reconstructed entries reading as record.

   THE COST, written down so nobody has to rediscover it: everything under v0.1.0, and parts of
   v0.2.0 and v0.4.0, was written after the fact from the build record. The page no longer says
   so anywhere. That is his call and he made it knowing that. */
check("no entry carries a guesswork tag — the rule was withdrawn, not half-applied",
  !data.releases.some((r) => "reconstructed" in r),
  data.releases.filter((r) => "reconstructed" in r).map((r) => r.v).join(", "));

`;

if (DRY) {
  say(`\n  Dry run. Nothing written.\n\n  It would:`);
  say(`    · copy both files aside under _changelog-port-backup/`);
  say(`    · replace 23 versions with 8 on the page (${bullets} changes)`);
  say(`    · rewrite the check: 2 corrected, 2 replaced, 3 retired, 2 added`);
  say(`    · run the check, and roll BOTH files back if anything fails\n`);
  process.exit(0);
}

/* ---------- 4. copy aside before writing a byte ---------- */
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const BK = path.join(ROOT, "_changelog-port-backup", stamp);
fs.mkdirSync(BK, { recursive: true });
fs.copyFileSync(DATA, path.join(BK, "changelog.json"));
fs.copyFileSync(GATE, path.join(BK, "p6_changelog.mjs"));
say(`  ok   both files copied to _changelog-port-backup/${stamp}/`);

const restore = () => {
  fs.copyFileSync(path.join(BK, "changelog.json"), DATA);
  fs.copyFileSync(path.join(BK, "p6_changelog.mjs"), GATE);
};

try {
  /* ---------- 5. write ---------- */
  fs.writeFileSync(DATA, JSON.stringify(next, null, 2) + "\n");
  for (const e of EDITS) gate = gate.replace(e.old, e.new);
  gate = gate.slice(0, gate.indexOf(CUT_FROM)) + WITHDRAWN + gate.slice(gate.indexOf(CUT_TO));
  fs.writeFileSync(GATE, gate);
  say(`  ok   the page now holds ${next.releases.length} versions, newest ${next.releases[0].v}`);
  say(`  ok   the check rewritten\n`);

  /* ---------- 6. prove it, and roll back if it does not ---------- */
  const out = execFileSync(process.execPath, [GATE], { cwd: ROOT, encoding: "utf8" });
  process.stdout.write(out);
  if (/ FAIL /.test(out) || !/\d+ passed, 0 failed/.test(out)) { restore(); stop("the check went red. BOTH FILES ROLLED BACK."); }
} catch (err) {
  restore();
  stop(`${err.message.split("\n")[0]}\n           BOTH FILES ROLLED BACK from _changelog-port-backup/${stamp}/`);
}

say(`Done. The page holds ${next.releases.length} versions and the check is green.\n`);
say(`Look at it before pushing — #/module/changelog, signed in as an admin.`);
say(`To undo:  cp _changelog-port-backup/${stamp}/changelog.json repo/modules/changelog.json`);
say(`          cp _changelog-port-backup/${stamp}/p6_changelog.mjs ops/p6_changelog.mjs\n`);
