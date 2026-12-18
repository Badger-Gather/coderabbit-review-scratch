/* Roster upload, grandfathering (the owner's ruling, 9 October 2026): anyone Active or Inactive who ends up
 * with a supporter ID (the row's, one SPILL holds, or a new one for a row marked Active) finished
 * onboarding, so every requirement this program year is recorded as met, practice included, as SPILL's own
 * evidence marked grandfathered. Only what is still open is recorded, so uploading again changes nothing;
 * Renewal Required and Onboarding still have this year's steps, so they get nothing; nobody is emailed.
 * Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, sql } from "./helpers.mjs";

let db;
let coord;
before(async () => {
  delete process.env.SPILL_TESTING_ALLOWED;
  db = await freshDatabase();
  await loadApp();
  await seed();
  coord = await sessionFor("morgan.lee@example.org");
});
after(async () => { await db.close(); await closeAdmin(); });

const preview = (rows) => api("member.roster.preview", { rows }, { cookie: coord });
const upload = async (rows, reason = "Grandfather the fall roster.") => {
  const p = await preview(rows);
  assert.equal(p.ok, true, JSON.stringify(p).slice(0, 300));
  return { p, r: await api("member.roster.import", { rows, hash: p.hash, reason, confirmed: true }, { cookie: coord }) };
};
const personId = async (email) => (await sql(`SELECT id FROM people WHERE lower(email) = $1`, [email]))[0].id;
const member = async (email) => api("member.person", { personId: await personId(email) }, { cookie: coord });
const queued = async () => Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages`))[0].n);
const ALL = ["training", "rrr", "agreement", "topic_form", "resource_form", "onboarding_form", "practice"];
const done = (rd) => ALL.filter((k) => rd.requirements[k].done);

const ROWS = [
  { line: 2, name: "Fictional Granted One", email: "fictional.granted.one@wisc.edu", ssid: "#4301", status: "Active", startDate: "2025-09-02" },
  { line: 3, name: "Fictional Granted Two", email: "fictional.granted.two@wisc.edu", ssid: "4302", status: "Paused" },
  { line: 4, name: "Fictional Fresh Three", email: "fictional.fresh.three@wisc.edu", status: "Active" },
  { line: 5, name: "Fictional Learner Four", email: "fictional.learner.four@wisc.edu", stage: "Practice Spill" },
  { line: 6, name: "Fictional Renewing Five", email: "fictional.renewing.five@wisc.edu", ssid: "#4305", status: "Renewal Pending" },
];

test("a supporter ID means every requirement is met: recorded once, practice included, and nobody is emailed", async () => {
  const mail = await queued();
  const { p, r } = await upload(ROWS);
  assert.equal(p.counts.grandfathered, 3, "the two rows with an ID, and the Active row given a new one");
  const notes = (line) => p.rows.find((x) => x.line === line).notes.map((n) => n.code);
  assert.ok(notes(2).includes("grandfathered") && notes(3).includes("grandfathered"));
  assert.ok(notes(4).includes("grandfathered"), "marked Active: the uploader confirms they finished onboarding");
  assert.ok(!notes(5).includes("grandfathered"), "still onboarding, no ID");
  assert.ok(!notes(6).includes("grandfathered"), "an ID, but this year's renewal is still to do");
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  assert.deepEqual([r.grandfathered, r.evidence, r.ssidsIssued], [3, 21, 1]);

  const one = await member("fictional.granted.one@wisc.edu");
  assert.deepEqual(done(one.readiness), ALL, "every requirement, practice included");
  assert.equal(one.readiness.readyForActivation, true);
  assert.equal(one.readiness.annualStatus, "Active");
  assert.equal(one.stage, "active");
  const two = await member("fictional.granted.two@wisc.edu");
  assert.deepEqual(done(two.readiness), ALL, "an ID grandfathers whatever the status");
  assert.equal(two.readiness.annualStatus, "Inactive", "the old tracker's Paused stays Inactive");
  const three = await member("fictional.fresh.three@wisc.edu");
  assert.deepEqual(done(three.readiness), ALL, "Active with a new ID: the same");
  const four = await member("fictional.learner.four@wisc.edu");
  assert.deepEqual(done(four.readiness), [], "still onboarding: nothing recorded for them");
  const five = await member("fictional.renewing.five@wisc.edu");
  assert.deepEqual([done(five.readiness), five.readiness.annualStatus], [[], "Renewal Required"], "renewing: their steps stay open");
  assert.equal(four.readiness.annualStatus, "Onboarding");

  const events = await sql(`SELECT e.kind, e.source, e.detail FROM readiness_events e JOIN people p ON p.id = e.person_id
                             WHERE lower(p.email) = 'fictional.granted.one@wisc.edu' ORDER BY e.kind`);
  assert.deepEqual(events.map((e) => e.kind),
    ["agreement", "onboarding_form", "practice_approved", "resource_form", "rrr", "topic_form", "training_attendance"]);
  assert.ok(events.every((e) => e.source === "roster" && e.detail.grandfathered === true), "marked as SPILL's own, grandfathered");
  assert.equal(await queued(), mail, "nobody is emailed");
  const a = (await sql(`SELECT details FROM audit_log WHERE action = 'membership.roster_import' ORDER BY at DESC LIMIT 1`))[0];
  assert.deepEqual([a.details.grandfathered, a.details.evidence], [3, 21]);
});

test("uploading the same roster again records nothing more, and someone with some evidence gets only the rest", async () => {
  const again = await upload(ROWS);
  assert.equal(again.p.counts.grandfathered, 0);
  assert.deepEqual(again.p.rows.map((x) => x.action), ["same", "same", "same", "same", "same"]);
  assert.deepEqual([again.r.grandfathered, again.r.evidence], [0, 0]);

  // A supporter SPILL already holds, with this year's training on record.
  const id = await personId("fictional.granted.one@wisc.edu");
  await sql(`DELETE FROM readiness_events WHERE person_id = $1 AND kind <> 'training_attendance'`, [id]);
  const { p, r } = await upload([ROWS[0]]);
  assert.deepEqual(p.rows[0].notes.map((n) => n.code).filter((c) => c.startsWith("grandfathered")), ["grandfathered_rest"]);
  assert.equal(p.rows[0].action, "update");
  assert.deepEqual([r.grandfathered, r.evidence], [1, 6], "every requirement but the training already recorded");
  assert.deepEqual(done((await member("fictional.granted.one@wisc.edu")).readiness), ALL);
});

test("a practice approval SPILL recorded counts as practice; one the workbook sends is still refused", async () => {
  const { ingestEvents } = await import("../netlify/lib/domain/readiness.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const res = await tx((d) => ingestEvents(d, [{ sourceEventId: "wb:fake-practice", kind: "practice_approved",
    email: "fictional.learner.four@wisc.edu", occurredAt: new Date().toISOString() }]));
  assert.equal(res[0].status, "rejected", "only SPILL records a practice approval");
  assert.equal((await member("fictional.learner.four@wisc.edu")).readiness.requirements.practice.done, false);
});
