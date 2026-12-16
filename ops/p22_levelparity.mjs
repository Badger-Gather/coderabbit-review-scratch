/* WHO IS A VOLUNTEER, ASKED OF BOTH HALVES AT ONCE — and of the third classifier nobody knew
 * was one.
 * ============================================================================================
 * Written 12 September 2026 for his ruling that the structured Member type decides.
 *
 * THREE FUNCTIONS DECIDE WHERE A PERSON APPEARS and until this check they were never compared:
 *   · levelOf()   in netlify/actions/training.mjs — decides who OWES a level-assigned requirement
 *   · levelOf()   in repo/assets/js/app.js        — the client's mirror of the same question
 *   · titleRank() in repo/assets/js/app.js        — decides which GROUP the member directory
 *                                                   prints somebody under
 * The first two are a declared mirror. The third was not known to be a classifier at all: it
 * reads the DISPLAY TITLE, and `[/\bcoordinator\b/, 50]` put anybody whose title contained the
 * word "Coordinator" in the Staff band — including a person whose Member type said Volunteer.
 * The roster said Volunteer and the directory said Staff, about one person, on the same day.
 *
 * NO MIRROR ASSERTION (docs/CHECKS.md). The expectations below are written by hand from the
 * field registry's own sentence — "Staff, Volunteer, Advisor." — not computed from either
 * implementation. Both are then run against them, and against each other.
 *
 * IT RUNS THE REAL SOURCE. Neither half exports these functions and neither can import the
 * other, so each is sliced out of its own file and evaluated. A slice that stops matching is a
 * FAILURE, never a skip: a check that quietly measures nothing is the defect gates/honest.mjs
 * exists for. The population is asserted too — how many cases ran, not only that none failed.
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

console.log(`\nWho is a Volunteer — both halves and the directory, one table\n${"=".repeat(72)}`);

/* ---------------------------------------------------------------- slice the server's half -- */
const srvSrc = fs.readFileSync(path.join(ROOT, "netlify/actions/training.mjs"), "utf8");
const srvBlock = srvSrc.match(/const LEVELS = \[[\s\S]*?\n\}\n(?=\n)/);
check("the server's LEVELS/levelOf block was found in training.mjs", !!srvBlock,
  "the slice pattern stopped matching — this check measured NOTHING until it is repaired");
if (!srvBlock) { console.log(`\n${findings.length} findings`); process.exit(0); }
const srv = new Function(srvBlock[0] + "\nreturn { levelOf, LEVELS };")();

