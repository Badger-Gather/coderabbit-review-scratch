/* Training requirements: what a person owes, who it was assigned to, and what is finished.
 *
 * Two sources of requirements, and they behave differently on purpose. Built-ins ship with the
 * site in modules/training.json and can be hidden for a year but not deleted — turning one off
 * is a decision somebody should be able to reverse. Requirements a director adds live in the
 * database and can be removed outright, because they added them.
 */

import { sql, asMaintenance } from "../lib/db.mjs";
import { kvGet, kvSet, acadYear, dueDate, isOverdue, shownName, rosterNameOf, nameKey, slugId, areaId, areaOf, shortId, inSpill, isTestProfile, isSuperTier } from "../lib/store.mjs";
import { teamId } from "../lib/evteam.mjs";
/* THE ELEVEN CAMPUS DRAWINGS, from the ONE list this backend already validates them
   against. A hand copy here would be a second list to keep in step, and the icon ids
   above are already the cautionary tale — they need a probe to stop them drifting. */
import { EV_LANDMARKS } from "../lib/evmark.mjs";
import { itemsFor, setItem, bagForYear } from "../lib/progress.mjs";
import { sanitizeHTML, plain } from "../lib/sanitize.mjs";
import { builtInDef, BUILT_IN_TRAINING } from "../lib/builtin-training.mjs";
import { moduleItemsOf, MODULE_ITEMS } from "../lib/builtin-modules.mjs";
import { effectiveQuiz, gradeQuiz, quizPassed, answersFit } from "../lib/quizkeys.mjs";
import { noticeOutstandingFor, acceptanceIndex, currentNotice, accepts, latestAcceptance } from "../lib/notice.mjs";
import { normalizeWebUrl } from "../lib/weburl.mjs";
import { isSafeKey, firstUnsafeKey, unsafeKeyMessage, PROTOTYPE_KEYS } from "../lib/safekey.mjs";
import { toCsv, readCsvCell } from "../lib/csv.mjs";
/* SOY-4 - the CSV parser adminImportTrainingPlan reads its sheet with. The same one
   people.mjs reaches for, from the same place, rather than a third parser. */
import { parseCsv, kvChange } from "./content.mjs";
import { rewardTraining, trainingAwardDue } from "../lib/rewards.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { rrrYear } from "../lib/rrr.mjs";
import { exemptionForYear, exemptionsByYear, setExemption, clearExemption } from "../lib/exemptions.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });

/* WF265-28 — A DUE DATE THAT EXISTS. The "MM-DD" format check alone passes "13-40"
   and "02-31"; dueDate() then rolls the overflow into a different month, so every
   past-due calculation ran off a date nobody typed. February 29 is allowed: it is a
   real date in the years it occurs, and the wizard's ruling says so.
   ASSEMBLY FIX — the gate as first written read ONLY "MM-DD", but a plan due is not
   always in that shape: the Start of Year sheet and a direct save carry a full ISO
   date ("2026-10-01", "2026-11-30"), and those ordinary dates were refused too. An
   ISO date is checked against its own year, so "2026-02-30" and "2026-13-40" are
   still refused; the year-less "MM-DD" keeps the rule above. */
