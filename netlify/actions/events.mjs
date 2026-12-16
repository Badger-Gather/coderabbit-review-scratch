/* Events, their taxonomies, and the image sweep.
 *
 * Two things here are easy to lose in a port and both are load-bearing:
 *
 *   A member sees published events only, and never sees who created or edited one. But the
 *   publication timestamp DOES survive for a member — the "posted since you last looked"
 *   badge compares against it, and stripping it made the badge silently never fire, which
 *   read as a feature that had simply been forgotten.
 *
 *   Event images are deleted thirty days after the event ends. An image whose event no longer
 *   exists has nothing to date it and is treated as expired — that is the orphan collector,
 *   and without it deleting an event leaks its picture forever.
 */

import { hiringEventChanged } from "./hiring.mjs";
import { kvGet, kvSet, kvDel, kvPrefixKeys, shortId, checkImage, IMG_MAX_CHARS,
         areaOf } from "../lib/store.mjs";
import { sanitizeHTML, plain } from "../lib/sanitize.mjs";
import { asMaintenance, asCheckIn, sql } from "../lib/db.mjs";
import { wakeMailSender } from "../lib/mailwake.mjs";

import { parseCsv, toCsv, headerOf, matchColumns, cellAt } from "../lib/csv.mjs";
import { recordVersion, versionRows, versionMeta, versionOne } from "../lib/versions.mjs";
/* ONE ROW PER EVENT. B1 — six actions used to read-modify-write a single `kv` row holding the
   whole dataset, so two directors saving two DIFFERENT events in the same minute lost one of
   them, silently, with both requests answering ok. The reproduction, the fix and the row order
   contract are all in netlify/lib/evstore.mjs. */
import { readEvents, readEventsSince, readEventOne, saveEvent, replaceAllEvents, eventIds, eventRev,
         oneSpelling } from "../lib/evstore.mjs";
/* WHICH TEAM OWNS AN EVENT — stored on the record, derived once at save, never guessed on a
   render. B2, and the whole reasoning is in netlify/lib/evteam.mjs. */
import { deriveTeam, teamId, TEAM_IDS } from "../lib/evteam.mjs";
/* AND ONE DEFINITION OF WHAT A VALID EVENT IS, shared by this file, the Mock and the next front
   end. B3 — the form required four things the server did not, which is how `No Sign-Up
   Required` became a state the card draws and the product cannot create. */
import { eventProblem, resolveType, resolveTags, idProblems, isDate, isSeriesId,
         EV_REQUIRED_FORM, EV_REQUIRED_FILE, memberSeesEvent } from "../lib/evvalid.mjs";
/* One definition of what a time is and one way to turn one into an instant, shared by the
   form, the importer and the payload. Both used to live in this file, and both had a second
   copy that had already drifted — see the header of netlify/lib/evtime.mjs. */
import { TZ, normaliseTime, evInstant, wallInstant } from "../lib/evtime.mjs";
/* And one definition of what a sign-up cell means and who a contact cell names, called from
   the form and from the importer. Same reason, same shape — see netlify/lib/evfile.mjs. */
import { parseSignupCell, resolveContact, cellFor, tidy } from "../lib/evfile.mjs";
/* And one definition of what a scope is and what a highlight is, called from the form and from
   the importer. Third file on the same pattern — see netlify/lib/evmark.mjs. */
import { normaliseScope, normaliseHighlight, highlightCapProblem,
         highlightHolders, EV_HIGHLIGHT_MAX, DEFAULT_HIGHLIGHT_WORD, normaliseIcon,
         normaliseSpill } from "../lib/evmark.mjs";
/* "Not interested", stored as a stated preference and counted without names. Every line of
   why it is shaped the way it is lives in netlify/lib/evinterest.mjs; iron rule 8 is the
   reason there is a count in this file and no list of people anywhere in it. */
import { notInterestedFor, setNotInterested, notInterestedCounts } from "../lib/evinterest.mjs";
/* SIGN-UP PRESSES: which sign-up links the caller has opened, read off the reward ledger
   rows the press itself wrote, so an event card can say so. The reader is in the rewards
   library because the ledger is its table; the badge counts the same rows. */
import { signupPressesFor } from "../lib/rewards.mjs";
/* And the events settings a super admin sets (EV-13): what each may be, a stored row read back, a save applied
   to it, and what Change History is told. The defaults are the page's — see netlify/lib/evsettings.mjs. */
import { EV_SETTING_CHOICES, cleanEvSettings, mergeEvSettings, evSettingsLog } from "../lib/evsettings.mjs";
/* VOLUNTEER SIGN-UPS (migration 031, 19 October 2026): an event's own sign-up, beside the outside link and No Sign-Up.
   Its rules are in netlify/actions/volunteer.mjs; this file calls it at the four places an event's sign-up is touched —
   the payload (one line per event for the card), the save (checked before the event is written), the copy, and the
   Sign-Ups Full switch, which an event with its own sign-up does not have. */
import { volBeforeSave, volAfterSave, volCopySetup, volIsLive, volSummaries, VOL_MSG, volReplaceImpact, volReconcileAfterReplace,
         volSignupsOf, volContactOf, volLayout, volNameMap, volDropEventMail } from "./volunteer.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
/* END / CANCEL (13 November 2026): the cancellation email's frame pieces and its sender — the
   same frame and the same directors@ sender the report alerts use (netlify/actions/reportalerts.mjs). */
import { MAIL_COLOR, MAIL_FONT, MAIL_SITE, mailEsc, mailShell } from "../lib/mailtpl.mjs";
import { VOL_SENDER, VOL_FROM_NAME } from "../lib/volcore.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });

/* fmt(key, tpl, vars) — the same three-argument shape app.js and content.mjs use, so a message
   the server returns carries a key the copy tooling can find and Nicholas can edit. Existing
   messages in this file predate it and are left alone; anything new goes through here.
   An unsupplied placeholder is left visible rather than printed as "undefined". */
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

/* ---------------------------------------------------------------- WHAT A REFUSAL SAYS
 *
 * ONE SENTENCE PER RULE, WRITTEN ONCE, and the rule itself lives in netlify/lib/evvalid.mjs and
 * returns a CODE. This is the only place those codes become words on this half; the Mock in
 * repo/assets/js/app.js has the matching table under the same keys, which is what
 * gates/placeholders.mjs compares. Three of these keys already existed in the browser half
 * (`an-event-needs-a-name`, `add-a-date`, `add-a-location`, `the-sign-up-link-has`) and are
 * reused rather than re-minted, so the export does not grow four near-duplicates of a sentence
 * this site already has.
 *
 * `vars` carries whatever the code needs: the offending text, and a row number when a file is
 * being read. A row number is the difference between a refusal somebody can act on and one they
 * cannot. */
function evRefusal(problem, vars = {}) {
  const n = vars.row || 0;
  /* A FILE SAYS WHICH ROW, AND IT SAYS IT FIRST. The same rule as a different sentence rather
     than the form's sentence with a row number stapled to the end: somebody reading a
     refusal about a spreadsheet is looking for the row before they are looking for anything
     else, and "Unable to Save … (row 14)" buries it. Two of these wordings predate this
     table (`signup-label-only-row`, `scope-unknown-row`) and are reused under their own keys.
     TWO PROBES USED TO ASSERT THEM WORD FOR WORD and neither file is in this tree —
     ops/_probe_evfile.mjs and ops/_probe_evmark.mjs are declared in gates/checks.json's
     `_notRegisteredAndWhy` and absent from disk (SCHEMA-5, 16 September 2026). The sentence
     that named them as a live guard is struck rather than left standing: what actually holds
     these wordings today is gates/coverage.mjs, which requires every one of them to be keyed,
     and nothing proves the row number still comes first. */
  if (n) switch (problem.code) {
    case "name-missing":
      return fmt("srv:import:events-row-name", "Row {n} of the file needs a name.", { n });
    case "date-missing":
      return fmt("srv:import:events-row-date", "Row {n} of the file needs a date written as 2026-09-15.", { n });
    case "time-shape":
      return fmt("srv:ev:row-says", "Row {n} of the file: {what}", { n, what: problem.text });
    case "location-missing":
      return fmt("srv:ev:location-row", "Unable to Read Row {n}. That event has no location.", { n });
    case "end-before-start":
      return fmt("srv:ev:end-before-start-row", "Unable to Read Row {n}. The end time is before the start time.", { n });
    case "time-skipped":
      return fmt("srv:ev:time-skipped-row",
        "Unable to Read Row {n}. {typed} does not happen on {day}: clocks jump from 2:00 to 3:00 that night.",
        { n, typed: problem.text, day: problem.day });
    case "end-date-before-date":
      return fmt("srv:ev:end-date-before-date-row",
        "Unable to Read Row {n}. The event ends on {typed}, which is before the day it starts.",
        { n, typed: problem.text });
    case "signup-label-only":
      return fmt("srv:ev:signup-label-only-row",
        "Unable to Read Row {n}. The sign-up column has words but no web address. Paste the address itself.", { n });
    case "signup-insecure":
      return fmt("srv:ev:signup-insecure-row",
        "Unable to Read Row {n}. The sign-up link has to start with https://", { n });
    case "scope-unknown":
      return fmt("srv:ev:scope-unknown-row",
        'Unable to Read Row {n}. "{typed}" is not one of the two scopes. An event is either for the whole team or for one team.',
        { n, typed: problem.text });
    case "type-unknown":
      return fmt("srv:ev:type-unknown-row",
        'Unable to Read Row {n}. "{typed}" is not one of the event types. Add it in Event Types first, or use one that is there.',
        { n, typed: problem.text });
    case "tag-unknown":
      return fmt("srv:ev:tag-unknown-row",
        'Unable to Read Row {n}. "{typed}" is not one of the event roles. Add it in Event Roles first, or use one that is there.',
        { n, typed: problem.text });
    default: break;
  }
  const at = "";
  switch (problem.code) {
    case "name-missing":
      return fmt("srv:events:an-event-needs-a-name", "An event needs a name.") + at;
    case "date-missing":
      return fmt("srv:events:add-a-date", "Add a date.") + at;
    case "location-missing":
      return fmt("srv:events:add-a-location", "Add a location.") + at;
    case "time-shape":
      return String(problem.text) + at;
    case "end-before-start":
      return fmt("srv:ev:end-before-start", "Unable to Save. End time must be after start time.") + at;
    case "time-skipped":
      return fmt("srv:ev:time-skipped",
        "Unable to Save. {typed} does not happen on {day}: clocks jump from 2:00 to 3:00 that night. Choose another time.",
        { typed: problem.text, day: problem.day }) + at;
    case "end-date-before-date":
      return fmt("srv:ev:end-date-before-date",
        "Unable to Save. The event ends on {typed}, which is before the day it starts.", { typed: problem.text }) + at;
    case "signup-label-only":
      return fmt("srv:ev:signup-label-only",
        "Unable to Save. The sign-up box has words but no web address. Paste the address itself.") + at;
    case "signup-insecure":
      return fmt("srv:auth:the-sign-up-link-has", "The sign-up link has to start with https://") + at;
    case "scope-unknown":
      return fmt("srv:ev:scope-unknown",
        'Unable to Save. "{typed}" is not one of the two scopes. An event is either for the whole team or for one team.', { typed: problem.text }) + at;
    case "type-unknown":
      return fmt("srv:ev:type-unknown",
        'Unable to Save. "{typed}" is not one of the event types. Add it in Event Types first, or pick one that is there.', { typed: problem.text }) + at;
    case "tag-unknown":
      return fmt("srv:ev:tag-unknown",
        'Unable to Save. "{typed}" is not one of the event roles. Add it in Event Roles first, or pick one that is there.', { typed: problem.text }) + at;
    case "publish-shape":
      return fmt("srv:ev:publish-shape", "Unable to Save. Write the publish date as 2026-09-15.") + at;
    case "publish-after":
      return fmt("srv:ev:publish-after", "Unable to Save. Choose a publish date on or before the event.") + at;
    case "duplicate-id":
      return fmt("srv:ev:duplicate-id",
        'Unable to Read That File. Two rows carry the id "{typed}" — rows {a} and {b}. An id belongs to one event.',
        { typed: problem.text, a: problem.first, b: problem.row });
    case "unknown-id":
      return fmt("srv:ev:unknown-id",
        'Unable to Read Row {n}. No event has the id "{typed}". Leave the id cell empty to add a new event.',
        { typed: problem.text, n: problem.row });
    default:
      return fmt("srv:ev:not-valid", "That is not something this site can store as an event.") + at;
  }
}

const TTL_DAYS = 30;
const PURGE_ENABLED = true;
const PURGE_EVERY_MS = 6 * 3600 * 1000;

/* WHAT A BRAND-NEW SITE STARTS WITH, and it is only that: the moment a super admin saves the
 * taxonomy pane once, `event_types` and `event_tags` are stored and these are never read again.
 *
 * THE TWO HALVES SHIPPED DIFFERENT COLD-START LISTS AND B9 TURNED THAT FROM COSMETIC INTO A
 * REFUSAL, 11 August 2026. The Mock seeds `craft · workshop · peergroup · tabling · hub ·
 * meeting` (repo/assets/js/app.js, EVENT_TYPES_DEFAULT) and this file seeded `workshop ·
 * tabling · social · training · meeting · outreach`. Nothing ever compared them, because
 * nothing ever checked that an event's type EXISTED — so the demo happily created a Craft
 * Night and the server, on a fresh database, would now refuse the same save by name. That is
 * the divergence iron rule 2 exists to stop, arriving through data rather than through code.
 *
 * SO THIS IS THE UNION, deliberately, and not "the Mock's list wins": every id either half has
 * ever offered still resolves, so nothing that worked in either one stops working on the day
 * the check lands. The overlap keeps one entry each (`workshop`, `tabling`, `meeting`).
 * `greet`/`greeter` and `facilitate`/`facilitator` are both kept for the same reason — they are
 * different ids, one from each half, and an event may already carry either.
 *
 * OWED: one list, chosen by Nicholas, with the retired ids hidden rather than dropped
 * (`hidden: true` is what retiring a taxonomy entry looks like). Named here rather than decided
 * in a backend file, because which words a director sees in a picker is his call. */
const DEFAULT_TYPES = [
  { id: "craft", label: fmt("srv:evtype:craft", "Craft Night"), tone: "mulberry", hidden: false },
  { id: "workshop", label: fmt("srv:evtype:workshop", "Workshop"), tone: "teal", hidden: false },
  { id: "peergroup", label: fmt("srv:evtype:peergroup", "Peer support group"), tone: "aubergine", hidden: false },
  { id: "tabling", label: fmt("srv:evtype:tabling", "Tabling"), tone: "bronze", hidden: false },
  { id: "hub", label: fmt("srv:evtype:hub", "Hub Hours"), tone: "bronze", hidden: false },
  { id: "meeting", label: fmt("srv:evtype:meeting", "Meeting"), tone: "ink", hidden: false },
  { id: "social", label: fmt("srv:evtype:social", "Social"), tone: "mulberry", hidden: false },
  { id: "training", label: fmt("srv:evtype:training", "Training"), tone: "aubergine", hidden: false },
  { id: "outreach", label: fmt("srv:evtype:outreach", "Outreach"), tone: "brick", hidden: false },
  /* 24 August 2026, Badger SPILL. `team` is carried on the record so teamOfType() answers
     from step 1 and never has to guess from the label — the colour is --own-training, the
     hue that already carried the name "Student Supporter Training" before the category did.
     Its twin is EVENT_TYPES_DEFAULT in repo/assets/js/app.js. */
  /* LABELLED "SPILL" from 24 August 2026 — his choice of what the picker says. The ID stays
     `sstraining`: it is what every stored record points at, and renaming an id orphans them.
     This is a DEFAULT and only answers a database that has never stored a taxonomy; the live
     site's own list is what a director edits. */
  { id: "sstraining", label: fmt("srv:evtype:sstraining", "SPILL"), tone: "teal", team: "training", hidden: false },
];

const DEFAULT_TAGS = [
  { id: "setup", label: fmt("srv:evtag:setup", "Setup"), hidden: false },
  { id: "facilitate", label: fmt("srv:evtag:facilitate", "Facilitate"), hidden: false },
  { id: "facilitator", label: fmt("srv:evtag:facilitator", "Facilitator"), hidden: false },
  { id: "greet", label: fmt("srv:evtag:greet", "Greeting"), hidden: false },
  { id: "greeter", label: fmt("srv:evtag:greeter", "Greeter"), hidden: false },
  { id: "cleanup", label: fmt("srv:evtag:cleanup", "Cleanup"), hidden: false },
  { id: "teardown", label: fmt("srv:evtag:teardown", "Teardown"), hidden: false },
  { id: "photos", label: fmt("srv:evtag:photos", "Photos"), hidden: false },
  { id: "photographer", label: fmt("srv:evtag:photographer", "Photographer"), hidden: false },
  { id: "peersupport", label: fmt("srv:evtag:peersupport", "Peer Support"), hidden: false },
  { id: "supplies", label: fmt("srv:evtag:supplies", "Supplies"), hidden: false },
];

/* ---------------------------------------------------------------- THE EVENTS FILE
   His ask, 1 August 2026: "Ability to import / export events list".

   The columns are the event's OWN shape, not a subset, and an import starts from the existing
   row with the same id and overwrites only the columns the file carries — both rules learned
   from the resource list, where an eleven-column export against a forty-one-field record would
   have silently emptied thirty fields under a green "Applied".

   WHAT IS DELIBERATELY NOT IN THE FILE: the photo. An image is 60 KB of base64 per event and a
   spreadsheet is not where anyone edits one; leaving it out of the columns means the merge rule
   above preserves it untouched, which is exactly the behaviour you want. `imagealt` IS in the
   file, because alt text is words and words belong in a spreadsheet.

   `scope` AND `highlight` ARE IN THE FILE, ADDED 11 AUGUST 2026 — the second half of dispatch
   F1's work. F1 added the two fields to the record and deliberately did not add the column
   names, because this list has a twin, `EV_COLS_M` in repo/assets/js/app.js, and F1 did not own
   app.js. Adding one name here without the other splits the file format in half — the browser
   would export a column the server ignores — so the two names went in HERE and THERE in the
   same edit. A check was named here that does not exist — `ops/_probe_evfile.mjs` (part 2),
   said to fail the moment only one of the two moves, and to prove it by taking `highlight` out
   of one list and watching the divergence go red. That file is not in this tree (SCHEMA-5,
   16 September 2026) and the claim is struck rather than left reading as a guard. The two
   lists were compared by hand on 16 September 2026 and agree: the same 19 names in the same
   order. NOTHING ENFORCES THAT TODAY, which is a gap and is said here rather than implied.

   The validation for both was written and shared before the columns existed: adminImportEvents
   below calls the same shared rules the form calls (netlify/lib/evvalid.mjs), guarded by
   `carried`. Those two branches could not fire until this edit and fire now.

   WHAT IS DELIBERATELY STILL NOT IN THE FILE: `icon`. It is not words. It is a choice from a
   fixed set of eleven drawings whose stems ("redgym", "lady") mean nothing to somebody reading
   a spreadsheet, and the form's picker shows the drawing itself, which a text column cannot.
   It is stored, it round-trips through the form, and a file that does not carry it leaves it
   untouched by the same merge rule that protects the photo. */
const EV_COLS = ["id", "name", "type", "date", "endDate", "start", "end", "location",
                 "whoFor", "contact", "signupUrl", "tags", "duties", "description",
                 "imagealt", "status", "scope", "highlight", "spill"];
