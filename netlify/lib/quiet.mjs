/* quiet.mjs — CALLS THAT LET THE DATABASE SLEEP. 20 October 2026.
 *
 * His request of 20 October 2026: "Do everything you can to have the database be waked less often", and "Reduce the
 * connect's database waking hours similar to how SPILL currently does it". The database sleeps after five idle minutes
 * and bills at least five minutes every time something wakes it, and three Apps Script timers call this site around the
 * clock: the mail sender every five minutes (tools/apps-script/mail-sender.gs), the newsletter feeder every fifteen
 * (newsletter-import.gs) and the volunteer backup every thirty (volunteer-backup.gs). Almost every call finds nothing to
 * do. A call that would find nothing answers from a few small notes in Netlify Blobs instead — the design Badger SPILL
 * runs (its own netlify/lib/quiet.mjs), rewritten here because that file is SPILL's:
 *
 *   activity          a token that changes after anything that writes: every member's or admin's change, every timer
 *                     call that touched a row, every failure (netlify/functions/api.mjs, after trackWrites).
 *   clean/<op>/<key>  the reply the last database run of that op gave when it found nothing, with the token, the deploy
 *                     and the morning it was taken on. It is good only while all three still match, and never past
 *                     `nextDue`, the moment something queued comes due.
 *   hb/<component>    the check-ins answered here. Every pane that shows "last checked" lays them over its kv note, so
 *                     a timer answered from here is still seen to be running.
 *
 * WHICH CALLS: a route that has a `quiet` function beside its `run` (mailTransport, ingestNewsletter, volBackup,
 * policySyncMappings, policySyncFromDoc, formSyncPush, Badger SPILL's hourly spillAccountFeed,
 * spillResourceExport and spillTrainingEvents, and — 11 December 2026, the residual timer-door audit — the
 * public website's read-only draws publicTeam, publicWallNotes, publicAlumniHistory, publicEvents,
 * publicResourceExport, publicFormDefinitions, publicFormWording and publicLegalDocuments, with both
 * sites' sign-in quote reads). The draws are not timers, but the website asks for some of them on every
 * page draw and the rest at most once a minute per warm instance, so steady visitor traffic there held
 * this database awake the same way a timer would. The function proves the caller's key first — the policy doors against the
 * key's hash seeded in this store, since their key itself lives in the database — and answers null for anything it
 * is not sure of, so a wrong key, an op it does not know or a missing note all go to the database exactly as before.
 * spillAccountFeed is the shape's edge: while its sync is off (netlify/lib/sync-off.mjs) its quiet answers the
 * refusal ahead of the spending ceiling, whose minute count is itself a database upsert; while the sync is on it
 * keeps a note only for a pull that found nobody to hand over, so a changed roster always reads live.
 * Nothing a member or an admin calls has one.
 *
 * It is only ever a shortcut. Without Blobs (the local database, the suites, Blobs failing) every call goes to the
 * database as before. A note is trusted until 09:00 Madison at the latest, so a change made straight in SQL (which
 * leaves the token alone) is picked up the next morning, or sooner at the next change made in the site or the next
 * deploy. One refinement for the timer doors only (14 December 2026, Q-1294, in cleanMark): they share the
 * morning's first live check instead of each paying its own, so a SQL change to a riding timer door's tables
 * can wait past that morning — the public draws keep the hard 09:00 expiry above. ops/suite_quiet.mjs proves
 * each answer and each way a note is spoiled. */

import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";
import { TZ } from "./evtime.mjs";

const STORE = "connect-quiet";
const LOCAL = process.env.BSI_LOCAL_DB === "1";
/* The hour a note stops being trusted, Madison time. */
export const MORNING_HOUR = 9;

/* Suites: useQuiet({ store, now }) puts an in-memory store and a clock in place; useQuiet() takes them away. */
let seam = null;
export function useQuiet(s) { seam = s || null; websiteNotedAt = 0; websiteInDoubt = false; }

const now = () => (seam && seam.now ? seam.now() : Date.now());
const iso = (t) => new Date(t).toISOString();

/* The local database never reaches Blobs, even on a machine that could: a laptop run must not write notes the live
   site would trust. */
function store() {
  if (seam) return seam.store || null;
  if (LOCAL) return null;
  try { return getStore({ name: STORE, consistency: "strong" }); } catch { return null; }
}

