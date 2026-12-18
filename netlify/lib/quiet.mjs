/* Calls that let the database sleep (the owner, 20 October 2026: lower the database's compute hours, then "Could we also
 * gate the automatic refreshes to only happen when there is someone signed into the portal"). The database bills at least
 * five minutes each time something wakes it, and two Apps Script timers call /api/service around the clock: the Mail
 * Transport every minute, Workbook Sync every ten. Almost every call finds nothing to do. A signed call that would find
 * nothing answers from a few small notes in Netlify Blobs instead (lib/router.mjs › handleService, the `quiet` ops in
 * actions/service.mjs):
 *
 *   activity          a token that changes after anything that writes: every portal action, every service call that
 *                     touched a row, every sync and worker run, every failure.
 *   clean/<op>/<key>  what the last database run of that op found when it found nothing, with the token, the deploy and
 *                     the day it was taken on. It is good only while all three still match.
 *   nonces/<key>      the signed calls' nonces of the last ten minutes, so a call answered here cannot be replayed
 *                     while Blobs answers. If a read of it fails, the call goes to the database, which never saw the
 *                     nonces answered here: a copy of one of those, resent inside its five minutes, would run once.
 *                     Kept so mail goes on while Blobs is down (security audit run 1; docs/DECISIONS.md).
 *   hb/<component>    check-ins answered here; Health and the alerts read them on top of integration_status.
 *   state/<key>       small durable state notes for coordination that must not touch the database
 *                     (the mail wake's batch state).
 *   setting/<key>     settings mirrored here (NC-7), stamped with the activity token and the period, so a
 *                     settings read can be answered without waking the database; a save spoils its entry.
 *   pull/…, ack/…     Workbook Sync's pulls and acks answered here, for Health.
 *   presence          when someone last used the portal; the Connect sync runs only after it (functions/sync.mjs).
 *   sync-last         when the Connect sync last ran.
 *
 * It is only ever a shortcut. Without Blobs (tests, a laptop) or when Blobs fails, every call goes to the database as
 * before. A clean mark is trusted until 09:00 program time at the latest, so a change made straight in SQL (which leaves the
 * token alone) is picked up the next morning, or sooner at the next change made in the app or the next deploy. */

import { getStore } from "@netlify/blobs";
import { randomToken } from "./crypto.mjs";
import { errTag } from "./errors.mjs";
import { programTime } from "./morning.mjs";
import { CAMPUS } from "../../site/shared/campus.generated.mjs";
import { SKEW_SECONDS } from "./service-auth.mjs";

const STORE = "spill-quiet";
const PRESENCE_EVERY_MS = 2 * 60 * 1000;
export const SYNC_HOURS = [9, 21];

/* Tests: useQuiet({ store, now }) puts an in-memory store and a clock in place; useQuiet() takes them away. */
let seam = null;
let presenceAt = 0;
export function useQuiet(s) {
  seam = s || null;
  presenceAt = 0;
}

const now = () => (seam && seam.now ? seam.now() : Date.now());
const iso = (t) => new Date(t).toISOString();

function store() {
  if (seam) return seam.store || null;
  try { return getStore({ name: STORE, consistency: "strong" }); } catch { return null; }
}

/* Only the key's first part is logged: the rest can carry a service key's id. */
const warn = (what, key, e) => console.error(`quiet ${what} (${String(key).split("/")[0]}):`, errTag(e));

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

/* The token clean marks are checked against: a string, null when nothing was ever marked, undefined when unknown. */
export async function activity() {
  const v = await read("activity");
  if (v === undefined) return undefined;
  return (v && v.token) || null;
}

export async function markActivity(why) {
  const s = store();
  if (!s) return;
  for (let i = 0; i < 3; i++) {
    try {
      await s.setJSON("activity", { token: randomToken(12), at: iso(now()), why: String(why || "").slice(0, 60) });
      return;
    } catch (e) {
      if (i === 2) console.error("quiet: activity not marked:", errTag(e));
    }
  }
}

