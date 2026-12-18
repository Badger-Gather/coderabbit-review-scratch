/* What the server writes down (security fixes C-29 and C-30, 13 November 2026):
 * an error on the request path is logged by its class and database code, never by its message or
 * stack — a database error's message can carry a submitted value verbatim, so raw error text in a
 * function log can hold case text (verification pass 2, register R15, proven with a synthetic
 * marker). And a view of a SPILL's content is recorded with who and when, as CONFIDENTIALITY.md
 * promises, without the view itself counting as work on the SPILL. Synthetic data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, offer, RC } from "./flow.mjs";
import { errTag } from "../netlify/lib/errors.mjs";

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live"); });
after(async () => { await db.close(); await closeAdmin(); });

test("errTag names an error by class and database code, never by its text", () => {
  const pgLike = { name: "error", code: "22P02", table: "cases", column: "id", message: "a submitted value", stack: "a submitted value" };
  const tag = errTag(pgLike);
  assert.ok(tag.includes("22P02"), tag);
  assert.ok(tag.includes("cases.id"), tag);
  assert.ok(!tag.includes("submitted"), tag);
  assert.equal(errTag(new TypeError("a submitted value")), "TypeError");
  assert.equal(errTag(null), "unknown error");
  assert.equal(errTag("a submitted value"), "unknown error");
});

test("a database error raised on the request path logs its code, not the submitted value", async () => {
  const marker = "SPILL-LOG-MARKER-7f3d9a";
  const lines = [];
  const original = console.error;
  console.error = (...args) => { lines.push(args.map((a) => String(a)).join(" ")); };
  let res;
  try {
    // A case id that is not a uuid: the database itself refuses it, and its error text names the value.
    res = await api("coord.case", { caseId: marker }, { cookie: await sessionFor(RC) });
  } finally { console.error = original; }
  assert.equal(res.ok, false, JSON.stringify(res));
  assert.equal(res.code, "server.error", JSON.stringify(res));
  const logged = lines.join("\n");
  assert.ok(logged.includes("unhandled"), `the failure was logged: ${logged}`);
  assert.ok(logged.includes("22P02"), `the database code is in the log: ${logged}`);
  assert.ok(!logged.includes(marker), "the submitted value is not in the log");
});

const LEAD_A = "priya.natarajan@example.org";
const viewsOf = async (caseId, actorId) => (await sql(
  `SELECT actor_id, details FROM case_events WHERE case_id = $1 AND event = 'case_viewed' AND ($2::uuid IS NULL OR actor_id = $2) ORDER BY id`,
  [caseId, actorId || null]));

test("opening a SPILL records the view — who, when, which path — and a view is not work on the SPILL", async () => {
  const rc = await sessionFor(RC);
  const rcId = await personId(RC);
  const c = await newCase({ email: "fictional.viewed@wisc.edu", message: "A fictional SPILL written only for the view record test." });
  const { caseLastActions } = await import("../netlify/lib/last-action.mjs");
  const { liveMarks } = await import("../netlify/lib/live-marks.mjs");
  const lastActionBefore = (await caseLastActions(db.adapter, [c.caseId])).get(c.caseId);
  assert.equal((await viewsOf(c.caseId)).length, 0, "no views recorded yet");

  const first = await api("coord.case", { caseId: c.caseId }, { cookie: rc });
  assert.equal(first.ok, true, JSON.stringify(first));
  assert.ok(first.original.includes("fictional SPILL"), "the content was in fact returned");
  assert.equal(first.history.filter((e) => e.event === "case_viewed").length, 0, "the history this opening returns predates its own view");
  const rows = await viewsOf(c.caseId);
  assert.equal(rows.length, 1, "the opening was recorded");
  assert.equal(String(rows[0].actor_id), String(rcId), "recorded under the reader");
  assert.equal(rows[0].details.via, "coordinator");
  assert.ok(!JSON.stringify(rows[0].details).includes("fictional"), "the record holds no content and no address");

  const markBefore = (await liveMarks(db.adapter, { has: () => true }, [])).cases;
  const second = await api("coord.case", { caseId: c.caseId }, { cookie: rc });
  assert.equal(second.history.filter((e) => e.event === "case_viewed").length, 1, "the next opening shows the earlier view in the SPILL's history");
  assert.equal((await liveMarks(db.adapter, { has: () => true }, [])).cases, markBefore, "a view does not move the cases live mark");
  assert.equal((await caseLastActions(db.adapter, [c.caseId])).get(c.caseId), lastActionBefore, "a view does not move the SPILL's last action");
});

test("a leadership opening of a flagged SPILL records the view", async () => {
  const rc = await sessionFor(RC);
  const lead = await sessionFor(LEAD_A);
  const leadId = await personId(LEAD_A);
  const c = await newCase({ email: "fictional.viewed-lead@wisc.edu" });
  await screenAndClear(c.caseId);
  const d = await api("coord.case", { caseId: c.caseId }, { cookie: rc });
  assert.equal((await api("coord.flag", { caseId: c.caseId, version: d.case.version, reason: "Fictional concern for the view record test" }, { cookie: rc })).ok, true);
  const opened = await api("lead.case", { caseId: c.caseId }, { cookie: lead });
  assert.equal(opened.ok, true, JSON.stringify(opened));
  assert.ok(opened.message, "the original text was returned to leadership");
  const rows = await viewsOf(c.caseId, leadId);
  assert.equal(rows.length, 1, "the leadership opening was recorded");
  assert.equal(rows[0].details.via, "leadership");
});

test("a supporter opening their assignment's screened text records the view; once flagged, no text and no view", async () => {
  const rc = await sessionFor(RC);
  const c = await newCase({ email: "fictional.viewed-supporter@wisc.edu" });
  await screenAndClear(c.caseId);
  const [a] = await offer(c.caseId, 1);
  const supporter = await sessionFor(a.email);
  const supporterId = await personId(a.email);
  const opened = await api("supporter.assignment", { id: a.id }, { cookie: supporter });
  assert.equal(opened.ok, true, JSON.stringify(opened));
  assert.ok(opened.message, "the screened text was returned");
  let rows = await viewsOf(c.caseId, supporterId);
  assert.equal(rows.length, 1, "the supporter's opening was recorded");
  assert.equal(rows[0].details.via, "supporter");

  const d = await api("coord.case", { caseId: c.caseId }, { cookie: rc });
  assert.equal((await api("coord.flag", { caseId: c.caseId, version: d.case.version, reason: "Fictional concern for the view record test" }, { cookie: rc })).ok, true);
  const held = await api("supporter.assignment", { id: a.id }, { cookie: supporter });
  assert.equal(held.ok, true, JSON.stringify(held));
  assert.ok(!held.message, "a flagged SPILL shows the supporter no text");
  rows = await viewsOf(c.caseId, supporterId);
  assert.equal(rows.length, 1, "no view recorded when no content was returned");
});
