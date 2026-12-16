#!/usr/bin/env node
/* ops/suite_reporting.mjs — ONE POPULATION PER NAME (C-12, approved by Nicholas on
 * 13 November 2026), in-process on an in-memory database, through the same routes the
 * site calls. The audit (REPORTING-ACCURACY.md) proved four things about Connect's
 * reporting; this suite pins the fixes:
 *
 *   1 · R-1 — opening Goals Progress rewrote past-due goals to Not Complete, so the
 *       page's figures changed because the page was opened. Now: two reads change no
 *       stored state and agree with each other, the read still REPORTS the past-grace
 *       goal as Not Complete, and the stored transition lands on the next goal WRITE —
 *       exactly once (a second write does not re-stamp it).
 *   2 · R-2 — Goals Progress and the Goals export enrol the same roster and report the
 *       same state for the same goal. (The counts still differ — current goals on the
 *       screen, every unremoved goal in the file — and each surface now says so in
 *       words; that labelling is copy, walked by the render gate, not asserted here.)
 *   3 · R-3 — "Due in 7 days" no longer counts a goal that is already overdue.
 *   4 · R-5/R-6 — a flagged test account is in no reporting denominator: not the Goals
 *       Progress roster, not the export's people, not the training matrix's rows or a
 *       requirement's assigned count, not the training CSV.
 *   5 · C31's data contract — the matrix's `items` still carry the optional items,
 *       flagged, with their own counts (the assignments review needs them), while a
 *       person's totals leave them out; the Records tile now filters `!x.optional`
 *       itself, in app.js, over exactly this reply.
 *
 *   node ops/suite_reporting.mjs
 * Prints "N passed, M failed" — the stdout is the result. Opens no network connection.
 * Every person here is fictional and at example.org.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_reporting: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nReporting: one population per name — in-process, no network\n${"=".repeat(70)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { goalRoutes, GOAL_LEVELS } = await imp("netlify/actions/goals.mjs");
const { trainingRoutes } = await imp("netlify/actions/training.mjs");
const { chiDay, addDays } = await imp("netlify/lib/rewards.mjs");

const SU = "rp-super@example.org", DR = "rp-director@example.org", MEM = "rp-member@example.org",
      TESS = "rp-test@example.org", INA = "rp-inactive@example.org";
for (const [u, n, t, act] of [[SU, "Sue Fictional", "super", true], [DR, "Dee Fictional", "director", true],
                              [MEM, "Mel Fictional", "member", true], [TESS, "Tess Fictional", "member", true],
                              [INA, "Ina Fictional", "member", false]]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${n}, ${t}, ${act}, FALSE)`;
}
/* The member and the test account both land in a goal level, so goals are on for each; the
   test account's profile carries the flag AM7-2 sets — profile.test — and nothing else
   about it differs, which is what makes the exclusions below mean something. */
await sql`UPDATE people SET profile = ${JSON.stringify({ memberType: "Staff" })}::jsonb WHERE username = ${MEM}`;
await sql`UPDATE people SET profile = ${JSON.stringify({ memberType: "Staff", test: true })}::jsonb WHERE username = ${TESS}`;
await sql`UPDATE people SET profile = ${JSON.stringify({ memberType: "Staff" })}::jsonb WHERE username = ${INA}`;
const sS = { u: SU, t: "super", a: true };
const sD = { u: DR, t: "director", a: true };
const sM = { u: MEM, t: "member", a: false };
const callG = (a, body = {}, s = sS) => goalRoutes[a].run({ body: { action: a, ...body }, session: s });
const callT = (a, body = {}, s = sS) => trainingRoutes[a].run({ body: { action: a, ...body }, session: s });
const today = chiDay();
const ago = (n) => addDays(today, -n), inDays = (n) => addDays(today, n);

head("Setup · goals on, five goals for the member, one for the test account");
const on = await callG("adminSetGoalsSettings", { visible: true, levels: GOAL_LEVELS });
check("goals switched on", on.ok === true, J(on));
const made = await callG("adminAddGoals", { rows: [
  { username: MEM, title: "Future", due: today },
  { username: MEM, title: "Due soon", due: today },
  { username: MEM, title: "Inside grace", due: today },
  { username: MEM, title: "Past grace", due: today },
  { username: MEM, title: "Finished", due: today },
  { username: TESS, title: "Test goal", due: today },
] }, sD);
check("six goals added, due today", made.ok === true, J(made));
const ids = Object.fromEntries((await sql`SELECT id, title FROM goals ORDER BY title`).map((r) => [r.title, r.id]));
const doneFirst = await callG("saveGoalUpdate", { goalId: ids["Finished"], complete: true }, sM);
check("the member completes Finished while everything is still current", doneFirst.ok === true, J(doneFirst));
/* The deadlines move by hand, as suite_goals moves them: the add refuses a past date, and
   the fixture needs goals on both sides of the grace line before any read happens. */
