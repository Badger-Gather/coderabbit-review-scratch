/* evvalid.mjs — WHAT A VALID EVENT IS. One module, three callers.
 *
 * Fifth file on the pattern netlify/lib/evtime.mjs · evmark.mjs · evfile.mjs · evteam.mjs set,
 * and the reason is the one those four keep restating: a rule written twice is a rule that has
 * already diverged, you just have not found out which way yet.
 *
 * THE DEFECT THIS CLOSES (B3, 11 August 2026), and it is worth reading because it is not a
 * missing check — it is two checks that disagreed:
 *
 *   `validateEvent()` in repo/assets/js/app.js required `^https://` on signupUrl, plus start,
 *   end and location. `adminSaveEvent` required NONE of the four. So:
 *
 *     · `No Sign-Up Required` — one of the three sign-up states the card renders, and the one
 *       decision 2 allows for an event you simply turn up to — COULD NOT BE CREATED. The card
 *       draws it when `!e.signupUrl`; the only UI that creates an event refused to save without
 *       one. The state existed in the renderer and was unreachable through the product.
 *     · An API caller could save an event with no location, no times, an end before its start,
 *       and an end date before its date, and the site would publish all four.
 *
 * Reproduced against the running backend before this file was written: the form's answer to an
 * event with an empty sign-up box was "The sign-up link has to start with https://" and the
 * server's answer to the same event was `ok`.
 *
 * THE THREE SIGN-UP STATES, all three now reachable:
 *   1  a link            → `Sign-Ups Open`          signupUrl is an https:// address
 *   2  no link           → `No Sign-Up Required`    signupUrl is empty, and that is legal
 *   3  full              → `Sign-Ups Full`          `full` is true; a fact about the event,
 *                                                   not a property of the link
 *
 * IT RETURNS PROBLEM CODES, NOT SENTENCES — the rule netlify/lib/evfile.mjs states in full.
 * A code and the values it needs; the wording lives at the call site wrapped in fmt(), because
 * that is where the copy tooling looks and where a row number is known. A library that
 * hard-codes a sentence is a sentence nobody can edit.
 *
 * THE MOCK IN repo/assets/js/app.js CARRIES A MIRROR of this file, rule for rule and in the
 * same order — it is not a module and cannot import. Change one, change both. The next front
 * end imports THIS file and deletes its own copy; `validateEvent` in app.js is that copy and is
 * owed for deletion in the same edit.
 */

import { isTime, timeProblem, evInstant, wallTimeSkipped, TZ } from "./evtime.mjs";
import { scopeProblem } from "./evmark.mjs";
import { parseSignupCell } from "./evfile.mjs";

/* THE SHAPE AND THE CALENDAR. This tested the shape alone until 24 August 2026, so
   `2026-02-30` was a legal event date: it stored as written, and evInstant() rolled it to the
   2nd of March — wrong in the calendar file a member downloads, wrong in every sort, and
   invisible on the page, which prints the string back. Caught by the live import rig while
   part 20 was being proved, not by reading.
   Twin: mockIsDate in repo/assets/js/app.js. */
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const isDate = (v) => {
  const m = DATE_RE.exec(String(v == null ? "" : v).trim());
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
};

/* ------------------------------------------------------------------ the series (C-5)
 * A REPEATING DATED EVENT IS ONE THING (audit proposal C-5, approved 13 November 2026).
 * Every event a repeat run creates carries the run's id in `series` and the run's last date
 * in `seriesUntil`, and the events carrying one id ARE the series — there is no second
 * record to disagree with them about what an event says.
 *
 * THE ID'S SHAPE, and it is this module's whole job. The id is minted by the wizard at
 * commit, in the request keys' family: `sr` and then small letters and digits. It is
 * machine-made and never typed, so there is deliberately NO problem code for it — a refusal
 * is an answer to a person, and no person ever types this value. A save carrying anything
 * else in the field is carrying a value nothing else can match, and cleanEvent drops it
 * rather than storing it: the same treatment `icon` gets, for the same reason.
 * Twin: isSeriesIdM in repo/assets/js/app.js. */
export const SERIES_ID_RE = /^sr[a-z0-9]{8,24}$/;
export const isSeriesId = (v) => SERIES_ID_RE.test(String(v == null ? "" : v).trim());

/* WHICH FIELDS MUST BE FILLED IN, and the two lists differ ON PURPOSE — the one deliberate
 * mode in this module, declared here so nobody invents a third.
 *
 *   FORM  a person is describing a whole event. Where it is is part of describing it, and the
 *         form has asked for a location since the feature shipped. The server asked for none of
 *         it, which is half of B3.
 *   FILE  a spreadsheet row is a PARTIAL EDIT of a record that already exists — that rule
 *         predates this file (see EV_COLS in netlify/actions/events.mjs) and a file of ids and
 *         one column has to stay legal. A blank cell in a column the file happens to carry is
 *         how somebody CLEARS a field, so a blank cannot be an error on this path without
 *         making the column unfixable. Name and date are required because the importer has
 *         always required them and a row without them is not an event.
 *
 * Both lists come out of here so the two paths cannot drift apart again quietly. */
