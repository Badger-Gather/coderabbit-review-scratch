/* The Netlify rate rule (docs/NETLIFY-RATE-RULE-DRAFT.md; DECISIONS › Netlify rate rule goes on). Netlify reads it from
 * the API function's exported config at the end of each deploy, so these read the same export. It must refuse only what
 * SPILL's own api.ip limit would refuse, count per address and domain, and stay within what Netlify accepts. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const { config } = await import("../netlify/functions/api.mjs");
const { LIMITS } = await import("../netlify/lib/ratelimit.mjs");

test("the API function carries one rate rule, as ruled", () => {
  assert.deepEqual(config.path, ["/api", "/api/*"], "the function still answers /api");
  assert.deepEqual(config.rateLimit, { windowLimit: 1500, windowSize: 180, aggregateBy: ["ip", "domain"] });
});

test("the rule is one Netlify accepts", () => {
  const r = config.rateLimit;
  assert.ok(Number.isInteger(r.windowSize) && r.windowSize >= 1 && r.windowSize <= 180, "Netlify's longest window is 180 seconds");
  assert.ok(Number.isInteger(r.windowLimit) && r.windowLimit > 0);
  assert.ok(r.aggregateBy.every((x) => ["ip", "domain"].includes(x)), "counting by address and domain works on every plan");
  assert.equal(r.action, undefined, "a refused request gets Netlify's 429, not a rewrite");
  assert.doesNotMatch(fs.readFileSync(new URL("../netlify.toml", import.meta.url), "utf8"), /rate_?limit/i, "a function's rule lives in its config, never netlify.toml");
});

test("the rule is looser than SPILL's own api.ip limit over the same window", () => {
  const own = LIMITS["api.ip"];
  const ownInWindow = (own.max * config.rateLimit.windowSize) / own.windowSec;
  assert.ok(config.rateLimit.windowLimit > ownInWindow, `${config.rateLimit.windowLimit} must exceed ${ownInWindow}`);
});