/* The program-zone day a moment counts towards, starting at 09:00: 08:59 on the 21st still counts as the 20th. */
export function period(t = now()) {
  const m = programTime(new Date(t));
  if (m.hour >= 9) return m.day;
  return new Date(Date.parse(`${m.day}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
}

const cleanKey = (op, keyId) => `clean/${op}/${encodeURIComponent(keyId)}`;

/* `token` is the activity token read before the run, so a write that landed during the run spoils the mark. */
export async function markClean(op, keyId, token, deploy, data = {}) {
  if (token === undefined) return;
  const t = now();
  await write(cleanKey(op, keyId), { ...data, token, deploy: deploy || "", period: period(t), checkedAt: iso(t) });
}

/* The mark, only while nothing has written since, the deploy is the same, it is the same day, and no queued
 * message has come due (`nextDue`). */
export async function cleanMark(op, keyId, deploy) {
  const mark = await read(cleanKey(op, keyId));
  if (!mark) return null;
  const token = await activity();
  if (token === undefined || (mark.token ?? null) !== token) return null;
  const t = now();
  if ((mark.deploy || "") !== (deploy || "")) return null;
  if (mark.period !== period(t)) return null;
  if (mark.nextDue != null && !(t < Number(mark.nextDue))) return null;
  return mark;
}

/* "fresh" (recorded), "repeat" (seen in the last ten minutes) or "unknown" (Blobs could not say). */
export async function nonce(keyId, value, ts) {
  const s = store();
  if (!s) return "unknown";
  const key = `nonces/${encodeURIComponent(keyId)}`;
  const oldest = Math.floor(now() / 1000) - 2 * SKEW_SECONDS;
  try {
    for (let i = 0; i < 3; i++) {
      const got = await s.getWithMetadata(key, { type: "json" });
      const seen = (got && got.data) || {};
      if (Object.hasOwn(seen, value)) return "repeat";
      const kept = {};
      for (const [n, at] of Object.entries(seen)) if (Number(at) > oldest) kept[n] = Number(at);
      kept[value] = Number(ts);
      const res = await s.setJSON(key, kept, got ? { onlyIfMatch: got.etag } : { onlyIfNew: true });
      if (res && res.modified) return "fresh";
    }
  } catch (e) {
    warn("nonce", key, e);
  }
  return "unknown";
}

export const beat = (component, details) => write(`hb/${component}`, { at: iso(now()), details: details || {} });

/* Small durable state notes for server-side coordination that must not touch the database
 * (state/<key>; the mail wake's batch state, lib/mail/wake.mjs). stateNote answers undefined
 * when Blobs can't say, null when no note is kept. A closed or finished state is written as a
 * value the reader treats as closed — there is no delete here. */
export async function stateNote(key) {
  const v = await read(`state/${key}`);
  return v === undefined ? undefined : v;
}
export const setStateNote = (key, value) => write(`state/${key}`, value);

export async function beatOf(component) {
  return (await read(`hb/${component}`)) || null;
}

/* Every check-in answered here, by component. */
export async function beats() {
  const s = store();
  if (!s) return {};
  try {
    const { blobs } = await s.list({ prefix: "hb/" });
    const out = {};
    for (const b of blobs.slice(0, 50)) {
      const v = await read(b.key);
      if (v && v.at) out[b.key.slice(3)] = v;
    }
    return out;
  } catch (e) {
    warn("list", "hb/", e);
    return {};
  }
}

export const note = (key, value) => write(key, { ...value, at: iso(now()) });
export const noteOf = async (key) => (await read(key)) || null;

/* Settings mirrored here (NC-7, ruled 21 November 2026): the value a table read found, stamped with the
 * period. A save spoils its key's entry (settings.mjs › setSetting, and the direct writers spoil theirs),
 * and the day rollover retires every entry, as a clean mark is retired. The activity token no longer
 * stamps a mirror (burn hunt round 3, 11 December 2026): every portal action moved it, so in practice
 * no mirror ever survived to a second read and each settings read paid its SELECT and a mirror rewrite.
 * A change made straight in SQL is picked up at the 09:00 rollover, the clean marks' standing bound. */
const settingKey = (key) => `setting/${encodeURIComponent(key)}`;

export async function mirroredSetting(key) {
  const m = await read(settingKey(key));
  if (!m || m.spoiled || !Object.hasOwn(m, "value")) return null;
  if (m.period !== period()) return null;
  return { value: m.value };
}

export async function mirrorSetting(key, value, version = null) {
  /* A save spoils the entry inside its transaction, naming the version it is
   * writing; a read that raced it holds an older version and must not lay
   * the old value back over the spoil before the save commits. A read of the
   * saved version (or newer) mirrors as usual. */
  const m = await read(settingKey(key));
  if (m && m.spoiled && m.version != null && (version == null || Number(version) < Number(m.version))) return;
  await write(settingKey(key), { value, version, period: period() });
}

export async function spoilSetting(key, version = null) {
  await write(settingKey(key), { spoiled: true, version, at: iso(now()), period: period() });
}

/* An integration_status row with a newer check-in from here laid over it (or made from it, when the row is missing). */
export function withBeat(row, component, b) {
  if (!b || !b.at) return row;
  const at = new Date(b.at);
  const older = (x) => !x || new Date(x) < at;
  if (!row) {
    return { component, last_success_at: at, last_attempt_at: at, last_error_at: null, last_error: null, cursor: null, details: b.details || {} };
  }
  if (!older(row.last_success_at)) return row;
  return { ...row, last_success_at: at, last_attempt_at: older(row.last_attempt_at) ? at : row.last_attempt_at, details: b.details || row.details };
}

/* Someone is using the portal. Written at most every two minutes by each running copy of the function. */
export async function markPresence() {
  const t = now();
  if (t - presenceAt < PRESENCE_EVERY_MS) return;
  presenceAt = t;
  await write("presence", { at: iso(t) });
}

/* Whether the Connect sync runs now: 09:00–21:00 program time, the first run of each day always, after that only once someone
 * has used the portal since the last run. Without Blobs it always runs. */
export async function syncGate() {
  const t = now();
  const at = iso(t);
  if (!store()) return { run: true, why: "", at };
  const m = programTime(new Date(t));
  if (m.hour < SYNC_HOURS[0] || m.hour >= SYNC_HOURS[1]) return { run: false, why: `outside 09:00–21:00 ${CAMPUS.campus.timeZoneLabel.replace(/ time$/, "")}`, at };
  const last = await read("sync-last");
  if (!last || !last.at || last.day !== m.day) return { run: true, why: "", at };
  const seen = await read("presence");
  if (seen === undefined || (seen && seen.at && seen.at > last.at)) return { run: true, why: "", at };
  return { run: false, why: "nobody has used the portal since the last sync", at };
}

export async function syncRan(at) {
  await write("sync-last", { at, day: programTime(new Date(at)).day });
}
