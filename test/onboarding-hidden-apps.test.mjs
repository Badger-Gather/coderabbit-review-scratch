/* Onboarding's hidden applications (the owner, 24 November 2026): member.pipeline sends no
 * applicants to a caller whose role lacks applicants.read, and says so in the response
 * (applicantsVisible) so the Onboarding tab can show "Applications are not shown to your role."
 * instead of a silently shorter list. The flag follows the permission, never the empty list:
 * a permitted caller is told the applications are theirs to see even when there are none. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, setSettingRaw } from "./helpers.mjs";

let db; let morgan;
const MORGAN = "morgan.lee@example.org"; // the seeded Membership Coordinator: membership.read and applicants.read

before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  morgan = await sessionFor(MORGAN);
});
after(async () => { await db.close(); await closeAdmin(); });

test("a caller with applicants.read is told the applications are visible to them", async () => {
  const r = await api("member.pipeline", {}, { cookie: morgan });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.applicantsVisible, true);
  assert.ok(Array.isArray(r.applicants));
  assert.ok(Array.isArray(r.people));
});

test("a caller without applicants.read gets no applicants, and the response says they are hidden", async () => {
  /* A master admin has taken applicants.read from the Membership Coordinator role; membership.read stays. */
  await setSettingRaw("roles.permissions", { membership_coordinator: { remove: ["applicants.read"] } });
  try {
    const r = await api("member.pipeline", {}, { cookie: morgan });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.applicantsVisible, false);
    assert.deepEqual(r.applicants, []);
    assert.ok(Array.isArray(r.people) && r.people.length > 0, "the membership list itself is unchanged");
  } finally {
    await setSettingRaw("roles.permissions", {});
  }
  const restored = await api("member.pipeline", {}, { cookie: morgan });
  assert.equal(restored.applicantsVisible, true, "the flag follows the permission back");
});
