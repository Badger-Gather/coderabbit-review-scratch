#!/usr/bin/env node
/* ops/suite_reminders.mjs — member email reminders (CONNECT-NOTIFICATION-SETTINGS parts 3, 4 and 5), in-process
 * on an in-memory database, through the same routes the site calls.
 *
 *   1 · Off queues nothing; a member saving their choices queues nothing; a kind switched off queues nothing.
 *   2 · The sweep: one prompt per member per kind per configured interval — never two in an interval, again
 *       once it has passed, and a member who opted out is never prompted.
 *   3 · What a prompt says: the member's own goals or missing profile details and the link to the work; never
 *       another member's facts. The module imports nothing from Badger SPILL.
 *   4 · The sender: none of these to an account that is not directors@ at version 2 or later, nor while the
 *       switch is off; directors@ at version 2 takes them, from directors@, with no open-count picture, and a
 *       sent one's body is blanked.
 *   5 · A failure: retried the way a hiring email is, then shown on the screen, then Try Again.
 *   6 · A waiting prompt that stopped being true is taken out before it is handed over: the goal completed,
 *       the profile no longer shown, the member opted out since, the kind switched off since.
 *   7 · The Email pane's counts, list and log are the same with these emails as without.
 *   8 · Settings and choices refusals, in words.
 *   9 · The member's event choice: an explicit opt-out stops a confirmation and a reminder through the one
 *       funnel every volunteer email passes; no stored choice changes nothing (suite_volunteer.mjs, which
 *       stores no choices anywhere, is the standing proof of that half and must stay green).
 *  10 · The Mock is the server: the shared pure functions agree to the value, one script through both halves
 *       gives the same replies and the same queued prompts, and a broken Mock is caught.
 *  11 · The sweep's stamp (CONNECT-HARDENING, 9 December 2026): the state row is rewritten only when the
 *       next-due moment it names has changed. Off, in production's shape, a sweep runs and writes nothing;
 *       on, a due prompt queues as before and the stamp advances, and a second sweep at the same moment —
 *       which computes the same next due — writes nothing.
 *
 *   node ops/suite_reminders.mjs
 * Prints "N passed, M failed" — the stdout is the result. Opens no network connection and sends nothing. Every
 * person here is fictional and at example.org.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
process.env.MAIL_TRANSPORT_KEY = "suite-rem-in-process";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_reminders: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nEmail reminders — in-process, no network\n${"=".repeat(70)}`);

const { sql, trackWrites } = await imp("netlify/lib/db.mjs");
const RA = await imp("netlify/actions/reminders.mjs");
const { mailRoutes } = await imp("netlify/actions/mail.mjs");
const { VOL_MAX_TRIES } = await imp("netlify/actions/volunteer.mjs");
const { VOL_SENDER, VOL_FROM_NAME, volInstant, volLocal, volAddDays } = await imp("netlify/lib/volcore.mjs");
const { kvDel, shownName } = await imp("netlify/lib/store.mjs");
const { MAIL_TZ } = await imp("netlify/lib/mailtpl.mjs");
const { levelOf } = await imp("netlify/actions/training.mjs");
const { GOAL_LEVELS } = await imp("netlify/actions/goals.mjs");

const DAY = 86400000;
const SU = "rem-super@example.org", G1 = "rem-goals@example.org", P1 = "rem-profile@example.org",
      O1 = "rem-optout@example.org", E1 = "rem-events@example.org";
for (const [u, n, t] of [[SU, "Sam Fictional", "super"], [G1, "Gail Fictional", "member"], [P1, "Pat Fictional", "member"],
                         [O1, "Ola Fictional", "member"], [E1, "Eli Fictional", "member"]]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${n}, ${t}, TRUE, FALSE)`;
}
/* The super admin's own profile is complete, so the sweep has nothing to prompt them about. Eli's is too:
   his part in this suite is the event choice in section 9, not a prompt. */
await sql`UPDATE people SET profile = ${JSON.stringify({ bio: "Fictional bio." })}::jsonb WHERE username = ${SU}`;
await sql`UPDATE people SET profile = ${JSON.stringify({ bio: "Fictional bio." })}::jsonb WHERE username = ${E1}`;
const sS = { u: SU, t: "super", a: true };
const sess = (u) => ({ u, t: u === SU ? "super" : "member", a: u === SU });
const admin = (a, body = {}, s = sS) => RA.reminderRoutes[a].run({ body: { action: a, ...body }, session: s });
const mine = (a, body, u) => RA.reminderRoutes[a].run({ body: { action: a, ...body }, session: sess(u) });
const rows = () => sql`SELECT * FROM mail_outbox WHERE left(kind, 4) = 'rem_' ORDER BY created_at, id`;
const rowsFor = async (u, kind) => (await rows()).filter((r) => r.username === u && (!kind || r.kind === kind));
const ALL3 = { goals: true, events: true, profile: true };
async function saveSettings(over) {
  const cur = (await admin("adminReminders")).settings;
  return admin("adminSaveReminders", { on: cur.on, categories: cur.categories, goalDays: cur.goalDays, profileDays: cur.profileDays,
    ...over, expectedVersion: cur.version });
}
const door = (op, extra = {}) => mailRoutes.mailTransport.run({ body: { key: process.env.MAIL_TRANSPORT_KEY, op, ...extra } });
const DIRECTORS = { account: VOL_SENDER, version: 2 };
const t0 = Date.now();
/* Goals are on for the three members named, and for nobody else; the profile detail P1 is asked about is
   Biography. The stored requirement below still names the retired Public Email field beside it: the settings
   read filters it out, so it prompts nobody — the email choice is never a missing detail. */
await sql`INSERT INTO kv (key, value) VALUES ('goals_settings', ${JSON.stringify({ visible: true, levels: [], add: [G1, O1], drop: [] })}::jsonb)
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
await sql`INSERT INTO kv (key, value) VALUES ('public_profile_settings', ${JSON.stringify({ required: ["bio", "contact"], version: 1 })}::jsonb)
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
/* Gail's goal: set forty days ago, due in thirty, never updated. Ola has the same and will opt out of everything. */
const startedDay = volLocal(new Date(t0 - 40 * DAY).toISOString()).date, dueDay = volAddDays(volLocal(new Date(t0).toISOString()).date, 30);
/* Beta's last update below is a timestamp 20 x 24 hours before t0, and the prompt renders that
 * timestamp's local day. That day is NOT always startedDay + 20 calendar days: when a
 * daylight-saving change falls inside the 40 days, the two disagree by a day (autumn 2026: the
 * check expected November 9 where the prompt, correctly, said November 8). Expect the
 * timestamp's own day. */
