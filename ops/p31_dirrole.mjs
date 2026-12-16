/* THE DIRECTORY ROLE LINE NAMES THE TEAM ONCE — and the level badge is one line.
 * ============================================================================================
 * Written 8 December 2026 for his direction on the Directory cards: a role line read
 * "Director of Advancement (Wellness & Support) · Wellness & Support" — the team twice
 * in one line, once in parentheses inside the title and once after the dot. The same
 * screenshot round named the second defect: ASSOCIATE DIRECTOR wrapped onto two lines
 * inside its marker stripe, the stripe being sized to one em, so the second line of the
 * word sat below the colour it belongs to.
 *
 * THE RULE, as he stated it: where the Directory prints a person's role together with
 * their team, a parenthetical at the END of the title that is exactly the team printed
 * beside it is dropped from the PRINTED line. A parenthetical naming anything else is
 * part of the title and stays — "Program Coordinator (V)" keeps its (V). The stored
 * title is never rewritten; this is display only, in dirRoleText() in app.js, and the
 * two places that print the pairing (the person card and the person page's header)
 * both draw it from there.
 *
 * IT RUNS THE REAL SOURCE. dirRoleText() is sliced out of app.js and evaluated, the
 * way p22_levelparity.mjs slices its functions, because app.js exports nothing. A
 * slice that stops matching is a FAILURE, never a skip. The expectations are written
 * by hand from the rule above, not computed from the implementation. The badge half
 * is a source assertion — the one-line rule must exist for the card and the person
 * page and must not reach the events card's kind label, which shares the stripe rule
 * and keeps its own wrapping; the fit itself (the longest word plus the SPILL pill
 * inside the narrowest card) is measured in a browser, and the build handoff carries
 * those numbers.
 *
 * THE STDOUT IS THE RESULT. Findings print and the process exits 0.
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT)
  : path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const findings = [];
let pass = 0;
const check = (name, ok, detail = "") => {
  if (ok) { pass++; console.log(`  ok   ${name}`); }
  else { findings.push(`${name}${detail ? " — " + detail : ""}`); console.log(` FAIL  ${name}${detail ? "\n         " + detail : ""}`); }
};

console.log(`\nThe directory role line names the team once\n${"=".repeat(72)}`);

/* ------------------------------------------------------------------ slice the helper -- */
const cliSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const slice = cliSrc.match(/ {2}function dirRoleText\(p\) \{[\s\S]*?\n {2}\}\n/);
check("dirRoleText() was found in app.js", !!slice,
  "the slice pattern stopped matching — this check measured NOTHING until it is repaired");
if (!slice) { console.log(`\n${findings.length} findings`); process.exit(0); }
const dirRoleText = new Function(slice[0] + "\nreturn dirRoleText;")();

/* ------------------------------------------------------------------- the table, by hand ---- */
const CASES = [
  { why: "HIS CASE — the parenthetical is the directorate printed beside it",
    p: { title: "Director of Advancement (Wellness & Support)", directorate: "Wellness & Support" },
    want: "Director of Advancement \u00b7 Wellness & Support" },
  { why: "the same shape in a second directorate",
    p: { title: "Director of Craft Nights (Programs)", directorate: "Programs" },
    want: "Director of Craft Nights \u00b7 Programs" },
  { why: "a parenthetical naming something else is part of the title and stays",
    p: { title: "Program Coordinator (V)", directorate: "Programs" },
    want: "Program Coordinator (V) \u00b7 Programs" },
  { why: "no parenthetical at all — the line he named as already correct",
    p: { title: "Managing Director", directorate: "Executive" },
    want: "Managing Director \u00b7 Executive" },
  { why: "a parenthetical that is not at the end of the title is not the duplicate",
    p: { title: "Coordinator (Interim) Lead", directorate: "Interim" },
    want: "Coordinator (Interim) Lead \u00b7 Interim" },
  { why: "a difference of case is not an exact match, so nothing is dropped",
    p: { title: "Director of Workshops (programs)", directorate: "Programs" },
    want: "Director of Workshops (programs) \u00b7 Programs" },
  { why: "no team printed beside the role — the title stands as stored",
    p: { title: "Director of Advancement (Wellness & Support)", directorate: "" },
    want: "Director of Advancement (Wellness & Support)" },
  { why: "no title — the team alone",
    p: { title: "", directorate: "Programs" },
    want: "Programs" },
];
for (const c of CASES) {
  const got = dirRoleText(c.p);
  check(`${c.why}: ${JSON.stringify(c.p.title)} + ${JSON.stringify(c.p.directorate)}`,
    got === c.want, `printed ${JSON.stringify(got)}, the rule wants ${JSON.stringify(c.want)}`);
}
check(`the table actually ran — ${CASES.length} cases`, CASES.length === 8,
  "the table shrank, so this run measured less than the rule covers");

/* ------------------------------------------------------- both printing places use it -- */
const uses = cliSrc.split("esc(dirRoleText(p))").length - 1;
check("the person card and the person page's header both print the line through dirRoleText()",
  uses === 2, `found ${uses} call sites, expected 2`);
const rawJoins = cliSrc.split('[p.title, p.directorate].filter(Boolean).join(" \\u00b7 ")').length - 1;
check("neither printing place still joins the stored title and directorate raw",
  rawJoins === 0, `found ${rawJoins} raw joins of p.title and p.directorate`);

/* ------------------------------------------------------------------- the badge, one line -- */
const css = fs.readFileSync(path.join(ROOT, "repo/assets/css/intranet.css"), "utf8");
const badgeRule = /\.person-link \.rk-word,\.person-head \.rk-word\{white-space:nowrap\}/;
check("the level badge on the card and the person page is set to never wrap",
  badgeRule.test(css), "the one-line rule for .rk-word was not found in intranet.css");
check("the one-line rule does not reach the events card's kind label",
  !/\.evr-kind\{white-space:nowrap\}/.test(css) && !/\.evr-kind,[^}]*white-space:nowrap/.test(css),
  ".evr-kind took the nowrap too — it shares the stripe, not the rule");

console.log("");
console.log(findings.length ? `${findings.length} findings, ${pass} ok` : `no findings — ${pass} checks passed`);
console.log(findings.length
  ? "dirrole: the directory still names a team twice, or the level badge can still wrap."
  : "dirrole: the role line names the team once, and the level badge is one line.");
