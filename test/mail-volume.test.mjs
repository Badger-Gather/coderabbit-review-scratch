/* Daily mail volume (netlify/lib/mail/volume.mjs; DEC-13, the owner, 13 December 2026):
 * queued and sent counts accumulate into per-programme-day buckets in a Blobs state note,
 * the series is trimmed to 35 days, empty bumps write nothing, and counting never throws.
 * An in-memory store stands in for Netlify Blobs. */

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { useQuiet } from "../netlify/lib/quiet.mjs";
import { noteMailVolume, VOLUME_KEY } from "../netlify/lib/mail/volume.mjs";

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

let store;
beforeEach(() => {
  store = memoryStore();
  useQuiet({ store, now: () => Date.now() });
});
afterEach(() => { useQuiet(); });

const days = () => store.map.get(`state/${VOLUME_KEY}`).days;
/* 12:00 UTC is 06:00 in the program zone (America/Chicago): the bucket day is the same
 * calendar date as the UTC date for both of these instants. */
const T1 = new Date("2026-12-13T12:00:00Z");
const T2 = new Date("2026-12-14T12:00:00Z");

test("queued and sent counts accumulate into the day's bucket", async () => {
  await noteMailVolume({ queued: 1 }, T1);
  await noteMailVolume({ queued: 4, sent: 2 }, T1);
  await noteMailVolume({ sent: 3 }, T1);
  assert.deepEqual(days(), { "2026-12-13": { queued: 5, sent: 5 } });
});

test("a new day opens a new bucket", async () => {
  await noteMailVolume({ queued: 2 }, T1);
  await noteMailVolume({ queued: 1, sent: 1 }, T2);
  assert.deepEqual(days(), {
    "2026-12-13": { queued: 2, sent: 0 },
    "2026-12-14": { queued: 1, sent: 1 },
  });
});

test("empty bumps write nothing", async () => {
  await noteMailVolume({}, T1);
  await noteMailVolume({ queued: 0, sent: 0 }, T1);
  assert.equal(store.map.has(`state/${VOLUME_KEY}`), false);
});

test("no Blobs store: counting is a silent no-op", async () => {
  useQuiet();
  await noteMailVolume({ queued: 3, sent: 1 }, T1);
});

test("the series keeps only the last 35 days", async () => {
  const seeded = {};
  const start = Date.parse("2026-11-01T12:00:00Z");
  for (let d = 0; d < 40; d++) {
    seeded[new Date(start + d * 86400000).toISOString().slice(0, 10)] = { queued: 1, sent: 0 };
  }
  store.map.set(`state/${VOLUME_KEY}`, { days: seeded });
  await noteMailVolume({ queued: 1 }, T1);
  const kept = days();
  assert.equal(Object.keys(kept).length, 35);
  assert.equal(kept["2026-11-01"], undefined);
  assert.deepEqual(kept["2026-12-13"], { queued: 1, sent: 0 });
});