const betaDay = volLocal(new Date(t0 - 20 * DAY).toISOString()).date;
for (const [id, u] of [["g-rem-g1", G1], ["g-rem-o1", O1]]) {
  await sql`INSERT INTO goals (id, username, title, info, dir, due, started, set_by, pct, state, created_at)
    VALUES (${id}, ${u}, 'Fictional Goal Alpha', '', '', ${dueDay}::date, ${startedDay}::date, 'Director Fictional', 10, 'active',
            ${new Date(t0 - 40 * DAY).toISOString()}::timestamptz)`;
}
/* Gail's second goal: set thirty days ago and updated by her twenty days ago. The prompt lists both goals,
   the one she has left longest first; her latest activity is still forty days old, so her first prompt
   falls due at t0 exactly as it did with one goal. */
await sql`INSERT INTO goals (id, username, title, info, dir, due, started, set_by, pct, state, created_at)
  VALUES ('g-rem-g1b', ${G1}, 'Fictional Goal Beta', '', '', ${dueDay}::date, ${volAddDays(startedDay, 10)}::date, 'Director Fictional', 40, 'active',
          ${new Date(t0 - 30 * DAY).toISOString()}::timestamptz)`;
await sql`INSERT INTO goal_updates (goal_id, author, from_pct, to_pct, body, at)
  VALUES ('g-rem-g1b', ${G1}, 10, 40, 'Fictional progress.', ${new Date(t0 - 20 * DAY).toISOString()}::timestamptz)`;

/* ---------------------------------------------------------------- 1 */
head("1 · Off, and a member's save, queue nothing");
const first = await admin("adminReminders");
check("starts off, every kind ticked, both intervals at 14 days, nothing saved",
  first.ok && first.settings.on === false && J(first.settings.categories) === J(ALL3) &&
  first.settings.goalDays === 14 && first.settings.profileDays === 14 && first.settings.version === 0, J(first));
let r = await mine("saveMyReminderSettings", { expectedVersion: 0, events: false, goals: false, profile: false }, O1);
check("Ola turns every kind off for herself", r.ok && r.version === 1 && J(r.prefs) === J({ events: false, goals: false, profile: false }), J(r));
check("her save queued nothing and sent nothing", (await sql`SELECT COUNT(*)::int AS n FROM mail_outbox`)[0].n === 0);
check("the sweep queues nothing while the switch is off", (await RA.remSweep(t0)) === 0 && (await rows()).length === 0);
check("and the sender is handed none", (await RA.remClaimable(10)).length === 0);

/* ---------------------------------------------------------------- 2 */
head("2 · The sweep: once per kind per interval");
r = await saveSettings({ on: true });
check("switched on, both intervals at 14 days", r.ok && r.settings.on && r.settings.goalDays === 14 && r.settings.profileDays === 14, J(r));
check("saving the settings queued nothing", (await rows()).length === 0);
const q1 = await RA.remSweep(t0);
const batch1 = await rows();
check("one sweep queues Gail a goal prompt and a profile prompt, and Pat a profile prompt — three, no more",
  q1 === 3 && batch1.length === 3 &&
  (await rowsFor(G1, "rem_goal")).length === 1 && (await rowsFor(G1, "rem_profile")).length === 1 &&
  (await rowsFor(P1, "rem_profile")).length === 1, J(batch1.map((x) => x.kind + ":" + x.username)));
check("Ola, who opted out of both kinds, is prompted about neither, though her goal is as old and her profile as empty",
  (await rowsFor(O1)).length === 0);
check("every prompt is approved, addressed to the member's own address on file, from directors@, under their own account",
  batch1.every((x) => x.state === "approved" && x.to_addr === x.username && x.reply_to === VOL_SENDER && x.from_name === VOL_FROM_NAME));
check("a second sweep in the same interval queues nothing more", (await RA.remSweep(t0 + 3600000)) === 0 && (await rows()).length === 3);
check("…nor one thirteen days later", (await RA.remSweep(t0 + 13 * DAY)) === 0 && (await rows()).length === 3);
const q2 = await RA.remSweep(t0 + 14 * DAY + 3600000);
check("once the interval has passed, each is prompted again — three more, under new keys",
  q2 === 3 && (await rows()).length === 6 && new Set(batch1.map((x) => x.dedupe_key)).size === 3 &&
  (await rows()).filter((x) => !batch1.some((b) => b.id === x.id)).every((x) => !batch1.some((b) => b.dedupe_key === x.dedupe_key)), J(q2));
const prefsG1 = (await sql`SELECT value FROM kv WHERE key = ${"rem_prefs:" + G1}`)[0];
check("the prompts are stamped on Gail's own choices row, her choices and version untouched",
  !!prefsG1 && prefsG1.value.lastGoalAt && prefsG1.value.lastProfileAt && prefsG1.value.version === 0 &&
  prefsG1.value.goals !== false && prefsG1.value.profile !== false, J(prefsG1 && prefsG1.value));

/* ---------------------------------------------------------------- 3 */
head("3 · What a prompt says");
const dayWordsOf = (ymd) => { const p = String(ymd).split("-").map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2], 12)).toLocaleDateString("en-US", { timeZone: MAIL_TZ, weekday: "long", month: "long", day: "numeric" }); };
const gGoal = (await rowsFor(G1, "rem_goal"))[0], pProf = (await rowsFor(P1, "rem_profile"))[0];
check("the goal prompt greets Gail by name and lists both her goals with the days she last updated them, longest-left first, and links to Training",
  gGoal.subject === "Reminder to Update your Goals on Connect" &&
  gGoal.body.includes("Hello Gail Fictional,") &&
  gGoal.body.includes("This is a friendly reminder to update your goals on Badger Supports Connect.") &&
  gGoal.body.includes("Here are your goals, and when they were last updated.") &&
  gGoal.body.includes("Fictional Goal Alpha, last updated " + dayWordsOf(startedDay)) &&
  gGoal.body.includes("Fictional Goal Beta, last updated " + dayWordsOf(betaDay)) &&
  gGoal.body.indexOf("Fictional Goal Alpha") < gGoal.body.indexOf("Fictional Goal Beta") &&
  gGoal.body.includes("https://home.badgersupports.org/#/training") &&
  gGoal.html.includes('href="https://home.badgersupports.org/#/training"'), gGoal.body);
