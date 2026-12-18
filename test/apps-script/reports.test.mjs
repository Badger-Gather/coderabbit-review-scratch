/* (c) scheduledSync pulls report changes into the backup spreadsheet (made once, its ID kept in
 * SPILL_BACKUP_ID), upserts by key without duplicating rows, marks removed records instead of deleting
 * them, re-keys a person whose key changed, and acks the cursor. The three old workbooks are never
 * written (the owner, 9 October 2026). */

import test from "node:test";
import assert from "node:assert/strict";
import { loadProject, addSpreadsheet, CREDS, WORKBOOKS } from "./harness.mjs";

function backend(pages) {
  const acks = [];
  let pull = 0;
  const handler = (call) => {
    if (call.op === "sync.pull") {
      const page = pages[pull++] || { cursor: call.payload.cursor || "0", more: false, changes: [] };
      return { body: { ok: true, ...page } };
    }
    if (call.op === "sync.ack") { acks.push(call.payload); return { body: { ok: true } }; }
    return { body: { ok: true, results: [] } };
  };
  return { handler, acks };
}

const backupOf = (state) => state.spreadsheets.get(state.props.SPILL_BACKUP_ID);
/* Every tab and cell of a workbook, to show it did not change. */
const snapshot = (ss) => JSON.stringify(ss.getSheets().map((s) => [s.name, s.rows, s.protections.length]));

const caseRow = (id, status, extra = {}) => ({ "SPILL ID": id, "Program Year": "2026-27", "Received At": "2026-10-06T14:00:00.000Z", Status: status, Stage: status, ...extra });

test("upsert by key, then update in place, then mark removed — and ack each page", () => {
  const be = backend([
    { cursor: "12", more: false, changes: [
      { topic: "case_report", key: "SPILL-0001", seq: 11, deleted: false, row: caseRow("SPILL-0001", "awaiting_screening") },
      { topic: "case_report", key: "SPILL-0002", seq: 12, deleted: false, row: caseRow("SPILL-0002", "cleared") },
    ] },
    { cursor: "20", more: false, changes: [
      { topic: "case_report", key: "SPILL-0001", seq: 18, deleted: false, row: caseRow("SPILL-0001", "cleared", { "New Backend Column": "kept" }) },
      { topic: "case_report", key: "SPILL-0003", seq: 19, deleted: false, row: caseRow("SPILL-0003", "awaiting_screening") },
      { topic: "case_report", key: "SPILL-0002", seq: 20, deleted: true, row: null },
    ] },
  ]);
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: be.handler });
  const conf = addSpreadsheet(state, WORKBOOKS.CONFIDENTIAL, "Confidential Operations", { "Legacy Notes": [["do not touch"], ["still here"]] });
  addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", {});
  addSpreadsheet(state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", {});

  const before = [conf, state.spreadsheets.get(WORKBOOKS.ADMIN), state.spreadsheets.get(WORKBOOKS.MEMBERSHIP)].map(snapshot);
  const first = ctx.scheduledSync();
  assert.deepEqual([...first.errors], []);
  const backup = backupOf(state);
  assert.ok(backup && !Object.values(WORKBOOKS).includes(backup.getId()), "a new spreadsheet, remembered");
  assert.equal(conf.getSheetByName("SPILL Cases (Portal)"), null, "not in the old workbook");
  const tab = backup.getSheetByName("SPILL Cases (Portal)");
  assert.ok(tab, "report tab created in the backup");
  const status = backup.getSheetByName("Sync status");
  assert.ok(status && backup.getSheetByName("Sheet1") === null, "the blank first tab becomes Sync status");
  assert.match(String(status.cell(2, 2)), /^COMPLETE/);
  assert.equal(tab.table().length, 2);
  assert.equal(state.props.SPILL_SYNC_CURSOR, "12");
  assert.equal(be.acks[0].cursor, "12");
  assert.equal(be.acks[0].appliedCount, 2);
  assert.ok(tab.protections.some((p) => p.warningOnly && /Managed by Badger SPILL/.test(p.description)));
  assert.ok(tab.table()[0]["Received At"] instanceof Date, "ISO instants become dates");

  ctx.scheduledSync();
  const rows = tab.table();
  assert.equal(rows.length, 3, "updated in place, no duplicate row");
  assert.deepEqual(rows.map((r) => r["SPILL ID"]), ["SPILL-0001", "SPILL-0002", "SPILL-0003"]);
  assert.equal(rows[0].Status, "cleared");
  assert.equal(rows[0]["New Backend Column"], "kept", "a column the backend adds later is appended");
  assert.equal(rows[1].Status, "Removed", "deleted record is marked, not removed");
  assert.equal(state.props.SPILL_SYNC_CURSOR, "20");
  assert.equal(be.acks.length, 2);
  // The pull asked from the stored cursor.
  const pulls = state.fetches.filter((f) => f.op === "sync.pull");
  assert.equal(pulls[0].payload.cursor, null);
  assert.equal(pulls[1].payload.cursor, "12");
  // The old workbooks did not change at all, and one backup serves every sync.
  assert.deepEqual([conf, state.spreadsheets.get(WORKBOOKS.ADMIN), state.spreadsheets.get(WORKBOOKS.MEMBERSHIP)].map(snapshot), before);
  assert.equal([...state.spreadsheets.keys()].filter((id) => id.startsWith("created-")).length, 1);
});

