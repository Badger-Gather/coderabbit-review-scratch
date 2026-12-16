/* goals.mjs — WHAT SOMEBODY IS WORKING TOWARDS. 2 October 2026.
 *
 * A goal is a named thing a director set for one person, with a deadline, a sentence saying
 * what finishing it means, and a trail of updates the owner and any director can add to.
 * Migration 016 holds the two tables and 017 adds the `removed` state; docs/GOALS-PORT-PLAN-20261002.md
 * holds the rulings.
 *
 * IT SHIPS HIDDEN, AND HIDDEN MEANS HIDDEN ON THE SERVER TOO. One kv row, `goals_settings`,
 * decides whether members are shown goals at all. While `visible` is false, `myGoals` answers
 * a non-admin caller with two empty lists — not a populated reply the client is trusted to
 * suppress. Directors read and write everything either way, so a term's goals can be loaded
 * before the feature is unveiled. Never rely on the client alone to hide a feature: a hidden
 * control is presentation, and the reply is the fact.
 *
 * AND SHOWN MEANS SHOWN TO THE ROLES HE NAMED (GOALS-ROLE, 8 Oct 2026). His words: "only
 * Executive & Directors & Staff have goals enabled by default, disable it by default for
 * everyone else, have an option to either allow it to be enabled per individual or per role".
 * So the row also holds `levels` — the role groups levelOf() in netlify/actions/training.mjs
 * sorts people into, Director and Staff until a super admin changes them — and two named lists,
 * `add` and `drop`, which win over the role. `visible` is still the switch for everybody; `on`
 * in a reply says whether the person reading it has goals, and the named lists never leave this
 * file. Off is enforced like hidden: empty lists from myGoals and a refusal from saveGoalUpdate.
 * Turning goals off for someone keeps every goal and update they have; on again shows them.
 *
 * WHY THIS IS NOT ON `people.profile`. Goals are written by many directors and by the owner,
 * often at once, and a jsonb column is read-modify-write on a whole object: two saves a second
 * apart and the second discards the first. Rows lose nothing. (The C5 lesson.)
 *
 * THE DEADLINE RULE, HIS RULING OF 2 OCTOBER. A goal leaves the current list when it is
 * completed OR when its deadline passes. The second half WAS applied on read — closePastDue()
 * below, one bounded UPDATE at the top of every reader — because nothing in this backend runs
 * on a schedule and a rule enforced by a timer that does not exist is not enforced.
 *
 * C-12, 13 NOVEMBER 2026 — THE READ NO LONGER WRITES. The audit (REPORTING-ACCURACY R-1)
 * proved the cost of the old shape: Goals Progress's figures changed because an administrator
 * opened the page — the read closed the goals it then counted — so two readers on two days
 * saw two totals with no member action between. The stored transition now belongs to the
 * WRITE side alone: closePastDue() runs inside saveGoalUpdate and adminEditGoal, the actions
 * that already change a goal, and the statement is idempotent, so it lands exactly once
 * however many writes follow. Every reader instead presents the state the rule gives —
 * stateOnRead() below — computed from `due` and the grace period without storing anything,
 * so a reporting number never moves because the screen was opened, and the stored row catches
 * up the next time anybody writes a goal.
 *
 * AND THAT WRITE IS HOUSEKEEPING, WHICH IT HAS TO SAY. netlify/lib/db.mjs counts modifying
 * statements to decide whether an action wrote, and the edit log records a row when one did. A
 * sweep riding an ordinary member's save would put an edit in the change log attributed to
 * whoever happened to save first after a deadline passed — a row nobody made, against a person
 * who did nothing, which is the failure asMaintenance() was written for and which the events
 * image sweep already paid for once. The sweep is inside it; the real writes are not.
 *
 * THE PRIVACY NOTICE CHANGED IN THE SAME EDIT. Section 2 B of repo/modules/legal.json lists
 * what the site records about somebody's role and work and had no category covering a goal, its
 * deadline, its progress or the updates written against it. Goals are stored the moment a
 * director adds one, hidden or not, so shipping the tables without the sentence would have made
 * the live legal page false — iron rule 7.
 */

import { sql, asMaintenance } from "../lib/db.mjs";
import { kvGet, kvSet, randomId, shownName, areaOf, isTestProfile, isSuperTier } from "../lib/store.mjs";
import { plain } from "../lib/sanitize.mjs";
import { rewardGoal, chiDay, addDays } from "../lib/rewards.mjs";
/* THE OWNERSHIP HUES AND THE AREA MAP COME FROM THE FILE THAT ALREADY OWNS THEM. `dir` on a
   goal is the same kind of value `team` on an event is — one of the eight ownership ids the
   stylesheet declares `--own-*` pairs for — so this reads netlify/lib/evteam.mjs rather than
   declaring a ninth copy of that list. The framework's own warning is the reason: four lists of
   those ids drifted for a fortnight and nothing said so, and its instruction is "do not add a
   fifth". Two of his rulings come with it, unchanged:
     · Badger SPILL maps to `training` and not to a hue of its own — 24 August 2026, two blues
       kept apart.
     · `programs` is absent from TEAM_OF_AREA because Programs owns Craft Nights AND Workshops
       and an EVENT's type decides between them. A goal has no type, and on 3 October 2026 he
       ruled Programs goals orange — see GOAL_FAMILY_OF_AREA below, which adds that one row for
       goals and leaves the events map alone. */
import { TEAM_IDS, teamId, TEAM_OF_AREA } from "../lib/evteam.mjs";
/* WHO HAS GOALS BY ROLE is the training bucket, imported and never re-derived (GOALS-ROLE). */
import { levelOf, LEVELS } from "./training.mjs";
/* WHO A DIRECTOR MAY EXPORT is training's directorate rule, imported and never restated: a director
   their own Directorate cell, a super admin everybody (adminGoalsExport below). */
import { trainScope, trainInScope } from "./training.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });

const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

/* ---------- the closed sets ---------- */

/* THE EIGHT OWNERSHIP FAMILIES, read off TEAM_IDS above rather than typed again. A value that
   gets past teamId() is a value the stylesheet can paint, and the refusal names what it did not
   recognise. Exported so the Mock's twin and any future reader name the same set. */
export const GOAL_DIRS = TEAM_IDS;

/* WHICH FAMILY A DIRECTORATE BELONGS TO, resolved HERE and never on the client. A stored `dir`
   of "" means "the person's own directorate" (the plan's own wording), and the obvious place to
   resolve that was the renderer — which would have needed the reader's area on four screens, two
   of which do not hold the roster. Resolving it on the way out means the wire always carries one
   of the eight above, every screen does `own-<dir>` with no mapping of its own, and the mapping
   itself is TEAM_OF_AREA, which already exists and already carries his two rulings. */
/* PROGRAMS IS ORANGE ON GOALS — his ruling of 3 October 2026, "The color for Programs should be
   orange", given while looking at Goals Progress. It overrides, FOR GOALS ONLY, the absence of
   `programs` from TEAM_OF_AREA recorded below: that absence is an EVENTS decision (an event has a
   type that can say craft night or workshop), and a goal has no type, so a Programs member's
   own-directorate goal was landing on grey with nothing on screen able to say why. Orange is
   `craft`, the hue renderAreaPrograms() and `.own-programs` already give the Programs page, so
   no new colour enters the site. TEAM_OF_AREA itself is untouched, so no event changes colour. */