check("the profile prompt names Pat's missing details by their labels and links to the Account page",
  pProf.subject === "Complete your Badger Supports website profile" && pProf.body.includes("Your profile on the Badger Supports website is missing these details.") && pProf.body.includes("Biography") && !pProf.body.includes("Public Email") &&
  pProf.body.includes("Open My Account: https://home.badgersupports.org/#/account"), pProf.body);
check("the profile prompt's HTML carries an Open My Account button to the Account page, where the profile is edited",
  pProf.html.includes('href="https://home.badgersupports.org/#/account"') && pProf.html.includes("Open My Account"), pProf.html);
check("no prompt carries another member's facts (planted markers searched in subject, HTML and text)",
  [gGoal, pProf].every((x) => ![P1, G1].filter((u) => u !== x.username).some((u) => [x.subject, x.html, x.body].join("\n").includes(u))) &&
  !pProf.body.includes("Fictional Goal Alpha") && !gGoal.body.includes("Missing:"));
const remSrc = fs.readFileSync(path.join(ROOT, "netlify/actions/reminders.mjs"), "utf8");
check("the module imports nothing from Badger SPILL (part 5: its patterns are the reference, its content never crosses)",
  !/^import[^;]*spill/im.test(remSrc));

/* ---------------------------------------------------------------- 3b */
head("3b · The goal drawing with one goal, and with none");
const oneGoal = RA.remRenderGoal({ name: "Gail Fictional", goals: [{ title: "Fictional Goal Alpha", ymd: startedDay }] });
check("one goal: the introduction and the goal's own line are drawn",
  oneGoal.subject === "Reminder to Update your Goals on Connect" &&
  oneGoal.text.includes("Here are your goals, and when they were last updated.") &&
  oneGoal.text.includes("Fictional Goal Alpha, last updated " + dayWordsOf(startedDay)), oneGoal.text);
const noGoal = RA.remRenderGoal({ name: "Gail Fictional", goals: [] });
check("no goals: no list is promised — the greeting, the button and the footer only (the sweep never queues one)",
  !noGoal.text.includes("Here are your goals") && !noGoal.text.includes("last updated") &&
  noGoal.text.includes("Hello Gail Fictional,") &&
  noGoal.text.includes("Update Your Goals: https://home.badgersupports.org/#/training"), noGoal.text);

/* ---------------------------------------------------------------- 7 */
head("7 · The Email pane does not see them");
const pane = await mailRoutes.adminMail.run({ body: { brief: true }, session: sS });
const list = await mailRoutes.adminMail.run({ body: {}, session: sS });
const log = await mailRoutes.adminMailLog.run({ body: {}, session: sS });
check("Email pane counts are all zero with six reminders waiting",
  J(pane.counts) === J({ pending: 0, approved: 0, sending: 0, sent: 0, failed: 0, removed: 0 }) && pane.waiting === 0, J(pane));
check("the Email pane's list carries none of them", list.ok && list.emails.length === 0, J(list.emails));
const oneById = await mailRoutes.adminMail.run({ body: { id: gGoal.id }, session: sS });
check("…nor opens one by id", oneById.ok === false);
const rmPane = await mailRoutes.adminMailSet.run({ body: { to: "removed", ids: [gGoal.id] }, session: sS });
check("…nor removes one", rmPane.ok && rmPane.changed === 0 && (await sql`SELECT state FROM mail_outbox WHERE id = ${gGoal.id}`)[0].state === "approved", J(rmPane));

/* ---------------------------------------------------------------- 4 */
head("4 · Who may take them");
const dueIds = new Set(batch1.map((x) => x.id));
let c = await door("check", { account: "someone@badgersupports.org", version: 2 });
check("check: due counts none of them for another account", c.ok && c.due === 0, J(c));
c = await door("claim", { account: VOL_SENDER, version: 1, max: 10 });
check("claim: directors@ at version 1 takes none", c.ok && (c.emails || []).length === 0, J(c));
await saveSettings({ on: false });
c = await door("check", { ...DIRECTORS });
const clOff = await door("claim", { ...DIRECTORS, max: 10 });
check("switched off: directors@ at version 2 is told none are due and takes none", c.due === 0 && (clOff.emails || []).length === 0, J([c, clOff]));
await saveSettings({ on: true });
c = await door("check", { ...DIRECTORS });
check("switched on: directors@ at version 2 is told the three first prompts are due (the second round is not due yet)",
  c.ok && c.due === 3, J(c));
const claim = await door("claim", { ...DIRECTORS, max: 10 });
check("…and takes all three, each from directors@, each to its own member",
  (claim.emails || []).length === 3 && claim.emails.every((e) => e.from === VOL_SENDER && dueIds.has(e.id)), J(claim.emails && claim.emails.map((e) => e.to)));
check("no claimed prompt carries the open-count picture, and none has a send to count",
  claim.emails.every((e) => !e.html.includes("/o/") && !/width="1" height="1"/.test(e.html)) &&
  (await rows()).every((x) => x.send_id === null));