test("a trainee's report row is re-keyed on activation instead of duplicated", () => {
  const be = backend([
    { cursor: "3", more: false, changes: [{ topic: "membership_report", key: "harper.quinn@example.org", seq: 3, row: { "Person Key": "harper.quinn@example.org", SSID: "", Name: "Harper Quinn", Email: "harper.quinn@example.org", "Current Stage": "ready" } }] },
    { cursor: "9", more: false, changes: [{ topic: "membership_report", key: "#1042", seq: 9, row: { "Person Key": "#1042", SSID: "#1042", Name: "Harper Quinn", Email: "harper.quinn@example.org", "Current Stage": "active" } }] },
  ]);
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: be.handler });
  addSpreadsheet(state, WORKBOOKS.CONFIDENTIAL, "Confidential Operations", {});
  addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", {});
  addSpreadsheet(state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", {});
  ctx.scheduledSync();
  ctx.scheduledSync();
  const rows = backupOf(state).getSheetByName("Roster (Portal)").table();
  assert.equal(rows.length, 1);
  assert.equal(rows[0]["Person Key"], "#1042");
  assert.equal(rows[0]["Current Stage"], "active");
});

test("paged pull continues while `more`, and a refused ack stops without moving the cursor", () => {
  const be = backend([
    { cursor: "5", more: true, changes: [{ topic: "case_report", key: "SPILL-0001", seq: 5, row: caseRow("SPILL-0001", "cleared") }] },
    { cursor: "6", more: false, changes: [{ topic: "case_report", key: "SPILL-0002", seq: 6, row: caseRow("SPILL-0002", "cleared") }] },
  ]);
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: be.handler });
  addSpreadsheet(state, WORKBOOKS.CONFIDENTIAL, "Confidential Operations", {});
  addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", {});
  addSpreadsheet(state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", {});
  ctx.scheduledSync();
  assert.equal(state.props.SPILL_SYNC_CURSOR, "6");
  assert.equal(be.acks.length, 2);

  const refusing = (call) => (call.op === "sync.ack" ? { body: { ok: false, code: "request.invalid" } } : call.op === "sync.pull"
    ? { body: { ok: true, cursor: "99", more: false, changes: [] } } : { body: { ok: true, results: [] } });
  const second = loadProject("workbook-sync", { props: { ...CREDS, SPILL_SYNC_CURSOR: "40" }, fetchHandler: refusing });
  addSpreadsheet(second.state, WORKBOOKS.CONFIDENTIAL, "Confidential Operations", {});
  addSpreadsheet(second.state, WORKBOOKS.ADMIN, "Administration", {});
  addSpreadsheet(second.state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", {});
  const out = second.ctx.scheduledSync();
  assert.equal(second.state.props.SPILL_SYNC_CURSOR, "40");
  assert.ok(out.errors.some((e) => /sync.ack refused/.test(e)));
});

test("rebuildFromSnapshot replaces only its own tab's rows, in the backup", () => {
  const handler = (call) => (call.op === "sync.snapshot"
    ? { body: { ok: true, rows: [{ "Practice ID": "PRAC-0001", Status: "offered" }, { "Practice ID": "PRAC-0002", Status: "approved" }], total: 2, nextOffset: null } }
    : { body: { ok: true } });
  const { ctx, state } = loadProject("workbook-sync", { props: { ...CREDS, SPILL_BACKUP_ID: "backup-fx" }, fetchHandler: handler });
  const backup = addSpreadsheet(state, "backup-fx", "Badger SPILL Backup", {
    "Practice (Portal)": [["Practice ID", "Status"], ["PRAC-0009", "stale"], ["PRAC-0010", "stale"], ["PRAC-0011", "stale"]],
    "Supporters (Portal)": [["Person Key"], ["keep"]],
  });
  const admin = addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", { "Practice (Portal)": [["Practice ID", "Status"], ["PRAC-0009", "stale"]] });
  const before = snapshot(admin);
  const r = ctx.rebuildFromSnapshot("practice_report");
  assert.equal(r.rows, 2);
  assert.deepEqual(backup.getSheetByName("Practice (Portal)").table().map((x) => x["Practice ID"]), ["PRAC-0001", "PRAC-0002"]);
  assert.equal(backup.getSheetByName("Supporters (Portal)").table().length, 1);
  assert.equal(snapshot(admin), before, "the old workbook's own old tab is left as it was");
});

