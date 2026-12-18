/* The database-awake guard (netlify/lib/db-awake-guard.mjs; Nicholas, 13 December 2026):
 * a non-interactive caller that reaches the database on a steady cadence is cut to a
 * quiet answer before any database statement, at most six database episodes per
 * caller per rolling hour; bursts count once; signed-in people are never guarded.
 * Unit proofs run on an in-memory Blobs store and a fake clock; the door proof runs
 * through the real router against a fresh database and counts service_nonces — the
 * quiet suite's own proof of whether a call reached the database
 * (test/quiet-path.test.mjs). Fictional callers only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, service, SERVICE, sql } from "./helpers.mjs";

const TECH = "taylor.brooks@example.org";
const MIN = 60 * 1000;

function memoryStore() {
  const m = new Map();
  return {
    keys: () => [...m.keys()],
    async get(key) { return m.has(key) ? structuredClone(m.get(key)) : null; },
    async getWithMetadata(key) { return m.has(key) ? { data: structuredClone(m.get(key)), etag: "e1" } : null; },
    async setJSON(key, value) { m.set(key, structuredClone(value)); return { modified: true }; },
    async list({ prefix = "" } = {}) { return { blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; },
    async delete(key) { m.delete(key); },
  };
}

let guard, callerLog;
let clock = Date.parse("2026-12-13T12:00:00Z");
const now = () => clock;

before(async () => {
  guard = await import("../netlify/lib/db-awake-guard.mjs");
  callerLog = await import("../netlify/lib/caller-log.mjs");
});
after(() => { guard.useDbAwakeGuard(); callerLog.useCallerLog(); });

test("config: the budget and the caller list live in the one named place", () => {
  assert.equal(guard.DB_AWAKE_GUARD.maxEpisodesPerHour, 6);
  assert.equal(guard.DB_AWAKE_GUARD.episodeGapMs, 5 * MIN);
  assert.equal(guard.DB_AWAKE_GUARD.windowMs, 60 * MIN);
  for (const id of ["netlify-worker", "netlify-sync", "mail-transport", "mail-wake", "mailStrandedSweep", "workbook-sync", "identity-sync"]) {
    assert.ok(guard.DB_AWAKE_GUARD.callers.includes(id), `${id} is a guarded caller`);
  }
});

test("(a) a five-minute-cadence caller is cut within the first hour", async () => {
  guard.useDbAwakeGuard({ store: memoryStore(), now });
  clock = Date.parse("2026-12-13T12:00:00Z");
  for (let i = 0; i < 6; i++) {
    const r = await guard.guardDbEpisode("netlify-worker");
    assert.equal(r.allowed, true, `episode ${i + 1} is allowed`);
    assert.equal(r.episode, true, "each cadence call starts a new episode");
    clock += 5 * MIN;
  }
  // Thirty minutes in: the seventh episode in the rolling hour is refused.
  const cut = await guard.guardDbEpisode("netlify-worker");
  assert.deepEqual([cut.allowed, cut.episodes], [false, 6]);
  clock += 5 * MIN;
  assert.equal((await guard.guardDbEpisode("netlify-worker")).allowed, false, "still refused inside the hour");
  const [row] = (await guard.guardStatus()).filter((r) => r.callerId === "netlify-worker");
  assert.equal(row.episodesLastHour, 6);
  assert.equal(row.breaches, 2, "each refusal is recorded in the guard state");
  // The window rolls: an hour after the first episode, a call is allowed again.
  clock = Date.parse("2026-12-13T13:01:00Z");
  assert.equal((await guard.guardDbEpisode("netlify-worker")).allowed, true);
});

test("(c) a burst drain counts as one episode — fifty messages, five wakes", async () => {
  guard.useDbAwakeGuard({ store: memoryStore(), now });
  clock = Date.parse("2026-12-13T12:00:00Z");
  // Fifty queued messages wake the transport five times (ten per wake, batches
  // inside a few minutes): five database calls, one episode.
  for (let wake = 0; wake < 5; wake++) {
    const r = await guard.guardDbEpisode("mail-wake");
    assert.equal(r.allowed, true);
    assert.equal(r.episodes, 1, "every wake inside the burst joins the open episode");
    clock += 1 * MIN;
  }
  // The same burst logic holds for the claims the wakes cause at the service door.
  for (let i = 0; i < 10; i++) {
    const r = await guard.guardDbEpisode("mail-transport");
    assert.equal(r.episodes, 1);
    clock += 30 * 1000;
  }
});

test("quiet answers count no episode, and a Blobs failure never blocks a caller", async () => {
  // No store at all (a laptop, tests without Blobs): the guard cannot count, so
  // it lets the call through — a Blobs outage must not stop mail or syncs.
  guard.useDbAwakeGuard({ store: null, now });
  assert.equal((await guard.guardDbEpisode("mail-transport")).allowed, true);
  const fail = async () => { throw new Error("fictional Blobs outage"); };
  guard.useDbAwakeGuard({ store: { get: fail, setJSON: fail, list: fail, delete: fail }, now });
  assert.equal((await guard.guardDbEpisode("mail-transport")).allowed, true);
  assert.equal((await guard.guardCheck("mail-transport")).blocked, false);
});

test("the guarded quiet reply is the op's own no-work shape", () => {
  assert.deepEqual(guard.guardedQuietReply("mail.claim", {}), { quiet: true, guarded: true, messages: [] });
  assert.deepEqual(guard.guardedQuietReply("sync.pull", { cursor: 42 }), { quiet: true, guarded: true, cursor: "42", more: false, changes: [] });
  assert.deepEqual(guard.guardedQuietReply("mail.result", {}), { quiet: true, guarded: true });
});

/* ---- The door proof: through the real router, against a fresh database ---- */