const dueExists = (value) => {
  const s = String(value || "");
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (iso) {
    const y = Number(iso[1]), mm = Number(iso[2]), dd = Number(iso[3]);
    if (mm < 1 || mm > 12 || dd < 1) return false;
    const dt = new Date(y, mm - 1, dd);
    return dt.getFullYear() === y && dt.getMonth() === mm - 1 && dt.getDate() === dd;
  }
  const m = /^(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const mm = Number(m[1]), dd = Number(m[2]);
  if (mm < 1 || mm > 12 || dd < 1) return false;
  if (mm === 2 && dd === 29) return true;
  const dt = dueDate(s, acadYear());
  return !!dt && dt.getMonth() === mm - 1 && dt.getDate() === dd;
};

/* fmt(key, tpl, vars) — the same three-argument shape app.js, content.mjs and events.mjs use, so
   a message this file returns carries a key the copy tooling can find and Nicholas can edit. The
   three refusals below are the ones a MEMBER reads through toast(res.error); the older bare
   strings in this file are untouched. Each key is the one the Mock already uses for the same
   sentence (repo/assets/js/app.js), so the two halves index as one entry rather than two and a
   stored override is not orphaned by the rewrite. */
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

/* AITRAIN · DECISION 4 — ONE STRING, so completeRequirement and adminMarkTraining refuse in the
   same words, and so the Mock (repo/assets/js/app.js) has one exact sentence to mirror rather
   than a paraphrase somebody has to keep in step by eye. Says what to do instead, honestly,
   rather than a bare "no": reading and signing the policy is what records it.
   D15, 14 August 2026 — REWRITTEN FOR THE STRUCK WORD and into the house shape, failed action
   then the recovery, matching every other refusal this site writes ("Unable to Save. …"). The
   key is unchanged, so this is the same string with different words in it. */
const MSG_DERIVED_ONLY = fmt("srv:training:signing-completes-it",
  "Unable to Mark This Done. Reading and signing the policy is what records this one.");

/* S4 · the module guard's own sentence. Same rewrite, same reason, same key. */
const MSG_WALK_THE_MODULE = fmt("srv:training:work-through-the-module-to",
  "Unable to Mark This Done. Work through the module instead.");

/* 22 August 2026 · the OTHER direction of the same rule. Once completion is derived from the
   walk (resolveFor, below), a director sending done:false for a module the member has finished
   would write a `req:` row that changes nothing on the list — ok:true over a no-op, which is
   how somebody loses an action and blames the site. Refused in the same shape and with the same
   two clauses as MSG_DERIVED_ONLY: the failed action, then what actually records this one. */
const MSG_WALK_RECORDS_IT = fmt("srv:training:the-module-records-it",
  "Unable to Mark This Not Done. Completing the module is what records this one.");

/* T0 · 14 August 2026 — AND THE SENTENCE FOR AN ID THAT IS NOT A REQUIREMENT AT ALL. Modelled on
   events.mjs's own `srv:ev:interest-unknown-event` ("Unable to Change That. That event is no
   longer on the site. Reload the page."), which is the same fact pattern: a post naming a thing
   this site cannot find. Says the state and the recovery rather than accusing the caller, because
   the honest common case is a member whose list moved under them while the page was open. */
/* SWP-58 (AUTHZ-2; his ruling of 5 Oct 2026, 14:50) — A DIRECTOR READS AND CHANGES TRAINING PLANS FOR THEIR OWN
   DIRECTORATE ONLY. The same test the client has always drawn with (canTouch: the person's Directorate cell equals the
   director's own), now made by the server; a super admin keeps every directorate (`null` scope). Training plans only —
   his ruling does not widen to the people actions. Twin: the Mock's training actions in repo/assets/js/app.js. */
export async function trainScope(session) {
  if (!session || isSuperTier(session.t)) return null;
  const r = await sql`SELECT profile FROM people WHERE username = ${session.u}`;
  return String(((r[0] || {}).profile || {}).directorate || "");
}
export const trainInScope = (scope, person) => scope === null || String(((person || {}).profile || {}).directorate || "") === scope;
const MSG_OTHER_DIR_OPEN = fmt("srv:training:other-dir-open", "Unable to Open. That person is in another directorate, so their own directors manage their training.");
const MSG_OTHER_DIR_SAVE = fmt("srv:training:other-dir-save", "Unable to Save. That person is in another directorate, so their own directors manage their training.");
const MSG_NOT_A_REQUIREMENT = fmt("srv:training:not-on-the-list",
  "Unable to Mark This Done. That training is not on the list. Reload the page.");

/* S4, 11 August 2026 — HAS THIS PERSON ACTUALLY WALKED THIS MODULE? ASK THE ROWS.
 *
 * `moduleItemsOf` is derived from the site's own JSON at build time
 * (netlify/lib/derive-builtin-modules.mjs), so this is the server's own knowledge of what the
 * module consists of, compared against the server's own record of what this person has ticked.
 * Nothing in the request is consulted.
 *
 * AN EMPTY LIST MEANS SELF-REPORTED, AND THAT IS THE FEATURE, NOT A HOLE. When this was
 * written, `brand` was the example: it names module `style-guide`, which was then
 * `type: "external"` in the registry — a link to a site we did not host, with no steps and
 * no way to report back, so its row was a hand-confirmed tick and a guard that refused it
 * would have left that requirement with no completion path at all. Since the style guide
 * merge (23 November 2026) the guide is a module of type `guide` on this site and `brand`
 * is derived and watched like the rest; the empty-list case that remains is a requirement
 * whose module genuinely has nothing here to walk. So the
 * rule is "everything this site can see you do, done" — which for a module this site cannot see
 * is vacuously true, exactly as it is for a director-added requirement with no module. The
 * derivation refuses to emit an empty list for a module type that IS walkable, so this branch
 * cannot quietly widen to one that should have been checked.
 *
 * THE YEAR IS THE CURRENT ONE, deliberately: progress is namespaced by academic year, so on
 * 1 July the module has to be walked again, which is what the requirement resetting means. */
/* T0, 14 August 2026 — WHICH MODULE ON THIS SITE A DIRECTOR-ADDED REQUIREMENT IS WALKED AT,
 * DECIDED HERE AND NOT IN A BROWSER.
 *
 * adminAddRequirement (below) stores { id, title, note, url, assign, due, custom, addedBy,
 * addedAt } — there is no `module` key in it and no admin form field that could set one. So a
 * director who points a requirement at a walkable module on this site by pasting its address
 * stored `module: ""`, `def.module` was falsy, completeRequirement's module guard could not
 * fire, and the tick was banked by somebody who had opened nothing. Proved on the running
 * router: `{"action":"completeRequirement","requirementId":"phishing-awareness-b099495",
 * "done":true}` → {"ok":true}, with 0 of 21 phishing items walked, in the same second that the
 * same member was correctly refused on the built-in `compliance`.
 *
 * THE CLIENT ALREADY KNEW. repo/assets/js/app.js's reqModuleOf() resolves that same stored link
 * to `phishing` and draws a Start button off it. A browser being the only half that can see a
 * rule is A607 restated, and it is the class this file has now paid for three times.
 *
 * THE FRAGMENT, NOT THE ORIGIN. `#/module/<id>` is matched wherever it appears in the stored
 * link and the id is then required to be a KEY OF MODULE_ITEMS — the server's own derived record
 * of what this site's walkable modules consist of. Two properties follow, and both are the point:
 *   · it needs no knowledge of where the site is running, which is what makes it true on the live
 *     site, in a deploy preview and in the local rig without any of them being named here; and
 *   · IT CANNOT INVENT A MODULE THAT DOES NOT EXIST. An id that is not in MODULE_ITEMS resolves
 *     to "", so this can only ever hand the guard a module the guard can actually check. An empty
 *     list would make moduleWalked() vacuously true, which is how a guard silently degrades into
 *     an allow (see moduleWalked's own note); nothing here can produce one.
 * Matching the fragment on a link to ANOTHER origin is deliberate and is the safe direction: the
 * worst it can do is ask somebody to walk a module on this site, and it never banks a tick.
 *
 * DERIVED FROM THE URL AND NOTHING ELSE — never from a `module` field on the stored entry, which
 * no writer sets and which a POST body must therefore never be able to introduce. */
const MODULE_LINK = /#\/module\/([A-Za-z0-9_-]+)/;
function moduleFromUrl(url) {
  const m = MODULE_LINK.exec(String(url || ""));
  const id = m ? m[1] : "";
  return Object.prototype.hasOwnProperty.call(MODULE_ITEMS, id) ? id : "";
}

/* ============================================================ B1 · WHAT A TRAINING ITEM HOLDS
 *
 * Eight fields, on a stored `training_custom` entry AND as overrides on a `training_plan` row,
 * written by BOTH adminAddRequirement and adminSaveTrainingPlan — one shape through one pair of
 * operations, so there is no field only a wizard can set and none only the full form can.
 *
 * WHICH HALF ACTUALLY KNOWS EACH ONE (the test allDefs()'s own header states: for every field
 * the server returns, ask which half knows it, because a field the server merely passes through
 * is a field it will one day return empty):
 *
 *   icon        THIS half stores it; the BROWSER owns the set it is checked against — the
 *               <symbol> ids in repo/index.html, which this backend cannot read at runtime,
 *               exactly as it cannot read modules/training.json. TRAIN_ICON_IDS below is a HAND
 *               COPY of that sprite, in the same sense netlify/lib/builtin-modules.mjs is a
 *               derived copy of the module data. ops/_probe_trainfields.mjs re-reads
 *               repo/index.html and fails if the two ever disagree, so the copy is checked
 *               rather than trusted. NO built-in ships an icon, so a built-in with nothing
 *               stored returns "" and the browser draws what it drew before.
 *   colour      THIS half stores it, and the vocabulary is NOT a new one: it is the seven
 *               ownership hues netlify/lib/evteam.mjs already names and repo/assets/css's
 *               --own-* pairs already declare. teamId() is that file's own membership test and
 *               is reused rather than mirrored. Nothing new to keep in step.
 *   ownerArea   THIS half, against netlify/lib/store.mjs's AREAS — areaId(), the same closed-set
 *               test the `area` tier uses. Never a substring (S2).
 *   format      THIS half. Three words, closed, declared once below.
 *   optional    THIS half. A boolean, default false: everything on the site today is required.
 *   sortOrder   THIS half. An integer, absent when there is no position.
 *   shortTitle  THIS half, capped exactly as `title` is capped.
 *   category    THIS half, free text, capped the same way.
 *
 * BLANK HANDLING IS DERIVED FROM THE WRITE PATH, NEVER FROM TASTE — the rule hydrateReqs()
 * (repo/assets/js/app.js) already writes down. adminSaveTrainingPlan refuses to store a blank
 * TITLE (`if (v.title !== undefined && v.title)`) because a blank title means never-set and the
 * shipped definition can refill it; it stores a blank NOTE as written because a blank note is a
 * director's deliberate deletion and refilling it would silently undo them.
 *
 *   · icon, colour, ownerArea, format, shortTitle, category — NOTE's rule. "" is a state the
 *     site can draw (no icon means the tick-or-book slot; no colour means the owning
 *     directorate, then grey), and a stored "" is the ONLY way an override can be taken off a
 *     row once it is on. Refusing blanks the way `title` does would make a wrong icon
 *     permanent.
 *   · optional — `off`'s rule (`if (v.off !== undefined) cur.off = !!v.off`). False must be
 *     storable or an item could never be made required again.
 *   · sortOrder — NEITHER, and it is the one field that needed its own answer. "No position"
 *     is a real sort state ("absent sorts last") and no integer can express it, so a blank
 *     DELETES the key rather than storing a number that would mean something else. On a plan
 *     row that returns the entry's own stored value, which is what an overlay clearing is
 *     supposed to do (planOver's rule: the row is an overlay, never a replacement).
 */

/* THE SPRITE, COPIED BY HAND, and the copy is checked. Adding a <symbol> to repo/index.html
   means adding its id here in the same edit — ops/_probe_trainfields.mjs compares the two. */
const TRAIN_ICON_IDS = [
  "i-home", "i-star", "i-mail", "i-link", "i-book", "i-user", "i-users", "i-plus", "i-shield",
  "i-check", "i-search", "i-ext", "i-key", "i-chart", "i-copy", "i-logout", "i-download",
  "i-eye", "i-eye-off", "i-bell", "i-pencil", "i-image", "i-close", "i-phone", "i-clock",
  "i-arrow", "i-arrow-up", "i-arrow-down", "i-grip", "i-calendar", "i-pin", "i-heart",
  "i-briefcase",
];
const iconId = (raw) => {
  const t = String(raw == null ? "" : raw).trim();
  return TRAIN_ICON_IDS.includes(t) ? t : "";
};

/* THE SIX TEAM COLOURS AND GREY. `teamId` above IS the membership test; this map exists only so
   that the words a person reads on the six teams — "wellness", "engagement", "business",
   "executive", and "grey" for the seventh — are ACCEPTED SPELLINGS of the ids the site has
   stored since 11 August 2026 (ws · workshops · craft · eng · biz · exec · other). One stored
   spelling, several accepted, which is exactly what areaFromWord() does for a directorate cell.
   Storing the long word instead would be a second vocabulary for one set of seven hues and a
   translation on every read — the two-lists defect this repo has paid for repeatedly. */
const COLOUR_WORDS = new Map([
  ["wellness", "ws"], ["engagement", "eng"], ["business", "biz"], ["executive", "exec"],
  ["grey", "other"], ["gray", "other"],
]);
const colourId = (raw) => {
  const t = String(raw == null ? "" : raw).trim().toLowerCase();
  return teamId(t) || COLOUR_WORDS.get(t) || "";
};

/* Three, closed, and an id rather than a label for LEVELS' own reason: these are values a
   control emits and this backend stores, not words anybody reads off it. */
const TRAIN_FORMATS = ["online", "in-person", "external"];
const formatId = (raw) => {
  const t = String(raw == null ? "" : raw).trim().toLowerCase();
  return TRAIN_FORMATS.includes(t) ? t : "";
};

/* An integer, or null for "no position". Gapped by ten is the CONVENTION a caller allocates
   with (10, 20, 30 leaves room to drop something between two rows without renumbering the
   list); it is not rounded here, because rounding would quietly move a position a director set
   by hand. Nothing in this release allocates one — the wizard is the next piece of work. */
/* B1.5 · THE DRAWING ON A TRAINING ROW, and the same shape colourId() has: an exact
   membership test against a closed set, blank for anything else. Blank is not a hole — it means
   "no drawing chosen", and the renderer falls back to the drawing the requirement's own id
   resolves to, which is exactly what every row did before this field existed. */
function markId(raw) {
  const t = String(raw == null ? "" : raw).trim().toLowerCase();
  return EV_LANDMARKS.includes(t) ? t : "";
}
function sortOrderOf(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

/* The eight, read off one source, in one place, so allDefs() and resolveFor() cannot answer
   differently — the same reason customDef() exists. Every value is re-checked on the way OUT as
   well as on the way in: a row written before this release, or by hand into the database,
   cannot hand the browser a colour or an icon that is not in the set. */
function trainFields(src) {
  const v = src || {};
  const n = sortOrderOf(v.sortOrder);
  return {
    icon: iconId(v.icon),
    colour: colourId(v.colour),
    ownerArea: areaId(v.ownerArea),
    format: formatId(v.format),
    optional: !!v.optional,
    sortOrder: n,
    shortTitle: plain(v.shortTitle, 160),
    category: plain(v.category, 160),
    mark: markId(v.mark),
  };
}

/* What a WRITER stores, keyed off what the body actually carried. Absent means "not mentioned"
   and leaves whatever is there alone; present means the caller decided, including deciding on
   blank. See the blank-handling note above for why sortOrder is the one that deletes. */
function applyTrainFields(cur, v) {
  if (v.icon !== undefined) cur.icon = iconId(v.icon);
  if (v.colour !== undefined) cur.colour = colourId(v.colour);
  if (v.mark !== undefined) cur.mark = markId(v.mark);
  if (v.ownerArea !== undefined) cur.ownerArea = areaId(v.ownerArea);
  if (v.format !== undefined) cur.format = formatId(v.format);
  if (v.optional !== undefined) cur.optional = !!v.optional;
  if (v.shortTitle !== undefined) cur.shortTitle = plain(v.shortTitle, 160);
  if (v.category !== undefined) cur.category = plain(v.category, 160);
  if (v.sortOrder !== undefined) {
    const n = sortOrderOf(v.sortOrder);
    if (n === null) delete cur.sortOrder; else cur.sortOrder = n;
  }
  /* WF200 item 162 — THE LINK, stored the way a new one is stored at creation:
     normalizeWebUrl's own answer, so the scheme is added and an in-site address is
     kept as written. The REFUSAL for text that is not an address lives in the two
     callers, before this runs — adminAddRequirement above its write, and
     adminSaveTrainingPlan up front — so what reaches this line has already passed,
     and a plan save and a creation write the same value for the same text. */
  if (v.url !== undefined) cur.url = normalizeWebUrl(v.url).url;
  return cur;
}

/* B1.3 · ORDER IS A FACT ABOUT THE REQUIREMENT, NOT AN ACCIDENT OF STORAGE.
 *
 * There was no sort call anywhere on this path: custom entries came back in insertion order,
 * then whatever order Object.entries() gave the plan's keys, and the admin plan editor drew a
 * THIRD order (the shipped list, then the custom ones). So what a director arranged was not
 * what a member saw, and there was nothing to arrange with.
 *
 * ONE COMPARATOR, used by allDefs(), resolveFor(), their two mirrors in repo/assets/js/app.js
 * and the admin list — sortOrder ascending, and NOTHING ELSE, because Array.prototype.sort is
 * stable (ES2019): equal keys keep the order they arrived in, which IS "then by current order"
 * without a second comparison to get wrong. A row with no position sorts after every row that
 * has one, and those keep their current order among themselves for the same reason.
 *
 * Infinity - Infinity is NaN and a NaN comparator silently returns an unsorted array, so the
 * comparison is written out rather than subtracted. */
function byTrainOrder(a, b) {
  const A = typeof a.sortOrder === "number" ? a.sortOrder : Infinity;
  const B = typeof b.sortOrder === "number" ? b.sortOrder : Infinity;
  return A === B ? 0 : (A < B ? -1 : 1);
}

/* The definition a stored custom entry becomes, in ONE function, because allDefs() and
   resolveFor() each build their own view of the same entry and a derivation applied to one of
   them is a rule that fires on the read a caller did not make. Every stored field is carried
   through untouched; `module` is the only thing added. */
function customDef(c) {
  return { ...c, custom: true, module: moduleFromUrl(c.url) };
}

async function moduleWalked(username, moduleId, year = acadYear()) {
  const need = moduleItemsOf(String(moduleId || ""));
  if (!need.length) return true;
  const done = new Set(await itemsFor(username, year));
  return need.every((k) => done.has(k));
}

/* The same question asked of a set already in hand, and with the OPPOSITE answer for a module
   that has nothing to walk. moduleWalked() above is a GUARD — "is there any reason to refuse
   this tick" — so an empty list means allow. This one is a CLAIM — "has this person finished
   it" — so an empty list means no. One word apart, opposite meanings, which is why they are two
   functions with the difference written down rather than one with a flag. */
function walkedFrom(doneSet, moduleId) {
  const need = moduleItemsOf(String(moduleId || ""));
  if (!need.length) return false;
  return need.every((k) => doneSet.has(k));
}

/* AITRAIN, 9 August 2026 — DECISION 2, THE PER-REQUIREMENT OPT-IN THAT MAKES HIS RULING
 * ENFORCEABLE. A shipped built-in reaches training_plan automatically if and only if its own
 * definition carries `seed: true`. Which ids carry it is a DATA question, answered in
 * repo/modules/training.json and derived into netlify/lib/builtin-training.mjs by
 * ops/build_public.mjs — never a list here.
 *
 * C2, RELEASE C — AND THAT LIST IS NOW ALL FOUR. Until this release only `ai-use` carried the
 * flag, so `compliance`, `brand` and `skills-guide` never became plan keys; resolveFor()'s
 * candidate set is the custom entries plus the plan's keys, so all three reached NOBODY on the
 * live site while training.json carried an `assign` block for each of them that read as
 * authoritative and had never once been applied. Nicholas ruled they switch on as the file
 * says: Compliance to everyone, Brand and Style Basics and Canva Skills Guide to Engagement.
 * NOTHING IN THIS FUNCTION CHANGED FOR THAT — the flag moved in the JSON, which is the
 * mechanism AITRAIN built and the reason it is a per-requirement opt-in rather than a switch.
 *
 * `if (plan[b.id]) continue` is BOTH the idempotence and the never-overwrite-a-director's-
 * choice rule: presence alone skips the id, so a director's own edited row — even one that
 * turns the requirement off — is never touched, and a second run never writes twice.
 *
 * ---- C1 · AND THE ROSTER ROWS GO, ON THE SAME READ ----
 *
 * The four requirements the old roster importer created (`ensureRosterTraining()` in
 * netlify/actions/people.mjs, deleted this release) are removed from the plan here. They are
 * identified by `fromRoster: true`, the flag that importer already stamped on every row it
 * wrote and that nothing has ever displayed — so this reaches exactly the rows it made and
 * cannot reach a requirement a director created by hand, even one that happens to share a
 * title with a workbook column.
 *
 * WHY HERE AND NOT IN A SCRIPT. This function is the one place that already READS and WRITES
 * the plan on every read of it, so the repair is SELF-HEALING: the first `trainingPlan` an
 * ordinary member loads after deploy clears the rows, and there is nothing anybody has to
 * remember to run. A migration would have to be run once, on the live database, by a person —
 * and this repo's own record is that a step somebody must remember is a step that gets missed.
 * It is idempotent for the same reason the seed above is: after the first pass there is
 * nothing carrying the flag, so `changed` stays false and no write happens at all.
 *
 * THE COMPLETIONS ARE NOT TOUCHED. This deletes plan ROWS. `req:w2m` and its siblings live in
 * the year-scoped `progress` table, are real imported completions, and stay exactly where they
 * are — they simply stop resolving to anything, because nothing defines those ids any more.
 *
 * ITS ONLY CALLER IS readPlan(), BELOW, so every read of training_plan gets both of these for
 * free and BRANCH A holds on the very first member read, with no director action of any kind.
 * CAN THEREFORE WRITE ON AN ORDINARY MEMBER'S READ, and that is deliberate and safe for two
 * reasons: the guards make a repeat call a no-op, and the write itself sits inside
 * asMaintenance() so it cannot produce a phantom edit-log row attributed to whichever
 * member's request happens to be first after a fresh year or a cold database — the exact
 * failure netlify/lib/notice.mjs's seedBuiltIn() documents avoiding, and the one the events
 * sweep (db.mjs's own asMaintenance header) already paid for once. */
async function ensureBuiltInTraining() {
  const plan = (await kvGet("training_plan", {})) || {};
  let changed = false;
  for (const b of BUILT_IN_TRAINING) {
    if (!b.seed) continue;
    if (plan[b.id]) continue;
    plan[b.id] = { assign: b.assign || {} };
    changed = true;
  }
  /* C1 — the roster importer's own rows, and only those. */
  for (const [id, entry] of Object.entries(plan)) {
    if (entry && entry.fromRoster) { delete plan[id]; changed = true; }
  }
  if (changed) await asMaintenance(() => kvSet("training_plan", plan));
}

/* IA-L30, 3 September 2026 — A REQUIREMENT'S NOTE LIVED IN TWO LAYERS AND NOW READS AS ONE.
 *
 * The plan row carries a `note` and repo/assets/js/app.js draws it through
 * ed("req:<id>:note", …), which is a page WORDING OVERRIDE stored in the `overrides` bucket
 * and preferred over whatever the plan says. The training pane reads the plan and could not
 * see that layer at all, so a director editing the note there changed a sentence no member
 * was reading — and neither screen said a word about the other.
 *
 * REBUILT 4 September 2026, because the first fix COPIED the override into the plan and then
 * DELETED the key, on an ordinary member's read. Both halves of that broke the shared
 * contract: a migration may not delete what it migrated from (backing the release out then
 * leaves a bucket nothing can put back), and a migration may not run on a member's page load.
 *
 * SO IT IS A FOLD, NOT A MIGRATION. Nothing is written and nothing is removed here. The
 * override is laid over the plan IN MEMORY on the way past, so the pane and the page resolve a
 * requirement's reason to the same string — the override when there is one, because that is
 * the sentence actually on screen, and the plan's own note when there is not. Pure, so it is
 * safe on the read path every member takes.
 *
 * IT BECOMES DURABLE ON A DIRECTOR'S WRITE, which is where a migration belongs: every action
 * that saves the plan reads it through here and stores what it read, so the folded words land
 * in the plan the first time anybody saves. And when a director REWRITES the reason in the
 * pane, adminSaveTrainingPlan drops that one override key — see dropReqNoteOverrides() — so
 * the sentence stops living in two places at the moment somebody states which one they meant. */
/* ===== IA-L30b, 4 SEPTEMBER 2026 — WHAT THE STORED SENTENCE IS, AND THE AMPERSAND THAT
 *       GREW ANOTHER `amp;` EVERY TIME ANYBODY EDITED IT ====================================
 *
 * THE DECISION FIRST, BECAUSE THE REST FOLLOWS FROM IT: A REQUIREMENT'S NOTE IS PLAIN TEXT.
 * Not markup. Three things on this site already said so, and the fold below was the only one
 * that did not:
 *   · repo/modules/training.json ships `"note": "Review Badger Supports Brand & Style Basics"`.
 *     A bare `&` is not how HTML spells an ampersand, so that value is not HTML;
 *   · the training pane draws the note into a <textarea> through esc() and reads `.value` back
 *     (the Description control in trnForm(), repo/assets/js/app.js), so the box a director
 *     types in shows the stored string character for character; and
 *   · the member's page draws it with ed("req:<id>:note", r.note, "p", "step-reason"), and ed()
 *     ESCAPES — the call passes no `raw` argument — so the render spells the stored bytes out
 *     as words rather than executing them.
 *
 * WHAT WAS WRONG. The fold was `String(body)`, and `body` is not words. repo/assets/js/
 * editor.js records an in-page edit as `el.innerHTML` (recordText(), and the three
 * `state.data.text[k] = el.innerHTML` lines beside it), and the innerHTML of an escaped render
 * hands the ESCAPE back:
 *
 *     shipped                Review Badger Supports Brand & Style Basics
 *     edited once on page    Review Badger Supports Brand &amp; Style Basics
 *
 * That is the real shipped note of the `brand` requirement. There is no markup and no intent
 * anywhere in it — it is prose with an ampersand. The fold then hands that to the pane's
 * Description box and, on the next pane save, into `plan.note`, where ed() escapes it again:
 * the director reads `&amp;` where the member should read `&`. And an in-page edit can carry
 * markup, because editor.js records innerHTML and the page toolbar can bold a word, so a
 * bolded phrase reached the pane as `<b>…</b>` spelled out.
 *
 * THE FIX: noteFromPage() below is THE EXACT INVERSE OF ONE RENDER, and it ends by handing its
 * result to the SAME cleaner and the SAME cap adminSaveTrainingPlan uses — so a sentence typed
 * on the page reads back as the same sentence typed in the pane. Tags out, entities back, then
 * sanitizeHTML().slice(0, 2000).
 *
 * ONE PASS OVER THE ENTITIES, NEVER TO A FIXED POINT, and this is the load-bearing choice.
 * `String.replace(re, fn)` never re-reads what it just wrote, so `&amp;quot;` decodes to
 * `&quot;` and stops — which is exactly right: a director who deliberately types the six
 * characters `&quot;` on the page gets those six characters stored and rendered back, the same
 * as if they had typed them in the pane. Decoding REPEATEDLY would fully repair a value an
 * earlier cycle has already damaged, and it is rejected for that: it would make the two doors
 * disagree — the page would turn a typed `&amp;` into `&` and the pane would not — and there
 * is no signature to tell the two cases apart, because an escaped `&amp;` and a typed `&amp;`
 * are the same seven bytes. A silent rewrite of somebody's words is not a repair.
 *
 * IT IS A FIXED POINT, and that matters more here than it did in the version this is ported
 * from. The fold is PURE — it writes nothing — so it runs on every read for ever, and a
 * flattening that was not idempotent would hand the pane a different sentence on every visit.
 * Measured over five folds of the shipped `brand` note and of a once-damaged one: the first
 * comes out unchanged, the second stays once-damaged rather than gaining a third layer. A
 * damaged note is repaired by retyping the sentence, through either door.
 *
 * WHITESPACE IS COLLAPSED, and that IS a real change to a value that round-trips: two spaces
 * typed in the pane become one the first time somebody edits that sentence on the page. It is
 * deliberate. The render puts the note inside one <p>, where a browser collapses runs of
 * whitespace anyway, so the collapsed form is what every member was already reading — and
 * without it this is not a fixed point: a stored trailing space would come back on the next
 * read and the pane would be handed a different string each time.
 *
 * TWIN IN THE MOCK — repo/assets/js/app.js's mockNoteFromPage(), same table, same lists, same
 * order of operations. ops/suite_lists.mjs lifts that one out of the shipped source and runs it
 * beside this one over one corpus, because gates/parity.mjs compares action names, shapes and
 * tiers and cannot see two flatteners disagreeing. */

/* THE FIVE ESCAPES ed() PRODUCES (esc(), repo/assets/js/app.js), PLUS THE ONE A BROWSER
   PRODUCES ON ITS OWN: a non-breaking space serialises as `&nbsp;`, and contenteditable puts
   one wherever a trailing or doubled space would otherwise be dropped. Deliberately NOT a
   general HTML entity table — that would be a second copy of a standard nobody here is
   maintaining, and everything outside this list already arrives as itself. */
const NOTE_ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'",
                        "&nbsp;": " ", "&#160;": " " };
const NOTE_ENTITY_RE = /&(?:amp|lt|gt|quot|#39|nbsp|#160);/g;

/* THE TAGS THE PAGE TOOLBAR CAN PUT INSIDE A SENTENCE — bold, italic, underline, a link, and
   execCommand's own colour wrapper (buildTextToolbar(), repo/assets/js/editor.js). These
   VANISH, because a browser draws no gap at their edges: flattening `Read the <b>policy</b>.`
   to a space would store `Read the policy .` — a space before a full stop — for ever. Every
   OTHER tag becomes ONE SPACE, because that is where a browser really does break the line: a
   <br>, or the <div> contenteditable makes when somebody presses Enter, and `Do this.<br>Then
   that.` must not be stored as `Do this.Then that.`
   THE LIST NAMES THE INLINE ONES ON PURPOSE, so the tag nobody thought of fails in the harmless
   direction: forgetting an inline tag costs one stray space, forgetting a BLOCK tag runs two
   sentences together with no gap at all. */
const NOTE_INLINE = /^<\/?(?:a|b|strong|i|em|u|s|strike|span|font|sub|sup|small|big|code|mark|abbr|cite|q|wbr)\b[^>]*>$/i;

function noteFromPage(body) {
  const flat = String(body == null ? "" : body)
    .replace(/<[^>]*>/g, (t) => (NOTE_INLINE.test(t) ? "" : " "))
    .replace(NOTE_ENTITY_RE, (e) => NOTE_ENTITIES[e]);
  /* sanitizeHTML LAST, over the DECODED text, and it is not decoration: decoding is the step
     that can turn `&lt;script&gt;` back into a tag, so the same gate the pane's own write path
     uses (adminSaveTrainingPlan, below) runs over the result, with the same 2000 cap. Before
     the whitespace collapse, so that a truncated tag it strips off the end cannot leave a
     trailing space behind — which would stop this being a fixed point. */
  return sanitizeHTML(flat).replace(/\s+/g, " ").trim().slice(0, 2000);
}

async function foldReqNoteOverrides(plan) {
  const ov = await kvGet("overrides", null);
  const text = ov && ov.text;
  if (!text || typeof text !== "object") return plan;
  for (const k of Object.keys(text)) {
    const m = /^req:(.+):note$/.exec(k);
    if (!m) continue;
    const body = text[k];
    /* isSafeKey for the same reason mergeBucket() has it: this id comes out of a stored map
       and is about to become a property name on the plan. */
    /* `body == null` AND NOTHING ELSE — IA-L30b, 4 September 2026. This read
       `|| !String(body).trim()` as well, so clearing the reason ON THE PAGE threw the clearing
       away and the old words repainted on the next read. The pane means the opposite by the
       same gesture: adminSaveTrainingPlan stores a blank note AS WRITTEN, and the blank-handling
       note above it says why — a blank note is a director's deliberate deletion, and refilling
       it would silently undo them. Two doors into one stored sentence cannot mean different
       things by an empty box. `body == null` stays, because that is a different question: null
       is "no value stored under this key", not "a director cleared the box".

       WHAT THIS STILL DOES NOT REACH, written down because it makes the deletion less complete
       than it reads: allDefs() and resolveFor() both resolve a note as `entry.note || def.note
       || ""`, so a stored blank falls through to the SHIPPED definition's sentence for a
       built-in that has one — `brand` and `skills-guide` do, `compliance` does not. A director
       who clears the box therefore watches the definition's words come back rather than
       nothing, through EITHER door, which is the sense in which the two now agree. Making a
       blank STICK means reading `entry.note !== undefined ? entry.note : def.note`, and that is
       deliberately not done here: adminImportTrainingPlan sends `note: ""` for every row of a
       sheet whose Note column is empty (`if (iNote >= 0) want.note = cell(iNote)`), so the same
       change would blank every note on the site the next time a director uploads the training
       spreadsheet — on a live database that cannot be rolled back. It needs the importer's own
       "an absent cell is unmentioned, not blank" rule first, and that is a separate change with
       its own evidence. */
    if (!isSafeKey(m[1]) || body == null) continue;
    /* noteFromPage(), not String(body): what the page hands back is the innerHTML of an escaped
       render, and a requirement's note is plain text. See its header immediately above. */
    plan[m[1]] = Object.assign({}, plan[m[1]] || {}, { note: noteFromPage(body) });
  }
  return plan;
}

/* THE ONE PLACE A `req:<id>:note` KEY IS EVER REMOVED, and it is a director rewriting that
   exact sentence in the training pane — never a migration, never a read.
 *
 * WHY REMOVING IT IS SAFE HERE when rule 1 forbids it anywhere else: the words the director
 * just typed are stored in `plan[id].note` in the same request, and the plan's note is what
 * BOTH builds fall back to when the override is absent — this one, and the one published
 * before 3 September, whose renderer passes the plan's note to ed() as its default. So the
 * sentence survives the removal in a place either build reads. Leaving the key would mean the
 * old override kept winning over what the director had just written, which is the two-layer
 * bug itself.
 *
 * Only the ids whose note this save actually carried, so nothing else in the wording store is
 * touched. Twin in the Mock (repo/assets/js/app.js, mockDropReqNote). */
async function dropReqNoteOverrides(ids) {
  if (!ids || !ids.length) return;
  const ov = await kvGet("overrides", null);
  const text = ov && ov.text;
  if (!text || typeof text !== "object") return;
  let changed = false;
  for (const id of ids) {
    const k = "req:" + id + ":note";
    if (Object.prototype.hasOwnProperty.call(text, k)) { delete text[k]; changed = true; }
  }
  if (changed) await kvSet("overrides", ov);
}

const readPlan = async () => {
  await ensureBuiltInTraining();
  const plan = (await kvGet("training_plan", {})) || {};
  return foldReqNoteOverrides(plan);
};
const readCustom = () => kvGet("training_custom", []);

/* AITRAIN — the distinct docIds a batched resolveFor() loop needs notice data for, gathered
 * from the SAME candidate set resolveFor()'s own `consider` map draws from (custom entries,
 * plus every built-in that is currently a KEY of plan) rather than hard-coded to "ai-use": the
 * shape `completeFrom: {notice: docId}` is generic even though exactly one requirement carries
 * it today. Costs nothing when nothing has completeFrom, and stays O(distinct documents) — not
 * O(people) — when something does, which is what keeps planContext()'s batching real (Q21 ·
 * A172's own reasoning, extended to a second kind of per-person read). */
function completeFromDocIds(plan, custom) {
  const ids = new Set();
  for (const c of custom) if (c.completeFrom && c.completeFrom.notice) ids.add(String(c.completeFrom.notice));
  for (const id of Object.keys(plan)) {
    const b = builtInDef(id);
    if (b && b.completeFrom && b.completeFrom.notice) ids.add(String(b.completeFrom.notice));
  }
  return [...ids];
}

/* A built-in requirement's definition lives in the site's own JSON, which the backend cannot
   read at runtime — so it is DERIVED into the function bundle at build time (see
   ops/build_public.mjs) and imported here. A plan entry's title and note stay what they always
   were: the director's OVERRIDES, applied on top of the definition, never the definition
   itself.
   Before 31 July 2026 there was no definition here at all. A built-in was synthesised as
   { id, title, note } from whatever the plan happened to hold, so `module` and `url` came back
   empty for requirements that have both — A607, which a member saw as a training row with no
   icon and no button. The test that catches this class: FOR EVERY FIELD THE SERVER RETURNS,
   ASK WHICH HALF ACTUALLY KNOWS IT. A field the server merely passes through is a field it
   will one day return empty. */
async function allDefs() {
  const plan = (await readPlan()) || {};
  const custom = (await readCustom()) || [];
  /* B1.2 — AND THE EIGHT NEW FIELDS COME OUT WITH THE PLAN ROW APPLIED ON TOP, which is
     planOver()'s own precedence (R3: the row is an OVERLAY on the stored entry). Scoped to the
     new fields deliberately: merging the whole row here would change what `title` and `note`
     mean on THIS list, which is a different question from the one this release is answering,
     and the built-in branches below already state their own precedence for those two. */
  /* WF200 item 162 — the plan row's link rides out with the eight: planOver() has
     already laid it over the stored entry, so stating it here is what makes an
     edited link the one this catalogue — and the wizard reopening from it — shows. */
  const defs = custom.map((c) => { const over = planOver(c, plan[c.id]); return { ...customDef(c), url: over.url || "", ...trainFields(over) }; });
  /* S4, 11 August 2026 — EVERY BUILT-IN, WHETHER OR NOT A DIRECTOR HAS ADDED IT TO THE PLAN.
     This loop used to run over the plan alone, so a built-in was synthesised only when its id
     was already a KEY of training_plan — and ensureBuiltInTraining() seeds exactly one id
     (`ai-use`, the only one carrying `seed: true`). `compliance`, `brand` and `skills-guide`
     were therefore absent from this list on a fresh site, `def` came back undefined in
     completeRequirement, and BOTH of its guards were skipped: the one that cannot fire is not
     a guard. Proved on the running router — a member posted `{requirementId:"compliance",
     done:true}` against an unseeded plan and `req:compliance` was written, `{"ok":true}`.
     The definitions are in the bundle already (netlify/lib/builtin-training.mjs, derived by
     ops/build_public.mjs); nothing new is read here, the list simply stops being filtered by
     something that has nothing to do with what a requirement IS.
     WHAT THIS DOES NOT CHANGE: resolveFor() below still builds its candidate set from the plan
     and the custom list, so an unseeded built-in is still assigned to nobody. AITRAIN
     DECISION 2's opt-in is untouched — this is the catalogue of what exists, not of what is
     switched on. */
  for (const b of BUILT_IN_TRAINING) {
    if (defs.some((d) => d.id === b.id)) continue;
    const v = plan[b.id] || {};
    defs.push({ id: b.id, title: v.title || b.title || "", note: v.note || b.note || "",
                module: b.module || "", url: v.url !== undefined ? v.url : (b.url || ""), custom: false, builtIn: true,
                completeFrom: b.completeFrom || null,
                /* NOTHING SHIPPED CARRIES ONE. repo/modules/training.json has no icon, colour
                   or position on any of its four requirements, so `b` contributes nothing here
                   and a built-in nobody has edited returns icon "" — which is the answer the
                   browser falls back from, and is not a default invented on this side. */
                ...trainFields(planOver(b, v)) });
  }
  for (const [id, v] of Object.entries(plan)) {
    if (defs.some((d) => d.id === id)) continue;
    const b = builtInDef(id) || {};
    defs.push({ id, title: v.title || b.title || "", note: v.note || b.note || "",
                module: b.module || "", url: v.url !== undefined ? v.url : (b.url || ""), custom: false, builtIn: true,
                /* AITRAIN · DECISION 4's guard (completeRequirement, adminMarkTraining, below)
                   reads this off the def allDefs() hands back — never off the plan row, which
                   a director's own POST body cannot set (adminSaveTrainingPlan/
                   adminAddRequirement carry no field for it) and must not be able to spoof. */
                completeFrom: b.completeFrom || null,
                ...trainFields(planOver(b, v)) });
  }
  /* B1.3 — the catalogue comes out in the order a director arranged it, and the SAME comparator
     answers on the member's list below and in the admin plan editor. */
  return defs.sort(byTrainOrder);
}

/* R5 · WHAT "Director", "Staff" AND "Volunteer" MEAN WHEN THE ROSTER SAYS "Associate Director".
 *
 * The three assignment checkboxes emit exactly those three words (repo/assets/js/app.js's
 * levels()). `profile.roleLevel` is free text whose real values are the six this site's own
 * field registry names — "Director, Associate Director, Coordinator, Peer Facilitator,
 * Volunteer, Advisor" (netlify/lib/fields.mjs) — so comparing a checkbox against the raw cell
 * matched almost nobody: "Staff" was on nobody's roster row and therefore matched ZERO people,
 * and "Director" missed every Associate Director. Proved on a real database before this
 * change: four people spanning Executive Director, Associate Director, Coordinator and Peer
 * Facilitator, and both a Staff-assigned and a Director-assigned requirement resolved to false
 * for all four.
 *
 * BUCKETED BY SUBSTRING, THE WAY repo/assets/js/app.js's levelOf() ALREADY DOES IT, including
 * its fall back to `internalTitle` when the level cell is blank — that function is the half
 * that was right, and a bucketing rule that is nearly the same is worse than one that is
 * plainly different. Neither half can import the other, so this is a mirror in the same sense
 * moduleFromUrl() mirrors siteModuleOf().
 *
 * ONE TABLE, AND BOTH HALVES OF THE ANSWER COME OUT OF IT: the NAME a checkbox emits and the
 * words that put somebody in that bucket sit on the same row. A list of names beside a separate
 * list of matchers is two lists that have to be kept in step by eye, which is the shape this
 * repo has paid for repeatedly — adding a bucket here is one row, not two edits.
 *
 * ORDER IS LOAD-BEARING, exactly as it is in levelOf(): "Volunteer Coordinator" contains
 * neither "exec" nor "director" and lands in Volunteer, and an "Associate Director" is caught
 * by the first row before anything else can claim them. THE LAST ROW MATCHES NO WORDS AND IS
 * THEREFORE THE FALL-THROUGH — anybody with a role level this site does not otherwise
 * recognise is Staff, which is what makes "Staff" mean something at all. It is a row rather
 * than a constant beside the table so that the whole answer is still one thing to read.
 * AN EMPTY CELL IS IN NO BUCKET, so a person with no role level on file is never swept into a
 * level assignment by accident.
 *
 * `id`, NOT `label`: these are the values a checkbox EMITS and the plan STORES, matched as
 * identifiers, and they are not words anybody reads off this backend. gates/coverage.mjs makes
 * the same distinction under `STRUCT_PROPS` and does not ask for an editor key on them — which
 * is the right answer twice over, because a key here would let somebody re-word "Volunteer" in
 * the browser while every stored assignment went on saying the old thing. */
/* THE STRUCTURED FIELD DECIDES, AND ADVISOR IS ITS OWN BUCKET. His ruling, 12 September 2026.
 *
 * This read `roleLevel || internalTitle` and never read `memberType` — the one field on the
 * roster whose stated values are exactly the buckets below ("Staff, Volunteer, Advisor",
 * netlify/lib/fields.mjs). So a person saved as Member type Volunteer with Internal title
 * "SPILL Coordinator" resolved to Staff on this backend, which is what decides who owes what.
 * A display string was overriding a structured answer.
 *
 * THREE KINDS OF EVIDENCE, IN ORDER: memberType is a closed set and decides when it is filled
 * in; roleLevel is structured free text and decides when memberType is blank; internalTitle is
 * a DISPLAY STRING and is reached only when both structured fields are empty — the one case
 * where guessing from a title beats answering nothing. An empty profile is in no bucket.
 *
 * ADVISOR was previously swept into Staff by the fall-through, so every Staff-assigned
 * requirement reached advisors. It is now a bucket of its own, and repo/assets/js/app.js's
 * levels() emits it as a fourth checkbox. Recorded in docs/DECISIONS.md, because it moves
 * training off people who were receiving it.
 *
 * ORDER IS LOAD-BEARING: "Volunteer Coordinator" contains neither "exec" nor "director" and
 * lands in Volunteer; "Associate Director" is caught by the first row. Advisor sits ABOVE
 * Volunteer so that neither can steal the other, and above the empty fall-through row which is
 * what makes "Staff" mean anything. `id`, not `label` — these are the values a checkbox emits
 * and the plan stores.
 *
 * ITS TWIN IS levelOf() IN repo/assets/js/app.js. Neither half can import the other; they are a
 * mirror in the same sense moduleFromUrl() mirrors siteModuleOf(). Change one, change both. */
const LEVELS = [
  { id: "Director", words: ["exec", "director"] },
  { id: "Advisor", words: ["advisor", "adviser"] },
  { id: "Volunteer", words: ["volunteer"] },
  { id: "Staff", words: [] },
];
function bucketFor(text) {
  const r = String(text || "").toLowerCase();
  if (!r) return "";
  for (const l of LEVELS) if (!l.words.length || l.words.some((w) => r.includes(w))) return l.id;
  return "";
}
function levelOf(prof) {
  if (!prof) return "";
  /* MEMBER TYPE AND ROLE LEVEL ARE DIFFERENT AXES. Member type's stated range is exactly
     "Staff, Volunteer, Advisor" (netlify/lib/fields.mjs) — it carries no value that can mean
     Director, so taking it first unconditionally resolved every Executive Director to Staff.
     Volunteer and Advisor on Member type are final, because those are the two a display title
     wrongly promotes out of and his ruling is that the structured field wins. Director is the
     seniority axis and is decided by Role level, then by the title. Staff is what is left.
     Its twin is levelOf() in repo/assets/js/app.js. Change one, change both. */
  const t = bucketFor(prof.memberType);
  if (t === "Volunteer" || t === "Advisor") return t;
  const senior = bucketFor(prof.roleLevel) || bucketFor(prof.internalTitle);
  if (senior === "Director") return "Director";
  return t || senior || "";
}

/* EXPORTED FOR GOALS (GOALS-ROLE, 8 Oct 2026). Which roles have goals is decided by this same
   bucket, so netlify/actions/goals.mjs imports it rather than keeping a second copy of the words;
   the Mock's twin is levelIdOf() in repo/assets/js/app.js. */
export { levelOf, LEVELS };

/* Does this requirement apply to this person? Presets first — everyone, a role level, a
   directorate — then the per-person add and drop lists, which win. */
function appliesTo(entry, person) {
  const a = entry.assign || {};
  const prof = person.profile || {};
  const u = person.username;
  if ((entry.drop || []).includes(u)) return false;
  if ((entry.add || []).includes(u)) return true;
  /* HIS RULING, 24 August 2026: a Badger SPILL Student Supporter owes the SPILL AI policy
     and nothing else, so the two org-wide items carry `exceptAreas: ["spill"]`. Tested BEFORE
     `everyone`, which is the only order in which an exception can win, and AFTER `add`, so a
     named individual can still be put back on an item their directorate is excused from.
     Read from profile.area — the stored assignment — never from the free-text directorate
     cell. Its twin is reqApplies() in repo/assets/js/app.js. */
  if (Array.isArray(a.exceptAreas) && a.exceptAreas.length) {
    if (a.exceptAreas.includes(areaOf(prof))) return false;
  }
  /* ASSIGNED TO BADGER SPILL, WHOEVER ELSE THEY ARE. `areas` cannot express this: it reads
     the person's ONE stored directorate, and a Wellness & Support facilitator who takes Spills
     has `wellness` there. This reads the add-on instead, so the SPILL AI policy reaches every
     Student Supporter and coordinator without moving anybody out of their own team.
     Its twin is reqApplies() in repo/assets/js/app.js. */
  if (a.spill && inSpill(prof)) return true;
  if (a.everyone) return true;
  if (Array.isArray(a.levels) && a.levels.length) {
    /* R5 — the BUCKET, never the raw cell. See LEVELS above. */
    if (a.levels.map(String).includes(levelOf(prof))) return true;
  }
  /* S2 — the person's ASSIGNED area, not a substring of whatever their directorate cell says.
     Same single answer the `area` tier now uses (netlify/lib/store.mjs), so "which directorate
     is this person in" has one meaning on this backend rather than two that agree until
     somebody retypes a cell. Migration 010 filled the field in from the old rule, so no
     area-assigned requirement changed hands on the day this moved. */
  if (Array.isArray(a.areas) && a.areas.length) {
    if (a.areas.includes(areaOf(prof))) return true;
  }
  return false;
}

/* Q21 · A172. `resolveFor` reads three things that are IDENTICAL for every person — the plan,
 * the custom list — and one that is per-person, the done set. Called in a loop over the roster
 * it re-read all three per person: measured 1 August 2026 at exactly 3.00 statements per extra
 * person, which is 259 sequential round trips at 83 people, in ONE request, on a database
 * billed for the time it stays awake.
 *
 * The fix is a context the loops build once and single-person callers never pass. Deliberately
 * NOT a second copy of this function: rule 3 has been paid for three times here, and a
 * "resolveForMany" would be the fourth. A caller that passes nothing behaves exactly as before,
 * which is what makes this safe to land without touching four call sites.
 *
 * `bagForYear` is already fetched by both loops for other reasons, so the per-person read is
 * not replaced by a cheaper query — it is replaced by NOTHING, using a value the caller had
 * in its hand already.
 */
async function planContext(year = acadYear()) {
  const plan = (await readPlan()) || {};
  const custom = (await readCustom()) || [];
  /* AITRAIN · DECISION 3, batched for a loop exactly the way `bag` above already is (Q21 ·
     A172) — one acceptanceIndex()/currentNotice() pair PER DOCUMENT, never one per person, so
     adminTrainingMatrix and adminTrainingCsv do not reintroduce the N+1 this function exists
     to avoid. Empty, and free, when nothing considered here carries completeFrom. */
  const noticeIdx = new Map();
  for (const docId of completeFromDocIds(plan, custom)) {
    const [held, cur] = await Promise.all([acceptanceIndex(docId), currentNotice(docId)]);
    noticeIdx.set(docId, { held, version: cur.version });
  }
  return { plan, custom, bag: await bagForYear(year), noticeIdx, exemptions: await exemptionsByYear(year) };
}

/* AITRAIN · DECISION 3 — is `person` done with a completeFrom-derived requirement, reusing the
 * SAME predicate netlify/lib/notice.mjs already exports rather than re-deriving one from raw
 * rows (the brief's own stop condition). Two shapes of the identical rule:
 *   · no ctx (a single person: trainingPlan, completeRequirement, adminAssignTraining,
 *     adminMarkTraining) — noticeOutstandingFor() IS the predicate, called directly.
 *   · ctx (a roster loop: adminTrainingMatrix, adminTrainingCsv) — the same accepts() export,
 *     applied to the batched acceptanceIndex()/currentNotice() pair planContext() fetched once.
 *     This is not a second implementation: it is netlify/actions/content.mjs's own
 *     adminNoticeStatus, which already compares `accepts(row.version, cur.version)` over an
 *     acceptanceIndex()-shaped map for the identical reason (a director-facing loop over many
 *     people) — the precedent this function copies rather than reinvents. */
async function completeFromDone(person, docId, ctx) {
  if (ctx && ctx.noticeIdx && ctx.noticeIdx.has(docId)) {
    const { held, version } = ctx.noticeIdx.get(docId);
    const row = held.get(person.username);
    return !!row && accepts(row.version, version);
  }
  return !(await noticeOutstandingFor(person.username, docId)).outstanding;
}

/* R3 · THE PLAN ROW IS AN OVERLAY ON THE STORED ENTRY, NEVER A REPLACEMENT FOR IT.
 *
 * `entry: plan[c.id] || c` swapped the whole custom entry for the plan row the moment one
 * existed — and the plan rows written for a custom requirement are PARTIAL by construction.
 * adminAddRequirement stores the assignment in training_custom and writes no plan row at all;
 * adminAssignTraining then creates `{ add: [one person], drop: [] }`, with no `assign` key on
 * it. So appliesTo() read `entry.assign || {}` = `{}`, and the requirement vanished from every
 * list except the one person who had just been named. Measured before this change: a
 * requirement added for EVERYONE resolved for a third party, one unrelated person was assigned
 * individually, and the same third party resolved false in the next breath. Excusing somebody
 * (`mode: "drop"`) does the identical damage from the other direction.
 *
 * THE MOCK (repo/assets/js/app.js's own resolveFor) HAS ALWAYS DONE THIS CORRECTLY, field by
 * field — `assign: over.assign !== undefined ? over.assign : d.assign` — and it is the
 * reference here rather than the thing to bring into line, because its answer is the one that
 * does not lose anybody's training.
 *
 * A KEY-WISE MERGE RATHER THAN A HAND-WRITTEN FIELD LIST, deliberately: a director's override
 * wins for every field they actually set, everything else falls back to what was stored, and a
 * field added to either shape later is carried without a second edit somewhere else. A list of
 * fields here would be one more thing that has to be kept in step with adminSaveTrainingPlan,
 * and stale-by-omission is exactly the failure this function just had. */
function planOver(entry, over) {
  if (!over) return entry;
  const out = { ...entry };
  for (const k of Object.keys(over)) if (over[k] !== undefined) out[k] = over[k];
  return out;
}

async function resolveFor(person, year = acadYear(), ctx = null) {
  const plan = ctx ? ctx.plan : ((await readPlan()) || {});
  const custom = ctx ? ctx.custom : ((await readCustom()) || []);
  const done = ctx
    ? (ctx.bag.get(person.username) || new Set())
    : new Set(await itemsFor(person.username, year));
  /* TRAINING EXEMPTION — the row for this person and year, read once here so every
     requirement below carries the same answer. `exempt` never touches `done`: the
     completion records say what they say, and the exemption says what is owed. */
  const exempt = ctx
    ? !!(ctx.exemptions && ctx.exemptions.has(person.username))
    : !!(await exemptionForYear(person.username, year));
  const out = [];

  const consider = new Map();
  /* `def` carries the derived module (customDef, above) so the row this hands the member has the
     same `module` allDefs() reports and the same one completeRequirement guards on. `entry`
     answers who the requirement is assigned to and what a director overrode, and neither of
     those has anything to do with which page finishes it. */
  for (const c of custom) consider.set(c.id, { def: customDef(c), entry: planOver(c, plan[c.id]), custom: true });
  for (const [id, entry] of Object.entries(plan)) {
    /* The built-in's real definition, not a stub built from the plan. `module` and `url` are
       what the member's row needs to draw a book icon and a Start button, and what
       completeRequirement needs before it can refuse a tick that skipped the module. */
    if (!consider.has(id)) {
      const b = builtInDef(id);
      consider.set(id, {
        def: b || { id, title: entry.title || "", note: entry.note || "" },
        /* C3 · A PLAN ROW WITH NO `assign` FALLS BACK TO THE SHIPPED ONE, FOR A BUILT-IN.
           appliesTo() reads assignment off the plan row alone, so a row that carries a
           position and nothing else — which is exactly what a row written before a built-in
           was seeded looks like, and B1 gave sort order a second reason to write one —
           UNASSIGNED the built-in here while the Mock (repo/assets/js/app.js's own resolveFor:
           `assign: over.assign !== undefined ? over.assign : d.assign`) went on showing it.
           A defect only one half can see is A607 restated, and the preview was the half that
           was right, so this moves to match it rather than the other way round.

           THE KEY, NEVER THE VALUE. The fallback fires only when the row does not mention
           assignment at all; a row carrying an EXPLICIT `assign`, including an explicitly
           empty one, still decides — that is a director turning something off and it stands.
           So this direction can only ever RESTORE a requirement, never remove one.

           SCOPED TO A BUILT-IN because only a built-in has a shipped definition to fall back
           to: `b` is falsy for an orphaned plan key, and an orphan's row is still the only
           thing that says who it applies to (adminDeleteRequirement's D2 note). Written as one
           substitution rather than through planOver(), because `entry` is the row and every
           other line below states its own precedence against `def` by hand. */
        entry: (b && entry.assign === undefined && b.assign) ? { ...entry, assign: b.assign } : entry,
        custom: false,
      });
    }
  }

  for (const [id, { def, entry, custom: isCustom }] of consider) {
    if (entry.off) continue;
    if (!appliesTo(entry, person)) continue;
    const due = dueDate(entry.due || def.due, year);
    /* AITRAIN · DECISION 3 — COMPLETION IS DERIVED, NOT SELF-REPORTED, for a requirement
       carrying completeFrom. `entry` is the plan row (never `def`, matching FACT 1's own rule
       that `appliesTo` only ever reads assignment off the plan) — but completeFrom is a
       DEFINITION property, ai-use's alone today, so it comes off `def`, the same place
       `module` and `url` already come from. */
    const cf = def.completeFrom;
    /* THE WALK IS THE COMPLETION — 22 August 2026, reported by Josie: every module of the Canva
       Skills Guide read `done` and the Training badge still said 1.
       Nothing ever wrote `req:skills-guide`. `completeRequirement` is the only thing that writes
       that key, its module guard was built to ALLOW the tick once the module is walked, and the
       only caller on the client is the document-signing path — so a requirement backed by a
       walkable module (skills-guide, and compliance, which everybody has) had no completion
       route at all. Reproduced against this file on a real database: 40 of 40 skills stored,
       row still `done: false`; one completeRequirement call and the badge drops.
       DERIVED HERE RATHER THAN TICKED BY THE CLIENT, the same shape completeFrom already uses
       one line down: the progress rows the badge disagrees with are in this half's own database,
       so the answer is a read, not a write somebody has to remember to make. It self-heals —
       every member who already finished reads done on their next load, with no migration and no
       director action. `done` is the item set this function already loaded, so it costs nothing.
       NOT VACUOUSLY TRUE, and that is the whole of the guard. moduleWalked() answers `true` for
       a module with no items so that a self-reported requirement carrying an unwalkable module
       (`brand`, whose module is the external style guide) can still be ticked by hand. Deriving
       from that answer would mark brand done for every Engagement member the moment it appeared.
       walkedFrom() returns FALSE on an empty list for exactly that reason — a requirement with
       nothing to walk is completed the way it always was. */
    const isDone = (cf && cf.notice)
      ? await completeFromDone(person, cf.notice, ctx)
      : (done.has(`req:${id}`) || walkedFrom(done, def.module));
    out.push({
      id,
      title: entry.title || def.title || "",
      note: entry.note || def.note || "",
      module: def.module || "",
      /* WF200 item 162 — the plan row's link wins when the row carries one, by the
         KEY and never the value (the assignment fallback above states the doctrine):
         a row with no link leaves the definition's, and a row with a blank one is a
         director clearing the link, so the member gets no link. For a custom entry
         `entry` is planOver()'s merge, so its url is already this same answer. */
      url: entry.url !== undefined ? entry.url : (def.url || ""),
      custom: !!isCustom,
      due: entry.due || def.due || "",
      done: isDone,
      exempt,
      overdue: !isDone && !exempt && isOverdue(due),
      individual: (entry.add || []).includes(person.username),
      /* B1.2 — the eight, with the plan row over the definition. `planOver(def, entry)` is the
         same precedence every line above states by hand (`entry.title || def.title`), written
         once rather than eight times, and it is the SAME call the catalogue makes, so a row on
         a member's list and its entry in `requirements` can never disagree. */
      ...trainFields(planOver(def, entry)),
    });
  }
  /* B1.3 — one comparator, and the member's list is the order the catalogue is in. */
  return out.sort(byTrainOrder);
}

async function personRow(username) {
  const rows = await sql`SELECT * FROM people WHERE username = ${username}`;
  return rows[0] || null;
}

/* The exemption standing trainingPlan reports for its person: the row for the current
   year, or the empty shape. yearLabel names the CURRENT RRR year even when there is
   no row, so the person's Training section can name the year its control would exempt. */
async function exemptionSummary(username) {
  const row = await exemptionForYear(username, acadYear());
  if (row) return { exempt: true, by: row.set_by, at: row.created_at, yearLabel: row.year_label };
  return { exempt: false, by: "", at: "", yearLabel: await rrrYear() };
}

/* ---------- TRAINING REWARDS, his round-4 rule of 3 October 2026 ----------
 * "Grant the reward when completion is confirmed by the existing training record or designated
 * training owner. Opening a page or starting a module should not count as completion."
 * VERIFIED MEANS ONE OF THREE THINGS, and a member's own tick of a box is none of them:
 *   · the module is WALKED — every item of it stored done (walkedFrom, the training record);
 *   · the requirement is DERIVED from a signature (completeFrom), and the signature holds;
 *   · a director MARKED it done (adminMarkTraining calls rewardTraining itself).
 * Paid once per requirement per academic year, so a renewal assigned in a new year pays again
 * and nothing else does (the ledger's dkey). The reward is dated the day it was actually
 * finished — the last walked item's day, or the signature's — so the one-time backfill an
 * administrator runs (adminRewardsBackfill) puts old completions in the term they belong to
 * rather than counting them as new activity. Called after every write that can finish one. */
async function completedOn(username, year, def) {
  if (def.completeFrom && def.completeFrom.notice) {
    const a = await latestAcceptance(username, def.completeFrom.notice).catch(() => null);
    return a && a.acceptedAt ? chiDayOf(a.acceptedAt) : "";
  }
  const ids = [...new Set(moduleItemsOf(String(def.module || "")).map((k) => String(k).split(":")[0]))];
  if (!ids.length) return "";
  const r = await sql`SELECT to_char(MAX(updated_at) AT TIME ZONE 'America/Chicago', 'YYYY-MM-DD') AS d FROM progress
                       WHERE username = ${username} AND year = ${year} AND module_id = ANY(${ids}) AND done = TRUE`;
  return (r[0] && r[0].d) || "";
}
const chiDayOf = (ts) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ts));
/* CHALLENGE ELIGIBILITY, his rule of 3 October 2026, 21:39: challenges appear only once every
   training currently assigned to the member is complete — read from the completion records
   (resolveFor's own `done`), never from which pages were opened. Optional items do not count,
   the same line the matrix and the member's own ring draw. Asked fresh on every read, so a new
   assignment hides challenges again and a completion reveals them. */
