/* Offers still out when the final response goes (OPEN-QUESTIONS 3): the send step lists them, each ticked to start; each
 * ticked one is cancelled with the send, and a supporter it reached is told it's no longer needed. The send closes
 * every other open assignment on the SPILL too, so an unticked one no longer stays live (that closure is proven in
 * send-closes-assignments.test.mjs). The preview shows those emails with the final one. Cancelling needs
 * case.dispatch as well as case.send, and only an offer still out on this SPILL can be named. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, setSettingRaw, drain } from "./helpers.mjs";
import { caseReadyToSend, caseDetail, RC } from "./flow.mjs";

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

const status = async (id) => (await sql(`SELECT status FROM assignments WHERE id = $1`, [id]))[0].status;
const cancelMail = async (id) => (await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'assignment_cancelled' AND assignment_id = $1`, [id]))[0].n;

test("the ticked offers are cancelled with the send and their supporters told; an unticked one closes too", async () => {
  const c = await caseReadyToSend({ email: "fictional.sendcancel@wisc.edu" });
  const [, , , fourth, fifth] = c.assignments;
  assert.equal(await status(fourth.id), "offered");
  // One of the two still out has accepted and is writing.
  assert.equal((await api("supporter.accept", { id: fifth.id }, { cookie: await sessionFor(fifth.email) })).ok, true);

  let d = await caseDetail(c.caseId, rc);
  const preview = await api("coord.package.send", { packageId: c.packageId, version: d.case.version, cancel: [fourth.id], preview: true }, { cookie: rc });
  assert.equal(preview.ok, true, JSON.stringify(preview).slice(0, 400));
  const kinds = JSON.stringify(preview).match(/assignment_cancelled|final_response/g) || [];
  assert.ok(kinds.includes("assignment_cancelled") && kinds.includes("final_response"), "the preview shows the cancellation with the final email");
  assert.equal(await status(fourth.id), "offered", "a preview changes nothing");

  d = await caseDetail(c.caseId, rc);
  const r = await api("coord.package.send", { packageId: c.packageId, version: d.case.version, cancel: [fourth.id] }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  await drain();
  assert.equal(await status(fourth.id), "cancelled");
  assert.equal(await cancelMail(fourth.id), 1, "the supporter it reached is told");
  assert.equal(await status(fifth.id), "cancelled", "unticked: the send closes it too");
  assert.equal(await cancelMail(fifth.id), 1, "and its supporter is told");
});

test("only offers still out on this SPILL can be named, and cancelling needs case.dispatch", async () => {
  const c = await caseReadyToSend({ email: "fictional.sendcancel2@wisc.edu" });
  const other = await caseReadyToSend({ email: "fictional.sendcancel3@wisc.edu" });
  const [first, , , fourth] = c.assignments;
  const send = async (cancel, cookie = rc) => {
    const d = await caseDetail(c.caseId, rc);
    return api("coord.package.send", { packageId: c.packageId, version: d.case.version, cancel }, { cookie });
  };
  assert.equal((await send([first.id])).code, "assignment.wrong_state", "a response going in the package isn't an offer still out");
  assert.equal((await send([other.assignments[3].id])).code, "assignment.wrong_state", "another SPILL's offer");
  assert.equal((await send(["not-an-id"])).code, "request.invalid");

  // Someone who may send but not dispatch (a role given case.send alone): refused before anything is queued.
  const { tx } = await import("../netlify/lib/db.mjs");
  const pkg = await import("../netlify/lib/domain/packages.mjs");
  const rcId = (await sql(`SELECT id FROM people WHERE lower(email) = $1`, [RC]))[0].id;
  const sendOnly = { personId: rcId, has: (cap) => cap !== "case.dispatch" };
  const d = await caseDetail(c.caseId, rc);
  await assert.rejects(tx((t) => pkg.send(t, sendOnly, { packageId: c.packageId, caseVersion: d.case.version, cancel: [fourth.id] })), (e) => e.code === "perm.denied");
  assert.equal(await status(fourth.id), "offered", "every refusal left the offer as it was");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'final_response' AND case_id = $1`, [c.caseId]))[0].n, 0, "and queued nothing");
  const ok = await send([fourth.id]);
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(await status(fourth.id), "cancelled");
});
