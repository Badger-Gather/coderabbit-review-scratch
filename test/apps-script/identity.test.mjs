/* (f) Identity Sync writes an address only for an active, non-tombstoned mapping; refuses (and
 * reports) an address for a tombstoned SPILL ID; clears addresses on restore; keeps the ledger. */

import test from "node:test";
import assert from "node:assert/strict";
import { loadProject, addSpreadsheet, CREDS } from "./harness.mjs";

const PROPS = { ...CREDS, SPILL_KEY_ID: "identity-test", IDENTITY_WORKBOOK_ID: "identity-wb", SPILL_IDENTITY_SYNC_ENABLED: "true" };

function backend({ tombstones = [], pages = [], ledger = [] }) {
  const acks = [];
  let pull = 0;
  const handler = (call) => {
    switch (call.op) {
      case "identity.tombstones": return { body: { ok: true, purged: tombstones } };
      case "identity.pull": return { body: { ok: true, ...(pages[pull++] || { cursor: call.payload.cursor || "0", more: false, changes: [] }) } };
      case "identity.ack": acks.push(call.payload); return { body: { ok: true } };
      case "identity.ledger": return { body: { ok: true, purges: ledger } };
      default: return { body: { ok: true } };
    }
  };
  return { handler, acks };
}

test("refuses to write an address for a tombstoned SPILL ID and reports it in the ack", () => {
  const be = backend({
    tombstones: [{ spillId: "SPILL-0002", purgeId: "pg-1", purgedAt: "2026-10-01T00:00:00.000Z" }],
    pages: [{ cursor: "4", more: false, changes: [
      { caseKey: "c1", spillId: "SPILL-0001", receivedAt: "2026-10-06T14:00:00.000Z", email: "fictional.spiller.one@wisc.edu", status: "active" },
      { caseKey: "c2", spillId: "SPILL-0002", receivedAt: "2026-09-01T14:00:00.000Z", email: "fictional.spiller.two@wisc.edu", status: "active" },
      { caseKey: "c3", spillId: "SPILL-0003", receivedAt: "2026-09-02T14:00:00.000Z", email: null, status: "purged" },
    ] }],
    ledger: [{ purgeId: "pg-1", performedAt: "2026-10-01T00:00:00.000Z", caseCount: 1, spillIds: ["SPILL-0002"] }],
  });
  const { ctx, state } = loadProject("identity-sync", { props: PROPS, fetchHandler: be.handler });
  const wb = addSpreadsheet(state, "identity-wb", "SPILL: Submitter Identity (Restricted)", {});
  const out = ctx.syncIdentity();
  assert.equal(out.applied, 3);
  assert.equal(out.refused, 1);
  const rows = wb.getSheetByName("Identity").table();
  const by = Object.fromEntries(rows.map((r) => [r["SPILL ID"], r]));
  assert.equal(by["SPILL-0001"]["Submitter Email"], "fictional.spiller.one@wisc.edu");
  assert.equal(by["SPILL-0001"]["Mapping Status"], "Active");
  assert.equal(by["SPILL-0002"]["Submitter Email"], "", "tombstoned: no address written");
  assert.equal(by["SPILL-0002"]["Mapping Status"], "Identity mapping purged");
  assert.equal(by["SPILL-0003"]["Submitter Email"], "");
  assert.equal(be.acks.length, 1);
  assert.equal(be.acks[0].cursor, "4");
  assert.equal(be.acks[0].errors.length, 1);
  assert.equal(be.acks[0].errors[0].key, "SPILL-0002");
  assert.doesNotMatch(JSON.stringify(be.acks), /@/, "the ack never carries an address");
  assert.equal(state.props.SPILL_IDENTITY_CURSOR, "4");
  const ledger = wb.getSheetByName("Purge Ledger").table();
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0]["SPILL IDs"], "SPILL-0002");
  assert.doesNotMatch(state.logs.join("\n"), /@wisc\.edu/, "no address in any log line");
});

test("a later purge clears the address that an earlier sync wrote", () => {
  const be = backend({ pages: [
    { cursor: "1", more: false, changes: [{ spillId: "SPILL-0007", receivedAt: "2026-10-01T00:00:00.000Z", email: "fictional.seven@wisc.edu", status: "active" }] },
    { cursor: "2", more: false, changes: [{ spillId: "SPILL-0007", receivedAt: "2026-10-01T00:00:00.000Z", email: null, status: "purged" }] },
  ] });
  const { ctx, state } = loadProject("identity-sync", { props: PROPS, fetchHandler: be.handler });
  const wb = addSpreadsheet(state, "identity-wb", "Identity", {});
  ctx.syncIdentity();
  assert.equal(wb.getSheetByName("Identity").table()[0]["Submitter Email"], "fictional.seven@wisc.edu");
  ctx.syncIdentity();
  const row = wb.getSheetByName("Identity").table()[0];
  assert.equal(row["Submitter Email"], "");
  assert.equal(row["Mapping Status"], "Identity mapping purged");
  assert.equal(wb.getSheetByName("Identity").table().length, 1, "same row, not a new one");
});