await sql`UPDATE goals SET due = ${inDays(20)}::date WHERE id = ${ids["Future"]}`;
await sql`UPDATE goals SET due = ${inDays(5)}::date WHERE id = ${ids["Due soon"]}`;
await sql`UPDATE goals SET due = ${ago(2)}::date WHERE id = ${ids["Inside grace"]}`;
await sql`UPDATE goals SET due = ${ago(10)}::date WHERE id = ${ids["Past grace"]}`;
await sql`UPDATE goals SET due = ${inDays(5)}::date WHERE id = ${ids["Test goal"]}`;
const snap = async () => (await sql`SELECT id, state, closed_at FROM goals ORDER BY id`)
  .map((r) => `${r.id}:${r.state}:${r.closed_at || ""}`).join("|");
const before = await snap();
check("before any read, Past grace is still stored active — nothing has closed it",
  (await sql`SELECT state FROM goals WHERE id = ${ids["Past grace"]}`)[0].state === "active");

head("1 · R-1 — reading Goals Progress changes nothing stored");
const p1 = await callG("adminGoalsProgress", {}, sD);
const p2 = await callG("adminGoalsProgress", {}, sD);
check("both reads answer", p1.ok === true && p2.ok === true, J(p1));
check("the two reads agree, figure for figure",
  JSON.stringify(p1.totals) === JSON.stringify(p2.totals), `${J(p1.totals)} vs ${J(p2.totals)}`);
check("the stored goals are exactly as they were before the reads", (await snap()) === before);
const memRow = (p1.people || []).find((r) => r.username === MEM) || {};
check("the read still REPORTS Past grace as Not Complete (the rule's state, unstored)",
  memRow.notComplete === 1 && p1.totals.notComplete === 1, J(p1.totals));
check("the member's current goals are the three still open — Future, Due soon, Inside grace",
  memRow.n === 3 && p1.totals.goals === 3, J(memRow));
const mine = await callG("myGoals", {}, sM);
const cur = ((mine.goals || {}).cur || []).map((g) => g.title).sort();
const past = ((mine.goals || {}).past || []).map((g) => `${g.title}:${g.state}`).sort();
check("myGoals shows the same three as current", JSON.stringify(cur) === JSON.stringify(["Due soon", "Future", "Inside grace"]), J(cur));
check("…and Past grace in Past, as Not Complete, beside Finished as Complete",
  JSON.stringify(past) === JSON.stringify(["Finished:complete", "Past grace:notcomplete"]), J(past));
check("even the member's own read stored nothing", (await snap()) === before);

head("2 · R-2 — the export enrols the same people and reports the same states");
const ex = await callG("adminGoalsExport", {}, sD);
check("the export answers", ex.ok === true, J(ex));
const progNames = (p1.people || []).map((r) => r.username).sort();
const exNames = (ex.people || []).map((r) => r.username).sort();
check("the export's people are the screen's people, name for name",
  JSON.stringify(exNames) === JSON.stringify(progNames), `${J(exNames)} vs ${J(progNames)}`);
const exMem = (ex.people || []).find((r) => r.username === MEM) || { goals: [] };
const exStates = Object.fromEntries(exMem.goals.map((g) => [g.title, g.state]));
check("the export carries all five of the member's goals (its wider count is its stated purpose)",
  exMem.goals.length === 5, J(exStates));
check("…with the same reported state the screen gives each shared goal",
  exStates["Future"] === "active" && exStates["Inside grace"] === "active" &&
  exStates["Past grace"] === "notcomplete" && exStates["Finished"] === "complete", J(exStates));
check("the export — an act with a log row of its own — still closed no goal", (await snap()) === before);

head("3 · R-3 — Due in 7 days excludes the overdue");
check("the tile counts only Due soon: not Inside grace (overdue), not Future (20 days out)",
  p1.totals.soon === 1 && memRow.soon === 1, `totals ${J(p1.totals)} row ${J({ soon: memRow.soon })}`);