const GOAL_FAMILY_OF_AREA = { ...TEAM_OF_AREA, programs: "craft" };
const familyOf = (profile) => GOAL_FAMILY_OF_AREA[areaOf(profile)] || "other";

/* HOW MANY GOALS A MEMBER IS SHOWN AT ONCE, and the three a super admin may choose from. Three
   is the floor because the Home card shows three; five is the ceiling he chose. */
export const GOAL_SHOWN_CHOICES = [3, 4, 5];
const GOAL_SHOWN_DEFAULT = 5;
/* GOAL-GRACE (his ruling, 11 November 2026): whole days after a deadline during which an update
   or a completion is still accepted. A super admin's setting in the same row as the others;
   absent is the default, and 0 is the behaviour the site shipped with. */
export const GOAL_GRACE_DEFAULT = 3;
export const GOAL_GRACE_MAX = 30;

/* THE ROLE GROUPS THAT MAY HAVE GOALS, and the two that do until a super admin says otherwise —
   his "Executive & Directors & Staff", which is the Director bucket (every executive and director
   title lands there) and Staff. Ids, never the editable labels. Twin: GOAL_LEVELS_DEFAULT_M. */
export const GOAL_LEVELS = LEVELS.map((l) => l.id);
const GOAL_LEVELS_DEFAULT = Object.keys({ Director: 1, Staff: 1 });

/* THE CAPS, stated where the writes are. A goal's name is a line, its Information is a short
   paragraph, an update is a note — not a document. Every one of them goes through plain(), the
   same transform netlify/lib/sanitize.mjs gives every other free-text field on this site, so a
   tag is removed rather than stored and rendered. */
const CAP_TITLE = 120;
const CAP_INFO = 600;
const CAP_BODY = 1000;

/* THE GOAL ICONS (migration 024, his request of 7 Oct 2026: "more stylized, with icons, provide the option to change those
   icons"). A fixed set from the site's own sprite — each name is an `i-…` symbol in repo/index.html — so a stored value can
   never point at a glyph that does not exist; "" draws the first. TWINS: GOAL_ICONS_M in the Mock and GOAL_ICON_IDS on the
   page; ops/suite_peoplequiz.mjs compares all three as sets. */
export const GOAL_ICONS = ["star", "trophy", "check", "chart", "heart", "users", "book", "calendar", "mic", "briefcase", "compass", "pin"];

/* The sentences. Every one is "failed action, then the recovery step", and every one is keyed
   so it reaches the copy review — the Mock returns the same sentences under the same keys, and
   gates/placeholders.mjs compares them. */
const MSG = {
  notYours: () => fmt("srv:goals:not-your-goal",
    "Unable to Save. You can update your own goals. A director can update anyone's."),
  noGoal: () => fmt("srv:goals:no-such-goal", "Unable to Save. That goal no longer exists."),
  nothingToSave: () => fmt("srv:goals:write-or-move",
    "Unable to Save. Write an update or move the progress bar."),
  ended: () => fmt("srv:goals:goal-has-ended", "Unable to Save. This goal has ended."),
  pickPerson: () => fmt("srv:goals:choose-a-person", "Unable to Add. Choose at least one person."),
  needName: (n) => fmt("srv:goals:needs-a-name", "Unable to Add. Goal {n} needs a name.", { n }),
  needDue: (n) => fmt("srv:goals:needs-a-deadline", "Unable to Add. Goal {n} needs a deadline.", { n }),
  duePassed: (n) => fmt("srv:goals:deadline-has-passed",
    "Unable to Add. Goal {n}'s deadline has already passed.", { n }),
  noAccount: (who) => fmt("srv:goals:no-account-matches", "No account matches {who}.", { who }),
  badDate: () => fmt("srv:goals:deadline-shape", "Deadline must be a date like 2026-12-04."),
  graceWhole: () => fmt("srv:goals:grace-whole-days",
    "Unable to Save. The grace period is a whole number of days, from 0 to 30."),
  notAFamily: (name) => fmt("srv:goals:not-a-colour",
    'Unable to Save. "{name}" is not one of the directorate colours.', { name }),
  shownOrHidden: () => fmt("srv:goals:shown-or-hidden",
    "Unable to Save. Goals are either shown or hidden."),
  pickThreeFourFive: () => fmt("srv:goals:three-four-or-five", "Unable to Save. Choose 3, 4 or 5."),
  /* GOALS-ROLE. A member whose goals are off is refused a hand-made update as well as shown none. */
  goalsOff: () => fmt("srv:goals:goals-off", "Unable to Save. Goals are off for your account."),
  pickRoles: () => fmt("srv:goals:choose-roles", "Unable to Save. Choose roles from the list."),
  onOrOff: () => fmt("srv:goals:on-or-off", "Unable to Save. Choose on, off, or the role's setting."),
  /* THE EDIT FORM'S OWN SENTENCES. adminEditGoal had no screen until 3 October 2026 and borrowed
     the bulk add's "Unable to Add. Goal 1 needs a name." — the wrong verb and a number that means
     nothing on a form holding one goal. Same facts, the lead matched to the action. */
  editNeedName: () => fmt("srv:goals:edit-needs-name", "Unable to Save. Name the goal."),
  editNeedDue: () => fmt("srv:goals:edit-needs-deadline", "Unable to Save. Choose a deadline."),
  editDuePassed: () => fmt("srv:goals:edit-deadline-passed", "Unable to Save. Choose a date after today."),
  editNoChange: () => fmt("srv:goals:edit-no-change", "Unable to Save. No changes detected."),
  notAnIcon: () => fmt("srv:goals:not-an-icon", "Unable to Save. Choose one of the goal icons."),
  removeGone: () => fmt("srv:goals:remove-no-such-goal", "Unable to Remove. That goal no longer exists."),
};

/* ---------- the visibility row ----------
 *
 * ABSENT MEANS SHOWN, five shown. The same floor/override shape `module_visibility` uses: the
 * code's default is the answer until somebody writes the row, and clearing the row returns the
 * feature to its shipped state. It is in SITE_STORES (netlify/actions/content.mjs) so a restore
 * point carries it; the goal TABLES are not, because they are member records like training
 * progress rather than site content.
 */
/* `held`, 8 December 2026 — the warm hold's copy of the row (netlify/lib/warmhold.mjs),
   handed in by boot, which already fetched the note for its other shared reads. Undefined
   means no note stood, and the row is read live exactly as before; every other caller
   passes nothing. The defaults below apply to whichever copy arrived, so the two paths
   cannot disagree. */
export async function goalsSettings(held) {
  const raw = (held !== undefined ? held : await kvGet("goals_settings", {})) || {};
  const shown = GOAL_SHOWN_CHOICES.includes(Number(raw.shown)) ? Number(raw.shown) : GOAL_SHOWN_DEFAULT;
  /* ABSENT `levels` IS HIS DEFAULT; an empty list is a decision — no role has goals, only the
     people named in `add`. */
  const levels = Array.isArray(raw.levels) ? GOAL_LEVELS.filter((l) => raw.levels.includes(l)) : GOAL_LEVELS_DEFAULT.slice();
  const graceDays = Number.isInteger(Number(raw.graceDays)) && Number(raw.graceDays) >= 0 && Number(raw.graceDays) <= GOAL_GRACE_MAX
    ? Number(raw.graceDays) : GOAL_GRACE_DEFAULT;
  return { visible: raw.visible !== false, shown, levels, add: peopleList(raw.add), drop: peopleList(raw.drop), graceDays };
}

