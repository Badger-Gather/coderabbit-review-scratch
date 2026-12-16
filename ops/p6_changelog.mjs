/* The changelog, against the code that renders it.
 *
 * This exists because of a defect that shipped and sat there: two releases stored their fixes
 * under `fixes` and their known issues under `known`, while the renderer reads `fixed` and
 * `open`. Seven fixes and two known issues were in the file, in the package, in every backup —
 * and invisible on the page. Nothing failed. Nothing could have: the data was valid JSON and
 * the renderer was correct.
 *
 * So the check is not a list of allowed keys. It READS THE RENDERER, works out which fields it
 * actually looks at, and fails on any field in the data that no code path will ever show. A
 * key invented next year is covered on the day it is invented, and adding a genuine new field
 * means teaching the renderer first — which is the right order.
 *
 * CALIBRATED 30 July 2026 against four deliberate breaks, each caught by the assertion that
 * names the real cause: the original `fixes`-for-`fixed` defect restored · a stored `current`
 * put back · an invented v1 added · the note stripped of its explanation of the gaps.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const { APP_JS } = await import("./where.mjs");
const app = fs.readFileSync(APP_JS, "utf8");
const data = JSON.parse(fs.readFileSync(path.join(ROOT, "repo", "modules", "changelog.json"), "utf8"));

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nThe changelog — ${data.releases.length} versions\n${"=".repeat(62)}\n`);

/* ---------- what does the renderer actually read? ---------- */

const fn = /function renderChangelog\([\s\S]*?\n  \}/.exec(app);
check("the renderer can be found and read", !!fn);
const body = fn ? fn[0] : "";

/* `r.members`, `r.fixed`, `r.tone` … the fields of one release object, whatever it calls them */
const READS = new Set([...body.matchAll(/\br\.([a-zA-Z_][\w]*)/g)].map((m) => m[1]));
check("the renderer reads a recognisable set of fields", READS.size >= 5, [...READS].join(", "));

const used = new Set();
data.releases.forEach((r) => Object.keys(r).forEach((k) => used.add(k)));
const dead = [...used].filter((k) => !READS.has(k));
check("every field in the data is one the page will show", dead.length === 0,
  dead.length ? `${dead.join(", ")} — present in the file, never rendered` : "");

/* ---------- the version the page claims to be running ---------- */

check("the running version is derived from the newest entry, not stored beside it",
  !Object.prototype.hasOwnProperty.call(data, "current") && /releases \|\| \[\]\)\[0\]/.test(body),
  Object.prototype.hasOwnProperty.call(data, "current")
    ? "a stored `current` is a second copy of a fact one line below it, and it drifted six versions"
    : "the renderer no longer derives it");

/* ---------- the version the package claims ---------- */

/* THE PACKAGE AND THE PAGE MUST AGREE. package.json carries the version as a number a
   machine can read — the build stamps it into the site (netlify/lib/build-info.mjs) — and
   this file's newest entry is the same fact written for people. Two copies of one fact is
   the defect this check already refuses twice above (a stored `current`, a hand-typed
   tone); a version bump that updated one and not the other would leave the site telling
   members one number and its own health page another. So the suite fails until they
   agree, which makes the publish-preparation step — bump package.json and write the
   entry in the same commit — the only way through. */
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
check("package.json carries a three-part version",
  typeof pkg.version === "string" && /^\d+\.\d+\.\d+$/.test(pkg.version),
  `package.json version is ${JSON.stringify(pkg.version)}`);
check("the newest entry is a release, so Running names a version the site runs",
  !!data.releases.length && !!data.releases[0].v && !data.releases[0].label,
  data.releases.length ? `the newest entry is ${data.releases[0].label || data.releases[0].v}` : "no entries");
check("package.json and the newest changelog entry name the same version",
  !!data.releases.length && pkg.version === String(data.releases[0].v || "").replace(/^v/, ""),
  `package.json says ${pkg.version}, the newest entry says ${data.releases.length ? data.releases[0].v : "(none)"} — bump both in the same commit`);

