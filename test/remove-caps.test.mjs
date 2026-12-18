/* Owner ruling, 19 November 2026: both matching caps are gone. The coordinator chooses how many
 * approved responses go in the final package — any number from one up — and offers do not stop
 * at the initial batch: proposing more supporters than the open places makes further places,
 * which dispatch, accept and answer like any other. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, setSettingRaw, drain, mailTo } from "./helpers.mjs";
import { newCase, screenAndClear, offer, caseDetail, acceptAndRespond, approveAllPending, RC } from "./flow.mjs";

let db, rc;
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live");
  // Not this suite's subject: the monthly assignment cap, seeded at 1 (migration 085),
  // would stop the repeat offers below, so the suite turns it off.
  await setSettingRaw("matching.max_assignments_per_month", 0);

  rc = await sessionFor(RC);
});
after(async () => { await db.close(); await closeAdmin(); });

const stage = async (caseId) => (await caseDetail(caseId, rc)).case.stage;
const approvedIds = async (caseId) => (await caseDetail(caseId, rc)).responses.filter((r) => r.reviewStatus === "approved").map((r) => r.id);
const rowsFor = (caseId) => sql(`SELECT a.*, p.email FROM assignments a JOIN people p ON p.id = a.person_id WHERE a.case_id = $1 ORDER BY a.slot`, [caseId]);

async function composeApproveSend(caseId, responseIds) {
  let d = await caseDetail(caseId, rc);
  const comp = await api("coord.package.compose", { caseId, version: d.case.version, responseIds, resources: [] }, { cookie: rc });
  assert.equal(comp.ok, true, JSON.stringify(comp));
  const pv = await api("coord.package.preview", { packageId: comp.packageId }, { cookie: rc });
  assert.equal(pv.ok, true, JSON.stringify(pv));
  d = await caseDetail(caseId, rc);
  const ap = await api("coord.package.approve", { packageId: comp.packageId, version: d.case.version, contentHash: pv.contentHash, previewToken: pv.previewToken }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  d = await caseDetail(caseId, rc);
  const send = await api("coord.package.send", { packageId: comp.packageId, version: d.case.version, cancel: [] }, { cookie: rc });
  assert.equal(send.ok, true, JSON.stringify(send));
  await drain();
  return comp.packageId;
}

async function caseWithResponses(email, n) {
  const c = await newCase({ email });
  await screenAndClear(c.caseId);
  const asg = await offer(c.caseId, 5);
  const offered = asg.filter((a) => a.status === "offered");
  assert.ok(offered.length >= n, `need ${n} offered, got ${offered.length}`);
  for (let i = 0; i < n; i++) await acceptAndRespond(offered[i]);
  await approveAllPending(c.caseId);
  return c.caseId;
}

const finalMail = (email) => mailTo(email).filter((m) => m.subject.startsWith("Your Badger SPILL responses"));
const responseBlocks = (m) => (m.text.match(/RESPONSE \d/g) || []).length;
const includedCount = async (caseId) => (await sql(`SELECT status FROM assignments WHERE case_id = $1 AND status = 'included'`, [caseId])).length;

test("a package of one response builds, approves and sends", async () => {
  const caseId = await caseWithResponses("fictional.caps1@wisc.edu", 1);
  const ids = await approvedIds(caseId);
  assert.equal(ids.length, 1);
  assert.equal(await stage(caseId), "ready_to_compile", "one approved response is enough to build a package");
  await composeApproveSend(caseId, ids);
  const fin = finalMail("fictional.caps1@wisc.edu");
  assert.equal(fin.length, 1);
  assert.equal(responseBlocks(fin[0]), 1);
  assert.equal(await includedCount(caseId), 1);
});

test("a package of two responses builds, approves and sends", async () => {
  const caseId = await caseWithResponses("fictional.caps2@wisc.edu", 2);
  const ids = await approvedIds(caseId);
  assert.equal(ids.length, 2);
  await composeApproveSend(caseId, ids);
  const fin = finalMail("fictional.caps2@wisc.edu");
  assert.equal(fin.length, 1);
  assert.equal(responseBlocks(fin[0]), 2);
  assert.equal(await includedCount(caseId), 2);
});

test("a package of five responses builds, approves and sends", async () => {
  const caseId = await caseWithResponses("fictional.caps5@wisc.edu", 5);
  const ids = await approvedIds(caseId);
  assert.equal(ids.length, 5);
  await composeApproveSend(caseId, ids);
  const fin = finalMail("fictional.caps5@wisc.edu");
  assert.equal(fin.length, 1);
  assert.equal(responseBlocks(fin[0]), 5);
  assert.equal(await includedCount(caseId), 5);
});

test("a package with nothing chosen is refused", async () => {
  const caseId = await caseWithResponses("fictional.caps0@wisc.edu", 2);
  const d = await caseDetail(caseId, rc);
  const r = await api("coord.package.compose", { caseId, version: d.case.version, responseIds: [], resources: [] }, { cookie: rc });
  assert.equal(r.ok, false);
  assert.equal(r.code, "package.needs_responses");
});

test("offers continue past the first batch: places six and seven are made and work", async () => {
  const c = await newCase({ email: "fictional.caps7@wisc.edu" });
  await screenAndClear(c.caseId);
  const first = await offer(c.caseId, 5);
  assert.deepEqual(first.map((a) => a.slot).sort((x, y) => x - y), [1, 2, 3, 4, 5]);
  // Every first-batch place is out. The recommendation now opens the next batch of places.
  const rec = await api("coord.recommend", { caseId: c.caseId }, { cookie: rc });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  assert.deepEqual(rec.openSlots.map((s) => s.slot), [6, 7, 8, 9, 10]);
  assert.equal(rec.candidates.length, 2, "two eligible supporters remain");
  let d = await caseDetail(c.caseId, rc);
  const p = await api("coord.propose", { caseId: c.caseId, version: d.case.version, personIds: rec.candidates.map((x) => x.personId) }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  d = await caseDetail(c.caseId, rc);
  const made = d.assignments.filter((a) => a.status === "proposed");
  assert.deepEqual(made.map((a) => a.slot).sort((x, y) => x - y), [6, 7]);
  assert.ok(made.every((a) => a.type === "Initial"), "places past the first batch are Initial places");
  const ap = await api("coord.approveDispatch", { caseId: c.caseId, version: d.case.version, assignmentIds: made.map((a) => a.id) }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  await drain();
  const six = (await rowsFor(c.caseId)).find((a) => a.slot === 6);
  assert.equal(six.status, "offered", "the sixth place dispatched like any other");
  await acceptAndRespond(six);
  const rows = await sql(`SELECT status FROM assignments WHERE id = $1`, [six.id]);
  assert.equal(rows[0].status, "submitted", "the sixth place accepted and answered");
});

test("the stage walks with no required count", async () => {
  const c = await newCase({ email: "fictional.capsstage@wisc.edu" });
  await screenAndClear(c.caseId);
  assert.equal(await stage(c.caseId), "needs_matches");
  const rec = await api("coord.recommend", { caseId: c.caseId }, { cookie: rc });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  let d = await caseDetail(c.caseId, rc);
  const p = await api("coord.propose", { caseId: c.caseId, version: d.case.version, personIds: rec.candidates.slice(0, 5).map((x) => x.personId) }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.equal(await stage(c.caseId), "awaiting_dispatch");
  d = await caseDetail(c.caseId, rc);
  const ap = await api("coord.approveDispatch", { caseId: c.caseId, version: d.case.version, assignmentIds: d.assignments.filter((a) => a.status === "proposed").map((a) => a.id) }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  await drain();
  assert.equal(await stage(c.caseId), "awaiting_decisions");
  const first = (await rowsFor(c.caseId)).find((a) => a.status === "offered");
  const sup = await sessionFor(first.email);
  assert.equal((await api("supporter.accept", { id: first.id }, { cookie: sup })).ok, true);
  assert.equal(await stage(c.caseId), "awaiting_responses");
  const sub = await api("supporter.submit", { id: first.id, body: "Thank you for trusting us with this. You are not alone in it, and support is here." }, { cookie: sup });
  assert.equal(sub.ok, true, JSON.stringify(sub));
  await drain();
  assert.equal(await stage(c.caseId), "awaiting_review");
  d = await caseDetail(c.caseId, rc);
  const pending = d.responses.find((r) => r.reviewStatus === "pending");
  assert.ok(pending, "the submitted response is waiting for review");
  assert.equal((await api("coord.review.approve", { responseId: pending.id }, { cookie: rc })).ok, true);
  assert.equal(await stage(c.caseId), "ready_to_compile", "one approved response makes the SPILL ready to compile");
  d = await caseDetail(c.caseId, rc);
  const comp = await api("coord.package.compose", { caseId: c.caseId, version: d.case.version, responseIds: [pending.id], resources: [] }, { cookie: rc });
  assert.equal(comp.ok, true, JSON.stringify(comp));
  assert.equal(await stage(c.caseId), "final_ready");
});
