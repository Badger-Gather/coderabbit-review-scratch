/* Mail wake — the on-demand call to the sender, and its manners.
 * Run:  BSI_LOCAL_DB=1 node --test ops/mail-wake.test.mjs
 *
 * The sender (script version 4, 12 December 2026) holds no schedule;
 * netlify/lib/mailwake.mjs POSTs { key } to its web-app address the moment mail
 * becomes ready. This proves the call's shape and its manners: nothing is
 * fetched while the address or the key is unset; the key sent is
 * MAIL_TRANSPORT_KEY's value and nothing else rides in the body; and every
 * failure — an error status, a dead address — is swallowed: the wake answers
 * false and never throws, so a queue point's action and its outbox row stand
 * whatever the sender is doing. The beat the wake leaves is Blobs-only; under
 * the local flag there is no store, and these runs prove the wake needs none.
 */
process.env.BSI_LOCAL_DB = "1";

import { test } from "node:test";
import assert from "node:assert/strict";

const { wakeMailSender } = await import("../netlify/lib/mailwake.mjs");

const WAKE_URL = "https://script.google.com/macros/s/TEST-DEPLOYMENT/exec";
const KEY = "test-key-test-key-test-key-42";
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

test("unconfigured: no address, no fetch, no throw", async () => {
  stub(); configure(null, null);
  assert.equal(await wakeMailSender(), false);
  assert.equal(calls.length, 0);
});

test("address without the key: still nothing fetched", async () => {
  stub(); configure(WAKE_URL, null);
  assert.equal(await wakeMailSender(), false);
  assert.equal(calls.length, 0);
});

test("configured: one POST to the address, the key alone in the body", async () => {
  stub(); configure(WAKE_URL, KEY);
  assert.equal(await wakeMailSender(), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, WAKE_URL);
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(JSON.parse(calls[0].init.body), { key: KEY });
});

test("an error status is a failed wake, not a thrown one", async () => {
  stub(); configure(WAKE_URL, KEY);
  responder = async () => ({ ok: false, status: 500 });
  assert.equal(await wakeMailSender(), false);
  assert.equal(calls.length, 1);
  responder = async () => ({ ok: true, status: 200 });
});

test("a dead address is a failed wake, not a thrown one", async () => {
  stub(); configure(WAKE_URL, KEY);
  responder = async () => { throw new Error("fetch failed"); };
  assert.equal(await wakeMailSender(), false);
  assert.equal(calls.length, 1);
  responder = async () => ({ ok: true, status: 200 });
});

/* ——— Batching (13 December 2026) ———
 * Queue events group into a batch kept in the quiet store (Blobs): the first
 * event opens it without waking, later events join, and one wake fires for
 * the whole batch when a later event finds it fifteen minutes old or it
 * reaches twenty-five messages. The seam useQuiet provides here is the same
 * one suite_quiet runs on; the fake store below is its in-memory stand-in. */
const { useQuiet } = await import("../netlify/lib/quiet.mjs");

function fakeStore() {
  const map = new Map();
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async setJSON(k, v) { map.set(k, JSON.parse(JSON.stringify(v))); },
    async delete(k) { map.delete(k); },
  };
}

test("batching: the first queue event opens a batch and does not wake", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    assert.equal(await wakeMailSender(), false);
    assert.equal(calls.length, 0);
    const b = store.map.get("mailwake/batch");
    assert.equal(b.count, 1);
    assert.ok(Math.abs(Date.now() - b.firstQueuedAt) < 5000);
  } finally { useQuiet(); }
});

test("batching: later queue events join the open batch, still no wake", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    assert.equal(await wakeMailSender(), false);
    assert.equal(await wakeMailSender(), false);
    assert.equal(await wakeMailSender(), false);
    assert.equal(calls.length, 0);
    assert.equal(store.map.get("mailwake/batch").count, 3);
  } finally { useQuiet(); }
});

test("batching: the twenty-fifth message fires the wake and closes the batch", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    store.map.set("mailwake/batch", { firstQueuedAt: Date.now(), count: 24 });
    assert.equal(await wakeMailSender(), true);
    /* 25 messages, one claim of 10 per sender run: the fired wake drains —
       it POSTs three times, not once (see the drain tests below). */
    assert.equal(calls.length, 3);
    assert.deepEqual(JSON.parse(calls[0].init.body), { key: KEY });
    assert.equal(store.map.has("mailwake/batch"), false);
  } finally { useQuiet(); }
});

test("batching: a batch fifteen minutes old fires on the next queue event", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    store.map.set("mailwake/batch", { firstQueuedAt: Date.now() - 16 * 60 * 1000, count: 2 });
    assert.equal(await wakeMailSender(), true);
    assert.equal(calls.length, 1);
    assert.equal(store.map.has("mailwake/batch"), false);
  } finally { useQuiet(); }
});

test("batching: a batch under fifteen minutes and under twenty-five holds", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    store.map.set("mailwake/batch", { firstQueuedAt: Date.now() - 14 * 60 * 1000, count: 2 });
    assert.equal(await wakeMailSender(), false);
    assert.equal(calls.length, 0);
    const b = store.map.get("mailwake/batch");
    assert.equal(b.count, 3);
  } finally { useQuiet(); }
});

