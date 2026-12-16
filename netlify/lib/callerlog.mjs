/* callerlog.mjs — WHICH SCRIPT CALLED, BY ID. 11 December 2026.
 *
 * His direction (11 December 2026, 19:37 PST), after Netlify Support had to name the
 * caller for us — a Google Apps Script calling /api every five minutes, script ID
 * UAEmdDd-gNhQK9gZZolNFToauA84Nb-oOQg: "set up a system to be able to identify calls
 * by ID #". That caller was our own mail-sender check, and its fault (a SELECT ahead
 * of the quiet answer) was fixed in Q-1272. This is the identification, so the next
 * mystery is answered from our own log instead of a support ticket.
 *
 * WHAT IS RECORDED, and only for a call that PROVED itself a server: the router's
 * service buckets (netlify/lib/ratelimit.mjs › SERVICE_BUCKETS, proof checked before
 * counting, XSEC-3) and the three script-only doors with no bucket (formSyncPush and
 * the policy-sync pair, whose proof lives in their handlers — those are recorded only
 * once the quiet handler or a successful run has proved the key). An unproven call is
 * recorded nowhere, exactly as it is counted nowhere: a log anybody could write to by
 * knocking would fill with knocks and bury the caller it exists to name.
 *
 * WHERE: a day note in the quiet handlers' own Blobs store (keys callerlog/<day>),
 * never the database. Recording a timer's call must not wake the thing the quiet
 * answer exists to let sleep, so this file runs no SQL at all — ops/suite_quiet.mjs
 * §14 and ops/suite_callerlog.mjs count the statements with the recorder live, cold
 * cache included. A Blobs failure is swallowed: identification never breaks, delays
 * beyond its own write, or changes the answer of the call it identifies.
 *
 * THE SHAPE: one row per (caller, action, hour), count with first and last times, so
 * a five-minute timer is twelve rows a day at most and its cadence is read back from
 * first/last/count. Writes are coalesced in-process: a caller repeating inside a
 * minute (the public site's draws, a flood) accumulates a pending count flushed on
 * its next call after the minute, so blob writes stay bounded at about one a minute
 * per caller and action per instance; the timers, minutes apart by design, are
 * written on every call and counted exactly. The tail of a burst that stops inside
 * its minute can lose its last pending count — a count of 47 against a true 48
 * changes no identification, and the last-seen time is never more than a minute stale.
 * Retention is 30 days of day notes, pruned on write; a day note is capped and its
 * oldest rows fall off first.
 *
 * WHO A CALLER IS: the ID it states — header x-badger-caller-id, else body callerId —
 * validated and capped, never trusted for anything but naming (the proof above is the
 * credential; an ID is a claim). Beside it, a fingerprint: a hash prefix of the proof's
 * own identifier (the signed doors' key id, the body-key doors' key — hashed, never
 * stored as given), so two scripts sharing one door, or one script whose ID changed,
 * still tell apart. And the user-agent, capped. No person is ever recorded: signed-in
 * requests are not service calls and never reach this file.
 *
 * KNOWN AND UNKNOWN: KNOWN_CALLERS below is the registry — each door, who is expected
 * on it, and how often. A call is KNOWN when its door is registered and either it
 * states no ID yet (the scripts as deployed today; the door and fingerprint name it)
 * or its stated ID is the registered one. A stated ID the registry does not hold for
 * that door is UNKNOWN and is flagged first in the owner's view: that is either a
 * script of ours whose ID was never registered (register it here, one line, in a
 * deploy) or the mystery this log exists for. The Apps Script sources in this repo
 * now state ScriptApp.getScriptId() on every call; until each is pasted over its
 * deployed copy, its calls read as the door with no ID, which still identifies them.
 *
 * GUARD REFUSALS (13 December 2026): the database-awake guard
 * (netlify/lib/awakeguard.mjs) records each of its refusals here too, as a
 * row marked `guard` beside the call rows — caller ID, door, and the
 * episode count that refused it — rolled into the owner's read as a
 * per-caller refusal count. This log is the guard's owner-visible alert:
 * the site's mail-queue alert paths write to the database, and a refusal
 * that woke the database to report itself would defeat the guard.
 */