/* ---------- who has goals (GOALS-ROLE, 8 Oct 2026) ----------
 *
 * A NAME WINS OVER A ROLE, both ways: `drop` turns goals off for one person in a role that has
 * them, `add` turns them on for one person in a role that does not. A choice that matches the
 * person's role is stored as no name at all, so a later change to the role moves everybody in it
 * who was not singled out. Twins: mockGoalPersonOn() and its neighbours in the Mock.
 */
function peopleList(v) {
  return Array.isArray(v) ? [...new Set(v.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean))] : [];
}
function personOn(st, username, profile) {
  if (st.drop.includes(username)) return false;
  if (st.add.includes(username)) return true;
  return st.levels.includes(levelOf(profile || {}));
}
function personSet(st, username) {
  return st.add.includes(username) ? "on" : st.drop.includes(username) ? "off" : "";
}
/* WHAT A REPLY CARRIES: the switch, the count, the role groups, and whether THIS reader has goals.
   Never `add` or `drop` — a member's boot reply is not where the list of exceptions goes. */
function publicSettings(st, on) {
  return { visible: st.visible, shown: st.shown, levels: st.levels.slice(), graceDays: st.graceDays, on: st.visible && on === true };
}
async function profileOf(username) {
  const rows = await sql`SELECT profile FROM people WHERE username = ${username}`;
  return (rows[0] && rows[0].profile) || {};
}
/* ONE READ OF THE PERSON, and none while goals are hidden or when they are named in a list. */
async function settingsFor(st, username) {
  if (!st.visible) return publicSettings(st, false);
  const named = personSet(st, username);
  if (named) return publicSettings(st, named === "on");
  return publicSettings(st, personOn(st, username, await profileOf(username)));
}
export async function goalsSettingsFor(username, held) {
  return settingsFor(await goalsSettings(held), String(username || "").trim().toLowerCase());
}

/* ---------- the deadline sweep ----------
 *
 * ONE STATEMENT, bounded by the index on (username, state, due), and idempotent: a second call
 * in the same second matches nothing. Inside asMaintenance() for the reason the header gives.
 * WRITE SIDE ONLY since C-12 (13 November 2026): the callers are saveGoalUpdate and
 * adminEditGoal. No reader calls this — a reader reports the same state through stateOnRead()
 * below and stores nothing.
 * THE DAY IS CHICAGO'S, passed in, never the database's (7 Oct 2026). `CURRENT_DATE` is the day in
 * the database's own zone, UTC on the live database, so from 7 pm Chicago (6 pm in winter) a goal due
 * that day was closed as Not Completed hours before its day ended. A goal due today is still current
 * until Chicago's day turns: todayIso() below, and mockGoalToday() in the Mock is the twin.
 */
async function closePastDue() {
  const today = todayIso();
  /* GOAL-GRACE: the day a goal is measured against is its due date plus the grace period, so
     inside the grace a past-due goal is still current — still the owner's to update or
     complete, and not yet counted as missed. */
  const { graceDays } = await goalsSettings();
  await asMaintenance(() => sql`
    UPDATE goals SET state = 'notcomplete', closed_at = NOW()
     WHERE state = 'active' AND due < (${today}::date - ${graceDays}::int)`);
}

/* ---------- the state a reader reports ----------
 *
 * WHAT A READER SHOWS FOR A GOAL WHOSE DEADLINE AND GRACE HAVE PASSED BUT WHICH NO WRITE HAS
 * CLOSED YET: Not Complete — the same answer closePastDue() would store, reached without
 * writing. `due` reaches every reader in this file as a YYYY-MM-DD string, and ISO days sort
 * lexicographically, so the test is the string form of the sweep's own arithmetic: a due day
 * earlier than today minus the grace period. The stored row is untouched, and when a write
 * next lands the transition the stored state and the reported state agree, because both come
 * from this one rule. `closed_at` is NOT invented here: it is stamped by the write that lands
 * the transition, as it always was — the day the system recorded the close, not the deadline. */
function stateOnRead(state, due, graceDays, today) {
  return state === "active" && due && due < addDays(today, -graceDays) ? "notcomplete" : state;
}

/* ---------- reading ----------
 *
 * `to_char(...)` RATHER THAN THE DRIVER'S DATE OBJECT. A DATE column comes back as a Date in
 * one driver and a string in another, and `new Date("2026-12-04")` parses as UTC and lands a
 * day early west of Greenwich — the rule repo/assets/js/pages/events.js:80-84 already states for
 * this codebase. Sending the day as a plain `YYYY-MM-DD` string means no reader has to know
 * which driver answered, and the client formats it with the local parse it already uses.
 */
async function goalsFor(username) {
  /* NO SWEEP ON A READ (C-12): the states below are the rule's, through stateOnRead, and
     opening this page rewrites nothing. The stored transition is the write side's alone. */
  const { graceDays } = await goalsSettings();
  const today = todayIso();
  const rows = await sql`
    SELECT g.id, g.username, g.title, g.info, g.dir, g.icon, g.pct, g.state, g.set_by,
           to_char(g.due, 'YYYY-MM-DD') AS due,
           to_char(g.started, 'YYYY-MM-DD') AS started,
           to_char(g.closed_at AT TIME ZONE 'America/Chicago', 'YYYY-MM-DD') AS closed_at,
           p.profile AS profile
      FROM goals g LEFT JOIN people p ON p.username = g.username
     WHERE g.username = ${username} AND g.state <> 'removed'
     ORDER BY g.due ASC, g.created_at ASC`;
  const ups = await updatesFor(rows.map((r) => r.id));
  const out = rows.map((r) => shapeGoal({ ...r, state: stateOnRead(r.state, r.due, graceDays, today) }, ups));
  return {
    cur: out.filter((g) => g.state === "active"),
    /* PAST IS NEWEST FIRST and current is soonest first, because they answer opposite
       questions: what is coming, and what just ended. */
    past: out.filter((g) => g.state !== "active").reverse(),
  };
}

/* THE UPDATES FOR A SET OF GOALS IN ONE STATEMENT, never one query per goal. Goals Progress
   opens with every active person's current goals on screen, so a per-goal read would be a
   hundred round trips on one page load. An empty id list short-circuits rather than sending
   `= ANY('{}')`, which is valid and pointless. */
async function updatesFor(ids) {
  const by = new Map();
  if (!ids.length) return by;
  const rows = await sql`
    SELECT u.goal_id, u.author, u.from_pct, u.to_pct, u.body,
           to_char(u.at AT TIME ZONE 'America/Chicago', 'YYYY-MM-DD') AS at,
           COALESCE(p.name, '') AS author_name
      FROM goal_updates u LEFT JOIN people p ON p.username = u.author
     WHERE u.goal_id = ANY(${ids})
     ORDER BY u.at DESC, u.id DESC`;
  for (const r of rows) {
    if (!by.has(r.goal_id)) by.set(r.goal_id, []);
    by.get(r.goal_id).push({
      author: r.author,
      /* THE DISPLAY NAME, resolved here, and the username beside it. The client decides whether
         to print "You" — it is the only half that knows who is reading — and it needs the
         username to make that comparison. shownName() is the site's one answer to "what do we
         call this person", nickname and all. */
      who: shownName(r.author_name || String(r.author).split("@")[0]),
      from: Number(r.from_pct), to: Number(r.to_pct),
      body: r.body || "", at: r.at,
    });
  }
  return by;
}

