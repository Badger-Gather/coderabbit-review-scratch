/* The stranded-mail sweep (netlify/lib/mail/stranded-sweep.mjs; Nicholas, 13 December
 * 2026: "Allow one timed sweep for stranded mail only"). The proofs that matter:
 * a quiet sweep — no batch, or a batch still inside its wait — runs zero database
 * statements (the database handle is never even created) and fires no wake; a stranded
 * batch fires exactly the drain its count calls for; an unconfigured wake address is
 * beaten, never silent; and the database-awake guard's budget can refuse a firing.
 * An in-memory store and clock stand in for Netlify Blobs; the key pair and addresses
 * are fictional. */

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { useQuiet, stateNote, setStateNote } from "../netlify/lib/quiet.mjs";
import { resetConfig } from "../netlify/lib/config.mjs";
import { runStrandedMailSweep, SWEEP_COMPONENT, STRANDED_AFTER_MS } from "../netlify/lib/mail/stranded-sweep.mjs";

const noSleep = async () => {};

const LIVE = { secret: "live-secret-that-is-long-enough-0123456789", scopes: ["mail:transport"] };
const WAKE_URL = "https://script.example.invalid/macros/s/fictional/exec";
const BATCH_KEY = "mail-wake-batch";
const GUARD_KEY = "mail-stranded-sweep-guard";

