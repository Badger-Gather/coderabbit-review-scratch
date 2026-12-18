/* Post-setup verification checks (multi-campus Phase 3, W4). The checks read
 * evidence; this suite proves their shape, that the mail and test-SPILL
 * checks flip on evidence, that the test-SPILL check stays green on the
 * go-live audit record after test material is removed, and that the go-live
 * gate refuses while any check fails. The full green run is the W6 proof. */
import test from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin } from "./helpers.mjs";
import { runSetupChecks } from "../netlify/lib/setup-checks.mjs";
import { setupChecksGate } from "../netlify/lib/setup.mjs";
import { audit } from "../netlify/lib/audit.mjs";
import { setSetting } from "../netlify/lib/settings.mjs";

test.after(async () => { await closeAdmin(); });
const byId = (checks) => Object.fromEntries(checks.map((c) => [c.id, c]));

test("seven checks, each with a plain-language detail, failing honestly on a fresh instance", async () => {
  const { adapter: db, close } = await freshDatabase();
  try {
    // The harness profile is UW, which is open by fact; a live instance has
    // intake switched on, so the doors check reads its doors as a live
    // instance's are. (On a campus still setting up, the same check reads
    // the environment gates instead — the W6/W7 instance proofs cover that.)
    await setSetting(db, "intake.enabled", true, {});
    const checks = await runSetupChecks(db);
    assert.deepEqual(checks.map((c) => c.id), ["config", "mail", "signin", "testspill", "disable", "platform", "doors"]);
    assert.equal(byId(checks).doors.ok, true, "the test environment enables both doors");
    for (const c of checks) assert.ok(typeof c.detail === "string" && c.detail.length > 0, `${c.id} explains itself`);
    const ids = byId(checks);
    assert.equal(ids.mail.ok, false);
    assert.equal(ids.testspill.ok, false);
    assert.equal(ids.disable.ok, false);
    assert.equal(ids.platform.ok, false);
  } finally { await close(); }
});

test("the mail check flips only on a transport delivery — a testing-mode capture does not count", async () => {
  const { adapter: db, close } = await freshDatabase();
  try {
    const ins = (id, key, provider) => db.query(
      `INSERT INTO outbound_messages (id, dedupe_key, kind, template_key, recipient_kind, recipient_ref, render_spec, status, is_test, reply_token, provider_message_id)
       VALUES ($1, $2, 'setup_test', 'setup_test', 'person', 'x', '{}'::jsonb, 'sent', true, 'tok', $3)`, [id, key, provider]);
    await ins("OM-TEST0", "setup-check-0", "test-OM-TEST0");
    let ids = byId(await runSetupChecks(db));
    assert.equal(ids.mail.ok, false, "a copy caught by testing mode is not a delivery");
    await ins("OM-TEST1", "setup-check-1", "gmail-abc123");
    ids = byId(await runSetupChecks(db));
    assert.equal(ids.mail.ok, true);
    assert.match(ids.mail.detail, /delivered/);
  } finally { await close(); }
});

test("the test-SPILL check flips on a completed test case, and stays green on the go-live record", async () => {
  const { adapter: db, close } = await freshDatabase();
  try {
    await db.query(
      `INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref, is_test)
       VALUES ('SPILL-9001', '2026-27', 'sent', NOW(), 'ref', true)`);
    let ids = byId(await runSetupChecks(db));
    assert.equal(ids.testspill.ok, true);
    await db.query(`DELETE FROM cases WHERE spill_id = 'SPILL-9001'`);
    ids = byId(await runSetupChecks(db));
    assert.equal(ids.testspill.ok, false, "removed test material reads as not done — until go-live recorded it");
    await audit(db, { action: "setup.open", targetType: "setup", targetId: "example", details: { checks: [{ id: "testspill", ok: true }] } });
    ids = byId(await runSetupChecks(db));
    assert.equal(ids.testspill.ok, true);
    assert.match(ids.testspill.detail, /before go-live/);
  } finally { await close(); }
});

test("the go-live gate refuses while checks fail, naming them", async () => {
  const { adapter: db, close } = await freshDatabase();
  try {
    await assert.rejects(() => setupChecksGate(db), (e) => e.code === "setup.checks_failed" && e.extra.failing.includes("mail") && e.extra.failing.includes("testspill"));
  } finally { await close(); }
});