/* ---------------------------------------------------------------- 5 */
head("5 · A failure");
const [e1, e2, e3] = claim.emails || [];
if (!check("three prompts were claimed, so the failures can be driven", !!(e1 && e2 && e3))) {
  /* nothing to drive: the failures above are the finding */
} else {
  await door("result", { ...DIRECTORS, id: e1.id, lease: e1.lease, outcome: "sent" });
  const sentRow = (await sql`SELECT * FROM mail_outbox WHERE id = ${e1.id}`)[0];
  check("a sent prompt is recorded sent, its body and HTML blanked, its subject kept",
    sentRow.state === "sent" && sentRow.html === "" && sentRow.body === "" && sentRow.subject !== "", J(sentRow.state));
  let f = await door("result", { ...DIRECTORS, id: e2.id, lease: e2.lease, outcome: "failed", error: "Service unavailable, try later" });
  let row2 = (await sql`SELECT * FROM mail_outbox WHERE id = ${e2.id}`)[0];
  check("a passing refusal goes back in the queue, a little later, as a hiring email does",
    f.ok && row2.state === "approved" && Date.parse(row2.send_after) > Date.now(), J(row2.state));
  await sql`UPDATE mail_outbox SET send_after = NOW() - INTERVAL '1 minute', tries = ${VOL_MAX_TRIES - 1} WHERE id = ${e2.id}`;
  const again = (await door("claim", { ...DIRECTORS, max: 10 })).emails.find((e) => e.id === e2.id);
  f = await door("result", { ...DIRECTORS, id: e2.id, lease: again.lease, outcome: "failed", error: "Service unavailable, try later" });
  row2 = (await sql`SELECT * FROM mail_outbox WHERE id = ${e2.id}`)[0];
  check("…until the last try, which stays failed", row2.state === "failed", J(row2.state));
  await door("result", { ...DIRECTORS, id: e3.id, lease: e3.lease, outcome: "failed", error: "Invalid recipient address" });
  check("a refusal about the address stays failed at once", (await sql`SELECT state FROM mail_outbox WHERE id = ${e3.id}`)[0].state === "failed");
  const view = await admin("adminReminders");
  check("the screen shows the last prompt sent, and both failures with their reasons",
    view.last && view.last.id === e1.id && view.failed.length === 2 && view.failed.every((x) => x.error), J(view.failed));
  r = await admin("adminRetryReminder", { id: e2.id });
  row2 = (await sql`SELECT * FROM mail_outbox WHERE id = ${e2.id}`)[0];
  check("Try Again puts it back in the queue, due now, its tries counted afresh",
    r.ok && row2.state === "approved" && row2.tries === 0, J([r, row2.state]));
  r = await admin("adminRetryReminder", { id: e2.id });
  check("Try Again on one that is not failed is refused in words",
    !r.ok && r.error === "Unable to Try Again. That reminder is no longer waiting to be tried again.", J(r));
  r = await admin("adminRetryReminder", { id: "m-000000000000" });
  check("…and on an id that is not a reminder", !r.ok);
  /* the retried one would be claimed by the suppression section's sweeps; take it out of the way */
  await sql`UPDATE mail_outbox SET state = 'removed' WHERE id = ${e2.id}`;
}

/* ---------------------------------------------------------------- 6 */
head("6 · A waiting prompt that stopped being true");
async function plant(kind, u, key) {
  const got = await sql`
    INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                             meta, dedupe_key, reply_to, from_name, subject, html, body)
    VALUES (${"m-" + key}, ${kind}, ${u}, ${u}, 'approved', ${u}, ${u}, NOW(), NOW() - INTERVAL '1 minute',
            ${JSON.stringify({ category: kind === "rem_goal" ? "goals" : "profile" })}::jsonb, ${"rem:plant:" + key},
            ${VOL_SENDER}, ${VOL_FROM_NAME}, 'Planted prompt', '<p>Planted</p>', 'Planted')
    RETURNING id`;
  return got[0].id;
}
const stateOf = async (id) => (await sql`SELECT state, error FROM mail_outbox WHERE id = ${id}`)[0];
let pid = await plant("rem_goal", G1, "aaaa00000001");
await sql`UPDATE goals SET state = 'complete', closed_at = NOW() WHERE username = ${G1} AND state = 'active'`;
let handed = await RA.remClaimable(10);
check("with Gail's goal completed, her waiting goal prompt is taken out, not handed over",
  !handed.includes(pid) && (await stateOf(pid)).state === "removed" && (await stateOf(pid)).error === "No longer needed.", J(await stateOf(pid)));
await sql`UPDATE goals SET state = 'active', closed_at = NULL WHERE username = ${G1}`;
pid = await plant("rem_profile", P1, "aaaa00000002");
await sql`UPDATE people SET profile = COALESCE(profile, '{}'::jsonb) || '{"spillUnlisted":true}'::jsonb WHERE username = ${P1}`;
handed = await RA.remClaimable(10);
check("with Pat's profile no longer shown on the team page (unlisted from SPILL — no profile switch does this now), their waiting profile prompt is taken out",
  !handed.includes(pid) && (await stateOf(pid)).state === "removed" && (await stateOf(pid)).error === "No longer needed.", J(await stateOf(pid)));
await sql`UPDATE people SET profile = '{}'::jsonb WHERE username = ${P1}`;
pid = await plant("rem_goal", G1, "aaaa00000003");
r = await mine("saveMyReminderSettings", { expectedVersion: 0, events: true, goals: false, profile: true }, G1);
check("Gail turns goal reminders off for herself", r.ok && r.prefs.goals === false, J(r));
handed = await RA.remClaimable(10);
check("a prompt queued before she opted out is taken out, not handed over",
  !handed.includes(pid) && (await stateOf(pid)).state === "removed" && (await stateOf(pid)).error === "Switched off before it was sent.", J(await stateOf(pid)));
pid = await plant("rem_profile", G1, "aaaa00000004");
await saveSettings({ categories: { goals: true, events: true, profile: false } });
handed = await RA.remClaimable(10);
check("a prompt whose kind a super admin has since switched off is taken out the same way",
  !handed.includes(pid) && (await stateOf(pid)).state === "removed" && (await stateOf(pid)).error === "Switched off before it was sent.", J(await stateOf(pid)));
await saveSettings({ categories: ALL3 });

