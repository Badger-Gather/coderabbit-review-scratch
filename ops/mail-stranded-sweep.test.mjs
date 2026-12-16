/* Stranded-mail sweep — the one timed exception, and its manners.
 * Run:  BSI_LOCAL_DB=1 node --test ops/mail-stranded-sweep.test.mjs
 *
 * Nicholas's ruling (13 December 2026): "Allow one timed sweep for stranded mail
 * only." The wake (netlify/lib/mailwake.mjs) checks its batch's age only when a
 * later queue event arrives, so this sweep (netlify/lib/mailsweep.mjs, fired
 * every thirty minutes by netlify/functions/mail-stranded-sweep.mjs) reads the
 * batch note in the quiet store and fires the normal wake only when the oldest
 * due message has waited past thirty minutes. The proofs that matter: a quiet
 * sweep — no batch, or a batch still inside its wait — fires no wake, and the
 * sweep's source carries no database import and no SQL at all (the quiet path
 * runs zero database statements by construction, scanned here the way
 * suite_creditlog scans its own recorder); a stranded batch fires exactly the
 * drain its count calls for; an unconfigured wake address is beaten, never
 * silent (finding S7); and the database-awake guard's budget can refuse a
 * firing. The fake store below is the quiet seam's in-memory stand-in, the
 * same one the wake's batching tests use. */
process.env.BSI_LOCAL_DB = "1";

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { runStrandedMailSweep, SWEEP_CALLER_ID, STRANDED_AFTER_MS } = await import("../netlify/lib/mailsweep.mjs");
const { useQuiet } = await import("../netlify/lib/quiet.mjs");
const { classify } = await import("../netlify/lib/callerlog.mjs");

const WAKE_URL = "https://script.google.com/macros/s/TEST-DEPLOYMENT/exec";
const KEY = "test-key-test-key-test-key-42";
const BATCH_KEY = "mailwake/batch";
const GUARD_KEY = "mailsweep/guard";
let calls = [];
let responder = async () => ({ ok: true, status: 200 });

function stub() {
  calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return responder(url, init); };
}
function configure(url, key) {
  if (url === null) delete process.env.MAIL_SENDER_WAKE_URL; else process.env.MAIL_SENDER_WAKE_URL = url;
  if (key === null) delete process.env.MAIL_TRANSPORT_KEY; else process.env.MAIL_TRANSPORT_KEY = key;
}
function fakeStore() {
  const map = new Map();
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async setJSON(k, v) { map.set(k, JSON.parse(JSON.stringify(v))); },
    async delete(k) { map.delete(k); },
  };
}
const beatDetails = (store) => store.map.get("hb/mailsweep").details;

test("quiet: a batch still inside its wait — no wake fired", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    store.map.set(BATCH_KEY, { firstQueuedAt: Date.now() - 10 * 60 * 1000, count: 2 });
    const r = await runStrandedMailSweep({ now: Date.now() });
    assert.equal(r.fired, false);
    assert.equal(r.reason, "waiting");
    assert.equal(calls.length, 0);
    assert.equal(beatDetails(store).stranded, false);
  } finally { useQuiet(); }
});

test("quiet: no batch at all — no wake fired", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    const r = await runStrandedMailSweep({ now: Date.now() });
    assert.equal(r.fired, false);
    assert.equal(r.reason, "no-batch");
    assert.equal(calls.length, 0);
  } finally { useQuiet(); }
});

test("stranded: a batch past thirty minutes fires exactly the drain its count calls for", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    store.map.set(BATCH_KEY, { firstQueuedAt: Date.now() - STRANDED_AFTER_MS - 60 * 1000, count: 25 });
    const r = await runStrandedMailSweep({ now: Date.now() });
    assert.equal(r.fired, true);
    assert.equal(r.drained, true);
    /* 25 messages, one claim of 10 per sender run: the fired wake drains —
       it POSTs three times, not once. */
    assert.equal(calls.length, 3);
    assert.equal(calls[0].url, WAKE_URL);
    assert.deepEqual(JSON.parse(calls[0].init.body), { key: KEY });
    assert.equal(store.map.has(BATCH_KEY), false); // the wake closed the batch
    assert.equal(beatDetails(store).fired, true);
    assert.equal(beatDetails(store).rows, 25);
  } finally { useQuiet(); }
});

test("unconfigured: no wake address — the sweep beats it and fires nothing", async () => {
  stub(); configure(null, null);
  const store = fakeStore(); useQuiet({ store });
  try {
    store.map.set(BATCH_KEY, { firstQueuedAt: Date.now() - STRANDED_AFTER_MS - 60 * 1000, count: 3 });
    const r = await runStrandedMailSweep({ now: Date.now() });
    assert.equal(r.fired, false);
    assert.equal(r.reason, "unconfigured");
    assert.equal(calls.length, 0);
    assert.equal(beatDetails(store).unconfigured, true);
  } finally { useQuiet(); }
});

test("the guard: a seventh episode inside the hour is refused — no wake fired", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    const t = Date.now();
    const episodes = [50, 40, 30, 20, 12, 6].map((min) => t - min * 60 * 1000);
    store.map.set(GUARD_KEY, { episodes, lastDbAt: t - 6 * 60 * 1000, breaches: 0, lastBreachAt: 0 });
    store.map.set(BATCH_KEY, { firstQueuedAt: t - STRANDED_AFTER_MS - 60 * 1000, count: 3 });
    const r = await runStrandedMailSweep({ now: t });
    assert.equal(r.fired, false);
    assert.equal(r.reason, "guard");
    assert.equal(calls.length, 0);
    assert.equal(store.map.get(GUARD_KEY).breaches, 1);
    assert.equal(beatDetails(store).guardRefused, true);
  } finally { useQuiet(); }
});

test("the sweep's source carries no database import and no SQL", async () => {
  const src = readFileSync(new URL("../netlify/lib/mailsweep.mjs", import.meta.url), "utf8");
  assert.ok(!/from\s+["'][^"']*db\.mjs["']/.test(src), "mailsweep.mjs must not import a database module");
  assert.ok(!/\bSELECT\b|\bINSERT INTO\b|\bUPDATE\s+\w+\s+SET\b/.test(src), "mailsweep.mjs must not carry SQL");
});

test("the scheduled function names its half-hour cadence; the caller is registered", async () => {
  const src = readFileSync(new URL("../netlify/functions/mail-stranded-sweep.mjs", import.meta.url), "utf8");
  assert.match(src, /schedule: "\*\/30 \* \* \* \*"/);
  const cls = classify(SWEEP_CALLER_ID, "", SWEEP_CALLER_ID);
  assert.equal(cls.known, true);
  assert.equal(cls.everyMin, 30);
});
