/* Waking the Mail Transport in batches (netlify/lib/mail/wake.mjs; the owner, 13 December
 * 2026): queue events open and join a Blobs batch, a wake fires at 10 due messages or
 * after 15 minutes, and a burst drains through wakes chained by the transport's claim
 * check-ins — never more than one wake per request, each wake judged dispatched rather
 * than by its HTTP answer. An in-memory store and clock stand in for Netlify Blobs; the
 * key pair and addresses are fictional. */

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { useQuiet } from "../netlify/lib/quiet.mjs";
import { resetConfig } from "../netlify/lib/config.mjs";
import { noteMailQueued, wakeMailTransportNow, noteTransportClaim, liveTransportKey, BATCH_MAX, BATCH_WINDOW_MS, DRAIN_MAX_WAKES, DRAIN_RESUME_MS, WAKE_COMPONENT } from "../netlify/lib/mail/wake.mjs";

const LIVE = { secret: "live-secret-that-is-long-enough-0123456789", scopes: ["mail:transport"] };
const TESTK = { secret: "test-secret-that-is-long-enough-0123456789", scopes: ["mail:test"] };
const WAKE_URL = "https://script.example.invalid/macros/s/fictional/exec";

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

let store, calls, clock;
const fetchOk = async (url, opts) => { calls.push({ url, body: JSON.parse(opts.body) }); return { ok: true }; };
const fetchBad = async () => { throw new Error("network down"); };
const note = () => store.map.get("state/mail-wake-batch");
const beatDetails = () => store.map.get(`hb/${WAKE_COMPONENT}`).details;

function setEnv(vars) {
  for (const k of ["SPILL_MAIL_WAKE_URL", "SPILL_MAIL_TRANSPORT", "SPILL_SERVICE_KEYS"]) delete process.env[k];
  Object.assign(process.env, vars);
  resetConfig();
}

beforeEach(() => {
  store = memoryStore();
  calls = [];
  clock = Date.parse("2026-12-13T12:00:00Z");
  useQuiet({ store, now: () => clock });
  setEnv({ SPILL_MAIL_WAKE_URL: WAKE_URL, SPILL_MAIL_TRANSPORT: "apps_script", SPILL_SERVICE_KEYS: JSON.stringify({ "mail-key-1": LIVE, "test-key-1": TESTK }) });
});
afterEach(() => { useQuiet(); setEnv({}); });

test("unconfigured: no wake, no batch state, nothing changes", async () => {
  setEnv({ SPILL_MAIL_TRANSPORT: "apps_script", SPILL_SERVICE_KEYS: JSON.stringify({ "mail-key-1": LIVE }) });
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock }), false);
  assert.equal(calls.length, 0);
  assert.deepEqual([...store.map.keys()], []);
});

test("a burst batches: the first events only count, the tenth wakes once with the live key", async () => {
  for (let i = 0; i < BATCH_MAX - 1; i++) {
    assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock }), false);
  }
  assert.equal(calls.length, 0);
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock }), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, WAKE_URL);
  assert.deepEqual(calls[0].body, { keyId: "mail-key-1", keySecret: LIVE.secret });
  assert.equal(beatDetails().ok, true);
  assert.equal(beatDetails().batched, BATCH_MAX);
  // The batch closed on dispatch: its messages are the drain's now (owed), and the next
  // event only accumulates. The claim check-in is what settles the drain.
  assert.equal(note().count, 0);
  assert.equal(note().owed, BATCH_MAX);
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock }), false);
  assert.equal(calls.length, 1);
  assert.equal(await noteTransportClaim(null, { claimed: BATCH_MAX, fetchImpl: fetchOk, now: clock }), false);
  assert.equal(note().owed, 0);
  assert.equal(note().count, 1);
});

test("the window: a later queue event after 15 minutes fires the wake for the waiting batch", async () => {
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock }), false);
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock + BATCH_WINDOW_MS - 1 }), false);
  assert.equal(calls.length, 0);
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock + BATCH_WINDOW_MS }), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.keyId, "mail-key-1");
});

test("a failed wake keeps the batch open, so the next event tries again at once", async () => {
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock }), false);
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchBad, now: clock + BATCH_WINDOW_MS }), false);
  assert.equal(beatDetails().ok, false);
  // Nothing was dispatched, so the drain never started: the messages stay owed to it with
  // no dispatch on record, and the next event replaces the lost wake at once.
  assert.equal(note().owed, 2);
  assert.equal(note().wakes, 0);
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock + BATCH_WINDOW_MS + 1 }), true);
  assert.equal(calls.length, 1);
});