/* ---------------------------------------------------------------- 8 */
head("8 · Refusals, in words");
const cur = (await admin("adminReminders")).settings;
const base = { expectedVersion: cur.version, on: true, categories: ALL3, goalDays: 14, profileDays: 14 };
const refusals = [
  [{ ...base, expectedVersion: cur.version + 3 }, "Unable to Save. Somebody changed the email reminders since you opened them. Reload and make your change again."],
  [{ ...base, on: "yes" }, "Unable to Save. Choose On or Off."],
  [{ ...base, categories: { goals: true, events: true } }, "Unable to Save. Tick or untick each kind of reminder."],
  [{ ...base, categories: [] }, "Unable to Save. Tick or untick each kind of reminder."],
  [{ ...base, goalDays: 0 }, "Unable to Save. Choose a whole number of days from 1 to 90 for goal reminders."],
  [{ ...base, goalDays: 91 }, "Unable to Save. Choose a whole number of days from 1 to 90 for goal reminders."],
  [{ ...base, goalDays: 7.5 }, "Unable to Save. Choose a whole number of days from 1 to 90 for goal reminders."],
  [{ ...base, profileDays: "14" }, "Unable to Save. Choose a whole number of days from 1 to 90 for profile reminders."],
  [{ ...base, profileDays: 0 }, "Unable to Save. Choose a whole number of days from 1 to 90 for profile reminders."],
];
for (const [b, want] of refusals) {
  const x = await admin("adminSaveReminders", b);
  check(`refused: ${want}`, x.ok === false && x.error === want, J(x));
}
check("none of those refusals changed the settings", J((await admin("adminReminders")).settings) === J(cur));
r = await mine("saveMyReminderSettings", { expectedVersion: 99, events: true, goals: true, profile: true }, P1);
check("a member's stale save is refused in words",
  !r.ok && r.error === "Unable to Save. Your email choices changed somewhere else. Reload and make your change again.", J(r));
r = await mine("saveMyReminderSettings", { expectedVersion: 0, events: "yes", goals: true, profile: true }, P1);
check("…and a choice that is not a tick is refused in words",
  !r.ok && r.error === "Unable to Save. Tick or untick each kind of email.", J(r));
r = await mine("myReminderSettings", {}, P1);
check("Pat's choices read back untouched by the refusals: every kind on, version 0",
  r.ok && J(r.prefs) === J({ events: true, goals: true, profile: true }) && r.version === 0 && r.on === true &&
  J(r.offered) === J(ALL3), J(r));

/* ---------------------------------------------------------------- 9 */
head("9 · The member's event choice");
check("no stored choice is not an opt-out", (await RA.remEventOptOut(E1)) === false);
r = await mine("saveMyReminderSettings", { expectedVersion: 0, events: false, goals: true, profile: true }, E1);
check("Eli turns Volunteer Sign-Up Emails off", r.ok && r.prefs.events === false, J(r));
check("…and the opt-out now reads true", (await RA.remEventOptOut(E1)) === true);
check("Ola's opt-out from section 1 reads true as well", (await RA.remEventOptOut(O1)) === true);
r = await mine("saveMyReminderSettings", { expectedVersion: 1, events: true, goals: true, profile: true }, E1);
check("turning it back on reads false again", r.ok && (await RA.remEventOptOut(E1)) === false);
const volSrc = fs.readFileSync(path.join(ROOT, "netlify/actions/volunteer.mjs"), "utf8");
const funnel = volSrc.slice(volSrc.indexOf("async function queueVolMail"), volSrc.indexOf("async function dropVolMail"));
check("the one funnel every volunteer email passes reads the choice, for a confirmation and a reminder, before any row is written",
  funnel.includes("remEventOptOut") && funnel.includes('"vol_confirm"') && funnel.includes('"vol_remind"') &&
  funnel.indexOf("remEventOptOut") < funnel.indexOf("INSERT INTO mail_outbox"), funnel.slice(0, 200));

/* ---------------------------------------------------------------- 10 */
head("10 · The Mock is the server");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const cut = (a, b) => { const i = appSrc.indexOf(a), j = i === -1 ? -1 : appSrc.indexOf(b, i); return i === -1 || j === -1 ? "" : appSrc.slice(i, j); };
const cutFn = (a) => { const i = appSrc.indexOf(a), j = i === -1 ? -1 : appSrc.indexOf("\n  }\n", i); return i === -1 || j === -1 ? "" : appSrc.slice(i, j + 4); };
const helpers = cut("    /* ---------- EMAIL REMINDERS — the Mock's half of netlify/actions/reminders.mjs", "    /* ---------- EMAIL REMINDERS END");
const handlers = cut("      /* ------------------------------------------------- EMAIL REMINDERS (Mock half)\n", "      /* ------------------------------------------------- EMAIL REMINDERS (Mock half) END")
  + "\n" + cut("      /* ------------------------------------------------- EMAIL REMINDERS - MEMBER (Mock half)\n", "      /* ------------------------------------------------- EMAIL REMINDERS - MEMBER (Mock half) END");
check("the Mock's helpers and handlers are found in app.js",
  helpers.includes("function mockRemSweep") && handlers.includes('action === "adminSaveReminders"'));
const oi = appSrc.indexOf("  function ovText(key) {"), oj = oi === -1 ? -1 : appSrc.indexOf("\n  }\n", oi);
const fe = oi === -1 ? -1 : appSrc.indexOf("  function fmt(key, tpl, vars) {", oi), fj = fe === -1 ? -1 : appSrc.indexOf("\n  }\n", fe);
const mockFmt = oi === -1 || oj === -1 || fj === -1 ? null : new Function(appSrc.slice(oi, oj + 4) + "\n" + appSrc.slice(fe, fj + 4) + "\nreturn fmt;")();
check("the Mock's fmt is found in app.js", typeof mockFmt === "function");
/* The pure halves compared to the value: views, checks and the due arithmetic are one rule in two languages. */
const pureSrc = helpers + "\nreturn { remViewM, remCheckM, remPrefsViewM, remCheckPrefsM, remDueMsM, remKeyM, remEventOptOutM };";
const pure = new Function("fmt", "volLocal", pureSrc)(mockFmt, volLocal);
const viewBattery = [null, {}, { on: true, categories: { goals: false }, goalDays: 7, profileDays: 200, version: 3 },
                     { on: 1, categories: [], goalDays: 0, profileDays: 90, version: -2, updatedBy: 9 }];
