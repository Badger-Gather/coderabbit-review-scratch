/* The Focus Outline choice (the owner, 30 November 2026): the site's drawn focus box — the
 * 3px outline around the item you are on — is off by default and lives behind a switch in
 * Your Account. The choice lives on the person's row (migration 081), so it follows them
 * across devices and browsers: `me` reports it as focusOutline, and me.focusOutline.set
 * writes it — for the signed-in person themselves, and no one else. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId } from "./helpers.mjs";

let db, alex, morgan;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  alex = await sessionFor("alex.moreno@example.org");     // Student Supporter
  morgan = await sessionFor("morgan.lee@example.org");    // Membership Coordinator
});
after(async () => { await db.close(); await closeAdmin(); });

test("me reports the box as off until the person turns it on", async () => {
  assert.equal((await api("me", {}, { cookie: alex })).focusOutline, false, "off by default");
  const r = await api("me.focusOutline.set", { on: true }, { cookie: alex });
  assert.equal(r.focusOutline, true, JSON.stringify(r));
  assert.equal((await api("me", {}, { cookie: alex })).focusOutline, true, "a fresh me — a new sign-in — sees the choice");
  const rows = await sql(`SELECT focus_outline FROM people WHERE id = $1`, [await personId("alex.moreno@example.org")]);
  assert.equal(rows[0].focus_outline, true, "the choice is on the person's row");
});

test("turning it back off sticks, and one person's choice is not another's", async () => {
  const r = await api("me.focusOutline.set", { on: false }, { cookie: alex });
  assert.equal(r.focusOutline, false);
  assert.equal((await api("me", {}, { cookie: alex })).focusOutline, false);
  assert.equal((await api("me", {}, { cookie: morgan })).focusOutline, false, "Morgan never turned hers on");
  const rows = await sql(`SELECT focus_outline FROM people WHERE id = $1`, [await personId("morgan.lee@example.org")]);
  assert.equal(rows[0].focus_outline, false);
});

test("signed out, the choice is refused and nothing is written", async () => {
  const anon = await api("me.focusOutline.set", { on: true }, {});
  assert.equal(anon.ok, false, "signed out is refused");
  assert.equal((await api("me", {}, { cookie: morgan })).focusOutline, false);
});