const EV_LISTS = new Set(["tags", "duties"]);

/* ===== EVW-1, 24 August 2026 — LIVE AND ARCHIVED =====
   His ruling: the file carries two sheets, and THE DATE DECIDES which one a row is on —
   "anything before today lands in Archived, anything from today on lands in Live". So this
   column is COMPUTED ON THE WAY OUT AND IGNORED ON THE WAY IN. It is never stored on a
   record, and `csvToEvents` drops it below.

   Why that matters more than it looks: every other column in this file is the record's own
   field name, and the merge rule is "start from the existing row and overwrite only the
   columns the file carries". A stored `archived` would be a second answer to a question the
   date already answers, and the two would disagree the first time an event moved.

   BY DAY, NOT BY INSTANT. An event happening this evening is Live all day, which is what
   somebody reading the sheet at breakfast means by "live". The purge uses an INSTANT for a
   different question — has this finished, so may its photograph go — and the two rules are
   deliberately not shared.

   `evToday` is the only today-in-Central on the backend; if a second use appears it moves to
   netlify/lib/evtime.mjs, which owns TZ. `en-CA` is not a language choice — it is the locale
   whose short date is exactly YYYY-MM-DD, which compares as a string against `e.date`. */
const EV_ARCHIVED = "archived";
const EV_OUT_COLS = EV_COLS.concat([EV_ARCHIVED]);
const EV_DAY_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const evToday = () => EV_DAY_FMT.format(new Date());
const evArchived = (e, today) => {
  const day = String((e && (e.endDate || e.date)) || "").slice(0, 10);
  return !!day && day < today;
};

function eventsToCsv(list, today = evToday()) {
  return toCsv(EV_OUT_COLS, list, (e, c) => (
    c === EV_ARCHIVED ? (evArchived(e, today) ? "Archived" : "Live")
                      : (Array.isArray(e[c]) ? e[c].join(";") : e[c])));
}

function csvToEvents(csv, current) {
  const rows = parseCsv(csv);
  if (!rows.length) throw new Error(fmt("srv:csv:no-rows", "That file has no rows under its header."));
  return rowsToEvents(rows, current);
}
/* THE ROWS, ALREADY IN CELLS. The file's reader and the pasted rows' (EV-11, adminPasteEvents) are this one reader,
   so a pasted cell means exactly what the same cell in the file means. */
function rowsToEvents(rows, current) {
  const head = headerOf(rows);
  /* THE HEADER IS MATCHED WITHOUT CARING ABOUT CASE. `headerOf` lower-cases, EV_COLS holds
     `endDate`, `whoFor` and `signupUrl` in the camelCase the record is keyed by, and matching
     one against the other with `includes` meant those three could never match: every events
     import silently dropped the multi-day end date, who the event is for, and the SIGN-UP
     LINK, reporting all three back as unused columns. `matchColumns` returns the canonical
     spelling, so the file may say `signupurl`, `signupUrl` or `SignUpURL` and the record still
     gets `signupUrl`. */
  /* MATCHED AGAINST EV_OUT_COLS, THEN `archived` IS DROPPED. Matching against EV_COLS would
     report the site's own column back as an unused one on every single round trip, and a file
     that complains about a column it just handed you teaches people to ignore the warning that
     matters. Dropping it from `known` is what keeps it off the record — `adminImportEvents`
     reads `known` as the list of columns this file carried. */
  const matched = matchColumns(head, EV_OUT_COLS);
  const { unknown, at } = matched;
  const known = matched.known.filter((c) => c !== EV_ARCHIVED);
  at.delete(EV_ARCHIVED);
  /* A file carrying `id` is a PARTIAL EDIT of rows that already exist, and the merge rule
     below is what makes that safe — so a file of ids and one column is legal and must stay
     legal. Only a file with no ids at all is describing new events, and a new event needs a
     name and a date to be an event. Per-row checks catch the rest either way. */
  if (!at.has("id")) {
    /* KEYED 7 October 2026 (EV-11) — the paste route answers with these too, so both halves say them under one key. */
    if (!at.has("name")) throw new Error(fmt("srv:ev:file-no-name-column", 'That file has no "name" column.'));
    if (!at.has("date")) throw new Error(fmt("srv:ev:file-no-date-column", 'That file has no "date" column.'));
  }
  const before = new Map((current || []).map((e) => [e.id, e]));
  const out = rows.slice(1).map((r, i) => {
    const get = cellAt(at, r);
    const id = get("id");
    /* A row with no id is a NEW event, and it gets an id here rather than being refused —
       adding events in a spreadsheet is most of why somebody wants this file. */
    const e = { ...(before.get(id) || {}) };
    for (const c of known) {
      const v = get(c);
      /* ONE FUNCTION DECIDES WHAT A CELL MEANS, and the column is what tells it —
         netlify/lib/evfile.mjs, cellFor(). A spreadsheet writes a date as a number and a time
         as a fraction of a day; anything cellFor does not recognise comes back untouched, so
         the row is still judged exactly as it was. */
      if (EV_LISTS.has(c)) e[c] = cellFor(c, v).split(/[;|]/).map((x) => tidy(x)).filter(Boolean);
      else e[c] = cellFor(c, v);
    }
    /* A ROW WITH NO ID IS STILL A NEW EVENT AND STILL GETS ONE — but it is minted in
       cleanEvent, with every other new-record field, and not here.
       It used to be minted at this line, which put the id in two places and the `status` and
       `createdAt` that go with a new record in two places as well: a row with no id was given
       them here, and a row carrying an id that matched nothing was given them by cleanEvent's
       new-record branch. Same fact, two authors. Now the id cells the file actually carries are
       what this function returns, which is what lets adminImportEvents check them (F5) — a
       blank cell reads as blank instead of as an id nothing has. */
    e.__row = i + 2;
    return e;
  });
  return { list: out, unknown, known };
}

/* The roster, for the contact column. Read once per import rather than once per row.
   `username` is the sign-in address; `name` is what the person is called.
   `area` came with B2: the primary contact's ASSIGNED area is the second rung of the ownership
   chain (netlify/lib/evteam.mjs). It is read through areaOf() — the one answer to "which area
   is this person's" — and never from the free-text `directorate` cell, which is what the old
   guessing chain matched by substring and what S2 took the tier off for the same reason. */
async function rosterForContacts() {
  try {
    const rows = await sql`SELECT username, name, profile FROM people WHERE active = TRUE ORDER BY username`;
    return (rows || []).map((r) => ({ username: r.username, name: r.name || "", area: areaOf(r.profile) }));
  } catch (e) { return []; }
}
/* One lookup, handed to cleanEvent, so no write path has to know how a contact becomes an
   area. An unknown or inactive contact answers "" and the chain falls through, which is the
   case `other` exists for. */
const areaLookup = (roster) => (username) => {
  const hit = (roster || []).find((p) => String(p.username).toLowerCase() === String(username || "").toLowerCase());
  return hit ? hit.area || "" : "";
};

function diffEvents(before, after) {
  const was = new Map((before || []).map((e) => [e.id, e]));
  const is = new Map((after || []).map((e) => [e.id, e]));
  const added = [], changed = [], removed = [];
  for (const [id, e] of is) {
    const old = was.get(id);
    if (!old) { added.push(e.name || id); continue; }
    const fields = EV_COLS.filter((c) => {
      if (EV_LISTS.has(c)) return (old[c] || []).slice().sort().join("|") !== (e[c] || []).slice().sort().join("|");
      return String(old[c] == null ? "" : old[c]) !== String(e[c] == null ? "" : e[c]);
    });
    if (fields.length) changed.push({ name: e.name || id, fields });
  }
  for (const [id, e] of was) if (!is.has(id)) removed.push(e.name || id);
  return { added, changed, removed, total: (after || []).length };
}

/* PASTE ROWS (EV-11) — the most rows one paste may hold, in both halves. */
const PASTE_MAX = 200;
const evSummary = (prev, next) => {
  const d = diffEvents(prev || [], next || []);
  return {
    summary: `${d.added.length} added, ${d.changed.length} changed, ${d.removed.length} removed`,
    counts: { total: d.total, added: d.added.length, changed: d.changed.length, removed: d.removed.length },
  };
};

/* WHERE THE EVENTS THEMSELVES LIVE: netlify/lib/evstore.mjs, one row per event, since
   migration 011. `oneSpelling` moved there with them — it is what a read of a stored record
   does, and it is imported here only because the CSV writer and the diff both want a tidied
   record. The taxonomies stay in `kv`: they are two small lists written whole by one action
   each, which is the shape a kv row is right for, and neither has ever had the concurrency
   problem the events array had. */
export const readTypes = () => kvGet("event_types", DEFAULT_TYPES).then((v) => (Array.isArray(v) && v.length ? v : DEFAULT_TYPES));
const readTags = () => kvGet("event_tags", DEFAULT_TAGS).then((v) => (Array.isArray(v) && v.length ? v : DEFAULT_TAGS));
/* SAVED ROOMS (EV-14, his answer of 7 Oct 2026: "saved rooms you pick instead of typing"). The list a director
   picks from. Until anybody saves it, it is the rooms the events already name, most-used first, so the
   picker helps on the first day without anybody filling it in; the first save makes the list its own. An
   event keeps the words it was saved with — renaming or deleting a room here never touches one.
   Twin: mockRoomsOf in repo/assets/js/app.js. */
const ROOMS_MAX = 60, ROOM_CAP = 160;
function roomsFromEvents(list) {
  const count = new Map(), first = new Map();
  for (const e of list || []) {
    const r = String((e && e.location) || "").trim();
    if (!r) continue;
    const k = r.toLowerCase();
    count.set(k, (count.get(k) || 0) + 1);
    if (!first.has(k)) first.set(k, r);
  }
  return [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || (a < b ? -1 : a > b ? 1 : 0))
    .slice(0, ROOMS_MAX).map((k) => first.get(k));
}
async function readRooms() {
  const saved = await kvGet("event_rooms", null);
  return Array.isArray(saved) ? saved : roomsFromEvents(await readEvents());
}
/* THE EVENTS SETTINGS (EV-13) — only what a super admin moved is stored, so an absent row is every default. */
async function readEvSettings() { return cleanEvSettings(await kvGet("event_settings", null)); }
/* A refused save, in the words the screen shows: one sentence per problem mergeEvSettings names. The Mock's
   mockEvSettingProblem says the same five. */
function evSettingProblem(p) {
  if (p === "key") return fmt("srv:ev:settings-unknown", "Unable to Save. That setting does not exist.");
  if (p === "choice") return fmt("srv:ev:settings-not-a-choice", "Unable to Save. That is not one of the choices.");
  if (p === "team") return fmt("srv:ev:settings-unknown-area", "Unable to Save. That area does not exist.");
  if (p === "drawing") return fmt("srv:ev:settings-not-a-drawing", "Unable to Save. That is not one of the drawings.");
  return fmt("srv:ev:settings-none", "Unable to Save. No setting was sent.");
}
/* ===== EVENTS REBUILD ===== the weekly-meeting list, same kv shape as above. */
/* ===== EVENTS REBUILD — the standing meetings, 19 August 2026 ===== */
/* THE STANDING MEETINGS, from the Badger Supports 2026-2027 calendar, 19 August
   2026. A default, in the same way DEFAULT_TYPES and DEFAULT_TAGS are defaults:
   it answers until somebody edits one, and the edit writes the kv key which
   answers from then on. `where` is blank because the calendar does not say. */