import crypto from "node:crypto";
import { quietStore, quietNow } from "./quiet.mjs";

/* The registry. everyMin is the expected cadence in minutes, null for a door that
   answers events rather than a clock. callerIds holds the stated IDs registered for
   the door; acceptAnyId is for the signed servers, whose key id (the fingerprint)
   is the identity and who state no caller ID. */
export const KNOWN_CALLERS = Object.freeze([
  /* mailTransport is event-driven since 13 December 2026 (Q-1303): the sender
     (Intranet Auto Email v4) holds no timer — the site wakes it on demand when
     mail is queued (Q-1302's wake-call) — so no cadence is expected here.
     The registered ID is the project ID the sender states. The value first
     registered here was the token in the sender's user-agent, which is never
     a stated ID, so every genuine call read as unknown until it was replaced. */
  { door: "mailTransport", who: "Mail sender (Apps Script)", everyMin: null,
    callerIds: ["1nQC4VZr0Rt28ApyARPVOXlbNH88mro--6ETUmzR4pw9tcrgo7DI5qiLu"] },
  { door: "mailStrandedSweep", who: "Stranded-mail sweep (this site, scheduled)", everyMin: 30,
    callerIds: ["mailStrandedSweep"] },
  { door: "ingestNewsletter", who: "Newsletter feeder (Apps Script)", everyMin: 15, callerIds: [] },
  { door: "registerEmailSend", who: "Newsletter sends ledger (Apps Script)", everyMin: null, callerIds: [] },
  { door: "markEmailSent", who: "Newsletter sends ledger (Apps Script)", everyMin: null, callerIds: [] },
  { door: "volBackup", who: "Volunteer backup (Apps Script)", everyMin: 43200, callerIds: [] },
  { door: "formSyncPush", who: "Form sync (Apps Script)", everyMin: 10, callerIds: [] },
  { door: "policySyncMappings", who: "Policy sync poller (Apps Script)", everyMin: 30, callerIds: [] },
  { door: "policySyncFromDoc", who: "Policy sync poller (Apps Script)", everyMin: 30, callerIds: [] },
  { door: "spillAccountFeed", who: "Badger SPILL identity feed", everyMin: 60, callerIds: [], acceptAnyId: true },
  { door: "spillResourceExport", who: "Badger SPILL resources", everyMin: 60, callerIds: [], acceptAnyId: true },
  { door: "spillTrainingEvents", who: "Badger SPILL training", everyMin: 60, callerIds: [], acceptAnyId: true },
  { door: "spillSigninQuotes", who: "Badger SPILL sign-in quotes", everyMin: null, callerIds: [], acceptAnyId: true },
  { door: "publicSigninQuotes", who: "Public website sign-in quotes", everyMin: null, callerIds: [], acceptAnyId: true },
]);

/* The signed servers' other doors are event-driven (a sign-in, a submission, a page
   draw): known by their bucket, no cadence expected. */
const BUCKET_WHO = Object.freeze({
  __spill: "Badger SPILL (signed server)",
  __public: "Public website (signed server)",
  __mail: "Newsletter feeder (Apps Script)",
  __send: "Mail sender (Apps Script)",
  __sends: "Newsletter sends ledger (Apps Script)",
  __backup: "Volunteer backup (Apps Script)",
});

/* The three script-only doors with no bucket: recorded after their own proof. */
export const SCRIPT_ONLY_DOORS = Object.freeze(["formSyncPush", "policySyncMappings", "policySyncFromDoc"]);

const RETAIN_DAYS = 30;
const MAX_ROWS_PER_DAY = 600;
const COALESCE_MS = 60000;
const CALLER_ID_OK = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;