test("enforcePurges clears addresses restored into tombstoned rows", () => {
  const be = backend({ tombstones: [{ spillId: "SPILL-0004" }] });
  const { ctx, state } = loadProject("identity-sync", { props: PROPS, fetchHandler: be.handler });
  const wb = addSpreadsheet(state, "identity-wb", "Identity", {
    Identity: [["SPILL ID", "Received At", "Submitter Email", "Mapping Status", "Synced At"],
      ["SPILL-0004", "", "restored.from.backup@wisc.edu", "Active", ""],
      ["SPILL-0005", "", "fictional.five@wisc.edu", "Active", ""]],
  });
  assert.equal(ctx.enforcePurges().cleared, 1);
  const by = Object.fromEntries(wb.getSheetByName("Identity").table().map((r) => [r["SPILL ID"], r]));
  assert.equal(by["SPILL-0004"]["Submitter Email"], "");
  assert.equal(by["SPILL-0005"]["Submitter Email"], "fictional.five@wisc.edu");
});

test("tombstones and the ledger are fetched as deltas past the stored cursors and merged (13.1.0)", () => {
  const tombs = [
    { spillId: "SPILL-1001", purgeId: "pg-1", purgedAt: "2026-10-01T00:00:00.000Z", seq: 10 },
  ];
  const purges = [
    { purgeId: "pg-1", performedAt: "2026-10-01T00:00:00.000Z", caseCount: 1, spillIds: ["SPILL-1001"], seq: 10 },
  ];
  const tombCalls = [];
  const ledgerCalls = [];
  let pulls = 0;
  const handler = (call) => {
    switch (call.op) {
      case "identity.tombstones": {
        tombCalls.push(String(call.payload.cursor));
        const rows = tombs.filter((t) => t.seq > Number(call.payload.cursor || 0));
        return { body: { ok: true, purged: rows.map(({ seq, ...t }) => t), cursor: rows.length ? String(rows[rows.length - 1].seq) : String(call.payload.cursor || "0"), more: false } };
      }
      case "identity.ledger": {
        ledgerCalls.push(String(call.payload.cursor));
        const rows = purges.filter((p) => p.seq > Number(call.payload.cursor || 0));
        return { body: { ok: true, purges: rows.map(({ seq, ...p }) => p), cursor: rows.length ? String(rows[rows.length - 1].seq) : String(call.payload.cursor || "0"), more: false } };
      }
      case "identity.pull": {
        pulls += 1;
        if (pulls === 1) return { body: { ok: true, cursor: "30", more: false, changes: [
          { caseKey: "c1", spillId: "SPILL-1001", receivedAt: "2026-10-06T14:00:00.000Z", email: "fictional.thousand.one@wisc.edu", status: "active" },
        ] } };
        if (pulls === 2) return { body: { ok: true, cursor: "31", more: false, changes: [
          { caseKey: "c2", spillId: "SPILL-1002", receivedAt: "2026-10-06T15:00:00.000Z", email: "fictional.thousand.two@wisc.edu", status: "active" },
        ] } };
        return { body: { ok: true, cursor: call.payload.cursor || "31", more: false, changes: [] } };
      }
      default: return { body: { ok: true } };
    }
  };
  const { ctx, state } = loadProject("identity-sync", { props: PROPS, fetchHandler: handler });
  const wb = addSpreadsheet(state, "identity-wb", "SPILL: Submitter Identity (Restricted)", {});

  const first = ctx.syncIdentity();
  assert.equal(first.refused, 1, "the address is refused: the SPILL ID was already tombstoned");
  assert.deepEqual(tombCalls, ["0"], "the first sync fetches tombstones from the start");
  assert.deepEqual(ledgerCalls, ["0"]);
  assert.equal(state.props.SPILL_IDENTITY_TOMBSTONE_CURSOR, "10");
  assert.equal(state.props.SPILL_IDENTITY_LEDGER_CURSOR, "10");
  assert.equal(wb.getSheetByName("Purge Ledger").table().length, 1, "only the first purge is in the ledger so far");

  // A second purge happens on the backend, and its case's change arrives in the next pull.
  tombs.push({ spillId: "SPILL-1002", purgeId: "pg-2", purgedAt: "2026-10-02T00:00:00.000Z", seq: 20 });
  purges.push({ purgeId: "pg-2", performedAt: "2026-10-02T00:00:00.000Z", caseCount: 1, spillIds: ["SPILL-1002"], seq: 20 });

  const second = ctx.syncIdentity();
  assert.equal(second.refused, 1, "the new tombstone, fetched as a delta, refuses the new address too");
  assert.deepEqual(tombCalls, ["0", "10"], "the second sync asks only past the stored tombstone cursor");
  assert.deepEqual(ledgerCalls, ["0", "10"], "and only past the stored ledger cursor");
  assert.equal(state.props.SPILL_IDENTITY_TOMBSTONE_CURSOR, "20");
  assert.equal(state.props.SPILL_IDENTITY_LEDGER_CURSOR, "20");
  const ledger = wb.getSheetByName("Purge Ledger").table();
  assert.deepEqual(ledger.map((r) => r["Purge ID"]), ["pg-1", "pg-2"], "the delta merged into the sheet, in order");
  const rows = wb.getSheetByName("Identity").table();
  assert.deepEqual(rows.map((r) => [r["SPILL ID"], r["Submitter Email"], r["Mapping Status"]]),
    [["SPILL-1001", "", "Identity mapping purged"], ["SPILL-1002", "", "Identity mapping purged"]]);
});

