/* Away dates (START-HERE S5; netlify/lib/domain/away.mjs). A Student Supporter adds the days they'll be away under Your
 * Account; matching offers them no SPILL that could fall due on one of those days, and reminders sent by hand wait until
 * they're back, whoever presses. Each assertion below fails on the code before away dates existed. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, RC } from "./flow.mjs";
import { localDay } from "../site/shared/time.mjs";

let db, rc, member, alex, blake;
const ALEX = "alex.moreno@example.org";
const day = (n) => localDay(new Date(Date.now() + n * 86400000));

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("intake.enabled", true);
  rc = await sessionFor(RC);
  member = await sessionFor("morgan.lee@example.org");
  alex = await sessionFor(ALEX);
  blake = await sessionFor("blake.oneill@example.org");
});
after(async () => { await db.close(); await closeAdmin(); });

test("a Student Supporter adds and removes only their own away dates, and bad ranges are refused", async () => {
  const added = await api("supporter.away.add", { startsOn: day(20), endsOn: day(24) }, { cookie: alex });
  assert.equal(added.ok, true, JSON.stringify(added));
  assert.deepEqual(added.away.map((r) => [r.startsOn, r.endsOn]), [[day(20), day(24)]]);
  const me = await api("me", {}, { cookie: alex });
  assert.deepEqual(me.away.map((r) => r.startsOn), [day(20)], "Your Account reads them back");

  const one = await api("supporter.away.add", { startsOn: day(30) }, { cookie: alex });
  assert.deepEqual(one.away.at(-1), { ...one.away.at(-1), startsOn: day(30), endsOn: day(30) }, "no last day is one day away");

  for (const [body, code] of [
    [{ startsOn: day(5), endsOn: day(3) }, "away.order"],
    [{ startsOn: day(-9), endsOn: day(-2) }, "away.past"],
    [{ startsOn: "2026-02-30" }, "away.invalid"],
    [{ startsOn: "next week" }, "away.invalid"],
    [{ startsOn: day(1), endsOn: day(400) }, "away.too_long"],
  ]) {
    const r = await api("supporter.away.add", body, { cookie: alex });
    assert.equal(r.ok, false, JSON.stringify(body));
    assert.equal(r.code, code, JSON.stringify(r));
  }

  const theirs = added.away[0].id;
  const stranger = await api("supporter.away.remove", { id: theirs }, { cookie: blake });
  assert.equal(stranger.code, "away.not_found", "someone else's range is not yours to remove");
  assert.equal((await api("supporter.away.add", { startsOn: day(1) }, { cookie: member })).status, 403, "only a Student Supporter keeps away dates");

  const gone = await api("supporter.away.remove", { id: theirs }, { cookie: alex });
  assert.equal(gone.ok, true);
  assert.equal(gone.away.some((r) => r.id === theirs), false);
  await sql(`DELETE FROM away_dates`);
});

test("matching leaves out anyone away on a day the offer could fall due, and says why", async () => {
  const { caseId } = await newCase({ email: "fictional.away@wisc.edu" });
  await screenAndClear(caseId);
  const alexId = await personId(ALEX);
  const listed = async () => (await api("coord.recommend", { caseId }, { cookie: rc })).candidates.map((x) => x.personId);
  assert.ok((await listed()).includes(alexId), "a candidate before any away dates");

  // Away from tomorrow: inside the days an offer made now could be due (time to accept + the longest window).
  await api("supporter.away.add", { startsOn: day(1), endsOn: day(3) }, { cookie: alex });
  assert.equal((await listed()).includes(alexId), false, "not offered while the offer could fall due in the away days");

  const d = await caseDetail(caseId, rc);
  const p = await api("coord.propose", { caseId, version: d.case.version, personIds: [alexId] }, { cookie: rc });
  assert.equal(p.ok, false);
  assert.equal(p.code, "assignment.supporter_ineligible");
  const why = p.ineligible.find((x) => x.reason === "away");
  assert.ok(why, JSON.stringify(p));
  assert.equal(why.from, day(1));
  assert.equal(why.until, day(3));

  // Away only well after any deadline an offer made now could carry: still a candidate.
  await sql(`DELETE FROM away_dates`);
  await api("supporter.away.add", { startsOn: day(10), endsOn: day(12) }, { cookie: alex });
  assert.ok((await listed()).includes(alexId), "a range that starts after the last possible deadline doesn't count");

  // A range that has ended doesn't count either (written directly: the portal refuses past days).
  await sql(`DELETE FROM away_dates`);
  await sql(`INSERT INTO away_dates (person_id, starts_on, ends_on) VALUES ($1, $2, $3)`, [alexId, day(-6), day(-1)]);
  assert.ok((await listed()).includes(alexId));
  await sql(`DELETE FROM away_dates`);
});

test("a reminder sent by hand waits while someone is away, even pressed on their own page", async () => {
  const view = await api("reminders.list", {}, { cookie: member });
  assert.equal(view.ok, true, JSON.stringify(view));
  const row = view.types.flatMap((g) => g.people).find((x) => x.who === "supporter");
  assert.ok(row, "a fictional Student Supporter with onboarding steps left");
  assert.notEqual(row.hold, "away");

  await sql(`INSERT INTO away_dates (person_id, starts_on, ends_on) VALUES ($1, $2, $3)`, [row.id, day(0), day(4)]);
  const again = await api("reminders.list", {}, { cookie: member });
  const held = again.types.flatMap((g) => g.people).find((x) => x.who === "supporter" && x.id === row.id);
  assert.equal(held.hold, "away");
  assert.equal(held.holdUntil, day(4));

  const one = await api("reminders.send", { targets: [{ who: "supporter", id: row.id }], again: true }, { cookie: member });
  assert.equal(one.ok, true, JSON.stringify(one));
  assert.equal(one.queued, 0, "pressing their page's button sends nothing while they're away");
  assert.equal(one.held.away, 1);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'requirements_reminder' AND recipient_ref = $1`, [row.id]))[0].n, 0);
  await sql(`DELETE FROM away_dates`);
});
