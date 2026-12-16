/* WHO'S THAT BADGER? AND THE SHARED REWARDS — scoring, marking, the pool, the inventory, the boards,
 * and every reward source. 3 October 2026.
 *
 * Drives netlify/actions/peoplequiz.mjs over HTTP against ops/dev.mjs — the real router, the real
 * tiers, a throwaway database — the way a member's browser drives it. What it proves, and why:
 *
 *   · THE TWO COPIES OF THE SCORING RULE AGREE. The browser prints each question's points from
 *     pqScore() in repo/assets/js/app.js; the server stores scoreOf(). Both are run over every
 *     shape a question can take and compared pairwise, and the client copy is read OUT OF app.js
 *     so a third copy cannot make this pass. A deliberate break of the client copy must be seen.
 *   · the rule is the stated rule: hand-written cases from the contract, not from either copy;
 *   · who may appear: an active account with a photo, never the player, never somebody who
 *     switched their face out;
 *   · the server marks every answer itself — a forged answer (an option not in the quiz, the
 *     right answer missing from the options, a question about the player, a SPILL question about
 *     somebody with no role written down) is refused, not scored;
 *   · the player is the session's, and a round is at most twenty answers;
 *   · the boards add up, and recognition counts only face-to-name questions;
 *   · signed out, nothing answers.
 *
 *   SITE=http://127.0.0.1:8899 node ops/suite_peoplequiz.mjs
 * Prints "N passed, M failed" — the stdout is the result. Every person here is fictional.
 */
process.env.BSI_LOCAL_DB = "1";

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { digest } from "../netlify/lib/merge.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SITE = process.env.SITE || "http://127.0.0.1:8899";
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "create fictional accounts, give them photos and post quiz answers");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD;

let pass = 0, fail = 0;
const check = (n, ok, d = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`);
  ok ? pass++ : fail++; return ok;
};

console.log(`\nWho's That Badger? and the shared rewards — ${SITE}\n${"=".repeat(70)}`);

/* ================================================================ 1 · the two scoring copies */
const { scoreOf, PQ_POINTS, PQ_BONUS, PQ_CLUE_STEP, PQ_FACETS, PQ_GAME_FMTS } = await import(path.join(ROOT, "netlify/actions/peoplequiz.mjs"));
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
function extractClient(src) {
  const a = src.indexOf("  function pqScore(g) {");
  if (a === -1) return null;
  const b = src.indexOf("\n  }\n", a);
  if (b === -1) return null;
  return src.slice(a, b + 4);
}
const clientText = extractClient(appSrc);
check("the client's pqScore() was found in app.js", !!clientText, "the anchor `  function pqScore(g) {` is missing — this case can no longer read the copy it compares");
function loadClient(text) {
  /* The client's constants are handed in as the server declares them, so a constant that drifted
     in app.js alone is caught by the constant check below rather than hidden here. */
  return new Function("PQ_FACETS", "PQ_POINTS", "PQ_BONUS", "PQ_CLUE_STEP", "PQ_GAME_FMTS", text + "\nreturn pqScore;")(
    PQ_FACETS, PQ_POINTS, PQ_BONUS, PQ_CLUE_STEP, PQ_GAME_FMTS);
}
const SHAPES = [];
const ASKS = [["name"], ["dir"], ["role"], ["spill"], ["year"], ["major"], ["bio"], ["name", "dir"], ["name", "role"],
  ["name", "spill"], ["dir", "spill"], ["name", "dir", "spill"], ["name", "dir", "major"], ["dir", "year"], [], ["bogus"]];
for (const asks of ASKS) {
  for (let m = 0; m < 8; m++) {
    const right = {}; asks.forEach((a, i) => { right[a] = !!(m & (1 << i)); });
    SHAPES.push({ fmt: "f2t", asks, right });
  }
  for (const pr of [true, false, undefined]) SHAPES.push({ fmt: "t2f", asks, pickedRight: pr });
  for (let t = 0; t <= 4; t++) for (let g = 0; g <= 4; g++) for (let bd = 0; bd <= 3; bd++) {
    SHAPES.push({ fmt: "t2f", asks, truth: t, good: g, bad: bd });
  }
}
for (let c = 0; c <= 6; c++) for (let sh = 0; sh <= 6; sh++) for (const pr of [true, false]) SHAPES.push({ fmt: "who", clues: c, shown: sh, pickedRight: pr });
SHAPES.push({ fmt: "t2f", asks: ["dir"], truth: "3", good: "x", bad: -2 }, { fmt: "zzz", asks: ["dir"] }, {}, { fmt: "who" });
/* WTB-33..35 — the three game formats, every count from nothing to past the truth */
for (const fmt of ["connect", "build", "sort"]) {
  for (const asks of [["name"], ["dir"], ["role"], ["spill"], ["name", "dir"], ["name", "dir", "role"], ["name", "dir", "spill"], ["name", "dir", "role", "spill"], []]) {
    for (let t = 0; t <= 4; t++) for (let g = 0; g <= 5; g++) for (let bd = 0; bd <= 3; bd++) {
      SHAPES.push({ fmt, asks, truth: t, good: g, bad: bd, right: { name: (t + g) % 2 === 0, dir: g % 3 !== 0, role: bd % 2 === 0 } });
    }
  }
}
SHAPES.push({ fmt: "build", asks: ["name", "dir", "spill"], right: { name: true, dir: true }, truth: "2", good: "1", bad: null }, { fmt: "connect" }, { fmt: "sort", asks: ["bogus"], truth: 3, good: 3 });
/* THE CLIENT'S OWN CONSTANTS, read out of app.js and compared with the server's. */
const constOf = (name) => { const m = new RegExp(`var ${name} = ([^;]+);`).exec(appSrc); return m ? m[1].trim() : null; };
check("the client's point table, bonus and clue step are the server's",
      constOf("PQ_POINTS") === "{ easy: 10, medium: 20, hard: 30 }" && constOf("PQ_BONUS") === String(PQ_BONUS) && constOf("PQ_CLUE_STEP") === String(PQ_CLUE_STEP) &&
      constOf("PQ_FACETS") === JSON.stringify(PQ_FACETS).replace(/,/g, ", ") && constOf("PQ_GAME_FMTS") === JSON.stringify(PQ_GAME_FMTS).replace(/,/g, ", "),
      `${constOf("PQ_POINTS")} / ${constOf("PQ_BONUS")} / ${constOf("PQ_CLUE_STEP")} / ${constOf("PQ_FACETS")}`);
function compare(clientFn) {
  let diffs = 0, first = "";
  for (const s of SHAPES) {
    const a = JSON.stringify(scoreOf(s)), b = JSON.stringify(clientFn(s));
    if (a !== b) { diffs++; if (!first) first = `${JSON.stringify(s)} → server ${a}, client ${b}`; }
  }
  return { diffs, first };
}
if (clientText) {
  const cmp = compare(loadClient(clientText));
  check(`the client and the server score all ${SHAPES.length} question shapes identically`, cmp.diffs === 0, cmp.first);
  /* THE MUTATION: the hard points moved in the client copy alone must be seen. */
  const broken = clientText.replace("PQ_POINTS[level]", "(level === \"hard\" ? 25 : PQ_POINTS[level])");
  const cmpBroken = broken !== clientText ? compare(loadClient(broken)) : { diffs: 0 };
  check("a deliberately broken client copy is caught", cmpBroken.diffs > 0,
        "changing the client's hard points did not produce a single mismatch — the comparison is not comparing");
}

/* ================================================================ 1b · the two marking copies
   The browser's demo backend (the Mock in app.js) marks answers with mockPqMark(); the server with
   mark(). Iron rule 2's blind spot is VALUES, so both are run over the same pool and the same
   thousand answers — valid ones and broken ones — and must agree on every one. */
const { markOf, PQ_SPILL } = await import(path.join(ROOT, "netlify/actions/peoplequiz.mjs"));
function grab(name) {
  const a = appSrc.indexOf(`    function ${name}(`);
  if (a === -1) return null;
  const b = appSrc.indexOf("\n    }\n", a);
  return b === -1 ? null : appSrc.slice(a, b + 6);
}
/* THE CLIENT FUNCTIONS THE MOCK'S MARKING USES (two-space indent: they sit in the client part of
   app.js) — pqHas/pqKnown for a SPILL list, pqNameAs for abbreviated names (3 October 2026, 23:20). */
function grab2(name) {
  const a = appSrc.indexOf(`  function ${name}(`);
  if (a === -1) return null;
  const b = appSrc.indexOf("\n  }\n", a);
  return b === -1 ? null : appSrc.slice(a, b + 4);
}
const MOCK_NAMES = ["mockPqBioHas", "mockPqValid", "mockPqNameClear", "mockPqMark"];
const CLIENT_NAMES = ["pqHas", "pqKnown", "pqNameAs"];
const mockParts = MOCK_NAMES.map(grab).concat(CLIENT_NAMES.map(grab2));
check("the Mock's marking functions were found in app.js", mockParts.every(Boolean),
      mockParts.map((x, i) => (x ? "" : MOCK_NAMES.concat(CLIENT_NAMES)[i])).join(" "));
if (mockParts.every(Boolean)) {
  const mockMark = new Function("AREA_IDS", "PQ_SPILL_M", "PQ_FACETS_M", "PQ_NAME_FMTS",
    mockParts.join("\n") + "\nreturn mockPqMark;")(["engagement", "programs", "wellness", "business", "spill", "executive"],
    PQ_SPILL, PQ_FACETS, ["full", "ii", "il", "fl"]);
  /* SPILL IS A LIST and a name rides along, as poolMap() builds them; one face holds two roles and
     two share initials, so the multi-role and abbreviated-name rules are both exercised. */
  const P = {
    "a@x.edu": { name: "Ann Able", area: "engagement", spill: ["none"], role: "Director", year: "2027", major: "Biology", bio: "I love hiking." },
    "b@x.edu": { name: "Bo Baker", area: "programs", spill: ["SPILL Operations Coordinator"], role: "Volunteer", year: "2028", major: "History", bio: "Pottery and soccer." },
    "c@x.edu": { name: "Cy Cole", area: "programs", spill: [], role: "", year: "", major: "", bio: "" },
    "d@x.edu": { name: "Di Dunn", area: "wellness", spill: ["SPILL Student Supporter", "SPILL Operations Coordinator"], role: "Director", year: "2027", major: "Biology", bio: "coffee, hiking" },
    "e@x.edu": { name: "Ed Dunn", area: "", spill: ["none"], role: "Coordinator", year: "2029", major: "", bio: "chess" },
    "f@x.edu": { name: "Flo Fox", area: "programs", spill: ["SPILL Student Supporter"], role: "Volunteer", year: "2028", major: "Art", bio: "" },
    "g@x.edu": { name: "Gil Gray", area: "programs", spill: ["none"], role: "Volunteer", year: "2027", major: "", bio: "" },
  };
  const poolMap = new Map(Object.entries(P)), poolObj = P, ME2 = "z@x.edu";
  const E = Object.keys(P).concat([ME2, "nobody@x.edu"]);
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const some = (a, n) => a.filter(() => rnd() < n);
  const VALS = { dir: ["engagement", "programs", "wellness", "spill", "bogus"], spill: ["none", "SPILL Student Supporter", "SPILL Operations Coordinator", "x"],
    role: ["Director", "Volunteer", "Coordinator", ""], year: ["2027", "2028", "2029", "27"], major: ["Biology", "History", ""] };
  const answers = [];
  for (let i = 0; i < 1500; i++) {
    const t = rnd();
    if (t < 0.4) {
      const asks = some(["name", "dir", "role", "spill", "year", "major"], 0.35); if (!asks.length) asks.push("name");
      const options = {}, picks = {};
      for (const f of asks) { options[f] = f === "name" ? some(E, 0.6) : some(VALS[f], 0.7); picks[f] = pick((options[f].length ? options[f] : [""]).concat([""])); }
      answers.push({ fmt: "f2t", asks: rnd() < 0.05 ? asks.concat(["bogus"]) : asks, subject: pick(E), options, picks, nfmt: pick(["full", "ii", "il", "fl", undefined, "zz"]) });
    } else if (t < 0.75) {
      const kind = pick([["name"], ["bio"], ["dir"], ["spill"], ["role"], ["year"], ["dir", "spill"], ["dir", "year"], ["dir", "role", "year"]]);
      const prompt = {};
      for (const f of kind) prompt[f] = f === "name" ? pick(E) : f === "bio" ? pick(["hiking", "coffee", "chess", "the", "soccer"]) : pick(VALS[f]);
      const options = some(E, 0.7);
      answers.push({ fmt: "t2f", asks: kind, prompt, options, picks: some(options, 0.4), nfmt: pick(["full", "ii", "il", "fl", undefined]) });
    } else {
      const fs2 = ["dir", "role", "spill", "year", "major", "bio", "name"];
      const clues = Array.from({ length: 1 + Math.floor(rnd() * 5) }, () => { const f = pick(fs2); return { f, v: f === "bio" ? pick(["hiking", "chess"]) : pick(VALS[f] || ["x"]) }; });
      const options = some(E, 0.7);
      answers.push({ fmt: "who", clues, shown: Math.floor(rnd() * 6), options, picks: some(options, 0.3).slice(0, 2) });
    }
  }
  /* and answers built to be VALID, so agreement is measured on accepted answers too */
  const PE = Object.keys(P);
  for (let i = 0; i < 500; i++) {
    const subj = pick(PE), who = P[subj];
    const asks = ["name"].concat(["dir", "role", "spill", "year", "major"].filter((f) => (f === "spill" ? who.spill.length : (f === "dir" ? who.area : who[f])) && rnd() < 0.4));
    const options = {}, picks = {};
    for (const f of asks) {
      const truth = f === "name" ? subj : f === "spill" ? pick(who.spill) : (f === "dir" ? who.area : who[f]);
      const others = f === "name" ? PE.filter((e) => e !== subj) : VALS[f].filter((v) => v && v !== truth && (f !== "year" || /^20/.test(v)) && (f !== "dir" || v !== "bogus") && (f !== "spill" || v !== "x"));
      options[f] = [truth].concat(others.slice(0, 2));
      picks[f] = rnd() < 0.6 ? truth : pick(options[f]);
    }
    answers.push({ fmt: "f2t", asks, subject: subj, options, picks, nfmt: pick(["full", "full", "ii", "il", "fl"]) });
  }
  /* and FIND EVERYONE questions over the four Programs faces, three or more of them right */
  for (let i = 0; i < 200; i++) {
    const opts = ["b@x.edu", "c@x.edu", "f@x.edu", "g@x.edu", "a@x.edu", "d@x.edu", "e@x.edu"].filter(() => rnd() < 0.85);
    answers.push({ fmt: "t2f", asks: ["dir"], prompt: { dir: pick(["programs", "wellness"]) }, options: opts, picks: some(opts, 0.5) });
    answers.push({ fmt: "t2f", asks: ["spill"], prompt: { spill: pick(["SPILL Operations Coordinator", "SPILL Student Supporter", "none"]) }, options: opts.filter((e) => e !== "c@x.edu"), picks: some(opts, 0.5) });
  }
  /* WTB-33..35 — the game formats: random shapes, and shapes built to be valid over the same pool */
  const GF = ["connect", "build", "sort"];
  for (let i = 0; i < 900; i++) {
    const fmt = pick(GF), f = pick(fmt === "connect" ? ["name", "dir", "role", "spill"] : ["dir", "role", "spill", "name"]);
    const faces = some(E, 0.55).slice(0, 7);
    const picks = {};
    if (fmt === "connect") {
      const options = f === "name" ? (rnd() < 0.7 ? faces.slice().reverse() : some(E, 0.5)) : some(VALS[f] || ["x"], 0.8);
      for (const e of faces) if (rnd() < 0.85) picks[rnd() < 0.1 ? e.toUpperCase() : e] = pick(options.concat([""]));
      answers.push({ fmt, asks: rnd() < 0.05 ? [f, "dir"] : [f], faces, options, picks });
    } else if (fmt === "sort") {
      const groups = some(VALS[f] || ["x"], 0.6).filter((v) => v !== "none" || rnd() < 0.2);
      for (const e of faces) picks[e] = some(groups, 0.5);
      answers.push({ fmt, asks: [f], faces, groups, picks });
    } else {
      const subj = pick(E), asks = ["name", "dir"].concat(rnd() < 0.6 ? ["role"] : []).concat(rnd() < 0.6 ? ["spill"] : []);
      const options = { name: some(E, 0.6).slice(0, 6), dir: some(VALS.dir, 0.8), role: some(VALS.role, 0.8), spill: rnd() < 0.7 ? ["none", "SPILL Student Supporter", "SPILL Operations Coordinator", "SPILL Response Coordinator"] : some(VALS.spill, 0.7) };
      answers.push({ fmt, asks: rnd() < 0.05 ? asks.reverse() : asks, subject: subj, options,
                     picks: { name: pick(options.name.concat([""])), dir: pick(options.dir.concat([""])), role: pick(options.role.concat([""])), spill: some(options.spill, 0.5) } });
    }
  }
  for (let i = 0; i < 300; i++) {
    /* valid: Di Dunn holds two SPILL roles; the Programs faces sort into SPILL groups; names connect one to one */
    const w = rnd();
    if (w < 0.34) {
      const faces = ["a@x.edu", "b@x.edu", "f@x.edu", "g@x.edu"].filter(() => rnd() < 0.9).slice(0, 4);
      const f = pick(["name", "dir", "role"]), opts = f === "name" ? faces.slice().reverse() : f === "dir" ? ["engagement", "programs", "wellness"] : ["Director", "Volunteer", "Coordinator"];
      const picks = {}; for (const e of faces) picks[e] = rnd() < 0.7 ? (f === "name" ? e : P[e][f === "dir" ? "area" : "role"]) : pick(opts);
      answers.push({ fmt: "connect", asks: [f], faces, options: opts, picks });
    } else if (w < 0.67) {
      const picks = { name: pick(["d@x.edu", "a@x.edu"]), dir: pick(["wellness", "programs"]), role: pick(["Director", "Volunteer"]), spill: some(["none", "SPILL Student Supporter", "SPILL Operations Coordinator", "SPILL Response Coordinator"], 0.5) };
      answers.push({ fmt: "build", asks: ["name", "dir", "role", "spill"], subject: "d@x.edu",
                     options: { name: ["a@x.edu", "d@x.edu", "f@x.edu"], dir: ["programs", "wellness"], role: ["Director", "Volunteer"], spill: ["none", "SPILL Student Supporter", "SPILL Operations Coordinator", "SPILL Response Coordinator"] }, picks });
    } else {
      const faces = ["b@x.edu", "d@x.edu", "f@x.edu", "a@x.edu", "g@x.edu"].filter(() => rnd() < 0.9);
      const picks = {}; for (const e of faces) picks[e] = some(["SPILL Student Supporter", "SPILL Operations Coordinator"], 0.6);
      answers.push({ fmt: "sort", asks: ["spill"], faces, groups: ["SPILL Student Supporter", "SPILL Operations Coordinator"], picks });
      answers.push({ fmt: "sort", asks: ["dir"], faces, groups: ["programs", "engagement", "wellness"], picks: Object.fromEntries(faces.map((e) => [e, some(["programs", "engagement", "wellness"], 0.4)])) });
    }
  }
  let diffs = 0, accepted = 0, firstDiff = "", gameOk = 0;
  for (const a of answers) {
    const sv = markOf(a, poolMap, ME2), mv = mockMark(JSON.parse(JSON.stringify(a)), poolObj, ME2);
    if (sv) accepted++;
    if (sv && GF.includes(a.fmt)) gameOk++;
    if (JSON.stringify(sv) !== JSON.stringify(mv)) { diffs++; if (!firstDiff) firstDiff = `${JSON.stringify(a)}\n         server ${JSON.stringify(sv)}\n         mock   ${JSON.stringify(mv)}`; }
  }
  check(`the server and the Mock mark all ${answers.length} answers identically (${accepted} accepted)`, diffs === 0 && accepted > 50, firstDiff || `accepted ${accepted}`);
  check(`…and the game formats are among the accepted (${gameOk})`, gameOk > 60, `accepted game-format answers ${gameOk}`);
}

/* ADMIN-CLARITY-AFTER:4–5 — run the shipped roll-ups and save caller without a browser or database.
   Directorate scope is the roster cell, not the area used for grouping; off-by-role goals still count. */
{
  const between = (src, a, b) => {
    const start = src.indexOf(a), end = src.indexOf(b, start + a.length);
    if (start < 0 || end < 0) throw new Error(`Goals regression anchor missing: ${a}`);
    return src.slice(start, end);
  };
  const goalSrc = fs.readFileSync(path.join(ROOT, "netlify/actions/goals.mjs"), "utf8");
  const trainSrc = fs.readFileSync(path.join(ROOT, "netlify/actions/training.mjs"), "utf8");
  const scopeSrc = between(trainSrc, "export async function trainScope(", "const MSG_OTHER_DIR_OPEN").replace(/export /g, "");
  const progressSrc = between(goalSrc, "async function progress(", "/* ---------- the export");
  const actionSrc = between(goalSrc, "  adminGoalsProgress: {", "  /* ---------- adminGoalsFor");
  const mockSrc = between(appSrc, '      if (action === "adminGoalsProgress") {', '      if (action === "adminGoalsFor") {');
  const mockScopeSrc = between(appSrc, "      function mockTrainInScope(", "      function done(");
  const date = "2030-04-01", later = "2030-05-01";
  const member = (username, directorate, area, active = true) => ({ username, name: username, active,
    profile: { directorate, area, internalTitle: "Staff" } });
  const ppl = [member("dir", "Engagement", "engagement"), member("one", "Engagement", "engagement"),
    member("two", "Engagement", "programs"), member("none", "Engagement", ""), member("off", "Engagement", "engagement"),
    member("outside", "Programs", "engagement"), member("inactive", "Engagement", "engagement", false),
    member("blank", "", ""), member("case", "engagement", "engagement")];
  const makeGoal = (id, username, due = later, state = "active") => ({ id, username, due, state, pct: 20, updates: [] });
  const goals = [makeGoal("a", "one", date), makeGoal("b", "two"), makeGoal("c", "two", later, "notcomplete"),
    makeGoal("d", "none", later, "complete"), makeGoal("e", "off", date), makeGoal("f", "outside", date),
    makeGoal("g", "outside"), makeGoal("h", "outside", later, "notcomplete"), makeGoal("i", "inactive", date),
    makeGoal("j", "blank"), makeGoal("k", "case"), makeGoal("l", "one", date, "removed")];
  const users = Object.fromEntries(ppl.map((p) => [p.username, p]));
  const sql = async (parts, ...values) => {
    const text = parts.join("?");
    if (/SELECT profile FROM people/.test(text)) return [{ profile: (users[values[0]] || {}).profile || {} }];
    if (/FROM people WHERE active/.test(text)) return ppl.filter((p) => p.active);
    if (/FROM goals g/.test(text)) return goals.filter((g) => g.state !== "removed" &&
      (!/g.username = ANY/.test(text) || values[0].includes(g.username)));
    throw new Error(`Unexpected Goals fixture query: ${text}`);
  };
  const train = new Function("sql", "isSuperTier", scopeSrc + "return { trainScope, trainInScope };")(sql,
    (t) => t === "super" || t === "webadmin"); // the store's isSuperTier, stubbed as this suite stubs its other dependencies — trainScope calls it since the Web Admin tier build (15 Nov 2026)
  const st = { visible: false, graceDays: 3 };
  const env = { sql, ...train, closePastDue: async () => {}, isTestProfile: (prof) => !!(prof && prof.test === true), stateOnRead: (state, due, graceDays, today) => { if (state !== "active" || !due) return state; const x = new Date(Date.parse(today + "T00:00:00Z")); x.setUTCDate(x.getUTCDate() - graceDays); return due < x.toISOString().slice(0, 10) ? "notcomplete" : state; }, updatesFor: async () => new Map(), todayIso: () => date,
    addDays: () => "2030-04-08", shapeGoal: (g) => ({ ...g, updates: [] }), shownName: (n) => n,
    areaOf: (p) => p.area, familyOf: () => "other", personOn: (_st, u) => u !== "off", personSet: () => "",
    goalsSettings: async () => st, settingsFor: async () => ({}), ok: (o) => ({ ok: true, ...o }) };
  const native = new Function(...Object.keys(env), progressSrc + "return ({" + actionSrc + "}).adminGoalsProgress.run;")(...Object.values(env));
  const mockEnv = { s: { users, goals }, action: "adminGoalsProgress", mockIsTest: (s2, k) => { const r = s2.users[k]; return !!(r && r.profile && r.profile.test === true); }, mockGoalStateOnRead: (s2, g) => { if (!g || g.state !== "active") return g ? g.state : ""; const x = new Date(Date.parse(date + "T00:00:00Z")); x.setUTCDate(x.getUTCDate() - st.graceDays); return String(g.due) < x.toISOString().slice(0, 10) ? "notcomplete" : "active"; }, mockCloseGoalsPastDue: () => false, quietPut: () => {},
    mockGoalsSettings: () => st, mockGoalToday: () => date, mockAddDays: () => "2030-04-08",
    mockGoalShape: (_s, g) => ({ ...g, updates: [] }), shownName: (n) => n, mockAreaOf: (p) => p.area,
    mockGoalFamily: () => "other", mockGoalPersonOn: (_st, u) => u !== "off", mockGoalPersonSet: () => "",
    mockGoalsSettingsFor: () => ({}), done: (o) => o };
  const mock = new Function(...Object.keys(mockEnv), "rec", "u", mockScopeSrc + mockSrc);
  const cases = [
    ["director", "dir", ["dir", "none", "off", "one", "two"], { goals: 3, people: 3, soon: 2, notComplete: 1, roster: 5 }],
    ["super", "dir", ["blank", "case", "dir", "none", "off", "one", "outside", "two"], { goals: 7, people: 6, soon: 3, notComplete: 2, roster: 8 }],
    ["director", "blank", ["blank"], { goals: 1, people: 1, soon: 0, notComplete: 0, roster: 1 }],
  ];
  const signature = (r) => ({ users: (r.people || []).map((p) => p.username).sort(), totals: r.totals });
  for (const [tier, username, expectedUsers, totals] of cases) {
    const sv = await native({ session: { u: username, t: tier, a: true } });
    const mv = mock(...Object.values(mockEnv), { ...users[username], tier }, username);
    const expected = JSON.stringify({ users: expectedUsers, totals });
    check(`ADMIN-CLARITY-AFTER: Progress totals and rows match ${tier}/${username}'s permitted people in both halves`,
      JSON.stringify(signature(sv)) === expected && JSON.stringify(signature(mv)) === expected,
      JSON.stringify({ server: signature(sv), mock: signature(mv), expected: JSON.parse(expected) }));
  }
  const before = await native({ session: { u: "dir", t: "director", a: true } });
  goals[0].state = "complete";
  const after = await native({ session: { u: "dir", t: "director", a: true } });
  const afterMock = mock(...Object.values(mockEnv), { ...users.dir, tier: "director" }, "dir");
  check("ADMIN-CLARITY-AFTER: a last-goal completion refresh removes it from current totals in both halves",
    before.totals.goals === 3 && after.totals.goals === 2 && after.totals.people === 2 && after.totals.soon === 1 &&
    after.people.find((p) => p.username === "one").n === 0 && JSON.stringify(signature(after)) === JSON.stringify(signature(afterMock)),
    JSON.stringify({ before: before.totals, after: after.totals, mock: afterMock.totals }));
  const renderSrc = between(appSrc, "  function goalProgMainHTML(", "  /* ONE ROW PER PERSON");
  const groupSrc = between(appSrc, "  function goalHasCurrent(", "  /* ---------- GOALS PROGRESS");
  const format = (_key, text, values) => text.replace(/\{(\w+)\}/g, (_m, k) => values[k]);
  const renderEnv = { GOAL_PROG: { q: "", dir: "all", sort: "due", all: false },
    AREA_IDS: ["engagement", "programs"], AREA_TITLE_OF: (id) => id,
    edt: (_key, text) => text, edb: (_key, text) => text, edf: format, edfb: format, esc: String,
    goalOwn: () => "", goalToolbarHTML: () => "", icon: () => "",
    goalStatHTML: (_cls, n, label) => `<b>${n}</b><span>${label}</span>`,
    goalProgPersonHTML: (r) => `<button data-goal-person="${r.username}">${r.n}</button>` };
  const render = new Function("GOAL_ROSTER", ...Object.keys(renderEnv),
    "function goalPeople() { return GOAL_ROSTER.people; }" + groupSrc + renderSrc + "return goalProgMainHTML();");
  const htmlBefore = render(before, ...Object.values(renderEnv)), htmlAfter = render(after, ...Object.values(renderEnv));
  check("ADMIN-CLARITY-AFTER: refreshed rendering hides a person whose last goal completed and updates the reveal",
    htmlBefore.includes('data-goal-person="one"') && !htmlAfter.includes('data-goal-person="one"') &&
    htmlBefore.includes("Show People Without Goals (2)") && htmlAfter.includes("Show People Without Goals (3)") &&
    htmlAfter.includes("<b>2 of 5</b>"), htmlAfter);
  goals[1].state = "complete";
  const lastGroup = await native({ session: { u: "dir", t: "director", a: true } });
  const htmlGroup = render(lastGroup, ...Object.values(renderEnv));
  check("ADMIN-CLARITY-AFTER: the last current goal in a group removes the empty group after refresh",
    htmlBefore.includes('<i></i>programs</h2>') && !htmlGroup.includes('<i></i>programs</h2>') &&
    !htmlGroup.includes('data-goal-person="two"') && htmlGroup.includes("<b>1 of 5</b>") &&
    htmlGroup.includes("Show People Without Goals (4)"), htmlGroup);
  const repaintSrc = between(appSrc, "  function goalRepaintAfterSave(", "  /* ---------- one delegated listener");
  let pending, loads = 0, paints = 0;
  const repaint = new Function("document", "myUsername", "goalLoadRoster", "goalPaintProgress", repaintSrc + "return goalRepaintAfterSave;")(
    { getElementById: (id) => id === "goal-prog" ? {} : null }, () => "someone-else",
    (then) => { loads++; pending = then; }, () => { paints++; });
  repaint("one", { cur: [], past: [] });
  const waited = loads === 1 && paints === 0;
  if (pending) pending();
  check("ADMIN-CLARITY-AFTER: successful update reloads Progress before repainting its groups and totals",
    waited && paints === 1, JSON.stringify({ loads, paints, waited }));
}

/* the stated rule, by hand */
const S = (g) => { const s = scoreOf(g); return `${s.level} ${s.points}/${s.max}${s.full ? " full" : ""}`; };
check("points per part are 10, 20 and 30", PQ_POINTS.easy === 10 && PQ_POINTS.medium === 20 && PQ_POINTS.hard === 30);
check("face to name, right: Easy, 10 of 10, full marks", S({ fmt: "f2t", asks: ["name"], right: { name: true } }) === "easy 10/10 full");
check("pick the face for a name, wrong: Easy, 0 of 10", S({ fmt: "t2f", asks: ["name"], pickedRight: false }) === "easy 0/10");
check("face to directorate, right: Medium, 20 of 20", S({ fmt: "f2t", asks: ["dir"], right: { dir: true } }) === "medium 20/20 full");
check("name + directorate, name right and directorate wrong: Hard, 30 of 60",
      S({ fmt: "f2t", asks: ["name", "dir"], right: { name: true, dir: false } }) === "hard 30/60");
check("name + directorate + SPILL role, all right: Hard, 90 of 90",
      S({ fmt: "f2t", asks: ["name", "dir", "spill"], right: { name: true, dir: true, spill: true } }) === "hard 90/90 full");
check("select all, three faces fit, two right and one wrong picked: Medium, 20 of 60",
      S({ fmt: "t2f", asks: ["dir"], truth: 3, good: 2, bad: 1 }) === "medium 20/60");
check("select all, never below zero", S({ fmt: "t2f", asks: ["spill"], truth: 2, good: 0, bad: 3 }) === "medium 0/40");
check("a class-year question adds the bonus on full marks only: Medium, 40 of 40, then 0 of 40",
      S({ fmt: "f2t", asks: ["year"], right: { year: true } }) === "medium 40/40 full" && S({ fmt: "f2t", asks: ["year"], right: { year: false } }) === "medium 0/40");
check("name + directorate + major, the major wrong: Hard, 60 of 110, no bonus",
      S({ fmt: "f2t", asks: ["name", "dir", "major"], right: { name: true, dir: true, major: false } }) === "hard 60/110");
check("who am I, right on the second of five clues: Hard, 40 of 50", S({ fmt: "who", clues: 5, shown: 2, pickedRight: true }) === "hard 40/50 full");
check("who am I, wrong: nothing", S({ fmt: "who", clues: 4, shown: 1, pickedRight: false }) === "hard 0/40");
check("select all, every right face and one wrong one is not full marks",
      S({ fmt: "t2f", asks: ["dir", "spill"], truth: 2, good: 2, bad: 1 }) === "hard 30/60");

/* ================================================================ 2 · the rig */
let jar = "";
async function api(action, payload = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const sc = res.headers.get("set-cookie") || "";
  const m = /bsi_sess=([^;]*)/.exec(sc);
  if (m) jar = `bsi_sess=${m[1]}`;
  return res.json();
}
/* CF-5, 21 November 2026: an account signed in on a starting password stands as a
   must-change, and the router gate lets that session do nothing but change it. The helper
   completes the remedy on an account's first sign-in and remembers the chosen password, so
   the sections below sign in as they always did. */
const chosenPw = new Map();
async function signIn(username, password) {
  jar = "";
  const offered = chosenPw.get(username) || password;
  const out = await api("login", { username, password: offered });
  if (out && out.ok && out.user && out.user.mustChange) {
    const next = password + "-chosen-1";
    const changed = await api("changePassword", { current: offered, next });
    if (changed && changed.ok) chosenPw.set(username, next);
  }
  if (out && out.ok && (await api("noticeState")).outstanding) await api("acceptNotice");
  return out;
}
const SUPER = "quiz-super@wisc.edu", SUPER_PW = fx.DEMO_PASSWORD;
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SUPER, password: SUPER_PW,
                         name: "Quiz Super", tier: "super", replace: true });
