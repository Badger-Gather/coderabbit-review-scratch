/* The key/value store, and the helpers every action group shares.
 *
 * Apps Script had two stores with two sets of limits — Script Properties at 9 KB a value and a
 * Media sheet at about 50 KB a cell — and several features were shaped around dodging them:
 * the resource list was cut into 8,000-character slices and reassembled on read, and the quick
 * checks were refused as a whole store rather than per module. Those limits are gone. The
 * slicing is not reproduced; the store-wide refusal for quick checks IS kept, because the Mock
 * enforces it and a demo that accepts what production refuses is the divergence this project
 * keeps paying for.
 */

import { sql } from "./db.mjs";
/* Only the zone name. netlify/lib/evtime.mjs imports nothing from here, so this is a one-way
   edge and not a cycle — and it is the reason there is one America/Chicago on this backend
   rather than two. See acadYear() below. */
import { TZ } from "./evtime.mjs";
import { INSTANCE } from "./instance.generated.mjs";
/* The warm hold for shared reads (netlify/lib/warmhold.mjs, 8 December 2026): kvSet and
   kvDel empty its note whenever the key written is one the note holds, so no save through
   these helpers can leave a shared read stale. warmhold.mjs imports nothing from here, so
   this edge is one-way. */
import { spoilShared } from "./warmhold.mjs";

export async function kvGet(key, fallback = null) {
  const rows = await sql`SELECT value FROM kv WHERE key = ${key}`;
  return rows.length ? rows[0].value : fallback;
}

