/* THE MAIL SEND PACE (Nicholas, 3 December 2026): queued mail goes out in batches at a pace an
 * admin picks in Operations › Settings — every 30 minutes, or every hour; 30 is the default. The
 * same pace sets the scheduled worker's rhythm (lib/domain/worker.mjs › the due note, NC-1): one
 * pace for everything the portal sends or schedules, never two clocks.
 *
 * How the pace holds on the send side: the Mail Transport claims through the service API as it
 * always has, but a claim that would hand out ordinary mail first asks whether the batch window
 * is open — a window opens one pace after the last claim that handed mail out (the release stamp
 * below), and while it is shut the claim hands out nothing and the transport's "nothing to send"
 * answer holds until the window opens (queue.mjs › nextDue). A person pressing Send Now — on
 * the Mail Queue (queue.mjs › flushQueue), or on one email or a chosen set (queue.mjs ›
 * sendNow / sendNowMany) — opens the window at once. Testing Mode's caught mail and
 * the copies it makes are never paced: they are not the transport's ordinary run.
 *
 * The release stamp is the integration_status row "mail.release"; its details carry the moment
 * mail last went out (releasedAt). Nothing else writes that row.
 *
 * WHO MAY CHANGE THE PACE (Nicholas, 3 December 2026, his words: "Have this setting only be
 * changeable by requesting permission from me"): the pace is locked. Nicholas — matched on the
 * account he signs in with, nicholas@badgersupports.org (he typed sinn@badgersupports.org in the
 * direction; the account on file is the one matched) — changes it directly and decides requests.
 * Anyone else with the mail settings capability asks: the request waits here until he approves
 * or declines it, an approval changes the pace once, and nothing about a decided request leaves
 * the setting open afterwards. The two settings keys are screen-marked (settings.mjs), so the
 * general settings list can never change them; these functions are the only door. */

import { getSetting, setSetting } from "../settings.mjs";
import { markSuccess } from "../health.mjs";
import { audit } from "../audit.mjs";
import { SpillError } from "../errors.mjs";

export const CADENCE_KEY = "mail.send_cadence";
export const CADENCE_REQUEST_KEY = "mail.send_cadence_request";
export const CADENCE_DEFAULT = 30;
export const CADENCE_CHOICES = [30, 60];
const RELEASE_COMPONENT = "mail.release";

/* The account the pace answers to (see the header): Nicholas's own, as it stands on file. */
export const CADENCE_OWNER_EMAIL = "nicholas@badgersupports.org";
const lc = (s) => String(s || "").trim().toLowerCase();
export const isCadenceOwner = (principal) => !!principal && lc(principal.email) === CADENCE_OWNER_EMAIL;

/* The pace in force, in minutes: the stored value when it is one of the choices, the default
 * otherwise, so a value that reached the table past validation still reads as a real pace. */
export async function cadenceMinutes(db) {
  const v = Number(await getSetting(db, CADENCE_KEY, CADENCE_DEFAULT));
  return CADENCE_CHOICES.includes(v) ? v : CADENCE_DEFAULT;
}

async function releaseRow(db) {
  const r = await db.query(`SELECT details FROM integration_status WHERE component = $1`, [RELEASE_COMPONENT]);
  return r.rows.length ? r.rows[0] : null;
}

export async function lastReleaseAt(db) {
  const row = await releaseRow(db);
  const at = row && row.details && row.details.releasedAt ? new Date(row.details.releasedAt) : null;
  return at && !Number.isNaN(at.getTime()) ? at : null;
}

/* The batch window: open when nothing has gone out yet, or when one pace has passed since the
 * last release. `nextAt` is when a shut window opens (null while it stands open). */
export async function releaseWindow(db, now = new Date()) {
  const cadence = await cadenceMinutes(db);
  const last = await lastReleaseAt(db);
  if (!last) return { cadence, lastRelease: null, nextAt: null, open: true };
  const nextAt = new Date(last.getTime() + cadence * 60000);
  return { cadence, lastRelease: last, nextAt, open: now >= nextAt };
}

export const gateOpen = async (db, now = new Date()) => (await releaseWindow(db, now)).open;

/* Mail went out: the next window opens one pace from this release. */
export async function markReleased(db, at = new Date()) {
  await markSuccess(db, RELEASE_COMPONENT, { details: { releasedAt: at.toISOString() } });
}

/* Send Now on the Mail Queue: the window stands open from this moment, so the transport's next
 * claim hands the waiting mail out; that release starts the pace again. The stamp is written one
 * pace in the past, which is what "open" reads as above — the claim that takes the mail replaces
 * it with the true release moment. The stamp is written only when the window stands shut: a press
 * on a window already open must not rewrite the release history, or the backdated stamp would make
 * the stall watch read the window as only-just-opened and hold back the stalled-mail alert for
 * mail that has been waiting far longer than one pace. */
export async function openWindowNow(db, now = new Date()) {
  if ((await releaseWindow(db, now)).open) return;
  const cadence = await cadenceMinutes(db);
  await markSuccess(db, RELEASE_COMPONENT, { details: { releasedAt: new Date(now.getTime() - cadence * 60000).toISOString(), openedByPress: now.toISOString() } });
}

/* When a shut window next opens (ms since the epoch), or null when it stands open or nothing is
 * waiting on it. queue.mjs › nextDue folds this into the transport's "nothing to send" hold, so
 * the transport's own shortcut answers until then without the database. */
export async function nextWindowAt(db, now = new Date()) {
  const w = await releaseWindow(db, now);
  if (w.open) return null;
  const r = await db.query(`SELECT 1 FROM outbound_messages WHERE status = 'queued' LIMIT 1`);
  return r.rows.length ? w.nextAt.getTime() : null;
}