check("the seeded super admin signs in", (await signIn(SUPER, SUPER_PW)).ok === true);

const PW = "local-quiz-1";
/* email, name, directorate, SPILL role, role level, expected graduation, majors, biography */
const PEOPLE = [
  ["quiz-ada@wisc.edu", "Ada Fictional", "engagement", "", "Coordinator", "Spring 2029", "", ""],
  ["quiz-ben@wisc.edu", "Ben Fictional", "engagement", "Operations Coordinator", "Coordinator", "Spring 2027", "Psychology", ""],
  ["quiz-cal@wisc.edu", "Cal Fictional", "programs", "Student Supporter", "Peer Facilitator", "Fall 2028", "Biology", ""],
  ["quiz-dee@wisc.edu", "Dee Fictional", "wellness", "", "Director", "Spring 2027", "History", "I love hiking and far too much coffee."],
  ["quiz-eli@wisc.edu", "Eli Fictional", "spill", "", "Volunteer", "Spring 2029", "", ""],   // in SPILL, no role written down
  ["quiz-fay@wisc.edu", "Fay Fictional", "business", "", "Associate Director", "Spring 2028", "Economics", "Pottery on weekends, soccer on Sundays."],
  ["quiz-gus@wisc.edu", "Gus Fictional", "executive", "", "Director", "", "", ""],             // no photo
  ["quiz-hal@wisc.edu", "Hal Fictional", "programs", "", "Volunteer", "", "", ""],             // switches their face out
];
const cell = (v) => { const t = String(v == null ? "" : v); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const csv = "Email,Name,Permission,Starting password,SPILL role,Role level,Expected graduation,Majors and certificates\n" +
  PEOPLE.map(([e, n, , sp, rl, eg, mj]) => [e, n, "member", PW, sp, rl, eg, mj].map(cell).join(",")).join("\n") + "\n";
const imp = await api("adminImportPeople", { csv, apply: true });
check("eight fictional members arrive by roster upload", imp && imp.ok === true, JSON.stringify(imp).slice(0, 240));
for (const [e, , area] of PEOPLE) await api("adminSetPersonArea", { username: e, area });
for (const [e, , , , , , , bio] of PEOPLE) {
  if (e === "quiz-gus@wisc.edu") continue;
  await signIn(e, PW);
  if (bio) await api("saveMyBio", { bio });
  const id = Buffer.from(e).toString("hex").slice(0, 28).padEnd(28, "a");
  const ph = await api("setPhoto", { dataUrl: `https://lh3.googleusercontent.com/d/${id}=w400` });
  if (!ph.ok) check(`${e} sets a photo`, false, JSON.stringify(ph));
}
await signIn("quiz-hal@wisc.edu", PW);
check("a member can switch their own face out", (await api("savePref", { key: "pqOut", value: "1" })).ok === true);

/* ================================================================ 3 · the pool */
jar = "";
const anon = await api("peopleQuizBoard");
check("signed out, the board does not answer", anon.ok !== true);

const ME = "quiz-ada@wisc.edu";
await signIn(ME, PW);
const b0 = await api("peopleQuizBoard");
check("a member reads the board", b0.ok === true, JSON.stringify(b0).slice(0, 200));
const pool = (b0.pool || []).slice().sort();
check("the pool is the faces with photos, without the player and without the face switched out",
      JSON.stringify(pool) === JSON.stringify(["quiz-ben@wisc.edu", "quiz-cal@wisc.edu", "quiz-dee@wisc.edu", "quiz-eli@wisc.edu", "quiz-fay@wisc.edu"]),
      JSON.stringify(pool));
check("the term is named", b0.term && ["spring", "summer", "fall"].includes(b0.term.season) && /^\d{4}-\d{2}-01$/.test(b0.term.start), JSON.stringify(b0.term));
check("the player's own face is in the quiz", b0.myFace && b0.myFace.out === false);

/* ================================================================ 4 · marking */
const BEN = "quiz-ben@wisc.edu", CAL = "quiz-cal@wisc.edu", DEE = "quiz-dee@wisc.edu", ELI = "quiz-eli@wisc.edu", FAY = "quiz-fay@wisc.edu";
const answers = [
  /* 1 · face to name, right: easy 10/10, recognition for Ben right */
  { fmt: "f2t", asks: ["name"], subject: BEN, options: { name: [BEN, CAL, DEE, FAY] }, picks: { name: BEN } },
  /* 2 · face to name + directorate, name right, directorate wrong: hard 30/60 */
  { fmt: "f2t", asks: ["name", "dir"], subject: CAL, options: { name: [CAL, DEE, FAY], dir: ["engagement", "programs", "wellness"] },
    picks: { name: CAL, dir: "wellness" } },
  /* 3 · pick the face for a name, wrong: easy 0/10, recognition for Dee wrong */
  { fmt: "t2f", asks: ["name"], prompt: { name: DEE }, options: [BEN, DEE, FAY], picks: [FAY] },
  /* 4 · select everyone in Programs from four — ONE right face. Stored until 3 October 2026; REFUSED
         since his WTB-25 ruling that Find Everyone has at least three right faces. */
  { fmt: "t2f", asks: ["dir"], prompt: { dir: "programs" }, options: [BEN, CAL, DEE, FAY], picks: [CAL, BEN] },
  /* 5 · SPILL role of Ben, right: medium 20/20 */
  { fmt: "f2t", asks: ["spill"], subject: BEN, options: { spill: ["none", "SPILL Student Supporter", "SPILL Operations Coordinator", "SPILL Response Coordinator"] }, picks: { spill: "SPILL Operations Coordinator" } },
  /* --- forged, every one refused --- */
  { fmt: "f2t", asks: ["name"], subject: BEN, options: { name: [BEN, "quiz-gus@wisc.edu"] }, picks: { name: BEN } },          // no-photo option
  { fmt: "f2t", asks: ["name"], subject: BEN, options: { name: [CAL, DEE] }, picks: { name: CAL } },                         // truth missing
  { fmt: "f2t", asks: ["name"], subject: ME, options: { name: [ME, BEN] }, picks: { name: ME } },                             // about the player
  { fmt: "f2t", asks: ["spill"], subject: ELI, options: { spill: ["none", "SPILL Student Supporter", "SPILL Operations Coordinator", "SPILL Response Coordinator"] }, picks: { spill: "none" } }, // no role written down
  { fmt: "t2f", asks: ["name"], prompt: { name: BEN }, options: [BEN, "quiz-hal@wisc.edu", CAL], picks: [BEN] },             // face switched out
  { fmt: "t2f", asks: ["dir"], prompt: { dir: "engagement" }, options: [BEN, CAL, DEE], picks: [] },                          // one face fits: refused (WTB-25)
];
/* The last one asked for one face, and Find Everyone now needs three; section 14 drives the kind
   that is kept. Until 3 Oct 2026 it was stored at 0 points and counted here as the sixth answer. */
const sub = await api("peopleQuizSubmit", { answers, player: "quiz-ben@wisc.edu" });
check("a round is accepted", sub.ok === true, JSON.stringify(sub).slice(0, 300));
check("four answers are stored; five forged ones and two one-face Find Everyone questions are refused", sub.saved === 4 && sub.refused === 7, `saved ${sub.saved}, refused ${sub.refused}`);
check("the points are the stated rule's: 10 + 30 + 0 + 20 = 60 of 10+60+10+20 = 100",
      sub.points === 60 && sub.max === 100, `points ${sub.points}, max ${sub.max}`);
const me1 = sub.board && sub.board.me;
check("the points are the session's player's, whatever the body says", me1 && me1.all.points === 60 && me1.term.points === 60, JSON.stringify(me1));
const top = (sub.board.players.all || [])[0] || {};
check("the leaderboard shows the player, by display name", top.email === ME && top.name === "Ada Fictional" && top.points === 60, JSON.stringify(top));
/* RETIRED 3 October 2026, 23:20 — "the recognition top 10 waits for 3 tries". His Priority 1 removed
   the public "Most Recognized by Other Members" list; Weekly Leaders replaced it (section 14). */
check("the recognition list is gone from the board; Weekly Leaders ranks this player's quiz points this week and today",
      sub.board.faces === undefined && sub.board.leaders && sub.board.leaders.week[0] && sub.board.leaders.week[0].email === ME && sub.board.leaders.week[0].points === 60 &&
      sub.board.leaders.today[0].points === 60 && sub.board.me.week.points === 60 && sub.board.me.today.points === 60, JSON.stringify(sub.board.leaders));

const many = Array.from({ length: 25 }, () => answers[0]);
const big = await api("peopleQuizSubmit", { answers: many });
check("a round is at most twenty answers", big.ok === true && big.saved === 20, `saved ${big.saved}`);
/* RETIRED 3 October 2026, 23:20 with the recognition list (his Priority 1). What replaced it: */
check("Weekly Leaders counts every quiz point earned this week: 60 + 20 × 10 = 260",
      big.board.leaders.week[0].email === ME && big.board.leaders.week[0].points === 260 && big.board.me.week.points === 260, JSON.stringify(big.board.leaders.week[0]));
check("an empty round is refused with the sentence", (await api("peopleQuizSubmit", { answers: [] })).error === "Unable to Save. Answer a question first.");

/* ================================================================ 5 · switching a face out */
await signIn(BEN, PW);
const bb = await api("peopleQuizBoard");
/* RETIRED 3 October 2026, 23:20 — "Ben sees how often others recognized him": no recognition rate
   is shown to anybody since his Priority 1. The board says only whether his face is in the quiz. */
check("Ben's board carries no recognition rate, only whether his face is in", bb.myFace && bb.myFace.out === false && bb.myFace.all === undefined && bb.faces === undefined, JSON.stringify(bb.myFace));
await api("savePref", { key: "pqOut", value: "1" });
const bOut = await api("peopleQuizBoard");
check("switched out, Ben is told so and his face leaves the pool",
      bOut.myFace.out === true && !(((await (async () => { await signIn(ME, PW); return api("peopleQuizBoard"); })()).pool) || []).includes(BEN), JSON.stringify(bOut.myFace));
await signIn(BEN, PW);
check("switched out, his own points stay on the board", (bOut.players.all || []).some((p) => p.email === ME));
await signIn(ME, PW);
const after = await api("peopleQuizSubmit", { answers: [answers[0]] });
check("an answer about a face that was switched out is refused", after.ok === true && after.saved === 0 && after.refused === 1, JSON.stringify(after).slice(0, 160));

/* ================================================================ 6 · the new kinds */
const SPILLS = ["none", "SPILL Student Supporter", "SPILL Operations Coordinator", "SPILL Response Coordinator"];
const POOL2 = [CAL, DEE, FAY];
const more = [
  /* role, right: medium 20 */
  { fmt: "f2t", asks: ["role"], subject: DEE, options: { role: ["Director", "Peer Facilitator", "Associate Director"] }, picks: { role: "Director" } },
  /* class year, right: medium 20 + bonus 20 */
  { fmt: "f2t", asks: ["year"], subject: FAY, options: { year: ["2027", "2028", "2029"] }, picks: { year: "2028" } },
  /* name + directorate + major, all right: hard 90 + bonus 20 */
  { fmt: "f2t", asks: ["name", "dir", "major"], subject: CAL, options: { name: POOL2, dir: ["programs", "wellness", "business"], major: ["Biology", "History", "Economics"] },
    picks: { name: CAL, dir: "programs", major: "Biology" } },
  /* who mentioned hiking, right: medium 20 + bonus 20 */
  { fmt: "t2f", asks: ["bio"], prompt: { bio: "hiking" }, options: POOL2, picks: [DEE] },
  /* who am I, two clues, guessed on the first: 20 of 20 */
  { fmt: "who", clues: [{ f: "dir", v: "wellness" }, { f: "role", v: "Director" }], shown: 1, options: POOL2, picks: [DEE] },
  /* --- refused --- */
  { fmt: "t2f", asks: ["bio"], prompt: { bio: "the" }, options: POOL2, picks: [DEE] },                                  // nobody's word
  { fmt: "who", clues: [{ f: "year", v: "2027" }, { f: "role", v: "Coordinator" }], shown: 1, options: POOL2, picks: [DEE] }, // the clues name nobody
  { fmt: "f2t", asks: ["year"], subject: CAL, options: { year: ["2027", "2029"] }, picks: { year: "2027" } },             // truth missing
];
await signIn(ME, PW);
const r6 = await api("peopleQuizSubmit", { answers: more });
check("five new kinds are stored and three forged ones refused", r6.saved === 5 && r6.refused === 3, `saved ${r6.saved}, refused ${r6.refused}`);
check("their points are the rule's: 20 + 40 + 110 + 40 + 20 = 230", r6.points === 230, `points ${r6.points}`);

/* ================================================================ 7 · coins and the shared totals */
const b7 = r6.board;
check("coins are earned by playing and are not points", typeof b7.coins === "number" && b7.coins > 0 && b7.coins !== b7.me.all.points, `coins ${b7.coins}, points ${b7.me.all.points}`);
/* PRICES ARE PER PLAYER since 3 October 2026, 23:20 (WTB-22): a base, a floor and a ceiling. */
check("the shop is in the board with this player's prices, each between its floor and ceiling",
      b7.shop && b7.shop.boost && b7.shop.boost.base === 100 && b7.shop.boost.cost >= 75 && b7.shop.boost.cost <= 135 && b7.shop.fog.base === 40 && b7.shop.boost.lasts === 3,
      JSON.stringify({ boost: b7.shop && b7.shop.boost, fog: b7.shop && b7.shop.fog }));
check("names learned count distinct faces named correctly", b7.learned === 3, `learned ${b7.learned}`);
check("the shared totals are on the board: one points total, one wallet",
      b7.wallet && b7.wallet.coins === b7.coins && b7.wallet.points === b7.me.all.points, JSON.stringify(b7.wallet));
const CHI = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const chiMonday = () => { const [y, m, d] = CHI().split("-").map(Number); const x = new Date(Date.UTC(y, m - 1, d)); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
check("days and weeks are America/Chicago's: today's challenge is Chicago's day, the week starts on Chicago's Monday",
      b7.daily.day === CHI() && b7.week.start === chiMonday(), `${b7.daily.day} / ${b7.week.start} vs ${CHI()} / ${chiMonday()}`);

/* ================================================================ 8 · the inventory, stacking and power-ups */
const earn = async (n = 1) => { for (let i = 0; i < n; i++) await api("peopleQuizSubmit", { answers: Array.from({ length: 20 }, () => nameCal) }); };
const nameCal = { fmt: "t2f", asks: ["name"], prompt: { name: CAL }, options: [CAL, DEE, "quiz-eli@wisc.edu"], picks: [CAL] };
/* THE SHOP COSTS WHAT IT SHOULD NOW (WTB-22), so the shop tests below start from a correction of
   coins rather than from hundreds of answers — a correction is a super admin's ledger row. */
const grant = async (who, coins) => { await signIn(SUPER, SUPER_PW); await api("adminRewardAdjust", { username: who, coins, reason: "Coins for the shop tests." }); await signIn(who, PW); };
for (let i = 0; i < 3; i++) await grant(ME, 1000);
await signIn(ME, PW);
await earn(3);
let bd = await api("peopleQuizBoard");
const pts0 = bd.wallet.points, coins0 = bd.coins;
const qt = await api("peopleQuizQuote", { item: "boost", qty: 2 });
check("pressing Buy asks for a price first: a quote for two, held for fifteen minutes",
      qt.ok === true && qt.quote && qt.quote.qty === 2 && qt.quote.total === qt.quote.unit * 2 && qt.quote.unit === bd.shop.boost.cost && qt.quote.exp > Date.now() + 14 * 60e3, JSON.stringify(qt));
let r = await api("peopleQuizBuy", { item: "boost", qty: 2, quote: qt.quote.id });
check("two Badger Boosts are bought at once for the quoted total", r.ok === true && r.qty === 2 && r.spent === qt.quote.total && r.board.inventory.boost === 2, JSON.stringify(r).slice(0, 200));
check("buying spends coins and never points", r.board.coins === coins0 - qt.quote.total && r.board.wallet.points === pts0, `${coins0}→${r.board.coins}, ${pts0}→${r.board.wallet.points}`);
check("a quote is spent once", (await api("peopleQuizBuy", { item: "boost", qty: 2, quote: qt.quote.id })).error === "Unable to Buy. The price was not confirmed in time. Check the price and buy again.");
check("nothing happens until an item is used", (r.board.effects || []).length === 0 && r.board.mult === 1);
check("an item not in the shop is refused", (await api("peopleQuizBuy", { item: "free-points" })).error === "Unable to Buy. That item is not in the shop.");
r = await api("peopleQuizUse", { item: "boost" });
check("a used Badger Boost is on for 3 questions at 2×", r.ok === true && r.board.mult === 2 && r.board.effects.length === 1 && r.board.effects[0].left === 3 && r.board.inventory.boost === 1, JSON.stringify(r.board && r.board.effects));
const one = await api("peopleQuizSubmit", { answers: [nameCal] });
check("a boosted answer earns 2× its points: 10 → 20", one.points === 20, `points ${one.points}`);
r = await api("peopleQuizUse", { item: "boost" });
check("boosts stack by adding: two Badger Boosts make 3×, each with its own questions left",
      r.board.mult === 3 && r.board.effects.map((e) => e.left).sort().join() === "2,3", JSON.stringify(r.board.effects));
await api("peopleQuizBuy", { item: "boost", qty: 3 });
await api("peopleQuizUse", { item: "boost" });
r = await api("peopleQuizUse", { item: "boost" });
check("the total stops at 5×", r.board.mult === 5, `mult ${r.board.mult}`);
const invBefore = r.board.inventory.boost;
r = await api("peopleQuizUse", { item: "boost" });
check("a boost at the 5× limit is refused and NOT used up",
      r.ok === false && r.error === "Unable to Use. Points are already at the 5× limit." && (await api("peopleQuizBoard")).inventory.boost === invBefore, JSON.stringify(r));
/* An unboosted player outside Ada's directorate answers the same question (Dee, so Squad Boost's
   "nobody in your directorate played" case below is untouched). */
const plain1 = await (async () => { await signIn(DEE, PW); const x = await api("peopleQuizSubmit", { answers: [{ fmt: "t2f", asks: ["name"], prompt: { name: CAL }, options: [CAL, FAY, "quiz-eli@wisc.edu"], picks: [CAL] }] }); await signIn(ME, PW); return x; })();
const five = await api("peopleQuizSubmit", { answers: [nameCal] });
check("at 5× a 10-point answer earns 50", five.points === 50, `points ${five.points}`);
/* His rule (WTB-21): "Keep point multipliers separate from coin calculations". */
check("a 5× boost multiplies points and never coins: the boosted answer's coins equal an unboosted player's",
      five.results && five.results[0].mult === 5 && five.results[0].coins === plain1.results[0].coins - (plain1.results[0].bonus.includes("new") ? 5 : 0), JSON.stringify({ boosted: five.results, plain: plain1.results }));
await earn(1);   // runs the boosts out
bd = await api("peopleQuizBoard");
check("every boost ends after its own questions", bd.mult === 1 && bd.effects.length === 0, JSON.stringify(bd.effects));

/* hints */
await earn(1);
await api("peopleQuizBuy", { item: "double", qty: 1 });
await api("peopleQuizBuy", { item: "retry", qty: 1 });
check("a hint is used during a question, not from the inventory", (await api("peopleQuizUse", { item: "double" })).error === "Unable to Use. That item is used during a question.");
r = await api("peopleQuizSubmit", { answers: [{ ...nameCal, hints: ["double"] }, { ...nameCal, hints: ["retry"] }, { ...nameCal, hints: ["double"] }] });
check("hints come out of the inventory; one not held refuses that answer", r.saved === 2 && r.refused === 1 && !r.board.inventory.double && !r.board.inventory.retry, JSON.stringify({ s: r.saved, f: r.refused, inv: r.board && r.board.inventory }));
check("Second Chance earns half: 10 + 5 = 15", r.points === 15, `points ${r.points}`);
/* RETIRED 3 October 2026, 23:20 with the recognition list — "hinted answers never count toward
   recognition". A hint still marks the answer assisted, which keeps it out of names learned and the
   knowledge badges; the results say so. */
check("a hinted answer is marked assisted: no new-face or improvement bonus is paid on it", (r.results || []).filter((x) => !x.refused).every((x) => !(x.bonus || []).includes("new") && !(x.bonus || []).includes("improve")), JSON.stringify(r.results));

/* clear view, brainy */
await api("peopleQuizBuy", { item: "clear" });
r = await api("peopleQuizUse", { item: "clear" });
check("Clear View with nothing to clear is refused and kept", r.error === "Unable to Use. No effect is on you." && (await api("peopleQuizBoard")).inventory.clear === 1);
await api("peopleQuizBuy", { item: "brainy" });
await api("peopleQuizUse", { item: "brainy" });
const hardCal = { fmt: "f2t", asks: ["name", "dir"], subject: CAL, options: { name: [CAL, DEE, "quiz-eli@wisc.edu"], dir: ["programs", "wellness"] }, picks: { name: CAL, dir: "programs" } };
r = await api("peopleQuizSubmit", { answers: [nameCal, hardCal] });
check("Brainy Badger waits for the next right hard answer and adds 30: 10 + 60 + 30", r.points === 100, `points ${r.points}`);

/* gift and squad */
await api("peopleQuizBuy", { item: "paw" });
r = await api("peopleQuizUse", { item: "paw", target: DEE });
check("Helping Paw is sent to another member", r.ok === true, JSON.stringify(r).slice(0, 160));
await api("peopleQuizBuy", { item: "squad" });
r = await api("peopleQuizUse", { item: "squad" });
check("Squad Boost with no teammate who played this week is refused and kept",
      r.error === "Unable to Use. Nobody else in your directorate has played this week." && (await api("peopleQuizBoard")).inventory.squad === 1, JSON.stringify(r));
await signIn(BEN, PW);
await api("savePref", { key: "pqOut", value: "" });
await api("peopleQuizSubmit", { answers: [{ fmt: "f2t", asks: ["name"], subject: CAL, options: { name: [CAL, DEE, FAY] }, picks: { name: DEE } }] });
await signIn(ME, PW);
r = await api("peopleQuizUse", { item: "squad" });
check("Squad Boost reaches the directorate's players this week", r.ok === true && r.reached === 1, JSON.stringify(r).slice(0, 160));
await signIn(BEN, PW);
r = await api("peopleQuizSubmit", { answers: [{ fmt: "f2t", asks: ["name"], subject: CAL, options: { name: [CAL, DEE, FAY] }, picks: { name: CAL } }] });
check("the teammate's next right answer gets +20: 10 + 20", r.points === 30, `points ${r.points}`);
await signIn(DEE, PW);
let db = await api("peopleQuizBoard");
check("the gift shows on the receiver's board with the sender's name", db.effects.some((e) => e.item === "paw" && e.from === "Ada Fictional" && e.left === 3) && db.mult === 1.5, JSON.stringify(db.effects));
r = await api("peopleQuizSubmit", { answers: [{ fmt: "f2t", asks: ["name"], subject: CAL, options: { name: [CAL, FAY, "quiz-eli@wisc.edu"] }, picks: { name: CAL } }] });
check("a gifted +50% makes 10 into 15", r.points === 15, `points ${r.points}`);

/* ================================================================ 9 · sabotage */
const send = async (item, target) => { await api("peopleQuizBuy", { item }); return api("peopleQuizUse", { item, target }); };
await signIn(ME, PW);
check("sabotage is on by default", (await api("peopleQuizBoard")).sabotageOn === true);
let x = await send("fog", "quiz-eli@wisc.edu");
check("somebody who has never played cannot be sabotaged", x.ok === false && x.error === "Unable to Send. That member has not played yet.", JSON.stringify(x));
check("a refused effect stays in the inventory", (await api("peopleQuizBoard")).inventory.fog === 1);
x = await api("peopleQuizUse", { item: "fog", target: DEE });
check("somebody with less than half the sender's points cannot be sabotaged", x.ok === false && x.error === "Unable to Send. That member has less than half your points.", JSON.stringify(x));
/* Fay catches up: hard answers until she has more than half of Ada's points. */
await signIn(FAY, PW);
for (let i = 0; i < 6; i++) await api("peopleQuizSubmit", { answers: Array.from({ length: 20 }, () => hardCal) });
await signIn(ME, PW);
x = await api("peopleQuizUse", { item: "fog", target: FAY });
check("a member who has played and has half the points can be sent Photo Fog", x.ok === true && x.blocked === false, JSON.stringify(x).slice(0, 200));
x = await send("scramble", FAY);
check("one effect at a time", x.ok === false && x.error === "Unable to Send. That member already has an effect on. Try again after it ends.", JSON.stringify(x));
await signIn(FAY, PW);
let fb = await api("peopleQuizBoard");
check("the target sees the effect, who sent it and how many questions are left",
      fb.sabotage && fb.sabotage.kind === "fog" && fb.sabotage.from === "Ada Fictional" && fb.sabotage.left === 3, JSON.stringify(fb.sabotage));
const underSab = await api("peopleQuizSubmit", { answers: [nameCal, nameCal, nameCal] });
fb = underSab.board;
/* RETIRED 3 October 2026, 23:20 with the recognition list — "answers given under an effect never
   count toward recognition". WTB-21 added what took its place: a right answer under sabotage pays
   the sabotage bonus. */
check("a right answer under sabotage earns the sabotage bonus, on each of the three",
      underSab.results.length === 3 && underSab.results.every((x) => x.full && x.bonus.includes("sabotage")), JSON.stringify(underSab.results));
check("the effect ends after three questions", fb.sabotage === null, JSON.stringify(fb.sabotage));
await api("peopleQuizBuy", { item: "shield" });
check("a member puts a shield up", (await api("peopleQuizUse", { item: "shield" })).ok === true);
await signIn(ME, PW);
x = await api("peopleQuizUse", { item: "scramble", target: FAY });
check("a shield blocks the next effect, and says so", x.ok === true && x.blocked === true, JSON.stringify(x).slice(0, 160));
x = await send("flip", FAY);
check("after the shield, the next effect lands", x.ok === true && x.blocked === false, JSON.stringify(x).slice(0, 160));
await signIn(FAY, PW);
await api("peopleQuizSubmit", { answers: [nameCal, nameCal, nameCal] });
await api("savePref", { key: "pqSab", value: "off" });
await signIn(ME, PW);
x = await send("disguise", FAY);
check("a member who switched sabotage off cannot be sent one", x.ok === false && x.error === "Unable to Send. That member has switched off Playful Sabotage.", JSON.stringify(x));
await signIn(FAY, PW);
await api("savePref", { key: "pqSab", value: "" });
await signIn(ME, PW);
x = await api("peopleQuizUse", { item: "disguise", target: FAY });
check("one sender can target the same member three times a week, shield-blocked included", x.ok === false && x.error === "Unable to Send. You can send this member three effects a week.", JSON.stringify(x));

/* ================================================================ 10 · cosmetics, the daily challenge, the weekly mode */
await earn(2);
const frame = await api("peopleQuizBuy", { item: "frame-gold", qty: 3 });
check("a cosmetic is bought once, whatever the quantity", frame.ok === true && frame.qty === 1 && (await api("peopleQuizBuy", { item: "frame-gold" })).error === "Unable to Buy. You already own this.", JSON.stringify(frame).slice(0, 160));
await signIn(DEE, PW);
check("not enough coins is refused with the sentence", (await api("peopleQuizBuy", { item: "badge-ace" })).error === "Unable to Buy. Earn more coins by playing, then try again.");
const deeB = await api("peopleQuizBoard");
const day = deeB.daily;
const truthFor = { dir: "programs", name: CAL, role: "Peer Facilitator", spill: "SPILL Student Supporter", year: "2028" };
const optsFor = { dir: ["programs", "wellness"], name: [CAL, FAY, "quiz-eli@wisc.edu"], role: ["Peer Facilitator", "Director"], spill: SPILLS, year: ["2027", "2028"] };
const oneDaily = { fmt: "f2t", asks: [day.kind], subject: CAL, options: { [day.kind]: optsFor[day.kind] }, picks: { [day.kind]: truthFor[day.kind] } };
const d1 = await api("peopleQuizSubmit", { answers: Array.from({ length: 5 }, () => oneDaily), challenge: day.day });
check(`five ${day.kind} answers claim today's challenge`, d1.ok === true && d1.daily === 15 && d1.board.daily.done === true, JSON.stringify({ daily: d1.daily, saved: d1.saved, err: d1.error }));
const d2 = await api("peopleQuizSubmit", { answers: Array.from({ length: 5 }, () => oneDaily), challenge: day.day });
check("the challenge is claimed once a day", d2.ok === true && d2.daily === 0);

const wkMode = deeB.week.mode;
const other = ["mystery", "trail", "relay"].find((m) => m !== wkMode);
check("a round in a mode that is not this week's is refused", (await api("peopleQuizSubmit", { answers: [nameCal], mode: other })).error === "Unable to Save. That mode is not this week's. Play practice or this week's mode.");
/* A CLUE QUESTION ABOUT SOMEBODY ELSE. Until 5 Oct 2026 this asked Dee — the player signed in here — about Dee, which
   the game rightly refuses (nobody is asked about themselves); it only showed in a Mystery Badger week, the one mode
   whose branch below sends it. Cal is the only one of the three in Programs as a Peer Facilitator. */
const whoDee = { fmt: "who", clues: [{ f: "dir", v: "programs" }, { f: "role", v: "Peer Facilitator" }], shown: 1, options: [CAL, BEN, FAY], picks: [CAL] };
/* AND A NAME QUESTION DEE MAY BE ASKED, 16 Oct 2026: `nameCal` offers Dee as an option, and the game rightly refuses a
   question that offers the player themself, so the trail and the relay below — played as Dee — had every answer
   refused and never reached a stop. It showed only in a Treasure Trail week, the first one since the test was written. */
const nameCalForDee = { fmt: "t2f", asks: ["name"], prompt: { name: CAL }, options: [CAL, FAY, "quiz-eli@wisc.edu"], picks: [CAL] };
if (wkMode === "mystery") {
  r = await api("peopleQuizSubmit", { answers: [whoDee, nameCal], mode: "mystery" });
  check("Mystery Badger takes only clue questions", r.saved === 1 && r.refused === 1 && r.board.me.mode.points === 20, JSON.stringify({ s: r.saved, f: r.refused, m: r.board && r.board.me.mode }));
} else if (wkMode === "relay") {
  const kind = deeB.relay.stages[deeB.relay.current].kind;
  r = await api("peopleQuizSubmit", { answers: [kind === "name" ? nameCalForDee : oneDaily, whoDee], mode: "relay" });
  check(`Support Squad Relay takes only this stage's kind (${kind})`, r.refused >= 1 && r.board.relay.stages[deeB.relay.current].count >= deeB.relay.stages[deeB.relay.current].count, JSON.stringify({ s: r.saved, f: r.refused }));
} else {
  check("a chest before its stop is refused", (await api("peopleQuizTrail", { stop: 2, choice: "sure" })).error === "Unable to Open. Reach this stop on the trail first.");
  await api("peopleQuizSubmit", { answers: [nameCalForDee, nameCalForDee], mode: "trail" });
  r = await api("peopleQuizTrail", { stop: 2, choice: "sure" });
  check("Treasure Trail's sure chest pays 5 coins", r.ok === true && r.coins === 5, JSON.stringify(r).slice(0, 160));
  check("a chest opens once", (await api("peopleQuizTrail", { stop: 2, choice: "mystery" })).error === "Unable to Open. This stop's reward is already claimed.");
  await api("peopleQuizSubmit", { answers: [nameCalForDee, nameCalForDee], mode: "trail" });
  r = await api("peopleQuizTrail", { stop: 4, choice: "mystery" });
  check("the mystery chest pays one of its stated amounts", r.ok === true && [2, 10, 25].includes(r.coins), JSON.stringify(r).slice(0, 160));
}

/* ================================================================ 11 · the shared rewards */
await signIn(ME, PW);
let w0 = (await api("myRewards"));
check("a member reads their rewards", w0.ok === true && w0.wallet && typeof w0.wallet.points === "number" && w0.shoutoutWeek === false, JSON.stringify(w0).slice(0, 200));
const quiz0 = (await api("peopleQuizBoard")).me.all.points, boosts0 = (await api("peopleQuizBoard")).inventory.boost || 0;
r = await api("postShoutout", { who: "Ben Fictional", text: "Ran the whole tabling shift and kept everyone smiling." });
check("the first shoutout of the week pays 50 points, 25 coins and a Badger Boost",
      r.ok === true && r.reward && r.reward.points === 50 && r.reward.coins === 25 && r.reward.boost === 1, JSON.stringify(r.reward));
let w1 = await api("myRewards");
check("the shoutout reward lands in the shared total and the wallet", w1.wallet.points === w0.wallet.points + 50 && w1.wallet.coins === w0.wallet.coins + 25 && w1.shoutoutWeek === true,
      `${JSON.stringify(w0.wallet)} → ${JSON.stringify(w1.wallet)}`);
let qb = await api("peopleQuizBoard");
check("…and never in the quiz's own leaderboard score, while the Boost is in the inventory", qb.me.all.points === quiz0 && (qb.inventory.boost || 0) === boosts0 + 1, `${quiz0}→${qb.me.all.points}`);
r = await api("postShoutout", { who: "Cal Fictional", text: "Thank you for covering my shift on Tuesday." });
check("a second shoutout the same week is welcome and earns nothing more", r.ok === true && r.reward === null, JSON.stringify(r.reward));
const mine = ((await api("shoutouts")).shoutouts || []).filter((x) => x.by === ME);
for (const m of mine) await api("deleteShoutout", { id: m.id });
r = await api("postShoutout", { who: "Ben Fictional", text: "Ran the whole tabling shift and kept everyone smiling." });
check("deleting and reposting does not pay again", r.ok === true && r.reward === null);
check("the history names the activity, amount, date and reason", (w1.history || []).some((h) => h.source === "shoutout" && h.points === 50 && h.coins === 25 && h.day === CHI() && h.reason === "Weekly shoutout bonus"), JSON.stringify(w1.history));

/* goals */
await signIn(SUPER, SUPER_PW);
await api("adminSetGoalsSettings", { visible: true });
const due = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10);
const ga = await api("adminAddGoals", { rows: ["Learn every name", "Run a tabling shift", "Plan the spring retreat", "Write the welcome guide"].map((title) => ({ username: ME, title, due })) });
check("four fictional goals are set", ga.ok === true, JSON.stringify(ga).slice(0, 200));
await signIn(ME, PW);
let mg = await api("myGoals");
const goals = (mg.goals && mg.goals.cur) || [];
check("no weekly goal allowance is sent any more: once per goal is the rule (his answer of 7 Oct 2026)", mg.ok === true && !("allowance" in mg), JSON.stringify(Object.keys(mg)));
const gid = (t) => (goals.find((g) => g.title === t) || {}).id;
r = await api("saveGoalUpdate", { goalId: gid("Learn every name"), pct: 3 });
check("a nudge of the bar is saved and earns nothing", r.ok === true && (r.rewards || []).length === 0, JSON.stringify(r.rewards));
r = await api("saveGoalUpdate", { goalId: gid("Learn every name"), body: "Learned twelve new names this week." });
check("a substantive update earns 10 points and 5 coins", r.ok === true && r.rewards.length === 1 && r.rewards[0].points === 10 && r.rewards[0].coins === 5, JSON.stringify(r.rewards));
r = await api("saveGoalUpdate", { goalId: gid("Learn every name"), body: "And another eight names after that." });
check("the same goal pays progress once a week", r.ok === true && r.rewards.length === 0, JSON.stringify(r.rewards));
await api("saveGoalUpdate", { goalId: gid("Run a tabling shift"), pct: 50 });
r = await api("saveGoalUpdate", { goalId: gid("Plan the spring retreat"), pct: 40 });
check("a 10-point move of the bar counts as progress", r.rewards.length === 1 && r.rewards[0].points === 10, JSON.stringify(r.rewards));
r = await api("saveGoalUpdate", { goalId: gid("Write the welcome guide"), body: "Drafted the first two sections." });
check("the fourth goal's progress the same week pays too: no weekly limit, his answer of 7 Oct 2026",
      r.ok === true && r.rewards.length === 1 && r.rewards[0].points === 10 && r.rewards[0].coins === 5 && !("allowance" in r), JSON.stringify({ rw: r.rewards, al: r.allowance }));
r = await api("saveGoalUpdate", { goalId: gid("Learn every name"), complete: true });
check("completing a goal pays 50 points and 25 coins", r.rewards.some((x) => x.points === 50 && x.coins === 25), JSON.stringify(r.rewards));
await api("saveGoalUpdate", { goalId: gid("Run a tabling shift"), complete: true });
r = await api("saveGoalUpdate", { goalId: gid("Plan the spring retreat"), complete: true });
check("the third completion of the week pays too: 50 points and 25 coins", r.ok === true && r.rewards.some((x) => x.points === 50 && x.coins === 25), JSON.stringify(r.rewards));
await signIn(SUPER, SUPER_PW);
r = await api("saveGoalUpdate", { goalId: gid("Write the welcome guide"), body: "A director's note on this goal." });
check("a director updating somebody's goal earns nobody anything", r.ok === true && (r.rewards || []).length === 0, JSON.stringify(r.rewards));
/* GOAL ICONS — migration 024, his request of 7 Oct 2026: "provide the option to change those icons". The three copies of the
   set (the server's, the Mock's, the page's) are one list, every one a symbol the sprite draws; a director sets an icon and
   the member's own read carries it; one outside the set is refused in the server's own words; "" puts the default back. */
{
  const { GOAL_ICONS } = await import(url.pathToFileURL(path.join(ROOT, "netlify/actions/goals.mjs")).href);
  const listIn = (name) => { const m = appSrc.match(new RegExp("var " + name + " = (\\[[^\\]]*\\])")); return m ? JSON.parse(m[1]) : null; };
  const mockL = listIn("GOAL_ICONS_M"), pageL = listIn("GOAL_ICON_IDS");
  const same = (x, y) => !!x && !!y && x.length === y.length && x.every((v) => y.includes(v));
  check(`the goal icons are one set in the server, the Mock and the page (${(GOAL_ICONS || []).length})`,
        (GOAL_ICONS || []).length > 0 && same(GOAL_ICONS, mockL) && same(GOAL_ICONS, pageL), JSON.stringify({ s: GOAL_ICONS, m: mockL, p: pageL }));
  const sprite = fs.readFileSync(path.join(ROOT, "repo/index.html"), "utf8");
  const missing = (GOAL_ICONS || []).filter((ic) => !sprite.includes('<symbol id="i-' + ic + '"'));
  check("every goal icon is a symbol the page's sprite draws", missing.length === 0, missing.join(", "));
}
r = await api("adminEditGoal", { goalId: gid("Write the welcome guide"), icon: "trophy" });
check("a director sets a goal's icon", r.ok === true, JSON.stringify(r).slice(0, 200));
r = await api("adminEditGoal", { goalId: gid("Write the welcome guide"), icon: "rocket" });
check("an icon outside the set is refused in the server's words", r.ok !== true && r.error === "Unable to Save. Choose one of the goal icons.", JSON.stringify(r).slice(0, 200));
await signIn(ME, PW);
mg = await api("myGoals");
check("…and the member's own read carries the icon", ((mg.goals && mg.goals.cur) || []).some((g) => g.title === "Write the welcome guide" && g.icon === "trophy"),
      JSON.stringify(((mg.goals && mg.goals.cur) || []).map((g) => [g.title, g.icon])));
await signIn(SUPER, SUPER_PW);
r = await api("adminEditGoal", { goalId: gid("Write the welcome guide"), icon: "" });
check("an empty icon puts the default back", r.ok === true, JSON.stringify(r).slice(0, 200));
/* THE GOALS TEMPLATE (his request of 7 Oct 2026: "redo the import spreadsheet to have all of these additional options, have
   one example row downloaded, as well as a tab with all of the different options"): a row brings its colour and its icon
   into the goal it adds; an icon outside the set is refused in the server's words, and the batch adds nothing. */
r = await api("adminAddGoals", { rows: [{ username: ME, title: "Template goal with a look", due, dir: "eng", icon: "trophy" }] });
check("GOALS-TEMPLATE: a row's colour and icon are added with its goal", r.ok === true && r.added === 1, JSON.stringify(r).slice(0, 200));
r = await api("adminAddGoals", { rows: [{ username: ME, title: "Template goal one", due, icon: "calendar" }, { username: ME, title: "Template goal two", due, icon: "rocket" }] });
check("GOALS-TEMPLATE: an icon outside the set is refused in the server's words", r.ok !== true && r.error === "Unable to Save. Choose one of the goal icons.", JSON.stringify(r).slice(0, 200));
await signIn(ME, PW);
{
  const cur = (((await api("myGoals")).goals || {}).cur) || [];
  const g = cur.find((x) => x.title === "Template goal with a look") || {};
  check("GOALS-TEMPLATE: …the member's own read carries the row's colour and icon", g.dir === "eng" && g.icon === "trophy", JSON.stringify(g).slice(0, 200));
  check("GOALS-TEMPLATE: …and the refused batch added neither of its goals", !cur.some((x) => /^Template goal (one|two)$/.test(x.title)), JSON.stringify(cur.map((x) => x.title)));
}
await signIn(SUPER, SUPER_PW);

/* A GOAL'S DAY IS CHICAGO'S (7 Oct 2026). The deadline sweep compared with the database's CURRENT_DATE and the add
   with the host's own clock, both UTC on the live site, so from 7 pm Chicago a goal due that day was closed as Not
   Completed, a deadline of today was refused, and a new goal was dated as started tomorrow. These hold with the server
   in any zone (TZ=UTC is the live site's); on the old code they fail whenever UTC's day is not Chicago's. */
{
  const chiToday = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  r = await api("adminAddGoals", { rows: [{ username: ME, title: "Due today in Chicago", due: chiToday }] });
  check("GOALS-CHICAGO: a deadline of Chicago's today is accepted", r.ok === true && r.added === 1, JSON.stringify(r).slice(0, 200));
  await signIn(ME, PW);
  const mine = (await api("myGoals")).goals || {};
  const g = [...(mine.cur || []), ...(mine.past || [])].find((x) => x.title === "Due today in Chicago") || {};
  check("GOALS-CHICAGO: …it is still current on its deadline day, not closed by the sweep", g.state === "active", JSON.stringify(g).slice(0, 200));
  check("GOALS-CHICAGO: …and it started today in Chicago", g.started === chiToday, JSON.stringify({ started: g.started, chiToday }));
  await signIn(SUPER, SUPER_PW);
}

/* GOALS BY ROLE (GOALS-ROLE, 8 Oct 2026). His words: "only Executive & Directors & Staff have goals enabled by default,
   disable it by default for everyone else, have an option to either allow it to be enabled per individual or per role".
   Hal's Role level is Volunteer: no goals until a role or their own setting turns them on, and their goal and its update
   are still there when they come back. Ada is Staff and sees hers as before. The named lists never reach a member. */
{
  const HAL = "quiz-hal@wisc.edu";
  const curOf = (x) => (x && x.goals && x.goals.cur) || [], pastOf = (x) => (x && x.goals && x.goals.past) || [];
  const setOf = (x) => (x && x.settings) || {}, perOf = (x) => (x && x.person) || {};
  r = await api("adminAddGoals", { rows: [{ username: HAL, title: "Fictional role goal", due }] });
  check("GOALS-ROLE: a director sets a goal for a Volunteer", r.ok === true && r.added === 1, JSON.stringify(r).slice(0, 200));
  await signIn(HAL, PW);
  const bt = await api("boot", { stamps: {} });
  const gs = (bt && bt.goals_settings) || {};
  check("GOALS-ROLE: a Volunteer's boot says goals are shown but not theirs, and carries no named list",
        gs.visible === true && gs.on === false && !("add" in gs) && !("drop" in gs) &&
        JSON.stringify([...(gs.levels || [])].sort()) === JSON.stringify(["Director", "Staff"]), JSON.stringify(gs));
  let hm = await api("myGoals");
  check("GOALS-ROLE: …and their own read is empty", hm.ok === true && curOf(hm).length === 0 && pastOf(hm).length === 0 && setOf(hm).on === false,
        JSON.stringify(hm).slice(0, 200));
  await signIn(SUPER, SUPER_PW);
  const hf = await api("adminGoalsFor", { username: HAL });
  const hid = curOf(hf).map((g) => g.id)[0];
  check("GOALS-ROLE: …while a director reads the goal, and the person as off by their role",
        hf.ok === true && !!hid && perOf(hf).on === false && perOf(hf).set === "", JSON.stringify(hf.person));
  await signIn(HAL, PW);
  r = await api("saveGoalUpdate", { goalId: hid, pct: 3 });
  check("GOALS-ROLE: …and a hand-made update from them is refused in the server's words",
        r.ok !== true && r.error === "Unable to Save. Goals are off for your account.", JSON.stringify(r).slice(0, 200));
  await signIn(ME, PW);
  hm = await api("myGoals");
  check("GOALS-ROLE: a Staff member sees their goals as before", hm.ok === true && setOf(hm).on === true && curOf(hm).length > 0,
        JSON.stringify(setOf(hm)));
  await signIn(SUPER, SUPER_PW);
  r = await api("adminSetGoalsSettings", { levels: ["Director", "Staff", "Volunteer"] });
  check("GOALS-ROLE: a super admin turns goals on for the Volunteer role", r.ok === true && (setOf(r).levels || []).includes("Volunteer"),
        JSON.stringify(r).slice(0, 200));
  await signIn(HAL, PW);
  hm = await api("myGoals");
  check("GOALS-ROLE: …and the Volunteer now reads the same goal", hm.ok === true && setOf(hm).on === true && curOf(hm).map((g) => g.id).join() === hid,
        JSON.stringify(curOf(hm).map((g) => g.id)));
  r = await api("saveGoalUpdate", { goalId: hid, pct: 3 });
  check("GOALS-ROLE: …and may update it", r.ok === true, JSON.stringify(r).slice(0, 200));
  await signIn(SUPER, SUPER_PW);
  r = await api("adminSetGoalsSettings", { person: HAL, on: false });
  check("GOALS-ROLE: one person in a role with goals is turned off by name", r.ok === true && perOf(r).on === false && perOf(r).set === "off",
        JSON.stringify(perOf(r)));
  await signIn(HAL, PW);
  hm = await api("myGoals");
  check("GOALS-ROLE: …and sees none", hm.ok === true && curOf(hm).length === 0 && setOf(hm).on === false, JSON.stringify(setOf(hm)));
  await signIn(SUPER, SUPER_PW);
  r = await api("adminSetGoalsSettings", { person: HAL, on: null });
  check("GOALS-ROLE: Use Role Setting puts them back on their role", r.ok === true && perOf(r).on === true && perOf(r).set === "",
        JSON.stringify(perOf(r)));
  r = await api("adminSetGoalsSettings", { levels: ["Director", "Staff"] });
  check("GOALS-ROLE: the Volunteer role is turned off again", r.ok === true && JSON.stringify([...(setOf(r).levels || [])].sort()) === JSON.stringify(["Director", "Staff"]),
        JSON.stringify(setOf(r)));
  r = await api("adminSetGoalsSettings", { person: HAL, on: true });
  check("GOALS-ROLE: one person outside the roles is turned on by name", r.ok === true && perOf(r).on === true && perOf(r).set === "on",
        JSON.stringify(perOf(r)));
  await signIn(HAL, PW);
  hm = await api("myGoals");
  const hg = curOf(hm)[0] || {};
  check("GOALS-ROLE: turning goals off kept the goal and its update", hg.id === hid && hg.pct === 3 && (hg.updates || []).length === 1,
        JSON.stringify(hg).slice(0, 200));
  await signIn(ELI, PW);
  hm = await api("myGoals");
  check("GOALS-ROLE: …while another Volunteer, not named, still has none", hm.ok === true && setOf(hm).on === false, JSON.stringify(setOf(hm)));
  await signIn(SUPER, SUPER_PW);
  const gpr = await api("adminGoalsProgress");
  const rowOf = (u) => (gpr.people || []).find((x) => x.username === u) || {};
  check("GOALS-ROLE: Goals Progress says who has goals, and whether by role or by name",
        rowOf(HAL).goalsOn === true && rowOf(HAL).goalsSet === "on" && rowOf(ELI).goalsOn === false && rowOf(ELI).goalsSet === "" &&
        rowOf(ME).goalsOn === true && rowOf(ME).goalsSet === "", JSON.stringify([HAL, ELI, ME].map((u) => [u, rowOf(u).goalsOn, rowOf(u).goalsSet])));
  /* GOALS-PROGRESS-WITH-GOALS: Goals Progress opens on rows whose `n` is above zero, so `n` counts current goals and
     nothing else — the goals Ada completed above add none, a role or by-name setting adds none — the reply still
     carries the people with none (the reveal draws them from it), and People with goals is that same rule over these rows. */
  {
    const doneTitles = ["Learn every name", "Run a tabling shift", "Plan the spring retreat"];
    const me = rowOf(ME), eli = rowOf(ELI), hal = rowOf(HAL);
    check("GOALS-PROGRESS-WITH-GOALS: a row's count is its current goals only; completed goals and a setting add none",
          me.n > 0 && me.n === (me.goals || []).length && !(me.goals || []).some((g) => doneTitles.includes(g.title)) &&
          eli.username === ELI && eli.n === 0 && hal.n === 1,
          JSON.stringify([[ME, me.n, (me.goals || []).map((g) => g.title)], [ELI, eli.n], [HAL, hal.n]]));
    const ppl = gpr.people || [], t = gpr.totals || {};
    check("GOALS-PROGRESS-WITH-GOALS: …and People with goals counts the rows with a current goal, over the whole reply",
          ppl.some((x) => x.n === 0) && t.people === ppl.filter((x) => x.n > 0).length &&
          t.goals === ppl.reduce((a, x) => a + x.n, 0) && t.roster === ppl.length,
          JSON.stringify({ totals: t, rows: ppl.length, withGoals: ppl.filter((x) => x.n > 0).length }));
  }
  r = await api("adminSetGoalsSettings", { levels: ["Director", "Captain"] });
  check("GOALS-ROLE: a role outside the list is refused", r.ok !== true && r.error === "Unable to Save. Choose roles from the list.", JSON.stringify(r).slice(0, 200));
  r = await api("adminSetGoalsSettings", { person: "nobody@wisc.edu", on: true });
  check("GOALS-ROLE: a person with no account is refused", r.ok !== true && r.error === "No account matches nobody@wisc.edu.", JSON.stringify(r).slice(0, 200));
  r = await api("adminSetGoalsSettings", { person: HAL, on: "yes" });
  check("GOALS-ROLE: a setting other than on, off or the role's is refused", r.ok !== true && r.error === "Unable to Save. Choose on, off, or the role's setting.",
        JSON.stringify(r).slice(0, 200));
  await signIn(ME, PW);
  r = await api("adminSetGoalsSettings", { person: ME, on: false });
  check("GOALS-ROLE: a member cannot change anybody's setting", r.ok !== true, JSON.stringify(r).slice(0, 200));
  await signIn(SUPER, SUPER_PW);
  r = await api("adminSetGoalsSettings", { person: HAL, on: null });
  check("GOALS-ROLE: …and the suite puts them back on their role", r.ok === true && perOf(r).on === false && perOf(r).set === "", JSON.stringify(perOf(r)));
}

/* events */
const evDate = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
const mk = async (title, signupUrl) => {
  const o = await api("adminSaveEvent", { event: { name: title, date: evDate, start: "18:00", end: "19:00", team: "engagement", location: "Union South", signupUrl } });
  if (!o.ok) check(`event "${title}" is created`, false, JSON.stringify(o).slice(0, 240));
  const all = await api("events");
  return ((all.events || []).find((e) => e.name === title) || {}).id;
};
const E1 = await mk("Fictional Trivia Night", "https://forms.gle/fictional1");
const E2 = await mk("Fictional Paint Night", "");
await signIn(ME, PW);
r = await api("rewardEvent", { eventId: E1, act: "details" });
check("opening an event's details pays 5 points and 2 coins", r.ok === true && r.reward && r.reward.points === 5 && r.reward.coins === 2, JSON.stringify(r));
r = await api("rewardEvent", { eventId: E2, act: "details" });
check("the second event the same day pays too — no daily limit, his ruling of 7 Oct 2026", r.ok === true && r.reward && r.reward.points === 5 && r.reward.coins === 2, JSON.stringify(r));
r = await api("rewardEvent", { eventId: E1, act: "details" });
check("the same event again pays nothing", r.ok === true && r.reward === null);
r = await api("rewardEvent", { eventId: E1, act: "signup" });
check("opening a sign-up link pays 10 points and 5 coins, as \"Signup link opened\"", r.reward && r.reward.points === 10 && r.reward.coins === 5 && r.reward.reason === "Signup link opened", JSON.stringify(r));
check("an event with no sign-up link cannot be rewarded for one", (await api("rewardEvent", { eventId: E2, act: "signup" })).error === "Unable to Record. That event has no sign-up link.");
check("an event that does not exist is refused", (await api("rewardEvent", { eventId: "nope", act: "details" })).error === "Unable to Record. That event is not on the calendar.");

/* training */
await signIn(SUPER, SUPER_PW);
r = await api("adminMarkTraining", { username: ME, requirementId: "brand", done: true });
check("a director marking a training done is the confirmation", r.ok === true, JSON.stringify(r).slice(0, 200));
await api("adminMarkTraining", { username: ME, requirementId: "brand", done: true });
let af = await api("adminRewardsFor", { username: ME });
const trainRows = (af.history || []).filter((h) => h.source === "training");
check("it pays 100 points and 25 coins, once", trainRows.length === 1 && trainRows[0].points === 100 && trainRows[0].coins === 25, JSON.stringify(trainRows));
const bfCount = await api("adminRewardsBackfill", { apply: false });
const bf1 = await api("adminRewardsBackfill");
check("the backfill's preview counts exactly what the press then pays — and writes nothing itself",
      bfCount.ok === true && bfCount.applied === false && bf1.ok === true && bf1.awarded === bfCount.waiting && bf1.points === bfCount.points,
      JSON.stringify({ bfCount, bf1 }).slice(0, 240));
const bf2 = await api("adminRewardsBackfill");
check("the one-time training award runs, and a second run pays nothing new", bf1.ok === true && bf2.ok === true && bf2.awarded === 0, JSON.stringify({ bf1, bf2 }).slice(0, 200));
const bfCount2 = await api("adminRewardsBackfill", { apply: false });
check("after the press, the preview counts nothing waiting", bfCount2.ok === true && bfCount2.waiting === 0, JSON.stringify(bfCount2).slice(0, 200));
/* THE PAY-BACK over the router (his answer of 7 Oct 2026, "Pay them once"): a count that writes nothing, a press, and a second
   press that pays nothing. The rows it pays — written the old way — are made in the in-process section at the end, because
   the new code writes neither kind and so the rig never holds one. */
const bpCount = await api("adminRewardsBackpay", { apply: false });
const bpOne = await api("adminRewardsBackpay", { apply: true });
const bpTwo = await api("adminRewardsBackpay", { apply: true });
check("the pay-back counts without paying, pays on the press, and a second press pays nothing",
      bpCount.ok === true && bpCount.applied === false && bpOne.ok === true && bpOne.applied === true &&
      bpOne.events === bpCount.events && bpOne.compass === bpCount.compass && bpTwo.ok === true && bpTwo.events + bpTwo.compass === 0,
      JSON.stringify({ bpCount, bpOne, bpTwo }).slice(0, 300));

/* corrections, settings */
r = await api("adminRewardAdjust", { username: ME, coins: 10 });
check("a correction needs no reason", r.ok === true, JSON.stringify(r).slice(0, 200));
check("a correction is its own row, marked as an administrator's", r.ok === true && r.history[0].source === "adjust" && r.history[0].coins === 10 && r.history[0].byAdmin === true, JSON.stringify(r.history && r.history[0]));
r = await api("adminSetRewardSettings", { settings: { eventDetails: { points: 7 } } });
check("an administrator changes an amount", r.ok === true && r.settings.eventDetails.points === 7 && r.settings.eventSignup.points === 10);
await api("adminSetRewardSettings", { settings: { eventDetails: { points: 5 } } });
await signIn(ME, PW);
check("a member cannot make a correction", (await api("adminRewardAdjust", { username: ME, coins: 500, reason: "me" })).ok !== true);
check("a member cannot change the amounts", (await api("adminSetRewardSettings", { settings: { shoutout: { points: 999 } } })).ok !== true);
check("a member cannot pay anything back, nor count it", (await api("adminRewardsBackpay", { apply: true })).ok !== true && (await api("adminRewardsBackpay", { apply: false })).ok !== true);

/* badges */
r = await api("memberBadges");
const bg = Object.fromEntries((r.badges || []).map((b) => [b.id, b]));
check("the owner sees every badge with progress", r.ok === true && r.own === true && (r.badges || []).length === 14 && typeof bg.faces.have === "number", JSON.stringify(r).slice(0, 200));
check("First Paw, First Cheer and Goal Getter are earned; Learning Trail from the confirmed training",
      bg["first-paw"].tier === 1 && bg["first-cheer"].tier === 1 && bg.goals.tier === 1 && bg.learning.tier === 1 && bg["first-paw"].earnedOn === CHI(), JSON.stringify([bg["first-paw"], bg.goals, bg.learning]));
check("Event Explorer counts different events opened, paid or not (2 of 3)", bg.explorer.have === 2 && bg.explorer.tier === 0, JSON.stringify(bg.explorer));
check("Plans in Motion counts sign-up links opened (1)", bg.plans.tier === 1, JSON.stringify(bg.plans));
check("Familiar Faces scales its tiers to the roster", JSON.stringify(bg.faces.thresholds) === "[1,3,5]", JSON.stringify(bg.faces));
await api("savePref", { key: "badgeShow", value: "first-paw,explorer,goals,first-cheer" });
r = await api("memberBadges");
check("featured badges are earned ones only, at most three", JSON.stringify(r.featured) === JSON.stringify(["first-paw", "goals", "first-cheer"]), JSON.stringify(r.featured));
await signIn(BEN, PW);
r = await api("memberBadges", { username: ME });
check("another member sees only earned badges, with no progress", r.ok === true && r.own === false && r.badges.every((b) => b.tier > 0 && b.have === undefined), JSON.stringify(r.badges).slice(0, 200));

/* the overall board */
r = await api("rewardsBoard", { filter: "shoutout" });
check("the overall leaderboard filters by where points came from", r.ok === true && r.rows.length === 1 && r.rows[0].email === ME && r.rows[0].points === 50, JSON.stringify(r.rows));
r = await api("rewardsBoard", { filter: "all", span: "term" });
check("the overall leaderboard adds every source", r.rows.find((x) => x.email === ME).points === (await (async () => { await signIn(ME, PW); return (await api("myRewards")).wallet.points; })()));

/* ================================================================ 12 · the feature switches */
await signIn(SUPER, SUPER_PW);
let fz = await api("adminRewardSettings");
check("every built feature is on by default (Everything)", fz.ok === true && fz.settings.features.preset === "everything" && !fz.settings.features.off && fz.settings.features.eff.shop === true, JSON.stringify(fz.settings && fz.settings.features).slice(0, 200));
await signIn(ME, PW);
check("a member cannot change the switches", (await api("adminSetRewardFeatures", { preset: "off" })).ok !== true);
await api("peopleQuizBuy", { item: "boost" });
await api("peopleQuizUse", { item: "boost" });
const boostLeft = () => api("peopleQuizBoard").then((b) => ((b.effects || []).find((e) => e.item === "boost") || {}));
const bl0 = await boostLeft();
const histN = async () => ((await api("myRewards")).history || []).length;
await signIn(SUPER, SUPER_PW);
r = await api("adminSetRewardFeatures", { preset: "basic" });
const ef = r.settings && r.settings.features;
check("Basic: the quiz, leaderboards and recognition on; shop, power-ups, sabotage, modes, badges and activity rewards off",
      ef && ef.eff.quiz && ef.eff.boards && ef.eff.recognition && !ef.eff.shop && !ef.eff.boosters && !ef.eff.sabotage && !ef.eff.modes && !ef.eff.badgesShow && !ef.eff.shoutout && !ef.eff.eventDetails && !ef.customized,
      JSON.stringify(ef && ef.eff));
check("who changed it and when is kept", ef && ef.by === SUPER && /^\d{4}-/.test(ef.at));
await signIn(ME, PW);
let fb2 = await api("peopleQuizBoard");
const pb = (fb2.effects || []).find((e) => e.item === "boost") || {};
check("a booster whose family is off is paused, not lost", pb.paused === true && pb.left === bl0.left && fb2.mult === 1, JSON.stringify(pb));
r = await api("peopleQuizSubmit", { answers: [nameCal] });
check("paused, it neither applies nor counts down: 10 points, same questions left", r.points === 10 && ((r.board.effects || []).find((e) => e.item === "boost") || {}).left === bl0.left, `points ${r.points}`);
check("the shop refuses a purchase while it is off", (await api("peopleQuizBuy", { item: "frame-red" })).error === "Unable to Buy. The shop is switched off.");
check("a power-up whose family is off cannot be used", (await api("peopleQuizUse", { item: "boost" })).error === "Unable to Use. That power-up is switched off.");
r = await api("peopleQuizSubmit", { answers: [{ ...nameCal, hints: ["double"] }] });
check("an answer that used a hint is refused while hints are off", r.saved === 0 && r.refused === 1, JSON.stringify({ s: r.saved, f: r.refused }));
check("a weekly-mode round is refused while modes are off", (await api("peopleQuizSubmit", { answers: [nameCal], mode: wkMode })).error === "Unable to Save. Weekly modes are switched off. Play practice instead.");
check("badge display off hides badges, keeps them", (await api("memberBadges")).hidden === true);
const h0 = await histN();
const E3 = await (async () => { await signIn(SUPER, SUPER_PW); const id = await mk("Fictional Board Games", "https://forms.gle/fictional3"); await signIn(ME, PW); return id; })();
r = await api("rewardEvent", { eventId: E3, act: "details" });
check("an activity reward that is off pays nothing and records nothing", r.ok === true && r.reward === null && (await histN()) === h0, `history ${h0} → ${await histN()}`);
check("the underlying feature still works with its reward off: a shoutout posts", (await api("postShoutout", { who: "Cal Fictional", text: "Thanks for the notes." })).ok === true);
await signIn(SUPER, SUPER_PW);
r = await api("adminSetRewardFeatures", { on: { shop: true } });
check("one switch changed after a preset reads Customized", r.settings.features.customized === true && r.settings.features.preset === "basic" && r.settings.features.eff.shop === true);
r = await api("adminSetRewardFeatures", { on: { gifting: true } });
check("a feature whose parent is off stays off (gifting needs boosters)", r.settings.features.on.gifting === true && r.settings.features.eff.gifting === false);
r = await api("adminSetRewardFeatures", { preset: "off" });
check("Off outranks every switch and keeps them", r.settings.features.off === true && r.settings.features.eff.quiz === false && r.settings.features.on.shop === true);
await signIn(ME, PW);
fb2 = await api("peopleQuizBoard");
check("with everything off the game answers that it is off, and the wallet is still there", fb2.ok === true && fb2.off === true && fb2.wallet && fb2.wallet.points > 0);
check("with everything off nothing can be played", (await api("peopleQuizSubmit", { answers: [nameCal] })).error === "Unable to Play. Who's That Badger? is switched off.");
check("with everything off the member's rewards say so", (await api("myRewards")).features.rewards === false);
await signIn(SUPER, SUPER_PW);
r = await api("adminSetRewardFeatures", { preset: "restore" });
check("turning back on restores the previous configuration", r.settings.features.off === false && r.settings.features.preset === "basic" && r.settings.features.customized === true && r.settings.features.eff.shop === true);
r = await api("adminSetRewardFeatures", { preset: "everything" });
/* AM6-3 and AM6-9, his resume of 5 October 2026, §5 — what Recognition's setup wizards send: a preset with switches changed
   after it in one save, a switch alone, the title alone. Each writes what it names and nothing else — the amounts, the
   economy and the other switches byte-identical — and saving setup writes no ledger row. The Mock half is walked in the
   browser (_xfer/overnight-20261004/am63/). */
{
  const st0 = await api("adminRewardSettings");
  check("the settings read names the switches no preset moves", JSON.stringify(st0.dark) === JSON.stringify(["resourceQuiz", "resourceBoard"]), JSON.stringify(st0.dark));
  const amounts = (st) => JSON.stringify(Object.fromEntries(Object.entries(st).filter(([k]) => !["features", "titles"].includes(k))));
  const ledN = async () => { await signIn(ME, PW); const n = ((await api("myRewards")).history || []).length; await signIn(SUPER, SUPER_PW); return n; };
  const l0 = await ledN();
  let w = await api("adminSetRewardFeatures", { preset: "everything", on: { sabotage: false } });
  check("a preset and a switch changed after it, in one save: Everything, customized, sabotage off",
        w.ok === true && w.settings.features.preset === "everything" && w.settings.features.customized === true && w.settings.features.on.sabotage === false && w.settings.features.on.shop === true);
  const st1 = await api("adminRewardSettings");
  check("saving setup leaves the amounts and the economy byte-identical", amounts(st1.settings) === amounts(st0.settings) && JSON.stringify(st1.economy) === JSON.stringify(st0.economy));
  w = await api("adminSetRewardFeatures", { on: { recognition: false } });
  const moved = Object.keys(st1.settings.features.on).filter((k) => st1.settings.features.on[k] !== w.settings.features.on[k]);
  check("a switch sent alone moves that switch and no other", moved.length === 1 && moved[0] === "recognition", moved.join(","));
  await api("adminSetQuizShop", { titles: { ace: "Face Ace" } });
  const st2 = await api("adminRewardSettings");
  check("the title sent alone renames it, and the economy, amounts and switches stay as they were",
        st2.settings.titles.ace === "Face Ace" && JSON.stringify(st2.economy) === JSON.stringify(st0.economy) && amounts(st2.settings) === amounts(st0.settings) &&
        JSON.stringify(st2.settings.features.on) === JSON.stringify(w.settings.features.on));
  check("saving setup wrote nothing in a member's ledger", (await ledN()) === l0);
  /* AM6-5 — the featured mode: Take Turns by default, or one mode every week; and Save Amounts keeps it */
  check("the quiz's featured mode is Take Turns until somebody chooses", (await api("adminRewardSettings")).settings.quiz.featured === "rotate");
  await api("adminSetRewardSettings", { settings: { quiz: { featured: "trail" } } });
  await signIn(ME, PW);
  const wkT = (await api("peopleQuizBoard")).week;
  await signIn(SUPER, SUPER_PW);
  check("featured Always Treasure Trail: this week's mode is the trail", wkT && wkT.mode === "trail", JSON.stringify(wkT));
  await api("adminSetRewardSettings", { settings: { shoutout: { points: 500 } } });
  check("a later Save Amounts keeps the featured mode (it used to rebuild the row and drop it)", (await api("adminRewardSettings")).settings.quiz.featured === "trail");
  await api("adminSetRewardSettings", { settings: { quiz: { featured: "nonsense" } } });
  check("an unknown mode is read as Take Turns", (await api("adminRewardSettings")).settings.quiz.featured === "rotate");
  await api("adminSetQuizShop", { titles: { ace: "" } });
  r = await api("adminSetRewardFeatures", { preset: "everything" });
}
await signIn(ME, PW);
r = await api("peopleQuizSubmit", { answers: [nameCal] });
check("back on, the paused booster resumes where it stopped: 10 → 20", r.points === 20 && ((r.board.effects || []).find((e) => e.item === "boost") || {}).left === bl0.left - 1, `points ${r.points}`);
await signIn(BEN, PW);
await earn(1);
await api("peopleQuizBuy", { item: "scramble" });
x = await api("peopleQuizUse", { item: "scramble", target: ME });
check("(set-up) Ben sends Ada a scramble", x.ok === true, JSON.stringify(x).slice(0, 160));
await signIn(SUPER, SUPER_PW);
r = await api("adminSetRewardFeatures", { on: { sabotage: false } });
check("switching sabotage off ends active effects", r.ended >= 1, `ended ${r.ended}`);
await signIn(ME, PW);
check("…so the target has none", (await api("peopleQuizBoard")).sabotage === null);
await signIn(SUPER, SUPER_PW);
await api("adminSetRewardFeatures", { preset: "everything" });

/* ================================================================ 13 · manual awards, custom badges, challenges */
const chi = (ms) => { const d = new Date(Date.now() + ms); const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
await signIn(ME, PW);
check("a member cannot award points", (await api("adminAwardPoints", { usernames: [ME], points: 100, reason: "me", awardKey: "abcdefgh12" })).ok !== true);
const quizBefore = (await api("peopleQuizBoard")).me.all.points, walletBefore = (await api("myRewards")).wallet.points;
await signIn(SUPER, SUPER_PW);
check("an award needs no reason", (await api("adminAwardPoints", { usernames: [BEN], points: 25, awardKey: "award-key-000" })).ok === true);
/* AM6-7, his resume of 5 October 2026, §5: an award is points, coins or both, up to 1000 of each (it was points alone, 1 to 1000) */
check("an award needs points or coins, up to 1000 of each", (await api("adminAwardPoints", { usernames: [ME], points: 0, reason: "x", awardKey: "award-key-001" })).error === "Unable to Award. Enter points or coins, up to 1000 of each.");
check("…and refuses more than 1000 coins", (await api("adminAwardPoints", { usernames: [ME], points: 5, coins: 1001, reason: "x", awardKey: "award-key-001" })).error === "Unable to Award. Enter points or coins, up to 1000 of each.");
r = await api("adminAwardPoints", { usernames: [ME, BEN, "nobody@wisc.edu"], points: 25, reason: "Ran the welcome table.", awardKey: "award-key-001" });
check("points are awarded to several members at once, an unknown address named", r.ok === true && r.awarded.length === 2 && JSON.stringify(r.unknown) === '["nobody@wisc.edu"]', JSON.stringify(r));
r = await api("adminAwardPoints", { usernames: [ME, BEN], points: 25, reason: "Ran the welcome table.", awardKey: "award-key-001" });
check("the same review submitted twice awards nobody twice", r.ok === true && r.awarded.length === 0 && r.already.length === 2, JSON.stringify(r));
await signIn(ME, PW);
const mr = await api("myRewards");
check("a manual award reaches the shared total and the history, marked as an administrator's", mr.wallet.points === walletBefore + 25 && mr.history.some((h) => h.source === "manual" && h.points === 25 && h.byAdmin && h.reason === "Ran the welcome table."), JSON.stringify(mr.history[0]));
check("…and never the quiz score", (await api("peopleQuizBoard")).me.all.points === quizBefore);
{
  /* AM6-7 — points and coins in one award, under one key: paid once however often the review is submitted, and the
     Change History says both amounts in plain words */
  const w0 = (await api("myRewards")).wallet;
  await signIn(SUPER, SUPER_PW);
  const e0 = (await api("adminEdits", { limit: 1 })).total;
  r = await api("adminAwardPoints", { usernames: [ME], points: 10, coins: 15, reason: "Covered a shift.", awardKey: "award-key-002" });
  const r2 = await api("adminAwardPoints", { usernames: [ME], points: 10, coins: 15, reason: "Covered a shift.", awardKey: "award-key-002" });
  check("points and coins in one award; the same award submitted twice pays once", r.ok === true && r.awarded.length === 1 && r.coins === 15 && r2.ok === true && r2.awarded.length === 0 && r2.already.length === 1, JSON.stringify([r, r2]).slice(0, 200));
  const ed = await api("adminEdits", { limit: 3 });
  check("Change History reads the award in plain words, both amounts, and no reason", ed.total > e0 && (ed.edits || ed.rows || []).some((x) => /1 members awarded 10 points and 15 coins/.test(JSON.stringify(x))) && !(ed.edits || ed.rows || []).some((x) => JSON.stringify(x).includes("Covered a shift")), JSON.stringify(ed).slice(0, 300));
  r = await api("adminAwardPoints", { usernames: [ME], points: 0, coins: 5, reason: "Coins only.", awardKey: "award-key-003" });
  await signIn(ME, PW);
  const w1 = (await api("myRewards")).wallet;
  check("coins alone are an award; the wallet takes 20 coins and 10 points from the two", r.ok === true && w1.coins === w0.coins + 20 && w1.points === w0.points + 10, `${JSON.stringify(w0)} → ${JSON.stringify(w1)}`);
  await signIn(SUPER, SUPER_PW);
}

await signIn(SUPER, SUPER_PW);
r = await api("adminSaveBadges", { rows: [
  { name: "Welcome Crew", description: "Helped at a welcome event.", icon: "i-heart", awardable: true },
  { name: "", awardable: true },
  { name: "Shiny Paw", image: "http://example.com/a.png", price: 30 },
  { name: "welcome crew", awardable: true },
  { name: "Quiz Starter", earnCounter: "first-paw", earnThreshold: 1 },
  { name: "Golden Paw", price: 30, category: "Collectibles" },
], apply: false });
const rep = r.report || [];
check("the bulk preview checks every row and writes nothing", r.ok === true && r.applied === false && rep.length === 6 && rep[0].ok && !rep[1].ok && !rep[2].ok && !rep[3].ok && rep[4].ok && rep[5].ok, JSON.stringify(rep.map((x) => [x.ok, x.problems[0] || ""])));
check("it names a missing name, a bad image address and a duplicate", /name is missing/.test(rep[1].problems[0]) && /https/.test(rep[2].problems[0]) && /twice/.test(rep[3].problems[0]), JSON.stringify(rep.map((x) => x.problems)));
r = await api("adminSaveBadges", { rows: [rep[0], rep[4], rep[5]].map((x, i) => [
  { name: "Welcome Crew", description: "Helped at a welcome event.", icon: "i-heart", awardable: true },
  { name: "Quiz Starter", earnCounter: "first-paw", earnThreshold: 1 },
  { name: "Golden Paw", price: 30, category: "Collectibles" }][i]), apply: true });
check("applying writes the rows that passed and says so row by row", r.ok === true && r.written === 3 && r.badges.length === 3, JSON.stringify({ w: r.written, n: (r.badges || []).length }));
const bid = (n) => (r.badges.find((b) => b.name === n) || {}).id;
const CREW = bid("Welcome Crew"), STARTER = bid("Quiz Starter"), GOLD = bid("Golden Paw");
check("a not-awardable badge cannot be awarded", (await api("adminAwardBadge", { badge: GOLD, usernames: [ME], reason: "x" })).error === "Unable to Award. That badge is not set to be awarded.");
r = await api("adminAwardBadge", { badge: CREW, usernames: [ME, CAL], reason: "Welcome week" });
check("a badge is awarded to several members", r.ok === true && r.awarded.length === 2, JSON.stringify(r));
check("awarding it again issues nothing twice", (await api("adminAwardBadge", { badge: CREW, usernames: [ME, CAL], reason: "Welcome week" })).already.length === 2);
/* AM6-6 — the award wizard's preview: who would receive it, who already holds it, nobody written */
{
  const held0 = ((await api("adminBadges")).badges.find((b) => b.id === CREW) || {}).held;
  r = await api("adminAwardBadge", { badge: CREW, usernames: [ME, BEN, "nobody@wisc.edu"], reason: "Welcome week", preview: true });
  check("a badge award previewed: Ben would receive it, Ada already holds it, an unknown address is named, nothing written",
        r.ok === true && r.preview === true && JSON.stringify(r.would) === JSON.stringify([BEN]) && JSON.stringify(r.already) === JSON.stringify([ME]) && JSON.stringify(r.unknown) === '["nobody@wisc.edu"]' &&
        ((await api("adminBadges")).badges.find((b) => b.id === CREW) || {}).held === held0, JSON.stringify(r));
  r = await api("adminAwardBadge", { badge: CREW, usernames: [ME, BEN], reason: "Welcome week" });
  const again = await api("adminAwardBadge", { badge: CREW, usernames: [ME, BEN], reason: "Welcome week" });
  check("the bulk award then reaches Ben only, and run twice awards nothing the second time", r.awarded.length === 1 && r.awarded[0] === BEN && again.awarded.length === 0 && again.already.length === 2, JSON.stringify([r, again]).slice(0, 200));
}
await signIn(ME, PW);
const c0 = (await api("myRewards")).wallet.coins;
r = await api("buyBadge", { badge: GOLD });
check("a collectible is bought for its coin price", r.ok === true && (await api("myRewards")).wallet.coins === c0 - 30, JSON.stringify(r));
check("a collectible is bought once", (await api("buyBadge", { badge: GOLD })).error === "Unable to Buy. You already have this badge.");
check("a badge with no price cannot be bought", (await api("buyBadge", { badge: CREW })).error === "Unable to Buy. That badge is not for sale.");
const mb = Object.fromEntries(((await api("memberBadges")).badges || []).map((b) => [b.id, b]));
check("custom badges sit in the collection: awarded, bought and earned, each told apart",
      mb[`c:${CREW}`] && mb[`c:${CREW}`].method === "awarded" && mb[`c:${GOLD}`] && mb[`c:${GOLD}`].method === "bought" && mb[`c:${GOLD}`].kinds.includes("collectible") && mb[`c:${STARTER}`] && mb[`c:${STARTER}`].method === "earned",
      JSON.stringify([mb[`c:${CREW}`], mb[`c:${GOLD}`], mb[`c:${STARTER}`]]).slice(0, 300));

/* challenges — and their eligibility: nothing shows until every assigned training is done */
async function finishTraining(user) {
  await signIn(SUPER, SUPER_PW);
  const t = await api("trainingPlan", { username: user });
  const derived = new Map((t.requirements || []).filter((x) => x.completeFrom).map((x) => [x.id, x.completeFrom.notice]));
  const owed = (t.assigned || []).filter((a) => !a.done && !a.optional);
  for (const a of owed) if (!derived.has(a.id)) await api("adminMarkTraining", { username: user, requirementId: a.id, done: true });
  await signIn(user, PW);
  for (const a of owed) if (derived.has(a.id)) await api("acceptNotice", { docId: derived.get(a.id) });
}
await signIn(SUPER, SUPER_PW);
const chBase = { title: "Fictional Kindness Week", description: "Do one kind thing.", instructions: "Tell us what you did.", criteria: "The kindest act.",
  startsAt: chi(-2 * 3600e3), endsAt: chi(3600e3), audience: { kind: "areas", areas: ["programs"] }, entryMode: "entry",
  prizes: { points: 40, coins: 10, badge: CREW } };
r = await api("adminSaveChallenge", { ...chBase, publish: true });
check("a challenge is created and published", r.ok === true && /^ch/.test(r.id), JSON.stringify(r));
const CH = r.id;
check("an end before the start is refused", (await api("adminSaveChallenge", { ...chBase, endsAt: chi(-3 * 3600e3) })).error === "Unable to Save. Enter a start and an end, with the end after the start.");
await finishTraining(ME);
check("a member outside the audience does not see it", !((await api("challenges")).challenges || []).some((c) => c.id === CH));
check("…and cannot join it", (await api("joinChallenge", { id: CH })).error === "Unable to Join. This challenge is for a different group.");
await signIn(CAL, PW);
const locked = await api("challenges");
check("with assigned training incomplete, challenges stay hidden", locked.ok === true && locked.locked === true && (locked.challenges || []).length === 0, JSON.stringify(locked).slice(0, 160));
check("…and cannot be joined", (await api("joinChallenge", { id: CH, body: "early" })).error === "Unable to Join. Finish the training assigned to you first.");
await finishTraining(CAL);
const cl = await api("challenges");
check("once every assigned training is complete, challenges appear", cl.locked !== true && (cl.challenges || []).length > 0, JSON.stringify(cl).slice(0, 160));
check("a member in the audience sees it as Active", (cl.challenges || []).some((c) => c.id === CH && c.status === "active"), JSON.stringify((cl.challenges || []).map((c) => [c.id, c.status])));
check("a challenge that asks for an entry refuses a bare Join", (await api("joinChallenge", { id: CH })).error === "Unable to Join. This challenge asks for a short entry or a link.");
check("an entry joins", (await api("joinChallenge", { id: CH, body: "Walked a new member to their first meeting." })).ok === true);
await signIn(SUPER, SUPER_PW);
await api("adminSaveChallenge", { ...chBase, id: CH, endsAt: chi(-60e3), startsAt: chi(-3 * 3600e3) });
let ac = await api("adminChallenges");
const acc = (ac.challenges || []).find((c) => c.id === CH) || {};
check("when it ends it is Awaiting results, with its entries, and counted as owed", acc.status === "awaiting" && acc.entries.length === 1 && ac.awaiting >= 1, JSON.stringify({ s: acc.status, n: (acc.entries || []).length, a: ac.awaiting }));
await signIn(CAL, PW);
check("an ended challenge takes no new entries", (await api("joinChallenge", { id: CH, body: "late" })).error === "Unable to Join. This challenge is not accepting entries.");
await signIn(SUPER, SUPER_PW);
check("a winner must have joined", (await api("adminResolveChallenge", { id: CH, winners: [ME] })).error === "Unable to Finalize. Every winner must have joined the challenge.");
/* AM6-8: a decision refused, or a wizard closed without one, leaves the challenge Waiting for Results */
check("a refused decision leaves it Waiting for Results", (((await api("adminChallenges")).challenges || []).find((c) => c.id === CH) || {}).status === "awaiting");
const calW0 = (await api("adminRewardsFor", { username: CAL })).wallet;
r = await api("adminResolveChallenge", { id: CH, winners: [CAL], note: "Thoughtful and specific." });
check("finalizing pays the prizes once", r.ok === true && (await api("adminRewardsFor", { username: CAL })).wallet.points === calW0.points + 40, JSON.stringify(r).slice(0, 200));
check("a finalized challenge cannot be finalized again", (await api("adminResolveChallenge", { id: CH, winners: [CAL] })).error === "Unable to Change. This challenge is already completed.");
await signIn(CAL, PW);
const done1 = ((await api("challenges")).challenges || []).find((c) => c.id === CH) || {};
check("the result is shown to the audience", done1.status === "completed" && done1.result && done1.result.winners[0].email === CAL && done1.result.note === "Thoughtful and specific.", JSON.stringify(done1.result));
await signIn(SUPER, SUPER_PW);
r = await api("adminSaveChallenge", { title: "Fictional First Responders", startsAt: chi(-2 * 3600e3), endsAt: chi(3600e3), audience: { kind: "all" }, entryMode: "join",
  prizes: { points: 15 }, autoRule: { kind: "first", n: 1 }, publish: true });
const CH2 = r.id;
await finishTraining(DEE); await api("joinChallenge", { id: CH2 });
await finishTraining(FAY); await api("joinChallenge", { id: CH2 });
await signIn(SUPER, SUPER_PW);
await api("adminSaveChallenge", { title: "Fictional First Responders", id: CH2, startsAt: chi(-3 * 3600e3), endsAt: chi(-60e3), audience: { kind: "all" }, entryMode: "join", prizes: { points: 15 }, autoRule: { kind: "first", n: 1 } });
await signIn(FAY, PW);
const auto = ((await api("challenges")).challenges || []).find((c) => c.id === CH2) || {};
check("an automatic rule settles the challenge when it has ended: the first entry wins", auto.status === "completed" && auto.result && auto.result.auto && auto.result.winners.length === 1 && auto.result.winners[0].email === DEE, JSON.stringify(auto.result));
/* AM6-8, his resume of 5 October 2026, §5 — winner selection: a tie pays each winner once and a second decision pays
   nobody; closing with no winner pays nobody */
{
  await signIn(SUPER, SUPER_PW);
  const base = { startsAt: chi(-2 * 3600e3), endsAt: chi(3600e3), audience: { kind: "all" }, entryMode: "join", prizes: { points: 20, coins: 5 }, publish: true };
  const CH3 = (await api("adminSaveChallenge", { ...base, title: "Fictional Tie Week" })).id;
  const CH4 = (await api("adminSaveChallenge", { ...base, title: "Fictional Quiet Week" })).id;
  await signIn(DEE, PW); await api("joinChallenge", { id: CH3 }); await api("joinChallenge", { id: CH4 });
  await signIn(FAY, PW); await api("joinChallenge", { id: CH3 });
  await signIn(SUPER, SUPER_PW);
  for (const [id, t] of [[CH3, "Fictional Tie Week"], [CH4, "Fictional Quiet Week"]]) await api("adminSaveChallenge", { ...base, id, title: t, startsAt: chi(-3 * 3600e3), endsAt: chi(-60e3), publish: false });
  const w = async (u) => (await api("adminRewardsFor", { username: u })).wallet;
  const d0 = await w(DEE), f0 = await w(FAY);
  r = await api("adminResolveChallenge", { id: CH3, winners: [DEE, FAY], note: "A tie." });
  const again = await api("adminResolveChallenge", { id: CH3, winners: [DEE, FAY] });
  const d1 = await w(DEE), f1 = await w(FAY);
  check("a tie: both winners paid the prize once, and a second decision is refused and pays nobody",
        r.ok === true && again.ok !== true && d1.points === d0.points + 20 && d1.coins === d0.coins + 5 && f1.points === f0.points + 20 && f1.coins === f0.coins + 5,
        JSON.stringify({ d0, d1, f0, f1, again: again.error }));
  r = await api("adminResolveChallenge", { id: CH4, none: true, note: "Nobody finished." });
  const d2 = await w(DEE);
  const c4 = ((await api("adminChallenges")).challenges || []).find((c) => c.id === CH4) || {};
  check("closed with no winner: completed, nobody paid", r.ok === true && c4.status === "completed" && c4.result && c4.result.none === true && d2.points === d1.points && d2.coins === d1.coins, JSON.stringify(c4.result));
}
await signIn(SUPER, SUPER_PW);
await api("adminSetRewardFeatures", { on: { challenges: false } });
await signIn(CAL, PW);
check("challenges switched off: none shown, none joined", (await api("challenges")).off === true && (await api("joinChallenge", { id: CH2 })).error === "Unable to Join. Challenges are switched off.");
await signIn(SUPER, SUPER_PW);
await api("adminSetRewardFeatures", { preset: "everything" });

/* ================================================================ 14 · the polish round, 3 October 2026, 23:20
   His briefs of 23:03 and 23:20: Weekly Leaders, coins that follow challenge and variety, prices with
   a floor and a ceiling and a confirmed quote, answers saved once, Find Everyone with three right
   faces or more, several SPILL roles, and abbreviated names that are never ambiguous. */
const econ = await import(path.join(ROOT, "netlify/lib/economy.mjs"));
const { nameAs } = await import(path.join(ROOT, "netlify/actions/peoplequiz.mjs"));
/* 14a · THE BROWSER'S COPY OF THE ECONOMY IS THE SERVER'S — lifted out of app.js, run on the same
   inputs, compared pairwise; then broken on purpose and required to differ. */
const varOf = (name) => { const m = new RegExp(`  var ${name} = ([\\s\\S]*?);\\n  (?:var|function|/\\*)`).exec(appSrc); return m ? `var ${name} = ${m[1]};` : null; };
const ECON_FNS = ["pqEconInt", "pqEconOf", "pqHelped", "pqPriceOf", "pqBreadthPct", "pqCoinsForAnswer", "pqNameAs", "pqKnown", "pqHas", "pqAvailable"];
const ECON_VARS = ["PQ_ECON_TYPES", "PQ_ITEM_BASE", "PQ_ECON_DEFAULTS"];
const econSrc = ECON_VARS.map(varOf).concat(ECON_FNS.map(grab2));
check("the browser's economy functions and tables were found in app.js", econSrc.every(Boolean), ECON_VARS.concat(ECON_FNS).filter((_, i) => !econSrc[i]).join(" "));
if (econSrc.every(Boolean)) {
  const load = (src) => new Function(src.join("\n") + `\nreturn { ${ECON_FNS.join(", ")}, PQ_ITEM_BASE, PQ_ECON_DEFAULTS };`)();
  const C = load(econSrc);
  check("the browser's item bases and defaults are the server's", JSON.stringify(C.PQ_ITEM_BASE) === JSON.stringify(econ.ITEM_BASE) && JSON.stringify(C.PQ_ECON_DEFAULTS) === JSON.stringify(econ.ECON_DEFAULTS));
  let sd = 11; const rr = () => (sd = (sd * 48271) % 2147483647) / 2147483647;
  const pk = (a) => a[Math.floor(rr() * a.length)];
  const rawEcons = [undefined, {}, { coins: { breadthLow: 50, breadthHigh: 150, learn: 9 }, pricing: { helpPct: 40, balanceRef: 100 }, items: { boost: { fixed: 12 }, nametag: { base: 10, min: 50, max: 20 } } },
    { coins: { answer: "x", hard: -4, breadthLow: 200, breadthHigh: 100 }, limits: { bag: 0, buy: 99 }, items: { "frame-gold": { fixed: "" }, nope: { base: 1 } } }];
  const compareEcon = (CC) => {
    let d = 0, first = "";
    const note = (what, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) { d++; if (!first) first = `${what}: server ${JSON.stringify(a)} · browser ${JSON.stringify(b)}`; } };
    for (const raw of rawEcons) {
      const se = econ.econOf(raw), ce = CC.pqEconOf(raw);
      note("econOf", se, ce);
      for (let i = 0; i < 400; i++) {
        const ctx = { balance: Math.floor(rr() * 1500), rank: Math.floor(rr() * 12), of: Math.floor(rr() * 12), answered: Math.floor(rr() * 80), accuracy: rr() < 0.2 ? null : Math.floor(rr() * 100) };
        const id = pk(Object.keys(econ.ITEM_BASE));
        note(`priceOf ${id}`, econ.priceOf(id, ctx, se), CC.pqPriceOf(id, ctx, ce));
        const types = econ.ECON_TYPES.filter(() => rr() < 0.6), av = econ.ECON_TYPES.filter(() => rr() < 0.8), foc = rr() < 0.2;
        const pct = econ.breadthPct(types, av, se, foc);
        note("breadthPct", pct, CC.pqBreadthPct(types, av, ce, foc));
        const a = { level: pk(["easy", "medium", "hard"]), full: rr() < 0.6, retry: rr() < 0.1, assisted: rr() < 0.2, nfmt: pk(["", "full", "ii", "il", "fl"]),
                    newFace: rr() < 0.3, improve: rr() < 0.3, sabotaged: rr() < 0.3, roundBonus: rr() < 0.2 };
        note("coinsForAnswer", econ.coinsForAnswer(a, pct, se), CC.pqCoinsForAnswer(a, pct, ce));
      }
    }
    for (const n of ["Ada Fictional", "Mary Jo Lee", "Cher", "  Ann   Bo ", "émile zola", ""]) for (const f of ["full", "ii", "il", "fl", "zz"]) note(`nameAs ${n} ${f}`, nameAs(n, f), CC.pqNameAs(n, f));
    return { d, first };
  };
  const ce1 = compareEcon(C);
  check("prices, the variety factor, per-answer coins and abbreviated names agree, browser and server, on 1,600 cases each", ce1.d === 0, ce1.first);
  const brokenSrc = econSrc.map((x) => x.replace("(c.breadthHigh - c.breadthLow) * (k - 1)", "(c.breadthHigh - c.breadthLow) * k"));
  const ce2 = compareEcon(load(brokenSrc));
  check("a deliberately broken browser variety factor is caught", ce2.d > 0, "breaking the browser's breadthPct produced no mismatch — the comparison is not comparing");
}
/* 14b · THE RULES, BY HAND, from his brief rather than from either copy. */
const E0 = econ.econOf({});
check("a narrow round of easy questions earns fewer coins than a varied hard one: one type 75% of an easy 2 → 2; every type 125% of a hard 4 → 5",
      econ.coinsForAnswer({ level: "easy", full: true }, econ.breadthPct(["name"], econ.ECON_TYPES, E0, false), E0).coins === 2 &&
      econ.coinsForAnswer({ level: "hard", full: true }, econ.breadthPct(econ.ECON_TYPES, econ.ECON_TYPES, E0, false), E0).coins === 5);
check("a type the roster cannot ask about costs nothing: name and directorate on, of two available, is the full 125%",
      econ.breadthPct(["name", "dir"], ["name", "dir"], E0, false) === 125);
check("a focused round of missed faces is always the full rate (100%)", econ.breadthPct(["name"], econ.ECON_TYPES, E0, true) === 100);
check("the bonuses are worth chasing and are not multiplied: a new face +5, a fixed miss +4, beating sabotage +3",
      JSON.stringify(econ.coinsForAnswer({ level: "easy", full: true, newFace: true, improve: true, sabotaged: true }, 75, E0)) === JSON.stringify({ coins: 14, bonus: ["new", "improve", "sabotage"] }));
check("a wrong answer earns the 1-coin answer and no bonus", JSON.stringify(econ.coinsForAnswer({ level: "hard", full: false, newFace: true, improve: true, sabotaged: true }, 125, E0)) === JSON.stringify({ coins: 1, bonus: [] }));
const newcomer = { balance: 0, rank: 0, of: 15, answered: 10, accuracy: 60 }, leader = { balance: 900, rank: 1, of: 15, answered: 600, accuracy: 92 };
check("a newcomer pays less than base (−20%) and a leader at most 35% more, never outside floor and ceiling: a 100-coin boost is 80 and 130",
      econ.priceOf("boost", newcomer, E0) === 80 && econ.priceOf("boost", leader, E0) === 130, `${econ.priceOf("boost", newcomer, E0)} / ${econ.priceOf("boost", leader, E0)}`);
check("saving does not chase the price: past the balance reference, more coins add nothing",
      econ.priceOf("frame-gold", { ...leader, balance: 600 }, E0) === econ.priceOf("frame-gold", { ...leader, balance: 50000 }, E0));
check("a fixed price replaces the automatic one", econ.priceOf("boost", leader, econ.econOf({ items: { boost: { fixed: 7 } } })) === 7);

/* 14c · LIVE: three more fictional members — two share initials, one holds two SPILL roles. */
await signIn(SUPER, SUPER_PW);
const MORE = [["quiz-ivy@wisc.edu", "Ivy Fictional", "Operations Coordinator, Student Supporter"], ["quiz-ian@wisc.edu", "Ian Fictional", ""], ["quiz-jo@wisc.edu", "Jo Fictional", "Student Supporter"]];
const imp2 = await api("adminImportPeople", { csv: "Email,Name,Permission,Starting password,SPILL role,Role level\n" + MORE.map(([e, n, sp]) => [e, n, "member", PW, sp, "Volunteer"].map(cell).join(",")).join("\n") + "\n", apply: true });
check("three more fictional members arrive by upload", imp2 && imp2.ok === true, JSON.stringify(imp2).slice(0, 200));
for (const [e] of MORE) await api("adminSetPersonArea", { username: e, area: "programs" });
const ivy = await api("adminPerson", { username: "quiz-ivy@wisc.edu" });
const ivyRole = ((ivy && ivy.person && ivy.person.profile) || {}).spillRole;
check("an upload cell naming two SPILL roles is stored as both, in the roster's order", ivyRole === "SPILL Operations Coordinator, SPILL Student Supporter", JSON.stringify(ivyRole));
for (const [e] of MORE) {
  await signIn(e, PW);
  const id = Buffer.from(e).toString("hex").slice(0, 28).padEnd(28, "b");
  await api("setPhoto", { dataUrl: `https://lh3.googleusercontent.com/d/${id}=w400` });
}
const IVY = "quiz-ivy@wisc.edu", IAN = "quiz-ian@wisc.edu", JO = "quiz-jo@wisc.edu";
/* WTB-19, the desk: two SPILL roles that do not include Response Coordinator do not open it. */
await signIn(IVY, PW);
const ivyDesk = await api("spillDesk", {});
check("a member holding SPILL Operations Coordinator and SPILL Student Supporter, but not SPILL Response Coordinator, is refused the desk",
      ivyDesk && ivyDesk.ok === false && /Response Coordinator/i.test(ivyDesk.error || ""), JSON.stringify(ivyDesk).slice(0, 200));
await signIn(JO, PW);
let j0 = await api("peopleQuizBoard");
check("a member who has not answered this week has not played this week", j0.playedWeek === false);
const SP = ["none", "SPILL Student Supporter", "SPILL Operations Coordinator", "SPILL Response Coordinator"];
r = await api("peopleQuizSubmit", { answers: [
  { qid: "qtest-spill-a", fmt: "f2t", asks: ["spill"], subject: IVY, options: { spill: ["none", "SPILL Operations Coordinator", "SPILL Response Coordinator"] }, picks: { spill: "SPILL Operations Coordinator" } },
  { qid: "qtest-spill-b", fmt: "f2t", asks: ["spill"], subject: IVY, options: { spill: ["none", "SPILL Student Supporter", "SPILL Response Coordinator"] }, picks: { spill: "SPILL Student Supporter" } },
  { qid: "qtest-spill-c", fmt: "f2t", asks: ["spill"], subject: IVY, options: { spill: SP }, picks: { spill: "none" } },
] });
check("a person with two SPILL roles is right on either, and wrong on a role they do not hold",
      r.saved === 3 && r.results[0].full === true && r.results[1].full === true && r.results[2].full === false, JSON.stringify(r.results));
check("…and only an answer naming a role they hold is marked right: an Operations Coordinator is never graded a Student Supporter, nor the reverse",
      (await api("peopleQuizSubmit", { answers: [{ qid: "qtest-spill-d", fmt: "f2t", asks: ["spill"], subject: "quiz-ben@wisc.edu", options: { spill: SP }, picks: { spill: "SPILL Student Supporter" } }] })).results[0].full === false);
const findSS = { fmt: "t2f", asks: ["spill"], prompt: { spill: "SPILL Student Supporter" }, options: [CAL, IVY, IAN, DEE, FAY, "quiz-eli@wisc.edu"].filter((e) => e !== "quiz-eli@wisc.edu"), picks: [CAL, IVY] };
check("Find Everyone with two right faces is refused (WTB-25)", (await api("peopleQuizSubmit", { answers: [{ qid: "qtest-two", ...findSS }] })).refused === 1);
await signIn(IAN, PW);
r = await api("peopleQuizSubmit", { answers: [{ qid: "qtest-three", fmt: "t2f", asks: ["spill"], prompt: { spill: "SPILL Student Supporter" }, options: [CAL, IVY, JO, DEE, FAY], picks: [CAL, IVY, JO] }] });
check("Find Everyone with three right faces is kept and marked: Cal, Ivy (two roles) and Jo, all three picked", r.saved === 1 && r.results[0].full === true && r.points === 60, JSON.stringify(r.results));
/* abbreviated names */
const learned0 = (await api("peopleQuizBoard")).learned;
check("initials that two faces share are refused: Ivy and Ian are both I. F.", (await api("peopleQuizSubmit", { answers: [{ qid: "qtest-ii", fmt: "t2f", asks: ["name"], prompt: { name: CAL }, options: [CAL, IVY, JO], picks: [CAL], nfmt: "ii" }] })).saved === 1 &&
      (await (async () => { await signIn(JO, PW); return api("peopleQuizSubmit", { answers: [{ qid: "qtest-ii2", fmt: "t2f", asks: ["name"], prompt: { name: IVY }, options: [IVY, CAL, DEE], picks: [IVY], nfmt: "ii" }] }); })()).refused === 1);
r = await api("peopleQuizSubmit", { answers: [{ qid: "qtest-fl", fmt: "t2f", asks: ["name"], prompt: { name: IVY }, options: [IVY, CAL, DEE], picks: [IVY], nfmt: "fl" }] });
check("a first name and last initial that point at one face are kept, and earn the abbreviated-name coin", r.saved === 1 && r.results[0].full && r.results[0].bonus.includes("initials"), JSON.stringify(r.results));
await signIn(IAN, PW);
check("a right initials-only answer is not counted as knowing the full name: names learned unchanged", (await api("peopleQuizBoard")).learned === learned0);
/* one answer, one reward */
await signIn(JO, PW);
let w = (await api("myRewards")).wallet.coins;
const dupQ = { qid: "qtest-dup-0001", fmt: "f2t", asks: ["dir"], subject: CAL, options: { dir: ["programs", "wellness", "business"] }, picks: { dir: "programs" } };
const d1q = await api("peopleQuizSubmit", { answers: [dupQ] });
const w1c = (await api("myRewards")).wallet.coins;
const d2q = await api("peopleQuizSubmit", { answers: [dupQ] });
const w2c = (await api("myRewards")).wallet.coins;
check("the same answer sent twice is saved once and paid once; the repeat says what was saved",
      d1q.saved === 1 && d2q.saved === 0 && d2q.results[0].dup === true && d2q.results[0].coins === d1q.results[0].coins && w1c === w + d1q.results[0].coins && w2c === w1c, JSON.stringify({ d1: d1q.results, d2: d2q.results, w, w1c, w2c }));
check("…and the reply's coins are the coins credited", w1c - w === d1q.coins);
/* the round bonus counts the whole round, sent answer by answer */
const rq = (i) => ({ qid: `qtest-round-${i}`, fmt: "f2t", asks: ["dir"], subject: [CAL, DEE, FAY, IVY, IAN, CAL][i], options: { dir: ["programs", "wellness", "business", "engagement"] }, picks: { dir: "engagement" } });
const got = [];
for (let i = 0; i < 6; i++) got.push((await api("peopleQuizSubmit", { answers: [rq(i)], rid: "rtest-round-01", types: econ.ECON_TYPES })).results[0]);
check("a round sent one answer at a time pays its round bonus once, on the fifth answer", got.map((x) => x.bonus.includes("round")).join() === "false,false,false,false,true,false", JSON.stringify(got.map((x) => x.bonus)));
/* variety, declared and checked */
const nameQ = (qid, subj, opts) => ({ qid, fmt: "t2f", asks: ["name"], prompt: { name: subj }, options: opts, picks: [subj] });
r = await api("peopleQuizSubmit", { answers: [{ qid: "qtest-var-dir", fmt: "f2t", asks: ["dir"], subject: DEE, options: { dir: ["programs", "wellness"] }, picks: { dir: "wellness" } }], rid: "rtest-var-1", types: ["name"] });
check("in a round that chose only names, a directorate answer is refused", r.refused === 1, JSON.stringify(r.results));
const narrow = (await api("peopleQuizSubmit", { answers: [nameQ("qtest-var-n", FAY, [FAY, DEE, CAL])], rid: "rtest-var-2", types: ["name"] })).results[0];
const wide = (await api("peopleQuizSubmit", { answers: [nameQ("qtest-var-w", FAY, [FAY, DEE, IVY])], rid: "rtest-var-3", types: econ.ECON_TYPES })).results[0];
check("the same right answer pays more in a varied round: names only 2 coins, every type 3", narrow.coins - (narrow.bonus.includes("new") ? 5 : 0) - (narrow.bonus.includes("improve") ? 4 : 0) === 2 && wide.coins - (wide.bonus.includes("new") ? 5 : 0) - (wide.bonus.includes("improve") ? 4 : 0) === 3, JSON.stringify({ narrow, wide }));
/* improvement: a miss in one round, fixed in a later one — once a week per person; a miss and a fix inside one round is not one */
await signIn(IAN, PW);
const tq = (qid, subj, pick) => ({ qid, fmt: "t2f", asks: ["name"], prompt: { name: subj }, options: [subj, FAY, CAL], picks: [pick] });
await api("peopleQuizSubmit", { answers: [tq("qtest-imp-1", DEE, FAY)], rid: "rtest-imp-a" });
const same = (await api("peopleQuizSubmit", { answers: [tq("qtest-imp-2", DEE, DEE)], rid: "rtest-imp-a" })).results[0];
check("a miss and a fix inside one round earns no improvement bonus", !same.bonus.includes("improve"), JSON.stringify(same));
await api("peopleQuizSubmit", { answers: [tq("qtest-imp-3", DEE, FAY)], rid: "rtest-imp-b" });
const fixed = (await api("peopleQuizSubmit", { answers: [tq("qtest-imp-4", DEE, DEE)], rid: "rtest-imp-c" })).results[0];
check("a miss fixed in a later round earns the improvement bonus", fixed.bonus.includes("improve"), JSON.stringify(fixed));
await api("peopleQuizSubmit", { answers: [tq("qtest-imp-5", DEE, FAY)], rid: "rtest-imp-d" });
const again = (await api("peopleQuizSubmit", { answers: [tq("qtest-imp-6", DEE, DEE)], rid: "rtest-imp-e" })).results[0];
check("missing on purpose to farm it does not work: the same person pays the improvement bonus once a week", !again.bonus.includes("improve"), JSON.stringify(again));
/* the daily challenge counted across a round sent answer by answer */
const jd = await api("peopleQuizBoard");
if (["dir", "year", "role", "spill", "name"].includes(jd.daily.kind)) {
  const k = jd.daily.kind;
  const dq = (i) => {
    const subj = [CAL, IVY, JO, FAY, DEE][i];
    if (k === "name") return { qid: `qtest-day-${i}`, fmt: "f2t", asks: ["name"], subject: subj, options: { name: [subj, i ? CAL : FAY, "quiz-eli@wisc.edu"].filter((v, j, a) => a.indexOf(v) === j) }, picks: { name: subj } };
    return { qid: `qtest-day-${i}`, fmt: "f2t", asks: [k], subject: FAY, options: { [k]: k === "dir" ? ["business", "programs"] : k === "spill" ? SP : k === "year" ? ["2028", "2029"] : ["Associate Director", "Volunteer"] },
             picks: { [k]: k === "dir" ? "business" : k === "spill" ? "none" : k === "year" ? "2028" : "Associate Director" } };
  };
  let paid = [];
  for (let i = 0; i < 5; i++) paid.push((await api("peopleQuizSubmit", { answers: [dq(i)], rid: "rtest-daily-1", challenge: jd.daily.day })).daily);
  check(`five ${k} answers sent one at a time in one round claim the daily challenge on the fifth`, paid.join() === "0,0,0,0,15", paid.join());
}
/* Weekly Leaders, today and this week, with several players */
const lb = await api("peopleQuizBoard");
const wl = lb.leaders.week, tl = lb.leaders.today;
check("Weekly Leaders lists up to ten players, highest quiz points first, this week and today",
      wl.length >= 3 && wl.length <= 10 && wl.every((x, i) => i === 0 || wl[i - 1].points >= x.points) && tl.length >= 3 && tl.every((x, i) => i === 0 || tl[i - 1].points >= x.points), JSON.stringify(wl.map((x) => [x.name, x.points])));
check("a member who answered this week has played this week", lb.playedWeek === true);
await signIn(ME, PW);
check("a face named right three times or more on first tries, and right last time, is familiar", ((await api("peopleQuizBoard")).familiar || []).includes(CAL));
/* prices, overrides and the title's name, set by a super admin */
const before = await api("peopleQuizBoard");
const q1 = await api("peopleQuizQuote", { item: "nametag", qty: 1 });
await signIn(SUPER, SUPER_PW);
r = await api("adminSetQuizShop", { economy: { items: { nametag: { fixed: 7 } } }, titles: { ace: "Face Whiz" } });
check("a super admin fixes an item's price and renames the title", r.ok === true && r.economy.items.nametag.fixed === 7 && r.titles.ace === "Face Whiz", JSON.stringify(r).slice(0, 200));
await signIn(ME, PW);
const after2 = await api("peopleQuizBoard");
check("the fixed price is every player's price, and the new title name reaches the board", after2.shop.nametag.cost === 7 && after2.titles.ace === "Face Whiz" && before.shop.nametag.cost !== 7, `${before.shop.nametag.cost} → ${after2.shop.nametag.cost}`);
const paidQ = await api("peopleQuizBuy", { item: "nametag", qty: 1, quote: q1.quote.id });
check("a purchase confirmed before the price moved is charged the confirmed price", paidQ.ok === true && paidQ.spent === q1.quote.unit && q1.quote.unit !== 7, JSON.stringify({ quoted: q1.quote.unit, spent: paidQ.spent }));
check("a member cannot change prices or titles", (await api("adminSetQuizShop", { economy: { items: { boost: { fixed: 1 } } } })).ok !== true);
await signIn(SUPER, SUPER_PW);
r = await api("adminSetQuizShop", { economy: { items: { nametag: { fixed: null } } }, titles: { ace: "" } });
check("clearing the fixed price returns the item to automatic pricing, and a blank title restores the shipped name", r.economy.items.nametag.fixed === null && r.titles.ace === "");
r = await api("adminRewardSettings");
check("Admin › Recognition reads the economy and every item's price row", r.ok === true && r.economy && r.economy.items.boost.base === 100 && (r.items || []).includes("glow-rainbow"));
/* profile rings: bought once, worn by choice, shown on the board */
await signIn(ME, PW);
await api("peopleQuizBuy", { item: "glow-teal" });
await api("savePref", { key: "pqFrame", value: "glow-teal" });
const ringB = await api("peopleQuizBoard");
check("a glowing ring is bought and worn, and the boards show it", (ringB.owned || []).includes("glow-teal") && (ringB.leaders.week.find((x) => x.email === ME) || {}).frame === "glow-teal", JSON.stringify((ringB.leaders.week || []).find((x) => x.email === ME)));
await api("savePref", { key: "pqFrame", value: "frame-rainbow" });
check("a ring the player does not own is never shown", ((await api("peopleQuizBoard")).leaders.week.find((x) => x.email === ME) || {}).frame === "");

/* ================================================================ LB-2 · the leaderboard pop-up
   His addendum of 4 October 2026, §5: "Every award is counted once. Never add shared totals to game totals."
   A fresh member earns in both games; Combined holds each award once, and each game's tab holds its own once. */
{
  const LBP = "quiz-lbp@wisc.edu";
  await signIn(SUPER, SUPER_PW);
  await api("adminImportPeople", { csv: "Email,Name,Permission,Starting password\n" + LBP + ",Lou Fictional,member," + PW + "\n", apply: true });
  await api("adminSetRewardFeatures", { on: { boards: true, quiz: true, resourceQuiz: true, resourceBoard: true } });
  await api("adminCompassSave", { settings: { drafts: "scored" } });
  await signIn(LBP, PW);   // a first sign-in accepts the notice, which the change history rightly records
  await signIn(SUPER, SUPER_PW);
  const edits0 = (await api("adminEdits", { limit: 1 })).total;
  await signIn(LBP, PW);
  const wtb = await api("peopleQuizSubmit", { answers: [nameCal] });
  const X = wtb.points;
  const bankQ = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/compass-bank.json"), "utf8")).questions.find((q) => q.pick === "one" && q.id === "np-writing-center");
  const cp = await api("compassSubmit", { aid: "a-lbp-00001", qid: bankQ.id, picks: bankQ.accept });
  const Y = cp.result && cp.result.points;
  check("the member earns in both games", X > 0 && Y > 0, `WTB ${X}, Compass ${Y}`);
  const ledger0 = ((await api("myRewards")).history || []).length;
  const ptsOf = (r) => { const row = (r.top || []).find((x) => x.me); return row ? row.points : r.me ? r.me.points : 0; };
  const comb = await api("leaderboardPop", { tab: "combined", span: "all" });
  const peop = await api("leaderboardPop", { tab: "people", span: "all" });
  const res = await api("leaderboardPop", { tab: "resources", span: "all" });
  check("Combined holds each award once: the quiz's and Compass's, never twice", ptsOf(comb) === X + Y, `${ptsOf(comb)} vs ${X} + ${Y}`);
  check("People holds the quiz's award once, and nothing of Compass's", ptsOf(peop) === X, `${ptsOf(peop)} vs ${X}`);
  check("Resources holds Compass's award once, and nothing of the quiz's", ptsOf(res) === Y, `${ptsOf(res)} vs ${Y}`);
  check("the pop-up names nobody by address", !/@/.test(JSON.stringify([comb, peop, res])));
  const wk = await api("leaderboardPop", { tab: "combined", span: "week" }), td = await api("leaderboardPop", { tab: "combined", span: "today" }), tm = await api("leaderboardPop", { tab: "combined", span: "term" });
  check("this week, today and this term count the same awards, earned today", ptsOf(wk) === X + Y && ptsOf(td) === X + Y && ptsOf(tm) === X + Y);
  check("opening the pop-up earns nothing: the member's ledger is unchanged", ((await api("myRewards")).history || []).length === ledger0);
  await signIn(SUPER, SUPER_PW);
  const edits1 = (await api("adminEdits", { limit: 1 })).total;
  check("playing and opening the pop-up record nothing in the change history", edits1 === edits0, `${edits0} → ${edits1}`);
  /* AM6-2, his resume of 5 October 2026, §4 — one board in two sizes: All Time when no period is named, ten rows or
     the page's twenty-five, Combined's "From" choice (never Compass alone, which is the Resources tab's and its "Show
     me" choice's), and a face key in place of an address. */
  await signIn(LBP, PW);
  const dflt = await api("leaderboardPop", { tab: "combined" });
  check("with no period named, the board is All Time", dflt.span === "all" && ptsOf(dflt) === X + Y, `${dflt.span}, ${ptsOf(dflt)}`);
  const n25 = await api("leaderboardPop", { tab: "combined", span: "all", n: 25 }), n99 = await api("leaderboardPop", { tab: "combined", span: "all", n: 99 });
  check("the page's twenty-five rows, and ten for anything else", n25.n === 25 && (n25.top || []).length <= 25 && n99.n === 10 && (n99.top || []).length <= 10, `${n25.n}, ${n99.n}`);
  const fromQuiz = await api("leaderboardPop", { tab: "combined", span: "all", source: "quiz" });
  check("Combined narrowed to Who's That Badger? counts the quiz's award only", fromQuiz.source === "quiz" && ptsOf(fromQuiz) === X, `${fromQuiz.source}, ${ptsOf(fromQuiz)} vs ${X}`);
  const fromCp = await api("leaderboardPop", { tab: "combined", span: "all", source: "compass" });
  check("Combined is never narrowed to Compass alone", fromCp.source === "all" && ptsOf(fromCp) === X + Y, `${fromCp.source}, ${ptsOf(fromCp)}`);
  const myRow = (dflt.top || []).find((r) => r.me);
  check("a row carries a face key — the one-way digest of the member's address — and no address", !!myRow && myRow.face === digest(LBP) && !/@/.test(JSON.stringify(dflt)), myRow ? myRow.face : "no row");
  await signIn(SUPER, SUPER_PW);
  await api("adminCompassSave", { settings: { drafts: "off" } });
}

/* ================================================================ AM8-4 · LESS REPETITION
   Amendment 8, 5 Oct 2026: a person asked about inside the look-back window is not asked about again. Who's That Badger?
   builds its questions in the browser, so the server's part is the list it hands the browser — `recent` on the board, read
   from the member's own answers — and the window itself, a setting with Badger Compass's default. */
{
  const R = econ.recentSubjects, NOW = Date.UTC(2026, 9, 5, 18), H = 3600000;
  const rows = [{ subject: "a", rid: "R1", at: new Date(NOW - 40 * H).toISOString() }, { subject: "b", rid: "R2", at: new Date(NOW - 30 * H).toISOString() },
                { subject: "c", rid: "R3", at: new Date(NOW - 20 * H).toISOString() }, { subject: "d", rid: "R4", at: new Date(NOW - 2 * H).toISOString() }];
  check("the window: the last three rounds and the last day — a round from yesterday beyond them is out", JSON.stringify(R(rows, NOW, { rounds: 3, days: 1 })) === JSON.stringify(["b", "c", "d"]));
  check("…the last round only", JSON.stringify(R(rows, NOW, { rounds: 1, days: 0 })) === JSON.stringify(["d"]));
  check("…and a window of nothing holds nobody", R(rows, NOW, { rounds: 0, days: 0 }).length === 0);
  check("its default is three rounds and one day, and what is stored is cleaned",
        JSON.stringify(econ.econOf({}).lookback) === JSON.stringify({ rounds: 3, days: 1 }) && JSON.stringify(econ.econOf({ lookback: { rounds: 99, days: -4 } }).lookback) === JSON.stringify({ rounds: 20, days: 0 }));
  await signIn(SUPER, SUPER_PW);
  await api("adminSetQuizShop", { economy: { lookback: { rounds: 1, days: 0 } } });
  await signIn(ME, PW);
  const f2tName = (who, opts) => ({ fmt: "f2t", asks: ["name"], subject: who, options: { name: opts }, picks: { name: who } });
  await api("peopleQuizSubmit", { rid: "rid-am84-one-0001", answers: [f2tName(BEN, [BEN, CAL, DEE, FAY])] });
  await api("peopleQuizSubmit", { rid: "rid-am84-two-0001", answers: [f2tName(CAL, [CAL, BEN, DEE, FAY])] });
  const b1 = await api("peopleQuizBoard");
  check("with a window of one round, the board holds back only the person asked about in the last round", JSON.stringify(b1.recent) === JSON.stringify([CAL]), JSON.stringify(b1.recent));
  check("…and tells the browser the window", JSON.stringify(b1.economy && b1.economy.lookback) === JSON.stringify({ rounds: 1, days: 0 }));
  await signIn(SUPER, SUPER_PW);
  await api("adminSetQuizShop", { economy: { lookback: { rounds: 3, days: 1 } } });
  await signIn(ME, PW);
  const b2 = await api("peopleQuizBoard");
  check("with the default window, everyone asked about today is held back, never the player", [BEN, CAL].every((e) => b2.recent.includes(e)) && !b2.recent.includes(ME), JSON.stringify(b2.recent));
  await signIn(SUPER, SUPER_PW);
  await api("adminSetQuizShop", { economy: { lookback: { rounds: 0, days: 0 } } });
  await signIn(ME, PW);
  check("with the window set to nothing, nobody is held back", (await api("peopleQuizBoard")).recent.length === 0);
  await signIn(SUPER, SUPER_PW);
  await api("adminSetQuizShop", { economy: { lookback: { rounds: 3, days: 1 } } });
}

/* ================================================================ WTB-33..36 · THE GAME FORMATS
   His addendum of 4 October 2026, §4, built 5 October 2026. Connect the Badgers, Build the Match and Sort the Squad are
   marked again here; Badger Relay is a round of them built in the browser with no marking of its own. A fresh fictional
   player, so names learned starts at nothing. */
{
  await signIn(SUPER, SUPER_PW);
  const KIM = "quiz-kim@wisc.edu";
  await api("adminImportPeople", { csv: `Email,Name,Permission,Starting password\n${KIM},Kim Fictional,member,${PW}\n`, apply: true });
  await signIn(KIM, PW);
  const g0 = await api("peopleQuizBoard");
  const go = (answers, rid) => api("peopleQuizSubmit", { answers, rid, mode: "practice" });
  const SPILLS = ["none", "SPILL Student Supporter", "SPILL Operations Coordinator", "SPILL Response Coordinator"];
  let r = await go([
    { qid: "wtb-conn-name-01", fmt: "connect", asks: ["name"], faces: [BEN, CAL, DEE], options: [DEE, BEN, CAL], picks: { [BEN]: BEN, [CAL]: CAL, [DEE]: DEE } },
    { qid: "wtb-conn-dir-001", fmt: "connect", asks: ["dir"], faces: [BEN, CAL, DEE, FAY], options: ["engagement", "programs", "wellness", "business"],
      picks: { [BEN]: "engagement", [CAL]: "programs", [DEE]: "engagement", [FAY]: "business" } },
  ], "rid-wtb-connect-01");
  const rs = (q) => (r.results || []).find((x) => x.qid === q) || {};
  check("WTB-33: three names connected right — easy, 30 of 30, full marks", rs("wtb-conn-name-01").points === 30 && rs("wtb-conn-name-01").full === true, JSON.stringify(r.results || r.error));
  check("WTB-33: three of four directorates right — 60 of 80, not full", rs("wtb-conn-dir-001").points === 60 && rs("wtb-conn-dir-001").max === 80 && rs("wtb-conn-dir-001").full === false, JSON.stringify(rs("wtb-conn-dir-001")));
  check("WTB-33: connecting several faces is never a recognition success — names learned is still nothing", r.board && r.board.learned === 0 && g0.learned === 0, `${g0.learned} → ${r.board && r.board.learned}`);
  r = await go([
    { qid: "wtb-conn-bad-001", fmt: "connect", asks: ["dir"], faces: [BEN, CAL, DEE], options: ["engagement", "programs"], picks: {} },
    { qid: "wtb-conn-bad-002", fmt: "connect", asks: ["name"], faces: [BEN, CAL, DEE], options: [BEN, CAL, DEE, FAY], picks: {} },
    { qid: "wtb-conn-bad-003", fmt: "connect", asks: ["name"], faces: [BEN, CAL, KIM], options: [BEN, CAL, KIM], picks: {} },
  ], "rid-wtb-connect-02");
  check("WTB-33: refused — a face whose answer is not on screen, a name with no face, and the player's own face", r.saved === 0 && r.refused === 3, JSON.stringify({ s: r.saved, r: r.refused, e: r.error }));

  const IVYB = (spill, qid) => ({ qid, fmt: "build", asks: ["name", "dir", "role", "spill"], subject: IVY,
    options: { name: [IAN, IVY, JO, CAL], dir: ["programs", "engagement", "wellness"], role: ["Volunteer", "Director", "Coordinator"], spill: SPILLS },
    picks: { name: IVY, dir: "programs", role: "Volunteer", spill } });
  r = await go([IVYB(["SPILL Student Supporter"], "wtb-build-one-01"), IVYB(["SPILL Operations Coordinator", "SPILL Student Supporter"], "wtb-build-two-01"), IVYB(SPILLS.slice(), "wtb-build-all-01")], "rid-wtb-build-01");
  check("WTB-34: a person with two SPILL roles, one chosen — partial credit, 120 of 150", rs("wtb-build-one-01").points === 120 && rs("wtb-build-one-01").max === 150 && !rs("wtb-build-one-01").full, JSON.stringify(rs("wtb-build-one-01")));
  check("WTB-34: both roles chosen — full marks, 150", rs("wtb-build-two-01").points === 150 && rs("wtb-build-two-01").full === true, JSON.stringify(rs("wtb-build-two-01")));
  check("WTB-34: every SPILL answer chosen is never full marks", rs("wtb-build-all-01").full === false && rs("wtb-build-all-01").points === 90, JSON.stringify(rs("wtb-build-all-01")));
  check("WTB-34: one face named in full counts once toward names learned", r.board && r.board.learned === 1, String(r.board && r.board.learned));
  const onlyHeld = IVYB(["SPILL Operations Coordinator"], "wtb-build-bad-01"); onlyHeld.options.spill = ["SPILL Student Supporter", "SPILL Operations Coordinator"];
  r = await go([onlyHeld], "rid-wtb-build-02");
  check("WTB-34: refused — a SPILL row holding only the roles the person has, so choosing all would be right", r.saved === 0 && r.refused === 1, JSON.stringify({ s: r.saved, r: r.refused }));
  const inv0 = JSON.stringify((await api("peopleQuizBoard")).inventory || {});
  const hinted = IVYB(["SPILL Operations Coordinator", "SPILL Student Supporter"], "wtb-build-hint-1"); hinted.hints = ["double"];
  r = await go([hinted], "rid-wtb-build-03");
  check("WTB-34: an item a format cannot use stays unconsumed — a hint sent with a build is ignored, not refused or charged",
        r.saved === 1 && JSON.stringify(r.board.inventory || {}) === inv0, JSON.stringify({ s: r.saved, inv0, inv1: r.board && r.board.inventory }));

  const sortOf = (picks, qid) => ({ qid, fmt: "sort", asks: ["spill"], faces: [IVY, CAL, JO, BEN], groups: ["SPILL Student Supporter", "SPILL Operations Coordinator"], picks });
  r = await go([
    sortOf({ [IVY]: ["SPILL Student Supporter", "SPILL Operations Coordinator"], [CAL]: ["SPILL Student Supporter"], [JO]: ["SPILL Student Supporter"], [BEN]: ["SPILL Operations Coordinator"] }, "wtb-sort-full-01"),
    sortOf({ [IVY]: ["SPILL Student Supporter", "SPILL Operations Coordinator"], [CAL]: ["SPILL Student Supporter", "SPILL Operations Coordinator"], [JO]: ["SPILL Student Supporter", "SPILL Operations Coordinator"], [BEN]: ["SPILL Student Supporter", "SPILL Operations Coordinator"] }, "wtb-sort-all-001"),
    { qid: "wtb-sort-bad-001", fmt: "sort", asks: ["spill"], faces: [IVY, CAL, JO, DEE], groups: ["SPILL Student Supporter", "SPILL Operations Coordinator"], picks: {} },
  ], "rid-wtb-sort-01");
  check("WTB-35: a person placed in every group they belong to earns full credit — 100 of 100", rs("wtb-sort-full-01").points === 100 && rs("wtb-sort-full-01").full === true, JSON.stringify(rs("wtb-sort-full-01")));
  check("WTB-35: everyone in every group is never full marks", rs("wtb-sort-all-001").full === false && rs("wtb-sort-all-001").points === 40, JSON.stringify(rs("wtb-sort-all-001")));
  check("WTB-35: refused — a face that belongs to none of the groups shown", rs("wtb-sort-bad-001").refused === true, JSON.stringify(rs("wtb-sort-bad-001")));
  check("WTB-33..35: sorting several faces added nothing to names learned", r.board && r.board.learned === 1, String(r.board && r.board.learned));
  r = await api("peopleQuizSubmit", { answers: [sortOf({}, "wtb-sort-week-01")], mode: "relay" });
  check("WTB-36: a game format is never one of the weekly relay's stage answers", !r.ok || r.saved === 0, JSON.stringify({ ok: r.ok, s: r.saved, e: r.error }));
}

/* ================================================================ REWARDS-7OCT round 5 · THE LIMITS ARE SETTINGS, AND SAY WHY
   His words of 7 Oct 2026: "Also let's have an option to change the limits in the settings, there should also be better
   notices for members why they aren't earning points." Every limit is a setting, none to start but the shoutout's one a
   week and the quiz's 300 answers a day; an act a limit stops is recorded at nothing under its `:held` key, and the reply
   names the reason. A fresh fictional member, so nothing earlier in this file counts against a limit. */
{
  await signIn(SUPER, SUPER_PW);
  await api("adminSetRewardFeatures", { preset: "everything" });
  const rs = await api("adminRewardSettings");
  /* ONE COPY OF THE DEFAULTS AND THE BOUNDS: the Mock's literals against the server's own reply */
  const litD = appSrc.match(/var REWARD_DEFAULTS_M = (\{[\s\S]*?\n    \});/), litB = appSrc.match(/var LIMIT_BOUNDS_M = (\{[^;]*\});/);
  const mockD = litD ? new Function(`return ${litD[1]};`)() : null, mockB = litB ? JSON.parse(litB[1]) : null;
  check("REWARDS-7OCT r5: the Mock's reward defaults and limit bounds are the server's, value for value",
        rs.ok === true && JSON.stringify(mockD) === JSON.stringify(rs.defaults) && JSON.stringify(mockB) === JSON.stringify(rs.bounds),
        JSON.stringify({ mockD, sd: rs.defaults, mockB, sb: rs.bounds }).slice(0, 500));
  const S0 = rs.settings || {};
  check("REWARDS-7OCT r5: no limit to start but the shoutout's one a week, and 300 quiz answers a day",
        S0.shoutout.limitWeek === 1 && S0.goalProgress.limitWeek === 0 && S0.goalComplete.limitWeek === 0 &&
        S0.eventDetails.limitDay === 0 && S0.eventSignup.limitDay === 0 && S0.quiz.dayMax === 300, JSON.stringify(S0).slice(0, 400));
  const set = (settings) => api("adminSetRewardSettings", { settings });
  const LEE = "quiz-lee@wisc.edu";
  let x = await api("adminImportPeople", { csv: `Email,Name,Permission,Starting password\n${LEE},Lee Fictional,member,${PW}\n`, apply: true });
  check("REWARDS-7OCT r5: a fresh fictional member arrives by upload", x.ok === true, JSON.stringify(x).slice(0, 200));
  const EA = await mk("Fictional Limits Night A", "https://forms.gle/fictional-limits-a");
  const EB = await mk("Fictional Limits Night B", "https://forms.gle/fictional-limits-b");

  /* events */
  await signIn(LEE, PW);
  x = await api("rewardEvent", { eventId: EA, act: "details" });
  check("REWARDS-7OCT r5: with no limit set, an event's details pay and no reason is sent", x.ok === true && !!x.reward && x.reward.points === 5 && x.rewardWhy === null, JSON.stringify(x));
  x = await api("rewardEvent", { eventId: EA, act: "details" });
  check("REWARDS-7OCT r5: the same event again pays nothing and says why — already rewarded, for that event",
        x.ok === true && x.reward === null && !!x.rewardWhy && x.rewardWhy.why === "details-done" && x.rewardWhy.ref === EA, JSON.stringify(x));
  await signIn(SUPER, SUPER_PW);
  x = await set({ eventDetails: { limitDay: 1 } });
  check("REWARDS-7OCT r5: a super admin sets a daily limit of one on event details", x.ok === true && x.settings.eventDetails.limitDay === 1 && x.settings.eventSignup.limitDay === 0,
        JSON.stringify(x.settings && [x.settings.eventDetails, x.settings.eventSignup]));
  await signIn(LEE, PW);
  x = await api("rewardEvent", { eventId: EB, act: "details" });
  check("REWARDS-7OCT r5: a second event that day is stopped by it, and the reply names the limit",
        x.ok === true && x.reward === null && !!x.rewardWhy && x.rewardWhy.why === "details-limit" && x.rewardWhy.n === 1, JSON.stringify(x));
  const hist = (await api("myRewards")).history || [];
  check("REWARDS-7OCT r5: the stopped act is in the member's history at nothing, named for the limit",
        hist.some((h) => h.source === "event-details" && h.points === 0 && h.coins === 0 && h.reason === "Event details opened (daily reward limit reached)"), JSON.stringify(hist.slice(0, 4)));
  x = await api("memberBadges");
  const lx = (x.badges || []).find((b) => b.id === "explorer") || {};
  check("REWARDS-7OCT r5: …and Event Explorer counts it, as it counts every event opened (2)", lx.have === 2, JSON.stringify(lx));
  await signIn(SUPER, SUPER_PW);
  x = await set({ eventDetails: { limitDay: "" } });
  check("REWARDS-7OCT r5: an empty box is no limit", x.ok === true && x.settings.eventDetails.limitDay === 0, JSON.stringify(x.settings && x.settings.eventDetails));
  await signIn(LEE, PW);
  x = await api("rewardEvent", { eventId: EB, act: "details" });
  check("REWARDS-7OCT r5: …and the stopped event, opened again, pays: its own key was kept free", x.ok === true && !!x.reward && x.reward.points === 5, JSON.stringify(x));
  x = await api("rewardEvent", { eventId: EA, act: "signup" });
  check("REWARDS-7OCT r5: a sign-up link pays", x.ok === true && !!x.reward && x.reward.points === 10 && x.rewardWhy === null, JSON.stringify(x));
  x = await api("rewardEvent", { eventId: EA, act: "signup" });
  check("REWARDS-7OCT r5: …and the same link again says it was already rewarded", x.ok === true && x.reward === null && !!x.rewardWhy && x.rewardWhy.why === "signup-done", JSON.stringify(x));
  x = await api("myRewards");
  check("REWARDS-7OCT r5: myRewards counts what was paid, for Ways to Earn — 2 event details and 1 sign-up link today, no shoutout",
        x.ok === true && !!x.used && x.used.eventDetails === 2 && x.used.eventSignup === 1 && x.used.shoutout === 0 && x.today.details === true && x.today.signup === true,
        JSON.stringify(x.used));

  /* goals */
  await signIn(SUPER, SUPER_PW);
  x = await api("adminAddGoals", { rows: ["Limits goal one", "Limits goal two", "Limits goal three"].map((title) => ({ username: LEE, title, due })) });
  check("REWARDS-7OCT r5: three fictional goals are set", x.ok === true, JSON.stringify(x).slice(0, 200));
  /* GOALS-ROLE: Lee has no role on file, so no role gives them goals; they are turned on by name to read and update these. */
  x = await api("adminSetGoalsSettings", { person: LEE, on: true });
  check("GOALS-ROLE: a member with no role on file is turned on by name to read their goals",
        x.ok === true && !!x.person && x.person.on === true && x.person.set === "on", JSON.stringify(x.person || null));
  await signIn(LEE, PW);
  const lg = (((await api("myGoals")).goals || {}).cur) || [];
  const lid = (t) => (lg.find((g) => g.title === t) || {}).id;
  x = await api("saveGoalUpdate", { goalId: lid("Limits goal one"), pct: 3 });
  check("REWARDS-7OCT r5: a nudge of the bar earns nothing and says what would — 15 characters, or 10 points of the bar",
        x.ok === true && (x.rewards || []).length === 0 && !!x.rewardWhy && x.rewardWhy.why === "goal-small" && x.rewardWhy.chars === 15 && x.rewardWhy.step === 10, JSON.stringify(x.rewardWhy));
  x = await api("saveGoalUpdate", { goalId: lid("Limits goal one"), body: "Wrote the first full section today." });
  check("REWARDS-7OCT r5: a written update pays, and no reason is sent", x.ok === true && x.rewards.length === 1 && x.rewardWhy === null, JSON.stringify(x.rewards));
  x = await api("saveGoalUpdate", { goalId: lid("Limits goal one"), body: "And the second section this evening." });
  check("REWARDS-7OCT r5: a second update to the same goal says its progress was rewarded this week",
        x.ok === true && x.rewards.length === 0 && !!x.rewardWhy && x.rewardWhy.why === "goal-done" && x.rewardWhy.ref === lid("Limits goal one"), JSON.stringify(x.rewardWhy));
  await signIn(SUPER, SUPER_PW);
  await set({ goalProgress: { limitWeek: 1 }, goalComplete: { limitWeek: 1 } });
  await signIn(LEE, PW);
  x = await api("saveGoalUpdate", { goalId: lid("Limits goal two"), body: "Booked the room for the retreat." });
  check("REWARDS-7OCT r5: with a weekly limit of one, a second goal's progress is stopped, and says so",
        x.ok === true && x.rewards.length === 0 && !!x.rewardWhy && x.rewardWhy.why === "goal-limit" && x.rewardWhy.n === 1, JSON.stringify(x.rewardWhy));
  x = await api("saveGoalUpdate", { goalId: lid("Limits goal one"), complete: true });
  check("REWARDS-7OCT r5: the week's first completion still pays", x.ok === true && x.rewards.some((y) => y.points === 50 && y.coins === 25), JSON.stringify(x.rewards));
  x = await api("saveGoalUpdate", { goalId: lid("Limits goal three"), complete: true });
  check("REWARDS-7OCT r5: a second completion that week is stopped, and says so",
        x.ok === true && x.rewards.length === 0 && !!x.rewardWhy && x.rewardWhy.why === "complete-limit" && x.rewardWhy.n === 1, JSON.stringify(x.rewardWhy));
  await signIn(SUPER, SUPER_PW);
  await set({ goalProgress: { limitWeek: "" }, goalComplete: { limitWeek: "" } });
  await signIn(LEE, PW);
  x = await api("saveGoalUpdate", { goalId: lid("Limits goal two"), body: "Sent the retreat schedule to everyone." });
  check("REWARDS-7OCT r5: the limit cleared, the stopped goal's progress pays", x.ok === true && x.rewards.length === 1 && x.rewards[0].points === 10, JSON.stringify(x.rewards));

  /* shoutouts */
  x = await api("postShoutout", { who: "Ben Fictional", text: "Thank you for staying late to set up the room." });
  check("REWARDS-7OCT r5: the week's first shoutout pays, and no reason is sent", x.ok === true && !!x.reward && x.reward.points === 500 && x.rewardWhy === null, JSON.stringify(x.reward));
  x = await api("postShoutout", { who: "Cal Fictional", text: "Thank you for covering the front desk on Friday." });
  check("REWARDS-7OCT r5: a second is posted, earns nothing, and says only the first each week pays",
        x.ok === true && x.reward === null && !!x.rewardWhy && x.rewardWhy.why === "shout-limit" && x.rewardWhy.n === 1, JSON.stringify(x.rewardWhy));
  await signIn(SUPER, SUPER_PW);
  x = await set({ shoutout: { limitWeek: 2 } });
  check("REWARDS-7OCT r5: a super admin allows two shoutouts a week", x.ok === true && x.settings.shoutout.limitWeek === 2, JSON.stringify(x.settings && x.settings.shoutout));
  await signIn(LEE, PW);
  x = await api("postShoutout", { who: "Dee Fictional", text: "Thank you for the welcome guide draft." });
  check("REWARDS-7OCT r5: …and the next one pays, with its Badger Boost", x.ok === true && !!x.reward && x.reward.points === 500 && x.reward.boost === 1, JSON.stringify(x.reward));
  x = await api("postShoutout", { who: "Eli Fictional", text: "Thank you for the tabling photos." });
  check("REWARDS-7OCT r5: …and the one after says this week's limit of 2 is reached",
        x.ok === true && x.reward === null && !!x.rewardWhy && x.rewardWhy.why === "shout-limit" && x.rewardWhy.n === 2, JSON.stringify(x.rewardWhy));
  x = await api("myRewards");
  check("REWARDS-7OCT r5: myRewards counts two shoutouts paid this week", !!x.used && x.used.shoutout === 2 && x.shoutoutWeek === true, JSON.stringify(x.used));
  await signIn(SUPER, SUPER_PW);
  const lo = ((await set({ shoutout: { limitWeek: 0 } })).settings || {}).shoutout, hi = ((await set({ shoutout: { limitWeek: 99 } })).settings || {}).shoutout;
  check("REWARDS-7OCT r5: the shoutout limit stays between 1 and 20 — 0 is saved as 1, 99 as 20", !!lo && lo.limitWeek === 1 && !!hi && hi.limitWeek === 20, JSON.stringify({ lo, hi }));
  await set({ shoutout: { limitWeek: 1 } });

  /* the quiz's day */
  x = await set({ quiz: { dayMax: 20 } });
  check("REWARDS-7OCT r5: a super admin sets the quiz's answers a day to 20, and the featured mode is kept",
        x.ok === true && x.settings.quiz.dayMax === 20 && typeof x.settings.quiz.featured === "string" && x.settings.quiz.featured.length > 0, JSON.stringify(x.settings && x.settings.quiz));
  await signIn(LEE, PW);
  x = await api("peopleQuizSubmit", { answers: Array.from({ length: 20 }, () => nameCal) });
  check("REWARDS-7OCT r5: a member's 20 answers are saved", x.ok === true && x.saved === 20, JSON.stringify({ s: x.saved, e: x.error }));
  x = await api("peopleQuizSubmit", { answers: [nameCal] });
  check("REWARDS-7OCT r5: …and the next is refused, naming the limit",
        x.ok !== true && x.error === "Unable to Save. Today's limit of 20 answers is reached. Play again tomorrow.", JSON.stringify(x).slice(0, 200));
  await signIn(SUPER, SUPER_PW);
  const dm = async (v) => ((((await set({ quiz: { dayMax: v } })).settings || {}).quiz) || {}).dayMax;
  const d5 = await dm(5), d5000 = await dm(5000), dBlank = await dm("");
  check("REWARDS-7OCT r5: the quiz's answers a day stay between 20 and 1000, and an empty box puts 300 back", d5 === 20 && d5000 === 1000 && dBlank === 300, JSON.stringify({ d5, d5000, dBlank }));
}

/* ================================================================ REPORTS-7OCT · REPORT AN ISSUE
   His message of 7 Oct 2026: "give every question a unique ID so members can use it to report issues, have a report
   option in the intranet that has them describe the issue or what needs to be fixed that collates in admin where I can
   have you fix them". A member sends a report under their own name, taken off the session; only a super admin reads the
   list or closes a report, and closing one is a Change History row; a merge moves a report to the kept account; the
   count beside a Badger Compass question in Recognition includes the open reports on it. The browser's copies — the
   constants, the field bounds and the question ID — are read out of app.js and held to the server's. Every account here
   is fictional. */
{
  const R = await import(path.join(ROOT, "netlify/actions/reports.mjs"));
  const { shownName } = await import(path.join(ROOT, "netlify/lib/store.mjs"));
  const { CP_BANK } = await import(path.join(ROOT, "netlify/lib/builtin-compass.mjs"));
  const { GATED_CONTENT } = await import(path.join(ROOT, "netlify/lib/builtin-content.mjs"));
  const RP = "rpt-pat@wisc.edu", RQ = "rpt-quinn@wisc.edu", RD = "rpt-dana@wisc.edu", RK = "rpt-kim@wisc.edu", RG = "rpt-gone@wisc.edu";
  await signIn(SUPER, SUPER_PW);
  let x = await api("adminImportPeople", { csv: "Email,Name,Permission,Starting password\n" +
    [[RP, "Pat Fictional", "member"], [RQ, "Quinn Fictional", "member"], [RD, "Dana Fictional", "director"],
     [RK, "Kim Fictional", "member"], [RG, "Gone Fictional", "member"]].map((r) => r.concat(PW).join(",")).join("\n") + "\n", apply: true });
  check("REPORTS: five fictional accounts arrive by upload, one of them a director", x.ok === true, JSON.stringify(x).slice(0, 200));

  /* sending */
  jar = "";
  x = await api("sendReport", { words: "The answer looks wrong." });
  check("REPORTS: signed out, a report is refused", x.ok !== true, JSON.stringify(x).slice(0, 160));
  await signIn(RP, PW);
  x = await api("sendReport", { words: "   " });
  const tagsOnly = await api("sendReport", { words: "<b></b>" });
  check("REPORTS: a report with no words is refused in the house's words, and markup alone is no words",
        x.ok === false && x.error === "Unable to Send. Describe the issue." && tagsOnly.ok === false && tagsOnly.error === x.error,
        JSON.stringify({ x, tagsOnly }));
  const q0 = CP_BANK.questions[0], KEY1 = "rpt-key-0001", W1 = "The second option reads like the first.";
  const r1 = await api("sendReport", { ref: "w-7xk 2pq", game: "compass", qkey: q0.id, qtext: q0.prompt, page: "#/play/compass", words: W1, requestKey: KEY1 });
  check("REPORTS: a member's report is saved, and a typed ID is read the way the form reads it",
        r1.ok === true && Number.isInteger(r1.id) && r1.id > 0 && r1.ref === "W-7XK2PQ", JSON.stringify(r1));
  const r1b = await api("sendReport", { ref: "W-7XK2PQ", game: "compass", qkey: q0.id, words: W1, requestKey: KEY1 });
  check("REPORTS: a second press of Send Report is the same report, not a second one", r1b.ok === true && r1b.id === r1.id, JSON.stringify(r1b));
  const r2 = await api("sendReport", { game: "poker", qtext: "<i>Q</i>", page: "javascript:alert(1)", words: "The footer link went nowhere." });
  check("REPORTS: odd fields are bounded, never refused", r2.ok === true && Number.isInteger(r2.id) && r2.id !== r1.id, JSON.stringify(r2));

  /* who may read and close */
  x = await api("adminReports");
  const setAsMember = await api("adminSetReport", { id: r1.id, status: "fixed" });
  check("REPORTS: a member can neither read the list nor close a report", x.ok !== true && setAsMember.ok !== true,
        JSON.stringify({ x, setAsMember }).slice(0, 240));
  await signIn(RD, PW);
  x = await api("adminReports");
  const setAsDir = await api("adminSetReport", { id: r1.id, status: "fixed" });
  check("REPORTS: nor can a director: both say it is a super admin's job, in the Mock's words",
        x.ok === false && x.error === "This is a super admin job." && setAsDir.ok === false && setAsDir.error === "This is a super admin job.",
        JSON.stringify({ x, setAsDir }));

  /* the list */
  await signIn(SUPER, SUPER_PW);
  let L = await api("adminReports");
  const row1 = (L.reports || []).find((r) => r.id === r1.id), row2 = (L.reports || []).find((r) => r.id === r2.id);
  check("REPORTS: a super admin reads the report as it was sent: the member's name, the question, the page and the words",
        L.ok === true && L.page === R.REPORT_PAGE && !!row1 && row1.username === RP && row1.name === shownName("Pat Fictional") &&
        row1.ref === "W-7XK2PQ" && row1.game === "compass" && row1.qkey === q0.id && row1.qtext === R.reportFields({ qtext: q0.prompt }).qtext &&
        row1.page === "#/play/compass" && row1.words === W1 && row1.status === "open" && row1.status_by === "" && row1.status_at === null &&
        typeof row1.at === "string", JSON.stringify(row1));
  check("REPORTS: …and the odd fields arrived bounded: no game, no page, no ID, and the question's words without markup",
        !!row2 && row2.game === "" && row2.page === "" && row2.ref === "" && row2.qtext === "Q", JSON.stringify(row2));
  check("REPORTS: one press made one row", (L.reports || []).filter((r) => r.words === W1).length === 1);
  check("REPORTS: the open count is the list's own", L.open === (L.reports || []).filter((r) => r.status === "open").length, JSON.stringify({ open: L.open }));

  /* closing */
  x = await api("adminSetReport", { id: r1.id, status: "closed" });
  const gone = await api("adminSetReport", { id: 99999999, status: "fixed" });
  check("REPORTS: a status is Fixed, Dismissed or Open, and a report that does not exist says so",
        x.ok === false && x.error === "Unable to Save. Choose Fixed, Dismissed or Open." &&
        gone.ok === false && gone.error === "Unable to Save. That report no longer exists.", JSON.stringify({ x, gone }));
  x = await api("adminSetReport", { id: r1.id, status: "fixed" });
  check("REPORTS: Mark Fixed records who and when, and the reply carries no log internals",
        x.ok === true && !!x.report && x.report.status === "fixed" && x.report.status_by === SUPER && typeof x.report.status_at === "string" &&
        !("_log" in x), JSON.stringify(x));
  const ed = await api("adminEdits", { what: "adminSetReport", limit: 50 });
  const er = (ed.edits || [])[0];
  check("REPORTS: closing a report is one Change History row, labelled in words and naming the report",
        ed.ok === true && (ed.edits || []).length === 1 && !!er && er.label === "An issue report's status" && er.target === String(r1.id),
        JSON.stringify(er).slice(0, 300));
  const es = await api("adminEdits", { what: "sendReport", limit: 50 });
  check("REPORTS: sending a report is not a change to the site, so Change History has no row for it",
        es.ok === true && (es.edits || []).length === 0, JSON.stringify(es.edits || []).slice(0, 200));
  x = await api("adminSetReport", { id: r1.id, status: "open" });
  check("REPORTS: Reopen clears who closed it and when",
        x.ok === true && x.report.status === "open" && x.report.status_by === "" && x.report.status_at === null, JSON.stringify(x));

  /* Recognition's count, and the action it replaced */
  const flagsOf = async () => { const c = await api("adminCompass"); const q = c.ok ? (c.questions || []).find((y) => y.id === q0.id) : null; return q ? q.flags : null; };
  const f0 = await flagsOf();
  await api("adminSetReport", { id: r1.id, status: "dismissed" });
  const f1 = await flagsOf();
  check("REPORTS: the count beside a Badger Compass question includes the open reports on it, and drops when one is closed",
        typeof f0 === "number" && f0 >= 1 && f1 === f0 - 1, JSON.stringify({ f0, f1 }));
  await signIn(RP, PW);
  x = await api("compassFlag", { qid: q0.id });
  check("REPORTS: the old Flag an Issue action is retired", x.ok !== true && x.error === "Unknown action.", JSON.stringify(x).slice(0, 160));

  /* the limit */
  await signIn(RQ, PW);
  let sent = 0;
  for (let i = 0; i < R.REPORT_DAY_MAX; i++) if ((await api("sendReport", { words: `Fictional report ${i + 1}.` })).ok === true) sent++;
  const over = await api("sendReport", { words: "One too many." });
  check(`REPORTS: ${R.REPORT_DAY_MAX} reports in 24 hours are taken, and the next is refused naming the limit`,
        sent === R.REPORT_DAY_MAX && over.ok === false &&
        over.error === `Unable to Send. The limit is ${R.REPORT_DAY_MAX} reports in 24 hours. Try again tomorrow.`, JSON.stringify({ sent, over }));

  /* a merge */
  await signIn(RG, PW);
  const rg = await api("sendReport", { words: "Sent from the account that is merged away." });
  await signIn(SUPER, SUPER_PW);
  x = await api("adminMergePeople", { keep: RK, absorb: RG });
  L = await api("adminReports");
  const moved = (L.reports || []).find((r) => r.id === rg.id);
  check("REPORTS: a merge moves the absorbed account's report to the kept account, under the kept account's name",
        rg.ok === true && x.ok === true && !!moved && moved.username === RK && moved.name === shownName("Kim Fictional"),
        JSON.stringify({ merge: x.ok, e: x.error, moved }));

  /* THE BROWSER'S COPIES, read out of app.js, so a third copy cannot make these pass */
  const consts = { REPORT_MAX: String(R.REPORT_MAX), REPORT_DAY_MAX: String(R.REPORT_DAY_MAX), REPORT_RETAIN_DAYS: String(R.REPORT_RETAIN_DAYS),
                   REPORT_PAGE: String(R.REPORT_PAGE), REPORT_GAMES: JSON.stringify(R.REPORT_GAMES).replace(/,/g, ", "),
                   REPORT_STATUS: JSON.stringify(R.REPORT_STATUS).replace(/,/g, ", ") };
  const off = Object.entries(consts).filter(([k, v]) => constOf(k) !== v);
  check("REPORTS: the browser's six report constants are the server's", off.length === 0, JSON.stringify(off.map(([k, v]) => [k, constOf(k), v])));
  const fieldSrc = ["plainOnly", "reqPlainCap", "reportFieldsM"].map(grab2);
  check("REPORTS: the browser's field rule was found in app.js", fieldSrc.every(Boolean), "plainOnly, reqPlainCap or reportFieldsM moved");
  if (fieldSrc.every(Boolean)) {
    const load = (text) => new Function("REPORT_GAMES", "REPORT_MAX", text + "\nreturn reportFieldsM;")(R.REPORT_GAMES, R.REPORT_MAX);
    const fieldsM = load(fieldSrc.join("\n"));
    const corpus = [{}, null, { ref: "c-ab12cd", game: "compass", words: "ok" }, { ref: "  t-9z8y7x  ", game: "training" }, { ref: "<b>W-1</b>" },
      { ref: "C-ABCDEFGHJKMN" }, { ref: 12345 }, { ref: "ä-ÖÜ-ß" }, { game: "poker" }, { game: "" }, { game: null }, { game: "wtb" },
      { page: "#/home" }, { page: "javascript:alert(1)" }, { page: " #/x" }, { page: "#/" + "a".repeat(300) }, { qkey: "k".repeat(700) },
      { qtext: "<i>Q</i> & <b>R</b>" }, { qtext: "q".repeat(600) }, { words: "  two\nlines  " }, { words: "x".repeat(2100) },
      { words: "<script>alert(1)</script>hi" }, { words: 0 }, { words: false }];
    const diffs = corpus.filter((b) => JSON.stringify(fieldsM(b)) !== JSON.stringify(R.reportFields(b)));
    check(`REPORTS: the browser bounds a report's fields exactly as the server does, over ${corpus.length} cases`, diffs.length === 0,
          JSON.stringify(diffs.slice(0, 2).map((b) => [b, fieldsM(b), R.reportFields(b)])));
    const broken = fieldSrc.join("\n").replace("slice(0, 12)", "slice(0, 11)");
    check("REPORTS: …and a deliberately broken browser copy is caught",
          broken !== fieldSrc.join("\n") && corpus.some((b) => JSON.stringify(load(broken)(b)) !== JSON.stringify(R.reportFields(b))));
  }
  const qsrc = grab2("qrefId"), abc = constOf("QREF_ABC");
  check("REPORTS: the question ID function and its alphabet were found in app.js", !!qsrc && !!abc, "qrefId or QREF_ABC moved");
  if (qsrc && abc) {
    const A = JSON.parse(abc);
    check("REPORTS: the ID alphabet is 32 characters, none repeated, with no I, L, O or U to misread",
          A.length === 32 && new Set(A).size === 32 && !/[ILOU]/.test(A), A);
    const qrefId = new Function("QREF_ABC", qsrc + "\nreturn qrefId;")(A);
    /* every key the browser draws an ID from, for every question whose key is permanent: the Compass bank by its id (F
       for a Find That Building! question), and training by module, section and question — as app.js builds them */
    const keys = CP_BANK.questions.map((q) => [String(q.fmt || "").indexOf("building-") === 0 ? "F" : "C", q.id]);
    let training = 0;
    for (const id of ["compliance", "competencies", "phishing"]) for (const mod of GATED_CONTENT[id].modules) {
      for (const q of mod.quiz || []) { keys.push(["T", mod.id + ":quiz:" + q.id]); training++; }
      for (const sec of mod.sections || []) if (sec.kind === "mail") { keys.push(["T", mod.id + ":" + sec.id]); training++; }
    }
    for (const it of GATED_CONTENT["skills-guide"].items) if (it.mcq) { keys.push(["T", "skills-guide:" + it.id]); training++; }
    const ids = keys.map(([l, k]) => qrefId(l, k));
    const shape = /^[CFWT]-[0-9ABCDEFGHJKMNPQRSTVWXYZ]{6}$/;
    const dup = ids.filter((v, i) => ids.indexOf(v) !== i);
    console.log(`         ${ids.length} question IDs: ${CP_BANK.questions.length} in the Compass bank, ${training} in training`);
    check(`REPORTS: each of the ${ids.length} questions with a permanent key gets its own ID, in that shape`,
          ids.every((v) => shape.test(v)) && dup.length === 0, JSON.stringify({ bad: ids.filter((v) => !shape.test(v)).slice(0, 3), dup: dup.slice(0, 3) }));
    check("REPORTS: …and the same ID every time it is drawn", keys.every(([l, k], i) => qrefId(l, k) === ids[i]));
  }
}

/* ================================================================ SUGGEST-20OCT · SUGGEST AN UPDATE
   His message of 20 Oct 2026: "similar to the games, I want an ability for people to make suggerstions for updating the
   resoruces, when they click on the flag, they should be able to make a suggestion for a particular field, it should
   show them what the original field says". Report an Issue's twin for the Resource Finder: a member sends a suggestion
   under their own name, taken off the session, naming one field of one resource and what it said; a director or a super
   admin reads the list or closes one (his answer "Any resource editor"), and closing one is a Change History row; a
   merge moves a suggestion to the kept account. Sending pays points, as an issue report does (his answer "Points on
   sending"): once a suggestion, switched and priced in Recognition, held at nothing past a daily limit he sets, and
   closing one pays nothing more. The browser's copies — the constants, the field bounds and the field labels — are
   read out of app.js and held to the server's. Every account and resource here is fictional. */
{
  const S = await import(path.join(ROOT, "netlify/actions/suggestions.mjs"));
  const { shownName } = await import(path.join(ROOT, "netlify/lib/store.mjs"));
  const SP = "sug-sage@wisc.edu", SQ = "sug-rowan@wisc.edu", SD = "sug-drew@wisc.edu", SK = "sug-jules@wisc.edu", SG = "sug-wren@wisc.edu";
  const RES = "fictional-clinic";
  await signIn(SUPER, SUPER_PW);
  let x = await api("adminImportPeople", { csv: "Email,Name,Permission,Starting password\n" +
    [[SP, "Sage Fictional", "member"], [SQ, "Rowan Fictional", "member"], [SD, "Drew Fictional", "director"],
     [SK, "Jules Fictional", "member"], [SG, "Wren Fictional", "member"]].map((r) => r.concat(PW).join(",")).join("\n") + "\n", apply: true });
  check("SUGGEST: five fictional accounts arrive by upload, one of them a director", x.ok === true, JSON.stringify(x).slice(0, 200));
  /* CF-25, 21 November 2026: a suggestion can only name a resource the catalogue actually
     serves — absent, hidden or unapproved ids are refused — so the fictional clinic is put
     into the library the way the editor puts a record there: the real library file plus
     this one record, saved whole on the super admin's session above. */
  const realDoc = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/resources.json"), "utf8"));
  if (!realDoc.items.some((it) => it.id === RES)) realDoc.items.push({ id: RES, name: "Fictional Clinic", phone: "(608) 555-0199" });
  /* The odd-fields send below has its id bounded to "fictionalclinic" (punctuation stripped,
     never refused), and under CF-25 that bounded id must itself be a resource the catalogue
     serves — so the same clinic is seeded under that spelling too. */
  if (!realDoc.items.some((it) => it.id === "fictionalclinic")) realDoc.items.push({ id: "fictionalclinic", name: "Fictional Clinic", phone: "(608) 555-0199" });
  const libSave = await api("adminSaveResources", { resources: realDoc });
  check("SUGGEST: the fictional clinic is in the library the site serves", libSave.ok === true, JSON.stringify(libSave).slice(0, 200));

  /* sending */
  jar = "";
  x = await api("sendResourceSuggestion", { res: RES, field: "phone", words: "The number changed." });
  check("SUGGEST: signed out, a suggestion is refused", x.ok !== true, JSON.stringify(x).slice(0, 160));
  await signIn(SP, PW);
  const noRes = await api("sendResourceSuggestion", { field: "phone", words: "The number changed." });
  const noField = await api("sendResourceSuggestion", { res: RES, field: "colour", words: "The number changed." });
  const noWords = await api("sendResourceSuggestion", { res: RES, field: "phone", words: "   " });
  const tagsOnly = await api("sendResourceSuggestion", { res: RES, field: "phone", words: "<b></b>" });
  check("SUGGEST: no resource, a field the list does not name, or no words is refused in the house's words, and markup alone is no words",
        noRes.ok === false && noRes.error === "Unable to Send. Choose a resource." &&
        noField.ok === false && noField.error === "Unable to Send. Choose what to update." &&
        noWords.ok === false && noWords.error === "Unable to Send. Write your suggestion." &&
        tagsOnly.ok === false && tagsOnly.error === noWords.error, JSON.stringify({ noRes, noField, noWords, tagsOnly }));
  const KEY1 = "sug-key-0001", W1 = "The phone line moved to 608-555-0100.", WAS1 = "608-555-0199";
  const s1 = await api("sendResourceSuggestion", { res: RES, rname: "Fictional Clinic", field: "phone", was: WAS1, page: "#/find", words: W1, requestKey: KEY1 });
  check("SUGGEST: a member's suggestion is saved, naming the resource and the field",
        s1.ok === true && Number.isInteger(s1.id) && s1.id > 0 && s1.res === RES && s1.field === "phone", JSON.stringify(s1));
  const s1b = await api("sendResourceSuggestion", { res: RES, rname: "Fictional Clinic", field: "phone", was: WAS1, page: "#/find", words: W1, requestKey: KEY1 });
  check("SUGGEST: a second press of Send Suggestion is the same suggestion, not a second one", s1b.ok === true && s1b.id === s1.id, JSON.stringify(s1b));
  const s2 = await api("sendResourceSuggestion", { res: "fictional clinic!<>", rname: "<i>R</i>", field: "other", was: "Dropped for Something Else.",
                                                   page: "javascript:alert(1)", words: "Add the evening hours." });
  check("SUGGEST: odd fields are bounded, never refused", s2.ok === true && Number.isInteger(s2.id) && s2.id !== s1.id && s2.res === "fictionalclinic",
        JSON.stringify(s2));

  /* who may read and close */
  x = await api("adminSuggestions");
  const setAsMember = await api("adminSetSuggestion", { id: s1.id, status: "done" });
  check("SUGGEST: a member can neither read the list nor close a suggestion: both say the page is for directors, in the Mock's words",
        x.ok === false && x.error === "This page is for directors." && setAsMember.ok === false && setAsMember.error === "This page is for directors.",
        JSON.stringify({ x, setAsMember }).slice(0, 240));

  /* the list — a director's, since his answer of 20 Oct 2026 "Any resource editor" */
  await signIn(SD, PW);
  let L = await api("adminSuggestions");
  const row1 = (L.suggestions || []).find((r) => r.id === s1.id), row2 = (L.suggestions || []).find((r) => r.id === s2.id);
  check("SUGGEST: a director reads the suggestion as it was sent: the member's name, the resource, the field, what it said and the words",
        L.ok === true && L.page === S.SUGGEST_PAGE && !!row1 && row1.username === SP && row1.name === shownName("Sage Fictional") &&
        row1.res === RES && row1.rname === "Fictional Clinic" && row1.field === "phone" && row1.was === WAS1 && row1.page === "#/find" &&
        row1.words === W1 && row1.status === "open" && row1.status_by === "" && row1.by_name === "" && row1.status_at === null &&
        typeof row1.at === "string", JSON.stringify(row1));
  check("SUGGEST: …and the odd fields arrived bounded: no page, nothing kept as what Something Else said, and the name without markup",
        !!row2 && row2.field === "other" && row2.was === "" && row2.page === "" && row2.rname === "R", JSON.stringify(row2));
  check("SUGGEST: one press made one row", (L.suggestions || []).filter((r) => r.words === W1).length === 1);
  check("SUGGEST: the open count is the list's own",
        L.open === (L.suggestions || []).filter((r) => r.status === "open").length, JSON.stringify({ open: L.open }));

  /* closing */
  x = await api("adminSetSuggestion", { id: s1.id, status: "fixed" });
  const gone = await api("adminSetSuggestion", { id: 99999999, status: "done" });
  check("SUGGEST: a status is Done, Dismissed or Open, and a suggestion that does not exist says so",
        x.ok === false && x.error === "Unable to Save. Choose Done, Dismissed or Open." &&
        gone.ok === false && gone.error === "Unable to Save. That suggestion no longer exists.", JSON.stringify({ x, gone }));
  x = await api("adminSetSuggestion", { id: s1.id, status: "done" });
  check("SUGGEST: a director's Mark Done records who and when, and the reply carries no log internals",
        x.ok === true && !!x.suggestion && x.suggestion.status === "done" && x.suggestion.status_by === SD &&
        typeof x.suggestion.status_at === "string" && !("_log" in x), JSON.stringify(x));
  L = await api("adminSuggestions");
  const done1 = (L.suggestions || []).find((r) => r.id === s1.id);
  check("SUGGEST: …and the list names who marked it, under the roster's name, after the open ones",
        !!done1 && done1.by_name === shownName("Drew Fictional") &&
        (L.suggestions || []).findIndex((r) => r.status !== "open") > (L.suggestions || []).findIndex((r) => r.id === s2.id), JSON.stringify(done1));
  await signIn(SUPER, SUPER_PW);
  const ed = await api("adminEdits", { what: "adminSetSuggestion", limit: 50 });
  const er = (ed.edits || [])[0];
  check("SUGGEST: closing a suggestion is one Change History row, labelled in words and naming the suggestion",
        ed.ok === true && (ed.edits || []).length === 1 && !!er && er.label === "A resource suggestion's status" && er.target === String(s1.id) && er.actor === SD,
        JSON.stringify(er).slice(0, 300));
  const es = await api("adminEdits", { what: "sendResourceSuggestion", limit: 50 });
  check("SUGGEST: sending a suggestion is not a change to the site, so Change History has no row for it",
        es.ok === true && (es.edits || []).length === 0, JSON.stringify(es.edits || []).slice(0, 200));
  x = await api("adminSetSuggestion", { id: s1.id, status: "open" });
  check("SUGGEST: a super admin may close one too, and Reopen clears who closed it and when",
        x.ok === true && x.suggestion.status === "open" && x.suggestion.status_by === "" && x.suggestion.status_at === null, JSON.stringify(x));

  /* the limit */
  await signIn(SQ, PW);
  let sent = 0;
  for (let i = 0; i < S.SUGGEST_DAY_MAX; i++) if ((await api("sendResourceSuggestion", { res: RES, field: "hours", words: `Fictional suggestion ${i + 1}.` })).ok === true) sent++;
  const over = await api("sendResourceSuggestion", { res: RES, field: "hours", words: "One too many." });
  check(`SUGGEST: ${S.SUGGEST_DAY_MAX} suggestions in 24 hours are taken, and the next is refused naming the limit`,
        sent === S.SUGGEST_DAY_MAX && over.ok === false &&
        over.error === `Unable to Send. The limit is ${S.SUGGEST_DAY_MAX} suggestions in 24 hours. Try again tomorrow.`, JSON.stringify({ sent, over }));

  /* a merge */
  await signIn(SG, PW);
  const sg = await api("sendResourceSuggestion", { res: RES, field: "email", words: "Sent from the account that is merged away." });
  await signIn(SUPER, SUPER_PW);
  x = await api("adminMergePeople", { keep: SK, absorb: SG });
  L = await api("adminSuggestions");
  const moved = (L.suggestions || []).find((r) => r.id === sg.id);
  check("SUGGEST: a merge moves the absorbed account's suggestion to the kept account, under the kept account's name",
        sg.ok === true && x.ok === true && !!moved && moved.username === SK && moved.name === shownName("Jules Fictional"),
        JSON.stringify({ merge: x.ok, e: x.error, moved }));

  /* POINTS ON SENDING — his answer of 20 Oct 2026, as an issue report is paid when it is sent; two fresh accounts so no
     earlier send counts against them */
  const SA = "sug-ash@wisc.edu", SB = "sug-blair@wisc.edu";
  await signIn(SUPER, SUPER_PW);
  await api("adminSetRewardFeatures", { preset: "everything" });
  x = await api("adminImportPeople", { csv: "Email,Name,Permission,Starting password\n" +
    [[SA, "Ash Fictional", "member"], [SB, "Blair Fictional", "member"]].map((r) => r.concat(PW).join(",")).join("\n") + "\n", apply: true });
  const rsS = await api("adminRewardSettings");
  check("SUGGEST: two more fictional members arrive by upload, and sending a suggestion pays 500 points and 10 coins with no daily limit, switched on",
        x.ok === true && rsS.ok === true && JSON.stringify(rsS.defaults.suggestSent) === JSON.stringify({ points: 500, coins: 10, limitDay: 0 }) &&
        rsS.settings.suggestSent.on === true && rsS.settings.suggestSent.limitDay === 0, JSON.stringify([x.ok, rsS.defaults && rsS.defaults.suggestSent, rsS.settings && rsS.settings.suggestSent]));
  await signIn(SA, PW);
  const a0 = (await api("myRewards")).wallet;
  const KEYP = "sug-pts-0001", WP = "Open until nine on Fridays.";
  const p1 = await api("sendResourceSuggestion", { res: RES, rname: "Fictional Clinic", field: "hours", words: WP, requestKey: KEYP });
  check("SUGGEST: a suggestion pays when it is sent, and the reply names the reward and the resource",
        p1.ok === true && !!p1.reward && p1.reward.source === "suggest-sent" && p1.reward.points === 500 && p1.reward.coins === 10 &&
        p1.reward.reason === "Resource suggestion sent: Fictional Clinic" && p1.rewardWhy === null, JSON.stringify(p1));
  const p1b = await api("sendResourceSuggestion", { res: RES, rname: "Fictional Clinic", field: "hours", words: WP, requestKey: KEYP });
  const p2 = await api("sendResourceSuggestion", { res: RES, field: "other", words: "Add the evening hours." });
  check("SUGGEST: a second suggestion pays again — no limit to start — and one sent without the resource's name names its ID",
        p2.ok === true && !!p2.reward && p2.reward.points === 500 && p2.reward.reason === "Resource suggestion sent: " + RES, JSON.stringify(p2));
  let mS = await api("myRewards");
  check("SUGGEST: the wallet holds the two suggestions once each — a second press of Send Suggestion paid nothing more",
        p1b.ok === true && p1b.id === p1.id && mS.wallet.points === a0.points + 1000 && mS.wallet.coins === a0.coins + 20 &&
        (mS.history || []).filter((h) => h.source === "suggest-sent").length === 2 && mS.used.suggestSent === 2,
        JSON.stringify({ a0, w: mS.wallet, used: mS.used }));
  await signIn(SD, PW);
  const pd = await api("adminSetSuggestion", { id: p1.id, status: "done" });
  await signIn(SA, PW);
  const mS2 = await api("myRewards");
  check("SUGGEST: a director's Mark Done pays the sender nothing more", pd.ok === true && !("paid" in pd) && !("reward" in pd) &&
        mS2.wallet.points === mS.wallet.points && mS2.wallet.coins === mS.wallet.coins, JSON.stringify({ pd, w: mS2.wallet }));
  await signIn(SUPER, SUPER_PW);
  const esP = await api("adminEdits", { what: "sendResourceSuggestion", limit: 50 });
  check("SUGGEST: sending a suggestion and its reward are still not a change to the site", esP.ok === true && (esP.edits || []).length === 0,
        JSON.stringify(esP.edits || []).slice(0, 200));
  x = await api("adminSetRewardFeatures", { on: { suggestSent: false } });
  await signIn(SB, PW);
  const q0 = await api("sendResourceSuggestion", { res: RES, field: "email", words: "Sent while the reward is switched off." });
  mS = await api("myRewards");
  check("SUGGEST: with the reward switched off, a suggestion is still taken, pays nothing and records nothing",
        x.ok === true && q0.ok === true && q0.reward === null && q0.rewardWhy === null && !(mS.history || []).some((h) => h.source === "suggest-sent"),
        JSON.stringify({ q0, h: (mS.history || []).length }));
  await signIn(SUPER, SUPER_PW);
  await api("adminSetRewardFeatures", { on: { suggestSent: true } });
  x = await api("adminSetRewardSettings", { settings: { suggestSent: { limitDay: 1 } } });
  check("SUGGEST: a super admin sets a daily limit of one on suggestions", x.ok === true && x.settings.suggestSent.limitDay === 1, JSON.stringify(x.settings && x.settings.suggestSent));
  await signIn(SB, PW);
  const q1 = await api("sendResourceSuggestion", { res: RES, field: "email", words: "The first suggestion today." });
  const q2 = await api("sendResourceSuggestion", { res: RES, field: "email", words: "The second suggestion today." });
  mS = await api("myRewards");
  const heldS = (mS.history || []).find((h) => h.source === "suggest-sent" && h.points === 0);
  check("SUGGEST: inside the limit a suggestion pays; past it the suggestion is taken, held at nothing, and the reply says why",
        q1.ok === true && !!q1.reward && q1.reward.points === 500 && q2.ok === true && q2.reward === null &&
        !!q2.rewardWhy && q2.rewardWhy.why === "suggest-limit" && q2.rewardWhy.n === 1 && mS.used.suggestSent === 1 &&
        !!heldS && heldS.coins === 0 && heldS.reason === "Resource suggestion sent (daily reward limit reached)", JSON.stringify({ q1, q2, used: mS.used, heldS }));
  await signIn(SUPER, SUPER_PW);
  x = await api("adminSetRewardSettings", { settings: { suggestSent: { limitDay: "" } } });
  check("SUGGEST: an empty box puts the suggestion limit back to none", x.ok === true && x.settings.suggestSent.limitDay === 0, JSON.stringify(x.settings && x.settings.suggestSent));

  /* THE BROWSER'S COPIES, read out of app.js, so a third copy cannot make these pass */
  const flat = (v) => (v == null ? null : v.replace(/\s+/g, " "));
  const consts = { SUGGEST_MAX: String(S.SUGGEST_MAX), SUGGEST_WAS_MAX: String(S.SUGGEST_WAS_MAX), SUGGEST_DAY_MAX: String(S.SUGGEST_DAY_MAX),
                   SUGGEST_RETAIN_DAYS: String(S.SUGGEST_RETAIN_DAYS), SUGGEST_PAGE: String(S.SUGGEST_PAGE),
                   SUGGEST_FIELDS: JSON.stringify(S.SUGGEST_FIELDS).replace(/,/g, ", "), SUGGEST_STATUS: JSON.stringify(S.SUGGEST_STATUS).replace(/,/g, ", ") };
  const off = Object.entries(consts).filter(([k, v]) => flat(constOf(k)) !== v);
  check("SUGGEST: the browser's seven suggestion constants are the server's", off.length === 0, JSON.stringify(off.map(([k, v]) => [k, constOf(k), v])));
  const fieldSrc = ["plainOnly", "reqPlainCap", "suggestionFieldsM"].map(grab2);
  check("SUGGEST: the browser's field rule was found in app.js", fieldSrc.every(Boolean), "plainOnly, reqPlainCap or suggestionFieldsM moved");
  if (fieldSrc.every(Boolean)) {
    const load = (text) => new Function("SUGGEST_FIELDS", "SUGGEST_MAX", "SUGGEST_WAS_MAX", text + "\nreturn suggestionFieldsM;")(S.SUGGEST_FIELDS, S.SUGGEST_MAX, S.SUGGEST_WAS_MAX);
    const fieldsM = load(fieldSrc.join("\n"));
    const corpus = [{}, null, { res: RES, field: "phone", words: "ok" }, { res: "a b<c>/d" }, { res: "r".repeat(200) }, { res: 12345 }, { res: "ä-ÖÜ-ß" },
      { field: "phone" }, { field: "other", was: "kept?" }, { field: "colour", was: "x" }, { field: null }, { field: "constructor" }, { field: "actUrl", was: "https://x.example" },
      { was: "<b>w</b>" }, { field: "long", was: "w".repeat(2100) }, { rname: "<i>R</i> & co" }, { rname: "r".repeat(300) },
      { page: "#/find" }, { page: "javascript:alert(1)" }, { page: " #/x" }, { page: "#/" + "a".repeat(300) },
      { words: "  two\nlines  " }, { words: "x".repeat(2100) }, { words: "<script>alert(1)</script>hi" }, { words: 0 }, { words: false }];
    const diffs = corpus.filter((b) => JSON.stringify(fieldsM(b)) !== JSON.stringify(S.suggestionFields(b)));
    check(`SUGGEST: the browser bounds a suggestion's fields exactly as the server does, over ${corpus.length} cases`, diffs.length === 0,
          JSON.stringify(diffs.slice(0, 2).map((b) => [b, fieldsM(b), S.suggestionFields(b)])));
    const broken = fieldSrc.join("\n").replace("slice(0, 120)", "slice(0, 119)");
    check("SUGGEST: …and a deliberately broken browser copy is caught",
          broken !== fieldSrc.join("\n") && corpus.some((b) => JSON.stringify(load(broken)(b)) !== JSON.stringify(S.suggestionFields(b))));
  }
  const labelSrc = grab2("sugFieldLabel");
  check("SUGGEST: the form's field labels were found in app.js", !!labelSrc, "sugFieldLabel moved");
  if (labelSrc) {
    const label = new Function("edt", labelSrc + "\nreturn sugFieldLabel;")((k, d) => d);
    const labels = S.SUGGEST_FIELDS.map(label);
    check(`SUGGEST: each of the server's ${S.SUGGEST_FIELDS.length} fields has its own label in the form`,
          labels.every((l, i) => !!l && l !== S.SUGGEST_FIELDS[i]) && new Set(labels).size === labels.length, JSON.stringify(labels));
  }
}

/* ================================================================ REPORT-POINTS · POINTS FOR A REPORT
   His answer of 8 Oct 2026: "uncapped points when it is sent, and more points when a super admin marks it fixed, don't be
   stingy on the points". Sending pays at once, every report, with no limit to start; Mark Fixed pays the report's sender
   once a report, however often it is reopened and fixed; Dismissed pays nothing more, and nothing is taken back. The
   sender's reward never comes back to the super admin as their own. Each reward is a switch and its amounts in
   Recognition, and a daily limit he sets holds a report's reward at nothing. Every account here is fictional. */
{
  const RW = await import(path.join(ROOT, "netlify/lib/rewards.mjs"));
  const { shownName } = await import(path.join(ROOT, "netlify/lib/store.mjs"));
  const RS = "rpt-sam@wisc.edu", RT = "rpt-toni@wisc.edu";
  await signIn(SUPER, SUPER_PW);
  await api("adminSetRewardFeatures", { preset: "everything" });
  let x = await api("adminImportPeople", { csv: "Email,Name,Permission,Starting password\n" +
    [[RS, "Sam Fictional", "member"], [RT, "Toni Fictional", "member"]].map((r) => r.concat(PW).join(",")).join("\n") + "\n", apply: true });
  check("REPORT-POINTS: two fictional members arrive by upload", x.ok === true, JSON.stringify(x).slice(0, 200));
  const rs = await api("adminRewardSettings");
  const st0 = (rs.settings || {});
  check("REPORT-POINTS: sending pays 500 points and 10 coins with no daily limit, being fixed 1000 and 25, and both are switched on",
        rs.ok === true && JSON.stringify(rs.defaults.reportSent) === JSON.stringify({ points: 500, coins: 10, limitDay: 0 }) &&
        JSON.stringify(rs.defaults.reportFixed) === JSON.stringify({ points: 1000, coins: 25 }) &&
        st0.reportSent.on === true && st0.reportFixed.on === true && st0.reportSent.limitDay === 0, JSON.stringify([rs.defaults, st0.reportSent, st0.reportFixed]).slice(0, 400));

  /* ONE COPY OF EACH LIST: every switch the server knows is drawn once in Recognition, and the earning wizard sets every
     reward that has amounts — read out of app.js, so a key added to one half and not the other fails here */
  const grp = /var RWA_GROUPS = \[([\s\S]*?)\n  \];/.exec(appSrc);
  const drawn = grp ? [...grp[1].matchAll(/\["\w+", \[([^\]]*)\]\]/g)].flatMap((m) => [...m[1].matchAll(/"(\w+)"/g)].map((k) => k[1])) : [];
  check("REPORT-POINTS: every switch the server knows is drawn once in Recognition, the two report rewards among them",
        drawn.length === RW.FEATURE_KEYS.length && RW.FEATURE_KEYS.every((k) => drawn.filter((d) => d === k).length === 1) && drawn.includes("reportSent") && drawn.includes("reportFixed"),
        JSON.stringify({ drawn, keys: RW.FEATURE_KEYS }));
  const rwz = /var RWZ_SOURCES = (\[[^\]]*\]);/.exec(appSrc);
  const rwzKeys = rwz ? JSON.parse(rwz[1]) : [];
  check("REPORT-POINTS: the earning wizard sets every reward that has amounts, and only those",
        JSON.stringify([...rwzKeys].sort()) === JSON.stringify(Object.keys(RW.REWARD_DEFAULTS).sort()), JSON.stringify({ rwzKeys, defaults: Object.keys(RW.REWARD_DEFAULTS) }));

  /* sending */
  await signIn(RS, PW);
  const w0 = (await api("myRewards")).wallet;
  const KEY = "rpt-pts-0001", WS = "The map pin sits on the wrong building.";
  const s1 = await api("sendReport", { ref: "C-ABCDEF", game: "compass", words: WS, requestKey: KEY });
  check("REPORT-POINTS: a report pays when it is sent, and the reply names the reward and its question ID",
        s1.ok === true && !!s1.reward && s1.reward.source === "report-sent" && s1.reward.points === 500 && s1.reward.coins === 10 &&
        s1.reward.reason === "Issue report sent: C-ABCDEF" && s1.rewardWhy === null, JSON.stringify(s1));
  const s1b = await api("sendReport", { ref: "C-ABCDEF", game: "compass", words: WS, requestKey: KEY });
  const s2 = await api("sendReport", { words: "The privacy link in the footer opens a blank page." });
  check("REPORT-POINTS: a second report pays again — no limit to start — and one without an ID says so plainly",
        s2.ok === true && !!s2.reward && s2.reward.points === 500 && s2.reward.reason === "Issue report sent", JSON.stringify(s2));
  let m = await api("myRewards");
  const sentRows = (m.history || []).filter((h) => h.source === "report-sent");
  check("REPORT-POINTS: the wallet holds the two reports once each — a second press of Send Report paid nothing more",
        s1b.ok === true && s1b.id === s1.id && m.wallet.points === w0.points + 1000 && m.wallet.coins === w0.coins + 20 &&
        sentRows.length === 2 && m.used.reportSent === 2, JSON.stringify({ w0, w: m.wallet, n: sentRows.length, used: m.used }));

  /* fixing */
  await signIn(SUPER, SUPER_PW);
  const sw0 = (await api("myRewards")).wallet;
  x = await api("adminSetReport", { id: s1.id, status: "fixed" });
  const sw1 = (await api("myRewards")).wallet;
  check("REPORT-POINTS: Mark Fixed pays the report's sender and names them, never as the super admin's own reward",
        x.ok === true && !!x.paid && x.paid.points === 1000 && x.paid.coins === 25 && x.paid.name === shownName("Sam Fictional") &&
        !("reward" in x) && !("rewards" in x) && !("rewardWhy" in x) && sw1.points === sw0.points && sw1.coins === sw0.coins,
        JSON.stringify({ x, sw0, sw1 }));
  const reopened = await api("adminSetReport", { id: s1.id, status: "open" });
  const again = await api("adminSetReport", { id: s1.id, status: "fixed" });
  check("REPORT-POINTS: reopened and fixed again, it pays nothing more", reopened.ok === true && again.ok === true && again.paid === null, JSON.stringify(again));
  const dis = await api("adminSetReport", { id: s2.id, status: "dismissed" });
  check("REPORT-POINTS: Dismiss pays nothing", dis.ok === true && dis.paid === null, JSON.stringify(dis));
  await signIn(RS, PW);
  m = await api("myRewards");
  const fixedRows = (m.history || []).filter((h) => h.source === "report-fixed");
  check("REPORT-POINTS: the sender's wallet holds the fix once, and nothing paid for sending was taken back",
        m.wallet.points === w0.points + 2000 && m.wallet.coins === w0.coins + 45 && fixedRows.length === 1 &&
        fixedRows[0].reason === "Issue report fixed: C-ABCDEF" && fixedRows[0].points === 1000 &&
        (m.history || []).filter((h) => h.source === "report-sent").length === 2, JSON.stringify({ w: m.wallet, fixedRows }));
  await signIn(SUPER, SUPER_PW);
  const es = await api("adminEdits", { what: "sendReport", limit: 50 });
  check("REPORT-POINTS: sending a report and its reward are still not a change to the site", es.ok === true && (es.edits || []).length === 0,
        JSON.stringify(es.edits || []).slice(0, 200));

  /* the switches, and a daily limit he sets */
  x = await api("adminSetRewardFeatures", { on: { reportSent: false } });
  await signIn(RT, PW);
  const t0 = await api("sendReport", { words: "Sent while the reward is switched off." });
  m = await api("myRewards");
  check("REPORT-POINTS: with the sending reward switched off, a report is still taken, pays nothing and records nothing",
        x.ok === true && t0.ok === true && t0.reward === null && t0.rewardWhy === null && !(m.history || []).some((h) => h.source === "report-sent"),
        JSON.stringify({ t0, h: (m.history || []).length }));
  await signIn(SUPER, SUPER_PW);
  await api("adminSetRewardFeatures", { on: { reportSent: true } });
  x = await api("adminSetRewardSettings", { settings: { reportSent: { limitDay: 1 } } });
  check("REPORT-POINTS: a super admin sets a daily limit of one on sending", x.ok === true && x.settings.reportSent.limitDay === 1, JSON.stringify(x.settings && x.settings.reportSent));
  await signIn(RT, PW);
  const t1 = await api("sendReport", { words: "The first report today." });
  const t2 = await api("sendReport", { words: "The second report today." });
  m = await api("myRewards");
  const heldRow = (m.history || []).find((h) => h.source === "report-sent" && h.points === 0);
  check("REPORT-POINTS: inside the limit a report pays; past it the report is taken, held at nothing, and the reply says why",
        t1.ok === true && !!t1.reward && t1.reward.points === 500 && t2.ok === true && t2.reward === null &&
        !!t2.rewardWhy && t2.rewardWhy.why === "report-limit" && t2.rewardWhy.n === 1 && m.used.reportSent === 1 &&
        !!heldRow && heldRow.coins === 0 && heldRow.reason === "Issue report sent (daily reward limit reached)", JSON.stringify({ t1, t2, used: m.used, heldRow }));
  await signIn(SUPER, SUPER_PW);
  await api("adminSetRewardFeatures", { on: { reportFixed: false } });
  const off = await api("adminSetReport", { id: t1.id, status: "fixed" });
  await api("adminSetRewardFeatures", { on: { reportFixed: true } });
  const held = await api("adminSetReport", { id: t2.id, status: "fixed" });
  check("REPORT-POINTS: with the fix reward switched off, Mark Fixed pays nothing; switched on, a report whose sending was held is still paid when fixed",
        off.ok === true && off.paid === null && held.ok === true && !!held.paid && held.paid.points === 1000 && held.paid.name === shownName("Toni Fictional"),
        JSON.stringify({ off, held }));
  x = await api("adminSetRewardSettings", { settings: { reportSent: { limitDay: "" } } });
  check("REPORT-POINTS: an empty box puts the limit back to none", x.ok === true && x.settings.reportSent.limitDay === 0, JSON.stringify(x.settings && x.settings.reportSent));
}

