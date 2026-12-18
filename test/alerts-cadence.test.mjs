/* Stage 05 of the cross-family audit (4 December 2026), fixed the same day: two alerts cried wolf
 * because neither allowed for the send pace (lib/mail/cadence.mjs).
 *
 *   SW-01  scheduler.silent fired at SILENT_MINUTES (30) while the due gate (NC-1) itself lets a
 *          finished run sleep a full pace - 30 or 60 minutes - before the next run can refresh
 *          the worker's success stamp. The alert now measures past the gate: a gap is silence
 *          only when it runs past the pace in force plus SILENCE_GRACE_MINUTES.
 *   SW-02  mail.stalled counted any email due more than STALL_MINUTES ago, though the batch
 *          window may legitimately hold it until a pace after the last release. An email is
 *          stalled only once the window has stood open for STALL_MINUTES with it still untaken.
 *
 * Both directions are pinned here: no alert while the pace explains the wait, an alert once it
 * cannot. Fictional people and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, setSettingRaw } from "./helpers.mjs";

let db;
const NOW = new Date();
const minsAgo = (m) => new Date(NOW.getTime() - m * 60000);

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
});
after(async () => { await db.close(); await closeAdmin(); });

const inTx = async (fn) => (await import("../netlify/lib/db.mjs")).tx(fn);
const kindsAt = async (now) =>
  (await (await import("../netlify/lib/domain/alerts.mjs")).alertsNow((await import("../netlify/lib/db.mjs")).viaPool(), now)).map((a) => a.kind);

async function setEnv(vars) {
  for (const [k, v] of Object.entries(vars)) { if (v === null) delete process.env[k]; else process.env[k] = v; }
  (await import("../netlify/lib/config.mjs")).resetConfig();
}

async function workerSuccessAt(t) {
  if (t === null) { await sql(`DELETE FROM integration_status WHERE component = 'worker'`); return; }
  await sql(`INSERT INTO integration_status (component, last_success_at, last_attempt_at) VALUES ('worker', $1, $1)
             ON CONFLICT (component) DO UPDATE SET last_success_at = $1, last_attempt_at = $1`, [t]);
}

async function releaseAt(t) {
  const { markReleased } = await import("../netlify/lib/mail/cadence.mjs");
  if (t === null) { await sql(`DELETE FROM integration_status WHERE component = 'mail.release'`); return; }
  await inTx((d) => markReleased(d, t));
}

let tag = 0;
async function queuedDueAt(t) {
  const { enqueue } = await import("../netlify/lib/mail/queue.mjs");
  const morgan = (await sql(`SELECT id FROM people WHERE email = 'morgan.lee@example.org'`))[0].id;
  const q = await inTx((d) => enqueue(d, { kind: "applications_digest", dedupeKey: `s05-alerts:${++tag}`, recipient: { kind: "person", ref: morgan }, vars: {} }));
  await sql(`UPDATE outbound_messages SET not_before = $2 WHERE id = $1`, [q.id, t]);
  return q.id;
}

/* ---------------------------------------------------------------- SW-01: the scheduler */

test("scheduler.silent: a gap the due gate explains is not silence; a longer one is", async () => {
  await setEnv({ SPILL_SCHEDULER_ENABLED: "1" });
  try {
    await setSettingRaw("mail.send_cadence", 60);
    await workerSuccessAt(minsAgo(40));
    assert.ok(!(await kindsAt(NOW)).includes("scheduler.silent"), "pace 60: a run 40 minutes ago is inside the gate's own sleep");
    await workerSuccessAt(minsAgo(65));
    assert.ok(!(await kindsAt(NOW)).includes("scheduler.silent"), "pace 60: even 65 minutes is the pace plus the tick");
    await workerSuccessAt(minsAgo(90));
    assert.ok((await kindsAt(NOW)).includes("scheduler.silent"), "pace 60: 90 minutes is past the pace plus the grace - a real stall");

    await setSettingRaw("mail.send_cadence", 30);
    await workerSuccessAt(minsAgo(40));
    assert.ok(!(await kindsAt(NOW)).includes("scheduler.silent"), "pace 30: a run 40 minutes ago is the pace plus the tick and the run");
    await workerSuccessAt(minsAgo(50));
    assert.ok((await kindsAt(NOW)).includes("scheduler.silent"), "pace 30: 50 minutes is past the pace plus the grace - a real stall");

    await workerSuccessAt(null);
    assert.ok((await kindsAt(NOW)).includes("scheduler.silent"), "switched on and never run: silent");
  } finally {
    await setEnv({ SPILL_SCHEDULER_ENABLED: null });
    await setSettingRaw("mail.send_cadence", 30);
  }
});

/* ---------------------------------------------------------------- SW-02: stalled mail */

test("mail.stalled: mail the pace is holding is not stalled; mail an open window leaves is", async () => {
  await sql(`DELETE FROM outbound_messages`);
  await setSettingRaw("mail.send_cadence", 60);

  // The audit's own case: a release 35 minutes ago, the window shut for another 25, a message
  // due 35 minutes ago queued behind the gate - waiting exactly as the pace intends.
  await releaseAt(minsAgo(35));
  await queuedDueAt(minsAgo(35));
  assert.ok(!(await kindsAt(NOW)).includes("mail.stalled"), "pace 60, window shut: not stalled");

  // The window has stood open for 40 minutes and the message, due 50 minutes ago, is still
  // untaken: the pace no longer explains it.
  await releaseAt(minsAgo(100));
  assert.ok((await kindsAt(NOW)).includes("mail.stalled"), "pace 60, window long open, still queued: stalled");

  // A message that only just came due into the open window has not waited long enough.
  await sql(`DELETE FROM outbound_messages`);
  await queuedDueAt(minsAgo(10));
  assert.ok(!(await kindsAt(NOW)).includes("mail.stalled"), "due 10 minutes ago: not yet stalled");

  // Pace 30: the window opened 5 minutes ago; a message due 35 minutes ago is the pace's
  // doing, not a stall. Once the window has stood open half an hour, it is a stall.
  await sql(`DELETE FROM outbound_messages`);
  await setSettingRaw("mail.send_cadence", 30);
  await releaseAt(minsAgo(35));
  await queuedDueAt(minsAgo(35));
  assert.ok(!(await kindsAt(NOW)).includes("mail.stalled"), "pace 30, window just opened: not stalled");
  await releaseAt(minsAgo(70));
  assert.ok((await kindsAt(NOW)).includes("mail.stalled"), "pace 30, window open 40 minutes, still queued: stalled");

  // No release on record: the window has stood open from the start, so a long-due message is
  // stalled exactly as it was before the pace existed.
  await sql(`DELETE FROM outbound_messages`);
  await releaseAt(null);
  await queuedDueAt(minsAgo(60));
  assert.ok((await kindsAt(NOW)).includes("mail.stalled"), "no release ever, due an hour ago: stalled");

  await sql(`DELETE FROM outbound_messages`);
  await setSettingRaw("mail.send_cadence", 30);
});