test("only a test key configured: no wake and no state", async () => {
  setEnv({ SPILL_MAIL_WAKE_URL: WAKE_URL, SPILL_MAIL_TRANSPORT: "apps_script", SPILL_SERVICE_KEYS: JSON.stringify({ "test-key-1": TESTK }) });
  assert.equal(liveTransportKey(), null);
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock }), false);
  assert.equal(calls.length, 0);
  assert.deepEqual([...store.map.keys()], []);
});

test("Send Now: fires at once, however young the batch is", async () => {
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock }), false);
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock }), false);
  assert.equal(calls.length, 0);
  assert.equal(await wakeMailTransportNow({ fetchImpl: fetchOk, now: clock }), true);
  assert.equal(calls.length, 1);
  assert.equal(beatDetails().batched, 2);
  // The press's messages are the drain's until the claim check-in settles them; after it,
  // the next queue event opens a fresh batch.
  assert.equal(await noteTransportClaim(null, { claimed: 2, fetchImpl: fetchOk, now: clock }), false);
  assert.equal(note().owed, 0);
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock }), false);
  assert.equal(calls.length, 1);
});

test("no Blobs to keep the batch in: the wake fires at once rather than not at all", async () => {
  useQuiet();
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock }), true);
  assert.equal(calls.length, 1);
});

test("W1: a wake whose answer outlasts the timeout still counts as dispatched", async () => {
  let attempts = 0;
  const fetchSlow = async () => {
    attempts++;
    const e = new Error("The operation timed out");
    e.name = "TimeoutError";
    throw e;
  };
  for (let i = 0; i < BATCH_MAX - 1; i++) {
    assert.equal(await noteMailQueued(null, { fetchImpl: fetchSlow, now: clock }), false);
  }
  // The transport is working — its answer simply takes longer than the fetch waits — so
  // the wake counts as dispatched and the batch advances instead of refiring.
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchSlow, now: clock }), true);
  assert.equal(attempts, 1);
  assert.equal(beatDetails().ok, true);
  assert.equal(beatDetails().dispatched, true);
  assert.equal(note().owed, BATCH_MAX);
  assert.equal(await noteTransportClaim(null, { claimed: BATCH_MAX, fetchImpl: fetchOk, now: clock }), false);
  assert.equal(note().owed, 0);
});

test("SEC4: an { ok: false } answer is a refusal — the wake failed and the batch stays open", async () => {
  const fetchRefused = async (url, opts) => {
    calls.push({ url, body: JSON.parse(opts.body) });
    return { ok: true, json: async () => ({ ok: false, error: "unauthorised" }) };
  };
  for (let i = 0; i < BATCH_MAX - 1; i++) {
    assert.equal(await noteMailQueued(null, { fetchImpl: fetchRefused, now: clock }), false);
  }
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchRefused, now: clock }), false);
  assert.equal(calls.length, 1);
  assert.equal(beatDetails().ok, false);
  assert.equal(beatDetails().refused, true);
  // The next event retries the wake at once (nothing was ever dispatched).
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock }), true);
  assert.equal(calls.length, 2);
});

test("S5: future-dated mail does not count towards the trigger", async () => {
  for (let i = 0; i < 12; i++) {
    assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock, add: 0 }), false);
  }
  assert.equal(calls.length, 0);
  assert.equal(store.map.has("state/mail-wake-batch"), false);
  for (let i = 0; i < BATCH_MAX - 1; i++) {
    assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock }), false);
  }
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock, add: 0 }), false);
  assert.equal(calls.length, 0);
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock }), true);
  assert.equal(calls.length, 1);
  assert.equal(beatDetails().batched, BATCH_MAX);
});

test("a 50-message burst drains in five wakes, chained by the claim check-ins", async () => {
  // The transport is down while 50 messages queue up inside five minutes: the batch
  // reaches its fire point at the tenth event and every later event retries the wake.
  for (let i = 0; i < 49; i++) {
    assert.equal(await noteMailQueued(null, { fetchImpl: fetchBad, now: clock + i * 1000 }), false);
  }
  assert.equal(calls.length, 0);
  // The fiftieth event finds the transport answering: exactly one wake leaves this
  // request — the drain is chained from here, never awaited whole (W3).
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock + 49 * 1000 }), true);
  assert.equal(calls.length, 1);
  // Each claim check-in dispatches exactly one more wake until the drain completes.
  for (let c = 0; c < 4; c++) {
    assert.equal(await noteTransportClaim(null, { claimed: 10, fetchImpl: fetchOk, now: clock + 50 * 1000 }), true);
  }
  assert.equal(calls.length, 5);
  assert.equal(await noteTransportClaim(null, { claimed: 10, fetchImpl: fetchOk, now: clock + 50 * 1000 }), false);
  assert.equal(calls.length, 5);
  assert.equal(note().owed, 0);
  assert.equal(note().count, 0);
});

