/* Readiness events from the Administration form tabs and the Membership Training Check-In:
 * stable source ids, occurredAt from the sheet (never "now"), topics from the comfort headers,
 * incremental by high-water mark, and the edit handler's check-in stamp. */

import test from "node:test";
import assert from "node:assert/strict";
import { loadProject, addSpreadsheet, CREDS, WORKBOOKS } from "./harness.mjs";

function capture() {
  const batches = [];
  const handler = (call) => {
    if (call.op === "readiness.events") { batches.push(call.payload.events); return { body: { ok: true, results: call.payload.events.map((e) => ({ sourceEventId: e.sourceEventId, status: "applied" })) } }; }
    if (call.op === "sync.pull") return { body: { ok: true, cursor: "0", more: false, changes: [] } };
    return { body: { ok: true } };
  };
  return { batches, handler };
}

const T1 = new Date("2026-10-01T15:04:05Z");
const T2 = new Date("2026-10-02T16:00:00Z");

function workbooks(state) {
  addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", {
    "Coverage & Comfort": [
      ["Timestamp", "Wisc Email", "How comfortable are you responding to a Spill about Loneliness and isolation?", "How comfortable are you responding to a Spill about Academic stress?"],
      [T1, "Harper.Quinn@example.org ", "Very comfortable", "Somewhat comfortable"],
      ["", "no-timestamp@example.org", "Very comfortable", ""],
    ],
    Applications: [["Timestamp", "Email Address"], [T2, "indigo.reyes@example.org"]],
    "Supporter Agreement (Responses)": [["Timestamp", "Wisc Email"], [T2, "harper.quinn@example.org"]],
  });
  addSpreadsheet(state, WORKBOOKS.CONFIDENTIAL, "Confidential Operations", {});
  const rows = Array.from({ length: 11 }, () => [""]);
  rows.push(["Preferred Name", "Wisc Email", "RSVP Session", "Attending Session", "Check-In", "Attendance Status", "Checked In At"]);
  rows.push(["Harper", "harper.quinn@example.org", "Oct 1", "Oct 1", true, "Attended", T1]);
  rows.push(["Jules", "jules.bennett@example.org", "Oct 1", "Oct 1", false, "RSVP", ""]);
  return addSpreadsheet(state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", { "Training Check-In": rows });
}

test("full scan builds dated events with stable ids and detected tabs", () => {
  const c = capture();
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: c.handler });
  workbooks(state);
  const out = ctx.pushReadinessEvents_({ full: true });
  const events = c.batches.flat();
  assert.equal(out.sent, events.length);
  const topic = events.find((e) => e.kind === "topic_form");
  assert.equal(topic.sourceEventId, `admin:form:Coverage & Comfort:row:2:${T1.toISOString()}`);
  assert.equal(topic.email, "harper.quinn@example.org");
  assert.equal(topic.occurredAt, T1.toISOString());
  assert.deepEqual({ ...topic.detail.topics }, { "Loneliness and isolation": "Very comfortable", "Academic stress": "Somewhat comfortable" });
  assert.ok(!events.some((e) => e.email === "no-timestamp@example.org"), "a row without a timestamp is skipped, never stamped now");
  assert.ok(events.some((e) => e.kind === "application" && e.email === "indigo.reyes@example.org"));
  assert.ok(events.some((e) => e.kind === "agreement" && e.sourceEventId.startsWith("admin:form:Supporter Agreement (Responses):row:2:")), "agreement tab detected by name");
  const training = events.filter((e) => e.kind === "training_attendance");
  assert.equal(training.length, 1);
  assert.equal(training[0].sourceEventId, `membership:checkin:harper.quinn@example.org:${T1.toISOString()}`);
  assert.equal(training[0].detail.session, "Oct 1");
  assert.ok(out.notes.some((n) => /rrr: no tab found/.test(n)));
});