export async function kvSet(key, value) {
  await sql`
    INSERT INTO kv (key, value, updated_at) VALUES (${key}, ${JSON.stringify(value)}::jsonb, NOW())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
  await spoilShared(key);
  return value;
}

export async function kvDel(key) {
  await sql`DELETE FROM kv WHERE key = ${key}`;
  await spoilShared(key);
}

/* Rows whose key starts with a prefix, key ascending. The announcement and shoutout keys embed
   an ISO timestamp — `ann:<ts>_<id>` — so ascending key order IS chronological order without
   parsing a date, which is how the sheet version worked and why the key looks like that. */
export async function kvPrefix(prefix) {
  return sql`SELECT key, value FROM kv WHERE key LIKE ${prefix + "%"} ORDER BY key ASC`;
}

/* Keys only. The image sweep decides what to delete from the key alone, so it must never load
   the images to make that decision. */
export async function kvPrefixKeys(prefix) {
  const rows = await sql`SELECT key FROM kv WHERE key LIKE ${prefix + "%"} ORDER BY key ASC`;
  return rows.map((r) => r.key);
}

/* ---------- shared rules ---------- */

/* S5's ONE PREDICATE, and it lives here because it now has doors in two action files.
 *
 * It was written in netlify/actions/people.mjs on 11 August 2026 for the three doors that file
 * owns; the S5 header there still carries the full reasoning and the history. It moved here on
 * 16 September 2026, when the whole-site restore in netlify/actions/content.mjs became the fifth
 * door (SCHEMA-1) — a second copy of "what counts as the last one" is exactly the drift S5 was
 * written to stop, and content.mjs cannot import people.mjs because people.mjs already imports
 * content.mjs for `parseCsv`. This file is where the helpers every action group shares live, and
 * it already has `sql`, so the predicate travels and the doors stay where they are.
 *
 * `changes` is the state each named person would be LEFT IN — tier and active together, because
 * either one alone empties the tier — so a caller passes what it is about to write rather than
 * what it is doing, and one demotion cancelled by one promotion in the same file is not a
 * refusal. An organisation already at zero supers is not blocked: the guard protects the last
 * one, it does not invent one. */
/* THE WEB ADMINISTRATOR (Nicholas's direction, 14 November 2026). A fourth tier above super
 * admin, stored as "webadmin" in the same people.tier column. A web administrator holds every
 * super admin capability, so every "may a super do this" question in the codebase is asked
 * through isSuperTier rather than by comparing against "super" alone — the comparisons that
 * must tell the two apart (who may change whose tier) live in people.mjs and read the raw
 * values. Designation is pinned to ONE ACCOUNT, not to the tier: only WEB_ADMIN_ACCOUNT can
 * grant or revoke the tier, and that account's own tier and active flag do not move through
 * any door (people.mjs holds the predicate; content.mjs holds the restore half). */
export const WEB_ADMIN_TIER = "webadmin";
/* The account is the instance's own fact, from the organisation config (generated into
 * instance.generated.mjs): each instance names its own operator, and instance #1's value
 * is the account this line named before the config existed. Multi-organisation Phase 1. */
export const WEB_ADMIN_ACCOUNT = INSTANCE.operator.account;
export const isSuperTier = (t) => t === "super" || t === WEB_ADMIN_TIER;

/* The last-super rule, and it counts the SUPER tier only, as it always has (AUDIT-5's
   promise: a super admin always remains). The Web Administrator sits above this guard,
   not inside it: the tier is held by the designation pin in people.mjs, and counting it
   here would let the last super admin be removed whenever a web administrator exists —
   the state this rule exists to prevent. (WEB-ADMIN-TIER, 14 November 2026.) */
export async function wouldEmptySuper(changes) {
  const rows = await sql`SELECT username, tier, active FROM people`;
  const after = new Map(rows.map((r) => [r.username, { tier: r.tier, active: r.active }]));
  if (![...after.values()].some((p) => p.tier === "super" && p.active)) return false;
  for (const c of changes || []) after.set(c.username, { tier: c.tier, active: c.active });
  return ![...after.values()].some((p) => p.tier === "super" && p.active);
}

/* July starts a new academic year. Every progress read and write is namespaced by it, so
   1 July is a change of key and not a job that runs: the new year reads empty and last year
   stays readable. Twin: acadYear in repo/assets/js/app.js.
 *
 * IT FLIPS AT CHICAGO MIDNIGHT, NOT AT THE SERVER'S. DATA-008, 3 September 2026.
 * `getMonth()` and `getFullYear()` read the HOST's zone, and Netlify runs UTC — so the academic
 * year turned over at 00:00 UTC on 1 July, which is 19:00 on 30 June in Madison. For five hours
 * every summer the site would have shown the new year's empty progress to somebody sitting in
 * the office on the last evening of the old one, and a completion ticked in that window would
 * have been filed under the wrong year for ever, because the year is part of the key. It is not
 * a display bug: `bagForYear`, `itemsFor`, the training matrix and the start-of-year checklist
 * are all namespaced by this number.
 *
 * Nothing else on this site reads the host's zone: events have asked the zone database for
 * America/Chicago since evtime.mjs was written, and the reasoning there — "Netlify runs UTC; a
 * developer's machine does not" — is this function's reasoning too. It was simply the one place
 * that had not been moved.
 *
 * THE ZONE NAME HAS ONE HOME, and it is evtime.mjs's `TZ`. A second copy of a time zone is the
 * defect class this repo keeps paying for, and it would be invisible for a year at a time.
 *
 * Intl with a named zone is correct by definition and needs no DST table of its own — the same
 * argument evtime.mjs makes, and the reason neither file has one. */
/* THE YEAR BOUNDARY — ONE DECLARATION, READ BY EVERYTHING BELOW.
 * Wired 16 September 2026. Until then `>= 7` was written out at three sites in this file and
 * four in the Mock, so the date the year turns over was a literal repeated seven times with
 * nothing checking they agreed — the defect class this repo keeps paying for, and one that
 * would be invisible for a year at a time.
 *
 * 1 July is Badger Supports' funder's fiscal boundary. It is not a law of nature, and it is
 * the single thing another organisation is most likely to need different. Its twin lives
 * beside SITE_TZ in repo/assets/js/app.js and the two must agree: the year is part of the
 * progress key, so a disagreement files a member's work under a year the other half cannot
 * read. org/badger-supports.json carries them as year.boundaryMonth and year.boundaryDay,
 * generated into instance.generated.mjs, and this code reads them from there — the
 * archived starter kit's org.config.json (16 September 2026) is where the shape came
 * from; until Phase 1 that file was a record of the intent rather than something read.
 *
 * DAY GRANULARITY IS REAL, not decorative. `{month: 7, day: 1}` behaves exactly as `>= 7` did,
 * which is why this change is safe; `{month: 8, day: 15}` turns the year over on 15 August. */
export const YEAR_BOUNDARY = { month: INSTANCE.year.boundaryMonth, day: INSTANCE.year.boundaryDay };
export const onOrAfterYearBoundary = (month, day = 1) =>
  month > YEAR_BOUNDARY.month ||
  (month === YEAR_BOUNDARY.month && day >= YEAR_BOUNDARY.day);

const ACAD_DTF = new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
export function acadYear(now = new Date()) {
  const p = {};
  for (const part of ACAD_DTF.formatToParts(now instanceof Date ? now : new Date(now))) p[part.type] = part.value;
  const year = Number(p.year), month = Number(p.month), day = Number(p.day);
  /* If the zone lookup ever fails to produce numbers, fall back to the host clock rather than
     returning NaN — a wrong year is recoverable and a NaN key is not. */
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    const d = now instanceof Date ? now : new Date(now);
    return onOrAfterYearBoundary(d.getMonth() + 1, d.getDate()) ? d.getFullYear() : d.getFullYear() - 1;
  }
  return onOrAfterYearBoundary(month, Number.isFinite(day) ? day : 1) ? year : year - 1;
}

/* A due date written "MM-DD" resolves inside the academic year, not the calendar year:
   "09-15" in 2026 is 15 September 2026, but "02-01" is 1 February 2027. */
export function dueDate(mmdd, year) {
  const m = /^(\d{2})-(\d{2})$/.exec(String(mmdd || ""));
  if (!m) return null;
  const mm = Number(m[1]), dd = Number(m[2]);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  return new Date(onOrAfterYearBoundary(mm, dd) ? year : year + 1, mm - 1, dd);
}

export function isOverdue(due) {
  if (!due) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return due < today;
}

/* "Firstname (Nickname) Lastname" -> shown "Nickname Lastname", roster spelling kept.
   Parsed, never listed: hardcoding the people who have one today means the next one is
   invisible until somebody edits code. A parenthesised run is rejected unless it is one or two
   words with no slash, comma, digit, dot or at-sign — so "(he/him)", "(interim)" and "(UHS)"
   are left alone, because a wrong guess renames a person on their own profile. */
export function nickParts(raw) {
  const t = String(raw || "").replace(/\s+/g, " ").trim();
  const m = /^(.+?)\s*\(([^()]{1,40})\)\s*(.+)$/.exec(t);
  if (!m) return { shown: t, roster: "" };
  const nick = m[2].trim();
  if (!nick || nick.split(" ").length > 2 || /[/,0-9.@]/.test(nick)) return { shown: t, roster: "" };
  return { shown: `${nick} ${m[3].trim()}`.replace(/\s+/g, " ").trim(), roster: t };
}
export const shownName = (raw) => nickParts(raw).shown;
/* A TEST ACCOUNT (AM7-2, amendment 7, 5 Oct 2026). Marked by a super admin (adminSetTest), never inferred. It signs in and is
   held to every permission like anyone else; what it never does is reach a member: the directory and member search, the org
   chart, Who's That Badger?'s faces and send lists, every leaderboard and standing, and challenge winners each leave it out
   in the server's own read. Admin lists keep it, labelled. The SQL reads that join `people` say the same thing in place:
   `COALESCE(p.profile->>'test', '') <> 'true'`. */
export const isTestProfile = (prof) => !!(prof && prof.test === true);
/* NOT ON PEOPLE UNTIL BADGER SPILL ACTIVATES THEM (exchange item CONNECT-NEW-SUPPORTER-DEFAULTS-AND-SUSPEND-2026-10-11). The
   owner, 11 Oct 2026: "Their connect account should only actually deploy on the People feed after they have been activated, it
   should still allow them to sign in and what not." Set on an account Badger SPILL makes (spillApplicantAccount, `created` only)
   and cleared for good by the first `status: "active"` SPILL sends for it (spillReadinessUpdate): a later drop back from active
   does not hide anybody again. Never inferred, and never set on an account that already existed. While it is set, the directory
   (a director's too; the person still sees themselves), the org chart and Who's That Badger?'s faces leave the account out in
   the server's own read. It signs in and does everything else from the start, and Admin keeps it, with a line saying why.
   Twin: mockIsUnlisted in repo/assets/js/app.js. */
export const isSpillUnlisted = (prof) => !!(prof && prof.spillUnlisted === true);
export const rosterNameOf = (raw) => nickParts(raw).roster;

/* Sorting key: strip anything that is not a letter or space, so punctuation does not decide
   the order. The client sorts on the same value. */
export const nameKey = (s) => String(s || "").toLowerCase().replace(/[^a-z ]/g, "").trim();

/* SOCIAL-LINKS · THE SPELLINGS A NAME IS MATCHED BY, for an upload with no email to match on (his links sheet, 9 Oct 2026):
   as stored, as shown (nickParts' nickname) and with any bracketed run taken out, each folded to its letters alone with
   accents dropped and case ignored — so "Katherine (Katie) Bell", "Katie Bell", "Katherine Bell" and "KATIE  BELL" reach
   the one account, and "O'Neil" meets "ONeil". A middle name is a different name. Twin: nameMatchKeys in app.js. */
export function nameMatchKeys(raw) {
  const fold = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
  const t = String(raw || "").replace(/\s+/g, " ").trim();
  return [...new Set([fold(t), fold(nickParts(t).shown), fold(t.replace(/\([^()]*\)/g, ""))])].filter(Boolean);
}

/* THE CLOSED SET. Five areas, each with the id it is stored under and the title its page is
   headed with, because an id is not a title: `business` is the area headed "Business
   Development" and `executive` is the one headed "Executive". Checked against
   repo/modules/registry.json on 11 August 2026 rather than assumed — the two are easy to swap
   and a swap silently hands one directorate's page to another — and from 12 August 2026
   gates/drift.mjs re-checks it against that file, and against the Mock's copy in
   repo/assets/js/app.js, on every run.

   ONE TABLE, AND EVERYTHING ELSE ABOUT AN AREA IS DERIVED FROM IT. The ids, the titles, the
   sentence that lists them and the words the roster upload accepts are all read off these five
   rows. A second list beside this one is the defect class this repo has been bitten by five
   times; there is nothing here to keep in step. */
/* The rows are the instance's taxonomy, from the organisation config (generated into
 * instance.generated.mjs): another organisation's units are its own to name, and the
 * config is where they are named. The copies in repo/modules/registry.json and in the
 * client stay literal, held to these values by the drift gate, as before.
 * Multi-organisation Phase 1. */
export const AREAS = INSTANCE.taxonomy.units.map((u) => ({ id: u.id, title: u.title }));
export const AREA_IDS = AREAS.map((a) => a.id);

/* The title its page is headed with, for a stored id. "" for "no area", which reads as blank
   wherever a before-and-after is shown. */
export const areaTitle = (id) => (AREAS.find((a) => a.id === id) || {}).title || "";

/* "Engagement, Programs, Wellness & Support, Business Development, or Executive" — the five
   names written ONCE, for the sentences that have to list them: the Directorate column's own
   help in netlify/lib/fields.mjs and the roster upload's note when a cell matched none of
   them. Renaming an area rewrites both. */
export const AREA_TITLE_LIST =
  AREAS.slice(0, -1).map((a) => a.title).join(", ") + ", or " + AREAS[AREAS.length - 1].title;

/* WHAT THE ROSTER UPLOAD ACCEPTS IN A DIRECTORATE CELL, and it is a Map lookup rather than a
   scan on purpose: an exact key or nothing. Nicholas, 11 August 2026, choosing this over "no
   area until a super sets one": "The upload sets the team when the directorate column matches
   one of the five exactly. Faster onboarding, but a typo silently leaves someone with no team,
   which looks like a bug rather than a missing step." He took that trade-off knowingly, and
   the upload reports every non-match by count and by row so it is never invisible.

   NEVER A SUBSTRING. The substring match is S2 — the escalation where "not the executive team,
   honestly" typed into a roster column promoted somebody — and it must not come back. A Map
   cannot express one, which is why the lookup is a Map and not a `.find()` with a `.includes()`
   inside it waiting for somebody to loosen. */
const AREA_BY_WORD = new Map();
for (const a of AREAS) {
  AREA_BY_WORD.set(a.id.toLowerCase(), a.id);
  AREA_BY_WORD.set(a.title.trim().toLowerCase(), a.id);
}
/* THE SPILL ROLES — a closed set, exactly like AREAS above and for the same reason: this
   decides what somebody sees, so it is a membership test and never a substring match on
   something typed. Blank is a real answer and it means "not in Badger SPILL".

   IT IS NOT A DIRECTORATE AND IT IS NOT A TIER. A person's directorate says where they live;
   this says whether they also take Spills. Somebody can be Wellness & Support AND a Student
   Supporter, which is the whole point of it being separate — his ruling, 24 August 2026. And
   it grants nothing anywhere on the site except the Response Coordinator's desk, which is why
   a fourth tier would have been the wrong shape for it. */
/* THE SIX SPILL ROLES — his ruling of 9 October 2026, when asked which labels Badger SPILL reads:
   "These are the only roles". Trainee, Membership Coordinator, Leadership Reviewer, Identity
   Mapping Purge, Content Editor and Technical Administrator are Badger SPILL's PERMISSION TYPES,
   which it grants from these roles itself; the intranet neither holds nor sends them. The order is
   his, and it is the roster's. They grant NOTHING on this site except the Response Coordinator's
   desk; Badger SPILL decides what each one means and confirms its confidential ones itself, so an
   intranet administrator cannot grant themselves case access by ticking a box. Read by NAME —
   SPILL_SUPPORTER, SPILL_RESPONSE — never by position. Twin: SPILL_ROLES in repo/assets/js/app.js. */
/* The labels are the instance's taxonomy, from the organisation config (generated into
 * instance.generated.mjs): they exist only on an instance paired with SPILL, and an
 * unpaired instance's list is empty and its two named roles are empty strings. The
 * named roles come from the same config block, read by name, never by position.
 * Multi-organisation Phase 1. */
export const SPILL_SUPPORTER = INSTANCE.taxonomy.spill.supporterRole;
export const SPILL_RESPONSE = INSTANCE.taxonomy.spill.responseRole;
export const SPILL_ROLES = [...INSTANCE.taxonomy.spill.roles];
/* The spellings a roster upload is allowed to mean: each role's full name, the same name without
   "SPILL" or "of Badger SPILL", and the short forms below. "Student Supporter" and "Response
   Coordinator" are among them, so every record saved before 9 October 2026 reads as its SPILL role
   without being rewritten. Anything else stores blank and the dry run says so, rather than
   inventing a role nothing recognises.
   THE GENERAL "Coordinator" IS NOT ONE OF THEM. It names no role, so a record that carries it reads
   as holding none until a super admin ticks the right one. It is never read off the person's
   title: a title is a director's to edit and a SPILL role is a super admin's (SPILL-1's other half,
   netlify/actions/people.mjs), so a role derived from one would hand that power to every director. */
const SPILL_BY_WORD = new Map();
for (const r of SPILL_ROLES) {
  SPILL_BY_WORD.set(r.toLowerCase(), r);
  SPILL_BY_WORD.set(r.toLowerCase().replace(/^spill /, "").replace(/ of badger spill$/, ""), r);
}
for (const [w, short] of [["supporter", "student supporter"], ["student", "student supporter"],
  ["trainee", "student supporter"], ["spill trainee", "student supporter"], ["src", "response coordinator"],
  ["response", "response coordinator"], ["spill associate director", "associate director"],
  ["associate director of spill", "associate director"]]) SPILL_BY_WORD.set(w, SPILL_BY_WORD.get(short));
/* MORE THAN ONE SPILL ROLE — his ruling of 3 October 2026, 23:10 ("a person may hold multiple
   SPILL roles"), WTB-19. The cell stays one text value so every record already saved keeps
   working: a single role reads as a list of one. Several roles are written in the roster's own
   order, joined by ", " — "SPILL Response Coordinator, SPILL Student Supporter" — and any of , ; / + & or "and"
   separates them on the way in. A cell with a part nobody recognises stores nothing, and the dry
   run says so, exactly as a single unknown word always has. */
const SPILL_SPLIT = /\s*(?:,|;|\/|\+|&|\band\b)\s*/i;
export function spillRolesFromWord(raw) {
  const text = String(raw == null ? "" : raw).trim();
  if (!text) return [];
  const out = new Set();
  for (const part of text.split(SPILL_SPLIT)) {
    const w = part.trim().toLowerCase();
    if (!w) continue;
    const r = SPILL_BY_WORD.get(w);
    if (!r) return null;
    out.add(r);
  }
  return SPILL_ROLES.filter((r) => out.has(r));
}
/** The stored spelling of a cell: the roles it names in the roster's order, or "" when it names none or a part is unknown. */
export function spillRoleFromWord(raw) {
  return (spillRolesFromWord(raw) || []).join(", ");
}
/* THE PROFESSIONAL-DEVELOPMENT INTEREST TAGS — the fixed vocabulary of the monthly
   professional-development newsletter, held here beside SPILL_ROLES because it is the same
   kind of thing: a closed set a cell names several of, in one text value, that other machinery
   matches against exactly. The newsletter matches events to a person when any tag matches, so
   a code outside this list matches nothing and reads as a fact about the person that is not
   one; a cell naming one stores nothing and says so, exactly as a SPILL role cell does.
   THE LIST IS THE NEWSLETTER'S, not this site's invention: the thirty-one codes of the
   newsletter's tag legend, plus NURSING-PRE, which the current script's legend and the Roster
   both carry. Add a tag by adding it here, to the twin in repo/assets/js/app.js, and to the
   newsletter's legend — the skill that runs the newsletter says the same from its side.
   Twin: PROF_DEV_TAGS / profDevTagsFromWord in repo/assets/js/app.js. */
export const PROF_DEV_TAGS = ["COMM", "COMMARTS", "DESIGN", "MARKETING", "ENGAGE",
  "PSYCH", "PSYCH-GRAD-EXPLORE", "PSYCH-GRAD-SEARCH", "PSYCH-GRAD-APPLY",
  "PREHEALTH", "PUBHEALTH", "NURSING", "NURSING-BSN", "NURSING-PRE",
  "BUSINESS", "ENTREPRENEUR", "HR", "DATA", "TECH", "RESEARCH", "LAW", "PUBSERV",
  "GLOBAL", "LANG", "SOPH-LS", "CALS", "CAREER", "SOHE", "ENGINEERING",
  "LEAD", "ORG", "PEER"];
const PROF_DEV_TAG_SET = new Set(PROF_DEV_TAGS);
/* A cell as the list of tags it names, in the vocabulary's order, each once — or null when a
   part names no tag. Commas and semicolons separate, and so does whitespace inside a part, so
   "COMM LEAD" and "COMM, LEAD" are the same cell. Case does not matter on the way in; the
   stored spelling is the vocabulary's. An empty cell is an empty list, not null: blank is how
   the set is cleared, and it is not a naming error. */
export function profDevTagsFromWord(raw) {
  const text = String(raw == null ? "" : raw).trim();
  if (!text) return [];
  const held = new Set();
  for (const part of text.split(/[,;]+/)) {
    for (const word of part.trim().split(/\s+/)) {
      if (!word) continue;
      const tag = word.toUpperCase();
      if (!PROF_DEV_TAG_SET.has(tag)) return null;
      held.add(tag);
    }
  }
  return PROF_DEV_TAGS.filter((t) => held.has(t));
}
/** The stored spelling of a cell: the tags it names in the vocabulary's order, or "" when it names none or a part is unknown. */
export function profDevTagString(raw) {
  return (profDevTagsFromWord(raw) || []).join(", ");
}
/** Every Prof Dev Interest tag a person holds — [] for none. */
export function profDevTagsOf(prof) {
  return profDevTagsFromWord((prof && prof.profDevInterests) || "") || [];
}
/* A CELL AS IT READS, ROLES FIRST. Each part that names a role becomes that role, in the roster's
   order; a part that names none is kept as it was written, after them. What a record holds is the
   roles alone (spillRolesOf), so a general "Coordinator" saved beside another role costs the person
   neither; what a change did keeps the rest too (spillRolesDiff), so a change recorded before
   9 October 2026 still reads as what it was. Twin: spillLabels in repo/assets/js/app.js. */
function spillLabels(cell) {
  const held = new Set(), other = [];
  for (const part of String(cell == null ? "" : cell).split(SPILL_SPLIT)) {
    const w = part.trim();
    if (!w) continue;
    const r = SPILL_BY_WORD.get(w.toLowerCase());
    if (r) held.add(r); else if (!other.includes(w)) other.push(w);
  }
  return SPILL_ROLES.filter((r) => held.has(r)).concat(other);
}
/** Every SPILL role a person holds — [] for none. */
export function spillRolesOf(prof) {
  return spillLabels((prof && prof.spillRole) || "").filter((r) => SPILL_ROLES.includes(r));
}
/** Whether a person holds one named SPILL role, whatever else they hold. The desk asks this. */
export function hasSpillRole(prof, role) {
  return spillRolesOf(prof).includes(role);
}
/* ONE ANSWER TO "IS THIS PERSON IN BADGER SPILL", read by the training rule, the desk and the
   People page. The role answers it; the directorate answers it too, because somebody whose
   whole role is SPILL is in SPILL whether or not the role cell has been filled in yet. */
export function spillRoleOf(prof) {
  return spillRolesOf(prof).join(", ");
}
/* SEVERAL ROLES KEPT TOGETHER — MR-2, his addendum of 4 October 2026: "A person must be able to
   hold Response Coordinator and Student Supporter at the same time", and "a later single-role
   import never silently erases other roles". The roles two or more cells name together, in the
   roster's order and once each — what an import adds to what a person already holds, and what a
   merge keeps from both accounts. A cell nobody can read adds nothing. Twin: spillRolesJoin in
   repo/assets/js/app.js. */
export function spillRolesJoin(...cells) {
  const held = new Set();
  for (const c of cells) for (const r of (spillRolesFromWord(c) || [])) held.add(r);
  return SPILL_ROLES.filter((r) => held.has(r)).join(", ");
}
/** What moving a cell from `was` to `now` adds and removes, in the roster's order (MR-2). */
export function spillRolesDiff(was, now) {
  const a = spillLabels(was), b = spillLabels(now);
  return { adds: b.filter((r) => !a.includes(r)), removes: a.filter((r) => !b.includes(r)),
           keeps: a.filter((r) => b.includes(r)) };
}
/* NONE TAKES EVERY SPILL ROLE OFF — SOY-SPILL-ROLES, his pick of 10 October 2026: "Replace; None clears
   (Recommended)". Read only in an upload that REPLACES SPILL roles (`spillMode: "replace"`: the Start of Year Wizard's
   People sheet, and Import Roster's Replace), where the roles a cell names are the person's whole set. A blank cell
   keeps what is held, as the year file's help sheet says, and in an upload that adds, None is a blank like every other
   spreadsheet "nothing" (EMPTY in netlify/lib/fields.mjs). The word alone, in any case: "N/A" or "-" never takes a
   role away. Twin: spillCellSaysNone in repo/assets/js/app.js. */
export function spillCellSaysNone(raw) {
  return String(raw == null ? "" : raw).trim().toLowerCase() === "none";
}
export function inSpill(prof) {
  return !!spillRoleOf(prof) || String((prof && prof.area) || "") === "spill";
}
/* SPILL ADMIN — his message of 10 October 2026: "a unique role of SPILL Admin, but don't give it the SPILL tag, in order to
   have it be connectable to the SPILL website". A seventh label beside the six, and not one of them. It is never written
   into the SPILL role cell, so nothing that asks whether somebody is in Badger SPILL counts it: spillRolesOf and inSpill
   read that cell, and so do the SPILL pill, SPILL blue, the People page's SPILL filter, the training rule, the Response
   Coordinator's desk and the People quiz. It is stored on its own (`spillAdmin: true`), set and removed only by a super
   admin (adminSetSpillAdmin, netlify/actions/people.mjs), held by two accounts at most (SPILL_ADMIN_LIMIT, below), and
   never read from a roster upload. What it does do is cross to Badger SPILL after the six (spillLabelsSent), which opens
   SPILL's sign-in; what it lets the account do there is decided in Badger SPILL's own repository. Twin: SPILL_ADMIN,
   SPILL_ADMIN_LIMIT and isSpillAdmin in repo/assets/js/app.js. spillLabelsSent has no twin, because no SPILL action runs
   in the Mock. */
export const SPILL_ADMIN = "SPILL Admin";
/* SPILL-ADMIN-TWO — his words to the Badger SPILL session on 11 October 2026, "I also need to be able to have 2 SPILL
   Admins" (exchange item SPILL-ADMIN-TWO-HOLDERS-2026-10-11). Until then one account held the label. Badger SPILL
   confirms at most two holders and refuses a third (ADMIN_LIMIT in its netlify/lib/roles.mjs), so the two numbers move
   together: a higher one here would let a super admin give the label to an account Badger SPILL will not confirm. */
export const SPILL_ADMIN_LIMIT = 2;
export const isSpillAdmin = (prof) => !!(prof && prof.spillAdmin === true);
/** The labels Badger SPILL receives for a person: the SPILL roles they hold, in the roster's order, then SPILL Admin. */
export function spillLabelsSent(prof) {
  return isSpillAdmin(prof) ? spillRolesOf(prof).concat([SPILL_ADMIN]) : spillRolesOf(prof);
}

export function areaFromWord(raw) {
  return AREA_BY_WORD.get(String(raw == null ? "" : raw).trim().toLowerCase()) || "";
}

/* S2, 11 August 2026 — AN AREA ID, EXACTLY, AND NOTHING ELSE.
 *
 * This function used to take `profile.directorate` — a free-text roster cell — and match it by
 * SUBSTRING in a fixed order, and its answer was the whole of the `area` tier. Two things made
 * that an escalation rather than a convenience:
 *   · `adminSavePerson` is tier `admin` and iterates FIELDS skipping only `f.core`;
 *     `directorate` is `tone: "role"`, not core, so any director could write their own.
 *     `adminImportPeople` is the same route through a two-column CSV.
 *   · the match was a substring, so "not the executive team, honestly" promoted.
 * Proved on the running router before it was changed: a director wrote their own directorate
 * and then edited the Executive area's page, `{"ok":true}`.
 *
 * So the tier no longer resolves from anything a director can type. `directorate` stays what it
 * always was — display data on a roster — and the area a person may write is an explicit,
 * super-only assignment (`profile.area`, written by `adminSetPersonArea`). This function is now
 * a membership test against the closed set above: an id, or nothing.
 *
 * Migration 010 filled `profile.area` in for everybody from the old substring rule, so nobody
 * lost access on the day this changed — see that file, which is the only other place that rule
 * still exists and is a ONE-TIME port of it, not a second copy in force.
 *
 * The CLIENT still carries the substring version (`dirArea` in repo/assets/js/app.js) and that
 * is legitimate: it answers a DISPLAY question — which people to list on an area page, drawn
 * from the directory's `directorate` strings — and it decides nothing. A rule the client alone
 * enforces is not a rule; a rule the client alone DISPLAYS is a list.
 *
 * NOT `areaFromWord()`, and the difference is load-bearing. This one says "is this a stored
 * area id" and is what validates the column; that one says "which area did somebody name in a
 * spreadsheet" and also accepts the five display titles. A title must never be what lands in
 * the column, so the two are separate functions rather than one with a flag. */
export function areaId(raw) {
  const d = String(raw || "").trim().toLowerCase();
  return AREA_IDS.includes(d) ? d : "";
}

/* The profile key the assignment lives under, named once. netlify/actions/people.mjs refuses to
   start if the field registry ever declares a roster column by this name — see the check
   beside MSG_LAST_SUPER there. */
export const AREA_FIELD = "area";

/* Where a person's area comes from. ONE ANSWER, so no caller has to decide, and no caller can
   quietly go back to reading the roster cell. */
export function areaOf(profile) {
  return areaId((profile || {})[AREA_FIELD]);
}

/* ---------- ids ---------- */

import crypto from "node:crypto";
export const randomId = (n = 32) => crypto.randomBytes(n).toString("hex");
export const shortId = (n = 10) => crypto.randomBytes(16).toString("hex").slice(0, n);
export const sixDigitCode = () => String(100000 + crypto.randomInt(0, 900000));

/* Requirement ids are slugs so they read in a URL, and they are permanent: progress keys on
   them, so renaming one resets everybody's completion. Collisions get -2, -3, and so on. */
export function slugId(title, taken) {
  let base = String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "").slice(0, 40);
  if (!base) base = "req" + shortId(6);
  if (!taken.has(base)) return base;
  for (let i = 2; i < 500; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${shortId(4)}`;
}

