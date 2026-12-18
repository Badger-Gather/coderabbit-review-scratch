/* Going back after screening, and junk after screening (case-override.mjs). Before any supporter is involved
 * it is one step; after, the server refuses without `override: true`, says what would be undone,
 * then cancels the offers (telling each supporter), sets packages aside and keeps responses on record.
 * Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, drain, mailTo } from "./helpers.mjs";
import { newCase, caseDetail, screenAndClear, offer, caseReadyToSend, RC } from "./flow.mjs";

let db;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
});
after(async () => { await db.close(); await closeAdmin(); });

test("a cleared SPILL with nobody involved goes back to screening in one step", async () => {
  const rc = await sessionFor(RC);
  const c = await newCase({ email: "fictional.override.one@wisc.edu" });
  const v = await screenAndClear(c.caseId);
  const r = await api("coord.reopen", { caseId: c.caseId, version: v }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.overridden, false);
  const row = (await sql(`SELECT status, screened_at FROM cases WHERE id = $1`, [c.caseId]))[0];
  assert.equal(row.status, "awaiting_screening");
  assert.equal(row.screened_at, null);
  const d = await caseDetail(c.caseId, rc);
  assert.ok(d.history.some((e) => e.event === "screening_reopened"), "the history says so");
});

test("with offers out it is an override: refused until the override is confirmed, then offers cancelled and each supporter told", async () => {
  const rc = await sessionFor(RC);
  const c = await newCase({ email: "fictional.override.two@wisc.edu" });
  await screenAndClear(c.caseId);
  const asg = await offer(c.caseId, 5);
  let d = await caseDetail(c.caseId, rc);
  const plain = await api("coord.reopen", { caseId: c.caseId, version: d.case.version }, { cookie: rc });
  assert.equal(plain.code, "case.override_required");
  assert.equal(plain.impact.offers, asg.length, "the refusal says how many offers would be cancelled");

  // The preview shows the cancellation emails and changes nothing.
  const pv = await api("coord.reopen", { caseId: c.caseId, version: d.case.version, override: true, preview: true }, { cookie: rc });
  assert.equal(pv.ok, true, JSON.stringify(pv));
  assert.ok(Number(pv.total) >= asg.length, "one email per supporter told");
  assert.equal((await sql(`SELECT status FROM cases WHERE id = $1`, [c.caseId]))[0].status, "cleared");

  const r = await api("coord.reopen", { caseId: c.caseId, version: d.case.version, override: true }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.overridden, true);
  const left = await sql(`SELECT status FROM assignments WHERE case_id = $1 AND status IN ('approved','offered','accepted','proposed')`, [c.caseId]);
  assert.equal(left.length, 0, "no offer is left open");
  await drain();
  assert.ok(mailTo(asg[0].email).some((m) => /no longer needed/i.test(m.subject)), "the supporter is told");
  const late = await api("supporter.accept", { id: asg[0].id }, { cookie: await sessionFor(asg[0].email) });
  assert.notEqual(late.ok, true, "a cancelled offer can't be accepted");
  assert.equal((await sql(`SELECT status FROM cases WHERE id = $1`, [c.caseId]))[0].status, "awaiting_screening");
});

test("an approved package can still go to junk by override: the package is set aside, the responses kept", async () => {
  const rc = await sessionFor(RC);
  const c = await caseReadyToSend({ email: "fictional.override.three@wisc.edu" });
  let d = await caseDetail(c.caseId, rc);
  assert.equal(d.case.status, "package_approved");
  const plain = await api("coord.junk", { caseId: c.caseId, version: d.case.version, reason: "duplicate" }, { cookie: rc });
  assert.equal(plain.code, "case.override_required");
  assert.ok(plain.impact.packages >= 1 && plain.impact.responses >= 1);
  const r = await api("coord.junk", { caseId: c.caseId, version: d.case.version, reason: "duplicate", note: "Same person sent it twice", override: true }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal((await sql(`SELECT status FROM cases WHERE id = $1`, [c.caseId]))[0].status, "junk");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM final_packages WHERE case_id = $1 AND status IN ('draft','approved')`, [c.caseId]))[0].n, 0);
  assert.ok((await sql(`SELECT COUNT(*)::int AS n FROM assignments WHERE case_id = $1 AND status IN ('submitted','approved_response','included')`, [c.caseId]))[0].n >= 1, "responses stay on record");
});

test("never once the final response has gone, and never for a flagged SPILL", async () => {
  const rc = await sessionFor(RC);
  const c = await newCase({ email: "fictional.override.four@wisc.edu" });
  await screenAndClear(c.caseId);
  await sql(`UPDATE cases SET status = 'sent' WHERE id = $1`, [c.caseId]);
  let d = await caseDetail(c.caseId, rc);
  const sent = await api("coord.reopen", { caseId: c.caseId, version: d.case.version, override: true }, { cookie: rc });
  assert.equal(sent.code, "case.wrong_state");
  await sql(`UPDATE cases SET status = 'flagged' WHERE id = $1`, [c.caseId]);
  d = await caseDetail(c.caseId, rc);
  const flagged = await api("coord.junk", { caseId: c.caseId, version: d.case.version, reason: "spam", override: true, note: "x" }, { cookie: rc });
  assert.notEqual(flagged.ok, true);
});

test("Mark as Junk says first what it will do: nothing to undo while screening, the offers once they are out", async () => {
  const rc = await sessionFor(RC);
  const c = await newCase({ email: "fictional.override.five@wisc.edu" });
  let p = await api("coord.junkPlan", { caseId: c.caseId }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.deepEqual([p.junk, p.reopen, p.override], [true, false, false]);
  await screenAndClear(c.caseId);
  const asg = await offer(c.caseId, 2);
  p = await api("coord.junkPlan", { caseId: c.caseId }, { cookie: rc });
  assert.deepEqual([p.junk, p.reopen, p.override, p.impact.offers], [true, true, true, asg.length]);
  const d = await caseDetail(c.caseId, rc);
  const r = await api("coord.junk", { caseId: c.caseId, version: d.case.version, reason: "test", note: "A test sent by mistake", override: true }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  p = await api("coord.junkPlan", { caseId: c.caseId }, { cookie: rc });
  assert.equal(p.junk, false, "already junk");
  assert.equal((await api("coord.junkPlan", { caseId: "nope" }, { cookie: rc })).code, "not_found");
  assert.equal((await api("coord.junkPlan", { caseId: c.caseId }, { cookie: await sessionFor("alex.moreno@example.org") })).code, "perm.denied");
});