test("disabled by default; createIdentityWorkbook never makes a second copy", () => {
  const off = loadProject("identity-sync", { props: { ...CREDS } });
  assert.equal(off.ctx.syncIdentity().skipped, "disabled");
  assert.equal(off.state.fetches.length, 0);
  const created = off.ctx.createIdentityWorkbook();
  assert.equal(created.created, true);
  assert.equal(off.state.props.IDENTITY_WORKBOOK_ID, created.id);
  const ss = off.state.spreadsheets.get(created.id);
  assert.deepEqual(ss.getSheets().map((s) => s.getName()), ["Identity", "Purge Ledger"]);
  const again = off.ctx.createIdentityWorkbook();
  assert.equal(again.created, false);
  assert.equal(off.state.spreadsheets.size, 1);
});

test("an active change with no address stops the sync — nothing written, no ack, cursor unmoved (13.2.0)", () => {
  const be = backend({
    pages: [{ cursor: "9", more: false, changes: [
      { caseKey: "c1", spillId: "SPILL-0011", receivedAt: "2026-10-06T14:00:00.000Z", email: "fictional.eleven@wisc.edu", status: "active" },
      { caseKey: "c2", spillId: "SPILL-0012", receivedAt: "2026-10-06T15:00:00.000Z", email: null, status: "active" },
    ] }],
  });
  const { ctx, state } = loadProject("identity-sync", { props: PROPS, fetchHandler: be.handler });
  const wb = addSpreadsheet(state, "identity-wb", "SPILL: Submitter Identity (Restricted)", {});
  assert.throws(() => ctx.syncIdentity(), /active mapping with no address/);
  assert.equal(wb.getSheetByName("Identity").table().length, 0, "not even the good change on the page was written");
  assert.equal(be.acks.length, 0, "the batch was not acked");
  assert.equal(state.props.SPILL_IDENTITY_CURSOR, undefined, "the cursor did not move");
  assert.match(state.props.SPILL_IDENTITY_LAST_ERROR || "", /no address/, "the failure is recorded as the last error");
});

test("an entry with an unknown status stops the sync the same way (13.2.0)", () => {
  const be = backend({
    pages: [{ cursor: "9", more: false, changes: [
      { caseKey: "c1", spillId: "SPILL-0013", receivedAt: "2026-10-06T14:00:00.000Z", email: null, status: "unreadable" },
    ] }],
  });
  const { ctx, state } = loadProject("identity-sync", { props: PROPS, fetchHandler: be.handler });
  const wb = addSpreadsheet(state, "identity-wb", "SPILL: Submitter Identity (Restricted)", {});
  assert.throws(() => ctx.syncIdentity(), /unknown status/);
  assert.equal(wb.getSheetByName("Identity").table().length, 0);
  assert.equal(be.acks.length, 0);
  assert.equal(state.props.SPILL_IDENTITY_CURSOR, undefined);
});

test("a bad entry on page 2 leaves page 1 applied and the bad page wholly unapplied (13.2.0)", () => {
  const be = backend({
    pages: [
      { cursor: "5", more: true, changes: [
        { caseKey: "c1", spillId: "SPILL-0021", receivedAt: "2026-10-06T14:00:00.000Z", email: "fictional.twentyone@wisc.edu", status: "active" },
      ] },
      { cursor: "9", more: false, changes: [
        { caseKey: "c2", spillId: "SPILL-0022", receivedAt: "2026-10-06T15:00:00.000Z", email: "fictional.twentytwo@wisc.edu", status: "active" },
        { caseKey: "c3", spillId: "SPILL-0023", receivedAt: "2026-10-06T16:00:00.000Z", email: null, status: "active" },
      ] },
    ],
  });
  const { ctx, state } = loadProject("identity-sync", { props: PROPS, fetchHandler: be.handler });
  const wb = addSpreadsheet(state, "identity-wb", "SPILL: Submitter Identity (Restricted)", {});
  assert.throws(() => ctx.syncIdentity(), /active mapping with no address/);
  const rows = wb.getSheetByName("Identity").table();
  assert.deepEqual(rows.map((r) => r["SPILL ID"]), ["SPILL-0021"], "page 1 stands; nothing from page 2 was written");
  assert.equal(be.acks.length, 1, "only page 1 was acked");
  assert.equal(be.acks[0].cursor, "5");
  assert.equal(state.props.SPILL_IDENTITY_CURSOR, "5", "the cursor stands at the last verified page, so the bad page is re-pulled next run");
});