/* ---------- the entries themselves ---------- */

const vs = data.releases.map((r) => r.v);
const ids = data.releases.map((r) => r.label || r.v);
check("every version appears once", new Set(ids).size === ids.length, ids.join(" "));
/* NUMBERING CHANGED 20 August 2026, at go-live, and written here rather than worked around.
   Twenty-three counting numbers became eight three-part ones, and the old numbers are GONE —
   his ruling, given the trade stated plainly. Anything that quoted v22 no longer resolves.

   `/^v\\d+[a-z]?$/` rejects "v1.0.0" outright, which is the honest half of what this change
   broke. The other half was silent: see the sort key below. */
/* RETROSPECTIVE LABELS, 3 December 2026 (CONNECT-VERSION-HISTORY-RETRO; labels approved by
   Nicholas, 10 November 2026). Six entries are development periods the November report
   labelled after the fact. They carry a `label` and no `v`: the number a period was
   developed under is not a version the site ran, and one of them — the October period —
   was labelled v1.3.0, a number the real 28 November release also carries; its label
   therefore carries the retrospective mark itself ("v1.3.0 (retrospective)"), so the two
   can never be mistaken for each other. An entry has exactly one identity: a release has
   `v` and no label, a labelled period has a label and no `v`, and the label still opens
   with the three-part number it was agreed under. */
check("every version is a three-part number",
  data.releases.every((r) => (r.v && !r.label && /^v\d+\.\d+\.\d+$/.test(r.v)) ||
    (r.label && !r.v && /^v\d+\.\d+\.\d+/.test(r.label))), ids.join(" "));

/* THE QUIET BREAK, and the reason this is a rewrite rather than a widened regex.
   The old key was `Number(String(v).replace(/[^\\d]/g, ""))` — it deleted the dots. Under the
   new numbering that gives v1.0.0 = 100 and v0.7.0 = 70, so the order comes out RIGHT, by
   accident, for exactly as long as no minor number reaches ten: v0.10.0 also flattens to 100
   and collides with v1.0.0. The list would have silently sorted wrong on the tenth release
   and no assertion would have said a word. A check that passes by accident has already
   stopped working. Compare the three numbers as three numbers. */
const parts = (v) => String(v).replace(/^v/, "").split(".").map(Number);
const num = (v) => { const [a, b, c] = parts(v); return a * 1e6 + b * 1e3 + c; };
/* ORDER, as of the retrospective labels: the list is newest first BY PERIOD — a labelled
   period sits where its days fall, not where its number would sort — and the releases
   among themselves still descend strictly by number. A period's end is the last date its
   `date` names ("2–7 November 2026" ends on the 7th; "Before 25 July 2026" names the
   first entry's floor and sits last anyway). */
const MONTHS = { January: 0, February: 1, March: 2, April: 3, May: 4, June: 5, July: 6, August: 7, September: 8, October: 9, November: 10, December: 11 };
const endOf = (r) => {
  const ms = [...String(r.date || "").matchAll(/(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})/g)];
  if (!ms.length) return 0;
  const m = ms[ms.length - 1];
  return Date.UTC(Number(m[3]), MONTHS[m[2]], Number(m[1]));
};
check("newest first, by period, releases descending by number",
  data.releases.every((r, i) => i === 0 || endOf(data.releases[i - 1]) >= endOf(r)) &&
  vs.filter(Boolean).every((v, i, a) => i === 0 || num(a[i - 1]) > num(v)),
  ids.join(" > "));

check("every entry has a date and a headline",
  data.releases.every((r) => r.date && r.title),
  data.releases.filter((r) => !r.date || !r.title).map((r) => r.v).join(", "));

/* Three tones are styled. A fourth renders as an unstyled band, which reads as a broken card
   rather than as a new severity — so it is a finding, and the styled set is READ FROM THE CSS
   rather than typed here. */