check("remView: the Mock's view is the server's, value for value",
  viewBattery.every((v) => J(RA.remView(v)) === J(pure.remViewM(JSON.parse(JSON.stringify(v || null))))),
  viewBattery.map((v) => J(RA.remView(v)) + " vs " + J(pure.remViewM(v))).join("\n         "));
const checkBattery = [
  { on: true, categories: ALL3, goalDays: 14, profileDays: 14 }, { on: "yes", categories: ALL3, goalDays: 14, profileDays: 14 },
  { on: true, categories: { goals: true }, goalDays: 14, profileDays: 14 }, { on: true, categories: ALL3, goalDays: 0, profileDays: 14 },
  { on: true, categories: ALL3, goalDays: 14, profileDays: 7.5 }, { on: false, categories: { goals: false, events: true, profile: false }, goalDays: 1, profileDays: 90 }];
check("remCheck: the same bodies are refused for the same reason, and the same saves pass",
  checkBattery.every((b) => J(RA.remCheck(b)) === J(pure.remCheckM(JSON.parse(JSON.stringify(b))))));
const prefsBattery = [null, {}, { events: false, version: 2, lastGoalAt: "2026-11-01T00:00:00.000Z" }, { goals: 0, profile: false }];
check("remPrefsView and remCheckPrefs agree the same way",
  prefsBattery.every((v) => J(RA.remPrefsView(v)) === J(pure.remPrefsViewM(JSON.parse(JSON.stringify(v || null))))) &&
  [{ events: true, goals: true, profile: true }, { events: 1, goals: true, profile: true }].every((b) => J(RA.remCheckPrefs(b)) === J(pure.remCheckPrefsM(b))));
check("the due arithmetic and the dedupe key are the same computation in both halves",
  [[0, 0, 14], [1000, 5000, 7], [t0 - 40 * DAY, 0, 14]].every(([a, l, d]) => RA.remDueMs(a, l, d) === pure.remDueMsM(a, l, d)) &&
  ["goals", "profile"].every((cat) => RA.remKeyFor(cat, G1, t0) === pure.remKeyM(cat, G1, t0)) &&
  RA.remKeyFor("goals", G1, t0).startsWith("rem:goals:" + G1 + ":"));
/* One script through both halves: settings, refusals, a member's choices, the sweep, the screen. */
const NOWP = Date.now();
const SCRIPT = [
  ["adminReminders", {}, SU],
  ["adminSaveReminders", { expectedVersion: 4, on: true, categories: ALL3, goalDays: 14, profileDays: 14 }, SU],
  ["adminSaveReminders", { expectedVersion: 0, on: "yes", categories: ALL3, goalDays: 14, profileDays: 14 }, SU],
  ["adminSaveReminders", { expectedVersion: 0, on: true, categories: { goals: true, events: true }, goalDays: 14, profileDays: 14 }, SU],
  ["adminSaveReminders", { expectedVersion: 0, on: true, categories: ALL3, goalDays: 0, profileDays: 14 }, SU],
  ["adminSaveReminders", { expectedVersion: 0, on: true, categories: ALL3, goalDays: 14, profileDays: "14" }, SU],
  ["adminSaveReminders", { expectedVersion: 0, on: true, categories: ALL3, goalDays: 7, profileDays: 30 }, SU],
  ["myReminderSettings", {}, G1],
  ["saveMyReminderSettings", { expectedVersion: 1, events: true, goals: true, profile: true }, G1],
  ["saveMyReminderSettings", { expectedVersion: 0, events: "no", goals: true, profile: true }, G1],
  ["saveMyReminderSettings", { expectedVersion: 0, events: false, goals: true, profile: false }, G1],
  ["myReminderSettings", {}, G1],
  ["__sweep", {}, null],
  ["adminRetryReminder", { id: "m-0123456789ab" }, SU],
  ["adminReminders", {}, SU],
];
const norm = (o) => JSON.stringify(o, (k, v) => (k === "updatedAt" && v ? "<when>" : k === "id" && typeof v === "string" && /^m-/.test(v) && v !== "m-0123456789ab" ? "<id>" : v));
const outboxOf = (list) => list.map((x) => ({ kind: x.kind, to: x.to_addr, state: x.state, subject: x.subject,
  key: String(x.dedupe_key || "").replace(/:\d{4}-\d{2}-\d{2}$/, ":<date>"), from: x.reply_to, cat: (x.meta || {}).category || null }))
  .sort((a, b) => (a.kind + a.to).localeCompare(b.kind + b.to));