export function cleanCallerId(v) {
  const s = String(v == null ? "" : v).trim();
  return CALLER_ID_OK.test(s) ? s : "";
}

const cleanUa = (v) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 160);

/* A hash prefix, never the thing itself: enough to tell two keys or key ids apart,
   nothing that could be presented back as a credential. */
export function fingerprint(material) {
  const s = String(material == null ? "" : material);
  if (!s) return "";
  return crypto.createHash("sha256").update(s).digest("hex").slice(0, 12);
}

/* What identifies this call's proof, read without the database: the signed doors'
   key-id header, else the body key the script doors present. */
function proofMaterial(req, body) {
  const h = (k) => { try { return String((req && req.headers && req.headers.get(k)) || ""); } catch { return ""; } };
  return h("x-spill-key-id") || h("x-public-key-id") || String((body && body.key) || "");
}

/* The registry's answer for one call: who is expected, how often, and whether this
   caller is one of ours as registered. */
export function classify(action, bucket, callerId) {
  const door = KNOWN_CALLERS.find((k) => k.door === action);
  if (door) {
    const known = !callerId || door.acceptAnyId === true || door.callerIds.includes(callerId);
    return { known, who: door.who, everyMin: door.everyMin };
  }
  if (bucket && BUCKET_WHO[bucket]) return { known: true, who: BUCKET_WHO[bucket], everyMin: null };
  if (SCRIPT_ONLY_DOORS.includes(action)) return { known: true, who: "Apps Script door", everyMin: null };
  return { known: false, who: "", everyMin: null };
}

/* One call, identified. Pure: the router hands it what it already proved. */
export function identify({ action, bucket = "", req = null, body = {} }) {
  const h = (k) => { try { return String((req && req.headers && req.headers.get(k)) || ""); } catch { return ""; } };
  const stated = h("x-badger-caller-id") || (body && (body.callerId || body.caller_id)) || "";
  const callerId = cleanCallerId(stated);
  const fp = fingerprint((bucket || action) + ":" + proofMaterial(req, body));
  const cls = classify(String(action || ""), bucket, callerId);
  return {
    action: String(action || "").slice(0, 80),
    bucket: String(bucket || ""),
    callerId,
    /* A stated ID that failed validation is itself a finding: kept as a flag, never
       as the raw text, so nothing unvalidated is stored or shown. */
    badId: !!String(stated).trim() && !callerId,
    fingerprint: fp,
    userAgent: cleanUa(h("user-agent")),
    known: cls.known && !(String(stated).trim() && !callerId),
    who: cls.who,
    everyMin: cls.everyMin,
  };
}

/* The identity a row rolls up under: the stated ID when there is one, else the door
   and fingerprint — "mailTransport, no ID stated, key …" still names the caller. */
export const identityOf = (id) =>
  id.callerId ? `id:${id.callerId}` : `door:${id.action}:${id.fingerprint || "none"}`;

const dayKey = (t) => `callerlog/${new Date(t).toISOString().slice(0, 10)}`;
const hourOf = (t) => new Date(t).toISOString().slice(0, 13) + ":00";

/* In-process coalescing, above: pending counts per identity+action, flushed at most
   once a minute. Keyed in a Map bounded by the callers one instance can meet. */
const pending = new Map();
let lastPruneDay = "";

/* Suites: the clock and store ride quiet.mjs's seam; this resets the coalescing so
   one section's pending count cannot leak into the next. */
export function resetCallerLog() { pending.clear(); lastPruneDay = ""; }

async function pruneOldDays(store, t) {
  const today = dayKey(t).slice("callerlog/".length);
  if (lastPruneDay === today) return;
  lastPruneDay = today;
  if (typeof store.list !== "function" || typeof store.delete !== "function") return;
  const cutoff = new Date(t - RETAIN_DAYS * 86400000).toISOString().slice(0, 10);
  try {
    const listed = await store.list({ prefix: "callerlog/" });
    for (const b of (listed && listed.blobs) || []) {
      const day = String(b.key || "").slice("callerlog/".length);
      if (/^\d{4}-\d{2}-\d{2}$/.test(day) && day < cutoff) await store.delete(b.key);
    }
  } catch { /* retention rides the write; a failed sweep is retried tomorrow */ }
}

