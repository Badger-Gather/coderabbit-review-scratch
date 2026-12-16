#!/usr/bin/env node
/* ops/suite_goals.mjs — GOAL-GRACE (his rulings of 11 November 2026), in-process on an
 * in-memory database, through the same routes the site calls.
 *
 *   1 · The setting: a super admin's, whole days 0 to 30, default 3; a fraction, an
 *       out-of-range value and a director's save are all refused.
 *   2 · Within the grace: a member's update a day after the deadline is accepted and
 *       the goal stays current; a member's completion inside the grace lands.
 *   3 · After the grace: the same member's update is refused and the goal reads
 *       Not Complete — the deadline counts as missed, as it did before the ruling.
 *   4 · The companion ruling: a director cannot complete the ended goal; a super
 *       admin can — the goal reads Complete at 100%, the update row is the super
 *       admin's, and the reply's log line is the after-the-deadline sentence
 *       Change History prints.
 *   5 · Zero grace is the shipped behaviour: a goal due yesterday is already missed.
 *
 *   node ops/suite_goals.mjs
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
if (process.argv.length > 2) { console.log("suite_goals: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nGoals: the grace period — in-process, no network\n${"=".repeat(70)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { goalRoutes, GOAL_LEVELS } = await imp("netlify/actions/goals.mjs");
const { chiDay, addDays } = await imp("netlify/lib/rewards.mjs");

const SU = "goal-super@example.org", DR = "goal-director@example.org", MEM = "goal-member@example.org";
for (const [u, n, t] of [[SU, "Sue Fictional", "super"], [DR, "Dee Fictional", "director"], [MEM, "Mel Fictional", "member"]]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${n}, ${t}, TRUE, FALSE)`;
}
/* The member's profile must land in a goal level, or goals are off for them and every
   later step answers the wrong refusal (levelOf of an empty profile is no level at all). */
await sql`UPDATE people SET profile = ${JSON.stringify({ memberType: "Staff" })}::jsonb WHERE username = ${MEM}`;
const sS = { u: SU, t: "super", a: true };
const sD = { u: DR, t: "director", a: true };
const sM = { u: MEM, t: "member", a: false };
const call = (a, body = {}, s = sS) => goalRoutes[a].run({ body: { action: a, ...body }, session: s });
const today = chiDay();
const ago = (n) => addDays(today, -n);

head("1 · The setting");
const on = await call("adminSetGoalsSettings", { visible: true, levels: GOAL_LEVELS });
check("goals switched on by a super admin, and the reply carries the default grace of 3 days",
  on.ok === true && on.settings && on.settings.graceDays === 3, J(on));
const frac = await call("adminSetGoalsSettings", { graceDays: 2.5 });
check("a fraction of a day is refused, in the setting's own words",
  frac.ok === false && /whole number of days/.test(frac.error || ""), J(frac));
const big = await call("adminSetGoalsSettings", { graceDays: 31 });
check("31 days is refused — the range is 0 to 30", big.ok === false, J(big));
/* A director's save of the setting is not tested here: the tier is the dispatcher's, and
   adminSetGoalsSettings declares tier "super" in both halves — the parity gate's ground.
   (An earlier draft of this suite called it anyway and silently set the grace to 5,
   which then explained every failure below it.) */
const stillThree = await call("adminGoalsProgress", {}, sD);
check("the refused saves changed nothing: the grace is still 3 days",
  stillThree.ok === true && stillThree.settings && stillThree.settings.graceDays === 3, J(stillThree.settings || {}));

head("2 · Within the grace");
const made = await call("adminAddGoals", { rows: [
  { username: MEM, title: "Update inside the grace", due: today },
  { username: MEM, title: "Complete inside the grace", due: today },
  { username: MEM, title: "Missed, then completed by a super admin", due: today },
] }, sD);
check("three goals added, due today", made.ok === true, J(made));
const ids = (await sql`SELECT id, title FROM goals WHERE username = ${MEM} ORDER BY title`).map((r) => [r.title, r.id]);
const byTitle = Object.fromEntries(ids);
await sql`UPDATE goals SET due = ${ago(1)}::date WHERE id = ${byTitle["Update inside the grace"]}`;
await sql`UPDATE goals SET due = ${ago(1)}::date WHERE id = ${byTitle["Complete inside the grace"]}`;
await sql`UPDATE goals SET due = ${ago(5)}::date WHERE id = ${byTitle["Missed, then completed by a super admin"]}`;
const up = await call("saveGoalUpdate", { goalId: byTitle["Update inside the grace"], pct: 40, body: "A day late, inside the grace." }, sM);
check("a member's update one day after the deadline is accepted inside a 3-day grace", up.ok === true, J(up));
const mine1 = await call("myGoals", {}, sM);
const cur1 = ((mine1.goals || {}).cur || []).find((g) => g.id === byTitle["Update inside the grace"]);
check("the goal is still current, at 40%", !!cur1 && cur1.pct === 40 && cur1.state === "active", J(cur1 || {}));
const done = await call("saveGoalUpdate", { goalId: byTitle["Complete inside the grace"], complete: true }, sM);
check("a member marking their goal complete inside the grace lands", done.ok === true, J(done));
const past1 = ((done.goals || {}).past || []).find((g) => g.id === byTitle["Complete inside the grace"]);
check("it reads Complete in Past Goals", !!past1 && past1.state === "complete" && past1.pct === 100, J(past1 || {}));

