/* Available by default (owner ruling, 21 November 2026) — the year a supporter is activated for
 * starts with their offers ON, at activation and at a program-year start alike. Before this, a
 * renewal row was written 'Unavailable' and activation's conflict update never touched the switch,
 * so a renewed supporter was Active and still could not be offered a SPILL until someone found the
 * switch — the Coverage page read "Nobody can take offers yet" over a full roster. The one thing
 * that keeps the switch off is a standing pause: an open supporter_pauses row is the record the
 * offers were turned off on purpose, and neither a year start nor an activation undoes it.
 *
 * Fictional people only (the seed). */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, personId } from "./helpers.mjs";

let app, db, alex;
const yearRow = async (year) => (await sql(
  `SELECT annual_status, availability FROM supporter_years WHERE person_id = $1 AND program_year = $2`, [alex, year]))[0];

before(async () => {
  db = await freshDatabase();
  app = await loadApp();
  await seed(app);
  alex = await personId("alex.moreno@example.org");
  await setSettingRaw("membership.returning_requirements", {}); // renewal needs nothing, so activation can run
  await sql(`UPDATE cases SET status = 'closed'`); // a year start is blocked while any SPILL is open
});
after(async () => { await db.close(); await closeAdmin(); });

test("a new program year's renewal row starts Available, and renewing keeps it on", async () => {
  const mc = await sessionFor("morgan.lee@example.org");
  const sy = await api("member.startYear", { label: "2027-28" }, { cookie: mc });
  assert.equal(sy.ok, true, JSON.stringify(sy));
  assert.deepEqual(await yearRow("2027-28"), { annual_status: "Renewal Required", availability: "Available" },
    "the renewal row starts with offers on, not off");
  const act = await api("member.activate", { personId: alex }, { cookie: mc });
  assert.equal(act.ok, true, JSON.stringify(act));
  assert.deepEqual(await yearRow("2027-28"), { annual_status: "Active", availability: "Available" },
    "activation leaves the default on");
});

test("a standing pause carries into the new year and activation does not undo it; clearing the pause does", async () => {
  const mc = await sessionFor("morgan.lee@example.org");
  const ax = await sessionFor("alex.moreno@example.org");
  const off = await api("supporter.availability", { available: false }, { cookie: ax });
  assert.equal(off.availability, "Unavailable");
  const pause = (await sql(`SELECT set_by FROM supporter_pauses WHERE person_id = $1 AND cleared_at IS NULL`, [alex]))[0];
  assert.equal(pause.set_by, "supporter", "turning the switch off recorded who did it");

  const sy = await api("member.startYear", { label: "2028-29" }, { cookie: mc });
  assert.equal(sy.ok, true, JSON.stringify(sy));
  assert.deepEqual(await yearRow("2028-29"), { annual_status: "Renewal Required", availability: "Unavailable" },
    "the pause, not the default, decides the new year's row");
  const act = await api("member.activate", { personId: alex }, { cookie: mc });
  assert.equal(act.ok, true, JSON.stringify(act));
  assert.deepEqual(await yearRow("2028-29"), { annual_status: "Active", availability: "Unavailable" },
    "activation never silently undoes a pause");

  const cleared = await api("member.clearPause", { personId: alex }, { cookie: mc });
  assert.equal(cleared.ok, true, JSON.stringify(cleared));
  assert.equal((await yearRow("2028-29")).availability, "Available", "clearing the pause turns offers back on");
});
