/* Supporters › Coverage (netlify/lib/domain/coverage.mjs; DECISIONS › Coverage view). Whoever sends offers sees, for each
 * day from today to the end of the fourth week, how many Student Supporters can take an offer and who is away. The count
 * is matching's own pool less those away that day; besides them, only the Associate Directors can read it. Each assertion fails on the code before the
 * view existed. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor } from "./helpers.mjs";
import { RC } from "./flow.mjs";
import { localDay } from "../site/shared/time.mjs";

let db, rc, ad, member, alex, hollis, rowan;
const day = (n) => localDay(new Date(Date.now() + n * 86400000));
const noon = (ymd) => new Date(`${ymd}T12:00:00Z`);
const allDays = (r) => r.weeks.flatMap((w) => w.days);

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  rc = await sessionFor(RC);
  ad = await sessionFor("priya.natarajan@example.org");
  member = await sessionFor("morgan.lee@example.org");
  alex = await sessionFor("alex.moreno@example.org");
  hollis = await sessionFor("hollis.park@example.org");
  rowan = await sessionFor("rowan.pending@example.org");
});
after(async () => { await db.close(); await closeAdmin(); });

test("four weeks, Monday to Sunday, from today to the fourth Sunday", async () => {
  const r = await api("coord.coverage", {}, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.weeks.length, 4);
  assert.equal(r.today, day(0));
  for (const w of r.weeks) {
    assert.equal(noon(w.start).getUTCDay(), 1, "a week starts on a Monday");
    assert.equal(noon(w.end).getUTCDay(), 0, "and ends on a Sunday");
  }
  const days = allDays(r).map((d) => d.day);
  assert.equal(days[0], day(0), "the first day listed is today, not this week's Monday");
  assert.equal(days.at(-1), r.weeks[3].end);
  assert.ok(r.weeks.slice(1).every((w) => w.days.length === 7));
  assert.equal(new Set(days).size, days.length, "no day twice");
  assert.ok(r.pool > 0, "the fictional Student Supporters can take offers");
  assert.ok(allDays(r).every((d) => d.canTake === r.pool && d.away.length === 0), "nobody is away yet");
});

test("a day's count is the pool less those away that day, both ends of a range included", async () => {
  assert.equal((await api("supporter.away.add", { startsOn: day(2), endsOn: day(4) }, { cookie: alex })).ok, true);
  // Overlapping ranges: one person, listed once on a day both cover, with the range that starts first.
  assert.equal((await api("supporter.away.add", { startsOn: day(3), endsOn: day(5) }, { cookie: alex })).ok, true);
  const r = await api("coord.coverage", {}, { cookie: rc });
  const on = (n) => allDays(r).find((d) => d.day === day(n));
  for (const n of [2, 3, 4, 5]) {
    assert.equal(on(n).canTake, r.pool - 1, `day ${n}`);
    assert.deepEqual(on(n).away.map((a) => a.name), ["Alex Moreno"], `day ${n}`);
  }
  assert.deepEqual(on(3).away[0], { name: "Alex Moreno", startsOn: day(2), endsOn: day(4), test: false });
  assert.deepEqual(on(5).away[0], { name: "Alex Moreno", startsOn: day(3), endsOn: day(5), test: false });
  for (const n of [1, 6]) assert.deepEqual([on(n).canTake, on(n).away], [r.pool, []], `day ${n} is outside both ranges`);
  assert.doesNotMatch(JSON.stringify(r), /@/, "names only: no address reaches the page");
  await sql(`DELETE FROM away_dates`);
});

test("someone matching can't offer a SPILL to is neither counted nor listed", async () => {
  const before = (await api("coord.coverage", {}, { cookie: rc })).pool;
  // Hollis is Unavailable this year: away dates of theirs change nothing here.
  assert.equal((await api("supporter.away.add", { startsOn: day(1), endsOn: day(1) }, { cookie: hollis })).ok, true);
  const r = await api("coord.coverage", {}, { cookie: rc });
  assert.equal(r.pool, before);
  assert.equal(allDays(r).some((d) => d.away.length), false);
  // Switched to Unavailable, Alex leaves the pool on every day.
  await sql(`UPDATE supporter_years SET availability = 'Unavailable' WHERE person_id = (SELECT id FROM people WHERE email = 'alex.moreno@example.org')`);
  assert.equal((await api("coord.coverage", {}, { cookie: rc })).pool, before - 1);
  await sql(`UPDATE supporter_years SET availability = 'Available' WHERE person_id = (SELECT id FROM people WHERE email = 'alex.moreno@example.org')`);
  await sql(`DELETE FROM away_dates`);
});

test("only whoever sends offers, and the Associate Directors, read it", async () => {
  assert.equal((await api("coord.coverage", {}, { cookie: ad })).ok, true, "an Associate Director, who sends no offers");
  for (const [who, cookie] of [["a Membership Coordinator", member], ["a Student Supporter", alex], ["an unconfirmed Response Coordinator", rowan]]) {
    const r = await api("coord.coverage", {}, { cookie });
    assert.equal(r.ok, false, who);
    assert.equal(r.status, 403, `${who}: ${JSON.stringify(r)}`);
  }
});