test("Data Onboarding's filled RRR screenshot and signed agreement cells are sent as rrr and agreement", () => {
  // The owner, 17 October 2026: "I want to have a full automatic sync" (the upload already counted them).
  const c = capture();
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: c.handler });
  const T3 = new Date("2026-10-03T12:00:00Z");
  addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", {
    "Data Onboarding": [
      ["Timestamp", "Email Address", "Wisc Email", "Completion of the Recognize, Respond, Refer canvas course.\n\nProvide a screenshot here.",
        "Signed Student Supporter Agreement.\n\nUpload your signed agreement as a PDF.", "I have completed both forms.", "List the first 6 digits on the BACK of your Wiscard."],
      [T1, "personal@example.com", "harper.quinn@example.org", "https://drive.google.com/open?id=fictional1", "https://drive.google.com/open?id=fictional2", "Yes!", "000000"],
      [T2, "indigo.reyes@example.org", "indigo.reyes@example.org", "https://drive.google.com/open?id=fictional3", " ", "Yes!", "000000"],
      [T3, "jules.bennett@example.org", "jules.bennett@example.org", "", "", "Yes!", "000000"],
    ],
  });
  addSpreadsheet(state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", {});
  const out = ctx.pushReadinessEvents_({ full: true });
  const events = c.batches.flat().filter((e) => e.sourceEventId.startsWith("admin:form:Data Onboarding:"));
  assert.deepEqual(events.map((e) => [e.kind, e.email]), [
    ["onboarding_form", "harper.quinn@example.org"], ["rrr", "harper.quinn@example.org"], ["agreement", "harper.quinn@example.org"],
    ["onboarding_form", "indigo.reyes@example.org"], ["rrr", "indigo.reyes@example.org"],
    ["onboarding_form", "jules.bennett@example.org"]], "the Wisc Email; a blank or empty cell is no upload");
  const harper = events.filter((e) => e.email === "harper.quinn@example.org");
  assert.deepEqual(harper.map((e) => e.sourceEventId), ["", ":rrr", ":agreement"].map((x) => `admin:form:Data Onboarding:row:2:${T1.toISOString()}${x}`));
  assert.ok(harper.every((e) => e.occurredAt === T1.toISOString() && e.value === true), "dated when the form was sent");
  assert.ok(!out.notes.some((n) => /^(rrr|agreement): no tab found/.test(n)), "Data Onboarding supplies them, so no tab of their own is missing");
});

test("an Applications row is sent with its answers by heading, so SPILL can make the application; long rows split the batches", () => {
  // The owner, 23 October 2026: "Why is it still saying no application" (13.5.0).
  const c = capture();
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: c.handler });
  const long = "x".repeat(5000);
  const head = ["Timestamp", "Preferred First & Last Name", "Pronouns", "Wisc Email", "Why do you want to be a Student Supporter?", "Pronouns", "Grad year"];
  const rows = [head, [T2, "Fictional Indigo Reyes", "they/them", "indigo.reyes@example.org", long, "ignored", 2028]];
  for (let i = 0; i < 150; i += 1) rows.push([T2, `Fictional Person ${i}`, "", `fictional.p${i}@example.org`, long, "", ""]);
  addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", { Applications: rows });
  addSpreadsheet(state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", {});
  ctx.pushReadinessEvents_({ full: true });
  const events = c.batches.flat().filter((e) => e.kind === "application");
  assert.equal(events.length, 151);
  assert.deepEqual({ ...events[0].detail.row }, {
    Timestamp: T2.toISOString(), "Preferred First & Last Name": "Fictional Indigo Reyes", Pronouns: "they/them", "Wisc Email": "indigo.reyes@example.org",
    "Why do you want to be a Student Supporter?": "x".repeat(ctx.SPILL_SYNC.APPLICATION_CELL), "Grad year": "2028",
  }, "dates as ISO, every cell as text, cut to its length; a repeated heading keeps its first column");
  assert.ok(c.batches.length > 1, "151 events fit one count batch, not one call");
  assert.ok(c.batches.every((b) => JSON.stringify(b).length <= ctx.SPILL_SYNC.READINESS_BATCH_CHARS), "each call stays under the size limit");
});

