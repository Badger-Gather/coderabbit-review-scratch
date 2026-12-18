/* ONE CASE LIST (SPILL combine candidate 14, approved 3 December 2026): Today and the Case
 * Queue used to read the same cases separately — work.today with its own query and the
 * stage read in a batch, coord.queue with its own query, its own lateness, and the stage
 * asked once per row — and Today's counts kept a third read with its own copy of the stage
 * rule. Both surfaces now project from one canonical list (netlify/lib/domain/case-list.mjs
 * › listCases): these tests pin the agreement itself. A SPILL at a given stage is the same
 * stage on Today (as the work kind that stage becomes) and in the queue (as the stage on
 * its row, in the tab that stage belongs to), with the same coordinator; the queue keeps
 * its Junk inventory, which Today never lists. Fictional people and SPILLs only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor } from "./helpers.mjs";
import { newCase, caseDetail, screenAndClear, claim, offer, acceptAndRespond, RC } from "./flow.mjs";
import { listCases, CASE_STEP } from "../netlify/lib/domain/case-list.mjs";
import { caseStage } from "../netlify/lib/domain/cases.mjs";
import { getAdapter } from "../netlify/lib/db.mjs";

let db;
let rc;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
  rc = await sessionFor(RC);
});
after(async () => { await db.close(); await closeAdmin(); });

const todayItem = async (caseId) => {
  const r = await api("work.today", {}, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.items.find((x) => x.key === `case:${caseId}`);
};
const queueRow = async (tab, caseId) => {
  const r = await api("coord.queue", { tab }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.cases.find((x) => x.id === caseId);
};
const canonical = async (caseId) => (await listCases(await getAdapter())).find((c) => c.id === caseId);

/* The agreement, stated once: the canonical stage is the per-case stage rule's answer;
 * Today's item is the work kind that stage becomes; the queue row carries the stage
 * itself; and both surfaces name the same coordinator. */
async function agree(caseId, { tab, kind }) {
  const c = await canonical(caseId);
  assert.ok(c, "the case is on the canonical list");
  assert.equal(c.stage, await caseStage(await getAdapter(), c), "the canonical stage is the stage rule's own answer");
  const it = await todayItem(caseId);
  assert.ok(it, "the case is on Today");
  assert.equal(it.kind, kind, "Today shows the work kind for that stage");
  if (CASE_STEP[c.stage]) assert.equal(CASE_STEP[c.stage].kind, it.kind, "the kind is the stage's own mapping");
  const row = await queueRow(tab, caseId);
  assert.ok(row, `the case is on the queue's ${tab} tab`);
  assert.equal(row.stage, c.stage, "the queue row carries the same stage");
  const person = (await sql(`SELECT name, preferred_name FROM people WHERE id = $1`, [c.current_coordinator]))[0];
  assert.equal(row.coordinator, person ? person.name : null, "the queue names the case's coordinator");
  assert.equal(it.owner && it.owner.id, c.current_coordinator, "Today's owner is the same coordinator");
  return { c, it, row };
}

test("screening: a new SPILL awaiting screening agrees on both surfaces", async () => {
  const c = await newCase({ email: "fictional.cl-screen@wisc.edu" });
  await claim(c.caseId, rc);
  const { it, row } = await agree(c.caseId, { tab: "screening", kind: "case.screen" });
  assert.equal(row.status, "awaiting_screening");
  assert.equal(it.state, "action");
});

test("review: a SPILL with a response to review is case.review on Today and awaiting_review in the queue", async () => {
  const c = await newCase({ email: "fictional.cl-review@wisc.edu" });
  await screenAndClear(c.caseId);
  const asg = await offer(c.caseId, 5);
  await acceptAndRespond(asg.find((a) => a.status === "offered"));
  const { it } = await agree(c.caseId, { tab: "active", kind: "case.review" });
  assert.equal(it.vars.count, 1, "Today counts the response waiting, from the same read");
});

test("decisions overdue: a lapsed offer deadline is late on both surfaces", async () => {
  const c = await newCase({ email: "fictional.cl-late@wisc.edu" });
  await screenAndClear(c.caseId);
  await offer(c.caseId, 5);
  await sql(`UPDATE assignments SET decision_due_at = NOW() - interval '1 day' WHERE case_id = $1 AND status = 'offered'`, [c.caseId]);
  const { it, row } = await agree(c.caseId, { tab: "overdue", kind: "case.decisions" });
  assert.ok(row.overdue >= 1, "the queue row counts the lapsed clock");
  assert.equal(it.overdue, true, "Today marks the same case overdue");
});

test("final: a drafted package is case.approve on Today and final_ready on the queue's Final tab", async () => {
  const c = await newCase({ email: "fictional.cl-final@wisc.edu" });
  await screenAndClear(c.caseId);
  const asg = await offer(c.caseId, 5);
  for (const a of asg.filter((x) => x.status === "offered").slice(0, 3)) await acceptAndRespond(a);
  const d = await caseDetail(c.caseId, rc);
  for (const r of d.responses.filter((x) => x.reviewStatus === "pending")) {
    const x = await api("coord.review.approve", { responseId: r.id }, { cookie: rc });
    assert.equal(x.ok, true, JSON.stringify(x));
  }
  const d2 = await caseDetail(c.caseId, rc);
  const approved = d2.responses.filter((r) => r.reviewStatus === "approved").map((r) => r.id).slice(0, 3);
  const comp = await api("coord.package.compose", { caseId: c.caseId, version: d2.case.version, responseIds: approved, resources: [{ resourceId: "mhs-let-s-talk" }] }, { cookie: rc });
  assert.equal(comp.ok, true, JSON.stringify(comp));
  const { row } = await agree(c.caseId, { tab: "final", kind: "case.approve" });
  assert.equal(row.stage, "final_ready", "the drafted package's stage, on the queue row");
});

test("junk: the queue keeps its Junk inventory, and Today never lists it", async () => {
  const c = await newCase({ email: "fictional.cl-junk@wisc.edu" });
  await sql(`UPDATE cases SET status = 'junk', junk_reason = 'duplicate' WHERE id = $1`, [c.caseId]);
  const row = await queueRow("junk", c.caseId);
  assert.ok(row, "the junked SPILL is on the queue's Junk tab");
  assert.equal(row.junk_reason, "duplicate");
  assert.equal(row.stage, "junk", "a terminal case's stage on the queue row is its status, as the per-row stage read always answered");
  assert.equal(await todayItem(c.caseId), undefined, "and it is not work on Today");
});