/* ---------------------------------------------------------------- slice the client's half -- */
const cliSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const cliLevels = cliSrc.match(/ {2}var LEVEL_WORDS = \[[\s\S]*?\n {2}function levelConflict\(p\) \{[\s\S]*?\n {2}\}/);
const cliOrder  = cliSrc.match(/ {2}var TITLE_ORDER = \[[\s\S]*?\n {2}\];/);
const cliRank   = cliSrc.match(/ {2}var TYPE_BAND = \{[\s\S]*?\n {2}function titleRank\(p\) \{[\s\S]*?\n {2}\}/);
check("the client's LEVEL_WORDS/levelOf block was found in app.js", !!cliLevels,
  "the slice pattern stopped matching — repair it rather than trusting the run");
check("the client's TITLE_ORDER and TYPE_BAND/titleRank blocks were found in app.js", !!(cliOrder && cliRank),
  "the slice pattern stopped matching — repair it rather than trusting the run");
if (!cliLevels || !cliOrder || !cliRank) { console.log(`\n${findings.length} findings`); process.exit(0); }
/* edt() is the editable-copy resolver; here it is the identity, which is what it returns before
   any director has re-worded anything and is the only value this check may assume. */
const cli = new Function(
  "var edt = function (k, v) { return v; };\n" +
  cliLevels[0] + "\n" + cliOrder[0] + "\n" + cliRank[0] +
  "\nreturn { levelOf: levelOf, levelIdOf: (typeof levelIdOf === 'function' ? levelIdOf : null), levelConflict: levelConflict, titleRank: titleRank, bucketIdFor: bucketIdFor };")();

/* ------------------------------------------------------------------- the table, by hand ---- */
/* THE ACCEPTANCE CASE IS ROW 1 and it is the reason this file exists. */
const CASES = [
  { why: "HIS CASE — Member type Volunteer, title 'SPILL Coordinator'",
    p: { memberType: "Volunteer", roleLevel: "", internalTitle: "SPILL Coordinator" }, want: "Volunteer" },
  { why: "the same person after a reload, with Role level filled in as Coordinator",
    p: { memberType: "Volunteer", roleLevel: "Coordinator", internalTitle: "SPILL Coordinator" }, want: "Volunteer" },
  { why: "a plain Volunteer",
    p: { memberType: "Volunteer", roleLevel: "Volunteer", internalTitle: "Volunteer" }, want: "Volunteer" },
  { why: "an Executive Director",
    p: { memberType: "Staff", roleLevel: "Director", internalTitle: "Executive Director" }, want: "Director" },
  { why: "an Associate Director — caught by the first row, not by 'director' alone",
    p: { memberType: "Staff", roleLevel: "Associate Director", internalTitle: "Associate Director" }, want: "Director" },
  { why: "a Staff Coordinator stays Staff",
    p: { memberType: "Staff", roleLevel: "Coordinator", internalTitle: "Programs Coordinator" }, want: "Staff" },
  { why: "an Advisor is its own group now, not Staff",
    p: { memberType: "Advisor", roleLevel: "Advisor", internalTitle: "Faculty Advisor" }, want: "Advisor" },
  { why: "Member type blank — Role level decides, exactly as before",
    p: { memberType: "", roleLevel: "Volunteer", internalTitle: "SPILL Coordinator" }, want: "Volunteer" },
  { why: "both structured fields blank — the title is the last resort",
    p: { memberType: "", roleLevel: "", internalTitle: "Peer Facilitator" }, want: "Staff" },
  { why: "nothing on file is in no bucket, so nobody is swept into an assignment",
    p: { memberType: "", roleLevel: "", internalTitle: "" }, want: "" },
  { why: "a contradiction — Member type wins and the warning is what tells the director",
    p: { memberType: "Volunteer", roleLevel: "Director", internalTitle: "Director of Craft Nights" }, want: "Volunteer" },
];

let agreed = 0;
for (const c of CASES) {
  const a = srv.levelOf(c.p), b = cli.levelOf(c.p);
  check(`${c.why} → ${JSON.stringify(c.want)}`, a === c.want && b === c.want,
    `server said ${JSON.stringify(a)}, client said ${JSON.stringify(b)}`);
  if (a === b) agreed++;
}
check(`both halves gave the same answer on all ${CASES.length} cases`, agreed === CASES.length,
  `${CASES.length - agreed} disagreed`);
check(`the table ran ${CASES.length} cases, not zero`, CASES.length === 11, `ran ${CASES.length}`);

/* GOALS-ROLE, 8 Oct 2026: the Mock decides who has goals by role with levelIdOf(), the id half of the
   client's levelOf(), and the server with training.mjs's levelOf(), which returns ids. Same table, as ids. */
check("the client's levelIdOf() was found in app.js", typeof cli.levelIdOf === "function",
  "the Mock's goals-by-role reads it — repair the slice or the split");
if (typeof cli.levelIdOf === "function") {
  let ids = 0;
  for (const c of CASES) if (cli.levelIdOf(c.p) === srv.levelOf(c.p)) ids++;
  check(`the page's role ids match the server's on all ${CASES.length} cases`, ids === CASES.length, `${CASES.length - ids} differed`);
}

/* ------------------------------------------- the directory's third classifier, on his case -- */
/* THE GROUP BOUNDARIES ARE COPIED FROM THE DIRECTORY'S OWN GROUPS BY HAND, not read from it —
   a boundary read from the code under test proves nothing about the code under test. */
const groupOf = (p) => {
  const r = cli.titleRank(p);
  if (r >= 0 && r <= 30) return "Executive & Directors";
  if (r > 30 && r <= 60) return "Staff";
  if (r > 60 && r <= 80) return "Volunteers";
  return "Advisors and Campus Partners";
};
const HIS = { memberType: "Volunteer", roleLevel: "", internalTitle: "SPILL Coordinator", title: "SPILL Coordinator" };
check("the directory does NOT print his Volunteer SPILL Coordinator under Staff",
  groupOf(HIS) !== "Staff", `it printed them under ${JSON.stringify(groupOf(HIS))} (rank ${cli.titleRank(HIS)})`);
check("the directory prints them under Volunteers",
  groupOf(HIS) === "Volunteers", `it printed them under ${JSON.stringify(groupOf(HIS))}`);
check("a Staff Coordinator is still printed under Staff — the fix did not move everybody",
  groupOf({ memberType: "Staff", roleLevel: "Coordinator", internalTitle: "Programs Coordinator" }) === "Staff");
check("an Executive Director whose Member type is Staff is still in Executive & Directors",
  groupOf({ memberType: "Staff", roleLevel: "Director", internalTitle: "Executive Director" }) === "Executive & Directors");
check("a blank Member type leaves the title deciding, unchanged",
  groupOf({ memberType: "", roleLevel: "", internalTitle: "SPILL Coordinator" }) === "Staff");
/* ORDER SURVIVES THE CLAMP — the whole reason the rank is mapped rather than flattened. */
const volCoord = cli.titleRank({ memberType: "Volunteer", internalTitle: "SPILL Coordinator" });
const volFac   = cli.titleRank({ memberType: "Volunteer", internalTitle: "Peer Facilitator" });
check("two Volunteers still sort by title inside Volunteers", volCoord < volFac,
  `coordinator ranked ${volCoord}, facilitator ranked ${volFac}`);

/* ------------------------------------------------------------------- the contradiction ----- */
const cf = cli.levelConflict({ memberType: "Volunteer", roleLevel: "Director" });
check("a contradiction is reported rather than guessed at", !!cf && cf.memberType === "Volunteer" && cf.roleLevel === "Director",
  JSON.stringify(cf));
check("agreement is not reported as a contradiction",
  cli.levelConflict({ memberType: "Volunteer", roleLevel: "Volunteer" }) === null);

/* THE ORDINARY DIRECTOR IS NOT A CONTRADICTION. Member type's range is "Staff, Volunteer,
   Advisor" and has no value meaning Director, so Staff beside Role level Director is the only
   way the roster can spell one. This check exists because the warning shipped firing on exactly
   this row — every director in the organisation — and naming Staff as the winner while
   levelOf() returned Director. The four cases above proved levelOf() right and said nothing
   about the sentence shown beside it. */
for (const p of [
  { memberType: "Staff", roleLevel: "Director", internalTitle: "Executive Director" },
  { memberType: "Staff", roleLevel: "Associate Director", internalTitle: "Associate Director" },
]) {
  check(`Member type Staff beside Role level ${JSON.stringify(p.roleLevel)} is not a contradiction`,
    cli.levelConflict(p) === null, JSON.stringify(cli.levelConflict(p)));
}

/* AND WHEREVER ONE IS REPORTED, THE WINNER IT NAMES IS levelOf()'s ANSWER. This is the
   invariant, not a case list: a warning that states an outcome the resolver will not produce is
   the same defect as two resolvers disagreeing, which is what this whole file exists to catch.
   Run over every row in the table above plus the two directly above, so a case added to CASES
   is covered here for free. */
let checked = 0;
for (const p of CASES.map((c) => c.p).concat([
  { memberType: "Staff", roleLevel: "Volunteer", internalTitle: "Volunteer" },
  { memberType: "Advisor", roleLevel: "Coordinator", internalTitle: "Programs Coordinator" },
])) {
  const c = cli.levelConflict(p);
  if (!c) continue;
  checked++;
  check(`the warning for ${JSON.stringify(p.memberType)}/${JSON.stringify(p.roleLevel)} names the level levelOf() returns`,
    c.wins === cli.levelOf(p), `the warning says ${JSON.stringify(c.wins)}, levelOf() says ${JSON.stringify(cli.levelOf(p))}`);
}
check("at least one contradiction was actually exercised, so the loop above measured something",
  checked > 0, `it reported none, so nothing was compared`);

/* --------------------------------------------- every bucket has a checkbox that can reach it */
const cliLevelsFn = cliSrc.match(/function levels\(\) \{ return \[[\s\S]*?\]; \}/);
check("levels() was found in app.js", !!cliLevelsFn, "the slice pattern stopped matching");
if (cliLevelsFn) {
  const emitted = new Function("var edt = function (k, v) { return v; };\n" + cliLevelsFn[0] + "\nreturn levels();")();
  const buckets = srv.LEVELS.map((l) => l.id);
  const unreachable = buckets.filter((b) => !emitted.includes(b));
  check(`every one of the ${buckets.length} buckets has a checkbox that can reach it`,
    unreachable.length === 0, `no checkbox emits ${JSON.stringify(unreachable)}`);
  const empty = emitted.filter((e) => !buckets.includes(e));
  check(`every one of the ${emitted.length} checkboxes matches a bucket`,
    empty.length === 0, `${JSON.stringify(empty)} matches nobody`);
}

console.log("");
console.log(findings.length ? `${findings.length} findings, ${pass} ok` : `no findings — ${pass} checks passed`);
console.log(findings.length
  ? "levelparity: the two halves, or the directory, do not agree about who is a Volunteer."
  : "levelparity: both halves and the member directory give one answer for every case in the table.");