export const EV_REQUIRED_FORM = ["name", "date", "location"];
export const EV_REQUIRED_FILE = ["name", "date"];

/* ------------------------------------------------------------------ the sign-up link
 * Empty is a state, not a gap. An address is coerced by parseSignupCell (an =HYPERLINK
 * formula, a bare host, a scheme the browser would not open); what is left for this function
 * is the one thing a parse must not decide — whether the site will publish it.
 *
 * http:// IS REFUSED. It was accepted by the server (parseSignupCell passes `https?`) and
 * refused by the form, which is the same split B3 is about, resolved towards the stricter
 * half: every other outbound link this site stores is required to be https (adminSaveArea says
 * so in its own refusal), and a sign-up link is the one link on the page a member is asked to
 * type their name into. */
export function signupProblem(raw) {
  const parsed = parseSignupCell(raw);
  if (parsed.problem === "label-only") return { code: "signup-label-only", text: parsed.text || String(raw || "") };
  if (parsed.url && !/^https:\/\//i.test(parsed.url)) return { code: "signup-insecure", text: parsed.url };
  return null;
}

/* ------------------------------------------------------------------ type and tags
 * B9 — the invariant was enforced from ONE side only: `adminSaveEventTaxonomies` refuses to
 * DELETE an id an event uses, and nothing ever checked that an event's id EXISTS. So an event
 * could be saved with type "not-a-type", and the taxonomy editor then refused to save at all
 * until somebody found the event and fixed it — a write on one door jamming a different door.
 *
 * MATCHED THE WAY resolveContact() MATCHES A PERSON: walk outward from certain to helpful and
 * stop the moment it would have to guess. The id exactly, the id ignoring case, the label
 * exactly, the label ignoring case — and the CANONICAL ID is what gets stored, so a spreadsheet
 * may say `Training` and the record still says `training`. A cell that matches nothing is
 * refused by name rather than stored, because a type nothing knows about draws no colour, no
 * label and no filter chip, and nobody would ever be told which event did it.
 *
 * A HIDDEN TYPE STILL RESOLVES. Hiding is how a taxonomy is retired without orphaning the
 * events that used it — that is what `hidden` is for and refusing it here would undo it. */
function resolveFromTaxonomy(raw, list) {
  const s = String(raw == null ? "" : raw).trim();
  if (!s) return { id: "", problem: null };
  const items = (list || []).filter((t) => t && t.id);
  const low = s.toLowerCase();
  const byId = items.find((t) => String(t.id) === s)
            || items.find((t) => String(t.id).toLowerCase() === low);
  if (byId) return { id: String(byId.id), problem: null };
  const byLabel = items.find((t) => String(t.label || "").trim() === s)
               || items.find((t) => String(t.label || "").trim().toLowerCase() === low);
  if (byLabel) return { id: String(byLabel.id), problem: null };
  return { id: "", problem: { text: s } };
}

export function resolveType(raw, types) {
  const r = resolveFromTaxonomy(raw, types);
  return r.problem ? { id: "", problem: { code: "type-unknown", text: r.problem.text } } : { id: r.id, problem: null };
}

export function resolveTags(raw, tags) {
  const out = [];
  for (const one of (Array.isArray(raw) ? raw : [])) {
    const r = resolveFromTaxonomy(one, tags);
    if (r.problem) return { ids: [], problem: { code: "tag-unknown", text: r.problem.text } };
    if (r.id && !out.includes(r.id)) out.push(r.id);
  }
  return { ids: out, problem: null };
}

/* ------------------------------------------------------------------ the record
 * ONE PROBLEM AT A TIME, first one wins, because every caller answers with one sentence and a
 * list nobody renders is a list that goes stale.
 *
 * `opts.require`  EV_REQUIRED_FORM or EV_REQUIRED_FILE — never a hand-written array.
 * `opts.fields`   which fields this write is actually touching. The importer passes the columns
 *                 the file carried, so a rule is never applied to a value nobody in this file
 *                 touched; the form passes nothing and every field is judged.
 * `opts.types`    the type taxonomy, as stored.  REQUIRED — see the throw below.
 * `opts.tags`     the tag taxonomy, as stored.   REQUIRED.
 *
 * THE TAXONOMIES ARE NOT OPTIONAL AND FORGETTING THEM THROWS. A check that quietly skips when
 * its reference data is absent is the exact shape of B9 — an invariant enforced from one side —
 * and it would read as a pass on every run. */
/* WHO SEES AN EVENT (EV-14). A member sees an event that is published and whose publish date, if it has
   one, has come — in Central time. The events payload asks this for every member, and the event reward
   asks it so an event nobody can see earns nothing. Twin: mockMemberSees in repo/assets/js/app.js. */
const EV_TODAY_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
export function memberSeesEvent(e, today) {
  const day = today || EV_TODAY_FMT.format(new Date());
  return !!e && e.status === "published" && !(isDate(e.publishAt) && String(e.publishAt) > day);
}

export function eventProblem(rec, opts = {}) {
  const e = rec || {};
  const require = opts.require || EV_REQUIRED_FORM;
  const touches = opts.fields ? (f) => opts.fields.has(f) : () => true;
  const needs = (f) => require.includes(f);
  if (!Array.isArray(opts.types) || !Array.isArray(opts.tags)) {
    throw new Error("evvalid: eventProblem needs the event types and tags to check against");
  }

  if (needs("name") && !String(e.name || "").trim()) return { code: "name-missing" };
  if (needs("date") && !isDate(e.date)) return { code: "date-missing" };
  if (needs("location") && !String(e.location || "").trim()) return { code: "location-missing" };

  /* The shape of a time, from the one function that decides it. A blank is not a problem — an
     event may have no time at all, and the card renders that as All Day. */
  for (const [value, label, field] of [[e.start, "start time", "start"], [e.end, "end time", "end"]]) {
    if (!touches(field)) continue;
    const problem = timeProblem(value, label);
    if (problem) return { code: "time-shape", text: problem };
  }

  if (touches("endDate") && String(e.endDate || "").trim() && !isDate(e.endDate)) {
    return { code: "date-missing" };
  }
  /* A multi-day event ends on a later day than it starts. ISO dates sort as strings, which is
     the whole reason the record stores them that way. */
  if (isDate(e.date) && isDate(e.endDate) && String(e.endDate) < String(e.date)) {
    return { code: "end-date-before-date", text: String(e.endDate) };
  }
  /* A TIME THE CLOCK SKIPS on the spring-forward night is refused by name: stored, it would be one
     hour out in every calendar and export. Checked when the time or its day is part of the write.
     Twin: the same lines in mockEventProblem in repo/assets/js/app.js. */
  for (const [day, value, fields] of [[e.date, e.start, ["start", "date"]],
    [isDate(e.endDate) ? e.endDate : e.date, e.end, ["end", "date", "endDate"]]]) {
    if (fields.some(touches) && isDate(day) && wallTimeSkipped(day, value)) return { code: "time-skipped", text: String(value).trim(), day: String(day) };
  }
  /* END AFTER START, compared as INSTANTS rather than as clock strings, so a two-day event
     whose second day starts earlier in the morning is not refused. Only when both times are
     real: half a pair is an event with one known time, which is legal.
     `<` and not `<=`, matching the rule the form has always applied — a zero-length event is
     odd but it is not the defect this closes, and tightening it here would refuse records the
     site already holds. */
  if (isTime(e.start) && isTime(e.end) && isDate(e.date)) {
    const startAt = evInstant(e.date, e.start);
    const endAt = evInstant(isDate(e.endDate) ? e.endDate : e.date, e.end);
    if (startAt && endAt && endAt < startAt) return { code: "end-before-start" };
  }
  /* A DRAFT WITH A PUBLISH DATE (EV-14, his answer of 7 Oct 2026). Blank means now. A date written any
     other way is refused, and so is one after the event has finished — members would first see an
     event that is already over. Twin: the same two lines in mockEventProblem in repo/assets/js/app.js. */
  if (touches("publishAt") && String(e.publishAt || "").trim()) {
    if (!isDate(e.publishAt)) return { code: "publish-shape" };
    if (isDate(e.date) && String(e.publishAt) > String(isDate(e.endDate) ? e.endDate : e.date)) return { code: "publish-after" };
  }

  if (touches("signupUrl")) {
    const problem = signupProblem(e.signupUrl);
    if (problem) return problem;
  }
  if (touches("scope")) {
    const problem = scopeProblem(e.scope);
    if (problem) return { code: "scope-unknown", text: problem.text };
  }
  if (touches("type")) {
    const problem = resolveType(e.type, opts.types).problem;
    if (problem) return problem;
  }
  if (touches("tags")) {
    const problem = resolveTags(e.tags, opts.tags).problem;
    if (problem) return problem;
  }
  return null;
}

/* ------------------------------------------------------------------ ids, across a whole file
 * F5. `cleanEvent` never set the id, so a row whose id matched nothing got a FRESH one and the
 * id somebody typed was thrown away, and two rows carrying one id produced two records sharing
 * it — which breaks `EV_NOPE[e.id]`, `id="ev-<id>"`, every findIndex, and both counts.
 *
 * IDS ARE MINTED, KEPT, AND NEVER RENUMBERED. A blank id is a new event and gets one. An id
 * that names a record is that record. An id that names nothing, and an id that appears twice,
 * are refused BY NAME — because both are somebody's spreadsheet mistake (a copied row, a
 * hand-typed id) and silently inventing a record is how a file "worked" and left a duplicate
 * nobody could find. */
export function idProblems(rows, knownIds) {
  const seen = new Map();
  for (const r of rows || []) {
    const id = String((r && r.id) || "").trim();
    if (!id) continue;
    if (seen.has(id)) return { code: "duplicate-id", text: id, row: r.__row, first: seen.get(id) };
    seen.set(id, r.__row);
    if (knownIds && !knownIds.has(id)) return { code: "unknown-id", text: id, row: r.__row };
  }
  return null;
}