/* ---------- images ----------
   One budget, enforced in one place. It used to be two numbers in two files, which meant a
   760px photo landed in the gap: the server blanked the image and still answered ok, so the
   poster saw "Posted" and no picture. checkImage refuses rather than blanking.

   SMALL-A · item 4, 8 August 2026 — RAISED FROM 45000. The general "swap any image" picker
   (EDIT_CONFIG.pickImageFn, repo/assets/js/app.js) has compressed to a 260000-character budget
   since it was built — a deliberately higher target than the 45000 announcement/event images
   get, because it can be asked to fill a hero-sized 1100px slot rather than a 760px card photo.
   This constant never moved to match, so anything the picker produced between the two numbers
   was cropped, previewed on screen, then silently dropped by checkImage() below, with the
   text-edit "too long to save" toast standing in for a photo. Investigated before raising it:
   `kv.value` is JSONB with no length constraint (netlify/database/migrations/002_store), and the
   only consumer whose CLIENT-SIDE compression target exceeds the old 45000 ceiling is this one —
   the announcement and event pickers already pass `budget: IMG_MAX_CHARS` themselves, so raising
   the server side of that shared name changes nothing they actually produce. Raised to match the
   picker exactly, per site rule 11 (an image at the minimum size it needs — 45,000 characters is
   roughly a 33 KB thumbnail; 260,000 is roughly 190 KB, sized for a hero photo, not a thumbnail
   pretending to be one). */
