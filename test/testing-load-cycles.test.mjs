/* Load cycles (25 November 2026): a full load, a switch-off, and a load again on the
 * world the switch-off left behind. The switch-off stands every fictional person down
 * and deletes their practice attempts but not their command results; the second load
 * must still seed the whole library — SC-28 (whose trainees a scenario, not the base
 * fixtures, creates) and SC-40 (whose build spends the send results of its own sends)
 * are the two that proved it. Driven the way the Operations › Development page drives
 * it: loadFictionalStep, one scenario per call. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, setSettingRaw, personId } from "./helpers.mjs";

let db, tx, testing, scenarios;
const RC = "jordan.rivera@example.org";
let actor;

async function pageLoad() {
  await tx((t) => testing.loadFictionalStep(t, actor, "people"));
  await tx((t) => testing.loadFictionalStep(t, actor, "applicants"));
  await tx((t) => testing.loadFictionalStep(t, actor, "spills"));
  let from = 0;
  for (;;) {
    const step = await tx((t) => testing.loadFictionalStep(t, actor, "scenarios", from));
    if (!step.more) return step;
    from = step.done;
  }
}

/* The registry's own seeded reading (ops/scenarios.mjs › isSeeded): a non-case
 * scenario answers for itself; a case scenario is seeded when it has a case. */
const seededCount = () => tx(async (t) => {
  let n = 0;
  for (const def of scenarios.SCENARIOS) {
    const ok = def.kind && def.kind !== "case"
      ? await def.seeded(t)
      : (await scenarios.scenarioCaseIds(t, def.id)).length > 0;
    if (ok) n++;
  }
  return n;
});

before(async () => {
  process.env.SPILL_TESTING_ALLOWED = "1";
  db = await freshDatabase();
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  testing = await import("../netlify/lib/testing.mjs");
  scenarios = await import("../ops/scenarios.mjs");
  await setSettingRaw("mail.mode", "live");
  actor = { personId: await personId(RC) };
  await tx((t) => testing.setTesting(t, actor, true));
});

after(async () => { await db.close(); await closeAdmin(); });

test("a load after a switch-off seeds the whole library again", async () => {
  const first = await pageLoad();
  assert.equal(first.done, 69);
  assert.equal(await seededCount(), 69);

  await tx((t) => testing.setTesting(t, actor, false));
  // The switch-off's own state: the scenario-created trainee stands down.
  const tobi = (await sql(`SELECT intranet_active, removed_from_spill FROM people WHERE lower(email) = 'tobi.aldana@example.org'`))[0];
  assert.deepEqual([tobi.intranet_active, tobi.removed_from_spill], [false, true]);

  await tx((t) => testing.setTesting(t, actor, true));
  const second = await pageLoad();
  assert.equal(second.done, 69);
  assert.equal(await seededCount(), 69, "every scenario reads seeded after the reload");
});

test("a second switch-off and load completes the same way", async () => {
  await tx((t) => testing.setTesting(t, actor, false));
  await tx((t) => testing.setTesting(t, actor, true));
  const again = await pageLoad();
  assert.equal(again.done, 69);
  assert.equal(await seededCount(), 69);
});
