/* The CDN purge's own branch (lib/cdn.mjs), with no stand-in: what a deployed function does. A function sees SITE_ID
 * at runtime but not NETLIFY (a build variable), so the purge must be asked of Netlify with SITE_ID alone. fetch is
 * replaced for each test: nothing here reaches Netlify. */

import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { purgeCdn, setPurge } from "../netlify/lib/cdn.mjs";

const KEYS = ["SITE_ID", "NETLIFY", "NETLIFY_LOCAL", "NETLIFY_PURGE_API_TOKEN"];
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
const realFetch = globalThis.fetch;
function env(values) {
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, values);
}
function stubFetch(status) {
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return new Response(null, { status }); };
  return calls;
}
afterEach(() => {
  globalThis.fetch = realFetch;
  for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  setPurge(null);
});

test("on a deployed function (SITE_ID, no NETLIFY) the purge is asked of Netlify for the public tag", async () => {
  env({ SITE_ID: "00000000-0000-4000-8000-000000000001", NETLIFY_PURGE_API_TOKEN: "test-token-not-real" });
  const calls = stubFetch(202);
  assert.deepEqual(await purgeCdn(), { purged: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.netlify.com/api/v1/purge");
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(body.cache_tags, ["spill-public"]);
  assert.equal(body.site_id, "00000000-0000-4000-8000-000000000001");
});

test("a refused purge answers why, with the status code and never the token", async () => {
  env({ SITE_ID: "00000000-0000-4000-8000-000000000001", NETLIFY_PURGE_API_TOKEN: "test-token-not-real" });
  stubFetch(401);
  const r = await purgeCdn();
  assert.equal(r.purged, false);
  assert.match(r.why, /401/);
  assert.doesNotMatch(r.why, /test-token-not-real/);
});

test("without the purge token the answer names it, and nothing is fetched", async () => {
  env({ SITE_ID: "00000000-0000-4000-8000-000000000001" });
  const calls = stubFetch(202);
  const r = await purgeCdn();
  assert.equal(r.purged, false);
  assert.match(r.why, /token/i);
  assert.equal(calls.length, 0);
});

test("off Netlify, and under netlify dev, nothing is fetched and no purge is claimed", async () => {
  for (const values of [{}, { NETLIFY: "true" }, { SITE_ID: "00000000-0000-4000-8000-000000000001", NETLIFY_LOCAL: "true" }]) {
    env(values);
    const calls = stubFetch(202);
    assert.deepEqual(await purgeCdn(), { purged: false, why: "not on Netlify" }, JSON.stringify(values));
    assert.equal(calls.length, 0);
  }
});