/* ================================================================ the pay-back, against its own Postgres, in process
   His answer of 7 Oct 2026, "Pay them once": event acts the old once-a-day limit recorded at nothing, and Badger Compass
   answers the old twenty-a-day allowance stopped, each paid once and dated the day it was earned. The new code writes
   neither kind of row, so the rig cannot make them. This section runs the real handler against a Postgres of its own in
   this process (BSI_LOCAL_DB is set at the top of this file) with rows written the way the old code wrote them — and the
   ones that must NOT be paid beside them: a reopen of an event already paid, an event paid on a later day, an account no
   longer active, an answer whose resource and skill was paid that day, a repeat, a Second Look. */
{
  /* A POSTGRES OF ITS OWN, never the rig's folder: in memory, whatever the shell carries */
  delete process.env.BSI_LOCAL_DB_PATH;
  const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
  const { sql: dbq } = await imp("netlify/lib/db.mjs");
  const { kvSet, kvGet } = await imp("netlify/lib/store.mjs");
  const { rewardsRoutes } = await imp("netlify/actions/rewards.mjs");
  const { CP_BANK } = await imp("netlify/lib/builtin-compass.mjs");
  const backpay = (apply) => rewardsRoutes.adminRewardsBackpay.run({ body: { apply }, session: { u: "bp-super@wisc.edu", a: true } });
  const PA = "bp-a@wisc.edu", PB = "bp-b@wisc.edu", PGONE = "bp-gone@wisc.edu";
  for (const [who, active] of [[PA, true], [PB, true], [PGONE, false], ["bp-super@wisc.edu", true]]) {
    await dbq`INSERT INTO people (username, name, tier, active, must_change) VALUES (${who}, ${"Bp Fictional"}, 'member', ${active}, FALSE)`;
  }
  await kvSet("reward_settings", { features: { preset: "everything", on: { resourceQuiz: true, resourceBoard: true } } });
  const D1 = "2026-10-05", D2 = "2026-10-06", D3 = "2026-10-07";
  const oldEv = (who, src, ev, day, paid, hour) => dbq`
    INSERT INTO rewards (username, source, ref, dkey, points, coins, reason, earned_on, at)
    VALUES (${who}, ${src}, ${ev}, ${`${src}:${who}:${ev}` + (paid ? "" : ":unpaid")},
            ${paid ? (src === "event-signup" ? 10 : 5) : 0}, ${paid ? (src === "event-signup" ? 5 : 2) : 0},
            ${"written the old way"}, ${day}::date, ${`${day}T${hour}:00:00Z`}::timestamptz)`;
  await oldEv(PA, "event-details", "bp-e1", D1, true, 15);    // A is paid for e1 …
  await oldEv(PA, "event-details", "bp-e2", D1, false, 16);   // … so e2 that day was recorded at nothing: PAID BACK
  await oldEv(PA, "event-details", "bp-e1", D1, false, 17);   // e1 opened again that day: a reopen, nothing owed
  await oldEv(PB, "event-signup", "bp-e3", D2, false, 16);    // PAID BACK
  await oldEv(PB, "event-signup", "bp-e4", D2, false, 17);    // stopped on D2 …
  await oldEv(PB, "event-signup", "bp-e4", D3, true, 15);     // … and paid on D3: nothing owed
  await oldEv(PGONE, "event-details", "bp-e5", D1, false, 16); // an account no longer active: nothing
  const Q = CP_BANK.questions, pk = (q) => q.pairs.map((p) => p[0] + ":" + p[1]);
  const q1 = Q.find((q) => q.level === "medium" && q.pairs.length === 1 && Q.some((o) => o !== q && pk(o).includes(pk(q)[0])));
  const q2 = q1 && Q.find((o) => o !== q1 && pk(o).includes(pk(q1)[0]));
  const q3 = q1 && Q.find((o) => o.level === "easy" && !pk(o).some((p) => pk(q1).includes(p)) && !pk(o).some((p) => pk(q2).includes(p)));
  check("pay-back: the bank has two questions sharing a resource and skill, and a third apart", !!(q1 && q2 && q3), JSON.stringify([q1 && q1.id, q2 && q2.id, q3 && q3.id]));
  const att = (who, aid, q, day, hour, why, ok, earned, retry = false) => dbq`
    INSERT INTO compass_attempts (player, aid, qid, scn, rids, obj, level, earned, max_pts, ok, why, retry, at)
    VALUES (${who}, ${aid}, ${q.id}, ${q.scn || q.id}, ${q.rids}::text[], ${q.obj}, ${q.level}, ${earned}, ${Math.max(earned, 10)}, ${ok}, ${why}, ${retry},
            ${`${day}T${hour}:00:00Z`}::timestamptz)`;
  await att(PA, "bp-aid-0001", q1, D1, 18, "cap", true, 20);        // PAID BACK: 20 points, 1 + 2 coins
  await att(PA, "bp-aid-0002", q2, D1, 19, "cap", true, 20);        // its pair was paid back a moment ago: nothing
  await att(PA, "bp-aid-0003", q3, D1, 20, "cap", false, 0);        // PAID BACK: no marks, the answer's coin
  await att(PB, "bp-aid-0004", q1, D2, 18, "cap", true, 20);        // its pair was paid at the time that day: nothing
  await dbq`INSERT INTO compass_pairs (username, day, pair, aid) SELECT ${PB}::text, ${D2}::date, p, 'bp-aid-0099' FROM unnest(${pk(q1)}::text[]) AS p`;
  await att(PA, "bp-aid-0005", q3, D2, 18, "repeat", true, 10);     // a repeat: the guard, nothing
  await att(PA, "bp-aid-0006", q1, D2, 19, "cap", true, 20, true);  // a Second Look: practice, nothing
  await att(PGONE, "bp-aid-0007", q1, D1, 18, "cap", true, 20);     // an account no longer active: nothing
  const tally = async () => (await dbq`SELECT COUNT(*)::int AS n FROM rewards`)[0].n;
  const before = await tally();
  const pv = await backpay(false);
  check("pay-back counts what is waiting — 2 event opens and 2 Compass answers, 2 people, 35 points and 11 coins — and writes nothing",
        pv.ok === true && pv.applied === false && pv.events === 2 && pv.compass === 2 && pv.people === 2 && pv.points === 35 && pv.coins === 11 && (await tally()) === before,
        JSON.stringify(pv));
  const ap = await backpay(true);
  const row = async (dkey) => (await dbq`SELECT points, coins, to_char(earned_on, 'YYYY-MM-DD') AS day, reason, board, source FROM rewards WHERE dkey = ${dkey}`)[0] || null;
  const e2 = await row(`event-details:${PA}:bp-e2`), e3 = await row(`event-signup:${PB}:bp-e3`);
  const c1 = await row(`compass:${PA}:bp-aid-0001`), c3 = await row(`compass:${PA}:bp-aid-0003`);
  check("the press pays the same, and each payment is dated the day it was earned",
        ap.ok === true && ap.applied === true && ap.events === 2 && ap.compass === 2 && ap.points === 35 && ap.coins === 11 &&
        !!e2 && e2.points === 5 && e2.coins === 2 && e2.day === D1 && e2.reason === "Event details opened (paid back)" &&
        !!e3 && e3.points === 10 && e3.coins === 5 && e3.day === D2 && e3.reason === "Signup link opened (paid back)",
        JSON.stringify({ ap, e2, e3 }));
  check("a stopped Compass answer is paid its marks and coins on the Compass board, dated its day",
        !!c1 && c1.points === 20 && c1.coins === 3 && c1.day === D1 && c1.board === "compass" && /\(paid back\)$/.test(c1.reason) &&
        !!c3 && c3.points === 0 && c3.coins === 1 && c3.day === D1, JSON.stringify({ c1, c3 }));
  const nothing = [await row(`compass:${PA}:bp-aid-0002`), await row(`compass:${PB}:bp-aid-0004`), await row(`compass:${PA}:bp-aid-0005`),
                   await row(`compass:${PA}:bp-aid-0006`), await row(`compass:${PGONE}:bp-aid-0007`), await row(`event-details:${PGONE}:bp-e5`)];
  const e1rows = (await dbq`SELECT COUNT(*)::int AS n FROM rewards WHERE dkey = ${`event-details:${PA}:bp-e1`}`)[0].n;
  const e4paid = (await dbq`SELECT points FROM rewards WHERE dkey = ${`event-signup:${PB}:bp-e4`}`).map((x) => x.points);
  check("nothing is paid for a reopen, an event paid later, a pair paid that day, a repeat, a Second Look, or an inactive account",
        nothing.every((x) => x === null) && e1rows === 1 && JSON.stringify(e4paid) === "[10]", JSON.stringify({ nothing, e1rows, e4paid }));
  const marked = await dbq`SELECT aid, paid, points, coins FROM compass_attempts WHERE player = ${PA} AND aid IN ('bp-aid-0001', 'bp-aid-0003') ORDER BY aid`;
  const claimedPairs = (await dbq`SELECT COUNT(*)::int AS n FROM compass_pairs WHERE username = ${PA} AND day = ${D1}::date`)[0].n;
  check("each answer paid back is marked paid and claims its pairs for its day",
        marked.length === 2 && marked.every((m) => m.paid === true) && marked[0].points === 20 && marked[1].coins === 1 && claimedPairs === pk(q1).length + pk(q3).length,
        JSON.stringify({ marked, claimedPairs }));
  /* ONE PRESS, EVER (REWARDS-7OCT round 5): the press that pays is recorded, and after it a press is refused. Badger Compass
     still records an answer its own daily allowance stops, so without the record a second press would pay those — here,
     one that arrives after the press. */
  const canon = (o) => JSON.stringify(Object.keys(o || {}).sort().map((k) => [k, o[k]]));
  const rec = await kvGet("rewards_backpay", null);
  check("the press is recorded: the day, who pressed it, and what it paid — the same record the reply carries",
        !!rec && rec.day === CHI() && rec.by === "bp-super@wisc.edu" && rec.events === 2 && rec.compass === 2 && rec.people === 2 && rec.points === 35 && rec.coins === 11 &&
        canon(rec) === canon(ap.done), JSON.stringify({ rec, done: ap.done }));
  await att(PB, "bp-aid-0008", q3, D3, 18, "cap", true, 10);   // stopped by an allowance, after the press
  const afterOne = await tally();
  const again = await backpay(true), look = await backpay(false);
  check("a second press is refused and pays nothing — the answer stopped since included",
        again.ok === false && again.error === "Unable to Pay. Rewards were already paid back." && (await tally()) === afterOne && (await row(`compass:${PB}:bp-aid-0008`)) === null,
        JSON.stringify(again));
  check("…and the count says it was paid back, with nothing waiting",
        look.ok === true && look.applied === false && look.events === 0 && look.compass === 0 && !!look.done && canon(look.done) === canon(rec), JSON.stringify(look));
  /* A STORED perWeek IS NEVER A LIMIT — the live record still held one on both goal rewards on 7 Oct 2026 — and the weekly
     limit he can set is limitWeek, none to start */
  const { rewardGoal, rewardEvent, eventBackpay, rewardSettings } = await imp("netlify/lib/rewards.mjs");
  await kvSet("reward_settings", { features: { preset: "everything" }, goalProgress: { perWeek: 1 }, goalComplete: { perWeek: 1 } });
  const g1 = await rewardGoal(PA, { id: "bp-g1", title: "Limits goal A" }, { note: "Wrote the whole first chapter.", from: 0, to: 100, complete: true });
  const g2 = await rewardGoal(PA, { id: "bp-g2", title: "Limits goal B" }, { note: "Wrote the whole second chapter.", from: 0, to: 100, complete: true });
  const lw = (await rewardSettings()).goalProgress.limitWeek;
  check("a stored perWeek is not read as a limit: two goals' progress and completion in one week all pay",
        g1.rows.length === 2 && g2.rows.length === 2 && g2.why === "" && lw === 0, JSON.stringify({ g1, g2, lw }));
  /* A LIMIT HE SETS holds the act at nothing under its `:held` key, which no pay-back reads */
  await kvSet("reward_settings", { features: { preset: "everything" }, eventDetails: { limitDay: 1 } });
  const ev8 = await rewardEvent(PA, "bp-e8", "details"), ev9 = await rewardEvent(PA, "bp-e9", "details");
  const held = await row(`event-details:${PA}:bp-e9:held`);
  const ebp = await eventBackpay({ apply: false });
  check("an act a limit stops is held at nothing under its :held key, and no pay-back counts it",
        !!ev8.row && ev8.row.points === 5 && ev9.why === "limit" && ev9.n === 1 && !!held && held.points === 0 && held.coins === 0 &&
        held.reason === "Event details opened (daily reward limit reached)" && ebp.acts === 0, JSON.stringify({ ev8, ev9, held, ebp }));
}