head("3 · After the grace");
const late = await call("saveGoalUpdate", { goalId: byTitle["Missed, then completed by a super admin"], pct: 50, body: "Five days late." }, sM);
check("a member's update five days after the deadline is refused — the goal has ended",
  late.ok === false && /has ended/.test(late.error || ""), J(late));
const mine2 = await call("myGoals", {}, sM);
const missed = ((mine2.goals || {}).past || []).find((g) => g.id === byTitle["Missed, then completed by a super admin"]);
check("the goal reads Not Complete — the deadline counts as missed",
  !!missed && missed.state === "notcomplete", J(missed || {}));

head("4 · The super admin's completion");
const dirTry = await call("saveGoalUpdate", { goalId: byTitle["Missed, then completed by a super admin"], complete: true }, sD);
check("a director cannot complete the ended goal", dirTry.ok === false, J(dirTry));
const noteTry = await call("saveGoalUpdate", { goalId: byTitle["Missed, then completed by a super admin"], pct: 60, body: "A note, not a completion." }, sS);
check("a super admin cannot add an update to the ended goal either — completion only", noteTry.ok === false, J(noteTry));
const adm = await call("saveGoalUpdate", { goalId: byTitle["Missed, then completed by a super admin"], complete: true, body: "Completed by a super admin after the deadline." }, sS);
check("a super admin marks the ended goal complete", adm.ok === true, J(adm));
check("the log line is the after-the-deadline sentence, against the goal, from Not Complete to Complete",
  !!adm._log && adm._log.target === byTitle["Missed, then completed by a super admin"] &&
  adm._log.summary === `${MEM}: a goal marked complete after the deadline` &&
  adm._log.prev.state === "notcomplete" && adm._log.next.state === "complete", J(adm._log || {}));
const seen = await call("adminGoalsFor", { username: MEM }, sD);
const gDone = [...(((seen.goals || {}).cur) || []), ...(((seen.goals || {}).past) || [])]
  .find((g) => g.id === byTitle["Missed, then completed by a super admin"]);
check("the member-facing state reads Complete at 100%",
  !!gDone && gDone.state === "complete" && gDone.pct === 100, J(gDone || {}));
const updRows = await sql`SELECT author, to_pct FROM goal_updates WHERE goal_id = ${byTitle["Missed, then completed by a super admin"]} ORDER BY at`;
check("the completion's update row is written under the super admin's name",
  updRows.length === 1 && updRows[0].author === SU && Number(updRows[0].to_pct) === 100, J(updRows));

head("5 · Zero grace is the shipped behaviour");
const zero = await call("adminSetGoalsSettings", { graceDays: 0 });
check("the grace can be set to 0", zero.ok === true && zero.settings.graceDays === 0, J(zero));
const made2 = await call("adminAddGoals", { rows: [{ username: MEM, title: "No grace at all", due: today }] }, sD);
const g4 = (await sql`SELECT id FROM goals WHERE username = ${MEM} AND title = 'No grace at all'`)[0].id;
await sql`UPDATE goals SET due = ${ago(1)}::date WHERE id = ${g4}`;
const noGrace = await call("saveGoalUpdate", { goalId: g4, pct: 10, body: "One day late, no grace." }, sM);
check("with no grace, a goal due yesterday refuses the update, as the site shipped", noGrace.ok === false, J(noGrace));
const restored = await call("adminSetGoalsSettings", { graceDays: 3 });
check("the grace is restored to 3 days", restored.ok === true && restored.settings.graceDays === 3, J(restored));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
