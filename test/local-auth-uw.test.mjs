/* The local sign-in door under UW's configuration (multi-campus Phase 2, W2): with every
 * provider on Connect, the standalone door is not set up and says so — the code path is
 * unreachable, not merely unused. UW people sign in through Connect, as before. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, api, loadApp } from "./helpers.mjs";

let db1;
before(async () => { db1 = await freshDatabase(); await loadApp(); });
after(async () => { await db1.close(); await closeAdmin(); });

test("auth.local refuses as not set up when identity runs through Connect", async () => {
  const r = await api("auth.local", { email: "ada@example.edu", password: "a long and memorable passphrase" });
  assert.equal(r.status, 503);
  assert.equal(r.code, "config.missing");
});

test("auth.local.set refuses as not set up when identity runs through Connect", async () => {
  const r = await api("auth.local.set", { token: "whatever", password: "a long and memorable passphrase" });
  assert.equal(r.status, 503);
  assert.equal(r.code, "config.missing");
});