function shapeGoal(r, ups) {
  return {
    id: r.id, username: r.username, title: r.title || "", info: r.info || "",
    /* RESOLVED, NEVER RAW. "" is stored for "the person's own directorate" and is turned into
       one of GOAL_DIRS here — see familyOf() above for why this happens on the way out. */
    dir: teamId(r.dir) || familyOf(r.profile),
    icon: GOAL_ICONS.includes(r.icon) ? r.icon : "",
    due: r.due, started: r.started, closedAt: r.closed_at || "",
    setBy: r.set_by || "", pct: Number(r.pct) || 0, state: r.state,
    updates: ups.get(r.id) || [],
  };
}

/* ---------- dates ----------
 *
 * ONE SHAPE ACCEPTED, `YYYY-MM-DD`, which is what every date input on this site sends and what
 * the column stores. Anything else is refused by name rather than coerced: `new Date(x)` accepts
 * "next tuesday" as Invalid Date and "2026-13-45" as a date in 2027, and a deadline silently
 * moved is worse than a deadline refused.
 * COMPARED AS STRINGS, against the server's own today in the same shape. ISO dates sort
 * lexicographically, so this needs no timezone reasoning at all — which is the whole reason the
 * column is a DATE and the wire is a string.
 */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/* CHICAGO'S TODAY (7 Oct 2026). `new Date()`'s own getters read the host's zone, UTC on Netlify, so
   from 7 pm Chicago a deadline of today was refused as passed and a new goal was dated as started
   tomorrow. chiDay() asks the zone database for America/Chicago, as rewards and events do. */
function todayIso() { return chiDay(); }
function validDate(raw) {
  const s = String(raw == null ? "" : raw).trim();
  if (!DATE_RE.test(s)) return "";
  const [y, m, d] = s.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return "";
  /* The day has to exist: 2026-02-30 passes every test above. Built in UTC and read back in
     UTC so no timezone can shift it across a boundary. */
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) return "";
  return s;
}

/* ---------- the roll-up Goals Progress reads ----------
 *
 * EVERY ACTIVE PERSON IN SCOPE, including the ones with no goals, because "who has none" is the question
 * that screen is for. One read of the roster, one read of the goals, joined in memory: the
 * alternative is a correlated subquery per person on a table this organisation writes a few
 * hundred rows to.
 * TEST ACCOUNTS ARE NOT IN THE ROSTER (C-12, 13 November 2026 — REPORTING-ACCURACY R-5).
 * SPILL's reporting counts nobody flagged as a test account; Connect's flag is the same idea,
 * isTestProfile() on the profile. A test account is not a person a director reports on, so it
 * is in neither this roster nor the export's below — the two read the SAME population, which
 * is the point of the ruling — and its goals move no total here. adminGoalsFor still reads
 * one named person's goals, test account included: that is a record lookup, not a count.
 * AND NO SWEEP (R-1): the states counted below are stateOnRead()'s, so the totals an
 * administrator sees are the day's, not the opening's.
 */
async function progress(st, scope) {
  const people = (await sql`
    SELECT username, name, profile FROM people WHERE active = TRUE ORDER BY username`)
    .filter((p) => trainInScope(scope, p) && !isTestProfile(p.profile));
  const names = people.map((p) => p.username);
  const rows = names.length ? await sql`
    SELECT g.id, g.username, g.title, g.info, g.dir, g.icon, g.pct, g.state, g.set_by,
           to_char(g.due, 'YYYY-MM-DD') AS due,
           to_char(g.started, 'YYYY-MM-DD') AS started,
           to_char(g.closed_at AT TIME ZONE 'America/Chicago', 'YYYY-MM-DD') AS closed_at
      FROM goals g
     WHERE g.state <> 'removed' AND g.username = ANY(${names})
     ORDER BY g.due ASC, g.created_at ASC` : [];
  const ups = await updatesFor(rows.map((r) => r.id));
  const byUser = new Map();
  for (const r of rows) {
    if (!byUser.has(r.username)) byUser.set(r.username, []);
    byUser.get(r.username).push(r);
  }
  const today = todayIso();
  /* SEVEN DAYS, counted on the string, for the reason validDate() gives. A date that many days
     ahead is computed once rather than per goal. */
  const soonBy = addDays(today, 7);
  const out = [];
  const totals = { goals: 0, people: 0, soon: 0, notComplete: 0, roster: people.length };
  for (const p of people) {
    /* THE REPORTED STATE, not the stored one: a goal past its deadline and grace counts as
       Not Complete here whether or not a write has landed the transition yet (stateOnRead). */
    const mine = (byUser.get(p.username) || [])
      .map((r) => ({ ...r, state: stateOnRead(r.state, r.due, st.graceDays, today) }));
    const prof = p.profile || {};
    const cur = mine.filter((r) => r.state === "active").map((r) => shapeGoal({ ...r, profile: prof }, ups));
    const notComplete = mine.filter((r) => r.state === "notcomplete").length;
    /* DUE IN 7 DAYS MEANS DUE IN THE NEXT 7 DAYS (C-12 — REPORTING-ACCURACY R-3). A goal
       already overdue is inside its grace, not due soon: it is the figure an administrator
       most needs told apart from this one, so the tile's lower bound is today. */
    const soon = cur.filter((g) => g.due >= today && g.due <= soonBy).length;
    let last = "";
    for (const g of cur) if (g.updates[0] && g.updates[0].at > last) last = g.updates[0].at;
    const avg = cur.length ? Math.round(cur.reduce((s, g) => s + g.pct, 0) / cur.length) : 0;
    out.push({
      username: p.username,
      name: shownName(p.name || p.username.split("@")[0]),
      title: prof.internalTitle || "",
      area: areaOf(prof) || "",
      /* THE FREE-TEXT CELL AS WELL AS THE ASSIGNED ID, and they are not the same field. `area` is
         the assignment only a super admin writes and is what GROUPS this screen; `directorate` is
         the roster cell, and it is what the client's own scopeRoster()/canTouch() compares to
         decide which people a director may act on at all. Sending only the first would have made
         Goals Progress invent a second scoping rule — the thing S2 was raised for. */
      directorate: prof.directorate || "",
      family: familyOf(prof),
      /* GOALS-ROLE: whether this person has goals, and whether by role ("") or by name ("on" or
         "off"), for the flag on their row. Not joined to `visible`: the switch for everybody is
         shown once, in the settings, rather than on every row. */
      goalsOn: personOn(st, p.username, prof), goalsSet: personSet(st, p.username),
      n: cur.length, avg, soon, last, notComplete, goals: cur,
    });
    totals.goals += cur.length;
    if (cur.length) totals.people += 1;
    totals.soon += soon;
    totals.notComplete += notComplete;
  }
  return { people: out, totals, today };
}