export const IMG_MAX_CHARS = 260000;
export const PHOTO_MAX_CHARS = 24000;
export const PHOTO_LARGE_MAX_CHARS = 800000;
/* Public portraits are separate from the small photos carried by boot and SPILL. */
export function portraitUploadOf(value) {
  return typeof value === "string" && value.length <= PHOTO_LARGE_MAX_CHARS &&
    /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : "";
}
/* Only the existing Drive image source is fetchable; its address never crosses the public API. */
export function portraitDriveUrl(value) {
  const raw = String(value || "").trim();
  let url;
  try { url = new URL(raw); } catch { return ""; }
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash) return "";
  let id = "";
  if (url.hostname === "lh3.googleusercontent.com") id = /^\/d\/([-\w]{20,})(?:=w\d+)?$/.exec(url.pathname)?.[1] || "";
  if (url.hostname === "drive.google.com") id = /^\/file\/d\/([-\w]{20,})(?:\/view)?$/.exec(url.pathname)?.[1] ||
    ((url.pathname === "/open" || url.pathname === "/uc") && /^[-\w]{20,}$/.test(url.searchParams.get("id") || "") ? url.searchParams.get("id") : "");
  return id ? `https://lh3.googleusercontent.com/d/${id}=w1024` : "";
}
/* Every photo writer locks the person and replaces the pair together. The private revision makes
   a concurrent presentation import fail its profile comparison instead of replacing a newer face. */