test("a backup ID that names an old workbook is refused, and nothing is written there", () => {
  const be = backend([{ cursor: "1", more: false, changes: [{ topic: "case_report", key: "SPILL-0001", seq: 1, row: caseRow("SPILL-0001", "cleared") }] }]);
  const { ctx, state } = loadProject("workbook-sync", { props: { ...CREDS, SPILL_BACKUP_ID: WORKBOOKS.CONFIDENTIAL }, fetchHandler: be.handler });
  const conf = addSpreadsheet(state, WORKBOOKS.CONFIDENTIAL, "Confidential Operations", { Home: [[""]] });
  addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", {});
  addSpreadsheet(state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", {});
  const before = snapshot(conf);
  const out = ctx.scheduledSync();
  assert.ok(out.errors.some((e) => /SPILL_BACKUP_ID names one of the old workbooks/.test(e)));
  assert.equal(snapshot(conf), before);
  assert.equal(state.props.SPILL_SYNC_CURSOR, undefined, "the cursor does not move past rows that were not written");
});

test("text that Sheets would read as a formula reaches the backup as the words typed (security audit run 1)", () => {
  const typed = '=HYPERLINK("https://attacker.example/x","Open")';
  const be = backend([{ cursor: "2", more: false, changes: [
    { topic: "membership_report", key: "fictional.formula@wisc.edu", seq: 2, row: { "Person Key": "fictional.formula@wisc.edu", SSID: "", Name: typed, Email: "fictional.formula@wisc.edu", Pronouns: "+they", Note: "-1", Other: "@x", Count: -1, "Current Stage": "ready" } },
  ] }]);
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: be.handler });
  addSpreadsheet(state, WORKBOOKS.CONFIDENTIAL, "Confidential Operations", {});
  addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", {});
  addSpreadsheet(state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", {});
  ctx.scheduledSync();
  const [row] = backupOf(state).getSheetByName("Roster (Portal)").table();
  assert.equal(row.Name, `'${typed}`, "a leading apostrophe makes Sheets keep it as text");
  assert.deepEqual([row.Pronouns, row.Note, row.Other], ["'+they", "'-1", "'@x"]);
  assert.equal(row.Count, -1, "a number stays a number");
  assert.equal(row["Person Key"], "fictional.formula@wisc.edu");
  assert.equal(row["Current Stage"], "ready");
});