/* ================================================================ REPORTS-7OCT · TWELVE MONTHS, in process
   A closed report is deleted twelve months after it was closed, by the list's own read, so the screen never shows a row
   the Privacy Notice says is gone; an open report is kept however old. The rig cannot backdate a row, so the rows are
   written here, into the same Postgres of its own as the pay-back above. */
{
  const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
  const { sql: dbq } = await imp("netlify/lib/db.mjs");
  const R = await imp("netlify/actions/reports.mjs");
  const WHO = "rpt-old@wisc.edu", DAY = 86400000;
  await dbq`INSERT INTO people (username, name, tier, active, must_change) VALUES (${WHO}, ${"Old Fictional"}, 'member', TRUE, FALSE)`;
  const add = async (status, closedDaysAgo, sentDaysAgo, words) => Number((await dbq`
    INSERT INTO issue_reports (username, words, status, status_by, status_at, at)
    VALUES (${WHO}, ${words}, ${status}, ${status === "open" ? "" : WHO},
            ${closedDaysAgo == null ? null : new Date(Date.now() - closedDaysAgo * DAY).toISOString()}::timestamptz,
            ${new Date(Date.now() - sentDaysAgo * DAY).toISOString()}::timestamptz)
    RETURNING id`)[0].id);
  const old = await add("fixed", R.REPORT_RETAIN_DAYS + 35, 500, "Fixed more than a year ago.");
  const recent = await add("dismissed", 100, 120, "Dismissed this year.");
  const ancient = await add("open", null, 500, "Still open after more than a year.");
  const L = await R.reportRoutes.adminReports.run({ body: {}, session: { u: "bp-super@wisc.edu", t: "super" } });
  const listed = (L.reports || []).map((r) => r.id);
  const left = (await dbq`SELECT id FROM issue_reports WHERE username = ${WHO} ORDER BY id`).map((r) => Number(r.id));
  check("REPORTS: the list deletes a report closed more than twelve months ago, and keeps one closed this year and one open for longer",
        L.ok === true && !listed.includes(old) && listed.includes(recent) && listed.includes(ancient) &&
        JSON.stringify(left) === JSON.stringify([recent, ancient]), JSON.stringify({ old, recent, ancient, listed, left }));
  check("REPORTS: …and lists the open report first, with an open count of one",
        L.open === 1 && listed[0] === ancient, JSON.stringify({ open: L.open, listed }));
}