test("the first sync of a new version scans every row again, then goes back to new rows only", () => {
  const c = capture();
  const { ctx, state } = loadProject("workbook-sync", { props: { ...CREDS, SPILL_READINESS_FULL_SCAN_AT: new Date().toISOString(), SPILL_READINESS_FULL_SCAN_VERSION: "13.3.0" }, fetchHandler: c.handler });
  workbooks(state);
  assert.equal(ctx.pushReadinessEvents_({}).full, true, "pasted over 13.3.0: old rows are read again");
  assert.equal(state.props.SPILL_READINESS_FULL_SCAN_VERSION, ctx.SPILL_SYNC.VERSION);
  assert.equal(ctx.pushReadinessEvents_({}).full, false);
});

test("incremental runs send only rows after the high-water mark", () => {
  const c = capture();
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: c.handler });
  const admin = (workbooks(state), state.spreadsheets.get(WORKBOOKS.ADMIN));
  ctx.pushReadinessEvents_({ full: true });
  const before = c.batches.flat().length;
  ctx.pushReadinessEvents_({});
  assert.equal(c.batches.flat().length, before, "nothing new → nothing sent");
  admin.getSheetByName("Applications").set(3, 1, new Date("2026-10-03T10:00:00Z"));
  admin.getSheetByName("Applications").set(3, 2, "new.applicant@example.org");
  ctx.pushReadinessEvents_({});
  const last = c.batches[c.batches.length - 1];
  assert.equal(last.length, 1);
  assert.equal(last[0].email, "new.applicant@example.org");
});

test("ticking Check-In sends the event, timed by the tick, and writes nothing to the sheet; unticking sends value:false", () => {
  const c = capture();
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: c.handler });
  const mem = workbooks(state);
  const sheet = mem.getSheetByName("Training Check-In");
  sheet.set(14, 5, true);   // Jules ticks in
  const before = Date.now();
  ctx.spillOnEdit({ source: mem, range: sheet.getRange(14, 5), value: "TRUE" });
  assert.deepEqual([sheet.cell(14, 6), sheet.cell(14, 7)], ["RSVP", ""], "the old workbook is only read: no status, no stamp");
  const ev = c.batches.flat().find((e) => e.email === "jules.bennett@example.org");
  assert.equal(ev.value, true);
  assert.ok(Date.parse(ev.occurredAt) >= before - 1000, "timed by the tick");
  // A "Checked In At" someone filled in by hand times it instead.
  sheet.set(13, 5, true);
  ctx.spillOnEdit({ source: mem, range: sheet.getRange(13, 5), value: "TRUE" });
  assert.equal(c.batches.flat().filter((e) => e.email === "harper.quinn@example.org").pop().occurredAt, T1.toISOString());
  sheet.set(14, 5, false);
  ctx.spillOnEdit({ source: mem, range: sheet.getRange(14, 5), value: "FALSE" });
  assert.deepEqual([sheet.cell(14, 6), sheet.cell(14, 7)], ["RSVP", ""], "still nothing written");
  const off = c.batches.flat().filter((e) => e.email === "jules.bennett@example.org").pop();
  assert.equal(off.value, false);
  assert.match(off.sourceEventId, /^membership:checkin:jules\.bennett@example\.org:unchecked:/);
});