async function runServer() {
  await sql`DELETE FROM mail_outbox WHERE left(kind, 4) = 'rem_'`;
  await kvDel(RA.REM_KEY); await kvDel(RA.REM_STATE_KEY); await kvDel("mail_transport");
  for (const u of [SU, G1, P1, O1, E1]) await kvDel("rem_prefs:" + u);
  await sql`DELETE FROM goals WHERE username = ${G1}`;
  await sql`INSERT INTO goals (id, username, title, info, dir, due, started, set_by, pct, state, created_at)
    VALUES ('g-rem-parity', ${G1}, 'Fictional Goal Alpha', '', '', ${dueDay}::date, ${startedDay}::date, 'Director Fictional', 10, 'active',
            ${new Date(NOWP - 40 * DAY).toISOString()}::timestamptz)`;
  await sql`UPDATE people SET profile = '{}'::jsonb WHERE username IN (${G1}, ${P1})`;
  /* Ola and Eli are not part of this script: their profiles read complete, so neither half can prompt them. */
  await sql`UPDATE people SET profile = ${JSON.stringify({ bio: "Fictional bio." })}::jsonb WHERE username IN (${O1}, ${E1})`;
  await sql`INSERT INTO kv (key, value) VALUES ('goals_settings', ${JSON.stringify({ visible: true, levels: [], add: [G1], drop: [] })}::jsonb)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  const out = [];
  for (const [a, p, who] of SCRIPT) {
    if (a === "__sweep") out.push({ queued: await RA.remSweep(NOWP) });
    else out.push(await RA.reminderRoutes[a].run({ body: { action: a, ...JSON.parse(JSON.stringify(p)) }, session: sess(who) }));
  }
  return { replies: out, outbox: outboxOf(await rows()) };
}
/* The Mock half needs its neighbours from app.js: the goals settings block, the Chicago day, and the team
   completion block the Mock's own profile read uses — cut from the same file, not restated here. */
const goalBlock = cut("    var GOAL_SHOWN_M = [3, 4, 5];", "    function mockGoalShape");
const chiDay = (() => { const a = "    function mockChiDay(d) {", i = appSrc.indexOf(a), j = i === -1 ? -1 : appSrc.indexOf("\n    }\n", i); return i === -1 || j === -1 ? "" : appSrc.slice(i, j + 6).replace("    function", "function"); })();
const teamHelpers = (() => {
  const raw = cut("  function portraitUploadOfM(value) {", "  function teamAccountHTML(prof) {");
  return raw.split("\n").map((l) => (l.startsWith("  ") ? l.slice(2) : l)).join("\n");
})();
const teamBlock = cut("  function teamSettingsOf(value) {", "  function teamLoadCompletion() {");
const spillBlock = (() => {
  const raw = cut('  var SPILL_SUPPORTER = "SPILL Student Supporter"', "  /* AM7-16");
  return raw.split("\n").map((l) => (l.startsWith("  ") ? l.slice(2) : l)).join("\n");
})();
const volQueue = cut("    function mockVolQueue(s, kind, o) {", "    function mockVolTakeOut");
check("the Mock's neighbour blocks are found for the comparison",
  goalBlock.includes("mockGoalsSettingsFor") && teamBlock.includes("teamMockCompletion") && volQueue.includes("mockVolQueue") && teamHelpers.includes("function teamFields"));
function runMock(helperSrc, handlerSrc, volQueueSrc) {
  const body = spillBlock + "\n" + teamHelpers + "\n" + teamBlock + "\n" + goalBlock + "\n" + chiDay + "\n" +
    helperSrc + "\n" + (volQueueSrc || volQueue) + "\n" +
    "if (action === \"__sweep\") return { queued: mockRemSweep(s, " + NOWP + ") };\n" +
    "if (action === \"__volq\") return mockVolQueue(s, p.kind, p.o);\n" + handlerSrc + "\nreturn null;";
  const fn = new Function("action", "p", "s", "rec", "u", "done", "put", "fmt", "edt", "shownName", "mockMailBox", "mockMailId",
    "VOL_SENDER", "VOL_FROM_NAME", "volInstant", "volLocal", "volAddDays", "MAIL_TZ",
    "LEVEL_WORDS", "levelIdOf", "quietPut", "mailIsAddress", body);
  const users = {
    [SU]: { name: "Sam Fictional", tier: "super", active: true, profile: { bio: "Fictional bio." } },
    [G1]: { name: "Gail Fictional", tier: "member", active: true, profile: {} },
    [P1]: { name: "Pat Fictional", tier: "member", active: true, profile: {} },
  };
  const s = { users, mailOutbox: [], goalsSettings: { visible: true, levels: [], add: [G1], drop: [] },
    goals: [{ id: "gp1", username: G1, title: "Fictional Goal Alpha", due: dueDay, started: startedDay, state: "active" }],
    goalUpdates: [], public_profile_settings: { required: ["bio", "contact"], version: 1 }, photos: {}, portraits: {} };
  let seq = 0;
  const box = (st) => (st.mailOutbox = st.mailOutbox || []);
  const mint = () => "m-" + (++seq).toString(16).padStart(12, "0");
  const edt = (k, tpl) => tpl;
  const out = SCRIPT.map(([a, p, who]) => {
    const rec = who ? { ...users[who], username: who } : null;
    return fn(a, JSON.parse(JSON.stringify(p)), s, rec, who || SU, (o) => o, () => {}, mockFmt, edt, shownName, box, mint,
      VOL_SENDER, VOL_FROM_NAME, volInstant, volLocal, volAddDays, MAIL_TZ,
      GOAL_LEVELS.map((id) => ({ id })), levelOf, () => {}, (v) => typeof v === "string" && /^[^\s@]+@[^\s@]+$/.test(v));
  });
  return { replies: out, outbox: outboxOf(s.mailOutbox), state: s, fn, box, mint, edt };
}
const server = await runServer();
const mock = runMock(helpers, handlers);
SCRIPT.forEach(([a], i) => {
  check(`step ${i + 1} (${a}${server.replies[i] && server.replies[i].ok === false ? ", refused" : ""}): the Mock's reply is the server's`,
    norm(server.replies[i]) === norm(mock.replies[i]), `server ${norm(server.replies[i]).slice(0, 240)}\n         mock   ${norm(mock.replies[i]).slice(0, 240)}`);
});
check("the prompts each half queued are the same: kind, address, state, subject, key, sender, category — Gail's goal prompt and Pat's profile prompt, and no profile prompt for Gail, who turned hers off at step 11",
  norm(server.outbox) === norm(mock.outbox) && server.outbox.length === 2 &&
  server.outbox.every((x) => x.kind === "rem_goal" ? x.to === G1 : x.to === P1),
  `server ${server.outbox.length} rows, mock ${mock.outbox.length}\n         ` +
  server.outbox.map((x, i) => norm(x) === norm(mock.outbox[i]) ? "" : `server ${norm(x)}\n         mock   ${norm(mock.outbox[i])}`).filter(Boolean).join("\n         "));
check("the script exercised five settings refusals, two choice refusals, a Try Again refusal and two saves",
  server.replies.filter((x) => x && x.ok === false).length === 8 &&
  server.replies.filter((x, i) => (SCRIPT[i][0] === "adminSaveReminders" || SCRIPT[i][0] === "saveMyReminderSettings") && x.ok).length === 2);
/* The event gate, in the Mock half: an opted-out member's confirmation is not queued; their cancellation is. */
{
  const s2 = { users: {}, mailOutbox: [], rem_prefs: { [E1]: { events: false, goals: true, profile: true, version: 1 } } };
  const call = (kind, u2) => mock.fn("__volq", { kind, o: { username: u2, eventId: "ev-rem", signupId: "sg-rem", dedupe: "v:" + kind + ":" + u2 } },
    s2, { tier: "member" }, u2, (o) => o, () => {}, mockFmt, mock.edt, shownName, mock.box, mock.mint,
    VOL_SENDER, VOL_FROM_NAME, volInstant, volLocal, volAddDays, MAIL_TZ, GOAL_LEVELS.map((id) => ({ id })), levelOf, () => {},
    (v) => typeof v === "string" && /^[^\s@]+@[^\s@]+$/.test(v));
  check("the Mock's funnel: an opted-out member gets no confirmation and no reminder, and is still told of a cancellation",
    call("vol_confirm", E1) === false && call("vol_remind", E1) === false && s2.mailOutbox.length === 0 &&
    call("vol_cancel", E1) === true && s2.mailOutbox.length === 1);
  check("…and a member with no stored choice gets their confirmation, exactly as before this choice existed",
    call("vol_confirm", P1) === true && s2.mailOutbox.length === 2);
}
const broken = helpers.replace('if (typeof b.on !== "boolean") return { problem: "on" };', "");
const brokeMock = broken !== helpers ? runMock(broken, handlers) : null;
check("a Mock that lets the settings switch on with no On or Off is caught by this comparison",
  !!brokeMock && SCRIPT.some((_, i) => norm(server.replies[i]) !== norm(brokeMock.replies[i])), broken === helpers ? "the planted break found nothing to replace" : "");
const broken2 = volQueue.replace("rp.events === false", "false");
const brokeMock2 = broken2 !== volQueue ? runMock(helpers, handlers, broken2) : null;
check("a Mock whose funnel never reads the opt-out is caught",
  !!brokeMock2 && (() => {
    const s3 = { users: {}, mailOutbox: [], rem_prefs: { [E1]: { events: false } } };
    return brokeMock2.fn("__volq", { kind: "vol_confirm", o: { username: E1, eventId: "ev-rem", signupId: "sg-rem", dedupe: "vc:sg-rem" } },
      s3, { tier: "member" }, E1, (o) => o, () => {}, mockFmt, mock.edt, shownName, mock.box, mock.mint,
      VOL_SENDER, VOL_FROM_NAME, volInstant, volLocal, volAddDays, MAIL_TZ, GOAL_LEVELS.map((id) => ({ id })), levelOf, () => {},
      (v) => typeof v === "string" && /^[^\s@]+@[^\s@]+$/.test(v)) === true;
  })(), broken2 === volQueue ? "the planted break found nothing to replace" : "");

/* ---------------------------------------------------------------- 11 */
head("11 · The sweep's stamp: written only when the moment it names changes");
{
  /* Off, in production's shape: the switch off, and the state row standing with no next
   * due — production's row has read so since reminders were last swept there. */
  await saveSettings({ on: false });
  await sql`INSERT INTO kv (key, value) VALUES ('rem_state', ${JSON.stringify({ nextDueAt: null, lastSweepAt: "2026-11-13T00:00:00.000Z" })}::jsonb)
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  const rowOf = async () => (await sql`SELECT value, updated_at FROM kv WHERE key = 'rem_state'`)[0];
  const offBefore = await rowOf();
  const spanOff = {};
  const qOff = await trackWrites(() => RA.remSweep(t0), spanOff);
  check("off: the sweep runs, queues nothing, and writes nothing at all",
    qOff === 0 && spanOff.all === 0, `${spanOff.all} counted writes`);
  const offAfter = await rowOf();
  check("off: the state row is exactly what it was, lastSweepAt included",
    JSON.stringify(offAfter.value) === JSON.stringify(offBefore.value) &&
    String(offAfter.updated_at) === String(offBefore.updated_at));

  /* On: Sue's prompt falls due at t1 and queues as before; Sid's goal was active two
   * days before t1, so his first prompt stands in the future and the sweep's stamp
   * has a next due to name. */
  const S1 = "rem-stamp@example.org", S2 = "rem-future@example.org";
  for (const [u, n] of [[S1, "Sue Fictional"], [S2, "Sid Fictional"]]) {
    await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
              VALUES (${u}, ${n}, 'member', TRUE, FALSE, ${JSON.stringify({ bio: "Fictional bio." })}::jsonb)`;
  }
  const gs = (await sql`SELECT value FROM kv WHERE key = 'goals_settings'`)[0].value;
  await sql`UPDATE kv SET value = ${JSON.stringify({ ...gs, add: [...(gs.add || []), S1, S2] })}::jsonb WHERE key = 'goals_settings'`;
  const t1 = t0 + 40 * DAY;
  const mkGoal = async (id, u, agoDays) => {
    const start = volLocal(new Date(t1 - agoDays * DAY).toISOString()).date;
    await sql`INSERT INTO goals (id, username, title, info, dir, due, started, set_by, pct, state, created_at)
              VALUES (${id}, ${u}, 'Fictional Goal Stamp', '', '', ${volAddDays(start, 60)}::date, ${start}::date,
                      'Director Fictional', 10, 'active', ${new Date(t1 - agoDays * DAY).toISOString()}::timestamptz)`;
  };
  await mkGoal("g-rem-s1", S1, 40);
  await mkGoal("g-rem-s2", S2, 2);
  await saveSettings({ on: true, categories: ALL3 });
  const q1 = await RA.remSweep(t1);
  check("on: the due prompt is queued as before", q1 >= 1 && (await rowsFor(S1, "rem_goal")).length === 1, `${q1} queued`);
  const onFirst = await rowOf();
  check("on: the stamp advanced — a next due now stands, in the future the sweep computed",
    !!(onFirst.value && onFirst.value.nextDueAt) && Date.parse(onFirst.value.nextDueAt) > t1, J(onFirst.value));
  /* The same sweep at the same moment: nothing new has come due, and the next due it
   * computes is the one already stamped — so the row is not rewritten. */
  const spanOn = {};
  await trackWrites(() => RA.remSweep(t1), spanOn);
  const onSecond = await rowOf();
  check("on: a second sweep at the same moment writes nothing — the unchanged stamp is left standing",
    spanOn.all === 0 && JSON.stringify(onSecond.value) === JSON.stringify(onFirst.value) &&
    String(onSecond.updated_at) === String(onFirst.updated_at), `${spanOn.all} counted writes`);
  await saveSettings({ on: false });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(0);
