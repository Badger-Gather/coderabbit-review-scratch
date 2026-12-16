/* public.mjs — THE PUBLIC WEBSITE'S DOOR INTO THE INTRANET. 20 October 2026.
 *
 * badgersupports.org builds its events page and its resource pages from what a director approves
 * here, so a fact is kept in one place. Asked for by the public website session in
 * Admin/Handoffs/Exchange: PUBLIC-EVENTS-EXPORT-2026-10-20 and the export half of
 * PUBLIC-RESOURCES-AND-WALL-2026-10-20. The lock is netlify/lib/public-service.mjs. Four actions:
 *
 *   publicEvents                server only  the next eight weeks of events of the types a director made public,
 *                                            and the last six weeks' that have ended (`recent`)
 *   publicResourceExport        server only  the resources a director approved for the public site
 *   adminPublicPublication      tier admin   read that approval beside the catalog and the event types
 *   adminSavePublicPublication  tier admin   change it (logged like every admin save)
 *
 * And, spread in from netlify/actions/publicsite.mjs (20 October 2026), the public website's staff sign-in and its
 * forms: publicSsoAuthorize, publicSsoToken, publicSsoStatus, publicFormIngest, publicFormFilePiece, adminPublicSubmissions,
 * adminPublicSubmission, adminPublicFile, adminLinkPublicLetter, adminSetPublicSubmission, adminPublicSitePermissions and
 * adminSetPublicSitePermissions (who may do what on the website; a super admin saves).
 *
 * And the words on the website's forms: formWordRoutes in formwords.mjs, which says who may change them.
 *
 * And the website's legal documents: legalDocRoutes in legaldocs.mjs, published by a super admin only.
 *
 * And the alumni history the website shows: adminAlumniHistory and adminSaveAlumniHistory (super tier only) and
 * publicAlumniHistory (server only); the rules are in the note above alumniGroupsOf below.
 *
 * "Server only" is tier `public` with its own lock, the shape spill.mjs uses. Without
 * PUBLIC_SITE_SERVICE_KEYS set, or with any signature failure, they answer exactly like an unknown action.
 *
 * NOTHING CROSSES UNTIL A DIRECTOR TICKS IT. The approval (`public_site_publication`) starts empty:
 * no resource, no event type, no weekly groups.
 *
 * WHAT CROSSES FOR AN EVENT, AND ONLY THIS: its id, type, name, days and times, the place in the words
 * the event was saved with, and whether it is marked full. Never who it is for, the contact, the tags,
 * the duties, the description, the author, the volunteers or anyone who signed up. A team's own event
 * (scope `team`) never crosses, whatever its type, and nor does an event of a hidden (retired) type
 * while it stays hidden, even if it is ticked. The description stays here because it is written for
 * members and can name a person; the public site shows the name instead.
 * `recent` (PUBLIC-EVENTS-RECENT, 24 October 2026) is chosen by the same rules and projected the same way: the
 * events that ended before today and started no more than six weeks before it, newest first, at most twelve. It is a
 * list of its own because past events added to `events` would push the furthest ones off its sixty.
 * AN ID CROSSES ONLY AS LETTERS, DIGITS, `-` AND `_`, AT MOST 112 (PUBLIC-EVENT-IDS, 24 October 2026). The public
 * site turns it into a file name and a calendar UID. Connect mints `ev` and ten hex digits, but a restored backup
 * keeps the ids it was written with, so an event whose id is anything else is left out of both lists, not renamed.
 * NOTHING ABOUT A SIGN-UP CROSSES, not even whether one exists. Nicholas, 20 October 2026: "no events will
 * need a sign up they will just need to attend, sign ups [are] only for staff members of [Badger Supports]
 * to help staff the event". A sign-up on an event is a member helping to run it, so it is Connect's alone.
 *
 * WHAT CROSSES FOR A WEEKLY PEER SUPPORT GROUP, only when a director ticks them: the day, the times
 * and the room words. Never the team, the lead, whether the lead is confirmed, or the agendas. The
 * day is a number the public site's renderer reads, Sunday 0 to Saturday 6 (getUTCDay), not ISO.
 */

import { sql, asMaintenance } from "../lib/db.mjs";
import { kvGet, kvSet, nickParts, isTestProfile, isSpillUnlisted, spillRolesOf, shownName, portraitUploadOf, portraitDriveUrl, checkImage, PHOTO_MAX_CHARS } from "../lib/store.mjs";
import crypto from "node:crypto";
import { photoUploadOf } from "./spill.mjs";
import { TEAM_GROUPS, publicDisplayOf, publicRoleBasis, effectivePublicDisplay, publicGroupOf, publicOrderOf } from "../lib/team-display.mjs";
import { canonicalJson } from "../lib/spill-service.mjs";
import { verifyPublicCall, publicSigned } from "../lib/public-service.mjs";
import { cleanMark, markClean, quietNow } from "../lib/quiet.mjs";
import { evInstant } from "../lib/evtime.mjs";
import { instanceLive, SETUP_NOT_OPEN } from "../lib/setup.mjs";
import { readEvents } from "../lib/evstore.mjs";
import { memberSeesEvent } from "../lib/evvalid.mjs";
import { normaliseScope } from "../lib/evmark.mjs";
import { TZ } from "../lib/evtime.mjs";
import { UNKNOWN, effectiveCatalog, sha256Hex, DAY_FMT, projectResource, projectTrainingEvent } from "./spill.mjs";
import { readTypes, readWeekly, weeklySkips } from "./events.mjs";
import { publicSiteRoutes } from "./publicsite.mjs";
import { formWordRoutes } from "./formwords.mjs";
import { legalDocRoutes } from "./legaldocs.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { teamPhotoSenderArmed, sendTeamPhotoNote, markTeamPhotoPending, clearTeamPhotoPending, pendingTeamPhotoUsernames } from "../lib/public-refresh.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });

/* THE PUBLIC SITE'S DRAWS, ANSWERED QUIETLY (11 December 2026, the residual
 * timer-door audit). The website asks for the team roster and the alumni
 * history on every page draw, and for events, resources and wall notes at
 * most once a minute per warm instance — and every one of those calls paid
 * dispatch's wording prime, the spending ceiling's minute upsert, a nonce
 * insert and delete, and the draw's own reads, changed or not. Steady
 * visitor traffic on the public site therefore held this database awake
 * inside its five-minute suspend window, the Q-1272 shape one door over.
 * These five read-only draws now leave their whole reply as a quiet note
 * (netlify/lib/quiet.mjs): the signature is proved without spending the
 * nonce, and the same draw again answers from the note at no statement.
 * Any write anywhere in the site spoils the note, so an edit, a removal or
 * an approval still shows on the next draw; a note is never trusted past
 * the next Madison morning, and the events note not past Madison midnight,
 * when its `today` turns. */