export async function assignedTrainingDone(username) {
  const person = await personRow(username);
  if (!person) return false;
  return (await resolveFor(person)).filter((a) => !a.optional).every((a) => a.done || a.exempt);
}
export async function syncTrainingRewards(username, opts = {}) {
  /* BEST-EFFORT: a reward that fails never fails the save that triggered it. */
  try { return await syncTrainingRewardsOrThrow(username, opts); } catch { return []; }
}
export async function syncTrainingRewardsOrThrow(username, { year = acadYear(), dryRun = false } = {}) {
  const person = await personRow(username);
  if (!person || person.active === false) return [];
  const defs = new Map((await allDefs()).map((d) => [d.id, d]));
  const done = new Set(await itemsFor(username, year));
  const out = [];
  for (const a of await resolveFor(person, year)) {
    if (!a.done) continue;
    const def = defs.get(a.id) || {};
    const verified = (def.completeFrom && def.completeFrom.notice) || walkedFrom(done, def.module);
    if (!verified) continue;
    /* dryRun counts what a press would pay and writes nothing (the backfill's preview); the
       eligibility walk above is the same either way, so the count cannot drift from the pay. */
    const row = dryRun ? await trainingAwardDue(username, a.id, { year })
                       : await rewardTraining(username, a.id, a.title, { year, earnedOn: (await completedOn(username, year, def)) || undefined });
    if (row) out.push(row);
  }
  return out;
}