/* The store itself, for the one other caller that keeps its small notes here: the rate
   limiter's day counts (netlify/lib/ratelimit.mjs, NC-8). Null exactly when the notes above
   are unavailable — the local database, the suites without a seam, Blobs failing — and
   every caller must treat null as "use the database as before". */
export const quietStore = () => store();

/* Only the key's first part is logged. */
const warn = (what, key, e) => console.error(`quiet ${what} (${String(key).split("/")[0]}):`, e && e.message);

/* undefined: can't tell (no Blobs, or Blobs failed). null: no such note. */
async function read(key) {
  const s = store();
  if (!s) return undefined;
  try { return await s.get(key, { type: "json" }); } catch (e) { warn("read", key, e); return undefined; }
}

async function write(key, value) {
  const s = store();
  if (!s) return false;
  try { await s.setJSON(key, value); return true; } catch (e) { warn("write", key, e); return false; }
}

/* The token notes are checked against: a string, null when nothing was ever marked, undefined when unknown. */
export async function activity() {
  const v = await read("activity");
  if (v === undefined) return undefined;
  return (v && v.token) || null;
}

/* Three tries, because a mark that fails leaves every note trusted until its morning. */
export async function markActivity(why) {
  const s = store();
  if (!s) return;
  for (let i = 0; i < 3; i++) {
    try {
      await s.setJSON("activity", { token: crypto.randomBytes(12).toString("hex"), at: iso(now()), why: String(why || "").slice(0, 60) });
      return;
    } catch (e) {
      if (i === 2) console.error("quiet: activity not marked:", e && e.message);
    }
  }
}

const HOUR_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });

/* The Madison day a moment counts towards, starting at 09:00: 08:59 on the 21st still counts as the 20th. */
export function period(t = now()) {
  const p = {};
  for (const x of HOUR_FMT.formatToParts(new Date(t))) p[x.type] = x.value;
  const day = `${p.year}-${p.month}-${p.day}`;
  if (Number(p.hour) >= MORNING_HOUR) return day;
  return new Date(Date.parse(`${day}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
}

/* The key part is hashed, never stored as given: it can carry an account address. */
const cleanKey = (op, keyId) => `clean/${op}/${crypto.createHash("sha256").update(String(keyId)).digest("hex").slice(0, 32)}`;

/* The period before a Madison period string, by calendar day (the same noon-UTC step period() uses). */
function prevPeriod(cur) {
  return new Date(Date.parse(`${cur}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
}

/* `token` is the activity token read before the run, so a write that landed during the run spoils the note.
   A timer door's live run also leaves the morning note for its period (`morning/<period>`, in cleanMark):
   the record that a timer door has already read the database live this Madison morning, under this token. */
export async function markClean(op, keyId, token, deploy, data = {}) {
  if (token === undefined) return;
  const t = now();
  const per = period(t);
  await write(cleanKey(op, keyId), { ...data, token, deploy: deploy || "", period: per, checkedAt: iso(t) });
  if (MORNING_RIDE.has(op)) await write(`morning/${per}`, { token, at: iso(t) });
}

/* The timer doors' notes, trusted across a deploy (11 December 2026). A note keyed to the deploy id died at
   every publish, so each timer's first firing after a publish went to the database live — five syncs and the
   mail sender waking it in turn, staggered by their cadences, for a reply nothing had changed. The attribution
   that day (the 3 p.m. hour's 0.23 GB-hours) proved the wake was publish verification, not a sync, but the
   deploy key was the standing mechanism that would make the next publish cost the same through the timers
   themselves. A timer reply is machine-consumed and bounded by the other guards — any write spoils the note,
   the Madison morning is shared rather than paid per door (Q-1294, in cleanMark below), and nextDue still
   wakes what comes due — so a deploy that changes a timer door's reply shape is picked up at the next write
   or morning, at most a day later. The
   public website's draws are NOT in this set: a person-facing answer a publish just fixed must show on the
   next draw, so their notes still die with the deploy that took them.
   The two form doors are the exception, and they are in this set. Their noted replies are the stored
   records themselves — the saved wording, the stored form definitions — not an answer a deploy shapes:
   no publish can change what they reply, because their data changes only through a write, and every
   write already spoils the note through the activity token. Deploy-keying them bought nothing and cost
   a live read on the first draw after every publish. The morning boundary still ends their notes, so a
   change made straight in the database is picked up at the next morning at the latest. */
const TRUST_ACROSS_DEPLOY = new Set([
  "mail-check", "nl-check", "nl-has", "vol-pull", "vol-events",
  "pol-mappings", "pol-fromdoc", "form-sync",
  "spill-feed", "spill-resources", "spill-training",
  "pub-form-defs", "pub-form-words",
]);

/* The doors that share the morning check (Q-1294, in cleanMark below and markClean above): the timer
   doors, and only the timer doors. This set is named separately from TRUST_ACROSS_DEPLOY because the
   two trusts are different promises, and keying both on the one set is what broke when the idle-wake
   fix (15 December 2026) added the two form doors (pub-form-defs, pub-form-words) to
   TRUST_ACROSS_DEPLOY: their notes at once rode the morning and their live runs left the morning note,
   so a change made straight in the database to the stored wording or form definitions lost its
   guaranteed live re-read the next morning (the connect-set-24 integration finding). Deploy trust is
   about what a publish can change — a form door's noted reply is the stored record itself, which no
   deploy shapes — while morning trust is about the daily re-read the boundary exists to force, and the
   form doors keep that re-read: their notes die at 09:00 like the other public draws', and only a timer
   door's live run leaves `morning/<period>`. A door joins this set only when its reply is
   machine-consumed and its own morning re-read is the wake the sharing exists to save. */
const MORNING_RIDE = new Set([
  "mail-check", "nl-check", "nl-has", "vol-pull", "vol-events",
  "pol-mappings", "pol-fromdoc", "form-sync",
  "spill-feed", "spill-resources", "spill-training",
]);

/* The note, only while nothing has written since, it is the same morning, and nothing queued has come due —
   and, for the public draws, only under the deploy that took it (TRUST_ACROSS_DEPLOY above). `token` is the
   activity token the caller already read. */
export async function cleanMark(op, keyId, deploy, token) {
  if (token === undefined) return null;
  const mark = await read(cleanKey(op, keyId));
  if (!mark) return null;
  if ((mark.token ?? null) !== token) return null;
  const t = now();
  if (!TRUST_ACROSS_DEPLOY.has(op) && (mark.deploy || "") !== (deploy || "")) return null;
  const cur = period(t);
  if (mark.period !== cur) {
    /* THE SHARED MORNING CHECK (14 December 2026, Q-1294). Every note died at 09:00 Madison, so each timer
       door's first firing after the boundary read the database live on its own cadence — mail at five
       minutes, form sync at ten, the feeder at fifteen, policy at thirty — and a morning could bill up to
       four separate wakes (about 3.3 credits) for the one daily re-check the boundary exists to force.
       A timer door whose note is one period old now rides the morning's first live timer check instead:
       once any timer door has read live this period (its markClean left `morning/<period>` under the
       standing token), the other timer doors answer from their notes and their notes are renewed to the
       current period, so the morning costs the one wake the first door already paid. The guards are
       Q-1285's set, unchanged: any write spoils every note (the token check above, and the morning note
       carries the token it was left under), and `nextDue` below still wakes what comes due. The public
       draws are NOT in this set: their notes still die at 09:00 exactly as before, so a person-facing
       answer is re-read live every morning. Neither are the two form doors, although they sit in
       TRUST_ACROSS_DEPLOY: the ride keys on MORNING_RIDE (above), so their notes die at the boundary
       too and their live runs never leave the morning note. What this gives up, named: a change made straight in SQL to
       one riding door's own tables is no longer guaranteed a live re-read the next morning — it is picked
       up at that door's next write, its next `nextDue`, or a morning when it fires first. */
    if (!MORNING_RIDE.has(op)) return null;
    if (mark.period !== prevPeriod(cur)) return null;
    const morning = await read(`morning/${cur}`);
    if (!morning || (morning.token ?? null) !== token) return null;
    if (mark.nextDue != null && !(t < Number(mark.nextDue))) return null;
    const renewed = { ...mark, period: cur };
    await write(cleanKey(op, keyId), renewed);
    return renewed;
  }
  if (mark.nextDue != null && !(t < Number(mark.nextDue))) return null;
  return mark;
}

/* `pub` is the one word the public Status page may take from a check-in (netlify/actions/health.mjs): "paused" while a
   super admin has paused the component, "problem" while a fault is current, "" otherwise. It is decided where the check-in
   is answered, written beside `details` rather than inside it, and never laid over a kv note by withBeat. */
const PUB = new Set(["paused", "problem", "unverified"]);
export const beat = (component, details, pub) =>
  write(`hb/${component}`, { at: iso(now()), details: details || {}, pub: PUB.has(pub) ? pub : "" });

export async function beatOf(component) {
  return (await read(`hb/${component}`)) || null;
}

/* THE WEBSITE PART'S EVIDENCE, the note hb/website, read by the public Status page. The function answering says nothing
   about whether anybody can sign in, because a sign-in needs the database. So the part reads from what ordinary requests
   found: a note with no word after a statement was answered, a note with the word problem when the database did not
   answer. A call answered from a note or without the database writes neither. The note holds a time and that word,
   never who asked or what for. netlify/functions/api.mjs is the only caller. */
export const WEBSITE_NOTE_EVERY_MIN = 5;
/* The timers go to the database at least once a Madison morning (cleanMark's `period`), so a note this old means they
   have stopped too. Twin: MOCK_HL_WEBSITE_MIN in repo/assets/js/app.js. */
export const WEBSITE_STALE_MIN = 26 * 60;
/* A request still waiting on its statement after this long counts as the database not answering. Well under the
   platform's limit on a function, which ends the request with nothing written. */
const WEBSITE_WAIT_MS = 8000;
export const websiteWaitMs = () => (seam && seam.waitMs) || WEBSITE_WAIT_MS;

let websiteNotedAt = 0, websiteInDoubt = false;

/* At most once per instance per WEBSITE_NOTE_EVERY_MIN, so a busy hour costs a few writes. An instance that saw the
   database fail writes at its next answer, so the problem note does not outlive the fault here. */
export async function noteDatabaseAnswered() {
  const t = now();
  if (!websiteInDoubt && websiteNotedAt && t - websiteNotedAt < WEBSITE_NOTE_EVERY_MIN * 60000) return;
  if (await beat("website", {}, "")) { websiteNotedAt = t; websiteInDoubt = false; }
}

/* Spoils the quiet notes too, so the timers' next turns go to the database and report what they find instead of being
   answered from notes taken while it worked. */
export async function noteDatabaseDown() {
  websiteInDoubt = true;
  await beat("website", {}, "problem");
  await markActivity("database not answering");
}

/* A ROUTE ANSWERED WITHOUT THE DATABASE (`withoutDatabase: true`, netlify/actions/health.mjs › publicStatus) is
   dispatched by netlify/functions/api.mjs ahead of the session, the notice and the spending ceiling, each of which reads
   or counts in the database. Only a public route may say so: anything stricter needs the session read that path skips.
   Called at module load, beside assertTiers, and it throws rather than reports. Returns how many routes say so. */
export function assertWithoutDatabase(routes) {
  const bad = Object.keys(routes).filter((n) => routes[n] && routes[n].withoutDatabase === true && routes[n].tier !== "public");
  if (bad.length) {
    throw new Error("This backend refuses to start because " + bad.join(", ") + " would skip the session read: " +
      "only a public route may be answered without the database.");
  }
  return Object.keys(routes).filter((n) => routes[n] && routes[n].withoutDatabase === true).length;
}

/* How often each timer calls (tools/apps-script/*.gs), in minutes, and how many of its turns may pass
   before its check-in counts as overdue. */
export const EVERY_MIN = Object.freeze({ mail: 5, newsletter: 15, backup: 30 });
export const OVERDUE_TURNS = 3;

/* The notes' clock, as milliseconds: the suites' clock while one is in place. */
export const quietNow = () => now();

/* A reported problem is current while nothing has succeeded since it: no success yet, or a success older than it.
   The rule the Email, newsletter and backup panes already apply (newsletters.mjs › paneSettings); Twin: hlCurrent in
   repo/assets/js/app.js. */
export function problemCurrent(problem, problemAt, okAt) {
  if (!problem || !problemAt) return false;
  return !okAt || new Date(okAt) < new Date(problemAt);
}

/* A kv note with a newer check-in from here laid over it: the beat's details and its time, as `atField`, when the beat
   is newer than the note's own `atField`. */
export function withBeat(row, atField, b) {
  if (!b || !b.at) return row;
  const cur = row && row[atField];
  if (cur && !(new Date(cur) < new Date(b.at))) return row;
  return { ...(row || {}), ...(b.details || {}), [atField]: b.at };
}

/* The earliest of several moments, as milliseconds; null when there are none. */
export function earliest(...moments) {
  let best = null;
  for (const m of moments) {
    if (m == null || m === "") continue;
    const t = m instanceof Date ? m.getTime() : typeof m === "number" ? m : Date.parse(m);
    if (Number.isFinite(t) && (best === null || t < best)) best = t;
  }
  return best;
}