test("a check-in that cannot reach the backend is queued and resent by the next sync", () => {
  let down = true;
  const sent = [];
  const handler = (call) => {
    if (call.op === "readiness.events") { if (down) return { code: 503, body: "down" }; sent.push(...call.payload.events); return { body: { ok: true, results: [] } }; }
    if (call.op === "sync.pull") return { body: { ok: true, cursor: "0", more: false, changes: [] } };
    return { body: { ok: true } };
  };
  const { ctx, state } = loadProject("workbook-sync", { props: { ...CREDS, SPILL_READINESS_FULL_SCAN_AT: new Date().toISOString() }, fetchHandler: handler });
  state.props.SPILL_READINESS_FULL_SCAN_VERSION = ctx.SPILL_SYNC.VERSION;   // an incremental run
  const mem = workbooks(state);
  const sheet = mem.getSheetByName("Training Check-In");
  sheet.set(14, 5, true);
  ctx.spillOnEdit({ source: mem, range: sheet.getRange(14, 5), value: "TRUE" });
  assert.equal(JSON.parse(state.props.SPILL_PENDING_EVENTS).length, 1);
  down = false;
  ctx.pushReadinessEvents_({});
  assert.ok(sent.some((e) => e.email === "jules.bennett@example.org"));
  assert.equal(state.props.SPILL_PENDING_EVENTS, undefined);
});

test("edits to legacy columns only explain: no tick is put back, nothing is written, nothing is recorded", () => {
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS });
  const conf = addSpreadsheet(state, WORKBOOKS.CONFIDENTIAL, "Confidential Operations", {
    "SPILL Operations": [...Array.from({ length: 7 }, () => ["h"]), ["fictional@wisc.edu", "SPILL-0001", "", "", "", true]],
  });
  const ops = conf.getSheetByName("SPILL Operations");
  ctx.spillOnEdit({ source: conf, range: ops.getRange(8, 6), value: "TRUE" });
  assert.match(conf.toasts[0], /SPILL portal; this sheet is a report/);
  assert.equal(ops.cell(8, 6), true, "nothing reverted or deleted on the confidential sheet");
  const headerRow = Array.from({ length: 6 }, () => [""]);
  headerRow.push(["Preferred Name", "Wisc Email", "Activate Now", "Practice Complete?"]);
  headerRow.push(["Harper", "harper.quinn@example.org", true, true]);
  const admin = addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", { Onboarding: headerRow });
  const onb = admin.getSheetByName("Onboarding");
  ctx.spillOnEdit({ source: admin, range: onb.getRange(8, 3), value: "TRUE" });
  assert.equal(onb.cell(8, 3), true, "left as the person made it");
  assert.match(admin.toasts.at(-1), /Approve activation.*This tick does nothing/);
  ctx.spillOnEdit({ source: admin, range: onb.getRange(8, 4), value: "TRUE", oldValue: "" });
  assert.equal(onb.cell(8, 4), true);
  assert.match(admin.toasts.at(-1), /This cell does nothing/);
  assert.equal(state.fetches.length, 0, "no backend call: nothing was activated or recorded");
});

test("every form row is sent with its answers by heading, so SPILL can file the response (13.6.0)", () => {
  // The owner, 17 November 2026: the Coverage & Comfort and Resource Experience responses were
  // missing from the portal — until now only the application carried its answers (13.5.0).
  const c = capture();
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: c.handler });
  addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", {
    "Coverage & Comfort": [
      ["Timestamp", "Wisc Email", "How comfortable are you responding to a Spill about Loneliness and isolation?"],
      [T1, "harper.quinn@example.org", "Very comfortable"],
    ],
    "Resource Experience": [
      ["Timestamp", "Wisc Email", "Academic Resources"],
      [T1, "harper.quinn@example.org", "Accessed — I have personally used or interacted with one or more of these resources."],
    ],
    "Data Onboarding": [
      ["Timestamp", "Wisc Email", "T-shirt size"],
      [T1, "harper.quinn@example.org", "M"],
    ],
  });
  addSpreadsheet(state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", {});
  ctx.pushReadinessEvents_({ full: true });
  const events = c.batches.flat();
  const topic = events.find((e) => e.kind === "topic_form");
  assert.equal(topic.detail.row["How comfortable are you responding to a Spill about Loneliness and isolation?"], "Very comfortable", "the answers ride along, as the application's do");
  assert.deepEqual({ ...topic.detail.topics }, { "Loneliness and isolation": "Very comfortable" }, "the topics map is still sent");
  const resource = events.find((e) => e.kind === "resource_form");
  assert.match(resource.detail.row["Academic Resources"], /^Accessed/);
  const onboarding = events.find((e) => e.kind === "onboarding_form");
  assert.equal(onboarding.detail.row["T-shirt size"], "M");
});

