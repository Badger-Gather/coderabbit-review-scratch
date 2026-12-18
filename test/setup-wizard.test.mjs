/* First-run setup (multi-campus Phase 3, W2). On the UW campus config the
 * wizard does not apply and the instance is open by fact — proven directly
 * (this is also W7's first-run-gate test: intake is not blocked on UW, which
 * the intake suite covers end to end). The evidence machinery is exercised
 * against the content store; the full non-UW flow is the Phase 3 W6
 * fresh-instance proof. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { freshDatabase, closeAdmin } from "./helpers.mjs";
import * as setup from "../netlify/lib/setup.mjs";
import { saveDraft, publishKeys } from "../netlify/lib/content.mjs";

const ADMIN = { personId: "00000000-0000-0000-0000-000000000001", name: "Setup Tester" };
test.after(async () => { await closeAdmin(); });

test("migration 052 makes the setup record table", () => {
  const sql = fs.readFileSync(new URL("../netlify/database/migrations/052_instance_setup/migration.sql", import.meta.url), "utf8");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS setup_progress/);
});

test("UW: setup does not apply, the instance is open by fact, and writes refuse", async () => {
  assert.equal(setup.setupApplies(), false);
  const { adapter: db, close } = await freshDatabase();
  try {
    assert.equal(await setup.instanceOpen(db), true);
    const state = await setup.setupState(db);
    assert.equal(state.applies, false);
    assert.equal(state.open, true);
    assert.ok(state.steps.every((s) => s.done));
    await assert.rejects(() => setup.confirmStep(db, ADMIN, "identity"), (e) => e.code === "setup.not_applicable");
    await assert.rejects(() => setup.openInstance(db, ADMIN), (e) => e.code === "setup.not_applicable");
  } finally { await close(); }
});

test("safety evidence: the four texts start unchanged and flip as each is replaced", async () => {
  const { adapter: db, close } = await freshDatabase();
  try {
    await db.query(`INSERT INTO people (id, email, name, account_kind) VALUES ($1, 'setup@example.edu', 'Setup Tester', 'local')`, [ADMIN.personId]);
    let state = await setup.safetyState(db);
    assert.equal(state.length, 4);
    assert.ok(state.every((x) => !x.changed), "a fresh instance stands at its starting texts");
    await saveDraft(db, "site", { "home.crisis.body": { value: "Our own crisis line: call 555-0100." } }, { actorId: ADMIN.personId, actorName: ADMIN.name });
    await publishKeys(db, "site", ["home.crisis.body"], { actorId: ADMIN.personId });
    state = await setup.safetyState(db);
    assert.equal(state.find((x) => x.key === "home.crisis.body").changed, true);
    assert.ok(state.filter((x) => x.key !== "home.crisis.body").every((x) => !x.changed));
  } finally { await close(); }
});

test("the setup record round-trips: rows read back with their step names", async () => {
  const { adapter: db, close } = await freshDatabase();
  try {
    await db.query(`INSERT INTO setup_progress (step, completed_by) VALUES ('identity', 'Tester')`);
    const rows = await setup.setupRows(db);
    assert.equal(rows.get("identity").by, "Tester");
    assert.deepEqual([...setup.SETUP_STEPS], ["identity", "safety", "mail", "signin", "people", "content"]);
  } finally { await close(); }
});