test("batching: a wake that never leaves leaves the batch standing (S2)", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    responder = async () => { throw new Error("fetch failed"); };
    store.map.set("mailwake/batch", { firstQueuedAt: Date.now() - 20 * 60 * 1000, count: 5 });
    assert.equal(await wakeMailSender(), false);
    assert.equal(calls.length, 1);
    /* Close-after-dispatch: the record that mail is waiting survives a lost
       wake, count intact, so the next queue event fires it again. */
    assert.equal(store.map.get("mailwake/batch").count, 6);
  } finally { useQuiet(); responder = async () => ({ ok: true, status: 200 }); }
});

test("batching: unconfigured keeps no batch state at all", async () => {
  stub(); configure(null, null);
  const store = fakeStore(); useQuiet({ store });
  try {
    assert.equal(await wakeMailSender(), false);
    assert.equal(calls.length, 0);
    assert.equal(store.map.has("mailwake/batch"), false);
  } finally { useQuiet(); }
});

/* ——— Send Now (13 December 2026) ———
 * The Email pane's press: fires the wake at once and closes any open batch,
 * so staff never wait out the fifteen-minute window. */
const { wakeMailSenderNow } = await import("../netlify/lib/mailwake.mjs");

test("send now: fires at once and closes the open batch", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    assert.equal(await wakeMailSender(), false);
    assert.equal(store.map.get("mailwake/batch").count, 1);
    assert.equal(await wakeMailSenderNow(), true);
    assert.equal(calls.length, 1);
    assert.deepEqual(JSON.parse(calls[0].init.body), { key: KEY });
    assert.equal(store.map.has("mailwake/batch"), false);
  } finally { useQuiet(); }
});

test("send now: fires even with no batch open", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    assert.equal(await wakeMailSenderNow(), true);
    assert.equal(calls.length, 1);
  } finally { useQuiet(); }
});

test("send now: unconfigured does nothing and keeps no state", async () => {
  stub(); configure(null, null);
  const store = fakeStore(); useQuiet({ store });
  try {
    assert.equal(await wakeMailSenderNow(), false);
    assert.equal(calls.length, 0);
    assert.equal(store.map.has("mailwake/batch"), false);
  } finally { useQuiet(); }
});

test("send now: a failed wake is swallowed, and the batch stays open (S2)", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    responder = async () => { throw new Error("fetch failed"); };
    store.map.set("mailwake/batch", { firstQueuedAt: Date.now(), count: 4 });
    assert.equal(await wakeMailSenderNow(), false);
    assert.equal(calls.length, 1);
    assert.equal(store.map.get("mailwake/batch").count, 4);
  } finally { useQuiet(); responder = async () => ({ ok: true, status: 200 }); }
});

/* ——— The drain (13 December 2026) ———
 * One sender run claims at most ten emails (MS.CLAIM_MAX in the sender,
 * MAIL_CLAIM_MAX here), so a fired wake repeats until the messages it fired
 * for are drained: ceil(messages / 10) runs to start, capped at
 * WAKE_DRAIN_MAX_RUNS (30), stopping at the first refused or unsent
 * dispatch — and stopping early when the sender's own check-in reports a
 * short claim (due no more than one claim's worth). A wake is judged by
 * dispatch and check-in, never by its HTTP response: a timeout means the
 * sender is working, not that the wake failed (W1). Nicholas's words: "If
 * there are 50 messages in 5 minutes being queued to send, I want those
 * sent." */

test("drain: fifty messages with no store fire five runs at once", async () => {
  stub(); configure(WAKE_URL, KEY);
  assert.equal(await wakeMailSender(50), true);
  assert.equal(calls.length, 5);
  for (const c of calls) assert.deepEqual(JSON.parse(c.init.body), { key: KEY });
});

test("drain: queue points report rows, and the batch counts messages", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    assert.equal(await wakeMailSender(7), false);
    assert.equal(store.map.get("mailwake/batch").count, 7);
    assert.equal(await wakeMailSender(7), false);
    assert.equal(store.map.get("mailwake/batch").count, 14);
    assert.equal(calls.length, 0);
    /* The third event takes the batch to 25 messages: it fires, and the
       drain runs ceil(25 / 10) = 3 times. */
    assert.equal(await wakeMailSender(11), true);
    assert.equal(calls.length, 3);
    assert.equal(store.map.has("mailwake/batch"), false);
  } finally { useQuiet(); }
});

test("drain: one fired wake never runs the sender past the ceiling", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    store.map.set("mailwake/batch", { firstQueuedAt: Date.now() - 20 * 60 * 1000, count: 400 });
    assert.equal(await wakeMailSender(), true);
    assert.equal(calls.length, 30);
    assert.equal(store.map.has("mailwake/batch"), false);
  } finally { useQuiet(); }
});