export async function writeProfilePhoto(username, thumbnail, portrait = "") {
  await sql`WITH changed AS (UPDATE people SET profile = COALESCE(profile, '{}'::jsonb) || ${JSON.stringify({ publicPhotoRevision: shortId(16) })}::jsonb, updated_at = NOW() WHERE username = ${username} RETURNING username),
    thumb AS (INSERT INTO kv (key, value, updated_at) SELECT ${`photo:${username}`}, ${JSON.stringify(String(thumbnail))}::jsonb, NOW() FROM changed
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()),
    portrait AS (INSERT INTO kv (key, value, updated_at) SELECT ${`portrait:${username}`}, ${JSON.stringify(portrait || "")}::jsonb, NOW() FROM changed WHERE ${!!portrait}
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW())
    DELETE FROM kv WHERE key = ${`portrait:${username}`} AND ${!portrait} AND EXISTS (SELECT 1 FROM changed)`;
}


/* ---------- A PASTED PICTURE ADDRESS ----------
   HIS RULING, 15 August 2026: a director pastes a link rather than uploading a file, and it will
   be a Google Drive link. The reason this is worth a function rather than a permitted string:

   THE LINK DRIVE'S OWN "COPY LINK" BUTTON GIVES YOU IS A WEB PAGE, NOT A PICTURE. Put it in an
   image and nothing appears. Neither does `uc?export=view`, which every guide still recommends
   and which Google stopped serving in January 2024. So the site takes whatever is pasted, finds
   the file id in it, and builds the address that works. Nobody pasting the wrong one has done
   anything wrong.

   WHY THIS IS WORTH DOING AT ALL: an uploaded picture is stored as base64 in the database, up to
   260,000 characters, and readOverrides() returns EVERY stored image on EVERY page load to EVERY
   member. A link is about sixty characters and costs nothing to anyone who does not look at it.

   THE HOST LIST IS A CONSTANT AND NOT A SETTING. An image on somebody's server tells that server
   who opened the page; choosing which servers may be told is not a page-level control. */