const css = fs.readFileSync(path.join(ROOT, "repo", "assets", "css", "intranet.css"), "utf8");
const TONES = new Set([...css.matchAll(/\.cl-(\w+)\s*\{/g)].map((m) => m[1])
  .filter((t) => !["rel", "head", "v", "date", "now", "set", "m", "a", "f", "o"].includes(t)));
check("every tone used has a style in the stylesheet",
  data.releases.every((r) => TONES.has(r.tone || "minor")),
  `used: ${[...new Set(data.releases.map((r) => r.tone))].join(", ")} · styled: ${[...TONES].join(", ")}`);

check("every entry says something — no empty release",
  data.releases.every((r) => (r.members || r.admins || r.fixed || r.open || []).length > 0
    || [r.members, r.admins, r.fixed, r.open].some((a) => a && a.length)),
  data.releases.filter((r) => ![r.members, r.admins, r.fixed, r.open].some((a) => a && a.length)).map((r) => r.v).join(", "));

/* ---------- gaps are deliberate, and the page has to say so ---------- */

/* RETIRED AND REPLACED, not deleted. The old walk stepped one whole number at a time from the
   lowest version to the highest, which is meaningless now: from v0.1.0 to v1.0.0 it would ask
   after eighty-three versions that were never meant to exist. What it was FOR — no silent
   hole in the sequence — still matters, so it is asserted the way three-part numbers
   actually move: one position at a time, everything to its right back to zero. That catches
   a typo'd version and a skipped release, which is what the walk caught. */
const seq = vs.filter(Boolean);
const bad = [];
for (let i = seq.length - 1; i > 0; i--) {
  const [a, b, c] = parts(seq[i]), [x, y, z] = parts(seq[i - 1]);
  const ok = (x === a + 1 && y === 0 && z === 0) || (x === a && y === b + 1 && z === 0) || (x === a && y === b && z === c + 1);
  if (!ok) bad.push(`${seq[i]} -> ${seq[i - 1]}`);
}
check("the sequence steps one position at a time, with nothing skipped",
  bad.length === 0, bad.join(" · "));

/* THE TONE IS THE VERSION NUMBER. It decides the colour of the band on the card, and the
   version number already states the release weight — so a typed tone is a second copy of a
   fact one line above it, which is precisely what the stored \`current\` was before it drifted
   six versions. tools/build_changelog_semver.mjs derives it; this refuses a hand-typed one
   that disagrees. */
const toneOf = (v) => { const m = /^v(\d+)\.(\d+)\.(\d+)/.exec(String(v)); const a = Number(m[1]), c = Number(m[3]); return c > 0 ? "patch" : a >= 1 ? "major" : "minor"; };
const wrongTone = data.releases.filter((r) => (r.tone || "minor") !== toneOf(r.label || r.v));
check("every release's weight matches its version number",
  wrongTone.length === 0,
  wrongTone.map((r) => `${r.v} says ${r.tone}, its number says ${toneOf(r.v)}`).join(" · "));

/* REPLACED. There is nothing odd about where the record starts any more — it starts at the
   first version and runs unbroken. What a reader now needs from that paragraph is which
   version was the launch, because "v0.7.0" and "v1.0.0" look alike and only one of them
   means the site went live. Whoever renumbers next has to keep saying so. */
const firstProd = [...data.releases].reverse().find((r) => r.v && parts(r.v)[0] >= 1);
check("the numbering paragraph names the version the site went live on",
  !!firstProd && String(data.scheme || "").includes(firstProd.v),
  firstProd ? `expected ${firstProd.v} in the scheme note` : "no production version in the list");

/* ---------- no invented history ---------- */

/* RULE WITHDRAWN 20 August 2026, by Nicholas, deliberately — read all of this before putting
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

console.log(`\n${pass} passed, ${fail} failed\n`);
if (fail) process.exitCode = 1;