head("4 · Test accounts move no denominator (R-5, R-6)");
check("the Goals Progress roster is the super admin, the director and the member — no test account, no inactive member",
  p1.totals.roster === 3 && !progNames.includes(TESS) && !progNames.includes(INA), J(p1.totals));
check("the test account's own Due-soon goal reaches no total",
  p1.totals.goals === 3 && p1.totals.soon === 1, J(p1.totals));

const req = await callT("adminAddRequirement", { title: "Reporting Requirement", assign: { everyone: true }, announce: false });
check("an everyone-assigned requirement is created", req.ok === true && !!req.id, J(req));
const mx0 = await callT("adminTrainingMatrix", {}, sS);
check("the matrix answers", mx0.ok === true, J(mx0 && mx0.error));
const mxNames = (mx0.rows || []).map((r) => r.username);
check("the matrix rows hold no test account and no inactive member",
  !mxNames.includes(TESS) && !mxNames.includes(INA) && mxNames.includes(MEM), J(mxNames));
const item = (mx0.items || []).find((x) => x.id === req.id) || {};
check("the requirement's assigned count is 3 — super admin, director, member; the test account is not a denominator",
  item.assigned === 3, J(item));
const memBase = ((mx0.rows || []).find((r) => r.username === MEM) || {}).assigned;
const marked = await callT("adminMarkTraining", { username: MEM, requirementId: req.id, done: true }, sD);
check("a director marks the member done", marked.ok === true, J(marked));
const mx1 = await callT("adminTrainingMatrix", {}, sS);
const item1 = (mx1.items || []).find((x) => x.id === req.id) || {};
check("the fraction moves for the member alone: 1 of 3, denominator unmoved by the test account",
  item1.assigned === 3 && item1.done === 1, J(item1));
const csv = await callT("adminTrainingCsv", {}, sS);
check("the training CSV answers", csv.ok === true, J(csv && csv.error));
check("the CSV carries the member's row and no row for the test account",
  String(csv.csv || "").includes(MEM) && !String(csv.csv || "").includes(TESS));
check("the CSV's people count is the matrix's row count — one population, two surfaces",
  csv.people === (mx1.rows || []).length, `${csv.people} vs ${(mx1.rows || []).length}`);

head("5 · C31's contract — items carry the optionals, flagged, with their own counts");
const opt = await callT("adminAddRequirement", { title: "Reporting Optional", assign: { everyone: true }, announce: false });
check("an optional-to-be requirement is created", opt.ok === true && !!opt.id, J(opt));
const planSave = await callT("adminSaveTrainingPlan", { plan: { [opt.id]: { assign: { everyone: true }, optional: true } } });
check("…and marked optional in the plan", planSave.ok === true, J(planSave));
const mx2 = await callT("adminTrainingMatrix", {}, sS);
const optItem = (mx2.items || []).find((x) => x.id === opt.id) || {};
check("the optional requirement is in items, flagged optional, with its own assigned count",
  optItem.optional === true && optItem.assigned === 3, J(optItem));
const memMx2 = (mx2.rows || []).find((r) => r.username === MEM) || {};
check("…while the member's assigned total is exactly what it was before the optional existed",
  memMx2.assigned === memBase, `${memBase} -> ${memMx2.assigned}`);

head("1 again · the stored transition lands on the next write, exactly once");
const bump = await callG("saveGoalUpdate", { goalId: ids["Future"], pct: 30, body: "Moving." }, sM);
check("the member's update lands", bump.ok === true, J(bump));
const closed1 = (await sql`SELECT state, closed_at FROM goals WHERE id = ${ids["Past grace"]}`)[0];
check("the write closed Past grace, once, in storage",
  closed1.state === "notcomplete" && !!closed1.closed_at, J(closed1));
const bump2 = await callG("saveGoalUpdate", { goalId: ids["Future"], pct: 40, body: "Moving again." }, sM);
check("a second update lands", bump2.ok === true, J(bump2));
const closed2 = (await sql`SELECT state, closed_at FROM goals WHERE id = ${ids["Past grace"]}`)[0];
check("…and did not re-stamp it: the close happened exactly once",
  closed2.state === "notcomplete" && String(closed2.closed_at) === String(closed1.closed_at),
  `${closed1.closed_at} vs ${closed2.closed_at}`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
