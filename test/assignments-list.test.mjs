/* My Assignments, open vs past (staff.mjs › supporter.assignments): the split follows the
 * lifecycle's own OPEN set (lib/domain/assignments.mjs), and a cancelled assignment whose offer
 * was never sent is not the member's assignment at all — unlisted, unfound, unsearchable.
 * Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId } from "./helpers.mjs";

const ALEX = "alex.moreno@example.org";
let db; const ids = {};
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  const pid = await personId(ALEX);
  const mk = async (key, spillId, status, { offered = false, caseStatus = "cleared", type = "Initial" } = {}) => {
    const c = (await sql(`INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref) VALUES ($1, '2026-27', $2, NOW(), 'fixture') RETURNING id`, [spillId, caseStatus]))[0];
    const a = (await sql(`INSERT INTO assignments (assignment_id, case_id, person_id, ssid, slot, type, status, offer_sent_at, reply_token)
      VALUES ($1, $2, $3, '#9001', 1, $4, $5, ${offered ? "NOW()" : "NULL"}, $6) RETURNING id`,
      [`${spillId}-1`, c.id, pid, type, status, `tok-${key}`]))[0];
    ids[key] = a.id;
  };
  await mk("offered", "SPILL-8001", "offered", { offered: true });
  await mk("accepted", "SPILL-8002", "accepted", { offered: true });
  await mk("submitted", "SPILL-8003", "submitted", { offered: true });
  await mk("revision", "SPILL-8004", "revision_requested", { offered: true });
  await mk("approvedResponse", "SPILL-8005", "approved_response", { offered: true });
  await mk("included", "SPILL-8006", "included", { offered: true });
  await mk("declined", "SPILL-8007", "declined", { offered: true });
  await mk("returned", "SPILL-8008", "returned", { offered: true });
  await mk("notUsable", "SPILL-8009", "not_usable", { offered: true });
  await mk("cancelledOffered", "SPILL-8010", "cancelled", { offered: true });
  await mk("cancelledNever", "SPILL-8011", "cancelled", { type: "Manual Override" });
  await mk("held", "SPILL-8012", "offered", { offered: true, caseStatus: "flagged" });
  await mk("proposed", "SPILL-8013", "proposed");
  await mk("approved", "SPILL-8014", "approved");
});
after(async () => { await db.close(); await closeAdmin(); });

test("the list splits open from past by the lifecycle, and the never-offered cancellation is absent", async () => {
  const r = await api("supporter.assignments", {}, { cookie: await sessionFor(ALEX) });
  assert.equal(r.ok, true, JSON.stringify(r));
  const by = new Map(r.assignments.map((a) => [a.id, a]));
  for (const k of ["offered", "accepted", "submitted", "revision", "approvedResponse", "included"]) {
    assert.ok(by.has(ids[k]), `${k} is listed`);
    assert.equal(by.get(ids[k]).past, false, `${k} is open`);
  }
  for (const k of ["declined", "returned", "notUsable", "cancelledOffered"]) {
    assert.ok(by.has(ids[k]), `${k} is listed`);
    assert.equal(by.get(ids[k]).past, true, `${k} is past`);
  }
  assert.equal(by.get(ids.held).status, "held_flagged", "a flagged case still shows as held");
  assert.equal(by.get(ids.held).past, false, "held is not past — a held assignment is paused for review, not finished");
  assert.ok(!by.has(ids.cancelledNever), "cancelled before its offer was sent is not listed at all");
  assert.ok(!by.has(ids.proposed) && !by.has(ids.approved), "pre-offer states stay unlisted, as before");
});

test("the detail of a never-offered cancellation is not found for the member; an offered one opens", async () => {
  const ck = await sessionFor(ALEX);
  const never = await api("supporter.assignment", { id: ids.cancelledNever }, { cookie: ck });
  assert.equal(never.ok, false);
  assert.equal(never.code, "assignment.not_found");
  const offered = await api("supporter.assignment", { id: ids.cancelledOffered }, { cookie: ck });
  assert.equal(offered.ok, true, JSON.stringify(offered));
  assert.equal(offered.assignment.status, "cancelled");
});

test("portal search does not surface the never-offered cancellation", async () => {
  const ck = await sessionFor(ALEX);
  const r = await api("portal.search", { q: "SPILL-8011" }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(!r.spills.some((s) => s.id === ids.cancelledNever), "not in the member's search results");
  const r2 = await api("portal.search", { q: "SPILL-8010" }, { cookie: ck });
  assert.ok(r2.spills.some((s) => s.id === ids.cancelledOffered), "the offered cancellation still finds its assignment");
});