/* ---------- the export adminGoalsExport hands over ----------
 *
 * EVERY GOAL, NOT ONLY THE CURRENT ONES. progress() above answers the screen, which shows current
 * goals; a report also needs what was completed and what ended Not Complete. Removed goals stay out,
 * as they do from every reader in this file.
 * THE ROSTER IS NARROWED HERE, BEFORE ANY GOAL IS READ, so a goal outside the caller's scope is never
 * selected at all — the reply is the file, and a file is not presentation.
 * ACTIVE PEOPLE ONLY, the same roster Goals Progress and the training export read.
 * THE POPULATIONS ARE THE SCREEN'S, THE COUNTS ARE NOT (C-12, 13 November 2026 —
 * REPORTING-ACCURACY R-2). Same roster (active, in scope, no test accounts — progress()
 * above), and each goal carries the same reported state the screen shows, through
 * stateOnRead() rather than a sweep. What differs is which goals the headline count covers,
 * and that difference is deliberate — a workbook reconciling a term needs the ended goals
 * the screen's Current goals tile leaves out — so both surfaces now SAY so in words: the
 * screen under its tiles, the workbook on its About tab. Neither number is renamed into
 * the other's.
 */
async function exportRows(st, scope) {
  const people = (await sql`
    SELECT username, name, profile FROM people WHERE active = TRUE ORDER BY username`)
    .filter((p) => trainInScope(scope, p) && !isTestProfile(p.profile));
  const names = people.map((p) => p.username);
  const rows = names.length ? await sql`
    SELECT g.id, g.username, g.title, g.info, g.dir, g.icon, g.pct, g.state, g.set_by,
           to_char(g.due, 'YYYY-MM-DD') AS due,
           to_char(g.started, 'YYYY-MM-DD') AS started,
           to_char(g.closed_at AT TIME ZONE 'America/Chicago', 'YYYY-MM-DD') AS closed_at,
           COALESCE(s.name, '') AS set_by_name
      FROM goals g LEFT JOIN people s ON s.username = g.set_by
     WHERE g.state <> 'removed' AND g.username = ANY(${names})
     ORDER BY g.due ASC, g.created_at ASC` : [];
  const ups = await updatesFor(rows.map((r) => r.id));
  const byUser = new Map();
  for (const r of rows) {
    if (!byUser.has(r.username)) byUser.set(r.username, []);
    byUser.get(r.username).push(r);
  }
  let goals = 0;
  const today = todayIso();
  const out = people.map((p) => {
    const prof = p.profile || {};
    const mine = (byUser.get(p.username) || []).map((r) => ({
      ...shapeGoal({ ...r, profile: prof, state: stateOnRead(r.state, r.due, st.graceDays, today) }, ups),
      /* The setter's display name, resolved here because the setter may be outside the caller's scope
         and so absent from the people this reply carries. */
      setByName: r.set_by ? shownName(r.set_by_name || String(r.set_by).split("@")[0]) : "",
    }));
    goals += mine.length;
    return {
      username: p.username,
      name: shownName(p.name || p.username.split("@")[0]),
      title: prof.internalTitle || "",
      area: areaOf(prof) || "",
      directorate: prof.directorate || "",
      goalsOn: personOn(st, p.username, prof),
      goals: mine,
    };
  });
  return { people: out, goals };
}

/* ---------- the actions ---------- */

