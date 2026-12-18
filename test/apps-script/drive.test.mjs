/* (h) Workbook Sync copies uploads into the Badger Supports Google Drive: off until the folder is set;
 * files go under program year › form › person; a file that arrives damaged is refused and reported; a
 * run that wrote a file but never reported it does not write it twice. Fictional people only. */

import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { loadProject, addSpreadsheet, CREDS, WORKBOOKS, MockDrive } from "./harness.mjs";

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c50000000049454e44ae426082", "hex");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

function upload(id, extra = {}) {
  return { id, mime: "image/png", size: PNG.length, sha256: sha(PNG), bytes: PNG.toString("base64"),
    folder: ["2026-27", "Onboarding Form", "Rory Fictional (AP-FX1234)"], fileName: `rrr done · ${id.slice(0, 8)}.png`,
    question: "Upload your RRR certificate", response: "F-FX00000001", submittedAt: "2026-10-08T15:00:00.000Z", ...extra };
}

function backend(pages) {
  const acks = [];
  let n = 0;
  const handler = (call) => {
    if (call.op === "files.pending") return { body: { ok: true, ...(pages[n++] || { files: [], more: false }) } };
    if (call.op === "files.ack") { acks.push(call.payload); return { body: { ok: true } }; }
    if (call.op === "sync.pull") return { body: { ok: true, cursor: call.payload.cursor || "0", more: false, changes: [] } };
    return { body: { ok: true, results: [] } };
  };
  return { handler, acks, calls: () => n };
}

function project(be, props = {}) {
  const drive = new MockDrive();
  const root = drive.addFolder("Badger Supports › SPILL uploads");
  const { ctx, state } = loadProject("workbook-sync", { props: { ...CREDS, ...props(root) }, fetchHandler: be.handler, drive });
  for (const [key, name] of [["ADMIN", "Administration"], ["CONFIDENTIAL", "Confidential Operations"], ["MEMBERSHIP", "Membership & Roster"]]) addSpreadsheet(state, WORKBOOKS[key], name, {});
  return { ctx, state, root };
}

test("off until SPILL_DRIVE_FOLDER_ID is set: nothing is asked for", () => {
  const be = backend([{ files: [upload("11111111-1111-4111-8111-111111111111")], more: false }]);
  const { ctx } = project(be, () => ({}));
  assert.match(String(ctx.pushFilesToDrive_().skipped), /SPILL_DRIVE_FOLDER_ID/);
  assert.equal(be.calls(), 0);
});

test("files each upload under year › form › person and reports its Drive file", () => {
  const ok = upload("22222222-2222-4222-8222-222222222222");
  const bad = upload("33333333-3333-4333-8333-333333333333", { sha256: "0".repeat(64) });
  const be = backend([{ files: [ok, bad], more: false }]);
  const { ctx, root, state } = project(be, (r) => ({ SPILL_DRIVE_FOLDER_ID: r.getId() }));
  const out = ctx.pushFilesToDrive_();
  assert.deepEqual({ copied: out.copied, failed: out.failed }, { copied: 1, failed: 1 });

  const folder = root.at("2026-27", "Onboarding Form", "Rory Fictional (AP-FX1234)");
  assert.ok(folder, "the folders are made as needed");
  assert.deepEqual(folder.files.map((f) => f.getName()), [ok.fileName], "the damaged file is not written");
  const file = folder.files[0];
  assert.deepEqual(Buffer.from(file.getBytes().map((b) => b & 255)), PNG, "the bytes arrive unchanged");
  assert.equal(file.getMimeType(), "image/png");
  assert.match(file.description, /Badger SPILL upload 22222222/);

  assert.equal(be.acks.length, 1);
  const [a, b] = be.acks[0].results;
  assert.deepEqual(a, { id: ok.id, driveFileId: file.getId(), url: file.getUrl() });
  assert.equal(b.id, bad.id);
  assert.match(b.error, /checksum/);
  assert.match(state.props.SPILL_LAST_DRIVE, /1 copied, 1 failed/);
});

test("a file already written (the report was lost) is reported again, not written twice", () => {
  const f = upload("44444444-4444-4444-8444-444444444444");
  const be = backend([{ files: [f], more: false }, { files: [f], more: false }]);
  const { ctx, root } = project(be, (r) => ({ SPILL_DRIVE_FOLDER_ID: r.getId() }));
  ctx.pushFilesToDrive_();
  ctx.pushFilesToDrive_();
  const folder = root.at("2026-27", "Onboarding Form", "Rory Fictional (AP-FX1234)");
  assert.equal(folder.files.length, 1);
  assert.equal(be.acks[0].results[0].driveFileId, be.acks[1].results[0].driveFileId);
});

test("the ten-minute sync copies uploads too, and a Drive refusal is reported, not thrown", () => {
  const be = backend([{ files: [upload("55555555-5555-4555-8555-555555555555")], more: false }]);
  const drive = new MockDrive();
  const root = drive.addFolder("SPILL uploads");
  drive.refuse = "Drive storage quota exceeded";
  const { ctx, state } = loadProject("workbook-sync", { props: { ...CREDS, SPILL_DRIVE_FOLDER_ID: root.getId() }, fetchHandler: be.handler, drive });
  for (const [key, name] of [["ADMIN", "Administration"], ["CONFIDENTIAL", "Confidential Operations"], ["MEMBERSHIP", "Membership & Roster"]]) addSpreadsheet(state, WORKBOOKS[key], name, {});
  const summary = ctx.scheduledSync();
  assert.deepEqual({ copied: summary.drive.copied, failed: summary.drive.failed }, { copied: 0, failed: 1 });
  assert.match(be.acks[0].results[0].error, /quota/);
});