/* Record one proven service call. Never throws, runs no SQL, and answers whether a
   blob write happened (a coalesced call answers false and is counted in pending). */
export async function recordCaller(id, atMs) {
  try {
    const store = quietStore();
    if (!store) return false;
    const t = Number.isFinite(atMs) ? atMs : quietNow();
    const key = identityOf(id) + "|" + id.action;
    const p = pending.get(key) || { n: 0, first: t, lastWrite: 0 };
    p.n += 1;
    p.first = Math.min(p.first, t);
    pending.set(key, p);
    if (p.lastWrite && t - p.lastWrite < COALESCE_MS) return false;

    const dk = dayKey(t);
    let note = null;
    try { note = await store.get(dk, { type: "json" }); } catch { note = null; }
    const rows = (note && typeof note === "object" && note.rows && typeof note.rows === "object") ? note.rows : {};
    const rk = key + "|" + hourOf(t);
    const row = rows[rk] || {
      callerId: id.callerId, badId: !!id.badId, action: id.action, bucket: id.bucket,
      fingerprint: id.fingerprint, userAgent: id.userAgent, known: !!id.known,
      who: id.who, everyMin: id.everyMin, hour: hourOf(t),
      n: 0, firstAt: new Date(p.first).toISOString(), lastAt: new Date(t).toISOString(),
    };
    row.n += p.n;
    if (new Date(p.first).toISOString() < row.firstAt) row.firstAt = new Date(p.first).toISOString();
    row.lastAt = new Date(t).toISOString();
    row.userAgent = id.userAgent || row.userAgent;
    row.known = !!id.known;
    rows[rk] = row;
    /* The cap: oldest rows fall off first, so a flood of distinct stated IDs cannot
       grow the note without bound. */
    const keys = Object.keys(rows);
    if (keys.length > MAX_ROWS_PER_DAY) {
      keys.sort((a, b) => String(rows[a].lastAt).localeCompare(String(rows[b].lastAt)));
      for (const k of keys.slice(0, keys.length - MAX_ROWS_PER_DAY)) delete rows[k];
    }
    await store.setJSON(dk, { rows });
    p.n = 0; p.first = t; p.lastWrite = t;
    await pruneOldDays(store, t);
    return true;
  } catch {
    return false;
  }
}

/* Record one database-awake guard refusal (netlify/lib/awakeguard.mjs,
   13 December 2026): the caller, its door, and the episode count that
   refused it, in the same day note, as its own row beside the call rows —
   never coalesced, because a refusal is rare and is the alert the owner
   reads this log for. Blobs only, never throws, runs no SQL, exactly like
   recordCaller. The row's action carries the guard's mark so the owner's
   read can roll refusals up per caller. */
export async function recordGuardRefusal(id, episodes, atMs) {
  try {
    const store = quietStore();
    if (!store) return false;
    const t = Number.isFinite(atMs) ? atMs : quietNow();
    const dk = dayKey(t);
    let note = null;
    try { note = await store.get(dk, { type: "json" }); } catch { note = null; }
    const rows = (note && typeof note === "object" && note.rows && typeof note.rows === "object") ? note.rows : {};
    const rk = identityOf(id) + "|" + id.action + "|guard|" + hourOf(t);
    const row = rows[rk] || {
      callerId: id.callerId, badId: !!id.badId, action: id.action, bucket: id.bucket,
      fingerprint: id.fingerprint, userAgent: id.userAgent, known: !!id.known,
      who: id.who, everyMin: id.everyMin, hour: hourOf(t), guard: true,
      n: 0, refusals: 0, episodes: 0,
      firstAt: new Date(t).toISOString(), lastAt: new Date(t).toISOString(),
    };
    row.n += 1;
    row.refusals += 1;
    row.episodes = Number(episodes) || 0;
    row.lastAt = new Date(t).toISOString();
    row.known = !!id.known;
    rows[rk] = row;
    const keys = Object.keys(rows);
    if (keys.length > MAX_ROWS_PER_DAY) {
      keys.sort((a, b) => String(rows[a].lastAt).localeCompare(String(rows[b].lastAt)));
      for (const k of keys.slice(0, keys.length - MAX_ROWS_PER_DAY)) delete rows[k];
    }
    await store.setJSON(dk, { rows });
    return true;
  } catch {
    return false;
  }
}

