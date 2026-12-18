/* Reset All Scenarios on a world that has aged or been used (4 December 2026): a scenario's
 * seeded check reads its state exactly as seeded, so time and ordinary use flip it — SC-30's
 * check names Wren's away range, which ends three days after a load, and a pause Dana or
 * Jamie clears by hand flips it too. The scenario then reads as not loaded while its seeded
 * records still stand, and before the fix the reset's clear covered only the scenarios that
 * still read as loaded, so SC-15's rebuild was refused for offering to the still-paused Dana
 * (assignment.supporter_ineligible) and the whole Reset All Scenarios press failed with a
 * server error. The clear now covers the whole library whenever anything is loaded — the
 * widening the load's heal already made — while the rebuild set stays the loaded set.
 * Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, setSettingRaw, personId } from "./helpers.mjs";

let db, tx, testing, pausesDomain, scenarios;
const RC = "jordan.rivera@example.org";
const DANA = "dana.walsh@example.org";
const WREN = "wren.nakamura@example.org";
let actor;

const feedbackCounts = async () => ({
  testimonials: (await sql(`SELECT COUNT(*)::int AS n FROM testimonial_submissions WHERE is_test`))[0].n,
  ratings: (await sql(`SELECT COUNT(*)::int AS n FROM experience_ratings WHERE is_test`))[0].n,
});

before(async () => {
  process.env.SPILL_TESTING_ALLOWED = "1";
  db = await freshDatabase();
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  testing = await import("../netlify/lib/testing.mjs");
  pausesDomain = await import("../netlify/lib/domain/pauses.mjs");
  scenarios = await import("../ops/scenarios.mjs");
  await setSettingRaw("mail.mode", "live");
  actor = { personId: await personId(RC) };
  await tx((t) => testing.setTesting(t, actor, true));
  await tx((t) => testing.loadFictional(t, actor));
});

after(async () => { await db.close(); await closeAdmin(); });

test("reset-all does not duplicate SC-26's unlinkable feedback rows", async () => {
  assert.deepEqual(await feedbackCounts(), { testimonials: 5, ratings: 5 }, "the load seeds five of each");
  await tx((t) => testing.resetAllScenarios(t, actor));
  assert.deepEqual(await feedbackCounts(), { testimonials: 5, ratings: 5 },
    "still five of each after a reset — the set clear runs SC-26's clearExtra, as the per-scenario path does");
});

test("reset-all succeeds after Wren's seeded away range has ended", async () => {
  // Nothing but time passing: the seeded range ends three days after the load, and
  // awayOf reads only ranges that have not ended, so SC-30's seeded check turns false
  // while its pauses and suspension still stand.
  const wren = await personId(WREN);
  await sql(`UPDATE away_dates SET starts_on = CURRENT_DATE - 6, ends_on = CURRENT_DATE - 1 WHERE person_id = $1`, [wren]);
  assert.equal(await tx((t) => scenarios.scenarioById("SC-30").seeded(t)), false,
    "SC-30 reads as not loaded once the away range has ended");

  const out = await tx((t) => testing.resetAllScenarios(t, actor));
  assert.equal(out.reset, true, "the reset completes on the aged world");

  // SC-15 rebuilt over the cleared world: its case stands again, with Dana's assignment on it.
  const sc15 = await tx((t) => scenarios.scenarioCaseIds(t, "SC-15"));
  assert.ok(sc15.length >= 1, "SC-15's case is re-seeded");
  const dana = await personId(DANA);
  const asg = await sql(`SELECT id FROM assignments WHERE case_id = $1 AND person_id = $2`, [sc15[sc15.length - 1], dana]);
  assert.equal(asg.length, 1, "Dana's assignment stands on the rebuilt case");

  // SC-30 read as not loaded, so it is not re-seeded — and its leftover seeded pause is
  // gone with the clear, not left standing. Putting SC-30 back is Load's work.
  assert.equal(await tx((t) => pausesDomain.openPause(t, dana)), null,
    "Dana's leftover seeded pause was cleared, not left standing");
  await tx((t) => testing.loadFictional(t, actor));
  assert.equal(await tx((t) => scenarios.scenarioById("SC-30").seeded(t)), true,
    "a load re-seeds SC-30 over the cleared world");
  const pause = await tx((t) => pausesDomain.openPause(t, dana));
  assert.ok(pause && pause.set_by === "system", "Dana's seeded pause stands again after the load");
});