const DEFAULT_WEEKLY = [
  /* ===== EVW-2, 24 August 2026 — `kind` =====
     `meeting` or `psg`. Until now the five peer support groups were recognisable only because
     somebody had typed "Peer Support Group" into the name, which is a fact stored in prose:
     rename one and it stops being a peer support group everywhere at once, silently. It is a
     stored field now, and `readWeekly` fills it for any row written before this line existed. */
  { kind: "meeting", id: "wk-craft",   team: "craft",     dir: "Craft Night Team",   day: "Wednesday", start: "09:30", end: "10:30", where: "", lead: "mmgagliardi@wisc.edu", leadConfirmed: true, agendas: "" },
  { kind: "meeting", id: "wk-exec-mo", team: "exec",      dir: "Exec Worktime",      day: "Monday",    start: "10:30", end: "11:45", where: "", lead: "ljheideman@wisc.edu", leadConfirmed: true, agendas: "" },
  { kind: "meeting", id: "wk-exec-we", team: "exec",      dir: "Exec Worktime",      day: "Wednesday", start: "10:30", end: "11:45", where: "", lead: "ljheideman@wisc.edu", leadConfirmed: true, agendas: "" },
  { kind: "meeting", id: "wk-ops",     team: "biz",       dir: "Operations Team",    day: "Friday",    start: "13:30", end: "14:30", where: "", lead: "lschmaling@wisc.edu", leadConfirmed: true, agendas: "" },
  { kind: "meeting", id: "wk-biz",     team: "biz",       dir: "Business Team",      day: "Friday",    start: "14:30", end: "15:45", where: "", lead: "lrmartin3@wisc.edu", leadConfirmed: true, agendas: "" },
  { kind: "meeting", id: "wk-campus",  team: "eng",       dir: "Campus Relations",   day: "Monday",    start: "16:00", end: "16:45", where: "", lead: "epmorse@wisc.edu", leadConfirmed: true, agendas: "" },
  { kind: "psg", id: "wk-psg-mo",  team: "ws",        dir: "Peer Support Group", day: "Monday",    start: "17:00", end: "18:00", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { kind: "psg", id: "wk-psg-tu",  team: "ws",        dir: "Peer Support Group", day: "Tuesday",   start: "17:00", end: "18:00", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { kind: "psg", id: "wk-psg-we",  team: "ws",        dir: "Peer Support Group", day: "Wednesday", start: "17:00", end: "18:00", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { kind: "psg", id: "wk-psg-th",  team: "ws",        dir: "Peer Support Group", day: "Thursday",  start: "17:00", end: "18:00", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { kind: "psg", id: "wk-psg-mo2", team: "ws",        dir: "Peer Support Group", day: "Monday",    start: "19:00", end: "20:00", where: "", lead: "", leadConfirmed: false, agendas: "" },
  { kind: "meeting", id: "wk-ws",      team: "ws",        dir: "W&S Team",           day: "Tuesday",   start: "18:15", end: "20:00", where: "", lead: "lkaras@wisc.edu", leadConfirmed: true, agendas: "" },
  { kind: "meeting", id: "wk-eng",     team: "eng",       dir: "Engagement Team",    day: "Wednesday", start: "18:15", end: "19:15", where: "", lead: "gdelfrate@wisc.edu", leadConfirmed: true, agendas: "" },
  { kind: "meeting", id: "wk-work",    team: "workshops", dir: "Workshops Team",     day: "Thursday",  start: "18:15", end: "19:15", where: "", lead: "hmolson4@wisc.edu", leadConfirmed: true, agendas: "" }
];
/* EVW-2 — one spelling of a weekly record, applied on every read. A row stored before `kind`
   existed has none, and a row whose name still says "Peer Support Group" is the only evidence
   left of what it was; that name check runs ONCE, here, on the way out of the store, and never
   again anywhere else. Everything downstream reads `w.kind` and nothing downstream reads a name. */
const WK_KINDS = new Set(["meeting", "psg"]);
const oneWeekly = (w) => {
  const r = { ...(w || {}) };
  if (!WK_KINDS.has(r.kind)) {
    r.kind = /peer\s*support/i.test(String(r.dir || "")) ? "psg" : "meeting";
  }
  r.leadConfirmed = !!r.leadConfirmed;
  r.skip = keptSkip(r.skip);
  /* WM-1 (11 November 2026): hidden, and an optional end date. Read back without
     refusing, like the skipped dates: a real date or nothing. */
  r.hidden = !!r.hidden;
  r.until = skipDay(r.until) ? String(r.until).trim() : "";
  return r;
};
export const readWeekly = () => kvGet("weekly_meetings", DEFAULT_WEEKLY)
  .then((v) => (Array.isArray(v) && v.length ? v : DEFAULT_WEEKLY))
  .then((v) => v.map(oneWeekly));
const writeWeekly = (list) => kvSet("weekly_meetings", list.map(oneWeekly));

/* ===== EVW-2 — THE WEEKLY HALF OF THE FILE =====
   Its own columns and its own CSV, carried beside the events one rather than mixed into it: a
   weekly meeting has no date and an event has no day of the week, and one sheet holding both
   would be half-empty in every row. The workbook splits this into two tabs on `kind`, exactly
   the way it splits events on `archived` — one mechanism, used twice.

   Column names are the RECORD'S OWN FIELD NAMES, as on the events sheet, because a column name
   here is also the key it writes. `dir` is what a person sees on the card as the meeting's
   name; the instruction tab is where that is explained, not the header. */
const WK_COLS = ["id", "kind", "dir", "team", "day", "start", "end", "where", "lead", "leadConfirmed", "agendas"];
/* EVW-3 — two columns that are WORKED OUT, not stored, exactly as `archived` is on the events
   sheet. `slot` is the group's own short name, derived from its day and time; `staff` is who
   the roster says is on it. Both are read-only: editing the cell changes nothing, because the
   person's record owns the answer. `csvToWeekly` drops them, so neither can reach a record. */
const WK_OUT_COLS = WK_COLS.concat(["slot", "staff"]);
const WK_MAX = 30;
const weeklyToCsv = (list, staff) => toCsv(WK_OUT_COLS, list, (w, c) => {
  if (c === "leadConfirmed") return w[c] ? "yes" : "";
  if (c === "slot") return w.kind === "psg" ? wkSlot(w) : "";
  if (c === "staff") return ((staff && staff[w.id]) || []).map((p) => p.name).join("; ");
  return w[c];
});

function csvToWeekly(csv, current) {
  const rows = parseCsv(csv);
  if (!rows.length) return { list: [], unknown: [], known: [] };
  const head = headerOf(rows);
  const matchedW = matchColumns(head, WK_OUT_COLS);
  const { unknown, at } = matchedW;
  const known = matchedW.known.filter((c) => c !== "slot" && c !== "staff");
  at.delete("slot"); at.delete("staff");
  if (!at.has("id")) throw new Error('The weekly meetings sheet has no "id" column.');
  const before = new Map((current || []).map((w) => [w.id, w]));
  const list = rows.slice(1).map((r, i) => {
    const get = cellAt(at, r);
    const id = plain(get("id"), 40);
    const w = { ...(before.get(id) || {}) };
    for (const c of known) {
      const v = get(c);
      if (c === "leadConfirmed") w[c] = /^(y|yes|true|1)$/i.test(String(v).trim());
      else w[c] = v;
    }
    w.id = id || `wk${shortId(8)}`;
    w.__row = i + 2;
    return w;
  });
  return { list, unknown, known };
}

/* A weekly meeting is not an event and its refusals are its own. Same shape as every other
   error on this site: the failed action, then the recovery step. */
function weeklyProblem(w) {
  if (!String(w.dir || "").trim()) return "Unable to Read That File. A weekly meeting on row {n} has no name. Give it one.";
  if (!String(w.day || "").trim()) return "Unable to Read That File. A weekly meeting on row {n} has no day. Give it one.";
  if (w.start && !normaliseTime(w.start)) return "Unable to Read That File. The start time on row {n} is not a time. Write it as 17:00.";
  if (w.end && !normaliseTime(w.end)) return "Unable to Read That File. The end time on row {n} is not a time. Write it as 18:00.";
  return "";
}

/* SKIPPED DATES: the days a weekly group does not meet, which the public website's export carries
   as `skip`. Each is an ISO date that exists, on the group's own weekday; the list is sorted, with no
   repeats and at most WK_SKIP_MAX. A save that sends no `skip` keeps the stored list, so a writer
   that does not know the field cannot erase it. Twin: the Mock's adminSaveWeeklyMeeting in
   repo/assets/js/app.js. */
const WK_SKIP_MAX = 60;
const WK_DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const skipDay = (d) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d));
  if (!m) return "";
  const t = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return t.toISOString().slice(0, 10) === m[0] ? WK_DOW[t.getUTCDay()] : "";
};
/* What a stored list may hold, read back without refusing: real dates only. */
const keptSkip = (raw) => (Array.isArray(raw) ? [...new Set(raw.map((d) => String(d).trim()).filter(skipDay))].sort().slice(0, WK_SKIP_MAX) : []);
/* What leaves this site: only the stored dates that fall on the group's day, so a group moved to
   another day never announces a skip on a day it no longer meets. */
export const weeklySkips = (w) => keptSkip(w && w.skip).filter((d) => skipDay(d) === String((w && w.day) || ""));
/* `kept` is the stored list: a date already in it is not re-judged against `day`, so a group whose day changed (a file
   import can change it) still saves, and weeklySkips keeps the stale date off the website. */
function skipProblem(raw, day, kept = []) {
  if (!Array.isArray(raw)) return fmt("srv:weekly:skip-list", "Unable to Save. The skipped dates must be a list of dates.");
  for (const one of raw) {
    const d = String(one == null ? "" : one).trim();
    if (!skipDay(d)) return fmt("srv:weekly:skip-not-date", 'Unable to Save. "{typed}" is not a date. Write it as 2026-11-09.', { typed: d.slice(0, 40) });
    if (skipDay(d) !== day && !kept.includes(d)) return fmt("srv:weekly:skip-wrong-day", "Unable to Save. {date} is not a {day}. Choose a {day}.", { date: d, day });
  }
  if (new Set(raw.map((d) => String(d).trim())).size > WK_SKIP_MAX) {
    return fmt("srv:weekly:skip-too-many", "Unable to Save. A meeting can skip at most {n} dates.", { n: WK_SKIP_MAX });
  }
  return "";
}

const cleanWeekly = (w) => ({
  id: plain(w.id, 40) || `wk${shortId(8)}`,
  kind: WK_KINDS.has(w.kind) ? w.kind : "meeting",
  team: teamId(w.team) || "other",
  dir: plain(w.dir, 80),
  day: plain(w.day, 12),
  start: normaliseTime(w.start) || "",
  end: normaliseTime(w.end) || "",
  where: plain(w.where, 120),
  agendas: plain(w.agendas, 200),
  lead: String(w.lead || "").trim().slice(0, 120),
  leadConfirmed: !!w.leadConfirmed,
  skip: keptSkip(w.skip),
  hidden: !!w.hidden,
  until: skipDay(w.until) ? String(w.until).trim() : "",
});

/* ═════════ EVW-3, 24 August 2026 — WHO STAFFS WHICH PEER SUPPORT GROUP ═════════
   It was written down twice and the two halves had never been compared. A person's record
   carries `psgSlot` — "M 7:00", "T 5:00", "Unassigned" — typed during the roster upload. A
   group separately named one lead. Nothing joined them.

   HIS RULING: THE PERSON'S RECORD OWNS IT and the group reads it back. And his second ruling
   makes this far smaller than it looked — what people have typed is not mess, it is a scheme:
   M Monday, T Tuesday, W Wednesday, TH Thursday, and the hour is always afternoon or evening.

   SO THE SLOT IS DERIVED FROM THE GROUP, NOT STORED ON IT. `wkSlot` turns Monday 19:00 into
   "M 7:00". A stored slot label would be a second copy of the day and the time, free to drift
   from them the first time somebody moved a group an hour later — which is exactly the defect
   this item exists to close, reintroduced one layer down. Nothing is migrated, `psgSlot` stays
   free text, and the roster upload is untouched: see netlify/lib/fields.mjs, which is
   deliberately NOT in this change. */
const WK_DAY_CODE = { monday: "M", tuesday: "T", wednesday: "W", thursday: "TH", friday: "F", saturday: "SA", sunday: "SU" };
function wkSlot(w) {
  const code = WK_DAY_CODE[String((w && w.day) || "").trim().toLowerCase()];
  const t = normaliseTime((w && w.start) || "");
  if (!code || !t) return "";
  const h = Number(t.slice(0, 2)), m = t.slice(3, 5);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${code} ${h12}:${m}`;
}
/* Matching ignores capitals, spaces and the colon: the roster says "TH 5:00", somebody will
   type "Th 5:00", and a join that cared would drop that person off their own group in silence. */
const wkSlotKey = (s) => String(s == null ? "" : s).toUpperCase().replace(/[^A-Z0-9]/g, "");
/* Two real states, and neither is a group. They are answers, not gaps, so they are never
   reported as something nobody could resolve. */
const WK_SLOT_STATES = new Set(["UNASSIGNED", "PENDING", "NA", "NONE", ""]);

/* A person may hold more than one — "M 5:00, M 7:00" and "T 5:00, W 5:00" are both already on
   the roster — so this is a list, not a choice. */
const wkSlotsOf = (raw) => String(raw == null ? "" : raw).split(/[,;|]/).map((s) => s.trim()).filter(Boolean);

/* THE JOIN. Returns who is on each group, and — separately and by name — every typed value
   that matches no group. Nothing is guessed onto the nearest one: the live roster is uploaded
   and never committed, so it can hold a spelling this code has never seen, and quietly filing
   somebody under the wrong group is worse than saying so. */
export function psgStaffing(weekly, roster) {
  const groups = (weekly || []).filter((w) => w.kind === "psg");
  const byKey = new Map();
  for (const g of groups) {
    const k = wkSlotKey(wkSlot(g));
    if (k && !byKey.has(k)) byKey.set(k, g.id);
  }
  const staff = {}, unresolved = [];
  for (const g of groups) staff[g.id] = [];
  for (const p of roster || []) {
    for (const one of wkSlotsOf(p.psgSlot)) {
      if (WK_SLOT_STATES.has(wkSlotKey(one))) continue;
      const id = byKey.get(wkSlotKey(one));
      if (id) staff[id].push({ username: p.username, name: p.name || p.username });
      else unresolved.push({ username: p.username, name: p.name || p.username, typed: one });
    }
  }
  for (const id of Object.keys(staff)) staff[id].sort((a, b) => a.name.localeCompare(b.name));
  return { staff, unresolved };
}

async function rosterForGroups() {
  try {
    const rows = await sql`SELECT username, name, profile FROM people WHERE active = TRUE ORDER BY username`;
    return (rows || []).map((r) => ({ username: r.username, name: r.name || "",
      psgSlot: (r.profile && (r.profile.psgSlot || r.profile.psgslot)) || "" }));
  } catch (e) { return []; }
}

/* ═════════ EVW-4, 24 August 2026 — THE TYPE AND ROLE LISTS IN THE FILE ═════════
   Both are small whole lists written by one action each, which is why they were never in the
   file: there is nothing to merge and nothing to diff row by row. What they do have is a rule
   worth more than convenience — an id an event still uses cannot be dropped, only hidden — and
   that rule is `adminSaveEventTaxonomies`'s, reused here rather than rewritten, so the file and
   the screen cannot disagree about what is allowed. */
/* `hue` JOINED BOTH SHEETS ON 16 SEPTEMBER 2026 — the colour override. On a type it beats the
   owning team (netlify/lib/evteam.mjs teamOfType); on a role it is the only colour a role has
   ever had. `tone` stays on the types sheet and is still the dead decoration column the 19
   August rebuild named: dropping a column from this workbook silently drops its data on the
   next import, so it is retired in its own pass and not in this one. */
const TX_COLS = ["id", "label", "tone", "hue", "team", "hidden"];
const RL_COLS = ["id", "label", "hue", "hidden"];
const taxToCsv = (cols, list) => toCsv(cols, list, (t, c) => (c === "hidden" ? (t[c] ? "yes" : "") : t[c]));

function csvToTax(csv, cols) {
  const rows = parseCsv(csv);
  if (!rows.length) return { list: [], unknown: [] };
  const { known, unknown, at } = matchColumns(headerOf(rows), cols);
  if (!at.has("id") || !at.has("label")) throw new Error(fmt("srv:csv:list-needs-id-label", "A list sheet needs an id column and a label column."));
  const list = rows.slice(1).map((r) => {
    const get = cellAt(at, r), out = {};
    for (const c of known) {
      const v = get(c);
      out[c] = c === "hidden" ? /^(y|yes|true|1)$/i.test(String(v).trim()) : v;
    }
    return out;
  }).filter((t) => plain(t.id, 40) && plain(t.label, 60));
  return { list, unknown };
}

/* Named, not counted. "3 changed" on a list of nine is a number somebody agrees to; "Craft
   Night renamed, Tabling hidden" is a decision they can make. */
function diffTax(before, after) {
  const was = new Map((before || []).map((t) => [String(t.id), t]));
  const is = new Map((after || []).map((t) => [String(t.id), t]));
  const added = [], changed = [], removed = [], hidden = [], shown = [];
  for (const [id, t] of is) {
    const old = was.get(id);
    if (!old) { added.push(t.label || id); continue; }
    if (!old.hidden && t.hidden) hidden.push(t.label || id);
    if (old.hidden && !t.hidden) shown.push(t.label || id);
    if (String(old.label || "") !== String(t.label || "") ||
        String(old.tone || "") !== String(t.tone || "") ||
        String(old.hue || "") !== String(t.hue || "")) {
      changed.push(t.label || id);
    }
  }
  for (const [id, t] of was) if (!is.has(id)) removed.push(t.label || id);
  return { added, changed, removed, hidden, shown, total: (after || []).length };
}

function diffWeekly(before, after) {
  const was = new Map((before || []).map((w) => [w.id, w]));
  const is = new Map((after || []).map((w) => [w.id, w]));
  const added = [], changed = [], removed = [];
  for (const [id, w] of is) {
    const old = was.get(id);
    if (!old) { added.push(w.dir || id); continue; }
    const fields = WK_COLS.filter((c) => String(old[c] == null ? "" : old[c]) !== String(w[c] == null ? "" : w[c]));
    if (fields.length) changed.push({ name: w.dir || id, fields });
  }
  for (const [id, w] of was) if (!is.has(id)) removed.push(w.dir || id);
  return { added, changed, removed, total: (after || []).length };
}

/* The sweep. Throttled to once every six hours because it runs on an ordinary page read, and
   it decides from the key alone so it never loads an image to work out whether to delete it. */
/* Wrapped whole in asMaintenance: every write inside this function is housekeeping, and the
   edit log must not record a member opening the Events page as a change they made. */
async function purgeEventImages(force = false) {
  return asMaintenance(() => purgeEventImagesNow(force));
}
async function purgeEventImagesNow(force = false) {
  if (!PURGE_ENABLED) return 0;
  const lastRun = Number((await kvGet("event_purge_lastrun_ms", 0)) || 0);
  const now = Date.now();
  if (!force && now - lastRun < PURGE_EVERY_MS) return 0;

  const events = await readEvents();
  const byId = new Map(events.map((e) => [e.id, e]));
  const cutoff = now - TTL_DAYS * 864e5;
  let removed = 0;

  for (const key of await kvPrefixKeys("evimg:")) {
    const id = key.slice(6);
    const e = byId.get(id);
    /* No event behind this image: nothing can date it, so it is expired. This is what stops
       a deleted event's picture living forever. */
    const endsAt = e ? Date.parse(e.endUtc || evInstant(e.endDate || e.date, e.end || e.start)) : 0;
    if (!e || !endsAt || endsAt < cutoff) { await kvDel(key); removed++; }
  }
  /* The stamps are a check-in when nothing was removed (burn hunt round 3): three kv writes
     every six hours counted as a change and spoiled every quiet note, for a sweep that had
     found nothing to sweep. A sweep that did remove still spoils, as a change should. */
  const stamp = removed ? asMaintenance : asCheckIn;
  await stamp(async () => {
    await kvSet("event_purge_lastrun_ms", now);
    await kvSet("event_purge_lastrun", new Date(now).toISOString());
    await kvSet("event_purge_lastcount", removed);
  });
  return removed;
}

/* ONE EVENT'S PHOTOGRAPH PER REQUEST, AND THE LIST CARRIES NONE — settled 11 August 2026, and
 * it is a ruling rather than an oversight, so it is written down where the code makes it.
 *
 * Dispatch F2 built the photograph card (decision 26d, a 210px column between the date block
 * and the words) and reported that it appears on an event's OWN page and nowhere else, because
 * this function fills `image` only for the single id in `withImage`. The two ways to close that
 * were: carry every photograph in the list, or say plainly that the photograph card is an
 * event-page layout.
 *
 * THE NUMBER DECIDED IT. A stored photograph is capped at IMG_MAX_CHARS — 260,000 characters of
 * base64, about 190 KB — and the events page is the one page on this site a member opens on a
 * phone in a corridor. Twenty events with photographs would be a 5 MB payload, on every visit,
 * to draw a thumbnail 210px wide. Nothing in the record is worth that, and the alternative
 * (storing a second, smaller derivative of every image) is a new stored artefact, a new purge
 * path and a new way for the two copies to disagree about what the picture is.
 *
 * So: `hasImage` tells the list that a photograph EXISTS — it is a fact about the event, it is
 * one boolean, and the single-event page uses it — and `image` is empty for every event but the
 * one that was asked for. A list card is therefore an ordinary card, watermark and all, and the
 * photograph card is what an event's own page looks like. That is honest in both directions:
 * there is no 210px column standing empty, and no card pretends to a picture it was not sent.
 * ops/_probe_evwire.mjs asserts both halves — every `image` empty in a list read, the asked-for
 * one filled in a single read — so this cannot quietly become "sometimes". */
/* Read once per payload, and only for a director. `unresolved` travels with it because a name
   that reached nobody's group has to be visible somewhere, and the screen that shows the groups
   is the only screen where it means anything. */
async function psgStaffPayload() {
  const { staff, unresolved } = psgStaffing(await readWeekly(), await rosterForGroups());
  return { psgStaff: staff, psgUnresolved: unresolved };
}

/* THE FIRST DAY OF THE MEMBER WINDOW (Q-1336, deep credit audit C-F6): 370 days before the
   given Chicago day — a full academic year of past events stays in a member's payload, with a
   margin, and everything older drops out of the payload. It stays in the store, and in a
   director's payload, which is read whole below. */
function evMemberCutoff(today) {
  const t = Date.parse(`${today}T00:00:00Z`);
  return new Date(t - 370 * 864e5).toISOString().slice(0, 10);
}

async function eventsPayload(session, withImage = "") {
  await purgeEventImages();
  const isAdmin = !!(session && session.a);
  const today = EV_DAY_FMT.format(new Date());
  const all = isAdmin ? await readEvents() : await readEventsSince(evMemberCutoff(today));
  const imageKeys = new Set(await kvPrefixKeys("evimg:"));
  const events = all
    .filter((e) => isAdmin || memberSeesEvent(e, today))
    .map((e) => {
      const o = { ...e };
      /* wallInstant, not evInstant (PUBLIC-EVENT-TIME-INSTANTS): a stored time the clock
         skips — only a row saved before the refusal existed can hold one — projects no
         instant rather than the substituted hour evInstant invents, so a calendar built
         from this payload never shows the event at a time it was not set for. */
      o.startUtc = wallInstant(e.date, e.start);
      o.endUtc = wallInstant(e.endDate || e.date, e.end);
      o.hasImage = imageKeys.has(`evimg:${e.id}`);
      o.image = "";
      /* B2 — the team is READ OFF THE RECORD, and an old row that somehow has none reads
         `other` rather than being re-guessed here. A fallback that guessed would be the
         defect back, one layer down. Migration 011 filled every existing row. */
      o.team = teamId(e.team) || "other";
      /* B1 — what a client compares against to know its copy is still current. One save's
         worth of an event, digested; `adminSaveEvent` refuses a write whose `baseRev` no
         longer matches, so two people editing the SAME event are told rather than one being
         overwritten. Two people editing two DIFFERENT events do not collide at all any more
         and never see this. */
      o.rev = eventRev(e);
      if (!isAdmin) { delete o.createdBy; delete o.editedBy; delete o.editedAt; delete o.hiddenBy; delete o.hiddenAt; delete o.closedBy; delete o.closedAt; }
      /* A SCHEDULED EVENT IS POSTED ON THE DAY IT IS FIRST SHOWN (EV-14). The new-events badge reads
         createdAt, and an event made last week that appears today is new today. The publish date
         itself is the director's bookkeeping. Twin: the Mock's events payload. */
      if (!isAdmin && e.publishAt) {
        const shownAt = evInstant(e.publishAt, "00:00");
        if (shownAt && shownAt > String(o.createdAt || "")) o.createdAt = shownAt;
        delete o.publishAt;
      }
      return o;
    });
  if (withImage) {
    const hit = events.find((e) => e.id === withImage);
    if (hit) hit.image = (await kvGet(`evimg:${withImage}`, "")) || "";
  }
  /* AN EVENT WITH ITS OWN VOLUNTEER SIGN-UP carries one line about it — open or not, room left, and how many times the
     caller is signed up — and nothing about who else is: the people are in `volEvent`, asked for one event at a time. */
  const vols = await volSummaries(events, session && session.u);
  for (const o of events) if (vols[o.id]) o.vol = vols[o.id];

  /* SIGN-UP OPENED — the caller's own sign-up-link presses, attached the same way: a fact
   * about the caller alone, read off the reward ledger rows the press itself wrote (the
   * rows Plans in Motion counts), so the card can say "Sign-Up Opened" beside the button.
   * The key is set only on an event the caller has pressed; an unpressed event does not
   * carry it. It says the link was opened, never that the member is signed up — for an
   * outside form Connect cannot know that, and the card does not claim it. */
  const pressed = new Set(session && session.u ? await signupPressesFor(session.u) : []);
  for (const o of events) if (pressed.has(o.id)) o.signupOpened = true;

  /* NOT INTERESTED — the caller's own list, and, for a director only, a count.
   *
   * `notInterested` is the caller's own preference and nobody else's; it is the same thing the
   * browser has been keeping in localStorage, now readable from any device they sign in on.
   *
   * `notInterestedCounts` IS DIRECTOR-ONLY AND IS ADDED HERE, INSIDE THE `isAdmin` BRANCH,
   * rather than computed above and deleted for members further down. Decision 26 is "a total,
   * never names", and the way that rule gets broken is a field that is built for everybody and
   * then removed for some — one early return, one refactor, one `...spread` and it ships. A
   * member's payload does not carry the key at all, so there is nothing to strip and nothing to
   * forget to strip. The count itself never holds a name: see netlify/lib/evinterest.mjs.
   */
  const notInterested = session && session.u ? await notInterestedFor(session.u) : [];
  const counts = isAdmin ? await notInterestedCounts() : null;
  return ok({
    events, types: await readTypes(), tags: await readTags(), tz: TZ,
    weekly: await readWeekly(),
    /* EVW-3 — WHO IS ON EACH PEER SUPPORT GROUP, AND IT IS DIRECTOR-ONLY.
       Added inside a branch on `isAdmin` rather than computed for everybody and stripped for
       members further down — the same argument decision 26 made about the not-interested
       count, and for the same reason: a field built for everyone and then removed for some is
       one refactor away from shipping. A member's payload does not carry the key at all. */
    ...(isAdmin ? await psgStaffPayload() : {}),
    /* THE EVENTS SETTINGS (EV-13) — in every payload, because a member's cards are drawn with them; what each
       may be goes to a director's only, for the settings screen. */
    settings: await readEvSettings(),
    ...(isAdmin ? { settingChoices: EV_SETTING_CHOICES } : {}),
    /* SAVED ROOMS (EV-14) — a director's picker, so a director's payload; a member's does not carry the key. */
    ...(isAdmin ? { rooms: await readRooms() } : {}),
    /* The seven ownership ids, sent rather than hardcoded in the page, so a renderer cannot
       invent an eighth colour and a director's stored choice cannot name one the site has no
       hue for. Same argument as `types` and `tags` being in this payload at all. */
    teams: TEAM_IDS,
    now: new Date().toISOString(), notInterested,
    ...(counts ? { notInterestedCounts: counts } : {}),
  });
}

/* ONE EVENT AS A SAVE READS IT, with the fingerprint of its stored row: saveEventIf() writes over that row only while it
   still has this fingerprint, so the save is decided and written against one and the same record. Null when no event
   has the id. */
async function eventAsRead(id) {
  const rows = await sql`SELECT data, md5(data::text) AS rev FROM events WHERE id = ${String(id || "")}`;
  return rows.length ? { rec: oneSpelling(rows[0].data), rev: rows[0].rev } : null;
}
/* An existing event's one row, written only while it still holds what eventAsRead() found; answers false and writes
   nothing when another write reached the row first. Keeps the row's place, as saveEvent() in netlify/lib/evstore.mjs
   does for an edit. */
async function saveEventIf(rec, rev) {
  const rows = await sql`
    UPDATE events SET data = ${JSON.stringify(rec)}::jsonb, updated_at = NOW()
     WHERE id = ${String(rec.id)} AND md5(data::text) = ${rev}
     RETURNING id`;
  return rows.length > 0;
}
/* Said by adminSaveEvent when the event it was asked to change has gone, and when it has moved since the editor loaded
   it or since this save read it. The second goes back with the record as it now stands, so the screen can show both
   versions. Twins: the same keys in the Mock's adminSaveEvent in repo/assets/js/app.js. */
function evGoneWhileOpen() {
  return no(fmt("srv:ev:gone-while-open",
    "That event is no longer on the site — somebody took it down while you had it open. Nothing has been saved."));
}
function evChangedElsewhere(current) {
  return { ok: false, current, rev: eventRev(current),
           error: fmt("srv:ev:changed-elsewhere",
             "Somebody else changed this event while you had it open. Your copy has not been saved. Look at theirs first.") };
}

/* `ctx` is { types, tags, areaFor } — the taxonomies to resolve against and one lookup from a
   contact's address to their assigned area. Passed in rather than read here, because both write
   paths already hold them and reading them per record would be a query per row on an import. */
function cleanEvent(inc, existing, who, ctx = {}) {
  const now = new Date().toISOString();
  const e = existing ? { ...existing } : {
    id: `ev${shortId(10)}`, status: "published", createdBy: who, createdAt: now,
  };
  const set = (k, v) => { if (v !== undefined) e[k] = v; };
  /* F5 — THE ID, WHICH THIS FUNCTION NEVER SET.
     `adminImportEvents` calls cleanEvent(rest, current.find(c => c.id === e.id) || null, …), so
     a file row whose id matched nothing fell into the new-record branch above and was given a
     FRESH id — the one somebody typed was dropped on the floor, silently, and two rows sharing
     an id produced two records with one id, which breaks EV_NOPE[e.id], id="ev-<id>", every
     findIndex and both counts. IDS ARE MINTED, KEPT, AND NEVER RENUMBERED: an id that arrives
     is the id that is stored, and a file naming an id nothing has is refused BY NAME before it
     reaches here (netlify/lib/evvalid.mjs, idProblems). */
  if (!existing && String(inc.id || "").trim()) e.id = String(inc.id).trim();
  /* B9 — the type and the tags, resolved against the taxonomies and stored as CANONICAL IDS.
     A cell reading `Training` becomes `training`; a cell reading nothing at all is refused by
     name before it gets here. The invariant used to be enforced from one side only:
     adminSaveEventTaxonomies refused to DELETE an id in use and nothing ever checked that an
     id EXISTS, so an event could be saved with a type nothing knew about and the taxonomy
     editor then refused to save until somebody found that event. */
  set("type", resolveType(inc.type, ctx.types || []).id);
  set("name", plain(inc.name, 160));
  /* The same parse the file uses, from the same function: a bare address, an address somebody
     left the https:// off, an =HYPERLINK formula, or nothing. A cell holding only a label is
     refused BEFORE this point by whichever path is calling — this is the coercion that keeps
     the stored shape one thing, not the thing that decides whether to complain. */
  set("signupUrl", parseSignupCell(inc.signupUrl).url);
  set("date", /^\d{4}-\d{2}-\d{2}$/.test(String(inc.date || "")) ? String(inc.date) : (e.date || ""));
  set("endDate", /^\d{4}-\d{2}-\d{2}$/.test(String(inc.endDate || "")) ? String(inc.endDate) : "");
  /* Zero-padded on store, so 9:00 and 09:00 are one value. Every caller of cleanEvent
     validates first with timeProblem() and says which time was wrong; this is the coercion
     that keeps the stored shape honest, not the thing that decides whether to complain. */
  set("start", normaliseTime(inc.start));
  set("end", normaliseTime(inc.end));
  set("location", plain(inc.location, 160));
  set("description", sanitizeHTML(String(inc.description || "")).slice(0, 4000));
  set("duties", (Array.isArray(inc.duties) ? inc.duties : []).slice(0, 20).map((d) => plain(d, 120)));
  set("whoFor", plain(inc.whoFor, 160));
  set("contact", plain(inc.contact, 160));
  set("tags", resolveTags((Array.isArray(inc.tags) ? inc.tags : []).slice(0, 12), ctx.tags || []).ids);
  set("imagealt", plain(inc.imageAlt != null ? inc.imageAlt : inc.imagealt, 200));
  /* THE TWO MARKS, coerced by the same functions the form and the file both validate with —
     netlify/lib/evmark.mjs. Both fall back to WHAT THE RECORD ALREADY HAD rather than to a
     constant, and that is what makes the merge rule hold for a field a file did not carry:
     `cleanEvent` starts from the existing row, so an absent value here reads its own previous
     value and writes it back unchanged. A constant fallback would quietly reset every event's
     scope on any import that did not mention it. */
  set("scope", normaliseScope(inc.scope, e.scope));
  set("highlight", normaliseHighlight(inc.highlight != null ? inc.highlight : e.highlight));
  /* THE THIRD MARK — the drawing on the card, decision 26c. Same shape as the two above and
     for the same reason: one of eleven stems or what the record already had, never a path and
     never a roll of the dice. Its absence here was the whole of the EV-6 gap — dispatch F2
     built the picker, this line was not written, and every choice a director made against the
     live backend was dropped on the floor by the `set()` above it that never mentioned it. */
  set("icon", normaliseIcon(inc.icon, e.icon));
  /* THE FOURTH MARK. Assigned rather than set() because it is a boolean and set() drops a
     falsy value; `false` here is a director saying "this is not SPILL's", which is a different
     answer from having no opinion. Its twin is the same line in the Mock's adminSaveEvent. */
  if (inc.status === "withdrawn" || inc.status === "published" || inc.status === "cancelled" || inc.status === "ended") e.status = inc.status;
  /* WHO HID IT AND WHEN (EV-10), on the save and file paths as well as the Hide button: an event that
     arrives hidden and was not hidden before is stamped with who saved it, one shown again loses the
     stamp, and one that stays hidden keeps the stamp it had. Twin: the same rule in the Mock's
     adminSaveEvent and in its adminImportEvents. */
  if (e.status !== "withdrawn") { delete e.hiddenBy; delete e.hiddenAt; }
  else if (!existing || existing.status !== "withdrawn") { e.hiddenBy = who; e.hiddenAt = now; }
  /* WHO ENDED OR CANCELLED IT AND WHEN, under the same rule: an event that arrives ended or
     cancelled and was not closed before is stamped with who saved it, one opened again loses
     the stamp, and one that stays closed keeps the stamp it had. Twin: the same rule in the
     Mock's adminSaveEvent. */
  if (e.status !== "cancelled" && e.status !== "ended") { delete e.closedBy; delete e.closedAt; }
  else if (!existing || (existing.status !== "cancelled" && existing.status !== "ended")) { e.closedBy = who; e.closedAt = now; }
  /* A DRAFT WITH A PUBLISH DATE (EV-14): the day members first see it, or nothing for "now". Assigned
     only when the caller sent the field, so a save that never heard of it keeps what was there; the
     events file does not carry it, so an import keeps it too. Twin: the Mock's adminSaveEvent. */
  if (inc.publishAt !== undefined) {
    const pa = String(inc.publishAt || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(pa)) e.publishAt = pa; else delete e.publishAt;
  }
  /* C-5 — THE SERIES, TAKEN ON A NEW EVENT ONLY (audit proposal C-5, approved 13 November
     2026). A repeat run stamps every event it creates with the run's id (`series`) and the
     run's last date (`seriesUntil`); the events carrying one id are the series, and this
     stamp is the whole of the series object. Two rules, and both are the point:
       · NEW RECORDS ONLY. An existing event's series is whatever its record already holds —
       this function starts from that record and never reads an incoming `series`, so no
       save, from the form, a file or a script, can move an event into a series or out of
       one. Membership is made by the run that created the event and by nothing else.
       · THE SHAPE IS evvalid's isSeriesId. Anything else in the field is dropped, not
       stored: a grouping value nothing else can match is worse than none. An `until` that
       is not a date, or is before this event's own date, is dropped and the id kept — the
       id is the membership; the until is the series' end as the run stated it.
     Twin: the series lines in the Mock's adminSaveEvent in repo/assets/js/app.js. */
  if (!existing && isSeriesId(inc.series)) {
    e.series = String(inc.series).trim();
    if (isDate(inc.seriesUntil) && String(inc.seriesUntil) >= String(e.date || "")) {
      e.seriesUntil = String(inc.seriesUntil);
    }
  }
  /* B2 — THE OWNERSHIP COLOUR, DECIDED HERE AND NOWHERE ELSE, on the merged record so that a
     type or a contact changed in this same save is what answers. An incoming `team` is honoured
     only when it is one of the seven ids — a director's explicit choice, checked against the
     closed set — and anything else, including absent, derives. The chain and the reason
     `programs` maps to nothing are both in netlify/lib/evteam.mjs. */
  e.team = deriveTeam({
    incoming: inc.team,
    type: e.type,
    previousType: existing ? existing.type : "",
    types: ctx.types || [],
    contactArea: ctx.areaFor ? ctx.areaFor(e.contact) : "",
    previous: existing ? existing.team : "",
  });
  /* MOVED BELOW deriveTeam(), 4 September 2026. It sat ABOVE it under a comment that said it
     sat below, so normaliseSpill() was handed an `e.team` that had not been assigned yet and its
     team rung (evmark.mjs:199) never fired on a new event: a category declaring the Student
     Supporter Training team stored `team: "training"` beside `spill: false`. The Mock in
     repo/assets/js/app.js has always had this order — see the twin comment at recEv.spill. */
  e.spill = normaliseSpill(inc.spill, e.type, existing ? existing.spill : undefined, e.team);
  if (existing) { e.editedBy = who; e.editedAt = now; }
  return e;
}

/* HIDDEN, NEVER DELETED — one implementation, two doors (adminHideEvent and, for the client
   that has not been rebuilt yet, adminWithdrawEvent). Written out here rather than inside
   either handler so that the two names cannot drift into two behaviours, which is exactly what
   happened to the two write paths B3 is about. */
async function setEventHidden(id, hidden, session) {
  const e = await readEventOne(id);
  if (!e) return no("No event matches that.");
  /* An ended or cancelled event is not hidden or shown. Its state is the plainer fact about
     it, and Hide is not the way back from it: a deliberate edit that publishes it again is
     (cleanEvent carries the state through a save and clears its stamp there). */
  if (e.status === "cancelled" || e.status === "ended") {
    return no(fmt("srv:evcancel:already", "Unable to Continue. That event has already been {state}.", { state: e.status }));
  }
  /* Withdrawn, not deleted. A pulled event still has to be explainable to whoever signed up
     for it, and a director can put it back. */
  const wasHidden = e.status === "withdrawn";
  e.status = hidden ? "withdrawn" : "published";
  e.editedBy = session.u;
  e.editedAt = new Date().toISOString();
  /* WHO HID IT AND WHEN (EV-10, his answer of 7 Oct 2026), kept on the record while it is hidden so
     Admin › Events can say so. editedBy is not the answer: any later edit moves it. Hiding an event
     that is already hidden keeps the first stamp; showing it again takes the stamp off. Twin:
     mockSetEventHidden in repo/assets/js/app.js. */
  if (!hidden) { delete e.hiddenBy; delete e.hiddenAt; }
  else if (!wasHidden) { e.hiddenBy = session.u; e.hiddenAt = e.editedAt; }
  await saveEvent(e);
  await hiringEventChanged(e.id);
  return eventsPayload(session);
}

/* END / CANCEL — ONE OPTION, TWO OUTCOMES (his request of 13 November 2026, and his ruling the
   same day at 17:02 CST). One control beside Hide; which of the two it does follows from the
   event's timing and from nothing else: an event that has not yet begun is CANCELLED, and
   everyone signed up for it is emailed (below); an event under way or over is ENDED, and no
   email is sent, ever. The record carries the outcome as its status — cancelled or ended, a
   state of its own, distinct from hidden — with who did it and when (closedBy/closedAt, the
   EV-10 pattern), and nothing is deleted: sign-ups, attendance and points stay exactly as
   they stood. memberSeesEvent shows members published events only, so a closed event leaves
   every member view, the public feed and the sign-up windows in the same move. One event at
   a time, the way the card's Hide closes one event: a series member closes alone, and the
   others in its series are untouched. Twin: mockSetEventClosed in repo/assets/js/app.js. */
export const EV_CANCEL_KIND = "ev_cancel";
function eventOutcome(e, nowIso) {
  /* CF-23 — wallInstant, not evInstant: the payload's startUtc is wallInstant, and the
     confirm reads that instant, so the outcome decided here must be decided from the same
     one. For a wall time the clock skips there is no instant on either side, and the event
     is ended rather than cancelled on an instant evInstant would have invented. */
  const start = wallInstant(e.date, e.start);
  return start && nowIso < start ? "cancelled" : "ended";
}
async function setEventClosed(id, session) {
  const e = await readEventOne(id);
  if (!e) return no(fmt("srv:events:no-event-matches-that", "No event matches that."));
  /* NEVER TWICE: a second press is refused in plain words, and refuses before anything is
     written or queued — so a repeated cancel cannot email anybody a second time. The
     dedupe key on the queue below is the second lock on the same door. */
  if (e.status === "cancelled" || e.status === "ended") {
    return no(fmt("srv:evcancel:already", "Unable to Continue. That event has already been {state}.", { state: e.status }));
  }
  const now = new Date().toISOString();
  const outcome = eventOutcome(e, now);
  e.status = outcome;
  e.closedBy = session.u;
  e.closedAt = now;
  e.editedBy = session.u;
  e.editedAt = now;
  /* If it was hidden, it is not any more: the closed state is the plainer fact and carries
     its own stamp, so the hidden stamp comes off, as a show would take it off. */
  delete e.hiddenBy;
  delete e.hiddenAt;
  await saveEvent(e);
  await hiringEventChanged(e.id);
  /* CF-2 — the volunteer family is removed in the same move, as the roster pair and the
     hiring mail already were: no waiting vol_* row for this event survives its close. */
  await volDropEventMail(e.id);
  await evRosterSweep(e.id);
  const emailed = outcome === "cancelled" ? await queueEventCancelMail(e, session) : 0;
  return { ...(await eventsPayload(session)), closed: outcome, emailed };
}

/* WHEN THE CANCELLED EVENT WAS TO HAPPEN, in words a member reads: the day, then the times,
   Madison time. An event spanning days names both days. */
function evCancelWhen(e) {
  const dayWords = (iso) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date(iso));
  const timeWords = (iso) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  const start = evInstant(e.date, e.start);
  if (!start) return String(e.date || "");
  const end = evInstant(e.endDate || e.date, e.end || e.start);
  const sameDay = !e.endDate || e.endDate === e.date;
  return dayWords(start) + ", " + timeWords(start) + (end && end !== start
    ? (sameDay ? " to " + timeWords(end) : " to " + dayWords(end) + ", " + timeWords(end)) : "");
}
/* WHAT THE CANCELLATION EMAIL SAYS — plain words: the event's name, when it was to happen,
   and that it is cancelled. Server text, drawn once at queue time (the report alerts' "now"
   shape), so the row the sender is handed is the email exactly as it was approved. */
function evCancelWords(e) {
  const name = String(e.name || "");
  const subject = fmt("srv:evcancel:subject", "Cancelled: {name}", { name });
  const line = fmt("srv:evcancel:line", "{name}, planned for {when}, has been cancelled.", { name, when: evCancelWhen(e) });
  const plain2 = fmt("srv:evcancel:nothing-to-do", "You do not need to do anything.");
  /* WF265-53: the cancellation email used to carry no link at all; one line to Events,
     drawn the way the report alerts draw their review links. */
  const evLink = MAIL_SITE + "/#/events";
  const evLinkWords = fmt("srv:evcancel:link", "See your other events and sign-ups");
  const foot = fmt("srv:evcancel:foot", "Sent by Badger Supports Connect because you signed up for this event.");
  const C = MAIL_COLOR, F = MAIL_FONT;
  const p = (s, extra) => '<p style="margin:0 0 12px 0;font-family:' + F + ';font-size:15px;line-height:22px;color:' + C.ink + ";" + (extra || "") + '">' + s + "</p>";
  /* THE FRAME (EMAIL-STYLE, 15 November 2026): the standard Connect mail frame (mailShell in
     netlify/lib/mailtpl.mjs), in place of the bare private frame drawn here before — the same
     words, the same plain text; the banner, the Baloo 2 heading and the footer band are the
     frame's. */
  const html = mailShell(subject, p(mailEsc(line)) + p(mailEsc(plain2)) +
    p('<a href="' + mailEsc(evLink) + '" style="color:' + C.link + ';font-weight:700;text-decoration:underline;">' + mailEsc(evLinkWords) + "</a>"), foot, false);
  return { subject, html, text: [subject, "", line, plain2, "", evLinkWords + ": " + evLink, "", foot].join("\n") };
}
/* THE CANCELLATION EMAIL AS THE MAIL CENTER PREVIEWS IT: the family's own renderer over
   fictional facts, the shape projMailSample and kbAlertSample keep — drawn, never queued. */
export function evCancelSample() {
  return evCancelWords({ name: "Fictional Event", date: "2027-01-15", start: "18:00", end: "19:30", endDate: "" });
}
/* THE CANCELLATION EMAIL, QUEUED: one row per person with a live sign-up for the event —
   a person signed up for two shifts gets one email — approved as queued under the registry
   kind ev_cancel (netlify/lib/mailkinds.mjs: automatic, so the bulk Sending Hold can capture
   the set whole, like any other automatic kind), from directors@, the usual sender. The
   sign-ups themselves are not touched: nothing here writes to vol_signups or vol_setups. */
async function queueEventCancelMail(e, session) {
  const people = await sql`SELECT DISTINCT username FROM vol_signups WHERE event_id = ${e.id} AND status = 'active' ORDER BY username`;
  if (!people.length) return 0;
  const m = evCancelWords(e);
  let queued = 0;
  for (const p of people) {
    const rows = await sql`
      INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                               meta, dedupe_key, reply_to, from_name, subject, html, body, ref_event)
      VALUES (${"m-" + shortId(12)}, ${EV_CANCEL_KIND}, ${p.username}, ${p.username}, 'approved', ${session.u}, ${session.u},
              NOW(), NOW(), ${JSON.stringify({ event: e.id })}::jsonb, ${"evcancel:" + e.id + ":" + p.username},
              ${VOL_SENDER}, ${VOL_FROM_NAME}, ${m.subject}, ${m.html}, ${m.text}, ${e.id})
      ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`;
    queued += rows.length;
  }
  if (queued) await wakeMailSender(queued);
  return queued;
}
/* THE CANCELLATION EMAILS THE SENDER MAY TAKE — read by netlify/actions/mail.mjs beside the
   other families' claimables: approved, unheld, due, and the member still active. The sender
   takes them only while it runs as directors@ (the claim asks there, on the report alerts'
   gate), and the burst hold counts them with every other family's, as it counts every
   automatic kind. */
export async function evClaimable(max) {
  const lim = Math.max(1, Math.trunc(Number(max) || 1));
  const rows = await sql`SELECT o.id FROM mail_outbox o WHERE o.kind = ${EV_CANCEL_KIND} AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
                            AND NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
                          ORDER BY o.send_after, o.id LIMIT ${lim}`;
  return rows.map((r) => r.id);
}

/* =====================================================================================
   EVENT SIGN-UP ROSTERS (migration 067, directed by Nicholas 16 November 2026).
   Two halves of one brief: an admin reads who signed up for an event in the arrangement
   the organisation's sign-up sheets use, and the event's contact person is emailed that
   same list 24 hours before the event starts and again 1 hour before.

   THE VIEW mirrors the sign-up sheet ("EXEC: Staff Mid-Semester Check-In Sign Up"):
   a title line, then one row per slot in date and time order — the slot's date, its
   times, what the slot is (the role), and the name of whoever took it; a slot with
   places left shows its empty places as rows with no name, the way the sheet leaves
   them blank. It is drawn from the volunteer sign-up records (volunteer.mjs's own
   layout, contact and names — exported, not copied), because those are the only
   sign-ups Connect records: an event with an outside sign-up link keeps no list here,
   and the "Not Interested" preference counts without names by design (evinterest.mjs)
   and is never a roster. THE VIEW'S HOME MOVED in the combine of December 2026: the
   separate Sign-Ups pane retired, and the roster is now a fold on the event's staffing
   screen (Admin › Events › Volunteers), drawn there from the staffing read's own
   layout in this same arrangement — evRosterRows below states the arrangement the
   fold and the emails both follow. The settings moved to the Volunteers screen too.

   THE EMAILS are one registry kind, ev_roster, in the events family beside ev_cancel:
   approved as queued, from directors@, taken by the sender only while it runs as
   directors@, and captured by the bulk Sending Hold like every automatic kind. A sweep
   keeps the pair true the way volSweepReminders keeps the volunteer reminders: the
   dedupe key carries the event's start, so a rescheduled event's old pair is removed
   with its reason and a re-timed pair queued; a cancelled or ended event's pair is
   removed unsent, and the claim checks again — a cancelled event sends neither. The
   words are drawn when the sender takes a row (evRosterRenderClaimed), from the sign-ups
   as they stand at that moment, so each email lists who has signed up THEN, not who had
   when it was queued. The roster goes out whatever the count, including nobody: the
   contact needs to know either way, and the email states the count.

   TIMING, stated once: a pair is queued only while both send times are still ahead.
   An event created (or moved) inside the 24-hour window gets the 1-hour email only;
   inside the final hour it gets neither — both send times have passed, and a
   "1 hour before" email arriving inside the last hour would misstate itself (the
   vol_remind rule, REMIND_TOO_LATE_MIN, refuses late reminders on the same ground).

   THE SETTINGS, two levels, as directed. Site-wide (kv `ev_roster_settings`, super
   admins, on the Volunteers screen): a switch for the pair, and whether they are on by
   default. The switch starts OFF — new automatic mail is off until an admin switches
   it on, the volunteer and reminders doctrine. Account level (kv
   `ev_roster_prefs:<username>`, My Account): the contact's own choice; no stored choice
   follows the site default. The site switch wins: off site-wide, no account choice
   sends anything. Neither save asks why, anywhere. */
export const EV_ROSTER_KIND = "ev_roster";
const ROSTER_HOURS = [24, 1];

async function evRosterSettings() {
  const v = (await kvGet("ev_roster_settings", null)) || {};
  return {
    on: v.on === true,
    defaultOn: v.defaultOn !== false,
    version: Number(v.version || 0),
    updatedAt: String(v.updatedAt || ""), updatedBy: String(v.updatedBy || ""),
  };
}
function evRosterSettingsView(st) {
  return { on: st.on, defaultOn: st.defaultOn, version: st.version, updatedAt: st.updatedAt, updatedBy: st.updatedBy };
}
async function evRosterPref(username) {
  const v = await kvGet("ev_roster_prefs:" + username, null);
  return v && typeof v.on === "boolean" ? { on: v.on, version: Number(v.version || 0) } : { on: null, version: 0 };
}
/* Whether the roster pair may go to this contact: the site switch first — off site-wide
   wins over every account choice — then the contact's own choice, then the site default. */
async function evRosterAllowed(username, st) {
  const s = st || (await evRosterSettings());
  if (!s.on) return false;
  const p = await evRosterPref(username);
  return p.on === null ? s.defaultOn : p.on;
}
/* The account card's answer: the site state, the member's own stored choice (null = the
   site default decides), the choice in force, and the stored version a save must name. */
async function evRosterMine(username) {
  const st = await evRosterSettings();
  const p = await evRosterPref(username);
  return { siteOn: st.on, defaultOn: st.defaultOn, choice: p.on,
           on: st.on && (p.on === null ? st.defaultOn : p.on), version: p.version };
}

async function evRosterSetup(eventId) {
  const rows = await sql`SELECT * FROM vol_setups WHERE event_id = ${eventId}`;
  if (!rows.length) return null;
  const r = rows[0];
  return { eventId: r.event_id, state: r.state, config: r.config || {} };
}
/* THE ROSTER'S ROWS, in the sheet's arrangement, from the layout the staffing view uses:
   every slot a row in date and time order; a fixed slot with places left repeats with no
   name for each empty place; a flexible sign-up is its own row at the times chosen. */
async function evRosterRows(e, setup) {
  const active = await volSignupsOf(e.id, true);
  const names = await volNameMap(active.map((g) => g.username));
  const roles = volLayout(setup, e, active, names, "", true);
  const rows = [];
  for (const r of roles) {
    for (const sh of r.shifts) {
      if (sh.problem) continue;
      const people = [...sh.people].sort((a, b) => String(a.name).localeCompare(String(b.name)));
      for (const p of people) {
        rows.push({ date: p.date, start: p.start, endDate: p.endDate, end: p.end, role: r.name,
                    name: p.name, username: p.username, startsAt: p.startsAt, endsAt: p.endsAt });
      }
      if (sh.kind === "fixed" && sh.left) {
        for (let i = 0; i < sh.left; i++) {
          rows.push({ date: sh.date, start: sh.start, endDate: sh.endDate, end: sh.end, role: r.name,
                      name: "", username: "", startsAt: sh.startsAt, endsAt: sh.endsAt });
        }
      }
    }
  }
  rows.sort((a, b) => String(a.startsAt || "").localeCompare(String(b.startsAt || "")) ||
                      String(a.role).localeCompare(String(b.role)) || String(a.name).localeCompare(String(b.name)));
  return rows;
}
const evRosterPeople = (rows) => new Set(rows.filter((r) => r.username).map((r) => r.username)).size;

/* One roster line's day and times, Madison time, from the slot's own instants. */
function evRosterLineWhen(r) {
  const day = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "long", month: "long", day: "numeric" }).format(new Date(r.startsAt));
  const time = (iso) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  return { day, times: time(r.startsAt) + (r.endsAt && r.endsAt !== r.startsAt ? " – " + time(r.endsAt) : "") };
}
/* WHAT A ROSTER EMAIL SAYS — the event's name and when it is, how many people have signed
   up, and the list itself in the sheet's arrangement. Server text (srv:evroster:*), drawn
   at claim time from the sign-ups as they stand then; the sample below draws the same
   words over fictional facts for the Mail Center's preview. */
function evRosterWords(e, rows, hours) {
  const name = String(e.name || "");
  const n = evRosterPeople(rows);
  /* WF265-54: the timing is in the subject, so the 1-hour roster does not look like a
     duplicate of the 24-hour one in an inbox list. */
  const subject = fmt("srv:evroster:subject", "Sign-ups for {name} \u2014 starts in {timing}", { name, timing: hours === 1 ? "1 hour" : "24 hours" });
  const lead = hours === 1
    ? fmt("srv:evroster:lead-1", "{name} starts in 1 hour, on {when}.", { name, when: evCancelWhen(e) })
    : fmt("srv:evroster:lead-24", "{name} starts in 24 hours, on {when}.", { name, when: evCancelWhen(e) });
  const count = n === 0 ? fmt("srv:evroster:count-0", "Nobody has signed up yet.")
    : n === 1 ? fmt("srv:evroster:count-1", "1 person has signed up.")
    : fmt("srv:evroster:count-n", "{n} people have signed up.", { n });
  const noOne = fmt("srv:evroster:no-one", "No one yet");
  const foot = fmt("srv:evroster:foot", "Sent by Badger Supports Connect because you are the contact for this event. You can turn these emails off in My Account.");
  const lines = rows.map((r) => {
    const w = evRosterLineWhen(r);
    return { day: w.day, times: w.times, role: r.role, name: r.name || noOne };
  });
  /* WF265-55: a link line to the event page under the table. */
  const evPage = MAIL_SITE + "/#/events" + (e && e.id ? "/" + encodeURIComponent(String(e.id)) : "");
  const evPageWords = fmt("srv:evroster:link", "Open the event page");
  const text = [subject, "", lead, count, ""]
    .concat(lines.map((l) => l.day + " · " + l.times + " · " + l.role + " · " + l.name))
    .concat(["", evPageWords + ": " + evPage, "", foot]).join("\n");
  const C = MAIL_COLOR, F = MAIL_FONT;
  const p = (s) => '<p style="margin:0 0 12px 0;font-family:' + F + ';font-size:15px;line-height:22px;color:' + C.ink + '">' + s + "</p>";
  const cell = (s, mute) => '<td style="padding:5px 10px 5px 0;font-family:' + F + ';font-size:14px;line-height:20px;color:' +
    (mute ? C.mute : C.ink) + ';vertical-align:top">' + mailEsc(s) + "</td>";
  const table = lines.length
    ? '<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 12px 0">' +
      lines.map((l) => "<tr>" + cell(l.day) + cell(l.times) + cell(l.role) + cell(l.name, !l.name || l.name === noOne) + "</tr>").join("") + "</table>"
    : "";
  const html = mailShell(subject, p(mailEsc(lead)) + p(mailEsc(count)) + table +
    p('<a href="' + mailEsc(evPage) + '" style="color:' + C.link + ';font-weight:700;text-decoration:underline;">' + mailEsc(evPageWords) + "</a>"), foot, false);
  return { subject, html, text };
}
/* THE ROSTER EMAIL AS THE MAIL CENTER PREVIEWS IT: the family's own renderer over
   fictional facts, the shape evCancelSample keeps — drawn, never queued. */
export function evRosterSample() {
  const e = { name: "Fictional Event", date: "2027-01-15", start: "18:00", end: "19:30", endDate: "" };
  const rows = [
    { date: "2027-01-15", start: "18:00", endDate: "", end: "19:30", role: "Greeter", name: "Mina Fictional",
      username: "mina@example.org", startsAt: "2027-01-16T00:00:00.000Z", endsAt: "2027-01-16T01:30:00.000Z" },
    { date: "2027-01-15", start: "18:00", endDate: "", end: "19:30", role: "Greeter", name: "",
      username: "", startsAt: "2027-01-16T00:00:00.000Z", endsAt: "2027-01-16T01:30:00.000Z" },
  ];
  return evRosterWords(e, rows, 24);
}

const ROSTER_WHY = {
  moved: () => fmt("srv:evroster:why-moved", "Not sent: the event moved, and a new roster replaced this one."),
  closed: () => fmt("srv:evroster:why-closed", "Not sent: the event was cancelled or ended."),
  off: () => fmt("srv:evroster:why-off", "Not sent: roster emails are off for this event's contact."),
  contact: () => fmt("srv:evroster:why-contact", "Not sent: the event's contact has changed."),
  started: () => fmt("srv:evroster:why-started", "Not sent: the event has already started."),
  gone: () => fmt("srv:evroster:why-gone", "Not sent: the event is no longer on the site."),
};
const rosterKey = (eventId, startIso, hours) => "evroster:" + eventId + ":" + startIso + ":" + hours;

/* THE SWEEP: keeps each event's pair true, the way volSweepReminders keeps the volunteer
   reminders. Run after an event is saved or closed, after either settings save,
   and at the head of the claim below. Housekeeping: nobody pressed
   anything, so it is never an edit, and it never lets an email problem undo a save. */
export async function evRosterSweep(eventId = "") {
  try {
    return await asMaintenance(async () => {
      const st = await evRosterSettings();
      const events = eventId ? [await readEventOne(eventId)].filter(Boolean) : await readEvents();
      let n = 0;
      for (const e of events) n += await evRosterSweepEvent(e, st);
      return n;
    });
  } catch (err) { console.error("event roster sweep", err && err.message); return 0; }
}
async function evRosterSweepEvent(e, st) {
  let n = 0;
  const waiting = await sql`
    SELECT id, username, dedupe_key, send_after, meta FROM mail_outbox
     WHERE kind = ${EV_ROSTER_KIND} AND ref_event = ${e.id} AND state = 'approved'`;
  const removeRow = async (row, why) => {
    await sql`UPDATE mail_outbox SET state = 'removed', closed_at = NOW(), error = ${why},
                     meta = meta || '{"removedBy":"system"}'::jsonb
               WHERE id = ${row.id} AND state = 'approved'`;
    n++;
  };
  const setup = await evRosterSetup(e.id);
  const start = evInstant(e.date, e.start);
  const closed = e.status === "cancelled" || e.status === "ended";
  /* THE PAIR THIS EVENT SHOULD BE CARRYING, if any: a live sign-up of its own, an event
     still to come and not closed, a contact who is an account, and the settings allowing
     the pair to that contact — each send time still ahead (the timing rule above). */
  const want = [];
  if (setup && setup.state !== "off" && !closed && start && Date.parse(start) > Date.now()) {
    const contact = await volContactOf(setup, e);
    if (contact.address && (await evRosterAllowed(contact.address, st))) {
      const nowMs = Date.now();
      for (const hours of ROSTER_HOURS) {
        const atMs = Date.parse(start) - hours * 3600000;
        const key = rosterKey(e.id, start, hours);
        /* A pair is wanted while the event is still to come. A NEW row is queued only
           while its send time is still ahead (the timing rule above); a row already
           waiting is KEPT when its time comes due — taking it is the sender's business,
           not the sweep's, or a due roster would be swept away before it could be sent. */
        if (atMs > nowMs || waiting.some((row) => row.dedupe_key === key)) {
          want.push({ hours, at: new Date(atMs).toISOString(), key, to: contact.address });
        }
      }
    }
  }
  const wantKeys = new Set(want.map((w) => w.key));
  for (const row of waiting) {
    if (wantKeys.has(row.dedupe_key)) continue;
    const sameHour = want.find((w) => Number((row.meta || {}).hours) === w.hours);
    await removeRow(row, closed ? ROSTER_WHY.closed() : sameHour ? ROSTER_WHY.moved() : ROSTER_WHY.off());
  }
  for (const w of want) {
    const have = waiting.find((row) => row.dedupe_key === w.key);
    if (have) {
      /* the contact changed, or the pair was re-timed by a hair: keep the row, corrected */
      if (have.username !== w.to || String(have.send_after && new Date(have.send_after).toISOString()) !== w.at) {
        await sql`UPDATE mail_outbox SET username = ${w.to}, to_addr = ${w.to}, send_after = ${w.at}::timestamptz
                   WHERE id = ${have.id} AND state = 'approved'`;
        n++;
      }
      continue;
    }
    const rows = await sql`
      INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                               meta, dedupe_key, reply_to, from_name, subject, html, body, ref_event)
      VALUES (${"m-" + shortId(12)}, ${EV_ROSTER_KIND}, ${w.to}, ${w.to}, 'approved', '', '', NOW(),
              ${w.at}::timestamptz, ${JSON.stringify({ hours: w.hours, startUtc: start })}::jsonb, ${w.key},
              ${VOL_SENDER}, ${VOL_FROM_NAME}, '', '', '', ${e.id})
      ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO UPDATE
         SET state = 'approved', send_after = EXCLUDED.send_after, closed_at = NULL, error = '', tries = 0,
             username = EXCLUDED.username, to_addr = EXCLUDED.to_addr, meta = EXCLUDED.meta
       WHERE mail_outbox.state = 'removed' AND mail_outbox.meta->>'removedBy' = 'system'
      RETURNING id`;
    n += rows.length;
  }
  return n;
}
/* THE ROSTER EMAILS THE SENDER MAY TAKE — read by netlify/actions/mail.mjs beside the
   other families' claimables. The sweep runs first, so what is offered is already true:
   approved, unheld, due, the member still active, and the event not closed. The sender
   takes them only while it runs as directors@, like the cancellation's. */
export async function evRosterClaimable(max) {
  await evRosterSweep();
  const lim = Math.max(1, Math.trunc(Number(max) || 1));
  const rows = await sql`SELECT o.id FROM mail_outbox o WHERE o.kind = ${EV_ROSTER_KIND} AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
                            AND NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
                          ORDER BY o.send_after, o.id LIMIT ${lim}`;
  return rows.map((r) => r.id);
}
/* THE CLAIMED ROSTER EMAILS, DRAWN. Each is drawn now, from the sign-ups as they stand,
   and the words are written onto the row under the claim's lease — so what Admin shows,
   and what the sender looks for in its Sent folder if a run stops, is exactly what went.
   One that has stopped being true since it was chosen — the event closed, the contact
   changed, the settings turned off, the start moved — is taken out with its reason. */
export async function evRosterRenderClaimed(rows, lease) {
  const out = new Map();
  if (!rows.length) return out;
  const st = await evRosterSettings();
  for (const o of rows) {
    const e = await readEventOne(o.ref_event);
    const setup = e ? await evRosterSetup(e.id) : null;
    let why = "";
    if (!e || !setup) why = ROSTER_WHY.gone();
    else if (e.status === "cancelled" || e.status === "ended") why = ROSTER_WHY.closed();
    else if ((o.meta || {}).startUtc !== evInstant(e.date, e.start)) why = ROSTER_WHY.moved();
    else if (Date.parse(evInstant(e.date, e.start)) <= Date.now()) why = ROSTER_WHY.started();
    else {
      const contact = await volContactOf(setup, e);
      if (!contact.address || contact.address !== o.username) why = ROSTER_WHY.contact();
      else if (!(await evRosterAllowed(o.username, st))) why = ROSTER_WHY.off();
    }
    if (why) {
      await sql`UPDATE mail_outbox SET state = 'removed', closed_at = NOW(), error = ${why},
                       meta = meta || '{"removedBy":"system"}'::jsonb
                 WHERE id = ${o.id} AND lease = ${lease} AND state = 'sending'`;
      continue;
    }
    const m = evRosterWords(e, await evRosterRows(e, setup), Number((o.meta || {}).hours) || 24);
    await sql`UPDATE mail_outbox SET subject = ${m.subject}, html = ${m.html}, body = ${m.text}
               WHERE id = ${o.id} AND lease = ${lease}`;
    out.set(o.id, { subject: m.subject, html: m.html, body: m.text });
  }
  return out;
}

/* THE TAXONOMIES AS CHANGE HISTORY READS THEM (AD4OCT-9). Both lists keyed by id, so a rename reads
   "changed the craft label from Craft Night to Craft Nights" rather than "from 7 items to 7 items",
   and each list's order as a line of its own so a reorder is not "nothing different". Twin: the
   Mock's mockTaxLog in repo/assets/js/app.js. */
function taxLog(types, tags) {
  const byId = (list, withTeam) => Object.fromEntries((list || []).map((t) => [t.id, withTeam
    ? { label: t.label || "", team: t.team || "", hue: t.hue || "", hidden: !!t.hidden }
    : { label: t.label || "", hue: t.hue || "", hidden: !!t.hidden }]));
  return { types: byId(types, true), roles: byId(tags, false),
           typeOrder: (types || []).map((t) => t.label).join(", "),
           roleOrder: (tags || []).map((t) => t.label).join(", ") };
}

export const eventRoutes = {

  events: {
    tier: "user",
    async run({ body, session }) { return eventsPayload(session, String(body.withImage || "")); },
  },

  /* NOT INTERESTED — decision 25, and the half of decision 26 that a member touches.
   *
   * `tier: "user"`, and that is the whole point of the action: it is the ONE thing on this
   * surface a member writes, and what they write is a fact about themselves. It cannot reach
   * an event record — no branch of it writes one — so no amount of calling it changes
   * anything anybody else sees. It hands back the caller's own list and nothing else: not a
   * count, not another person's list, not the number of people who agree with them.
   *
   * The write is declared as maintenance INSIDE netlify/lib/evinterest.mjs so that pressing
   * this cannot write an edit-log row. That is iron rule 8, not tidiness: a row per press,
   * carrying a name, an event and a time, IS the click history the stored value is so careful
   * not to be. The reasoning is in that file, in full, next to the code it governs.
   */
  setEventInterest: {
    tier: "user",
    async run({ body, session }) {
      const id = String(body.id || "").trim();
      if (!id) return no(fmt("srv:ev:interest-no-event", "Unable to Change That. No event was named. Open the event and try again."));
      const notInterested = !body.interested;
      /* Hiding something checks the event exists; UN-hiding never does. An event that has since
         been deleted must still be removable from somebody's list, or the one id nobody can
         clear sits in their preferences forever. */
      if (notInterested) {
        const list = await readEvents();
        if (!list.some((e) => e.id === id)) {
          return no(fmt("srv:ev:interest-unknown-event", "Unable to Change That. That event is no longer on the site. Reload the page."));
        }
      }
      return ok({ notInterested: await setNotInterested(session.u, id, notInterested) });
    },
  },

  adminSaveEvent: {
    tier: "admin",
    async run({ body, session }) {
      const inc = body.event || {};
      /* THE CONTACT FIRST, because the rule after it needs the resolved address: an address, a
         full name, or a surname only one person has. A name two people share is refused naming
         both, because guessing puts a real event in front of the wrong person. A name nobody
         has is kept as typed rather than deleted. */
      const roster = await rosterForContacts();
      const contact = resolveContact(inc.contact, roster);
      if (contact.problem === "ambiguous") {
        return no(fmt("srv:ev:contact-ambiguous-form",
          'Unable to Save. More than one person is called "{typed}" — {names}. Use their email address instead.',
          { typed: contact.text, names: (contact.names || []).join(" and ") }));
      }
      inc.contact = contact.value;

      const types = await readTypes(), tags = await readTags();
      /* B3 — EVERY RULE ABOUT WHAT A VALID EVENT IS, from the one module the form, the file and
         the next front end all read. This path used to check the name and the date and nothing
         else, while the browser refused four more things — which is how `No Sign-Up Required`
         became a state the card draws and the only UI that creates an event could not produce.
         EV_REQUIRED_FORM is the list; it is not written out here, because a hand-written list
         at a call site is how the two halves came apart in the first place. */
      const problem = eventProblem(inc, { require: EV_REQUIRED_FORM, types, tags });
      if (problem) return no(evRefusal(problem));
      if (inc.image) {
        const err = checkImage(inc.image, IMG_MAX_CHARS);
        if (err) return no(err);
        /* A picture with no description is a picture nobody using a screen reader can use.
           Required with the image rather than nagged about afterwards. */
        if (!String(inc.imageAlt || inc.imagealt || "").trim()) {
          return no("Describe the photo so it works with a screen reader.");
        }
      }
      const list = await readEvents();
      /* THE HIGHLIGHT CAP — decision 24, "up to three at once". Checked here rather than in
         cleanEvent because it is the only rule on this record that cannot be answered from the
         record: it needs every OTHER event. The refusal names the three in the way, because
         "three already" with no way to find out which three is a dead end. Changing the word on
         an event that already holds a slot is not a fourth and is not refused. */
      const cap = highlightCapProblem(list, inc.id, inc.highlight);
      if (cap) {
        return no(fmt("srv:ev:highlight-cap",
          "Unable to Save. {max} events already stand out: {names}. Take the highlight off one of them first.",
          { max: cap.max, names: cap.names.join(", ") }));
      }
      const asRead = inc.id ? await eventAsRead(inc.id) : null;
      const current = asRead ? asRead.rec : null;
      /* F5, THE FORM'S HALF. A save naming an id nothing has used to fall into cleanEvent's
         new-record branch and quietly become a SECOND event with a fresh id — which is what a
         director gets when somebody takes an event down while they have it open, and neither
         of them is ever told. Refused by name, the same rule the file path applies to the same
         mistake. A save with NO id is a new event and is untouched by this. */
      if (inc.id && !current) return evGoneWhileOpen();
      /* B1, THE OTHER HALF. One row per event means two directors on two DIFFERENT events can
         no longer touch each other at all. What is left is two directors on the SAME event, and
         that gets the mechanism netlify/lib/merge.mjs was built for: the client sends the `rev`
         it loaded, and a write against a record that has since moved is REFUSED rather than
         applied over the top. Opt-in — a caller that sends no baseRev writes, which keeps every
         existing client and every script working — and the current record goes back with the
         refusal so the screen can show both versions rather than just saying no. */
      if (current && body.baseRev && String(body.baseRev) !== eventRev(current)) return evChangedElsewhere(current);
      const saved = cleanEvent(inc, current, session.u, { types, tags, areaFor: areaLookup(roster) });
      /* ITS VOLUNTEER SIGN-UP, CHECKED BEFORE ANYTHING IS WRITTEN (netlify/actions/volunteer.mjs): a role or time that
         cannot be, a time removed with people on it, or a change of the event's times that would move volunteers who
         already signed up is refused or asked about here, so a refusal saves nothing. An event with its own sign-up has
         no outside link and no hand-set Full. */
      const vol = await volBeforeSave(saved, current, body.vol);
      if (vol.refuse) return vol.refuse;
      if (vol.mode === "volunteer") { saved.signupUrl = ""; saved.full = false; saved.fullby = ""; saved.fullat = ""; }
      /* ONE ROW. Not the array. An existing event is written only while its row still holds the record this save was
         decided from, so of two overlapping edits the second is refused in the sentence a save from an old rev gets,
         with the record as it now stands, and stores nothing — its picture and its sign-up included. A new event has a
         fresh id and nothing to overlap. rigOverlap (netlify/actions/people.mjs, reached at call time) holds the rig's
         overlapping pair between this decision and the write. */
      const { rigOverlap } = await import("./people.mjs");
      const rigWrote = await rigOverlap(body);
      let wrote = true;
      try {
        if (asRead) wrote = await saveEventIf(saved, asRead.rev);
        else await saveEvent(saved);
      } finally { rigWrote(); }
      if (!wrote) {
        const now = await readEventOne(saved.id);
        return now ? evChangedElsewhere(now) : evGoneWhileOpen();
      }
      await hiringEventChanged(saved.id);
      if (inc.removeImage) await kvDel(`evimg:${saved.id}`);
      else if (inc.image) await kvSet(`evimg:${saved.id}`, String(inc.image));
      /* EDIT-4, 16 September 2026 · THE RECORD AS IT STOOD, which this handler already holds:
         `current` is the row the baseRev check above compares against, read in this same
         request. A NEW event leaves `prev` alone, so the log's NULL keeps meaning exactly what
         migration 003 says it means — nothing was there — instead of meaning "nobody recorded
         it". The picture is not in it: an event image lives in its own kv row and is up to
         24,000 characters, which is a payload, not a description of a change. */
      const volOut = await volAfterSave(saved, vol, session.u);
      await evRosterSweep(saved.id);
      const out = await eventsPayload(session);
      if (volOut.volWarning) out.volWarning = volOut.volWarning;
      out.savedId = saved.id;
      /* CF-24 — A SAVE THAT MOVES AN EVENT INTO CANCELLED SENDS NO CANCELLATION EMAIL, and
         the answer says so. Only setEventClosed queues that email; a status carried in on
         this form (or the file below) closes the event silently unless the limit is named
         here, in the answer the saver reads. A brand-new event is not counted: it was never
         published, so there is no move and nobody to email. Twin: the Mock's adminSaveEvent. */
      if (current && current.status !== "cancelled" && saved.status === "cancelled") {
        out.cancelNoEmail = true;
        out.cancelNote = fmt("srv:ev:cancel-no-email",
          "No cancellation email was sent for {name}. Saving does not send one — use End / Cancel on the event to email everyone signed up.",
          { name: saved.name || "" });
      }
      /* AM7-19 — and the record AS SAVED, so Change History compares saved with saved and lists only what really changed,
         never every field the form sent */
      if (current) out._log = { target: saved.id, prev: current, next: saved };
      return out;
    },
  },

  /* THE ROSTER SETTINGS, SITE-WIDE: the pair's switch and whether they are on by
     default, read and saved by super admins on the Volunteers screen. A save is the whole
     setting, version-checked like the reminders'; nothing here asks why. */
  adminEventRosterSettings: {
    tier: "super",
    async run() { return ok({ settings: evRosterSettingsView(await evRosterSettings()) }); },
  },
  adminSaveEventRosterSettings: {
    tier: "super",
    async run({ body, session }) {
      const cur = await evRosterSettings();
      if (Number(body.expectedVersion || 0) !== cur.version) {
        return no(fmt("srv:evroster:stale", "Unable to Save. These settings changed somewhere else. Reload and try again."));
      }
      if (typeof body.on !== "boolean" || typeof body.defaultOn !== "boolean") {
        return no(fmt("srv:evroster:shape", "Unable to Save. Choose whether roster emails are on or off."));
      }
      const next = { on: body.on, defaultOn: body.defaultOn, version: cur.version + 1,
                     updatedAt: new Date().toISOString(), updatedBy: session.u };
      await kvSet("ev_roster_settings", next);
      await evRosterSweep();
      return ok({ settings: evRosterSettingsView(next), version: next.version });
    },
  },

  /* THE ROSTER CHOICE ON A MEMBER'S OWN ACCOUNT: the switch beside Email Reminders in
     My Account. The read carries the site state with the member's own choice, so the
     card can say when the site decides; the save is version-checked against the stored
     row and leaves nothing else about the member touched. */
  myEventRosterSettings: {
    tier: "user",
    async run({ session }) { return ok(await evRosterMine(session.u)); },
  },
  saveMyEventRosterSettings: {
    tier: "user",
    async run({ body, session }) {
      const cur = await evRosterPref(session.u);
      if (Number(body.expectedVersion || 0) !== cur.version) {
        return no(fmt("srv:evroster:pref-stale", "Unable to Save. Your roster setting changed somewhere else. Reload and try again."));
      }
      if (typeof body.on !== "boolean") {
        return no(fmt("srv:evroster:pref-shape", "Unable to Save. Choose whether roster emails are on or off."));
      }
      const next = { on: body.on, version: cur.version + 1 };
      await kvSet("ev_roster_prefs:" + session.u, next);
      await evRosterSweep();
      return ok({ version: next.version, on: next.on });
    },
  },

  /* EVW-1, 24 August 2026 — RAISED FROM `admin` TO `super`, and it is the same defect the
     import was raised for on 11 August, left standing in the other direction.
     R5 ruled the events spreadsheet super-admin only. The only thing enforcing that was
     `superOnly: true` on the admin pane, and HIDING A CONTROL IS PRESENTATION, NOT A
     PERMISSION — a plain director could post this action at the API and be handed the whole
     events list as a file. EVW-3 puts who staffs which peer support group into that file, so
     it is locked before the names arrive, not after.

     `eventVersions` and `adminRollbackEvents` STAY `admin`, deliberately, and a change that
     raises them for consistency is wrong: the way back from a bad import must not be narrower
     than the mistake. */
  adminEventsCsv: {
    tier: "super",
    async run() {
      const list = await readEvents();
      const weekly = await readWeekly();
      const { staff } = psgStaffing(weekly, await rosterForGroups());
      const types = await readTypes(), tags = await readTags();
      /* AUD-001 — EVW-3 put who staffs which peer support group into this file, which is why
         it is `super` and why taking a copy of it is an act. The row counts the events and the
         weekly meetings and says nothing about either. */
      return ok({ csv: eventsToCsv(list), columns: EV_OUT_COLS, rows: list.length,
                  weeklyCsv: weeklyToCsv(weekly, staff), weeklyColumns: WK_OUT_COLS, weeklyRows: weekly.length,
                  typesCsv: taxToCsv(TX_COLS, types), typesColumns: TX_COLS,
                  rolesCsv: taxToCsv(RL_COLS, tags), rolesColumns: RL_COLS,
                  _log: { export: true, summary: `${list.length} events, ${weekly.length} weekly meetings`,
                          next: { rows: list.length, weeklyRows: weekly.length } } });
    },
  },

  /* B10, 11 August 2026 — RAISED FROM `admin` TO MATCH THE INTERFACE THAT ALREADY HID IT.
   *
   * This replaces the WHOLE events array from one file: `csvToEvents` merges the rows over the
   * current list and everything the file leaves out is gone. The only thing keeping a director
   * out of it was the admin panel, which files it under the `backup` pane with
   * `superOnly: true` (repo/assets/js/app.js) — hiding a control is presentation, and a code
   * comment saying "the pane is super-only" is not a permission. Proved on the running router
   * before this line changed: a plain director posted one two-column CSV and the two events on
   * the site were replaced by the one in the file, `{"ok":true,"applied":true}`.
   *
   * A DIRECTOR IS NOT LOCKED OUT OF EVENTS BY THIS. Saving, withdrawing, duplicating, marking
   * full and downloading the file are all still `admin`, which is the events job a director
   * actually does. What moves to super is the one action that can empty the list — and
   * `adminRollbackEvents`, which is how you undo it, stays `admin` deliberately: the way back
   * from a bad import must not be narrower than the mistake. */
  adminImportEvents: {
    tier: "super",
    async run({ body, session }) {
      const current = await readEvents();
      let parsed;
      try { parsed = csvToEvents(String(body.csv || ""), current); }
      catch (e) { return no(String(e.message || e)); }

      /* ONLY THE COLUMNS THE FILE ACTUALLY CARRIED are re-read here. Every row arrives already
         merged over the record it matches, so validating a column the file left out would mean
         refusing an import over a value nobody in this file touched. */
      const carried = new Set(parsed.known);
      /* ===== EVENTS REBUILD — the import mints what it names, 19 Aug 2026 ===== */
      /* WHAT THE FILE NAMES THAT THE SITE DOES NOT HAVE, minted before any row is
         judged, so the per-row check below sees a taxonomy that already contains
         them. `types` and `tags` are the working copies from here down. */
      const newTypes = [], newTags = [];
      const taxId = (label) => String(label).toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 40);
      function mintInto(list, made, raw, cap, what) {
        const s = String(raw == null ? "" : raw).trim();
        if (!s) return null;
        const low = s.toLowerCase();
        const hit = list.find((t) => t && (String(t.id) === s || String(t.id).toLowerCase() === low
          || String(t.label || "").trim().toLowerCase() === low));
        if (hit) return null;
        const id = taxId(s);
        if (!id) return null;
        if (list.some((t) => String(t.id) === id)) return null;
        if (list.length >= 30) {
          return { over: fmt("srv:ev:tax-cap-file",
            "Unable to Read That File. It names {what} this site does not have (\u201c{name}\u201d) and there are already 30. Hide one you no longer use, then upload it again.",
            { what, name: s }) };
        }
        /* team is deliberately EMPTY — see the note above this block. */
        const rec = what === "an event type"
          ? { id, label: s.slice(0, 60), tone: "", hidden: false, team: "" }
          : { id, label: s.slice(0, 60), hidden: false };
        list.push(rec); made.push(rec);
        return null;
      }
      /* The working copies, read BEFORE the minting loops that use them. They MUST be declared
         above this block: when the declaration sat below it (line ~754), an uploaded file carrying
         a `type` or `tags` column reached these names in the temporal dead zone and the import
         threw a ReferenceError — the generic "Something went wrong. Try again." Fixed 19 Aug 2026. */
      const types = await readTypes(), tags = await readTags();
      if (carried.has("type")) {
        for (const e of parsed.list) {
          const over = mintInto(types, newTypes, e.type, 30, "an event type");
          if (over) return no(over.over);
        }
      }
      if (carried.has("tags")) {
        for (const e of parsed.list) {
          for (const one of (Array.isArray(e.tags) ? e.tags : [])) {
            const over = mintInto(tags, newTags, one, 30, "an event role");
            if (over) return no(over.over);
          }
        }
      }

      const roster = await rosterForContacts();
      const contactsNotFound = [];

      /* F5 — IDS FIRST, ACROSS THE WHOLE FILE, before any row is judged on its own.
         Two rows carrying one id, and a row naming an id nothing has, are both somebody's
         spreadsheet mistake — a copied row, a hand-typed id — and both used to produce a record
         with a freshly minted id and no complaint. Refused by name, and the refusal says which
         rows, because "there is a duplicate somewhere in your file" is a dead end. */
      const idProblem = idProblems(parsed.list, await eventIds());
      if (idProblem) return no(evRefusal(idProblem, { row: idProblem.row }));

      for (const e of parsed.list) {
        /* THE COLUMN THIS WHOLE ITEM IS ABOUT. A hyperlink is a formatting layer and CSV has
           no formatting layer, so a cell that read "Sign Up" in blue arrives as the two words
           and the address is gone. Silently storing "" is what lost somebody their links; a
           named refusal that says which row and what to do about it is the fix.
           The refusal itself now comes from netlify/lib/evvalid.mjs with everything else; what
           stays here is the COERCION, because the record has to hold one shape whether the
           address arrived bare, as a formula, or with the scheme on it — and cleanEvent does
           exactly that, with the same call, so this loop judges what the file actually says. */
        if (carried.has("contact")) {
          const contact = resolveContact(e.contact, roster);
          if (contact.problem === "ambiguous") {
            return no(fmt("srv:ev:contact-ambiguous-row",
              'Unable to Read Row {n}. More than one person is called "{typed}" — {names}. Use their email address instead.',
              { n: e.__row, typed: contact.text, names: (contact.names || []).join(" and ") }));
          }
          /* No match is not a refusal — deleting what somebody typed because a lookup missed
             is worse than keeping it. The row is flagged back to the uploader instead. */
          if (contact.problem === "unmatched") contactsNotFound.push({ row: e.__row, typed: contact.text });
          e.contact = contact.value;
        }
        /* B3 — THE SAME MODULE THE FORM USES, and the ONE difference between the two paths is
           declared in it rather than here: EV_REQUIRED_FILE, and `fields` = the columns this
           file actually carried. A spreadsheet row is a partial edit of a record that already
           exists — a file of ids and one column has to stay legal — so a rule is never applied
           to a value nobody in this file touched, and a blank cell in a column the file does
           carry is how somebody CLEARS a field rather than an error.
           Everything that used to be written out here — the name, the date, the times, the
           scope — is in that module now, once, with the form's copy of each. */
        const problem = eventProblem(e, { require: EV_REQUIRED_FILE, fields: carried, types, tags });
        if (problem) return no(evRefusal(problem, { row: e.__row }));
      }
      /* AND THE HIGHLIGHT CAP, over the rows the file will store — the only rule on this
         record that cannot be answered one row at a time. Same guard, same reason, same
         function the form calls, and reachable from 11 August 2026 for the same one-word
         reason. Counted over the file's rows alone: an import stores exactly the rows the
         file carries and deletes the rest (replaceAllEvents, below), so an event the file
         does not mention does not remain to stand out. It was counted until 11 November
         2026 (EVENTS-FILE-HLCAP), which refused a file that swapped one highlighted event
         for another and named the event the file was deleting. */
      if (carried.has("highlight")) {
        const holders = highlightHolders(parsed.list);
        if (holders.length > EV_HIGHLIGHT_MAX) {
          return no(fmt("srv:ev:highlight-cap-file",
            "Unable to Read That File. It would leave {n} events standing out and {max} is the most: {names}. Take the highlight off the extra ones first.",
            { n: holders.length, max: EV_HIGHLIGHT_MAX, names: holders.map((e) => e.name || e.id).join(", ") }));
        }
      }
      /* Through the SAME cleanEvent every other write goes through, so a file cannot put
         anything on the site that the form would have refused — the sanitiser, the length
         caps and the date and time formats are all one implementation. An import that had its
         own validation would be a second, weaker editor. */
      const ctx = { types, tags, areaFor: areaLookup(roster) };
      const list = parsed.list.map((e) => {
        const { __row, ...rest } = e;
        return cleanEvent(rest, current.find((c) => c.id === e.id) || null, session.u, ctx);
      });
      const preview = diffEvents(current, list);
      preview.unknownColumns = parsed.unknown;
      preview.contactsNotFound = contactsNotFound;
      /* CF-24 — THE FILE'S OWN CANCELLATIONS, NAMED IN THE PREVIEW (and so in the applied
         answer, which carries this same preview): a row whose status cell reads cancelled
         closes that event with no cancellation email, because only setEventClosed queues
         one. The check step names each such event before anything is written, as it names
         what the file does to volunteer sign-ups below. Twin: the Mock's adminImportEvents. */
      const beforeById = new Map(current.map((x) => [x.id, x]));
      preview.cancelledNoEmail = list
        .filter((x) => x.status === "cancelled" && beforeById.get(x.id) && beforeById.get(x.id).status !== "cancelled")
        .map((x) => x.name || x.id);
      /* C-6 — WHAT THE FILE DOES TO VOLUNTEER SIGN-UPS, NAMED BEFORE ANYTHING IS WRITTEN, as the
         invented types below are: whose sign-ups follow the event to its new times, whose cannot
         follow on their own and stay paused until a director applies the new times in Staffing,
         and who is signed up for an event this file leaves out. Read-only; the write is
         volReconcileAfterReplace, after the replace below. */
      preview.volunteers = await volReplaceImpact(current, list);
      /* NAMED BEFORE ANYTHING IS WRITTEN. A type invented because somebody typed
         "Craft Nite" is a thing you can see on the check step and cancel. */
      preview.newTypes = newTypes.map((t) => t.label);
      preview.newTags = newTags.map((t) => t.label);

      /* ===== EVW-2 — THE WEEKLY SHEET, IN THE SAME IMPORT =====
         One upload, one check step, one confirmation. Carried as its own text because it has
         its own columns; judged and applied here so a person who fixes a room and an event in
         the same file does not have to press Import twice and cannot get half of it.

         A file that carries NO weekly sheet leaves the weekly list alone — `body.weeklyCsv`
         absent is "this file does not mention them", never "delete them all". That distinction
         is the whole reason this is a separate field rather than an empty string. */
      let weeklyNext = null, weeklyPrev = null;
      if (typeof body.weeklyCsv === "string" && body.weeklyCsv.trim()) {
        weeklyPrev = await readWeekly();
        let wp;
        try { wp = csvToWeekly(body.weeklyCsv, weeklyPrev); }
        catch (e) { return no(String(e.message || e)); }
        if (wp.list.length > WK_MAX) {
          return no(`Unable to Read That File. It has ${wp.list.length} weekly meetings and ${WK_MAX} is the most.`);
        }
        const seen = new Set();
        for (const w of wp.list) {
          if (seen.has(w.id)) return no(`Unable to Read That File. Two weekly meetings on the sheet share the id "${w.id}".`);
          seen.add(w.id);
          const problem = weeklyProblem(w);
          if (problem) return no(problem.replace("{n}", String(w.__row)));
        }
        weeklyNext = wp.list.map(({ __row, ...rest }) => cleanWeekly(rest));
        preview.weekly = diffWeekly(weeklyPrev, weeklyNext);
        preview.weekly.unknownColumns = wp.unknown;
      }

      /* ═══ EVW-4 — THE TYPE AND ROLE SHEETS, in the same upload and the same confirmation.
         Judged AFTER the events, because the events half may have minted new entries and the
         file's own list has to be compared against what will actually be stored, not against
         what was stored when the upload began. An absent sheet leaves its list alone. */
      let typesNext = null, tagsNext = null;
      const taxRefusal = (list, next, what) => {
        const kept = new Set(next.map((t) => String(t.id)));
        const inUse = what === "type"
          ? new Set(list.map((e) => e.type).filter(Boolean))
          : new Set(list.flatMap((e) => e.tags || []));
        for (const id of inUse) {
          if (!kept.has(String(id))) {
            return fmt("srv:ev:tax-still-used-file",
              'Unable to Read That File. An event still uses "{id}". Hide it instead of taking its row out.', { id });
          }
        }
        return "";
      };
      if (typeof body.typesCsv === "string" && body.typesCsv.trim()) {
        let tp; try { tp = csvToTax(body.typesCsv, TX_COLS); } catch (e) { return no(String(e.message || e)); }
        /* `hue` FALLS BACK AS adminSaveEventTaxonomies's DOES (EVENTS-FILE-HUE, 11 October 2026). csvToTax returns
           only the columns the sheet carries, so a sheet with no hue column — a workbook downloaded before 16
           September — leaves it `undefined` and each row keeps the colour it had; an empty cell is the "no
           override" choice and clears it. Until this line the rows were built without it, so every upload put a
           type or role with a colour of its own back to its team's colour, and the check named it as changed when
           nothing in the file had. */
        const priorTypeHue = (id) => teamId((types.find((x) => String(x.id) === String(id)) || {}).hue);
        typesNext = tp.list.slice(0, 30).map((t) => ({
          id: plain(t.id, 40), label: plain(t.label, 60), tone: plain(t.tone, 20), hidden: !!t.hidden,
          hue: t.hue === undefined ? priorTypeHue(t.id) : teamId(t.hue),
          team: teamId(t.team) || (types.find((x) => String(x.id) === String(t.id)) || {}).team || "",
        }));
        /* EVENTS-FILE-NEWTYPE — a type the events sheet created in this same upload and
           the sheet does not list is kept, after the sheet's own rows: the sheet wins over
           the minting for everything it lists, and the guard below then judges only what
           the site had before the upload. Without this the guard refused the workbook
           Bulk Add hands out, naming a type the file had just created ("proofmadetype"). */
        for (const m of newTypes) {
          if (!typesNext.some((t) => String(t.id) === String(m.id))) {
            typesNext.push({ id: m.id, label: m.label, tone: m.tone || "", hidden: !!m.hidden, hue: "", team: m.team || "" });
          }
        }
        const bad = taxRefusal(list, typesNext, "type");
        if (bad) return no(bad);
        preview.types = diffTax(types, typesNext);
        preview.types.unknownColumns = tp.unknown;
      }
      if (typeof body.rolesCsv === "string" && body.rolesCsv.trim()) {
        let rp; try { rp = csvToTax(body.rolesCsv, RL_COLS); } catch (e) { return no(String(e.message || e)); }
        const priorTagHue = (id) => teamId((tags.find((x) => String(x.id) === String(id)) || {}).hue);
        tagsNext = rp.list.slice(0, 30).map((t) => ({
          id: plain(t.id, 40), label: plain(t.label, 60), hidden: !!t.hidden,
          hue: t.hue === undefined ? priorTagHue(t.id) : teamId(t.hue),
        }));
        /* EVENTS-FILE-NEWTYPE — a role the events sheet created in this same upload rides
           after the sheet's own rows, as a type does above. */
        for (const m of newTags) {
          if (!tagsNext.some((t) => String(t.id) === String(m.id))) {
            tagsNext.push({ id: m.id, label: m.label, hidden: !!m.hidden, hue: "" });
          }
        }
        const bad = taxRefusal(list, tagsNext, "role");
        if (bad) return no(bad);
        preview.roles = diffTax(tags, tagsNext);
        preview.roles.unknownColumns = rp.unknown;
      }

      if (!body.apply) return ok({ preview, applied: false });

      /* THE TAXONOMY GOES FIRST. An event row referring to a type that is not
         stored yet is the B9 invariant broken from the other side, and the order
         is what keeps it whole: write the types, then the events that use them. */
      /* EVW-4 — the file's own list wins over the minting above when it carries one, because a
         person who edited the list sheet is saying what the list is. Written before the events
         for the same reason the minting is: an event referring to a type that is not stored yet
         is the B9 invariant broken from the other side. */
      if (typesNext) await kvSet("event_types", typesNext);
      else if (newTypes.length) await kvSet("event_types", types);
      if (tagsNext) await kvSet("event_tags", tagsNext);
      else if (newTags.length) await kvSet("event_tags", tags);

      /* THE LIST IS NOW EXACTLY THIS, in one statement — upsert every row, delete anything the
         file left out. That is what an import has always meant here and the version machinery
         is what makes it undoable; what changes is that the site can no longer be caught
         halfway through it. */
      await replaceAllEvents(list);
      for (const id of new Set(current.concat(list).map(e => e.id))) await hiringEventChanged(id);
      /* C-6 — THE SIGN-UPS FOLLOW THE REPLACE: setups re-anchor to the times this file set, the
         people on them are moved and told, a setup whose event the file left out is retired, and
         one whose shifts cannot follow on their own stays Moving and is named in the result —
         the freeze a director resolves in Staffing, never a silent one. */
      const volResult = await volReconcileAfterReplace(session.u);
      /* EVW-2 — the weekly list is written AFTER the events, and it is its own kv write. It is
         not inside the events version record: rolling events back must not silently move a
         meeting somebody fixed in the same upload, and a person who wants the meetings back
         re-uploads the sheet. Said plainly rather than left to be discovered. */
      if (weeklyNext) await writeWeekly(weeklyNext);
      const rec = await recordVersion("events", current, list, session.u, "Imported from a file", evSummary);
      return ok({ preview, applied: true, version: rec.version, pruned: rec.pruned, volunteers: volResult,
                  ...(weeklyNext ? { weekly: weeklyNext } : {}) });
    },
  },

  /* PASTE ROWS (EV-11, his answer of 7 Oct 2026: "Paste rows … each previewed before anything saves"). THE ADD-ONLY
     WAY IN. The file import replaces the whole list, so a few rows sent through it would delete every event they
     leave out; a pasted row is always a NEW event — an id it carries is set aside — and nothing already on the site
     is changed or removed. A row the file path would refuse is SKIPPED, with that refusal's own sentence, instead of
     refusing the paste: three rows with one mistake add two and say why the third did not. Cells copied out of a
     spreadsheet arrive separated by tabs; anything else is read as CSV. A first row naming a "name" column is the
     header; without one, the rows are read in the events file's own column order, so rows copied out of the
     downloaded workbook paste as they are. Nothing is saved until `apply`, and applying records a restore point,
     as the file import does. Tier super, as the import is. Twin: the Mock's adminPasteEvents. */
  adminPasteEvents: {
    tier: "super",
    async run({ body, session }) {
      const src = String(body.text || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
      const cells = src.includes("\t")
        ? src.split("\n").map((l) => l.split("\t")).filter((r) => r.some((c) => String(c).trim() !== ""))
        : parseCsv(src);
      if (!cells.length) return no(fmt("srv:ev:paste-empty", "Unable to Check. Paste at least one row."));
      const named = headerOf(cells).includes("name");
      const all = named ? cells : [EV_OUT_COLS.slice()].concat(cells);
      if (all.length - 1 > PASTE_MAX) {
        return no(fmt("srv:ev:paste-too-many", "Unable to Check. Paste up to {n} rows at a time.", { n: PASTE_MAX }));
      }
      if (all.length < 2) return no(fmt("srv:ev:paste-empty", "Unable to Check. Paste at least one row."));
      const idAt = headerOf(all).indexOf("id");
      const rows = idAt < 0 ? all : all.map((r) => r.filter((_, j) => j !== idAt));
      let parsed;
      try { parsed = rowsToEvents(rows, []); } catch (e) { return no(String(e.message || e)); }
      /* row numbers as the person sees them: with a pasted header the first row of cells is row 2, without one it is row 1 */
      const offset = named ? 0 : 1;
      const current = await readEvents();
      const types = await readTypes(), tags = await readTags();
      const roster = await rosterForContacts();
      const ctx = { types, tags, areaFor: areaLookup(roster) };
      const carried = new Set(parsed.known);
      const added = [], skipped = [], contactsNotFound = [];
      let holders = highlightHolders(current).length;
      for (const e of parsed.list) {
        const { __row, ...rest } = e;
        const n = __row - offset;
        if (carried.has("contact")) {
          const contact = resolveContact(rest.contact, roster);
          if (contact.problem === "ambiguous") {
            skipped.push({ row: n, name: String(rest.name || ""), reason: fmt("srv:ev:contact-ambiguous-row",
              'Unable to Read Row {n}. More than one person is called "{typed}" — {names}. Use their email address instead.',
              { n, typed: contact.text, names: (contact.names || []).join(" and ") }) });
            continue;
          }
          if (contact.problem === "unmatched") contactsNotFound.push({ row: n, typed: contact.text });
          rest.contact = contact.value;
        }
        const problem = eventProblem(rest, { require: EV_REQUIRED_FILE, fields: carried, types, tags });
        if (problem) { skipped.push({ row: n, name: String(rest.name || ""), reason: evRefusal(problem, { row: n }) }); continue; }
        const rec = cleanEvent(rest, null, session.u, ctx);
        if (highlightHolders([rec]).length) {
          if (holders >= EV_HIGHLIGHT_MAX) {
            skipped.push({ row: n, name: rec.name, reason: fmt("srv:ev:paste-highlight-row",
              "Unable to Read Row {n}. {max} events already stand out. Take the highlight off this row, or off one of them.",
              { n, max: EV_HIGHLIGHT_MAX }) });
            continue;
          }
          holders++;
        }
        added.push(rec);
      }
      const preview = { added: added.map((e) => ({ name: e.name, date: e.date })), skipped, contactsNotFound,
                        unknownColumns: parsed.unknown };
      if (!body.apply) return ok({ preview, applied: false });
      if (!added.length) return no(fmt("srv:ev:paste-nothing", "Unable to Add. None of the rows can be added."));
      /* THE RESTORE POINT FIRST (EV-11: "Applying saves a restore point first"): the list exactly as it stands, so
         rolling back to it puts the events back as they were before a single row was added. A version records the
         list it is given and nothing between whole-list writes, so the version before this one is not that list.
         Then one row per event (netlify/lib/evstore.mjs), so a director saving another event meanwhile loses nothing. */
      const ver = await recordVersion("events", null, current, session.u, fmt("srv:ver:before-pasted-rows", "Before pasted rows"), evSummary);
      for (const rec of added) { await saveEvent(rec); await hiringEventChanged(rec.id); }
      return ok({ preview, applied: true, added: added.length, version: ver.version, pruned: ver.pruned,
                  _log: { next: { added: added.map((e) => e.name) } } });
    },
  },

  eventVersions: {
    tier: "admin",
    async run() {
      const rows = await versionRows("events");
      return ok({ versions: rows.map(versionMeta).reverse() });
    },
  },

  adminRollbackEvents: {
    tier: "admin",
    async run({ body, session }) {
      const n = Number(body.v || 0);
      const target = await versionOne("events", n);
      if (!target || !Array.isArray(target.data)) return no("That version is no longer stored.");
      const current = await readEvents();
      const preview = diffEvents(current, target.data);
      /* C-6 — THE SIGN-UPS ARE PART OF WHAT ROLLING BACK DOES, and the preview says so before
         anything is applied: whose follow the event back, whose stay paused for a director in
         Staffing, and who is signed up for an event this version does not have. */
      preview.volunteers = await volReplaceImpact(current, target.data);
      if (!body.apply) return ok({ preview, applied: false, v: n });
      /* A ROLLBACK IS STILL A WHOLE-LIST WRITE and still records a NEW version — the two rules
         versions.mjs states, unchanged by the storage moving. One statement, so the site is
         never caught holding half of a restore. */
      await replaceAllEvents(target.data);
      for (const id of new Set(current.concat(target.data).map(e => e.id))) await hiringEventChanged(id);
      /* C-6 — THE SIGN-UPS FOLLOW THE ROLLBACK, as they follow an import: re-anchored, moved and
         told; a setup left Moving is named in the result rather than discovered by a member. */
      const volResult = await volReconcileAfterReplace(session.u);
      const rec = await recordVersion("events", current, target.data, session.u,
                                      `Restored from version ${n}`, evSummary);
      return ok({ preview, applied: true, v: n, version: rec.version, pruned: rec.pruned, volunteers: volResult });
    },
  },

  adminSetEventFull: {
    tier: "admin",
    async run({ body, session }) {
      const e = await readEventOne(String(body.id || ""));
      if (!e) return no("No event matches that.");
      if (await volIsLive(e.id)) return no(VOL_MSG.fullSwitch());
      e.full = !!body.full;
      e.fullby = body.full ? session.u : "";
      e.fullat = body.full ? new Date().toISOString() : "";
      await saveEvent(e);
      await hiringEventChanged(e.id);
      return eventsPayload(session);
    },
  },

  /* ---------- MAKE IT STAND OUT, FROM THE CARD ----------
   * 16 September 2026, his instruction: "there should be a click way to have a highlight
   * option instead of going through the editing options". This REVERSES his ruling of the
   * previous evening — "the stand-out control is a row in the edit form, always open, no
   * switch on the card" — and the reversal is his, stated in those words, so the form row
   * stays and this is a second door to the same field rather than a move.
   *
   * A NARROW ACTION, NOT A WHOLE-RECORD SAVE, and that is the point of it. `adminSaveEvent`
   * round-trips every column and takes a `baseRev`; a switch on a card that did that would
   * either refuse whenever somebody else had the event open, or quietly write back the stale
   * copy of eighteen other fields the person pressing it never looked at. This writes one
   * field.
   *
   * THE CAP IS THE SAME CAP, checked by the same function. Three events may stand out at
   * once, and the refusal names the three that are holding the slots — a switch that silently
   * did nothing because a cap was full is the defect that message exists to prevent.
   *
   * THE WORD IS A WORD, and switching it on has to choose one. `word` is honoured when the
   * caller sends one and the card sends the word it was showing before it cleared it, so
   * switching off and straight back on restores what was there instead of overwriting a
   * carefully chosen word with a default. That memory lives in the CARD, for the life of the
   * screen, and is deliberately not a field on the record: a hidden column that only one
   * action writes is a column the form save drops without telling anybody, and a wrong word
   * that comes back from nowhere a week later is worse than typing it again. */
  adminSetEventHighlight: {
    tier: "admin",
    async run({ body, session }) {
      const e = await readEventOne(String(body.id || ""));
      if (!e) return no("No event matches that.");
      const on = !!body.on;
      if (!on) {
        e.highlight = "";
        await saveEvent(e);
        await hiringEventChanged(e.id);
        return eventsPayload(session);
      }
      const word = normaliseHighlight(body.word) || DEFAULT_HIGHLIGHT_WORD;
      const list = await readEvents();
      const cap = highlightCapProblem(list, e.id, word);
      if (cap) {
        return no(fmt("srv:ev:highlight-cap",
          "Unable to Save. {max} events already stand out: {names}. Take the highlight off one of them first.",
          cap));
      }
      e.highlight = word;
      await saveEvent(e);
      await hiringEventChanged(e.id);
      return eventsPayload(session);
    },
  },

  /* HIDE AND UNHIDE — the explicitly named door, added 11 August 2026.
   *
   * There is no adminDeleteEvent on this backend and there is not going to be one. Nicholas's
   * standing rule is hide, never delete, and an event is the case that rule was written for: a
   * pulled event still has to be explainable to whoever already signed up for it, the
   * photograph is dated from its end date, and "why did this vanish" is a question with no
   * answer once the row is gone.
   *
   * What existed instead was `adminWithdrawEvent` — the same operation under a word nobody
   * reaches for — and one accidental delete: an import that omits a row removes it. So this is
   * the name a person looks for, and `adminWithdrawEvent` below now calls the SAME function
   * rather than carrying a second copy of the rule. Both are kept because the live client calls
   * the old name; when the events page is rebuilt it calls this one and the old name goes with
   * the renderer it belongs to.
   *
   * `hidden: false` unhides. One action, both directions, because a door that only shuts is
   * how a state becomes unreachable.
   */
  adminHideEvent: {
    tier: "admin",
    async run({ body, session }) {
      return setEventHidden(String(body.id || ""), body.hidden === undefined ? true : !!body.hidden, session);
    },
  },

  adminWithdrawEvent: {
    tier: "admin",
    async run({ body, session }) {
      /* `restore: true` unhides. The old spelling of the flag, kept for the live client. */
      return setEventHidden(String(body.id || ""), !body.restore, session);
    },
  },

  /* END / CANCEL — the combined option beside Hide (his request of 13 November 2026; the
     email ruling is his of the same day, 17:02 CST). One action, because the director
     presses one control and the event's timing decides which of the two it is; the answer
     names the outcome (`closed`) and, for a cancel, how many emails were queued (`emailed`).
     The tier is Hide's own, and the events grant names it beside adminWithdrawEvent, so the
     people who may use it are exactly the people who can hide an event today. */
  adminEndCancelEvent: {
    tier: "admin",
    async run({ body, session }) {
      return setEventClosed(String(body.id || ""), session);
    },
  },

  adminDuplicateEvent: {
    tier: "admin",
    async run({ body, session }) {
      const src = await readEventOne(String(body.id || ""));
      if (!src) return no("No event matches that.");
      const copy = {
        ...src,
        id: `ev${shortId(10)}`,
        name: `${src.name} (copy)`,
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || "")) ? String(body.date) : src.date,
        full: false, fullby: "", fullat: "",
        /* THE COPY DOES NOT INHERIT THE HIGHLIGHT. Only three events may stand out at once, so
           a copy that took one would spend a slot nobody chose to spend — and duplicating three
           highlighted events would put six on the page without a single refusal, because the
           cap is checked where a highlight is ADDED and this path adds none. The scope IS
           inherited: a copy of a whole-team event is a whole-team event. */
        highlight: "",
        createdBy: session.u, createdAt: new Date().toISOString(),
        editedBy: "", editedAt: "",
      };
      /* The copy inherits the TEAM, because a copy of a craft night is a craft night — and it
         inherits the STORED value rather than re-deriving, so a team a director set by hand on
         the original is what the copy gets. */
      /* A COPY OF A HIDDEN EVENT STAYS HIDDEN (EV-10), so nothing reaches members from a copy before
         a director shows it, and the stamp is the copy's own: who made it, and when. Twin: the Mock's
         adminDuplicateEvent, which made every copy visible until 7 Oct 2026. */
      if (copy.status === "withdrawn") { copy.hiddenBy = session.u; copy.hiddenAt = copy.createdAt; }
      else { delete copy.hiddenBy; delete copy.hiddenAt; }
      /* A COPY OF AN ENDED OR CANCELLED EVENT STARTS OPEN. The copy is a new event a director
         means to run; the original's ending is a fact about the original, and a copy born
         cancelled would email nobody and explain nothing. Its closed stamp is the original's
         and comes off with the state. Twin: the Mock's adminDuplicateEvent. */
      if (copy.status === "cancelled" || copy.status === "ended") {
        copy.status = "published";
        delete copy.closedBy; delete copy.closedAt;
      }
      /* C-5 — A COPY DOES NOT JOIN THE SERIES (audit proposal C-5). The spread above carries
         the pair with everything else, and both are taken back off: a copy is a new,
         standalone event a director re-dates by hand, and membership made by copying one
         member would let a later "hide the whole series" take a one-off nobody meant as
         part of the run. Series membership is made by a repeat run and by nothing else —
         the same rule cleanEvent holds. Twin: the Mock's adminDuplicateEvent. */
      delete copy.series; delete copy.seriesUntil;
      await saveEvent(copy);
      await hiringEventChanged(copy.id);
      /* Its volunteer roles and times come too, placed against the copy's date; its sign-ups do not. */
      await volCopySetup(src, copy, session.u);
      const img = await kvGet(`evimg:${src.id}`, "");
      if (img) await kvSet(`evimg:${copy.id}`, img);
      return eventsPayload(session);
    },
  },

  adminEventPurgeStatus: {
    tier: "admin",
    async run() {
      return ok({
        enabled: PURGE_ENABLED,
        ttlDays: TTL_DAYS,
        /* There is no scheduled job any more and none is needed: the sweep runs on an events
           read, throttled to once every six hours. Reported as installed so the admin pane
           stops printing an instruction about a script editor that no longer exists. */
        triggerInstalled: true,
        lastRun: (await kvGet("event_purge_lastrun", "")) || "",
        lastCount: Number((await kvGet("event_purge_lastcount", 0)) || 0),
      });
    },
  },

/* ===== EVENTS REBUILD, 18 August 2026 ===== */
  /* ADD ONE TYPE. Ruled 14 August 2026: any director may create an event type
     outright, with no approval step. This is NOT a widened
     adminSaveEventTaxonomies — widening that hands every director the power to
     rename, re-colour and hide the whole list, which is not what was decided.
     Append-only, read-modify-write, honouring the 30 cap. */
  adminAddEventType: {
    tier: "admin",
    async run({ body }) {
      const t = body.type || {};
      /* AN ID IS AN ADDRESS, SO IT IS SLUGGED — API-15, 16 September 2026. This stored
         `plain(t.id, 40)`, which is whatever was typed: "Team Social" went into the store with a
         space and a capital, and every one of the eleven ids this file ships is lower-case
         letters and digits with nothing else in it. The Mock has slugged since it was written,
         so the demo minted `teamsocial` and the live site minted `Team Social` for the same
         press. Same expression in both halves now. */
      const id = String(t.id || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 40);
      const label = plain(t.label, 60), team = teamId(t.team) || "";
      if (!id || !label) return no(fmt("srv:ev:type-needs-a-name", "Unable to Create. Give the type a name."));
      const types = await readTypes();
      if (types.some((x) => x.id === id)) return no(fmt("srv:ev:type-already-called", 'There is already a type called "{label}". Pick a different name.', { label }));
      if (types.length >= 30) return no(fmt("srv:ev:type-already-thirty", "Unable to Create. There are already 30 event types. Hide one you no longer use first."));
      types.push({ id, label, tone: "", hidden: false, team });
      await kvSet("event_types", types);
      /* a new type had nothing before it (AD4OCT-9): "from blank to …". The after-value is the
         record as STORED, not the request — the request's id is whatever was typed and the stored
         one is its slug, so the request read as a change of id. */
      return ok({ types, _log: { target: id, prev: { type: { id } }, next: { type: { id, label, team } } } });
    },
  },

  /* ADD ONE ROLE. Same shape, same reasoning, same tier. */
  adminAddEventRole: {
    tier: "admin",
    async run({ body }) {
      const t = body.role || {};
      /* SLUGGED, exactly as adminAddEventType above and as the Mock. See the comment there. */
      const id = String(t.id || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 40);
      const label = plain(t.label, 60);
      if (!id || !label) return no(fmt("srv:ev:role-needs-a-name", "Unable to Create. Give the role a name."));
      const tags = await readTags();
      if (tags.some((x) => x.id === id)) return no(fmt("srv:ev:role-already-called", 'There is already a role called "{label}". Pick a different name.', { label }));
      if (tags.length >= 30) return no(fmt("srv:ev:role-already-thirty", "Unable to Create. There are already 30 event roles. Hide one you no longer use first."));
      tags.push({ id, label, hidden: false });
      await kvSet("event_tags", tags);
      return ok({ tags, _log: { target: id, prev: { role: { id } }, next: { role: { id, label } } } });
    },
  },

  /* SAVE THE ROOMS (EV-14) — the whole list, from Admin › Event Rooms or the wizard's Save Room. Tier admin,
     as adding a role is: a room is something every director picks, not a site setting. Each room trimmed and
     capped, one spelling per room (a second "union south" is the first one again), at most sixty.
     Twin: the Mock's adminSaveEventRooms. */
  adminSaveEventRooms: {
    tier: "admin",
    async run({ body }) {
      if (!Array.isArray(body.rooms)) return no(fmt("srv:ev:rooms-not-a-list", "Unable to Save. No rooms were sent."));
      const seen = new Set(), rooms = [];
      for (const raw of body.rooms) {
        const r = plain(raw, ROOM_CAP);
        if (!r || seen.has(r.toLowerCase())) continue;
        seen.add(r.toLowerCase()); rooms.push(r);
      }
      if (rooms.length > ROOMS_MAX) {
        return no(fmt("srv:ev:rooms-too-many", "Unable to Save. Keep it to {n} rooms. Delete one you no longer use first.", { n: ROOMS_MAX }));
      }
      const was = await readRooms();
      await kvSet("event_rooms", rooms);
      return ok({ rooms, _log: { prev: { rooms: was }, next: { rooms } } });
    },
  },

  /* THE EVENTS SETTINGS (EV-13) — tier super, decision D60: how every member's event cards look is a site setting,
     not a director's preference. A save names only what it changes (netlify/lib/evsettings.mjs says why), and a
     refused one changes nothing. Twin: the Mock's adminSaveEventSettings. */
  adminSaveEventSettings: {
    tier: "super",
    async run({ body }) {
      const was = await readEvSettings();
      const r = mergeEvSettings(was, body.settings);
      if (r.problem) return no(evSettingProblem(r.problem));
      await kvSet("event_settings", r.settings);
      return ok({ settings: r.settings, _log: evSettingsLog(was, r.settings, body.settings) });
    },
  },

  /* WEEKLY MEETINGS — a record type of its own, not an event with a flag: no
     date, six of the seven list chips meaningless on one, and one lead contact
     where an event has a primary contact. Small, whole-list, written by one
     action — the shape a kv row is right for, same argument as the taxonomies. */
  adminSaveWeeklyMeeting: {
    tier: "admin",
    async run({ body }) {
      const w = body.meeting || {};
      const id = plain(w.id, 40) || `wk${shortId(8)}`;
      const list = await readWeekly();
      const rec = {
        id,
        /* EVW-2 — a save never silently reclassifies a meeting. An editor with no kind field
           sends none, and the record keeps the one it already had. */
        kind: WK_KINDS.has(w.kind) ? w.kind : (list.find((x) => x.id === id) || {}).kind || "meeting",
        team: teamId(w.team) || "other",
        dir: plain(w.dir, 80),
        day: plain(w.day, 12),
        start: normaliseTime(w.start) || "",
        end: normaliseTime(w.end) || "",
        where: plain(w.where, 120),
        agendas: plain(w.agendas, 200),
        lead: String(w.lead || "").trim().slice(0, 120),
        leadConfirmed: !!w.leadConfirmed,
      };
      const sent = Object.prototype.hasOwnProperty.call(w, "skip");
      const skipWrong = sent ? skipProblem(w.skip, rec.day, keptSkip((list.find((x) => x.id === id) || {}).skip)) : "";
      rec.skip = sent ? keptSkip(w.skip) : keptSkip((list.find((x) => x.id === id) || {}).skip);
      /* WM-1, points 2 and 3 in their smallest form (his split ruling, 11 November 2026):
         `hidden`, and an optional end date, `until`. Carried like `skip` — a save that does
         not send them keeps what the record holds, so a writer that does not know the fields
         cannot un-hide a meeting or strip its end date. Twin: the Mock in app.js. */
      const priorW = list.find((x) => x.id === id) || {};
      rec.hidden = Object.prototype.hasOwnProperty.call(w, "hidden") ? !!w.hidden : !!priorW.hidden;
      const untilSent = Object.prototype.hasOwnProperty.call(w, "until");
      const untilRaw = untilSent ? String(w.until == null ? "" : w.until).trim() : "";
      const untilWrong = untilSent && untilRaw && !skipDay(untilRaw)
        ? fmt("srv:weekly:until-not-date", 'Unable to Save. "{typed}" is not a date. Write it as 2026-12-11.', { typed: untilRaw.slice(0, 40) }) : "";
      rec.until = untilSent ? (untilWrong ? "" : untilRaw) : (skipDay(priorW.until) ? String(priorW.until) : "");
      /* KEYED, so the copy sheet reaches BOTH halves. API-4, 16 September 2026: the Mock had
         neither refusal at all, so a meeting with no directorate saved in the demo and was
         refused live. */
      if (!rec.dir) return no(fmt("srv:weekly:give-the-meeting-a-directorate", "Unable to Save. Give the meeting a directorate."));
      /* AD2-3 — a meeting's own agenda link is drawn as a link, so it is an https address or nothing. Twin: the Mock. */
      if (rec.agendas && !/^https:\/\/\S+$/i.test(rec.agendas)) return no(fmt("srv:weekly:agenda-https", "Unable to Save. An agenda link must begin with https://."));
      if (skipWrong) return no(skipWrong);
      if (untilWrong) return no(untilWrong);
      const at = list.findIndex((x) => x.id === id);
      if (at >= 0) list[at] = rec; else list.push(rec);
      if (list.length > WK_MAX) return no(fmt("srv:weekly:there-are-already-n-weekly", "Unable to Save. There are already {n} weekly meetings.", { n: WK_MAX }));
      await writeWeekly(list);
      /* S4-BUNDLE / CONNECT-ADMIN F19, 13 November 2026 — THE WEEKLY SAVE POINT WARNS.
         Saving a peer support group is one of the two edits that can strand a person: the
         roster slot is free text, so moving this group an hour later leaves every "M 5:00"
         on the roster pointing at a group that no longer exists, and until now nothing said
         so at the moment it happened — the names waited at the bottom of the Weekly
         Meetings list (EVW-3, still the standing surface). The fresh mismatch rides the
         reply of a PSG save only, and the screen says it as it reloads. A warning, never
         a refusal: the save stands exactly as written. Twin: the Mock in app.js. */
      if (rec.kind === "psg") {
        const { unresolved } = psgStaffing(list, await rosterForGroups());
        if (unresolved.length) return ok({ weekly: list, psgUnresolved: unresolved });
      }
      return ok({ weekly: list });
    },
  },

  adminSaveEventTaxonomies: {
    tier: "super",
    async run({ body }) {
      const events = await readEvents();
      const usedTypes = new Set(events.map((e) => e.type).filter(Boolean));
      const usedTags = new Set(events.flatMap((e) => e.tags || []));

      /* WHICH TEAM A TYPE BELONGS TO, stored on the type from 11 August 2026 (B2) so that a
         type invented next term is coloured by the person who invents it rather than by a
         keyword match on what they happened to call it. It FALLS BACK TO WHAT THE TYPE ALREADY
         HAD — the merge rule netlify/lib/evmark.mjs states in full — so the editor as it stands
         today, which has no field for this and sends none, cannot wipe a choice by saving an
         unrelated change to a label. */
      const wasTypes = await readTypes();
      const priorTeam = (id) => {
        const hit = wasTypes.find((t) => t && String(t.id) === String(id));
        return hit ? teamId(hit.team) : "";
      };
      /* `hue` FALLS BACK THE SAME WAY `team` DOES, and for the same reason the comment above
         gives: an editor that has no field for it and sends none must not be able to wipe a
         choice by saving an unrelated change to a label. An EXPLICIT empty string clears it —
         that is the "no override" option on the select — so the fallback reads `undefined`,
         not falsy. */
      const priorHue = (id) => {
        const hit = wasTypes.find((t) => t && String(t.id) === String(id));
        return hit ? teamId(hit.hue) : "";
      };
      const wasTags = await readTags();
      const priorTagHue = (id) => {
        const hit = (wasTags || []).find((t) => t && String(t.id) === String(id));
        return hit ? teamId(hit.hue) : "";
      };
      const types = (Array.isArray(body.types) ? body.types : []).slice(0, 30).map((t) => ({
        id: plain(t.id, 40), label: plain(t.label, 60), tone: plain(t.tone, 20), hidden: !!t.hidden,
        hue: t.hue === undefined ? priorHue(t.id) : teamId(t.hue),
        team: teamId(t.team) || priorTeam(t.id),
      })).filter((t) => t.id && t.label);
      const tags = (Array.isArray(body.tags) ? body.tags : []).slice(0, 30).map((t) => ({
        id: plain(t.id, 40), label: plain(t.label, 60), hidden: !!t.hidden,
        hue: t.hue === undefined ? priorTagHue(t.id) : teamId(t.hue),
      })).filter((t) => t.id && t.label);

      /* An id in use cannot be dropped — an event referencing a tag that no longer exists
         loses its label silently, and nobody would know which event or which tag. Hiding one
         is the supported way to retire it. */
      const missingType = [...usedTypes].find((id) => !types.some((t) => t.id === id));
      if (missingType) return no(`An event still uses "${missingType}". Hide it instead of removing it.`);
      const missingTag = [...usedTags].find((id) => !tags.some((t) => t.id === id));
      if (missingTag) return no(`An event still uses "${missingTag}". Hide it instead of removing it.`);

      await kvSet("event_types", types);
      await kvSet("event_tags", tags);
      /* the two lists as read above, before the write, for Change History (AD4OCT-9) */
      return ok({ types, tags, _log: { prev: taxLog(wasTypes, wasTags), next: taxLog(types, tags) } });
    },
  },
};
