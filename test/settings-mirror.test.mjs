/* Settings mirrored to Blobs (NC-7, ruled 21 November 2026; netlify/lib/quiet.mjs, lib/settings.mjs).
 * A read is answered from the mirror until the setting itself is saved (which spoils its entry) or
 * the 09:00 rollover; ordinary portal activity no longer retires it (burn hunt round 3,
 * 11 December 2026 — every action moved the token, so no mirror survived to a second read). The
 * intake break, the sending pause and the testing load claim are never mirrored: they always read
 * the table. Without Blobs, every read goes to the table as before. An in-memory store stands in
 * for Netlify Blobs. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw } from "./helpers.mjs";

/* Netlify Blobs as lib/quiet.mjs uses it: JSON values, etags, conditional writes and listing by prefix. */
function memoryStore() {
  const m = new Map();
  let n = 0;
  return {
    async get(key) { return m.has(key) ? JSON.parse(m.get(key).v) : null; },
    async getWithMetadata(key) { return m.has(key) ? { data: JSON.parse(m.get(key).v), etag: m.get(key).etag } : null; },
    async setJSON(key, value, { onlyIfNew, onlyIfMatch } = {}) {
      const cur = m.get(key);
      if ((onlyIfNew && cur) || (onlyIfMatch && (!cur || cur.etag !== onlyIfMatch))) return { modified: false };
      m.set(key, { v: JSON.stringify(value), etag: `e${++n}` });
      return { modified: true };
    },
    async list({ prefix = "" } = {}) { return { blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; },
  };
}

let db, viaPool, useQuiet, markActivity, getSetting, getSettings, setSetting;

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ viaPool } = await import("../netlify/lib/db.mjs"));
  ({ useQuiet, markActivity } = await import("../netlify/lib/quiet.mjs"));
  ({ getSetting, getSettings, setSetting } = await import("../netlify/lib/settings.mjs"));
  useQuiet({ store: memoryStore(), now: () => Date.now() });
});
after(async () => { useQuiet(); await db.close(); await closeAdmin(); });

test("a read is mirrored across portal activity, until the setting is saved", async () => {
  const pool = viaPool();
  await setSettingRaw("mail.morning_hour", 9);
  assert.equal(await getSetting(pool, "mail.morning_hour"), 9, "the first read goes to the table");
  await setSettingRaw("mail.morning_hour", 10);
  assert.equal(await getSetting(pool, "mail.morning_hour"), 9, "a change made straight in SQL is not seen while the mirror stands (picked up at the next save, or the next morning)");
  await markActivity("fictional test");
  assert.equal(await getSetting(pool, "mail.morning_hour"), 9, "portal activity does not retire the mirror");
  await setSetting(pool, "mail.morning_hour", 10, {});
  assert.equal(await getSetting(pool, "mail.morning_hour"), 10, "the save spoils the mirror at once");
});

test("a save spoils its own mirror at once, and getSettings mixes mirror and table", async () => {
  const pool = viaPool();
  await setSetting(pool, "mail.morning_hour", 7, {});
  assert.equal(await getSetting(pool, "mail.morning_hour"), 7, "the saved value, without waiting for another write");
  await setSettingRaw("mail.morning_hour", 8);
  await setSettingRaw("intake.break", true);
  const both = await getSettings(pool, ["mail.morning_hour", "intake.break"]);
  assert.deepEqual(both, { "mail.morning_hour": 7, "intake.break": true }, "the mirrored setting from the mirror, the table-only one from the table");
});

test("the intake break and the sending pause always read the table", async () => {
  const pool = viaPool();
  await setSettingRaw("intake.break", false);
  await setSettingRaw("mail.mode", "live");
  assert.equal(await getSetting(pool, "intake.break"), false);
  assert.equal(await getSetting(pool, "mail.mode"), "live");
  await setSettingRaw("intake.break", true);
  await setSettingRaw("mail.mode", "paused");
  assert.equal(await getSetting(pool, "intake.break"), true, "the break takes effect at the next read, mirror or no mirror");
  assert.equal(await getSetting(pool, "mail.mode"), "paused", "so does the sending pause");
});

test("without Blobs, every read goes to the table as before", async () => {
  const pool = viaPool();
  useQuiet({ store: null, now: () => Date.now() });
  try {
    await setSettingRaw("mail.morning_hour", 6);
    assert.equal(await getSetting(pool, "mail.morning_hour"), 6);
    await setSettingRaw("mail.morning_hour", 5);
    assert.equal(await getSetting(pool, "mail.morning_hour"), 5, "no mirror: a SQL change is seen at once");
  } finally {
    useQuiet({ store: memoryStore(), now: () => Date.now() });
  }
});