function memoryStore() {
  const m = new Map();
  return {
    map: m,
    async get(key) { return m.has(key) ? structuredClone(m.get(key)) : null; },
    async setJSON(key, value) { m.set(key, structuredClone(value)); return { modified: true }; },
    async list({ prefix = "" } = {}) { return { blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; },
    async delete(key) { m.delete(key); },
  };
}

let store, calls, clock, dbCreations, fakeDb;
const fetchOk = async (url, opts) => { calls.push({ url, body: JSON.parse(opts.body) }); return { ok: true }; };
const makeDb = async () => { dbCreations++; return fakeDb; };

function setEnv(vars) {
  for (const k of ["SPILL_MAIL_WAKE_URL", "SPILL_MAIL_TRANSPORT", "SPILL_SERVICE_KEYS"]) delete process.env[k];
  Object.assign(process.env, vars);
  resetConfig();
}

beforeEach(() => {
  store = memoryStore();
  calls = [];
  clock = Date.parse("2026-12-13T12:00:00Z");
  dbCreations = 0;
  fakeDb = { queries: 0, async query() { this.queries++; return { rows: [] }; } };
  useQuiet({ store, now: () => clock });
  setEnv({ SPILL_MAIL_WAKE_URL: WAKE_URL, SPILL_MAIL_TRANSPORT: "apps_script", SPILL_SERVICE_KEYS: JSON.stringify({ "mail-key-1": LIVE }) });
});
afterEach(() => { useQuiet(); setEnv({}); });

const beatDetails = () => store.map.get(`hb/${SWEEP_COMPONENT}`).details;

test("quiet: a batch still inside its wait — no wake, and the database is never created", async () => {
  await setStateNote(BATCH_KEY, { openedAt: clock, count: 2 });
  const r = await runStrandedMailSweep({ fetchImpl: fetchOk, now: clock + 10 * 60 * 1000, makeDb, sleepImpl: noSleep });
  assert.equal(r.fired, false);
  assert.equal(r.reason, "waiting");
  assert.equal(calls.length, 0);
  assert.equal(dbCreations, 0);
  assert.equal(fakeDb.queries, 0);
  assert.equal(beatDetails().stranded, false);
});

test("quiet: no batch at all — no wake, and the database is never created", async () => {
  const r = await runStrandedMailSweep({ fetchImpl: fetchOk, now: clock, makeDb, sleepImpl: noSleep });
  assert.equal(r.fired, false);
  assert.equal(r.reason, "no-batch");
  assert.equal(calls.length, 0);
  assert.equal(dbCreations, 0);
  assert.equal(fakeDb.queries, 0);
});

test("stranded: a batch past thirty minutes fires exactly the drain its count calls for", async () => {
  await setStateNote(BATCH_KEY, { openedAt: clock - STRANDED_AFTER_MS - 60 * 1000, count: 3 });
  const r = await runStrandedMailSweep({ fetchImpl: fetchOk, now: clock, makeDb, sleepImpl: noSleep });
  assert.equal(r.fired, true);
  assert.equal(r.drained, true);
  assert.equal(calls.length, 1); // 3 messages, one claim of up to 10 per run: one wake
  assert.equal(calls[0].url, WAKE_URL);
  assert.deepEqual(calls[0].body, { keyId: "mail-key-1", keySecret: LIVE.secret });
  assert.equal(dbCreations, 1); // the handle exists only on this path…
  assert.ok(fakeDb.queries > 0); // …and the drain used it to open the send window
  assert.deepEqual(await stateNote(BATCH_KEY), { openedAt: 0, count: 0 }); // the batch closed
  assert.equal(beatDetails().fired, true);
  assert.equal(beatDetails().count, 3);
});

test("unconfigured: no wake address — the sweep beats it, fires nothing, touches no database", async () => {
  setEnv({ SPILL_MAIL_TRANSPORT: "apps_script", SPILL_SERVICE_KEYS: JSON.stringify({ "mail-key-1": LIVE }) });
  await setStateNote(BATCH_KEY, { openedAt: clock - STRANDED_AFTER_MS - 60 * 1000, count: 3 });
  const r = await runStrandedMailSweep({ fetchImpl: fetchOk, now: clock, makeDb, sleepImpl: noSleep });
  assert.equal(r.fired, false);
  assert.equal(r.reason, "unconfigured");
  assert.equal(calls.length, 0);
  assert.equal(dbCreations, 0);
  assert.equal(beatDetails().unconfigured, true);
});

test("the guard: a seventh episode inside the hour is refused — no wake, no database", async () => {
  const episodes = [50, 40, 30, 20, 12, 6].map((min) => clock - min * 60 * 1000);
  await setStateNote(GUARD_KEY, { episodes, lastDbAt: clock - 6 * 60 * 1000, breaches: 0, lastBreachAt: 0 });
  await setStateNote(BATCH_KEY, { openedAt: clock - STRANDED_AFTER_MS - 60 * 1000, count: 3 });
  const r = await runStrandedMailSweep({ fetchImpl: fetchOk, now: clock, makeDb, sleepImpl: noSleep });
  assert.equal(r.fired, false);
  assert.equal(r.reason, "guard");
  assert.equal(calls.length, 0);
  assert.equal(dbCreations, 0);
  assert.equal((await stateNote(GUARD_KEY)).breaches, 1);
  assert.equal(beatDetails().guardRefused, true);
});

test("the guard: a second firing inside the episode gap joins the open episode", async () => {
  await setStateNote(BATCH_KEY, { openedAt: clock - STRANDED_AFTER_MS - 60 * 1000, count: 1 });
  const first = await runStrandedMailSweep({ fetchImpl: fetchOk, now: clock, makeDb, sleepImpl: noSleep });
  assert.equal(first.fired, true);
  await setStateNote(BATCH_KEY, { openedAt: clock + 60 * 1000 - STRANDED_AFTER_MS - 60 * 1000, count: 1 });
  const second = await runStrandedMailSweep({ fetchImpl: fetchOk, now: clock + 60 * 1000, makeDb, sleepImpl: noSleep });
  assert.equal(second.fired, true);
  assert.equal(calls.length, 2);
  assert.equal((await stateNote(GUARD_KEY)).episodes.length, 1);
});

test("the scheduled function names its half-hour cadence and states the sweep's caller ID", async () => {
  const src = readFileSync(new URL("../netlify/functions/mail-sweep.mjs", import.meta.url), "utf8");
  assert.match(src, /schedule: "\*\/30 \* \* \* \*"/);
  assert.match(src, /recordCaller/);
  assert.match(src, /SWEEP_CALLER_ID/);
});