const drawQuiet = (op, refresh) => async ({ req, rawBody, deploy, token }) => {
  if (!req || rawBody == null || !publicSigned(req, rawBody)) return null;
  const mark = await cleanMark(op, "all", deploy, token);
  if (!mark || !mark.reply) return null;
  return refresh ? refresh(mark.reply) : mark.reply;
};
const noteDraw = async (quiet, op, reply, nextDue) => {
  if (quiet && quiet.token !== undefined) {
    await markClean(op, "all", quiet.token, quiet.deploy, { reply, ...(nextDue ? { nextDue } : {}) });
  }
};
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */
const MSG = {
  stale: () => fmt("srv:public:stale", "Unable to Save. Somebody else changed the public website list since you opened it. Reload it and make your change again."),
  unknownIds: (ids) => fmt("srv:public:unknown-ids", "Unable to Save. These are not resources in the library: {ids}.", { ids }),
  unknownTypes: (ids) => fmt("srv:public:unknown-types", "Unable to Save. These are not event types: {ids}.", { ids }),
};

const DAYS_AHEAD = 56;
const EVENTS_MAX = 60;
const RECENT_DAYS = 42;
const RECENT_MAX = 12;
const PUBLIC_EVENT_ID = /^[A-Za-z0-9_-]{1,112}$/;
const WEEKDAY = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };

async function publication() {
  const v = (await kvGet("public_site_publication", null)) || {};
  const ids = (x) => (Array.isArray(x) ? x.map(String) : []);
  return {
    approvedIds: ids(v.approvedIds),
    eventTypes: ids(v.eventTypes),
    weeklyGroups: v.weeklyGroups === true,
    version: Number(v.version) || 0,
    updatedAt: v.updatedAt || null,
    updatedBy: v.updatedBy || "",
  };
}

