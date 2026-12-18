/* Workbook Sync 13.7.0 per-topic cursors: a topic acked at its own sequence stays behind
 * until it is acked there, and a pull carrying per-topic floors serves the lagging topic's
 * rows again while the topics that applied are not re-served. The legacy single-cursor
 * behaviour is pinned by test/edges.test.mjs and test/quiet-path.test.mjs. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, service, SERVICE, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, offer } from "./flow.mjs";

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); await setSettingRaw("intake.enabled", true); });
after(async () => { await db.close(); await closeAdmin(); });

test("per-topic ack and pull: a lagging topic is re-served, the others are not", async () => {
  const c = await newCase();
  await screenAndClear(c.caseId);
  await offer(c.caseId, 2);

  const first = await service("sync.pull", { cursor: null, topics: ["case_report", "assignment_report"], limit: 2000 }, SERVICE.sync);
  assert.equal(first.ok, true);
  assert.ok(first.changes.some((x) => x.topic === "case_report"), "the new case is served");
  assert.ok(first.changes.some((x) => x.topic === "assignment_report"), "its assignments are served");
  const caseSeq = Math.max(...first.changes.filter((x) => x.topic === "case_report").map((x) => x.seq));
  assert.equal(first.cursors.case_report, String(caseSeq), "the reply carries each topic's own floor");

  /* The workbook applied the cases and failed on the assignments: it acks each topic at its
   * own sequence — case at its high-water, assignments at 0. */
  const ack = await service("sync.ack", { cursor: "0", cursors: { case_report: String(caseSeq), assignment_report: "0" },
    topics: ["case_report", "assignment_report"], appliedCount: 1,
    errors: [{ topic: "assignment_report", key: "*", message: "fictional apply failure" }] }, SERVICE.sync);
  assert.equal(ack.ok, true);
  const rows = await sql(`SELECT topic, acked_seq, last_errors FROM sync_cursors WHERE consumer = 'workbook-sync'`);
  const byTopic = Object.fromEntries(rows.map((r) => [r.topic, r]));
  assert.equal(String(byTopic.case_report.acked_seq), String(caseSeq), "the applied topic acked at its own sequence");
  assert.equal(String(byTopic.assignment_report.acked_seq), "0", "the failed topic was NOT acked forward");
  assert.ok(JSON.stringify(byTopic.assignment_report.last_errors).includes("fictional apply failure"), "its error is kept on its own row");
  assert.equal(JSON.stringify(byTopic.case_report.last_errors).includes("fictional"), false, "and not on the other topic's");

  /* The next pull, carrying the same per-topic floors, serves the assignments again —
   * and none of the case rows the workbook already has. */
  const second = await service("sync.pull", { cursor: "0", cursors: { case_report: String(caseSeq), assignment_report: "0" },
    topics: ["case_report", "assignment_report"], limit: 2000 }, SERVICE.sync);
  assert.equal(second.ok, true);
  assert.ok(second.changes.length > 0, "the lagging topic has rows to re-serve");
  assert.ok(second.changes.every((x) => x.topic === "assignment_report"), "only the lagging topic is re-served");
  assert.equal(second.cursors.case_report, String(caseSeq), "the applied topic's floor stands");
  assert.ok(Number(second.cursors.assignment_report) > 0, "the lagging topic's floor now reaches its rows");
});