test("drain: the loop stops at the first dispatch that never leaves", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    let n = 0;
    responder = async () => { n++; if (n === 2) throw new Error("fetch failed"); return { ok: true, status: 200 }; };
    store.map.set("mailwake/batch", { firstQueuedAt: Date.now(), count: 24 });
    assert.equal(await wakeMailSender(), false);
    assert.equal(calls.length, 2);
    /* And the batch stands, count intact, for the next queue event (S2). */
    assert.equal(store.map.get("mailwake/batch").count, 25);
  } finally { useQuiet(); responder = async () => ({ ok: true, status: 200 }); }
});

test("drain: an old batch of eleven fires two runs, not one", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    store.map.set("mailwake/batch", { firstQueuedAt: Date.now() - 16 * 60 * 1000, count: 10 });
    assert.equal(await wakeMailSender(), true);
    assert.equal(calls.length, 2);
    assert.equal(store.map.has("mailwake/batch"), false);
  } finally { useQuiet(); }
});

test("send now: drains the open batch's messages, run after run", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    assert.equal(await wakeMailSender(20), false);
    assert.equal(store.map.get("mailwake/batch").count, 20);
    assert.equal(await wakeMailSenderNow(), true);
    assert.equal(calls.length, 2);
    assert.equal(store.map.has("mailwake/batch"), false);
  } finally { useQuiet(); }
});

/* ——— Dispatch judgment (W1) and the check-in loop (S3) ———
 * The sender answers only after doing the work, so a real wake usually
 * outlasts the 3-second timeout: the abort is the sender working, not a
 * failure. And the drain takes its orders from the sender's check-in beat
 * (hb/mail, which the transport door's check leaves with its due count):
 * a short claim ends the loop; a fuller one extends it. */

function timeoutError() { const e = new Error("The operation was aborted"); e.name = "TimeoutError"; return e; }

test("w1: a wake cut off by the timeout is dispatched, not failed", async () => {
  stub(); configure(WAKE_URL, KEY);
  responder = async () => { throw timeoutError(); };
  try {
    assert.equal(await wakeMailSender(10), true);
    assert.equal(calls.length, 1);
    assert.equal(await wakeMailSender(25), true);
    assert.equal(calls.length, 4);
  } finally { responder = async () => ({ ok: true, status: 200 }); }
});

test("w1: an aborted drain records a working wake, not a failure", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    responder = async () => { throw timeoutError(); };
    store.map.set("mailwake/batch", { firstQueuedAt: Date.now() - 16 * 60 * 1000, count: 10 });
    assert.equal(await wakeMailSender(), true);
    assert.equal(calls.length, 2);
    const w = store.map.get("hb/mailwake");
    assert.equal(w.details.ok, true);
    assert.equal(w.details.runs, 2);
    assert.equal(store.map.has("mailwake/batch"), false);
  } finally { useQuiet(); responder = async () => ({ ok: true, status: 200 }); }
});

test("w1: a sender that answers { ok: false } refused the wake", async () => {
  stub(); configure(WAKE_URL, KEY);
  responder = async () => ({ ok: true, status: 200, json: async () => ({ ok: false, error: "unauthorised" }) });
  try {
    assert.equal(await wakeMailSender(), false);
    assert.equal(calls.length, 1);
  } finally { responder = async () => ({ ok: true, status: 200 }); }
});

test("s3: a check-in reporting a short claim stops the drain early", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    let n = 0;
    responder = async () => {
      n++;
      if (n === 1) store.map.set("hb/mail", { at: new Date(Date.now() + 50).toISOString(), details: { checkOk: true, due: 8 }, pub: "" });
      return { ok: true, status: 200 };
    };
    store.map.set("mailwake/batch", { firstQueuedAt: Date.now() - 16 * 60 * 1000, count: 40 });
    /* 50 messages would take five runs by count; the first run's check-in
       says only 8 were due, so that run's claim is the short one and the
       loop stops after a single dispatch. */
    assert.equal(await wakeMailSender(10), true);
    assert.equal(calls.length, 1);
    assert.equal(store.map.has("mailwake/batch"), false);
  } finally { useQuiet(); responder = async () => ({ ok: true, status: 200 }); }
});

test("s3: a check-in reporting more due extends the drain past its count", async () => {
  stub(); configure(WAKE_URL, KEY);
  const store = fakeStore(); useQuiet({ store });
  try {
    let n = 0;
    responder = async () => {
      n++;
      if (n === 1) store.map.set("hb/mail", { at: new Date(Date.now() + 50).toISOString(), details: { checkOk: true, due: 35 }, pub: "" });
      return { ok: true, status: 200 };
    };
    store.map.set("mailwake/batch", { firstQueuedAt: Date.now() - 16 * 60 * 1000, count: 24 });
    /* 25 messages by count = three runs; the check-in's 35 due makes it
       1 + ceil(25 / 10) = four runs — and the same check-in, read again,
       must not extend it twice. */
    assert.equal(await wakeMailSender(), true);
    assert.equal(calls.length, 4);
    assert.equal(store.map.has("mailwake/batch"), false);
  } finally { useQuiet(); responder = async () => ({ ok: true, status: 200 }); }
});
