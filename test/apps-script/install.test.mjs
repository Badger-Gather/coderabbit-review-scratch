/* (b) install() is idempotent, removes only duplicates of its own handlers, and preserves every
 * unrelated trigger. */

import test from "node:test";
import assert from "node:assert/strict";
import { loadProject, CREDS, WORKBOOKS } from "./harness.mjs";

const keyOf = (t) => `${t.handler}|${t.sourceId || ""}`;

test("workbook-sync: install twice → exactly one of each managed trigger, unrelated kept", () => {
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS });
  // An unrelated trigger and a stale duplicate of ours already exist.
  state.triggers.push({ id: "u1", handler: "someOtherAutomation", sourceId: null, getHandlerFunction() { return this.handler; }, getTriggerSourceId() { return this.sourceId; } });
  state.triggers.push({ id: "d1", handler: "scheduledSync", sourceId: null, getHandlerFunction() { return this.handler; }, getTriggerSourceId() { return this.sourceId; } });
  state.triggers.push({ id: "d2", handler: "scheduledSync", sourceId: null, getHandlerFunction() { return this.handler; }, getTriggerSourceId() { return this.sourceId; } });
  ctx.install();
  ctx.install();
  const managed = state.triggers.filter((t) => t.handler !== "someOtherAutomation");
  assert.equal(managed.length, 8);
  assert.equal(new Set(managed.map(keyOf)).size, 8, "no duplicates");
  const backup = state.props.SPILL_BACKUP_ID;
  assert.ok(backup && !Object.values(WORKBOOKS).includes(backup), "install makes the backup spreadsheet, once");
  assert.equal([...state.spreadsheets.keys()].filter((id) => id.startsWith("created-")).length, 1);
  assert.ok(managed.some((t) => t.handler === "spillOnOpen" && t.sourceId === backup), "the backup gets its menu");
  assert.ok(state.triggers.some((t) => t.handler === "someOtherAutomation"), "unrelated trigger preserved");
  for (const id of Object.values(WORKBOOKS)) {
    assert.ok(managed.some((t) => t.handler === "spillOnOpen" && t.sourceId === id));
    assert.ok(managed.some((t) => t.handler === "spillOnEdit" && t.sourceId === id));
  }
  assert.ok(managed.some((t) => t.handler === "spillOnFormSubmit" && t.sourceId === WORKBOOKS.ADMIN));
  assert.equal(managed.filter((t) => t.handler === "scheduledSync").length, 0, "both stale clock triggers were removed — Workbook Sync is manual-only (6 December 2026)");
  assert.equal(state.props.SPILL_SYNC_VERSION, "13.8.1");
  const inv = ctx.triggerInventory();
  assert.deepEqual([...inv.missing], []);
  assert.deepEqual([...inv.duplicates], []);
  assert.deepEqual([...inv.unrelated], ["someOtherAutomation"]);
});

test("workbook-sync: upgrade recreates ours only; uninstall removes ours only", () => {
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS });
  state.triggers.push({ id: "u1", handler: "handleEdit", sourceId: WORKBOOKS.ADMIN, getHandlerFunction() { return this.handler; }, getTriggerSourceId() { return this.sourceId; } });
  ctx.install();
  ctx.upgrade();
  assert.equal(state.triggers.filter((t) => t.handler !== "handleEdit").length, 8);
  assert.equal(state.triggers.find((t) => t.handler === "scheduledSync"), undefined, "upgrade creates no clock trigger — manual-only");
  ctx.uninstallManagedTriggers();
  assert.deepEqual(state.triggers.map((t) => t.handler), ["handleEdit"], "a legacy-named handler from another script is not ours to remove");
});

test("mail-transport and identity-sync: idempotent clock triggers, unrelated kept", () => {
  for (const [project, expected] of [["mail-transport", { sendQueued: 60, scanInbox: 5, reconcileUncertain: 15 }], ["identity-sync", { syncIdentity: 10 }]]) {
    const { ctx, state } = loadProject(project, { props: CREDS });
    state.triggers.push({ id: "u1", handler: "unrelatedJob", getHandlerFunction() { return this.handler; }, getTriggerSourceId() { return null; } });
    ctx.install();
    ctx.install();
    const ours = state.triggers.filter((t) => t.handler !== "unrelatedJob");
    assert.equal(ours.length, Object.keys(expected).length, project);
    for (const [h, min] of Object.entries(expected)) assert.equal(ours.find((t) => t.handler === h).everyMinutes, min, `${project} ${h}`);
    assert.ok(state.triggers.some((t) => t.handler === "unrelatedJob"));
  }
});

test("legacy retirement changes nothing, even when told to apply (the old workbooks are read only)", async () => {
  const { addSpreadsheet } = await import("./harness.mjs");
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS });
  const conf = addSpreadsheet(state, WORKBOOKS.CONFIDENTIAL, "Confidential Operations", { "SPILL Operations": [["Spiller Wisc Email", "Spill ID"], ["fictional@wisc.edu", "SPILL-0001"]] });
  const admin = addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", { Home: [[""]] });
  addSpreadsheet(state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", {});
  for (const out of [ctx.retireLegacyAutomation(), ctx.retireLegacyAutomation(true)]) {
    assert.equal(out.applied, false);
    assert.ok(out.plan.some((x) => /SPILL Operations: history only/.test(x)));
  }
  const sheet = conf.getSheetByName("SPILL Operations");
  assert.equal(sheet.protections.length, 0, "no protection added");
  assert.equal(sheet.getLastRow(), 2, "rows kept");
  assert.deepEqual(admin.getSheetByName("Home").table(), [], "Home untouched");
  assert.ok(ctx.legacyRetirementChecklist().join("\n").includes("uninstallManagedTriggers()"));
});