const addDays = (day, n) => {
  const [y, m, d] = String(day).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

export function projectPublicEvent(e) {
  const p = projectTrainingEvent(e);
  return {
    id: p.id, type: String(e.type || ""), title: p.name, short: p.name,
    date: p.date, endDate: p.endDate, start: p.start, end: p.end, startUtc: p.startUtc, endUtc: p.endUtc,
    room: p.location, full: p.full,
  };
}

export function projectPublicWeekly(w) {
  return {
    id: String(w.id || ""), title: String(w.dir || "").slice(0, 160), weekday: WEEKDAY[w.day],
    start: String(w.start || ""), end: String(w.end || ""), room: String(w.where || "").slice(0, 200),
    from: null, until: null, skip: weeklySkips(w),
  };
}

/* ---------------- WHO THE PUBLIC WEBSITE'S TEAM PAGE SHOWS ----------------
   Every active account is shown, with no approval. Being on the page is an admin's call, not the member's
   (his ruling, 12 November 2026, 17:34): the member's old switch that wrote `publicOff` is retired, and the
   flag is now set only by an admin (adminSetPublicOff in netlify/actions/people.mjs) — a person an admin has
   taken off is not shown at all. The typed-in `publicContact` address is retired too; it stays stored, unread. Someone whose only role is Student Supporter is shown only after opting in
   (`publicSupporter`), and someone with another role is shown under that role, the words Student Supporter appearing only
   after opting in. A test account and an account unlisted from SPILL are never shown. Nothing but the fields below leaves. */
const STUDENT_SUPPORTER = /\b(?:badger\s+)?(?:spill\s+)?student\s+supporters?\b/i;
const withoutSupporter = (text) => {
  const raw = String(text || "");
  let stripped = raw.replace(new RegExp(STUDENT_SUPPORTER.source, "ig"), " ");
  if (STUDENT_SUPPORTER.test(raw)) {
    stripped = stripped.replace(/^(?:\s*(?:[,;/&+]|\band\b))+\s*/i, "").replace(/(?:\s*(?:[,;/&+]|\band\b))+\s*$/i, "");
    if (!/[\p{L}\p{N}]/u.test(stripped.replace(/\band\b/gi, ""))) return "";
  }
  return stripped.replace(/\s*[,;/&]\s*(?=[,;/&]|$)/g, "").replace(/^\s*[,;/&]\s*/, "").replace(/\s+/g, " ").trim();
};
const TEAM_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const teamId = (row) => "p" + crypto.createHash("sha256").update(`bss.team/1:${row.subject || row.username}`).digest("hex").slice(0, 24);
const slugOf = (name) => String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
/* WHETHER THE MEMBER'S OWN CONNECT ADDRESS IS SHOWN BESIDE THEIR PROFILE — the member's one choice about
   the public page, and it is ON by default (his ruling, 12 November 2026, 17:34: "the only decision they get
   to make is whether or not their email stays on, it is always on by default"). The address itself is never
   a choice: it is the account's sign-in address (`username`, the Wisc address the roster holds), so no other
   address can be entered or shown. The stored answer is `publicEmail` in the profile, written by
   saveMyPublicProfile; only an explicit off hides the address. The retired typed-in `publicContact` is
   never read and never deleted. */
export function publicEmailShown(row) {
  const prof = (row && row.profile) || {};
  return prof.publicEmail !== false;
}
/* One person's public answer without the slug and the photo, or null when they are not shown. */
export function teamEntry(row) {
  const prof = (row && row.profile) || {};
  if (!row || row.active === false || isTestProfile(prof) || isSpillUnlisted(prof) || prof.publicOff === true) return null;
  const name = shownName(row.name || "");
  const opted = prof.publicSupporter === true;
  const title0 = String(prof.internalTitle || "").trim(), level0 = String(prof.roleLevel || "").trim();
  const roles = spillRolesOf(prof), otherRoles = roles.filter((r) => !STUDENT_SUPPORTER.test(r));
  const holds = roles.length !== otherRoles.length || STUDENT_SUPPORTER.test(title0) || STUDENT_SUPPORTER.test(level0);
  const otherTitle = withoutSupporter(title0), otherLevel = STUDENT_SUPPORTER.test(level0) ? "" : level0;
  const hasOther = !!otherTitle || otherRoles.length > 0 || (!!otherLevel && !/^volunteer$/i.test(otherLevel));
  if (holds && !hasOther && !opted) return null;
  const memberType = opted ? String(prof.memberType || "").trim() : withoutSupporter(prof.memberType);
  const role = (opted ? level0 : otherLevel) || memberType || "";
  const display = effectivePublicDisplay(prof), group = publicGroupOf(prof);
  const displayTitle = opted ? display.title : withoutSupporter(display.title);
  const title = displayTitle || (opted ? title0 : otherTitle) || otherRoles[0] || "";
  const paragraphs = String(prof.bio || "").split(/\n\s*\n/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
  return { id: teamId(row), published: true, ...(name ? { name } : {}), ...(prof.pronouns ? { pronouns: String(prof.pronouns) } : {}),
           ...(prof.expectedGrad ? { classYear: String(prof.expectedGrad) } : {}), ...(title ? { title } : {}), ...(role ? { role } : {}), group, order: publicOrderOf(prof, group), bio: paragraphs,
           ...(publicEmailShown(row) ? { contact: String(row.username) } : {}) };
}
/* THE ADDRESS A PUBLIC PHOTO IS READ FROM, GET /p/<id>. Only a photo the member uploaded, only while they are shown. Nothing
   about the caller is read or kept. The ids are held a minute in this instance so a guessed id does not wake the database,
   and a served photo is held five minutes (Nicholas, 11 December 2026) so a repeat fetch asks the database nothing; a
   person unlisted inside that window stops answering when the hold lapses, at most five minutes later. */
const TEAM_PHOTO_PATH = /^\/p\/(p[0-9a-f]{24})$/;
const TEAM_PHOTO_HOLD_MS = 5 * 60 * 1000;
const teamPhotoHold = new Map();
/* Suites: age the held photos, so the five-minute window can be proved without waiting it out. */
export function useTeamPhotoHold(ageMs) {
  for (const held of teamPhotoHold.values()) held.at -= ageMs;
}
/* A photo write that lands in this instance ends its hold at once; the five minutes bound only
   a write another instance took. Called from the note every photo write already sends. */
function clearTeamPhotoHold(username) {
  for (const [id, held] of teamPhotoHold) if (held.username === username) teamPhotoHold.delete(id);
}
/* Read only requested photo pairs, in bounded batches. Project each batch before reading the next
   so a team export retains hashes rather than every large image. Nothing survives the request. */
async function publicPortraits(usernames, project = value => value) {
  const names = [...new Set(usernames)], result = new Map();
  for (let start = 0; start < names.length; start += 16) {
    const batch = names.slice(start, start + 16);
    const keys = batch.flatMap(username => [`photo:${username}`, `portrait:${username}`]);
    const rows = await sql`SELECT key, value FROM kv WHERE key IN (SELECT jsonb_array_elements_text(${JSON.stringify(keys)}::jsonb))`;
    const values = new Map(rows.map(row => [row.key, row.value]));
    for (const username of batch) {
      const thumbnail = values.get(`photo:${username}`), portrait = values.get(`portrait:${username}`);
      result.set(username, project(portraitUploadOf(portrait) || photoUploadOf(thumbnail) || portraitDriveUrl(thumbnail)));
    }
  }
  return result;
}
async function publicPortrait(username) {
  return (await publicPortraits([username])).get(username) || "";
}
/* ---------------- TELLING THE WEBSITE A TEAM PHOTO CHANGED ----------------
   The public website keeps its own copy of each shown photo and refreshes a copy when it is
   told (netlify/lib/public-refresh.mjs is the sender). The note is computed from the person's
   state AS IT STANDS NOW — never from what a caller remembers changing — so a retry after
   several more changes sends only the newest version, and a person no longer shown, or shown
   with no uploaded photo, is always told as gone. A note is a courtesy beside a write that has
   already succeeded: it never throws into the caller, and a failed send leaves a marker the
   next roster read retries (drainTeamPhotoNotes below). */
export async function teamPhotoNoteFor(username) {
  const row = (await sql`SELECT username, subject, name, active, profile FROM people WHERE username = ${username}`)[0];
  if (!row) return null;
  const entry = teamEntry(row);
  if (!entry) return { id: teamId(row), gone: true };
  const upload = await publicPortrait(username);
  if (!upload) return { id: entry.id, gone: true };
  return { id: entry.id, v: sha256Hex(upload).slice(0, 32) };
}
export async function noteTeamPhoto(username) {
  clearTeamPhotoHold(username);
  try {
    if (!teamPhotoSenderArmed()) return;
    const note = await teamPhotoNoteFor(username);
    if (!note) { await clearTeamPhotoPending(username); return; }
    if (await sendTeamPhotoNote(note)) await clearTeamPhotoPending(username);
    else await markTeamPhotoPending(username);
  } catch { /* the write that caused the note already succeeded; the website's freshness window bounds the rest */ }
}
/* For a person whose row is already gone (an account merge deletes the absorbed row): the
   same gone note, sent directly — there is no row left to recompute a retry from, so nothing
   is marked. */
export async function noteTeamPhotoGone(row) {
  if (row) teamPhotoHold.delete(teamId(row));
  try {
    if (!row || !teamPhotoSenderArmed()) return;
    await sendTeamPhotoNote({ id: teamId(row), gone: true });
  } catch { /* as above */ }
}
/* The retry ride: called from the roster read the website already makes, once its signature
   has checked out. Bounded, silent, and recomputed per person, so a marker whose person has
   since been deleted simply clears. */
export async function drainTeamPhotoNotes() {
  try {
    if (!teamPhotoSenderArmed()) return;
    for (const username of await pendingTeamPhotoUsernames(25)) {
      const note = await teamPhotoNoteFor(username);
      if (!note || await sendTeamPhotoNote(note)) await clearTeamPhotoPending(username);
    }
  } catch { /* a failed drain retries on the next roster read */ }
}
let teamIds = null;
export async function teamPhoto(pathname, method) {
  const m = TEAM_PHOTO_PATH.exec(String(pathname || ""));
  const none = () => new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
  const serve = (bytes, type) => new Response(method === "HEAD" ? null : bytes, { status: 200, headers: { "content-type": type, "cache-control": "public, max-age=300, must-revalidate", "x-content-type-options": "nosniff" } });
  if (!m) return none();
  const held = teamPhotoHold.get(m[1]);
  if (held) {
    if (Date.now() - held.at < TEAM_PHOTO_HOLD_MS) return serve(held.bytes, held.type);
    teamPhotoHold.delete(m[1]);
  }
  if (!teamIds || Date.now() - teamIds.at > 60000) {
    const rows = await sql`SELECT username, subject FROM people WHERE active = TRUE`;
    teamIds = { at: Date.now(), by: new Map(rows.map((r) => [teamId(r), r.username])) };
  }
  const username = teamIds.by.get(m[1]);
  if (!username) return none();
  const row = (await sql`SELECT username, subject, name, active, profile FROM people WHERE username = ${username}`)[0];
  if (!row || !teamEntry(row)) return none();
  const upload = await publicPortrait(username);
  if (!upload) return none();
  let bytes, type;
  if (upload.startsWith("https:")) {
    try {
      const response = await fetch(upload, { method: method === "HEAD" ? "HEAD" : "GET", redirect: "error", signal: AbortSignal.timeout(10000), headers: { accept: "image/jpeg,image/png,image/webp" } });
      type = String(response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (response.status !== 200 || !["image/jpeg", "image/png", "image/webp"].includes(type) || Number(response.headers.get("content-length") || 0) > 1500000) { if (response.body) await response.body.cancel(); return none(); }
      if (method !== "HEAD") {
        const reader = response.body?.getReader(); if (!reader) return none();
        const parts = []; let length = 0;
        for (;;) { const part = await reader.read(); if (part.done) break; length += part.value.length;
          if (length > 1500000) { await reader.cancel(); return none(); } parts.push(part.value); }
        if (!length) return none();
        bytes = Buffer.concat(parts.map((part) => Buffer.from(part)), length);
      }
    } catch { return none(); }
  } else {
    const comma = upload.indexOf(","); bytes = Buffer.from(upload.slice(comma + 1), "base64"); type = upload.slice(5, upload.indexOf(";"));
  }
  if (bytes) {
    if (teamPhotoHold.size > 128) teamPhotoHold.clear();
    teamPhotoHold.set(m[1], { at: Date.now(), bytes, type, username });
  }
  return serve(bytes, type);
}

const TEAM_SETTINGS_KEY = "public_profile_settings";
const TEAM_FIELDS = [
  { id: "name", label: "Name", editKind: "director" },
  { id: "title", label: "Title", editKind: "director" },
  { id: "role", label: "Role", editKind: "director" },
  { id: "pronouns", label: "Pronouns", editKind: "director" },
  { id: "classYear", label: "Graduation Year", editKind: "director" },
  { id: "bio", label: "Biography", editKind: "bio" },
  { id: "photo", label: "Uploaded Photo", editKind: "photo" },
];
function teamSettingsOf(value) {
  const v = value || {};
  return { required: TEAM_FIELDS.filter((f) => Array.isArray(v.required) && v.required.includes(f.id)).map((f) => f.id),
    version: Number(v.version) || 0 };
}
function teamCompletion(row, settings, upload) {
  const entry = teamEntry(row);
  return { eligible: !!entry, missing: entry ? settings.required.filter((id) =>
    id === "photo" ? !upload : id === "bio" ? !entry.bio.length : !String(entry[id] || "").trim()) : [] };
}

/* ONE READ OF MANY PEOPLE'S COMPLETION, for the reminder sweep in netlify/actions/reminders.mjs: the same
   settings, the same rule (teamCompletion), portraits read in batches the way the team export reads them.
   Answers a Map by username of { eligible, missing, fields } — fields so the caller names a missing detail by
   the same label this file answers with. A username with no row is absent from the map. */
export async function profileCompletionMap(usernames) {
  const settings = teamSettingsOf(await kvGet(TEAM_SETTINGS_KEY, null));
  const names = [...new Set((usernames || []).map((u) => String(u || "")).filter(Boolean))];
  const out = new Map();
  if (!names.length) return out;
  const rows = await sql`SELECT username, subject, name, active, profile FROM people WHERE username = ANY(${names})`;
  const portraits = await publicPortraits(rows.map((r) => r.username));
  for (const row of rows) out.set(row.username, { ...teamCompletion(row, settings, portraits.get(row.username) || ""), fields: TEAM_FIELDS });
  return out;
}

/* ---------------- THE ALUMNI HISTORY THE PUBLIC WEBSITE SHOWS ----------------
   One record in the website's shape `bss.alumni-history/1`, edited by a super admin only; nobody else, and no tickable
   permission opens it. The current record is kv `public_alumni_history`. Every save also inserts the whole record as kv
   `ver:alumni-history:<number>`, never rewritten; backup and restore skip `ver:`, so a restore cannot rewind the
   numbering and a number is never taken twice. A save names the revision it was made against and is refused, with the
   current record, when that is not the current one. Ids are minted by the screen and kept; never derived from a name.
   THE RULES ARE THE WEBSITE'S OWN (its publicHistory validator): each id letters, digits, `-` or `_`, at most 80, unique
   among groups and among people; organization BSS or BSN; heading at most 100, name at most 200, years at most 100,
   each title at most 200 and at most 20 titles; no text blank, none holding `<`, `>`, `@`, http(s):// or www.; years
   holding at least one four-digit year; no year after asOf's in years, a title or a heading. asOf is the Madison date
   of the save. A record this refuses is one the website would refuse, so the website never receives one it cannot
   show. The Mock in repo/assets/js/app.js holds the same rules and words; ops/suite_alumni.mjs compares them. */
export const ALUMNI_SCHEMA = "bss.alumni-history/1";
const ALUMNI_KEY = "public_alumni_history";
const ALUMNI_VER = "ver:alumni-history:";
const ALUMNI_ID = /^[A-Za-z0-9_-]{1,80}$/;
const ALUMNI_ORGS = ["BSS", "BSN"];
const ALUMNI_MAX_GROUPS = 100, ALUMNI_MAX_PEOPLE = 3000;
const alumniWords = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max && !/[<>@]|https?:\/\/|www\./i.test(v);
const alumniYears = (v) => [...String(v).matchAll(/\b(?:19|20)\d{2}\b/g)].map((m) => Number(m[0]));
/* The groups as the website will show them, or `{ at }` naming the first group or person it would refuse. */
export function alumniGroupsOf(groups, asOf) {
  const year = Number(String(asOf).slice(0, 4)), gIds = new Set(), pIds = new Set();
  const future = (v) => alumniYears(v).some((y) => y > year);
  if (!Array.isArray(groups) || groups.length > ALUMNI_MAX_GROUPS) return { at: "the list" };
  let total = 0;
  const out = [];
  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi], at = `group ${gi + 1}`;
    if (!g || typeof g !== "object" || typeof g.id !== "string" || !ALUMNI_ID.test(g.id) || gIds.has(g.id) || !ALUMNI_ORGS.includes(g.organization) ||
        !alumniWords(g.heading, 100) || future(g.heading) || !Array.isArray(g.people)) return { at };
    gIds.add(g.id);
    const people = [];
    for (let pi = 0; pi < g.people.length; pi++) {
      const p = g.people[pi], pat = `group ${gi + 1}, person ${pi + 1}`;
      if (!p || typeof p !== "object" || typeof p.id !== "string" || !ALUMNI_ID.test(p.id) || pIds.has(p.id) || !alumniWords(p.name, 200) ||
          !alumniWords(p.years, 100) || !Array.isArray(p.titles) || p.titles.length > 20 || p.titles.some((t) => !alumniWords(t, 200))) return { at: pat };
      const ys = alumniYears(p.years);
      if (!ys.length || ys.some((y) => y > year) || p.titles.some(future)) return { at: pat };
      pIds.add(p.id);
      people.push({ id: p.id, name: p.name.trim(), years: p.years.trim(), titles: [...new Set(p.titles.map((t) => t.trim()))] });
    }
    total += people.length;
    if (total > ALUMNI_MAX_PEOPLE) return { at };
    out.push({ id: g.id, heading: g.heading.trim(), organization: g.organization, people });
  }
  return { groups: out };
}
const alumniPeople = (r) => (r && Array.isArray(r.groups) ? r.groups.reduce((n, g) => n + g.people.length, 0) : 0);
const alumniSummary = (r) => ({ version: r.version, revision: r.revision, asOf: r.asOf, savedAt: r.savedAt, savedBy: r.savedBy, groups: r.groups.length, people: alumniPeople(r) });
async function alumniVersions() {
  return (await sql`SELECT value FROM kv WHERE key LIKE ${ALUMNI_VER + "%"}`).map((row) => row.value)
    .filter((v) => v && Number.isInteger(v.version)).sort((a, b) => b.version - a.version);
}
async function alumniState() {
  const current = await kvGet(ALUMNI_KEY, null), versions = await alumniVersions();
  return { record: current, revision: (current && current.revision) || "", version: (current && current.version) || 0,
    versions: versions.slice(0, 50).map(alumniSummary) };
}
const ALUMNI_STALE = () => fmt("srv:alumni:stale", "Unable to Save Alumni. Somebody else changed it. The current list is shown; make your change again.");

export const publicRoutes = {
  /* The alumni record for its editor: the current record, its revision, and the versions newest first. `version` asks
     for that version's whole record as `earlier` as well. */
  adminAlumniHistory: {
    tier: "super",
    async run({ body }) {
      const state = await alumniState();
      if (body.version === undefined) return ok(state);
      const n = Number(body.version), earlier = Number.isInteger(n) && n > 0 ? await kvGet(ALUMNI_VER + String(n).padStart(6, "0"), null) : null;
      if (!earlier) return no(fmt("srv:alumni:no-version", "Unable to Open That Version. It is not in the alumni history."), state);
      return ok({ ...state, earlier });
    },
  },
  adminSaveAlumniHistory: {
    tier: "super",
    async run({ body, session }) {
      const was = await kvGet(ALUMNI_KEY, null);
      if (typeof body.expectedRevision !== "string" || body.expectedRevision !== ((was && was.revision) || "")) return no(ALUMNI_STALE(), await alumniState());
      const asOf = DAY_FMT.format(new Date());
      const checked = alumniGroupsOf(body.groups, asOf);
      if (!checked.groups) return no(fmt("srv:alumni:invalid", "Unable to Save Alumni. Check {at}: every name, years and title needs words, no link and no < > or @, the years a four-digit year, and no year after {year}.",
        { at: checked.at, year: asOf.slice(0, 4) }), { at: checked.at });
      /* CF-26 — a re-save of what already stands writes nothing and mints no version: the answer
         carries the current state and says so, the roster import's `nochange` shape. */
      if (was && JSON.stringify(was.groups || []) === JSON.stringify(checked.groups)) {
        return ok({ ...(await alumniState()), nochange: true,
          _log: { summary: fmt("srv:alumni:nochange", "Alumni history re-saved unchanged; nothing was written."), target: ALUMNI_KEY } });
      }
      const version = Math.max((was && was.version) || 0, ...(await alumniVersions()).map((v) => v.version), 0) + 1;
      const record = { schema: ALUMNI_SCHEMA, approved: true, asOf, revision: `v${version}-${crypto.randomBytes(6).toString("hex")}`, groups: checked.groups,
        version, savedAt: new Date().toISOString(), savedBy: session.u };
      const verKey = ALUMNI_VER + String(version).padStart(6, "0");
      let wrote = [];
      try {
        wrote = await sql`
          WITH changed AS (INSERT INTO kv (key, value, updated_at) SELECT ${ALUMNI_KEY}, ${JSON.stringify(record)}::jsonb, NOW()
              WHERE NOT EXISTS (SELECT 1 FROM kv WHERE key = ${verKey})
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
              WHERE kv.value IS NOT DISTINCT FROM ${was === null ? null : JSON.stringify(was)}::jsonb RETURNING key),
          kept AS (INSERT INTO kv (key, value, updated_at) SELECT ${verKey}, ${JSON.stringify(record)}::jsonb, NOW() FROM changed RETURNING key)
          SELECT key FROM changed`;
      } catch (e) {
        /* CF-10 — a database fault is not a colleague's edit: log it and say so plainly, reserving
           the stale message for the write that matched no row because the record actually moved. */
        console.error("adminSaveAlumniHistory: the alumni write failed:", e && e.message);
        return no(fmt("srv:alumni:failed", "Unable to Save Alumni. Something went wrong on the server; your change has not been saved. Try again in a moment."), await alumniState());
      }
      if (!wrote.length) return no(ALUMNI_STALE(), await alumniState());
      return ok({ ...(await alumniState()), _log: { summary: fmt("srv:alumni:saved", "Alumni history saved as version {n}.", { n: version }), target: ALUMNI_KEY,
        prev: was ? { version: was.version, revision: was.revision, people: alumniPeople(was) } : null, next: { version, revision: record.revision, people: alumniPeople(record) } } });
    },
  },
  /* ---------- publicAlumniHistory · tier `public`, behind the website's signature ----------
     The current alumni record in the website's shape `bss.alumni-history/1` and nothing else: not who saved it, when, or
     its version number. Before the first save, `{ schema, groups: [] }`, the website's own empty history. */
  publicAlumniHistory: {
    tier: "public",
    quiet: drawQuiet("pub-alumni"),
    async run({ req, rawBody, quiet }) {
      if (!(await verifyPublicCall(req, rawBody))) return UNKNOWN();
      const r = await kvGet(ALUMNI_KEY, null);
      const reply = !r ? { ok: true, schema: ALUMNI_SCHEMA, groups: [] }
        : { ok: true, schema: ALUMNI_SCHEMA, approved: true, asOf: r.asOf, revision: r.revision, groups: r.groups };
      await noteDraw(quiet, "pub-alumni", reply);
      return reply;
    },
  },
  adminPublicTeamDisplay: {
    tier: "super",
    async run() {
      const rows = await sql`SELECT username, subject, name, active, profile FROM people WHERE active = TRUE`;
      const people = (await Promise.all(rows.map(async (row) => {
        const entry = teamEntry(row);
        if (!entry) return null;
        const source = { ...row.profile }; delete source.publicDisplay;
        const upload = await publicPortrait(row.username);
        return { id: entry.id, slug: TEAM_SLUG.test(String(row.profile.publicSlug || "")) ? row.profile.publicSlug : "", name: entry.name || "", title: entry.title || "", group: entry.group, order: entry.order, photoVersion: upload ? sha256Hex(upload).slice(0, 32) : "",
          sourceTitle: String(source.internalTitle || ""), sourceGroup: publicGroupOf(source), sourceRoleVersion: sha256Hex(publicRoleBasis(row.profile)).slice(0, 32), stale: !!row.profile.publicDisplay && row.profile.publicDisplay.sourceRole !== publicRoleBasis(row.profile), display: publicDisplayOf(row.profile.publicDisplay) };
      }))).filter(Boolean).sort((a, b) => TEAM_GROUPS.indexOf(a.group) - TEAM_GROUPS.indexOf(b.group) || a.order - b.order || a.name.localeCompare(b.name));
      return ok({ people, groups: TEAM_GROUPS });
    },
  },
  adminSavePublicTeamDisplay: {
    tier: "super",
    async run({ body }) {
      const d = body.display;
      if (!d || typeof d !== "object" || Array.isArray(d) || typeof d.title !== "string" || d.title.length > 160 ||
          (d.group !== "" && !TEAM_GROUPS.includes(d.group)) ||
          (d.order !== null && (!Number.isInteger(d.order) || d.order < 0 || d.order > 99999))) {
        return no(fmt("srv:team:display-invalid", "Unable to Save Team Display. Use a listed group and a whole-number order from 0 to 99999."));
      }
      const photo = body.photo;
      if (photo && (!photo.dataUrl || checkImage(photo.dataUrl, PHOTO_MAX_CHARS) || !portraitUploadOf(photo.dataUrl) || !portraitUploadOf(photo.portrait))) {
        return no(fmt("srv:team:photo-invalid", "Unable to Save Photo. Choose a valid cropped portrait and thumbnail."));
      }
      const rows = await sql`SELECT username, subject, name, active, profile FROM people WHERE active = TRUE`;
      const row = rows.find((r) => teamId(r) === body.id), entry = row && teamEntry(row);
      if (!entry || String(body.expectedName) !== String(entry.name || "")) return no(fmt("srv:team:display-person", "Unable to Save Team Display. This profile changed. Reload the list and try again."));
      if (body.expectedRoleVersion !== sha256Hex(publicRoleBasis(row.profile)).slice(0, 32)) return no(fmt("srv:team:display-role", "Unable to Save Team Display. This person's role changed. Reload the team and review it first."));
      const previous = publicDisplayOf(row.profile.publicDisplay);
      if (body.expectedVersion !== previous.version) return no(fmt("srv:team:display-stale", "Unable to Save Team Display. Somebody else changed it. Reload the list and try again."));
      let thumbBefore = null, portraitBefore = null;
      if (photo) {
        [thumbBefore, portraitBefore] = await Promise.all([kvGet(`photo:${row.username}`, null), kvGet(`portrait:${row.username}`, null)]);
        const upload = portraitUploadOf(portraitBefore) || photoUploadOf(thumbBefore) || portraitDriveUrl(thumbBefore), version = upload ? sha256Hex(upload).slice(0, 32) : "";
        if (body.expectedPhotoVersion !== version) return no(fmt("srv:team:photo-stale", "Unable to Save Photo. This person's photo changed. Reload the team and review the new photo first."));
      }
      const display = { ...publicDisplayOf(d), version: previous.version + 1 };
      const next = { ...row.profile, publicDisplay: { ...display, sourceRole: publicRoleBasis(row.profile) } };
      const wrote = photo ? await sql`
        WITH changed AS (UPDATE people SET profile = ${JSON.stringify(next)}::jsonb, updated_at = NOW()
          WHERE username = ${row.username} AND active = TRUE AND name = ${row.name} AND profile IS NOT DISTINCT FROM ${JSON.stringify(row.profile)}::jsonb
          AND (SELECT value FROM kv WHERE key = ${`photo:${row.username}`}) IS NOT DISTINCT FROM ${thumbBefore === null ? null : JSON.stringify(thumbBefore)}::jsonb
          AND (SELECT value FROM kv WHERE key = ${`portrait:${row.username}`}) IS NOT DISTINCT FROM ${portraitBefore === null ? null : JSON.stringify(portraitBefore)}::jsonb RETURNING username),
        thumb AS (INSERT INTO kv (key, value, updated_at) SELECT ${`photo:${row.username}`}, ${JSON.stringify(photo.dataUrl)}::jsonb, NOW() FROM changed
          ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()),
        portrait AS (INSERT INTO kv (key, value, updated_at) SELECT ${`portrait:${row.username}`}, ${JSON.stringify(photo.portrait)}::jsonb, NOW() FROM changed
          ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()) SELECT username FROM changed` : await sql`
        UPDATE people SET profile = ${JSON.stringify(next)}::jsonb, updated_at = NOW()
          WHERE username = ${row.username} AND active = TRUE AND name = ${row.name} AND profile IS NOT DISTINCT FROM ${JSON.stringify(row.profile)}::jsonb RETURNING username`;
      if (!wrote.length) return no(fmt("srv:team:display-stale", "Unable to Save Team Display. Somebody else changed it. Reload the list and try again."));
      if (photo) await noteTeamPhoto(row.username);
      return ok({ display, photoUpdated: !!photo, _log: { summary: fmt("srv:team:display-saved", "Public team presentation changed."),
        target: row.username, prev: previous, next: display } });
    },
  },
  publicProfileCompletion: {
    tier: "user",
    async run({ session }) {
      const settings = teamSettingsOf(await kvGet(TEAM_SETTINGS_KEY, null));
      const row = (await sql`SELECT username, name, active, profile FROM people WHERE username = ${session.u}`)[0];
      const upload = await publicPortrait(session.u);
      return ok({ settings, fields: TEAM_FIELDS, ...teamCompletion(row, settings, upload) });
    },
  },
  adminSavePublicProfileSettings: {
    tier: "super",
    async run({ body }) {
      if (!Array.isArray(body.required) || body.required.length > TEAM_FIELDS.length ||
          body.required.some((id) => !TEAM_FIELDS.some((f) => f.id === id))) {
        return no(fmt("srv:team:fields", "Choose only the listed public-profile fields."));
      }
      const was = await kvGet(TEAM_SETTINGS_KEY, null), current = teamSettingsOf(was);
      if (Number(body.expectedVersion) !== current.version) return no(fmt("srv:team:stale", "Unable to Save. These requirements changed. Reload the page and try again."));
      const next = { required: TEAM_FIELDS.filter((f) => body.required.includes(f.id)).map((f) => f.id), version: current.version + 1 };
      const wrote = await sql`
        INSERT INTO kv (key, value, updated_at) VALUES (${TEAM_SETTINGS_KEY}, ${JSON.stringify(next)}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
          WHERE kv.value IS NOT DISTINCT FROM ${JSON.stringify(was)}::jsonb
        RETURNING key`;
      if (!wrote.length) return no(fmt("srv:team:stale", "Unable to Save. These requirements changed. Reload the page and try again."));
      return ok({ settings: next, _log: { summary: fmt("srv:team:settings", "Public profile completion requirements changed."),
        target: TEAM_SETTINGS_KEY, prev: current, next } });
    },
  },
  /* ---------- publicTeam · tier `public`, behind the website's signature ----------
     The team page's list, in the shape `bss.team/1`. A person's slug is the page address, so the first answer that lists them
     stores it and it stays when their name changes. Storing it is housekeeping, not a change anybody made. */
  publicTeam: {
    tier: "public",
    /* `generatedAt` is the answer's own time, so a quiet answer re-stamps it. */
    quiet: drawQuiet("pub-team", (reply) => ({ ...reply, generatedAt: new Date().toISOString() })),
    async run({ req, rawBody, quiet }) {
      if (!(await verifyPublicCall(req, rawBody))) return UNKNOWN();
      /* SETUP (Phase 3): a closed instance serves nothing to the paired sites — gated
       * here, after the signature check, so an unverified caller still gets the parity
       * answer and only a verified one learns the instance is not open. */
      if (!(await instanceLive())) return no(fmt("srv:setup:not-open", SETUP_NOT_OPEN), { setup: true });

      await drainTeamPhotoNotes();
      const rows = await sql`SELECT username, subject, name, active, profile FROM people WHERE active = TRUE ORDER BY username`;
      const shown = rows.map((row) => ({ row, entry: teamEntry(row) })).filter((x) => x.entry);
      const taken = new Set(shown.map((x) => x.row.profile.publicSlug).filter((s) => TEAM_SLUG.test(String(s || ""))));
      const origin = new URL(req.url).origin;
      const people = [];
      const photoVersions = await publicPortraits(shown.map(x => x.row.username), upload => upload ? sha256Hex(upload).slice(0, 32) : "");
      for (const { row, entry } of shown) {
        let slug = String(row.profile.publicSlug || "");
        if (!TEAM_SLUG.test(slug)) {
          const base = slugOf(entry.name) || `profile-${entry.id.slice(1)}`;
          slug = base;
          for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
          taken.add(slug);
          const minted = slug;
          await asMaintenance(() => sql`UPDATE people SET profile = COALESCE(profile, '{}'::jsonb) || ${JSON.stringify({ publicSlug: minted })}::jsonb WHERE username = ${row.username}`);
        }
        const photoVersion = photoVersions.get(row.username);
        people.push({ ...entry, slug, ...(photoVersion ? { photo: { url: `${origin}/p/${entry.id}?v=${photoVersion}`, alt: entry.name || "" } } : {}) });
      }
      people.sort((a, b) => TEAM_GROUPS.indexOf(a.group) - TEAM_GROUPS.indexOf(b.group) || a.order - b.order || String(a.name || "").localeCompare(String(b.name || "")) || a.id.localeCompare(b.id));
      const reply = { ok: true, schema: "bss.team/1", generatedAt: new Date().toISOString(), people };
      await noteDraw(quiet, "pub-team", reply);
      return reply;
    },
  },

  /* ---------- publicWallNotes · tier `public`, behind the website's signature ----------
     The Wall of Support notes a director has approved, in the shape `bss.wall/1`: the id, the words and when. Nothing else
     is held, so nothing else can cross. A rejected or withdrawn note is gone from the next answer. */
  publicWallNotes: {
    tier: "public",
    quiet: drawQuiet("pub-wall"),
    async run({ req, rawBody, quiet }) {
      if (!(await verifyPublicCall(req, rawBody))) return UNKNOWN();
      const rows = await sql`SELECT id, text, status_at FROM wall_of_support_notes WHERE status = 'approved' ORDER BY status_at DESC, id DESC LIMIT 1000`;
      const reply = { ok: true, schema: "bss.wall/1", notes: rows.map((r) => ({ id: `w${r.id}`, text: r.text, approvedAt: new Date(r.status_at).toISOString() })) };
      await noteDraw(quiet, "pub-wall", reply);
      return reply;
    },
  },

  /* The public website's staff sign-in and its forms (20 October 2026): netlify/actions/publicsite.mjs. */
  ...publicSiteRoutes,
  ...formWordRoutes,
  ...legalDocRoutes,
  publicEvents: {
    tier: "public",
    quiet: drawQuiet("pub-events"),
    async run({ body, req, rawBody, quiet }) {
      if (!(await verifyPublicCall(req, rawBody))) return UNKNOWN();
      if (!(await instanceLive())) return no(fmt("srv:setup:not-open", SETUP_NOT_OPEN), { setup: true });
      const pub = await publication();
      const retired = new Set((await readTypes()).filter((t) => t && t.hidden).map((t) => String(t.id)));
      const types = new Set(pub.eventTypes.filter((id) => !retired.has(id)));
      const today = DAY_FMT.format(new Date());
      const last = addDays(today, DAYS_AHEAD);
      const first = addDays(today, -RECENT_DAYS);
      const events = [], past = [];
      for (const e of await readEvents()) {
        if (!e || !types.has(String(e.type || "")) || !memberSeesEvent(e, today)) continue;
        if (normaliseScope(e.scope) === "team") continue;
        const ended = String(e.endDate || e.date || "") < today;
        if (ended ? String(e.date || "") < first : String(e.date || "") > last) continue;
        const p = projectPublicEvent(e);
        if (p.id && PUBLIC_EVENT_ID.test(p.id) && p.title && p.date) (ended ? past : events).push(p);
      }
      const at = (x) => `${x.date} ${x.start || "00:00"} ${x.id}`;
      events.sort((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : 0));
      past.sort((a, b) => (at(a) < at(b) ? 1 : at(a) > at(b) ? -1 : 0));
      const list = events.slice(0, EVENTS_MAX);
      const recent = past.slice(0, RECENT_MAX);
      /* WM-1 (11 November 2026): a hidden weekly group, and one whose end date has
         passed, do not leave for the website. */
      const weekly = !pub.weeklyGroups ? [] : (await readWeekly())
        .filter((w) => w && w.kind === "psg" && Number.isInteger(WEEKDAY[w.day]) && w.id && !w.hidden && !(w.until && w.until < today))
        .map(projectPublicWeekly)
        .sort((a, b) => a.weekday - b.weekday || (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
      const version = sha256Hex(canonicalJson({ events: list, weekly, recent }));
      const unchanged = !!body.since && String(body.since) === version;
      /* The note holds the whole list, never an unchanged answer: the next
         draw names no version. It dies at Madison midnight, when `today`
         and the windows turn with no write to spoil it. */
      const [y, m, d] = today.split("-").map(Number);
      const tomorrow = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
      const midnight = Date.parse(evInstant(tomorrow, "00:00"));
      await noteDraw(quiet, "pub-events",
        { ok: true, schema: 1, version, tz: TZ, today, until: last, unchanged: false, events: list, weekly, recent },
        Number.isFinite(midnight) ? quietNow() + (midnight - Date.now()) : null);
      return ok({ schema: 1, version, tz: TZ, today, until: last, unchanged, ...(unchanged ? {} : { events: list, weekly, recent }) });
    },
  },

  publicResourceExport: {
    tier: "public",
    quiet: drawQuiet("pub-resources"),
    async run({ body, req, rawBody, quiet }) {
      if (!(await verifyPublicCall(req, rawBody))) return UNKNOWN();
      if (!(await instanceLive())) return no(fmt("srv:setup:not-open", SETUP_NOT_OPEN), { setup: true });
      const cat = await effectiveCatalog();
      const pub = await publication();
      const approved = new Set(pub.approvedIds);
      const resources = [];
      for (const it of cat.items || []) {
        if (!it || !approved.has(String(it.id)) || it.hidden) continue;
        /* EXPLORE-X: only an approved record leaves, whatever the publication says — a
           pending or retired row is dropped here even if its id was ticked. The fields
           each resource carries are the shared contract at projectResource in spill.mjs. */
        if (it.approvalStatus && it.approvalStatus !== "approved") continue;
        const r = projectResource(it);
        if (!r.name) continue;
        r.revision = sha256Hex(canonicalJson(r));
        resources.push(r);
      }
      resources.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      const catalogVersion = sha256Hex(canonicalJson(resources));
      const unchanged = !!body.since && String(body.since) === catalogVersion;
      const reply = { schema: 1, catalogVersion, sourceUpdatedAt: cat.sourceUpdatedAt,
        publication: { version: pub.version, updatedAt: pub.updatedAt, updatedBy: pub.updatedBy, count: resources.length, approved: pub.approvedIds.length },
        unchanged, ...(unchanged ? {} : { resources }) };
      await noteDraw(quiet, "pub-resources", { ok: true, ...reply, unchanged: false, resources });
      return ok(reply);
    },
  },

  adminPublicPublication: {
    tier: "admin",
    async run() {
      const cat = await effectiveCatalog();
      const pub = await publication();
      const approved = new Set(pub.approvedIds);
      const typesOn = new Set(pub.eventTypes);
      const weekly = (await readWeekly()).filter((w) => w && w.kind === "psg").length;
      return ok({ publication: pub, source: cat.source,
        catalog: (cat.items || []).map((it) => ({ id: String(it.id), name: String(it.name || ""), hidden: !!it.hidden, approved: approved.has(String(it.id)) })),
        types: (await readTypes()).map((t) => ({ id: String(t.id), label: String(t.label || t.id), hidden: !!t.hidden, public: typesOn.has(String(t.id)) })),
        weeklyGroups: { on: pub.weeklyGroups, count: weekly } });
    },
  },

  adminSavePublicPublication: {
    tier: "admin",
    async run({ body, session }) {
      const cur = await publication();
      if (Number(body.expectedVersion) !== cur.version) return no(MSG.stale());
      const clean = (x, max) => [...new Set((Array.isArray(x) ? x : []).map((v) => String(v).trim()).filter(Boolean))].slice(0, max);
      const ids = clean(body.approvedIds, 400);
      const typeIds = clean(body.eventTypes, 60);
      const cat = await effectiveCatalog();
      const known = new Set((cat.items || []).map((it) => String(it.id)));
      const missing = ids.filter((id) => !known.has(id));
      if (missing.length) return no(MSG.unknownIds(missing.slice(0, 10).join(", ")));
      const knownTypes = new Set((await readTypes()).map((t) => String(t.id)));
      const badTypes = typeIds.filter((id) => !knownTypes.has(id));
      if (badTypes.length) return no(MSG.unknownTypes(badTypes.slice(0, 10).join(", ")));
      const me = await sql`SELECT name FROM people WHERE username = ${session.u}`;
      const next = {
        approvedIds: ids, eventTypes: typeIds, weeklyGroups: body.weeklyGroups === true,
        version: cur.version + 1, updatedAt: new Date().toISOString(),
        updatedBy: nickParts((me[0] && me[0].name) || session.u.split("@")[0]).shown,
      };
      await kvSet("public_site_publication", next);
      const hidden = (cat.items || []).filter((it) => it.hidden && ids.includes(String(it.id))).map((it) => String(it.id));
      return ok({ publication: next, hiddenButApproved: hidden,
        _log: { summary: fmt("srv:public:log-save", "Public website list: {n} resources, {t} event types (version {v})", { n: ids.length, t: typeIds.length, v: next.version }),
          target: "public_site_publication",
          prev: { count: cur.approvedIds.length, types: cur.eventTypes.length, weekly: cur.weeklyGroups, version: cur.version },
          next: { count: ids.length, types: typeIds.length, weekly: next.weeklyGroups, version: next.version } } });
    },
  },
};