test("a bulk edit sends one event per row it touches in the Check-In column — un-checks included (13.7.0)", () => {
  const c = capture();
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: c.handler });
  const rows = Array.from({ length: 11 }, () => [""]);
  rows.push(["Preferred Name", "Wisc Email", "RSVP Session", "Attending Session", "Check-In", "Attendance Status", "Checked In At"]);
  rows.push(["Harper", "harper.quinn@example.org", "Oct 1", "Oct 1", true, "Attended", T1]);
  rows.push(["Jules", "jules.bennett@example.org", "Oct 1", "Oct 1", true, "Attended", ""]);
  rows.push(["Rin", "rin.tanaka@example.org", "Oct 1", "Oct 1", false, "RSVP", ""]);
  const mem = addSpreadsheet(state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", { "Training Check-In": rows });
  addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", {});
  addSpreadsheet(state, WORKBOOKS.CONFIDENTIAL, "Confidential Operations", {});
  const sheet = mem.getSheetByName("Training Check-In");
  // The sheet as it stands after the bulk edit: Jules was un-ticked, Rin was ticked, in one drag.
  sheet.set(14, 5, false);
  sheet.set(15, 5, true);
  ctx.spillOnEdit({ source: mem, range: sheet.getRange(13, 5, 3, 1), value: "TRUE" });
  assert.equal(c.batches.length, 1, "one call carries the whole edit");
  const events = c.batches[0];
  assert.equal(events.length, 3, "one event per touched row");
  const byEmail = Object.fromEntries(events.map((e) => [e.email, e]));
  assert.equal(byEmail["harper.quinn@example.org"].value, true);
  assert.equal(byEmail["harper.quinn@example.org"].occurredAt, T1.toISOString(), "timed by the filled-in Checked In At");
  assert.equal(byEmail["jules.bennett@example.org"].value, false, "the bulk un-check is sent, not dropped");
  assert.match(byEmail["jules.bennett@example.org"].sourceEventId, /^membership:checkin:jules\.bennett@example\.org:unchecked:/);
  assert.equal(byEmail["rin.tanaka@example.org"].value, true);
  // A paste that covers the Check-In column among others sends the same events.
  ctx.spillOnEdit({ source: mem, range: sheet.getRange(13, 4, 3, 2), value: "TRUE" });
  assert.equal(c.batches.length, 2);
  assert.equal(c.batches[1].length, 3);
  // An edit that does not touch the Check-In column sends nothing.
  ctx.spillOnEdit({ source: mem, range: sheet.getRange(13, 4, 3, 1), value: "Oct 1" });
  assert.equal(c.batches.length, 2, "no Check-In cells in the range, no events");
  // A selection that starts above the data rows — a whole column cleared — still sends them.
  ctx.spillOnEdit({ source: mem, range: sheet.getRange(1, 5, 15, 1), value: "" });
  assert.equal(c.batches.length, 3);
  assert.equal(c.batches[2].length, 3, "the rows above the data send nothing; the data rows send their events");
});