/* The owner's read: the last RETAIN_DAYS of day notes rolled up by caller — last
   seen, count, the cadence first/last/count imply, the actions, and unknown first.
   Reads Blobs only; the action that calls this has already proved its owner in the
   database, which is awake for that read anyway. */
export async function readCallerLog(days = RETAIN_DAYS, atMs) {
  const store = quietStore();
  const t = Number.isFinite(atMs) ? atMs : quietNow();
  const span = Math.max(1, Math.min(RETAIN_DAYS, Number(days) || RETAIN_DAYS));
  const byCaller = new Map();
  if (store) {
    for (let i = 0; i < span; i++) {
      let note = null;
      try { note = await store.get(dayKey(t - i * 86400000), { type: "json" }); } catch { note = null; }
      const rows = (note && typeof note === "object" && note.rows) || {};
      for (const row of Object.values(rows)) {
        if (!row || typeof row !== "object") continue;
        const ident = row.callerId ? `id:${row.callerId}` : `door:${row.action}:${row.fingerprint || "none"}`;
        const c = byCaller.get(ident) || {
          callerId: row.callerId || "", badId: !!row.badId, fingerprint: row.fingerprint || "",
          userAgent: row.userAgent || "", known: row.known !== false, who: row.who || "",
          everyMin: row.everyMin == null ? null : row.everyMin,
          actions: {}, n: 0, refusals: 0, guardEpisodes: 0, firstAt: row.firstAt || "", lastAt: row.lastAt || "",
        };
        if (row.guard) {
          /* A guard refusal row is the alert, not a call: it rolls into the
             caller's refusal count and the episode count that refused it,
             never into the call count or the cadence. */
          c.refusals += Number(row.refusals) || 0;
          if (Number(row.episodes)) c.guardEpisodes = Number(row.episodes);
          if (row.lastAt && row.lastAt > c.lastAt) c.lastAt = row.lastAt;
          byCaller.set(ident, c);
          continue;
        }
        c.n += Number(row.n) || 0;
        c.actions[row.action] = (c.actions[row.action] || 0) + (Number(row.n) || 0);
        if (row.firstAt && (!c.firstAt || row.firstAt < c.firstAt)) c.firstAt = row.firstAt;
        if (row.lastAt && row.lastAt > c.lastAt) { c.lastAt = row.lastAt; c.userAgent = row.userAgent || c.userAgent; }
        if (row.known === false) c.known = false;
        if (row.badId) c.badId = true;
        byCaller.set(ident, c);
      }
    }
  }
  const callers = [...byCaller.values()].map((c) => {
    const spanMs = Date.parse(c.lastAt) - Date.parse(c.firstAt);
    return {
      ...c,
      actions: Object.entries(c.actions).sort((a, b) => b[1] - a[1]).map(([action, n]) => ({ action, n })),
      cadenceMin: c.n > 1 && Number.isFinite(spanMs) && spanMs > 0
        ? Math.round((spanMs / (c.n - 1) / 60000) * 10) / 10 : null,
    };
  });
  /* Unknown first, then most recently seen: the mystery is the point of the screen. */
  callers.sort((a, b) => (a.known === b.known
    ? String(b.lastAt).localeCompare(String(a.lastAt))
    : a.known ? 1 : -1));
  return { days: span, callers, registry: KNOWN_CALLERS.map((k) => ({ ...k })) };
}