export const trainingRoutes = {

  trainingPlan: {
    tier: "user",
    async run({ body, session }) {
      const who = body.username ? String(body.username).toLowerCase() : session.u;
      /* Looking at your own is a member action. Looking at somebody else's is a director
         action, and it is checked here rather than by hiding the control. */
      if (who !== session.u && !session.a) return no("This page is for directors.");
      const target = await personRow(who);
      if (!target) return no("No one on the roster matches that email.");
      if (who !== session.u && !trainInScope(await trainScope(session), target)) return no(MSG_OTHER_DIR_OPEN);
      return ok({
        year: acadYear(),
        plan: await readPlan(),
        assigned: await resolveFor(target),
        username: who,
        requirements: await allDefs(),
        exemption: await exemptionSummary(who),
      });
    },
  },

  completeRequirement: {
    tier: "user",
    async run({ body, session }) {
      const id = String(body.requirementId || "");
      if (!id) return no("Missing item.");
      const defs = await allDefs();
      const def = defs.find((d) => d.id === id);
      /* T0, 14 August 2026 — AN ID WITH NO DEFINITION IS REFUSED, NOT WRITTEN.
         Both guards below used to read `if (def && …)`, so an id that matched no definition and
         sat on nobody's list skipped both and fell through to setItem. Proved on the running
         router: a member posted `{requirementId:"ghost-requirement-099495",done:true}` and got
         {"ok":true}; a director later added a requirement whose slug matched, and the member's
         row for it came back ALREADY DONE the moment it existed. The tick was banked before the
         requirement was.
         allDefs() is the catalogue of everything that exists — every custom entry, every
         built-in whether seeded or not, every plan key — and resolveFor()'s candidate set is a
         subset of it, so nothing a member can legitimately be assigned is refused here. */
      if (!def) return no(MSG_NOT_A_REQUIREMENT);
      /* AITRAIN · DECISION 4 — CHECKED BEFORE THE MODULE GUARD BELOW, and unconditionally: a
         requirement carrying completeFrom is derived from a signature, never from a tick, in
         EITHER direction (`body.done` true or false) and whatever `body.viaModule` claims.
         Ai-use also carries a `module`, so without this check coming first, a caller that sent
         viaModule: true would sail past the module guard and reach the write below — exactly
         the fake-completion hole DECISION 4 exists to close. Checked first for the same reason
         it must never silently no-op: a caller gets a real refusal naming what to do instead,
         not "work through the module", which would be true of the wrong requirement. */
      if (def.completeFrom) return no(MSG_DERIVED_ONLY);
      /* A requirement backed by a module on this site is finished by walking the module, not by
         ticking a box — AND THE SERVER IS NOW THE ONE THAT SAYS WHETHER IT WAS WALKED.
         This used to read `!body.viaModule`: a field the client sends, with nothing behind it,
         checked by the half that has every one of that module's progress rows in the same
         database. `moduleWalked()` asks those rows. `viaModule` is no longer read anywhere on
         this backend; a client that still sends it is neither believed nor refused for it.
         UNCHANGED BY T0 AND THAT IS THE POINT: `def.module` is now filled in for a director-added
         requirement whose link names a walkable module (customDef, above), so this one line
         guards the case it could never see before without a second guard beside it. */
      if (def.module && !(await moduleWalked(session.u, def.module))) {
        return no(MSG_WALK_THE_MODULE);
      }
      await setItem(session.u, `req:${id}`, !!body.done);
      const me = await personRow(session.u);
      const rewards = await syncTrainingRewards(session.u);
      return ok({ assigned: await resolveFor(me), rewards });
    },
  },

  /* TRAINING-GATE, 14 November 2026 — A QUICK CHECK IS GRADED HERE, AND THIS IS THE ONLY
     DOOR THAT RECORDS ONE. The page sends its current set of picks; this action grades
     them against the server's own key (netlify/lib/quizkeys.mjs — a director's edited
     copy when one is stored, the authored copy otherwise, under the track's own pass
     bar) and writes the check's progress row itself when the set passes. The item doors
     refuse the tick outright (progress.mjs's quizProgressKey, asked in content.mjs), so
     there is no second way to record a check, and the answers are no longer served to a
     member to grade against (content.mjs's moduleContent and `quiz` reads strip them).
     What comes back is the grading — which picks were right — because the page's
     feedback is built on it and a member could always learn a right answer by trying
     each option and reading the explanation; see quizkeys.mjs on why that is not the
     hole. The hole was the RECORD, and the record is now written only from a pass. */
  quizCheck: {
    tier: "user",
    async run({ body, session }) {
      const raw = String(body.moduleId || "");
      const cut = raw.indexOf(":");
      const trackId = cut === -1 ? "" : raw.slice(0, cut);
      const moduleId = cut === -1 ? "" : raw.slice(cut + 1);
      if (!trackId || !moduleId || moduleId.includes(":")) return no("Missing item.");
      const eff = await effectiveQuiz(trackId, moduleId);
      if (!eff) return no(fmt("srv:quiz:no-check", "That module has no Quick Check to answer."));
      if (!answersFit(eff.quiz, body.answers)) {
        return no(fmt("srv:quiz:answers-do-not-fit", "Unable to Check. Those answers do not fit this Quick Check. Reload the page and try again."));
      }
      const grade = gradeQuiz(eff.quiz, body.answers);
      const passed = quizPassed(grade, eff.passBar);
      if (!passed) return ok({ passed: false, recorded: false, ...grade });
      await setItem(session.u, `${trackId}:${moduleId}:quiz`, true);
      const rewards = await syncTrainingRewards(session.u);
      return ok({ passed: true, recorded: true, ...grade, rewards });
    },
  },

  adminSaveTrainingPlan: {
    tier: "admin",
    async run({ body }) {
      /* SEC-001 · CHECKED ONCE, UP FRONT, BEFORE ANY ENTRY IS TOUCHED. `plan["__proto__"]` reads
         Object.prototype, so `cur.off = true` two lines down used to blank every requirement for
         every member for the life of the warm instance — including members nobody named.
         Reproduced 28 August 2026 (a bystander's assigned training went 2 → 0).
         Whole-request refusal rather than skip-the-bad-key: a director who sends one impossible
         name has sent a request this site does not understand, and half-applying it would leave
         them looking at a screen that says it saved. */
      const badKey = firstUnsafeKey(body.plan);
      if (badKey) return no(unsafeKeyMessage(badKey));
      /* WF200 item 162 — a plan save may now carry a link (applyTrainFields stores
         it), and it is judged by the one rule adminAddRequirement judges a new link
         by: text that is not an address in any reading refuses the WHOLE save, here,
         before any entry is touched, in the same words. A blank link is not refused:
         present and blank is a director clearing the link, and applyTrainFields
         stores the blank. */
      for (const uv of Object.values(body.plan || {})) {
        if (uv && uv.url !== undefined && String(uv.url == null ? "" : uv.url).trim() && !normalizeWebUrl(uv.url).url) {
          return no(fmt("srv:links:links-need-to-start-with", "Links need to start with https://"));
        }
      }
      const plan = (await readPlan()) || {};
      /* each named requirement as it stood before the write, for Change History (AD4OCT-9) */
      const planWas = {};
      for (const id of Object.keys(body.plan || {})) planWas[id] = JSON.parse(JSON.stringify(plan[id] || {}));
      /* IA-L30 — the requirements whose reason this save rewrote. The page's own wording
         override for each of them is dropped afterwards, so what a director types in the pane
         is what a member reads. See dropReqNoteOverrides(). */
      const noteIds = [];
      for (const [id, v] of Object.entries(body.plan || {})) {
        const cur = plan[id] || {};
        if (v.assign !== undefined) cur.assign = v.assign;
        if (v.due !== undefined) {
          const dv = String(v.due || "");
          /* WF265-28 — same rule as the wizard's validate: an impossible month/day is
             refused here rather than stored and rolled by dueDate() at read time. */
          if (dv && !dueExists(dv)) {
            return no(fmt("srv:trn:bad-due", "Unable to Save. A due date is written as month and day, like 10-01, and must be a date that exists."));
          }
          cur.due = dv;
        }
        if (v.off !== undefined) cur.off = !!v.off;
        if (v.title !== undefined && v.title) cur.title = plain(v.title, 160);
        if (v.note !== undefined) { cur.note = sanitizeHTML(String(v.note)).slice(0, 2000); noteIds.push(id); }
        /* B1.1 — the eight, written by THIS operation as well as by adminAddRequirement, so the
           full form and the step-by-step that is coming write the same record through the same
           door. Blank handling is stated once, above applyTrainFields(). */
        applyTrainFields(cur, v);
        plan[id] = cur;
      }
      await kvSet("training_plan", plan);
      /* AFTER the plan is stored, never before: the safety net goes only once the thing it
         protects has landed (the shared contract's rule 7). */
      await dropReqNoteOverrides(noteIds);
      /* `plan` is already what a read would fold: readPlan() laid every override over it on the
         way in, this loop wrote the rewritten notes over that, and the keys just dropped are the
         ones this loop wrote. So the pane gets back exactly what the page will render. */
      return ok({ plan, _log: { prev: { plan: planWas } } });
    },
  },

  adminAssignTraining: {
    tier: "admin",
    async run({ body, session }) {
      const id = String(body.requirementId || "");
      /* SEC-001 — the same door as adminSaveTrainingPlan's: `plan["__proto__"]` reads
         Object.prototype and `e.add.push(u)` below would hang an array on it. */
      if (!isSafeKey(id)) return no(unsafeKeyMessage(id));
      const u = String(body.username || "").toLowerCase();
      const mode = String(body.mode || "");
      const target = await personRow(u);
      if (!target) return no("No one on the roster matches that email.");
      if (!trainInScope(await trainScope(session), target)) return no(MSG_OTHER_DIR_SAVE);
      /* THE DECISION AND THE WRITE ARE ONE OPERATION (kvChange, netlify/actions/content.mjs): this person's lists are
         changed on the plan as it is stored at the write, readPlan()'s reading of it, so another person's assignment
         or exemption that landed after this request's first read is kept rather than written over. */
      await ensureBuiltInTraining();
      let modeWas = "clear";
      const plan = await kvChange("training_plan", async (stored) => {
        const next = await foldReqNoteOverrides(stored || {});
        const e = next[id] || {};
        /* this person's assignment before the write, for Change History (AD4OCT-9), in the words the
           request itself uses: added for them ("add"), exempt ("drop"), or the role default ("clear") */
        modeWas = (e.add || []).includes(u) ? "add" : (e.drop || []).includes(u) ? "drop" : "clear";
        /* A person is on at most one of the two lists. Adding somebody who was dropped is the
           same gesture as un-dropping them, so both lists are cleared first. */
        e.add = (e.add || []).filter((x) => x !== u);
        e.drop = (e.drop || []).filter((x) => x !== u);
        if (mode === "add") e.add.push(u);
        if (mode === "drop") e.drop.push(u);
        next[id] = e;
        return next;
      }, body);
      return ok({ plan, assigned: await resolveFor(target),
                  _log: { target: u, prev: { requirementId: id, username: u, mode: modeWas } } });
    },
  },

  adminMarkTraining: {
    tier: "admin",
    async run({ body, session }) {
      const u = String(body.username || "").toLowerCase();
      const target = await personRow(u);
      if (!target) return no("No one on the roster matches that email.");
      if (!trainInScope(await trainScope(session), target)) return no(MSG_OTHER_DIR_SAVE);
      const id = String(body.requirementId || "");
      /* AITRAIN · DECISION 4 — the SAME refusal a member's own completeRequirement gives,
         reached here too: a director's hand cannot write `req:ai-use` any more than the
         member's own can. This is the half his ruling is actually about — "the director's
         completion list and the signature list can never disagree" fails the moment ANY path
         can mark somebody done without a signature, not only the member-facing one. */
      const def = (await allDefs()).find((d) => d.id === id);
      /* T0 — AND THE SAME REFUSAL FOR AN ID THAT IS NOT A REQUIREMENT, for the reason the
         comment above already gives about the other guard: "the director's completion list and
         the signature list can never disagree" fails the moment ANY path can write a `req:` row,
         and a director's hand reaches this one. The measured hole was on completeRequirement,
         but `if (def && …)` is the same shape here and a ghost row written by a director is a
         ghost row. No legitimate call is refused: an id with no definition appears on no list
         and on no screen, so nothing a director can click can reach it. */
      if (!def) return no(MSG_NOT_A_REQUIREMENT);
      if (def.completeFrom) return no(MSG_DERIVED_ONLY);
      /* Marking somebody DONE by hand still works and still matters — a compliance session run
         in person is exactly that. Only the un-mark is refused, and only when the walk itself
         already says done, because that is the one case the write cannot reach. */
      if (!body.done && walkedFrom(new Set(await itemsFor(u, acadYear())), def.module)) {
        return no(MSG_WALK_RECORDS_IT);
      }
      await setItem(u, `req:${id}`, !!body.done);
      /* A DIRECTOR'S MARK IS THE DESIGNATED OWNER'S CONFIRMATION, so it pays the member's
         training reward (once per requirement per year; an un-mark takes nothing back). */
      if (body.done) await rewardTraining(u, id, def.title || id).catch(() => null);
      return ok({ assigned: await resolveFor(target) });
    },
  },

  /* TRAINING EXEMPTION — Nicholas's direction, 8 December 2026: "Exempt this year
     training requirements — have this option to be in Settings." One flag per person
     per programme year covers every requirement the site tracks for the year: all
     assigned training requirements (resolveFor stamps `exempt` on each) and RRR
     (myRrr and the joining read consult the same row through its year label).
     THE GATE IS THE ONE THAT ALREADY GOVERNS TRAINING ADMINISTRATION — tier `admin`
     plus the directorate scope every other per-person training write uses
     (trainScope / MSG_OTHER_DIR_SAVE); a super admin is unscoped by that same scope.
     Who set it and when are on the row and in the change log; there is no reason
     field — he bans reason prompts. */
  adminSetTrainingExemption: {
    tier: "admin",
    async run({ body, session }) {
      const u = String(body.username || "").toLowerCase();
      const target = await personRow(u);
      if (!target) return no(fmt("srv:training:no-one-on-the-roster", "No one on the roster matches that email."));
      if (!trainInScope(await trainScope(session), target)) return no(MSG_OTHER_DIR_SAVE);
      const year = acadYear();
      const was = await exemptionForYear(u, year);
      if (body.exempt) await setExemption(u, year, await rrrYear(), session.u);
      else await clearExemption(u, year);
      return ok({ exemption: await exemptionSummary(u), assigned: await resolveFor(target),
                  _log: { target: u, prev: { exempt: !!was }, next: { exempt: !!body.exempt } } });
    },
  },

  adminTrainingMatrix: {
    tier: "admin",
    async run({ session }) {
      const year = acadYear();
      /* SWP-58 — a director's matrix is their own directorate's people: the server does not send the rest (the client
         has always drawn only these, through scopeRoster) */
      const scope = await trainScope(session);
      /* TEST ACCOUNTS ARE NOT IN THE DENOMINATOR (C-12, 13 November 2026 — REPORTING-ACCURACY
         R-6). Every fraction this action feeds — a requirement's done of assigned, the Records
         screen's People tile — counted flagged test accounts as people, so a fictional
         account could move a completion percentage a director reports upward. SPILL's
         reporting has always filtered its test records out; Connect's flag is isTestProfile().
         A test account's own plan and marks still work everywhere else — this is the
         reporting population, not the person's record. adminTrainingCsv below reads the
         same people, as its own comment says. */
      /* Q-1336 (deep credit audit C-F6) — the same ceiling as the roster read in people.mjs:
         far above any active population the matrix can show, so nothing the screen draws is
         cut; it exists so the read stops growing without bound. */
      const people = (await sql`SELECT * FROM people WHERE active = TRUE LIMIT 10000`).filter((p) => trainInScope(scope, p) && !isTestProfile(p.profile));
      const ctx = await planContext(year);
      const plan = ctx.plan;
      const rows = [];
      const items = new Map();
      for (const p of people) {
        /* B1.4 — AN OPTIONAL ITEM IS NOT COUNTED, and this is a count of what is outstanding.
           Leaving it in would put a director's screen and the member's own ring permanently at
           odds — "3 of 4" here against "nothing left" there — which is two definitions of
           finished, the failure the comment below already names once. Nothing on the site is
           optional today, so no existing row moves. The list itself is not filtered anywhere:
           the item is still assigned, still drawn, still on the record and still in the CSV. */
        const all = await resolveFor(p, year, ctx);
        const assigned = all.filter((a) => !a.optional);
        /* PER-REQUIREMENT COUNTS — 18 August 2026, and the one refactor in the Training port.
           This action returned per-PERSON totals only, so "which training is furthest behind"
           was not derivable from it and the director's Records screen had no way to answer a
           question the design puts on its first row of tiles.
           BUILT FROM THE FULL RESOLVED LIST, not the filtered one, and each item carries its
           own `optional` flag: the tile that reads "furthest behind" filters optional out
           itself, exactly as the person totals above do, while the assignments review — which
           has to name people, not count them — needs the optional items too.
           `doneBy` is what lets that review say "somebody has already finished this, and that
           record is kept" without a second round trip. It carries usernames this action
           already returns in `rows`, so it exposes nothing new, and the tier is unchanged. */
        for (const a of all) {
          let it = items.get(a.id);
          if (!it) {
            it = { id: a.id, title: a.title || a.id, shortTitle: a.shortTitle || "",
                   optional: !!a.optional, assigned: 0, done: 0, overdue: 0, exempt: 0, doneBy: [], exemptBy: [] };
            items.set(a.id, it);
          }
          it.assigned++;
          if (a.done) { it.done++; it.doneBy.push(p.username); }
          else if (a.overdue) it.overdue++;
          if (a.exempt) { it.exempt++; it.exemptBy.push(p.username); }
        }
        /* AITRAIN — read off `a.done`, resolveFor's OWN answer, rather than re-deriving it from
           the bag a second time. Harmless duplication before this task (a.done and the bag
           agreed for every requirement that existed), but a completeFrom requirement is never
           written to the bag at all — DECISION 4 forbids it — so re-deriving here undercounted
           a signed member as still outstanding on the one screen this ruling is actually about.
           adminTrainingCsv's own `status` field already took this shortcut correctly; this
           brings the matrix's count in line with it rather than leaving two definitions of
           "finished" to drift, which is the exact failure class the comment beside CSV's status
           field already names. */
        const done = assigned.filter((a) => a.done).length;
        rows.push({
          username: p.username,
          name: shownName(p.name || p.username.split("@")[0]),
          rosterName: rosterNameOf(p.name || p.username.split("@")[0]),
          directorate: (p.profile || {}).directorate || "",
          roleLevel: (p.profile || {}).roleLevel || "",
          /* memberType, 12 September 2026 — the Mock's twin of this row carries it and levelOf()
             now reads it, so leaving it off here is the one-sided edit iron rule 2 exists for. */
          memberType: (p.profile || {}).memberType || "",
          internalTitle: (p.profile || {}).internalTitle || "",
          /* THE TWO DERIVED VALUES appliesTo() ACTUALLY READS, answered by the half that owns
             them. The assignments review on the client re-asks the same question with the same
             predicate (reqApplies() there, this function's own mirror), and it can only get the
             same answer if it is given areaOf()'s and levelOf()'s output rather than the raw
             roster cells — S2 is exactly the escalation that follows from reading the cell. */
          area: areaOf(p.profile || {}),
          level: levelOf(p.profile || {}),
          assigned: assigned.length,
          done,
          overdue: assigned.filter((a) => a.overdue).length,
          /* Exempt and not done — the third state, counted as itself. A completion an
             exempt person holds still counts under `done` above: completion is a fact,
             exemption is what was owed. */
          exempt: assigned.filter((a) => a.exempt && !a.done).length,
        });
      }
      rows.sort((a, b) => nameKey(a.rosterName || a.name).localeCompare(nameKey(b.rosterName || b.name)));
      return ok({ year, plan, rows, items: [...items.values()], requirements: await allDefs() });
    },
  },

  /* ---------------------------------------------------------- THE TRAINING HISTORY FILE
     His ask, 1 August 2026: "combine the csv Download training history on CSV".

     ONE ROW PER PERSON PER REQUIREMENT, not one row per person. A per-person row has to fold
     every requirement into one cell, which is unreadable the moment there are four of them and
     unusable in a pivot table — and a pivot table is what a director actually does with this.
     The wide summary is already on screen in the matrix; the FILE is the long form.

     It carries INACTIVE people too, marked. A training record is a record of what happened, and
     leaving somebody out because they have since left turns an export into a claim that they
     never did it. `active` is a column, so anyone who wants only current members filters it. */
  adminTrainingCsv: {
    tier: "admin",
    async run({ body, session }) {
      const year = Number(body.year) || acadYear();
      /* SWP-58 — a director's file is their own directorate's people */
      const scope = await trainScope(session);
      /* The people the matrix above the download shows: active ones, in the reader's scope, and — since
         C-12 (13 November 2026) — not test accounts, because the matrix's are not either and the two
         are one population. The file's `active` column stays, so a sheet built on its columns still reads. */
      /* Q-1336 — the ceiling again (see the matrix read above): the file carries the same
         population the matrix shows, so the limit trims nothing it can draw. */
      const people = (await sql`SELECT * FROM people WHERE active = TRUE ORDER BY username LIMIT 10000`).filter((p) => trainInScope(scope, p) && !isTestProfile(p.profile));
      const defs = await allDefs();
      const byId = new Map(defs.map((d) => [d.id, d]));
      const ctx = await planContext(year);
      const rows = [];
      for (const p of people) {
        const assigned = await resolveFor(p, year, ctx);
        for (const a of assigned) {
          const def = byId.get(a.id) || {};
          rows.push({
            academicYear: `${year}-${year + 1}`,
            name: rosterNameOf(p.name || p.username.split("@")[0]) || shownName(p.name || ""),
            email: p.username,
            active: p.active ? "yes" : "no",
            directorate: (p.profile || {}).directorate || "",
            roleLevel: (p.profile || {}).roleLevel || "",
            requirement: a.title || def.title || a.id,
            requirementId: a.id,
            /* Three states, not two. "Not required" excuses somebody; recording it as undone
               leaves a person looking overdue for training they were never assigned. */
            /* `a.done` already answers this — reading the bag a second time would be a second
               definition of "finished", and the two would drift the first time the year key
               changed. resolveFor is the one implementation. */
            status: a.done ? "done" : (a.exempt ? "exempt" : (a.overdue ? "overdue" : "outstanding")),
            due: a.due || "",
          });
        }
      }
      const cols = ["academicYear", "name", "email", "active", "directorate", "roleLevel",
                    "requirement", "requirementId", "status", "due"];
      /* AUD-001 — one row per active person per requirement. Recorded as an act: the
         year it covers, how many rows and how many people, and nothing out of the file. */
      return ok({ csv: toCsv(cols, rows), rows: rows.length, people: people.length, year,
                  _log: { export: true, summary: `${rows.length} rows for ${people.length} people, ${year}-${year + 1}`,
                          next: { rows: rows.length, people: people.length, year } } });
    },
  },

  adminAddRequirement: {
    tier: "admin",
    async run({ body, session }) {
      const title = plain(body.title, 160);
      /* KEYED, so the copy sheet reaches both halves: the Mock has always carried this
         sentence under srv:training:give-the-training-a-name and this half carried the same
         words bare. */
      if (!title) return no(fmt("srv:training:give-the-training-a-name", "Give the training a name."));
      /* REFUSED, NOT BLANKED — API-6, 16 September 2026, the rule netlify/actions/content.mjs
         states at adminSaveArea. normalizeWebUrl turns `forms.gle/abc` into an address, which is
         the whole point of it; what it CANNOT turn into an address — `javascript:alert(1)`,
         `Sign Up` — used to be stored as "" here, so a director saved a training with no link
         and was told it worked. The sentence and its key are the ones the link field in
         repo/assets/js/app.js already uses when normWebUrl comes back empty. Twin in the Mock. */
      const uNorm = normalizeWebUrl(body.url);
      if (String(body.url == null ? "" : body.url).trim() && !uNorm.url) {
        return no(fmt("srv:links:links-need-to-start-with", "Links need to start with https://"));
      }
      const custom = (await readCustom()) || [];
      const plan = (await readPlan()) || {};
      /* A2, 20 August 2026 — WHAT IS TAKEN INCLUDES WHAT HAS BEEN COMPLETED, not just what is
         in the catalogue today. `adminDeleteRequirement` deletes the definition and the plan
         row and DELIBERATELY KEEPS THE COMPLETION ROWS — a compliance record of who finished
         what is not a director's to erase — and every one of those rows keys on `req:<slug>`.
         So a catalogue-only reading of "taken" hands the same slug back the next time somebody
         types the same title, and the new requirement silently inherits other people's
         completions: eleven people show as having finished a training that did not exist when
         they were meant to do it. That is not a stale display, it is the compliance record
         asserting something untrue, and no screen shows it because both halves agree.
         Every year, not this one: a slug retired in 2025 must not be reissued in 2026 either,
         because the row it would collide with is still the evidence somebody was trained.
         The re-add becomes `confidentiality-refresher-2`; the history stays where it is. */
      const used = await sql`SELECT DISTINCT item_id FROM progress WHERE module_id = 'req'`;
      const taken = new Set([...custom.map((c) => c.id), ...Object.keys(plan),
                             ...used.map((r) => String(r.item_id))]);
      /* AND THE THREE NAMES THE REST OF THIS FILE REFUSES, 29 August 2026. This is the one
         handler that MINTS an id instead of being handed one, and it was the one left out when
         SEC-001's guard went into the other four. `slugId("Prototype")` is `prototype`, which
         `isSafeKey` refuses — so the requirement was created with `assign {everyone:true}`, sat
         on every member's list, and then adminSaveTrainingPlan, adminAssignTraining,
         adminImportTrainingPlan and adminDeleteRequirement ALL answered "“prototype” is not a
         name this site can store". No director could hide it, reassign it or remove it. The
         title is not the problem and is not refused — a director may call a training whatever
         they like — so the three names are declared taken and slugId's existing collision path
         hands back `prototype-2`, exactly as it would for a second "Prototype". Imported from
         safekey.mjs rather than written out again: the three names have one home. */
      for (const k of PROTOTYPE_KEYS) taken.add(k);
      /* The id is a slug and it is permanent: progress keys on it, so renaming one would
         reset everybody's completion and break any bookmark. */
      const id = slugId(title, taken);
      const entry = {
        id, title,
        note: sanitizeHTML(String(body.note || "")).slice(0, 2000),
        /* THE SCHEME IS PUT ON, NOT DEMANDED, 20 Aug 2026. This line used to DELETE any
           address that did not already start with http:// — a director who pasted
           `forms.gle/abc` out of a browser bar saved the training with no link at all and
           was never told. normalizeWebUrl adds the https:// where the text is a host, keeps
           an in-site `#/…` address as written, and still stores "" for a label or for a
           scheme a browser would not open. See netlify/lib/weburl.mjs. */
        url: uNorm.url,
        assign: body.assign && typeof body.assign === "object" ? body.assign : { everyone: true },
        /* WF265-28 — a due date must be a date that exists: the format check alone let
           "13-40" and "02-31" through, and dueDate() then rolled them into a different
           month. dueDate() answering null for a formatted string is exactly that case. */
        due: dueExists(body.due) ? String(body.due) : "",
        custom: true,
        addedBy: session.u,
        addedAt: new Date().toISOString(),
      };
      /* B1.1 — THE SAME EIGHT, THROUGH THE SAME FUNCTION adminSaveTrainingPlan calls. A field
         one writer accepts and the other does not is a field that exists on one screen, and the
         wizard being written next must not be the only way to set anything. */
      applyTrainFields(entry, body);
      custom.push(entry);
      await kvSet("training_custom", custom);

      /* Announce it, because the reply has always carried whether it did and a director who
         adds a requirement nobody is told about has not really added it. In-app only —
         nothing is emailed, ever. */
      let announced = false;
      if (body.announce !== false) {
        const ts = new Date().toISOString();
        await kvSet(`ann:${ts}_${shortId(12)}`, {
          id: shortId(12), type: "training", title: `New training: ${title}`,
          html: entry.note || "", img: "", by: session.u, ts,
        });
        announced = true;
      }
      /* a new requirement had nothing before it (AD4OCT-9): "from blank to …". The after-value is
         what was stored under the names a director sees, not the request, whose `announce` and
         `assign.everyone` are switches on the form rather than settings of the requirement. */
      return ok({ id, announced, requirements: await allDefs(),
                  _log: { target: id, prev: {}, next: { title, due: entry.due, url: entry.url } } });
    },
  },

  /* ===== SOY-4, 26 August 2026 - THE TRAINING SHEET =========================================
     NEW, and it changes nothing. It reads the sheet, works out what it would do, and on apply
     hands a plan patch to adminSaveTrainingPlan's own run() - the action that already merges
     per id, so this is a mapper and not a second store. With apply:false it writes nothing at
     all, which is the shape every importer on this site already has. */
  adminImportTrainingPlan: {
    tier: "admin",
    async run({ body, session }) {
      let grid;
      try { grid = parseCsv(String(body.csv || "")); }
      catch (e) { return no(String(e.message || e)); }
      if (!grid.length) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      const head = grid[0].map((h) => String(h == null ? "" : h).trim().toLowerCase());
      const at = (n) => head.indexOf(n);
      const iId = at("id"), iTitle = at("title"), iReq = at("required"), iDue = at("due"), iNote = at("note");
      if (iId < 0) {
        return no(fmt("srv:soy:training-header",
          "Unable to Read the Training Sheet. Download the spreadsheet again."));
      }
      const current = (await kvGet("training_plan", {})) || {};
      /* AD2-9 — COMPARED WITH WHAT THE SHEET SHOWED, AND ONLY WHAT CHANGED IS WRITTEN. The download fills a row from the
         plan where the plan has a value and from the requirement itself where it does not, and strips the note's
         formatting (soyRowsFor, repo/assets/js/app.js). Comparing the sheet with the plan row alone read every untouched
         built-in as "updated"; applying it copied the built-in's own words into the plan, where they would hide next
         year's change to the built-in, replaced a formatted note with a bare one, and — because writing a note drops the
         page's wording for that reason (IA-L30) — threw that away too. Reproduced on a local copy: "5 updated" for a
         sheet nobody edited. Each field is now compared with exactly what the sheet showed, and a field that still says
         that is not sent at all; adminSaveTrainingPlan merges field by field, so it stays as it is. */
      const defsNow = new Map((await allDefs()).map((d) => [d.id, d]));
      const stripTags = (s) => String(s == null ? "" : s).replace(/<[^>]*>/g, "");
      const shownOf = (id) => {
        const pv = current[id] || {}, d = defsNow.get(id) || {};
        return { title: pv.title || d.title || "", off: !!pv.off, due: pv.due || d.due || "", note: stripTags(pv.note || d.note || "") };
      };
      const plan = {}, problems = [];
      let created = 0, updated = 0, unchanged = 0;
      grid.slice(1).forEach((row, n) => {
        if (!row || !row.length || row.every((c) => !String(c == null ? "" : c).trim())) return;
        const id = String(row[iId] == null ? "" : row[iId]).trim();
        if (!id) {
          problems.push({ row: n + 2, message: fmt("srv:soy:training-needs-id",
            "Row {row} needs an id. A training requirement is added on the Training screen, not in this file.",
            { row: n + 2 }) });
          return;
        }
        /* SEC-001 — a spreadsheet cell is a request body too. Named as a problem row rather
           than refusing the sheet, because that is what this importer does with every other
           unusable row and somebody has to be able to see which line to fix. */
        if (!isSafeKey(id)) { problems.push({ row: n + 2, message: unsafeKeyMessage(id) }); return; }
        /* csvUncell — this sheet is one the site hands out and takes back, and a requirement
           title beginning `-` is ordinary. See netlify/lib/csv.mjs. */
        const cell = (i) => (i < 0 ? null : readCsvCell(row[i]));
        const want = {};
        if (iTitle >= 0) want.title = cell(iTitle);
        if (iReq >= 0) want.off = /^(no|false|0|off)$/i.test(cell(iReq) || "");
        if (iDue >= 0) want.due = cell(iDue);
        if (iNote >= 0) want.note = cell(iNote);
        if (!current[id] && !defsNow.has(id)) { created++; plan[id] = want; return; }
        const shown = shownOf(id);
        for (const k of Object.keys(want)) {
          const same = k === "off" ? !!want.off === shown.off : String(want[k] == null ? "" : want[k]) === String(shown[k]);
          if (same) delete want[k];
        }
        if (!Object.keys(want).length) { unchanged++; return; }
        updated++;
        plan[id] = want;
      });
      const counted = { created, updated, unchanged, rejected: problems.length, problems };
      if (!body.apply) return ok({ preview: true, applied: false, ...counted });
      if (!Object.keys(plan).length) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      const saved = await trainingRoutes.adminSaveTrainingPlan.run({ body: { plan }, session });
      if (!saved.ok) return saved;
      return ok({ preview: true, applied: true, plan: saved.plan, ...counted });
    },
  },

  adminDeleteRequirement: {
    tier: "admin",
    async run({ body }) {
      const id = String(body.id || "");
      /* SEC-001 — this one never reached `plan[id] = …` (the `builtInDef(id)` branch above it
         sends an unknown id down the delete path, which writes nothing), so it was not
         exploitable. Guarded anyway, and in the same words as its three neighbours: the reason
         it was safe is a branch two screens away, and a guard that depends on somebody
         re-deriving that every time they edit this handler is not a guard. */
      if (!isSafeKey(id)) return no(unsafeKeyMessage(id));
      const custom = (await readCustom()) || [];
      const i = custom.findIndex((c) => c.id === id);
      if (i !== -1) {
        custom.splice(i, 1);
        await kvSet("training_custom", custom);
        /* R4 · AND THE PLAN ROW GOES WITH IT, OR THE REQUIREMENT DOES NOT ACTUALLY LEAVE.
           "Save requirements" (adminSaveTrainingPlan) writes a plan row for EVERY row on
           screen, so any custom requirement that was ever on that screen when it was saved has
           one. Splicing training_custom alone left that row behind, and resolveFor()'s plan
           loop below picks an orphaned key up as a BUILT-IN-shaped entry still carrying the
           `assign` that was saved onto it — so the "removed" requirement stayed on every
           member's list. It is invisible from the admin side at the same time: the plan editor
           draws the shipped built-ins plus `requirements.filter(r => r.custom)`, and an orphan
           comes back with `custom: false`, so nothing on any screen can reach it to remove it
           again. Measured before this change: a custom requirement removed, `removed: true`
           returned, and a member who had nothing to do with it still owed it.
           Cleared in the SAME CALL, because a second action a director has to know to run is
           not a repair. The hide branch below is untouched — an `off: true` row is the point of
           that branch, not a leftover. */
        const plan = (await readPlan()) || {};
        if (Object.prototype.hasOwnProperty.call(plan, id)) {
          delete plan[id];
          await kvSet("training_plan", plan);
        }
        return ok({ removed: true, requirements: await allDefs() });
      }
      const plan = (await readPlan()) || {};
      /* D2 · THE THIRD KIND OF THING, AND IT IS THE ONE THE OWNER COULD NOT GET RID OF.
         There are three; this handler knew two. A stored custom entry is deleted above. A
         SHIPPED built-in — `builtInDef(id)`, the one list every other answer on this backend is
         derived from, and deliberately not a second one — is hidden below, because turning one
         off is a decision somebody should be able to reverse next July.
         ANYTHING ELSE IS AN ORPHAN: a key of training_plan with no definition behind it, left
         by a removal done before R4 landed or by a row edited into the database by hand. R4
         stopped NEW ones being made and never cleaned up the ones already there, and every one
         of them still resolves onto members' lists through resolveFor()'s plan loop, carrying
         whatever `assign` was saved onto it. Hiding one is the wrong verb: there is no
         definition for `off: true` to switch back on, so the row would sit in the plan for ever
         and hold its own slug against a requirement added back under the same name. It is
         really deleted, the same way the custom branch above deletes.
         MEASURED BEFORE THIS CHANGE, on a real database: "Test Training" and "Facilitation
         Basics" spliced out of training_custom with their plan rows left behind came back on a
         member's list, came back in the catalogue tagged `custom: false, builtIn: true`, and
         this handler answered {removed:false, hidden:true} while the key stayed exactly where
         it was. Those are the two the owner said he cannot get rid of.
         AND AN ID THAT IS IN NONE OF THE THREE NOW WRITES NOTHING. It used to fall through to
         the hide branch below, which MADE a plan row for an id nothing has ever defined — the
         remove action manufacturing the very orphan it is supposed to clear. */
      if (!builtInDef(id)) {
        if (Object.prototype.hasOwnProperty.call(plan, id)) {
          delete plan[id];
          await kvSet("training_plan", plan);
        }
        return ok({ removed: true, requirements: await allDefs() });
      }
      /* A built-in is hidden for the year, never deleted. Somebody should be able to change
         their mind, and next July it comes back unless it is turned off again. */
      plan[id] = { ...(plan[id] || {}), off: true };
      await kvSet("training_plan", plan);
      return ok({ removed: false, hidden: true, plan, requirements: await allDefs() });
    },
  },
};