test("a topic whose rows fail to apply keeps its cursor, and the next sync is served those rows again (13.7.0)", () => {
  const acks = [];
  const pulls = [];
  const memberRow = { "Person Key": "harper.quinn@example.org", SSID: "", Name: "Harper Quinn", Email: "harper.quinn@example.org", "Current Stage": "ready" };
  const handler = (call) => {
    if (call.op === "sync.pull") {
      pulls.push(call.payload);
      const floors = call.payload.cursors || {};
      const changes = [];
      if (call.payload.topics.includes("membership_report") && Number(floors.membership_report || 0) < 6)
        changes.push({ topic: "membership_report", key: "harper.quinn@example.org", seq: 6, deleted: false, row: memberRow });
      if (call.payload.topics.includes("case_report") && Number(floors.case_report || 0) < 5)
        changes.push({ topic: "case_report", key: "SPILL-0001", seq: 5, deleted: false, row: caseRow("SPILL-0001", "cleared") });
      return { body: { ok: true, cursor: String(changes.length ? Math.max(...changes.map((c) => c.seq)) : 0), more: false, changes } };
    }
    if (call.op === "sync.ack") { acks.push(call.payload); return { body: { ok: true } }; }
    return { body: { ok: true, results: [] } };
  };
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: handler });
  addSpreadsheet(state, WORKBOOKS.CONFIDENTIAL, "Confidential Operations", {});
  addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", {});
  addSpreadsheet(state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", {});
  // The membership apply fails once, the way a Sheets error would; everything else applies.
  let failMembership = true;
  const realApply = ctx.applyReportRows_;
  ctx.applyReportRows_ = (topic, changes) => {
    if (failMembership && topic === "membership_report") throw new Error("fictional Sheets failure");
    return realApply(topic, changes);
  };
  const first = ctx.scheduledSync();
  assert.equal(first.reports.errors, 1, "the failure is reported, not hidden");
  const backup = backupOf(state);
  assert.equal(backup.getSheetByName("SPILL Cases (Portal)").table().length, 1, "the case row landed");
  assert.equal(backup.getSheetByName("Roster (Portal)"), null, "the failed topic wrote nothing");
  assert.equal(acks[0].cursors.membership_report, "0", "the failed topic is acked at its old floor, not the page cursor");
  assert.equal(acks[0].cursors.case_report, "6", "the applied topic takes the drained page's high-water mark");
  assert.equal(acks[0].cursor, "0", "the shared cursor is the lowest floor");
  assert.deepEqual(acks[0].errors.map((e) => e.topic), ["membership_report"]);
  assert.equal(state.props.SPILL_SYNC_CURSOR, "0");
  const stored = JSON.parse(state.props.SPILL_SYNC_CURSORS);
  assert.equal(stored.membership_report, 0);
  assert.equal(stored.case_report, 6);

  failMembership = false;
  const second = ctx.scheduledSync();
  assert.equal(second.reports.errors, 0);
  assert.equal(pulls[1].cursors.membership_report, "0", "the next pull asks from the held floor");
  const roster = backup.getSheetByName("Roster (Portal)").table();
  assert.equal(roster.length, 1, "the failed row was served again and landed — no recoverSync() by hand");
  assert.equal(roster[0]["Person Key"], "harper.quinn@example.org");
  assert.equal(JSON.parse(state.props.SPILL_SYNC_CURSORS).membership_report, 6);
  assert.equal(state.props.SPILL_SYNC_CURSOR, "6");
});

test("a failure on an early page is still in the run's last ack, and the topic is re-served next sync (13.7.0)", () => {
  const acks = [];
  let pulls = 0;
  const memberRow = { "Person Key": "harper.quinn@example.org", SSID: "", Name: "Harper Quinn", Email: "harper.quinn@example.org", "Current Stage": "ready" };
  const handler = (call) => {
    if (call.op === "sync.pull") {
      pulls += 1;
      const floors = call.payload.cursors || {};
      if (pulls === 1) return { body: { ok: true, cursor: "6", more: true, changes: [
        { topic: "membership_report", key: "harper.quinn@example.org", seq: 6, deleted: false, row: memberRow },
        { topic: "case_report", key: "SPILL-0001", seq: 5, deleted: false, row: caseRow("SPILL-0001", "cleared") } ] } };
      if (call.payload.topics.includes("membership_report") && Number(floors.membership_report || 0) < 6)
        return { body: { ok: true, cursor: "6", more: false, changes: [
          { topic: "membership_report", key: "harper.quinn@example.org", seq: 6, deleted: false, row: memberRow } ] } };
      return { body: { ok: true, cursor: "7", more: false, changes: [
        { topic: "case_report", key: "SPILL-0002", seq: 7, deleted: false, row: caseRow("SPILL-0002", "cleared") } ] } };
    }
    if (call.op === "sync.ack") { acks.push(call.payload); return { body: { ok: true } }; }
    return { body: { ok: true, results: [] } };
  };
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: handler });
  addSpreadsheet(state, WORKBOOKS.CONFIDENTIAL, "Confidential Operations", {});
  addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", {});
  addSpreadsheet(state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", {});
  let failMembership = true;
  const realApply = ctx.applyReportRows_;
  ctx.applyReportRows_ = (topic, changes) => {
    if (failMembership && topic === "membership_report") throw new Error("fictional Sheets failure");
    return realApply(topic, changes);
  };
  const first = ctx.scheduledSync();
  assert.equal(first.reports.errors, 1);
  assert.equal(acks.length, 2, "one ack per page");
  assert.deepEqual(acks[1].errors.map((e) => e.topic), ["membership_report"], "page two's ack still carries page one's failure");
  assert.equal(acks[1].cursors.membership_report, "0", "and its cursor is still held after the whole run");
  failMembership = false;
  ctx.scheduledSync();
  const roster = backupOf(state).getSheetByName("Roster (Portal)").table();
  assert.equal(roster.length, 1, "the row is served again on the next sync and lands");
});