test("Send Now drains the whole due queue through the claim chain, not just the first claim", async () => {
  assert.equal(await wakeMailTransportNow({ fetchImpl: fetchOk, count: 25, now: clock }), true);
  assert.equal(calls.length, 1);
  assert.equal(await noteTransportClaim(null, { claimed: 10, fetchImpl: fetchOk, now: clock }), true);
  assert.equal(calls.length, 2);
  assert.equal(await noteTransportClaim(null, { claimed: 10, fetchImpl: fetchOk, now: clock }), true);
  assert.equal(calls.length, 3);
  assert.equal(await noteTransportClaim(null, { claimed: 5, fetchImpl: fetchOk, now: clock }), false);
  assert.equal(calls.length, 3);
  assert.equal(note().owed, 0);
});

test("the ceiling: a drain stops at DRAIN_MAX_WAKES wakes and the remainder returns to the batch", async () => {
  // 250 due at a press: the drain dispatches one wake now and one per claim check-in.
  assert.equal(await wakeMailTransportNow({ fetchImpl: fetchOk, count: 250, now: clock }), true);
  assert.equal(calls.length, 1);
  for (let c = 0; c < DRAIN_MAX_WAKES - 1; c++) {
    assert.equal(await noteTransportClaim(null, { claimed: 10, fetchImpl: fetchOk, now: clock }), true);
  }
  assert.equal(calls.length, DRAIN_MAX_WAKES);
  // The twentieth claim settles the 200th message; the drain is at its ceiling, so the
  // uncovered 50 return to the open batch and the ceiling is recorded in the beat.
  assert.equal(await noteTransportClaim(null, { claimed: 10, fetchImpl: fetchOk, now: clock }), false);
  assert.equal(calls.length, DRAIN_MAX_WAKES);
  assert.equal(beatDetails().ceiling, true);
  assert.equal(note().owed, 0);
  assert.equal(note().count, 50);
  // The next queue event starts a new drain for the remainder.
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock + 1000 }), true);
  assert.equal(calls.length, DRAIN_MAX_WAKES + 1);
});

test("a failed continuation wake stalls the drain; a later queue event replaces it", async () => {
  assert.equal(await wakeMailTransportNow({ fetchImpl: fetchOk, count: 25, now: clock }), true);
  assert.equal(calls.length, 1);
  // The first claim checks in, but the continuation wake it should dispatch never goes out.
  assert.equal(await noteTransportClaim(null, { claimed: 10, fetchImpl: fetchBad, now: clock + 1000 }), false);
  assert.equal(note().owed, 15);
  // A queue event while the drain was recently active does not replace the wake...
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock + 2000, add: 0 }), false);
  assert.equal(calls.length, 1);
  // ...but once the drain has been quiet for DRAIN_RESUME_MS, an event replaces it, and
  // the chain finishes the drain.
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock + 1000 + DRAIN_RESUME_MS, add: 0 }), true);
  assert.equal(calls.length, 2);
  assert.equal(await noteTransportClaim(null, { claimed: 10, fetchImpl: fetchOk, now: clock + 1000 + DRAIN_RESUME_MS }), true);
  assert.equal(calls.length, 3);
  assert.equal(await noteTransportClaim(null, { claimed: 5, fetchImpl: fetchOk, now: clock + 1000 + DRAIN_RESUME_MS }), false);
  assert.equal(note().owed, 0);
});

test("a claim that hands out nothing ends the drain and returns the owed mail to the batch", async () => {
  assert.equal(await wakeMailTransportNow({ fetchImpl: fetchOk, count: 25, now: clock }), true);
  assert.equal(calls.length, 1);
  assert.equal(await noteTransportClaim(null, { claimed: 0, fetchImpl: fetchOk, now: clock }), false);
  assert.equal(calls.length, 1);
  assert.equal(note().owed, 0);
  assert.equal(note().count, 25);
});

test("a claim check-in with no drain in flight leaves the open batch alone", async () => {
  assert.equal(await noteMailQueued(null, { fetchImpl: fetchOk, now: clock }), false);
  assert.equal(await noteTransportClaim(null, { claimed: 10, fetchImpl: fetchOk, now: clock }), false);
  assert.equal(calls.length, 0);
  assert.equal(note().count, 1);
});
