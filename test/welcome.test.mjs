/* The welcome pop-up's dismissal (the owner, 24 November 2026): the pop-up shows on sign-in until
 * the person ticks "Don't show this again" and closes it. That choice lives on their people row
 * (migration 074), so it follows them across devices and browsers: `me` reports it as
 * welcomeDismissed, and me.welcome.dismiss writes it — once, and only for the signed-in person
 * themselves. Fictional people only. */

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

test("me reports the pop-up as not dismissed until the person dismisses it", async () => {
  assert.equal((await api("me", {}, { cookie: alex })).welcomeDismissed, false);
  const r = await api("me.welcome.dismiss", {}, { cookie: alex });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal((await api("me", {}, { cookie: alex })).welcomeDismissed, true, "a fresh me — a new sign-in — sees the dismissal");
  const rows = await sql(`SELECT welcome_dismissed_at FROM people WHERE id = $1`, [await personId("alex.moreno@example.org")]);
  assert.ok(rows[0].welcome_dismissed_at, "the moment is on the person's row");
});

test("dismissing is idempotent, and one person's dismissal is not another's", async () => {
  assert.equal((await api("me.welcome.dismiss", {}, { cookie: alex })).ok, true, "a second dismissal is a no-op, not an error");
  assert.equal((await api("me", {}, { cookie: morgan })).welcomeDismissed, false, "Morgan has not dismissed hers");
  const rows = await sql(`SELECT welcome_dismissed_at FROM people WHERE id = $1`, [await personId("morgan.lee@example.org")]);
  assert.equal(rows[0].welcome_dismissed_at, null);
});

test("signed out, the dismissal is refused and nothing is written", async () => {
  const anon = await api("me.welcome.dismiss", {}, {});
  assert.equal(anon.ok, false, "signed out is refused");
  assert.equal((await api("me", {}, { cookie: morgan })).welcomeDismissed, false);
});

test("Your Account's way back: restore clears the dismissal, and the pop-up is the person's again", async () => {
  assert.equal((await api("me.welcome.dismiss", {}, { cookie: morgan })).ok, true);
  assert.equal((await api("me", {}, { cookie: morgan })).welcomeDismissed, true);
  const r = await api("me.welcome.restore", {}, { cookie: morgan });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal((await api("me", {}, { cookie: morgan })).welcomeDismissed, false, "a fresh me — a new sign-in — sees the pop-up restored");
  const rows = await sql(`SELECT welcome_dismissed_at FROM people WHERE id = $1`, [await personId("morgan.lee@example.org")]);
  assert.equal(rows[0].welcome_dismissed_at, null, "the moment is cleared from the person's row");
  const anon = await api("me.welcome.restore", {}, {});
  assert.equal(anon.ok, false, "signed out is refused");
});