/* What the Mail Queue screen shows above the folds: the pace, when the next batch goes (null
 * while the window stands open), and how much mail is waiting on the clock (queued; held mail
 * waits for a person, not the pace, so it is not counted). */
export async function queueSendState(db, now = new Date()) {
  const w = await releaseWindow(db, now);
  const waiting = (await db.query(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE status = 'queued'`)).rows[0].n;
  return { cadence: w.cadence, nextAt: w.open ? null : w.nextAt.toISOString(), waiting };
}

/* ---- the locked setting: state, request, decision ---- */

async function settingRow(db, key) {
  const r = await db.query(`SELECT value, version FROM settings WHERE key = $1`, [key]);
  return r.rows.length ? { value: r.rows[0].value, version: Number(r.rows[0].version) } : { value: null, version: 0 };
}

const validRequest = (v) => v === null || (!!v && typeof v === "object" && !Array.isArray(v)
  && CADENCE_CHOICES.includes(Number(v.minutes)) && typeof v.by === "string" && typeof v.at === "string");

/* The Settings card's whole state, for whoever may open it: the pace and its version, any request
 * waiting, and what this person may do — change it (the owner), ask (the mail settings
 * capability), or only read it. */
export async function cadenceState(db, principal) {
  const row = await settingRow(db, CADENCE_KEY);
  const minutes = CADENCE_CHOICES.includes(Number(row.value)) ? Number(row.value) : CADENCE_DEFAULT;
  const reqRow = await settingRow(db, CADENCE_REQUEST_KEY);
  let pending = null;
  if (validRequest(reqRow.value) && reqRow.value) {
    const who = (await db.query(`SELECT name, preferred_name, email FROM people WHERE id = $1`, [reqRow.value.by])).rows[0];
    pending = { minutes: Number(reqRow.value.minutes), by: reqRow.value.by, at: reqRow.value.at,
      byName: (who && (who.preferred_name || who.name || who.email)) || "—" };
  }
  return { minutes, version: row.version, pending,
    isOwner: isCadenceOwner(principal), canRequest: !!principal && principal.has("settings.mail") };
}

function checkedMinutes(body) {
  const minutes = Number(body && body.minutes);
  if (!CADENCE_CHOICES.includes(minutes)) throw new SpillError("request.invalid", "the pace must be one of the choices");
  return minutes;
}

/* Ask for a pace change: one request at a time, never for the pace already in force. The request
 * changes nothing until it is approved. */
export async function requestCadence(db, principal, body) {
  if (!principal.has("settings.mail")) throw new SpillError("perm.denied", "your role cannot change mail settings", { status: 403 });
  const minutes = checkedMinutes(body);
  const state = await cadenceState(db, principal);
  if (state.isOwner) throw new SpillError("request.invalid", "the owner changes the pace directly");
  if (state.pending) throw new SpillError("request.invalid", "a request is already waiting");
  if (minutes === state.minutes) throw new SpillError("request.invalid", "that is the pace already");
  await setSetting(db, CADENCE_REQUEST_KEY, { minutes, by: principal.personId, at: new Date().toISOString() }, { actorId: principal.personId });
  await audit(db, { actorId: principal.personId, action: "settings.cadence_request", targetType: "setting", targetId: CADENCE_KEY, details: { minutes } });
  return cadenceState(db, principal);
}

/* Take back your own waiting request (the owner may clear any request by deciding it instead). */
export async function withdrawCadenceRequest(db, principal) {
  const state = await cadenceState(db, principal);
  if (!state.pending) throw new SpillError("request.invalid", "no request is waiting");
  if (state.pending.by !== principal.personId && !state.isOwner) throw new SpillError("perm.denied", "only the person who asked can withdraw it", { status: 403 });
  await setSetting(db, CADENCE_REQUEST_KEY, null, { actorId: principal.personId });
  await audit(db, { actorId: principal.personId, action: "settings.cadence_withdraw", targetType: "setting", targetId: CADENCE_KEY, details: { minutes: state.pending.minutes } });
  return cadenceState(db, principal);
}

/* The owner's decision: an approval sets the pace to what was asked, once; either way the
 * request is spent and the setting is locked again. */
export async function decideCadenceRequest(db, principal, body) {
  if (!isCadenceOwner(principal)) throw new SpillError("perm.denied", "only the site owner can decide a pace change", { status: 403 });
  const state = await cadenceState(db, principal);
  if (!state.pending) throw new SpillError("request.invalid", "no request is waiting");
  const approve = !!(body && body.approve);
  if (approve) await setSetting(db, CADENCE_KEY, state.pending.minutes, { actorId: principal.personId });
  await setSetting(db, CADENCE_REQUEST_KEY, null, { actorId: principal.personId });
  await audit(db, { actorId: principal.personId, action: "settings.cadence_decision", targetType: "setting", targetId: CADENCE_KEY,
    details: { approve, minutes: state.pending.minutes, requestedBy: state.pending.by } });
  return cadenceState(db, principal);
}

/* The owner changing the pace himself: direct, versioned like any setting save, and any waiting
 * request is spent — it asked about the old pace. */
export async function setCadence(db, principal, body) {
  if (!isCadenceOwner(principal)) throw new SpillError("perm.denied", "only the site owner can change the pace", { status: 403 });
  const minutes = checkedMinutes(body);
  const version = await setSetting(db, CADENCE_KEY, minutes, { actorId: principal.personId, expectedVersion: body && body.version });
  const state = await cadenceState(db, principal);
  if (state.pending) await setSetting(db, CADENCE_REQUEST_KEY, null, { actorId: principal.personId });
  await audit(db, { actorId: principal.personId, action: "settings.change", targetType: "setting", targetId: CADENCE_KEY, details: { version, via: "cadence" } });
  return cadenceState(db, principal);
}