let db, tech;
const nonces = async () => (await sql(`SELECT COUNT(*)::int AS n FROM service_nonces`))[0].n;

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  tech = await sessionFor(TECH);
});
after(async () => { await db.close(); await closeAdmin(); });

test("(a)+(d) the service door cuts a cadence caller to quiet and the database is never touched after the cut", async () => {
  guard.useDbAwakeGuard({ store: memoryStore(), now });
  callerLog.useCallerLog({ store: memoryStore(), now });
  clock = Date.parse("2026-12-13T12:00:00Z");
  // readiness.events has no quiet answer: every allowed call reaches the database
  // (and records its nonce there). Its signed key's scope proves "workbook-sync".
  for (let i = 0; i < 6; i++) {
    const beforeCount = await nonces();
    const r = await service("readiness.events", { events: [] }, SERVICE.sync);
    assert.equal(r.ok, true, `call ${i + 1} runs`);
    assert.ok((await nonces()) > beforeCount, `call ${i + 1} reached the database`);
    clock += 5 * MIN;
  }
  const atCut = await nonces();
  const cut = await service("readiness.events", { events: [] }, SERVICE.sync);
  assert.deepEqual([cut.ok, cut.quiet, cut.guarded], [true, true, true], "the seventh call answers quiet, not an error");
  assert.equal(await nonces(), atCut, "(d) after the cut the database is never touched — no nonce is recorded");
  clock += 5 * MIN;
  const still = await service("readiness.events", { events: [] }, SERVICE.sync);
  assert.equal(still.guarded, true);
  assert.equal(await nonces(), atCut, "and it stays untouched while the caller is over budget");
  // The refusal stands in the Caller Log, with the caller ID, for the owner to see.
  const rows = await callerLog.callerRows();
  const refusal = rows.find((r) => r.action === "db-awake-guard.refused");
  assert.ok(refusal, "the refusal is recorded in the Caller Log");
  assert.equal(refusal.callerId, "workbook-sync");
  assert.ok(refusal.count >= 1, "with its count");
  const [status] = (await guard.guardStatus()).filter((r) => r.callerId === "workbook-sync");
  assert.equal(status.episodesLastHour, 6);
  assert.ok(status.breaches >= 1);
});

test("(b) a signed-in person's requests are never guarded", async () => {
  // The workbook-sync caller above is over budget; a signed-in person's portal
  // requests run as before — the guard is not on their door at all.
  const r = await api("ops.health", {}, { cookie: tech });
  assert.equal(r.ok, true);
  const me = await api("me", {}, { cookie: tech });
  assert.equal(me.ok, true);
});