export const goalRoutes = {
  /* ---------- myGoals · tier `user` ----------
     Your own goals and nobody else's: the username comes off the session and there is no way to
     name another one. The settings ride along so the Training page knows how many to show
     without a second call.
     HIDDEN IS ENFORCED HERE. While `visible` is false a non-admin gets two empty lists — see
     the file header. A director gets the real answer either way, which is what lets them load a
     term of goals before the feature is unveiled.
     AND SO IS OFF (GOALS-ROLE): `on` is false for a member whose role or name has no goals, and
     they get the same two empty lists. Their goals are kept, not touched. */
  myGoals: {
    tier: "user",
    async run({ session }) {
      const settings = await goalsSettingsFor(session.u);
      if (!settings.on && !session.a) return ok({ goals: { cur: [], past: [] }, settings });
      return ok({ goals: await goalsFor(session.u), settings });
    },
  },

  /* ---------- saveGoalUpdate · tier `user`, own goal — or admin, anyone's ----------
     His rulings of 2 October: the owner may update and complete their own goal, and a director
     may update anyone's. So the tier is `user` and the ownership test is inside, which is the
     only shape that expresses "yours, or anybody's if you are a director".
     THE REFUSAL IS THE SERVER'S, not a hidden button. A member who hand-makes this request for
     somebody else's goal id is refused here, and the Mock refuses it with the same sentence. */
  saveGoalUpdate: {
    tier: "user",
    async run({ body, session }) {
      const id = String(body.goalId || "");
      /* A SAVE APPLIES THE DEADLINE RULE A READ APPLIES, so a goal past its day answers the same whether or not anything
         read it first, a dialog opened before the deadline included. */
      await closePastDue();
      const rows = await sql`SELECT username, pct, state, title FROM goals WHERE id = ${id}`;
      /* A REMOVED GOAL IS GONE TO EVERY CALLER, so it answers as one that never existed. */
      if (!rows.length || rows[0].state === "removed") return no(MSG.noGoal());
      const g = rows[0];
      if (g.username !== session.u && !session.a) return no(MSG.notYours());
      /* GOALS-ROLE: a member whose goals are off is refused here too, not only shown nothing. */
      const settings = await goalsSettingsFor(session.u);
      if (!settings.on && !session.a) return no(MSG.goalsOff());
      if (g.state !== "active") {
        /* GOAL-GRACE, the companion ruling (11 November 2026): past the deadline and the grace
           period the goal has ended for its owner and for directors — but a SUPER ADMIN may
           still mark it complete, and only complete. It is recorded the way every completion
           here is recorded: an update row under the actor's name, and this action's log line in
           Change History, which stamps who acted and when. No reward: it is an admin action,
           and a director moving somebody's bar already earns nobody anything. */
        if (g.state === "notcomplete" && body.complete === true && isSuperTier(session.t)) {
          const lateNote = plain(body.body, CAP_BODY);
          const lateFrom = Number(g.pct) || 0;
          const { rigOverlap } = await import("./people.mjs");
          const rigWrote2 = await rigOverlap(body);
          let tookLate;
          try {
            tookLate = await sql`
              WITH moved AS (
                UPDATE goals SET pct = 100, state = 'complete', closed_at = NOW()
                 WHERE id = ${id} AND state = 'notcomplete'
                RETURNING id
              )
              INSERT INTO goal_updates (goal_id, author, from_pct, to_pct, body)
              SELECT id, ${session.u}::text, ${lateFrom}::int, 100, ${lateNote}::text FROM moved
              RETURNING goal_id`;
          } finally { rigWrote2(); }
          if (!tookLate.length) return no(MSG.ended());
          return ok({
            goals: await goalsFor(g.username), settings, rewards: [], rewardWhy: null,
            _log: {
              target: id,
              summary: fmt("srv:goals:log-marked-complete-late",
                "{who}: a goal marked complete after the deadline", { who: g.username }),
              prev: { pct: lateFrom, state: "notcomplete" },
              next: { pct: 100, state: "complete" },
            },
          });
        }
        return no(MSG.ended());
      }
      const note = plain(body.body, CAP_BODY);
      const complete = body.complete === true;
      /* A MOVE OF THE BAR IS A CHANGE AND SO IS A NOTE; NEITHER IS REQUIRED ALONE. What is
         refused is an update that says nothing: no words, the bar where it already was, and not
         marked complete. `pct` is clamped rather than refused — a slider cannot send 140, and a
         request that does is asking for 100. */
      const seen = Number(g.pct) || 0;
      const want = Number.isFinite(Number(body.pct)) ? Math.max(0, Math.min(100, Math.trunc(Number(body.pct)))) : seen;
      const to = complete ? 100 : want;
      if (!note && to === seen && !complete) return no(MSG.nothingToSave());
      /* THE WRITE RE-READS THE GOAL, in one statement. The state read above is what this request saw; another request may
         have ended or removed the goal since, and only a goal still active and still in its day takes the change. Complete
         sets 100% and the time together, and the update row exists only if the goal took the change. */
      const { rigOverlap } = await import("./people.mjs");
      const rigWrote = await rigOverlap(body);
      let took;
      try {
        took = await sql`
          WITH cur AS (
            SELECT id, pct FROM goals WHERE id = ${id} AND state = 'active' AND due >= (${todayIso()}::date - ${settings.graceDays}::int) FOR UPDATE
          ), moved AS (
            UPDATE goals g SET pct = ${to}::int,
                   state = CASE WHEN ${complete}::boolean THEN 'complete' ELSE g.state END,
                   closed_at = CASE WHEN ${complete}::boolean THEN NOW() ELSE g.closed_at END
              FROM cur WHERE g.id = cur.id
            RETURNING g.id, cur.pct AS from_pct
          )
          INSERT INTO goal_updates (goal_id, author, from_pct, to_pct, body)
          SELECT id, ${session.u}::text, from_pct, ${to}::int, ${note}::text FROM moved
          RETURNING from_pct`;
      } finally { rigWrote(); }
      if (!took.length) {
        const now = await sql`SELECT state FROM goals WHERE id = ${id}`;
        return no(!now.length || now[0].state === "removed" ? MSG.noGoal() : MSG.ended());
      }
      const from = Number(took[0].from_pct) || 0;
      /* THE WHOLE LIST BACK, not the one row. Completing a goal moves it from `cur` to `past`,
         so the screen that called this has to redraw both; handing back one goal would make the
         client re-derive which list it belongs to, which is the server's own rule to apply. */
      /* GOAL REWARDS, his round-4 rule — the OWNER's own update only; a director moving
         somebody's bar earns nobody anything. Progress pays once per goal per Chicago week and
         completion once per distinct goal, inside any weekly limit he sets (none to start, REWARDS-7OCT
         round 5; netlify/lib/rewards.mjs, rewardGoal). When the owner's update pays nothing,
         `rewardWhy` says why — too small to count, rewarded already, or a limit — for the member's note. */
      const mine = g.username === session.u;
      const rw = mine ? await rewardGoal(session.u, { id, title: g.title }, { note, from, to, complete }) : { rows: [], why: "" };
      const rewards = rw.rows;
      const goals = await goalsFor(g.username);
      return ok({
        goals, settings, rewards,
        rewardWhy: rw.why ? { why: rw.why, n: rw.n || 0, chars: rw.chars, step: rw.step, ref: id } : null,
        _log: {
          target: id,
          /* THE SUMMARY IS A KEYED SENTENCE, not a built string, for the reason every other
             `_log.summary` on this site is one (adminRestoreBackup's pair is the precedent):
             a director reads this line in Change History, so it is copy, and copy that is not
             behind a key cannot reach the review. Its twin is the same key in the Mock. */
          summary: complete
            ? fmt("srv:goals:log-marked-complete", "{who}: a goal marked complete", { who: g.username })
            : fmt("srv:goals:log-moved", "{who}: a goal moved from {from}% to {to}%",
                  { who: g.username, from, to }),
          prev: { pct: from, state: g.state },
          next: { pct: to, state: complete ? "complete" : g.state },
        },
      });
    },
  },

  /* ---------- adminGoalsProgress · tier `admin` ----------
     The whole screen in one reply: every active person in scope, their current goals, and the four
     totals the page opens with. A read, so no row in the change log. */
  adminGoalsProgress: {
    tier: "admin",
    async run({ session }) {
      const st = await goalsSettings();
      const scope = await trainScope(session);
      return ok({ ...(await progress(st, scope)), settings: await settingsFor(st, session.u) });
    },
  },

  /* ---------- adminGoalsFor · tier `admin` ----------
     One person's goals, for the Goals fold on their page. Same shape myGoals answers with, so
     the row renderer is the same code on both screens.
     NOT GATED ON `visible`, deliberately, and this is the pair of myGoals' gate: a director
     reads goals before members ever see them, which is the whole reason the feature can ship
     hidden and be loaded with a term's work first. */
  adminGoalsFor: {
    tier: "admin",
    async run({ body, session }) {
      const u = String(body.username || "").trim().toLowerCase();
      const who = await sql`SELECT username, profile FROM people WHERE username = ${u}`;
      if (!who.length) return no(MSG.noAccount(u));
      const st = await goalsSettings();
      /* GOALS-ROLE: whether this person has goals, and whether by role ("") or by name. */
      const person = { on: personOn(st, u, who[0].profile || {}), set: personSet(st, u) };
      return ok({ goals: await goalsFor(u), settings: await settingsFor(st, session.u), person });
    },
  },

  /* ---------- adminGoalsExport · tier `admin` ----------
     Goals Progress as a file: every active person in the caller's scope with all of their goals,
     current and past, and every update on each. The workbook is built in the browser.
     SCOPED ON THE SERVER, by the same directorate rule as Goals Progress. This reply is a copy
     that leaves the building, so it carries only the people the caller may act on. `scope` comes
     back so the file can say which directorates it covers.
     AN EXPORT IS AN ACT, NOT A LOOK: `_log.export` gives it one row in the change log with the counts,
     and nothing out of the file. */
  adminGoalsExport: {
    tier: "admin",
    async run({ session }) {
      const st = await goalsSettings();
      const scope = await trainScope(session);
      const data = await exportRows(st, scope);
      return ok({
        people: data.people, today: todayIso(), scope: scope === null ? "" : scope,
        _log: {
          export: true,
          summary: fmt("srv:goals:log-export", "{n} goals for {p} people", { n: data.goals, p: data.people.length }),
          next: { rows: data.goals, people: data.people.length },
        },
      });
    },
  },

  /* ---------- adminAddGoals · tier `admin` ----------
     One INSERT per row, ALL IN ONE TRANSACTION. Bulk add is the only way goals arrive, and a
     partial add is the worst outcome available: a director who picked eleven people and three
     goals cannot tell twenty-eight rows from thirty-three by looking, so a failure halfway
     through leaves a mess nobody can find. Either every row lands or none does.
     EVERY ROW IS VALIDATED BEFORE THE FIRST ONE IS WRITTEN, for the same reason — the refusal
     names which goal is wrong while nothing has been written, rather than after seven of them
     have. */
  adminAddGoals: {
    tier: "admin",
    async run({ body, session }) {
      const rows = Array.isArray(body.rows) ? body.rows : [];
      if (!rows.length) return no(MSG.pickPerson());
      const today = todayIso();
      const clean = [];
      const seenUsers = new Set();
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i] || {};
        const n = i + 1;
        const u = String(r.username || "").trim().toLowerCase();
        if (!u) return no(MSG.pickPerson());
        const title = plain(r.title, CAP_TITLE);
        if (!title) return no(MSG.needName(n));
        const due = String(r.due == null ? "" : r.due).trim();
        if (!due) return no(MSG.needDue(n));
        const iso = validDate(due);
        if (!iso) return no(MSG.badDate());
        if (iso < today) return no(MSG.duePassed(n));
        const dir = String(r.dir == null ? "" : r.dir).trim();
        if (dir && !teamId(dir)) return no(MSG.notAFamily(dir));
        /* THE ICON, from the goals template's Icon column (his request of 7 Oct 2026: "redo the import spreadsheet to have
           all of these additional options"); "" draws the first, as everywhere else. Twin in the Mock, the same sentence. */
        const icon = String(r.icon == null ? "" : r.icon).trim();
        if (icon && !GOAL_ICONS.includes(icon)) return no(MSG.notAnIcon());
        clean.push({ username: u, title, info: plain(r.info, CAP_INFO), due: iso, dir, icon });
        seenUsers.add(u);
      }
      /* THE ACCOUNTS, CHECKED AS A SET BEFORE ANYTHING IS WRITTEN. The foreign key would refuse
         an unknown username too, but it would do it as a thrown constraint error halfway
         through — a 500 where a sentence naming the person belongs. */
      const known = new Set((await sql`
        SELECT username FROM people WHERE username = ANY(${[...seenUsers]})`).map((x) => x.username));
      for (const r of clean) if (!known.has(r.username)) return no(MSG.noAccount(r.username));
      /* WHO SET IT, as a display name, because that is what the pop-up prints: "Set by Robin
         Alvarado". Stored rather than joined at read time on purpose — a goal records who set it
         at the time, and that sentence should not change when somebody's roster name does. */
      const me = await sql`SELECT name, username FROM people WHERE username = ${session.u}`;
      const setBy = shownName((me[0] && me[0].name) || String(session.u).split("@")[0]);
      /* ONE STATEMENT, WHICH IS AS CLOSE TO A TRANSACTION AS THIS BACKEND HAS, and the reason
         is measured rather than stylistic: netlify/lib/db.mjs exposes a tagged template and
         nothing else, and on the deployed site every statement is its own HTTPS round trip
         through @netlify/database — a driver that cannot span a BEGIN at all (the F1-2 note
         above adminRestoreBackup in netlify/actions/content.mjs states it in full). A `BEGIN`,
         a loop of INSERTs and a `COMMIT` would therefore be thirty-three independent writes
         wearing a transaction's clothes, and a failure on the twentieth would leave nineteen
         goals a director cannot tell from thirty-three by looking.
         `jsonb_to_recordset` MATCHES BY NAME, so every field below is spelled exactly as its
         column is; a short key inserts a row of nulls and the not-null constraint is the only
         thing that would say so. The ids are minted here, one per row, because `randomId()` is
         this codebase's own id and nothing in Postgres should be inventing a second kind.
         `due` ARRIVES AS text AND IS CAST, which is the one column that needs saying: the
         recordset's declared type has to be what the JSON actually holds. */
      const payload = clean.map((r) => ({
        id: randomId(12), username: r.username, title: r.title,
        info: r.info, dir: r.dir, icon: r.icon, due: r.due, set_by: setBy,
      }));
      await sql`
        INSERT INTO goals (id, username, title, info, dir, icon, due, started, set_by)
        SELECT id, username, title, info, dir, icon, due::date, ${today}::date, set_by
          FROM jsonb_to_recordset(${JSON.stringify(payload)}::jsonb)
            AS t(id text, username text, title text, info text, dir text, icon text, due text, set_by text)`;
      return ok({
        added: clean.length, people: seenUsers.size,
        _log: {
          target: clean.length === 1 ? clean[0].username : "",
          /* THREE KEYS, BECAUSE ENGLISH HAS THREE SHAPES HERE and a template with "{n} goal(s)"
             in it is a sentence nobody wrote. One goal is necessarily one person — a row is a
             person and a goal — so the four combinations collapse to three. The same three keys
             and the same three templates are in the Mock. */
          summary: clean.length === 1
            ? fmt("srv:goals:log-added-one", "Added 1 goal for 1 person")
            : seenUsers.size === 1
              ? fmt("srv:goals:log-added-one-person", "Added {n} goals for 1 person", { n: clean.length })
              : fmt("srv:goals:log-added-many", "Added {n} goals for {m} people",
                    { n: clean.length, m: seenUsers.size }),
          next: { goals: clean.length, people: seenUsers.size },
        },
      });
    },
  },

  /* ---------- adminEditGoal · tier `admin` ----------
     The four fields a director can correct after the fact. Progress is NOT one of them: moving
     somebody's progress bar is an update and goes through saveGoalUpdate, which leaves a line in
     the trail saying who moved it and from what. A silent edit of `pct` here would be the one
     change to a goal with no record of itself.
     ONLY WHAT WAS SENT. A field absent from the body is left alone rather than blanked, so a
     form that only carries the deadline cannot wipe the Information. */
  adminEditGoal: {
    tier: "admin",
    async run({ body }) {
      const id = String(body.goalId || "");
      /* The deadline rule a read applies, so a later date on a goal past its day does not revive it. */
      await closePastDue();
      const rows = await sql`
        SELECT id, title, info, dir, icon, to_char(due, 'YYYY-MM-DD') AS due, state FROM goals WHERE id = ${id}`;
      if (!rows.length || rows[0].state === "removed") return no(MSG.noGoal());
      const was = rows[0];
      const next = {};
      if (body.title !== undefined) {
        const t = plain(body.title, CAP_TITLE);
        if (!t) return no(MSG.editNeedName());
        next.title = t;
      }
      if (body.info !== undefined) next.info = plain(body.info, CAP_INFO);
      if (body.due !== undefined) {
        const raw = String(body.due == null ? "" : body.due).trim();
        if (!raw) return no(MSG.editNeedDue());
        const iso = validDate(raw);
        if (!iso) return no(MSG.badDate());
        /* A PAST DEADLINE IS REFUSED ON AN ACTIVE GOAL AND ALLOWED ON AN ENDED ONE. Setting one
           in the past on a live goal would hand it straight to the sweep and read as the save
           having deleted it; correcting the recorded deadline of something that already ended is
           an ordinary fix. */
        if (was.state === "active" && iso < todayIso()) return no(MSG.editDuePassed());
        next.due = iso;
      }
      if (body.dir !== undefined) {
        const d = String(body.dir == null ? "" : body.dir).trim();
        if (d && !teamId(d)) return no(MSG.notAFamily(d));
        next.dir = d;
      }
      if (body.icon !== undefined) {
        const ic = String(body.icon == null ? "" : body.icon).trim();
        if (ic && !GOAL_ICONS.includes(ic)) return no(MSG.notAnIcon());
        next.icon = ic;
      }
      if (!Object.keys(next).length) return no(MSG.editNoChange());
      /* COALESCE RATHER THAN A BUILT STATEMENT. The `sql` tag parameterises every interpolation
         and never interpolates text, so a column list assembled from the keys above could not be
         spliced in; passing null for "leave it alone" is the shape that works with one
         statement and no string building. */
      const pick = (k) => (next[k] === undefined ? null : next[k]);
      const { rigOverlap } = await import("./people.mjs");
      const rigWrote = await rigOverlap(body);
      let edited;
      try {
        edited = await sql`
          UPDATE goals SET
            title = COALESCE(${pick("title")}, title),
            info  = COALESCE(${pick("info")},  info),
            dir   = COALESCE(${pick("dir")},   dir),
            icon  = COALESCE(${pick("icon")},  icon),
            due   = COALESCE(${pick("due")}::date, due)
          WHERE id = ${id} AND state <> 'removed'
          RETURNING id`;
      } finally { rigWrote(); }
      if (!edited.length) return no(MSG.noGoal());
      const prev = {};
      for (const k of Object.keys(next)) prev[k] = was[k] == null ? "" : was[k];
      return ok({
        goal: id,
        _log: {
          target: id,
          summary: fmt("srv:goals:log-edited", "A goal edited: {fields}",
                        { fields: Object.keys(next).join(", ") }),
          prev, next,
        },
      });
    },
  },

  /* ---------- adminRemoveGoal · tier `admin` ----------
     His ruling of 3 October 2026: a director can remove a goal, for the one set by mistake or on
     the wrong person. ARCHIVED, NOT DELETED, by his standing rule that anything retired is kept:
     the row stays with state `removed` (migration 017 adds the value), its updates stay with it,
     and every reader above leaves it out. The edit log row records what it was before.
     ANY GOAL, CURRENT OR PAST — a mistake is still a mistake after its deadline has gone by. */
  adminRemoveGoal: {
    tier: "admin",
    async run({ body }) {
      const id = String(body.goalId || "");
      const rows = await sql`SELECT id, username, state FROM goals WHERE id = ${id}`;
      if (!rows.length || rows[0].state === "removed") return no(MSG.removeGone());
      const was = rows[0];
      const { rigOverlap } = await import("./people.mjs");
      const rigWrote = await rigOverlap(body);
      try {
        await sql`UPDATE goals SET state = 'removed' WHERE id = ${id}`;
      } finally { rigWrote(); }
      return ok({
        goal: id,
        _log: {
          target: id,
          summary: fmt("srv:goals:log-removed", "{who}: a goal removed", { who: was.username }),
          prev: { state: was.state }, next: { state: "removed" },
        },
      });
    },
  },

  /* ---------- adminSetGoalsSettings · tier `super` ----------
     SUPER, by his ruling of 3 September on Training Pages: the control that decides what every
     member sees is a super admin's. A director reads the state as a pill on the same screen and
     never meets a button they cannot use — the pairing Restore Points, Import Roster and
     Training Pages already carry.
     EVERY FIELD IS OPTIONAL AND ANY ONE MAY BE SENT ALONE, because each is its own decision:
     whether members see goals at all, how many of them at once, which role groups have them, and
     one person's own setting (GOALS-ROLE, 8 Oct 2026) — `person` with `on` true, false, or null
     for "their role decides". A choice that matches the person's role is stored as no name, so a
     later change to that role moves them with it. */
  adminSetGoalsSettings: {
    tier: "super",
    async run({ body, session }) {
      const was = await goalsSettings();
      const next = { ...was, levels: was.levels.slice(), add: was.add.slice(), drop: was.drop.slice() };
      if (body.visible !== undefined) {
        if (typeof body.visible !== "boolean") return no(MSG.shownOrHidden());
        next.visible = body.visible;
      }
      if (body.shown !== undefined) {
        if (!GOAL_SHOWN_CHOICES.includes(Number(body.shown))) return no(MSG.pickThreeFourFive());
        next.shown = Number(body.shown);
      }
      if (body.graceDays !== undefined) {
        if (!Number.isInteger(Number(body.graceDays)) || Number(body.graceDays) < 0 || Number(body.graceDays) > GOAL_GRACE_MAX) return no(MSG.graceWhole());
        next.graceDays = Number(body.graceDays);
      }
      if (body.levels !== undefined) {
        if (!Array.isArray(body.levels) || !body.levels.every((l) => GOAL_LEVELS.includes(l))) return no(MSG.pickRoles());
        next.levels = GOAL_LEVELS.filter((l) => body.levels.includes(l));
      }
      let who = "", prof = null;
      if (body.person !== undefined) {
        who = String(body.person || "").trim().toLowerCase();
        const rows = await sql`SELECT profile FROM people WHERE username = ${who}`;
        if (!rows.length) return no(MSG.noAccount(who));
        if (!(body.on === true || body.on === false || body.on === null)) return no(MSG.onOrOff());
        prof = rows[0].profile || {};
        next.add = next.add.filter((x) => x !== who);
        next.drop = next.drop.filter((x) => x !== who);
        const byRole = next.levels.includes(levelOf(prof));
        if (body.on === true && !byRole) next.add.push(who);
        if (body.on === false && byRole) next.drop.push(who);
      }
      await kvSet("goals_settings", { visible: next.visible, shown: next.shown, levels: next.levels, add: next.add, drop: next.drop, graceDays: next.graceDays });
      const word = (v) => (v ? "shown" : "hidden");
      const onWord = (v) => (v ? "on" : "off");
      const roles = (l) => (l.length ? l.join(", ") : fmt("srv:goals:log-levels-none", "none"));
      const view = (st) => ({ visible: st.visible, shown: st.shown, levels: st.levels, graceDays: st.graceDays });
      /* THE LOG NAMES WHAT CHANGED — one person's setting, the roles, the switch, or the count, in
         that order. A person's row carries their name and the two states, never the lists. */
      let prev, now, summary;
      if (who) {
        prev = { person: who, on: personOn(was, who, prof), set: personSet(was, who) };
        now = { person: who, on: personOn(next, who, prof), set: personSet(next, who) };
        summary = prev.on === now.on && !now.set
          ? fmt("srv:goals:log-person-role", "Goals for {who}: now set by their role", { who })
          : fmt("srv:goals:log-person", "Goals for {who}: {was} \u2192 {now}",
                { who, was: onWord(prev.on), now: onWord(now.on) });
      } else {
        prev = view(was);
        now = view(next);
        summary = prev.levels.join() !== now.levels.join()
          ? fmt("srv:goals:log-levels", "Roles with goals: {was} \u2192 {now}",
                { was: roles(prev.levels), now: roles(now.levels) })
          : prev.graceDays !== now.graceDays
            ? fmt("srv:goals:log-grace-days", "Goal grace period: {was} days \u2192 {now} days",
                  { was: prev.graceDays, now: now.graceDays })
          : was.visible === next.visible
            ? fmt("srv:goals:log-shown-count", "Goals shown at a time: {was} \u2192 {now}",
                  { was: was.shown, now: next.shown })
            : fmt("srv:goals:log-visible", "Goals for members: {was} \u2192 {now}",
                  { was: word(was.visible), now: word(next.visible) });
      }
      return ok({
        settings: await settingsFor(next, session.u),
        ...(who ? { person: { on: now.on, set: now.set } } : {}),
        _log: { target: "goals_settings", summary, prev, next: now },
      });
    },
  },
};