test("a bulk edit wider than one backend call is sent in batches of the sync's usual size (13.7.0)", () => {
  const c = capture();
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: c.handler });
  const rows = Array.from({ length: 11 }, () => [""]);
  rows.push(["Preferred Name", "Wisc Email", "RSVP Session", "Attending Session", "Check-In", "Attendance Status", "Checked In At"]);
  for (let i = 0; i < 501; i += 1) rows.push([`Person ${i}`, `fictional.p${i}@example.org`, "Oct 1", "Oct 1", true, "", ""]);
  const mem = addSpreadsheet(state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", { "Training Check-In": rows });
  addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", {});
  addSpreadsheet(state, WORKBOOKS.CONFIDENTIAL, "Confidential Operations", {});
  const sheet = mem.getSheetByName("Training Check-In");
  ctx.spillOnEdit({ source: mem, range: sheet.getRange(13, 5, 501, 1), value: "TRUE" });
  assert.equal(c.batches.length, 3, "501 events go in batches, not one call the backend would cut at 500");
  assert.ok(c.batches.every((b) => b.length <= ctx.SPILL_SYNC.READINESS_BATCH));
  assert.equal(c.batches.flat().length, 501, "every event is sent; none is left behind");
});

test("a full waiting queue records what its cap drops, and Health names the addresses (13.7.0)", () => {
  const handler = () => ({ body: { ok: true, version: "test", serverTime: new Date().toISOString(), scopes: ["ops:sync", "ops:readiness", "practice:command"] } });
  const { ctx, state } = loadProject("workbook-sync", { props: { ...CREDS }, fetchHandler: handler });
  addSpreadsheet(state, WORKBOOKS.ADMIN, "Administration", {});
  addSpreadsheet(state, WORKBOOKS.CONFIDENTIAL, "Confidential Operations", {});
  addSpreadsheet(state, WORKBOOKS.MEMBERSHIP, "Membership & Roster", {});
  const ev = (i) => ({ sourceEventId: `membership:checkin:fictional.q${i}@example.org:2026-10-01T00:00:00.000Z`, kind: "training_attendance",
    email: `fictional.q${i}@example.org`, occurredAt: "2026-10-01T00:00:00.000Z", value: true, detail: { session: "" } });
  ctx.queuePendingEvents_(Array.from({ length: 60 }, (_, i) => ev(i)));
  assert.equal(JSON.parse(state.props.SPILL_PENDING_EVENTS).length, 60);
  assert.equal(state.props.SPILL_PENDING_DROPPED_COUNT, undefined, "at the cap, nothing dropped yet");
  ctx.queuePendingEvents_([ev(60), ev(61)]);
  const held = JSON.parse(state.props.SPILL_PENDING_EVENTS);
  assert.equal(held.length, 60, "the cap still holds");
  assert.equal(held[0].email, "fictional.q2@example.org", "the two oldest fell off");
  assert.equal(state.props.SPILL_PENDING_DROPPED_COUNT, "2");
  const dropped = ctx.readDroppedPendingEvents_();
  assert.deepEqual(dropped.map((d) => d.email), ["fictional.q0@example.org", "fictional.q1@example.org"], "the dropped are recorded, with their addresses");
  assert.equal(dropped[0].occurredAt, "2026-10-01T00:00:00.000Z");
  const health = ctx.verifyInstallation();
  assert.ok(health.problems.some((x) => /2 training check-in event\(s\) never reached SPILL/.test(x) && /fictional\.q0@example\.org/.test(x)),
    "Health names the loss and the addresses, so the rows can be re-ticked");
  // Fifty more drops: the record trims to what its property can hold, the total stays
  // whole, and recording the loss never breaks the queue itself.
  ctx.queuePendingEvents_(Array.from({ length: 50 }, (_, i) => ev(100 + i)));
  assert.equal(state.props.SPILL_PENDING_DROPPED_COUNT, "52", "the running total is kept whole");
  assert.ok(state.props.SPILL_PENDING_DROPPED.length <= ctx.SPILL_SYNC.PENDING_DROPPED_CHARS, "the kept records fit their property");
  assert.equal(JSON.parse(state.props.SPILL_PENDING_EVENTS).length, 60, "the queue still saves");
});