export const IMG_HOSTS = ["lh3.googleusercontent.com", "drive.google.com",
                          "badgersupports.org", "supportbadgers.org"];
const DRIVE_ID = /(?:\/file\/d\/|[?&]id=|googleusercontent\.com\/d\/)([-\w]{20,})/;

export function imageHostOk(url) {
  let h;
  try { h = new URL(String(url)).hostname.toLowerCase(); } catch (e) { return false; }
  return IMG_HOSTS.some((allowed) => h === allowed || h.endsWith("." + allowed));
}

/* Normalised ON THE WAY IN, so everything downstream stays unchanged and there is one stored
   shape rather than four. A non-Drive address on an allowed host is returned exactly as typed. */
export function normalizeImageUrl(url, width = 1200) {
  const u = String(url || "").trim();
  if (!/^https:\/\//i.test(u) || !imageHostOk(u)) return u;
  if (!/google(usercontent)?\.com/i.test(u)) return u;
  const m = u.match(DRIVE_ID);
  return m ? `https://lh3.googleusercontent.com/d/${m[1]}=w${width}` : u;
}

export function checkImage(dataUrl, max = IMG_MAX_CHARS, allowPng = false) {
  const s = String(dataUrl || "");
  if (!s) return "";
  /* A LINK IS A VALID PICTURE NOW, and it is checked BEFORE the size ceiling, because a
     ceiling written for base64 says nothing about an address. */
  if (/^https:\/\//i.test(s)) {
    return imageHostOk(s) ? ""
      : "That address is not one this site will load a picture from.";
  }
  const ok = s.startsWith("data:image/jpeg;base64,") || (allowPng && s.startsWith("data:image/png;base64,"));
  if (!ok) return "That image didn't process. Try a different photo.";
  if (s.length > max) return "That photo is too large. Try a smaller one.";
  return "";
}

/* ---------- AN ANNOUNCEMENT PICTURE IS A DRIVE LINK, AND ONLY A DRIVE LINK ----------
   HIS RULING, 25 August 2026: "The announcement should only take images as links", and asked
   which links, "Google Drive links only". Asked whether anything already posted would be
   stranded by that: "There are no old pictures." So there is no migration and no tolerance
   period to build - the rule can simply be the rule.

   WHY THIS IS A SEPARATE PREDICATE AND NOT A NARROWER IMG_HOSTS. IMG_HOSTS is shared: it also
   governs the override picture picker, which reaches it through window.BSS_IMG in
   repo/assets/js/editor.js and through normalizeImageUrl() in adminSaveOverrides. Narrowing the
   shared constant would quietly narrow that surface too. Measured before choosing: all 13 image
   links in picture-overrides.json are already lh3.googleusercontent.com, so narrowing would have
   broken nothing TODAY - and a rule change on a surface nobody asked about, which happens to be
   invisible today, is exactly the kind of change this project has been bitten by. So the
   announcement gets its own rule, named, and the shared list is left alone.

   IT NORMALISES AND RETURNS, RATHER THAN VALIDATING IN PLACE. checkImage() answers with an error
   string and the caller stores whatever it was handed; that is safe for base64, where the value
   is already final. A link is NOT final - the address Drive's Share button gives you is a web
   page, and putting it in an <img> shows nothing. So this returns the address that works, and
   the caller stores THAT. A validator whose caller can still store the unvalidated original is
   not a validator.

   DRIVE_IMG matches the OUTPUT of normalizeImageUrl, not the input, so every accepted shape -
   /file/d/<id>/view, ?id=<id>, an lh3 address already - converges on one stored value. */
const DRIVE_IMG = /^https:\/\/lh3\.googleusercontent\.com\/d\/[-\w]{20,}/;

export function checkAnnouncementImage(raw) {
  const u = String(raw || "").trim();
  if (!u) return { err: "", img: "" };
  if (/^data:/i.test(u)) {
    return { err: "Announcements take a picture link now, not an uploaded file. Open the picture in Google Drive, press Share, copy the link, and paste it here.", img: "" };
  }
  if (!/^https:\/\//i.test(u)) {
    return { err: "That needs to be a link starting with https:// - paste the one Google Drive's Share button gives you.", img: "" };
  }
  const img = normalizeImageUrl(u);
  if (!DRIVE_IMG.test(img)) {
    return { err: "That is not a Google Drive picture link. Open the picture in Drive, press Share, copy the link, and paste it here.", img: "" };
  }
  return { err: "", img };
}