/* ================================================================ S4-BUNDLE · F19 — THE TWO PSG SAVE POINTS WARN
   A peer support group's time lives in two records: the weekly row, and the roster's
   free-text slot. The mismatch was already computed on every director payload and printed
   at the foot of the Weekly Meetings list; now both edits that can cause it say so on
   their own reply, by name. A warning only — every save below stands exactly as written.
   Friday is used because no seeded group meets then. */
{
  const F19U = "f19-fictional@wisc.edu";
  /* Through the roster upload, like every other person this suite makes over HTTP: an
     in-process insert lands in the suite's own database, not the server's. */
  const impF19 = await api("adminImportPeople", { csv: "Email,Name,Permission,Starting password,PSG slot\n" + F19U + ",Fay Fictional,member," + PW + ",\"F 4:00\"\n", apply: true });
  check("F19: the fictional person is on the roster with her Friday slot",
        impF19.ok === true && impF19.imported >= 1, JSON.stringify(impF19).slice(0, 160));
  const grp = { id: "wk-f19", kind: "psg", team: "ws", dir: "F19 Group", day: "Friday", start: "16:00", end: "17:00", where: "Fictional Room 9" };
  const mine = (r) => ((r && r.psgUnresolved) || []).filter((u) => u.username === F19U);
  const w1 = await api("adminSaveWeeklyMeeting", { meeting: grp });
  check("F19: a group saved at the time the roster says carries no warning for that person",
        w1.ok === true && mine(w1).length === 0, JSON.stringify(w1.psgUnresolved || []));
  const w2 = await api("adminSaveWeeklyMeeting", { meeting: { ...grp, start: "17:00" } });
  check("F19: moving the group an hour later warns on the save's own reply, naming the slot it stranded",
        w2.ok === true && mine(w2).length === 1 && mine(w2)[0].typed === "F 4:00", JSON.stringify(w2.psgUnresolved || []));
  const w3 = await api("adminSaveWeeklyMeeting", { meeting: { id: "wk-f19-mtg", kind: "meeting", team: "ws", dir: "F19 Meeting", day: "Friday", start: "17:00", end: "18:00", where: "Fictional Room 9" } });
  check("F19: an ordinary meeting's save carries no PSG warning at all",
        w3.ok === true && !("psgUnresolved" in (w3 || {})), JSON.stringify(Object.keys(w3 || {})));
  const p1 = await api("adminSavePerson", { username: F19U, fields: { psgSlot: "SA 9:00" } });
  check("F19: a slot typed to match no group warns on the person save's reply — and the save stands",
        p1.ok === true && (p1.psgUnresolved || []).length === 1 && p1.psgUnresolved[0].typed === "SA 9:00",
        JSON.stringify(p1).slice(0, 200));
  const p2 = await api("adminSavePerson", { username: F19U, fields: { pronouns: "she/her" } });
  check("F19: a save that does not touch the slot stays silent, though the slot still matches nothing",
        p2.ok === true && !("psgUnresolved" in (p2 || {})), JSON.stringify(p2).slice(0, 200));
  const p3 = await api("adminSavePerson", { username: F19U, fields: { psgSlot: "F 5:00" } });
  check("F19: a slot retyped to the group's new time warns about nothing",
        p3.ok === true && !("psgUnresolved" in (p3 || {})), JSON.stringify(p3).slice(0, 200));
}

console.log(`\n${pass} passed, ${fail} failed\n`);
