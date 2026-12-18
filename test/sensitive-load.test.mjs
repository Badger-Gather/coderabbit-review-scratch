/* The sensitive-load view at matching (Wellbeing Procedure, Wellbeing article; gap item N9):
 * coord.recommend carries, for each candidate, the count of sensitive SPILLs they accepted in
 * the last 30 days and the most recent such date — display only. The expected counts below are
 * hand-checked against the assignments this file seeds; each seeded row is marked with whether
 * it counts, and why not when it does not. A Supporter with no sensitive load carries zero and
 * no date, and a Supporter with a load can still be offered the SPILL. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, loadApp, seed, api, sessionFor, sql, personId, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, RC } from "./flow.mjs";

const ALEX = "alex.moreno@example.org";
const BLAKE = "blake.oneill@example.org";
const CHARLIE = "charlie.nguyen@example.org";
const DANA = "dana.walsh@example.org";
const EMERY = "emery.santos@example.org";
const FINLEY = "finley.adeyemi@example.org";
const GRAY = "gray.lindqvist@example.org";

let dbx, targetId, target2Id;
const daysAgo = (d) => new Date(Date.now() - d * 86400000);
let seq = 0;

/* A recorded SPILL through the intake path, its topics set the way screening leaves them. */
async function historyCase({ primary, secondary = null, isTest = false }) {
  const { recordIntake } = await import("../netlify/lib/domain/cases.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  seq += 1;
  const r = await tx((t) => recordIntake(t, {
    address: `sensitive.load.${seq}@wisc.edu`,
    message: `Fictional sensitive-load history SPILL ${seq}.`,
    nonce: `sens-load-${seq}`,
    isTest, now: new Date(),
  }));
  const c = (await sql(`SELECT id FROM cases WHERE spill_id = $1`, [r.spillId]))[0];
  await sql(`UPDATE cases SET primary_topic = $2, secondary_topic = $3 WHERE id = $1`, [c.id, primary, secondary]);
  return c.id;
}

/* One assignment on file: accepted on the given day and since answered (status 'included'), or
 * declined, which leaves accepted_at empty and so is never load. */
async function onFile(caseId, email, days, { declined = false, status = null } = {}) {
  const pid = await personId(email);
  const ssid = (await sql(`SELECT ssid FROM supporters WHERE person_id = $1`, [pid]))[0].ssid;
  seq += 1;
  await sql(`INSERT INTO assignments (assignment_id, case_id, person_id, ssid, slot, type, status, accepted_at, declined_at, closed_at, reply_token)
             VALUES ($1, $2, $3, $4, 1, 'Initial', $5, $6, $7, $8, $9)`,
    [`SENS-${seq}`, caseId, pid, ssid, status || (declined ? "declined" : "included"),
     declined ? null : daysAgo(days), declined ? daysAgo(days) : null, declined ? null : daysAgo(days), `sens-token-${seq}`]);
}

before(async () => {
  dbx = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  // The monthly matching caps are not this file's subject; lifted so the seeded load counts.
  await setSettingRaw("matching.max_assignments_per_month", 0);
  await setSettingRaw("matching.max_sensitive_per_month", 0);
  for (const key of ["suicide", "self-harm", "violence", "abuse", "sexual-assault"])
    await sql(`INSERT INTO topics (key, label) VALUES ($1, $1) ON CONFLICT DO NOTHING`, [key]);
  /* A topics row for the literal "none", so a stored secondary of "none" can exist at all
   * (the cases table's foreign key requires the row); the load must still never count it. */
  await sql(`INSERT INTO topics (key, label) VALUES ('none', 'None') ON CONFLICT DO NOTHING`);

  /* Alex — hand-checked load: 2. */
  await onFile(await historyCase({ primary: "violence" }), ALEX, 5);                            // counts: sensitive primary, in the window
  await onFile(await historyCase({ primary: "relationships", secondary: "abuse" }), ALEX, 20);  // counts: sensitive secondary
  await onFile(await historyCase({ primary: "suicide" }), ALEX, 40);                            // no: outside the 30 days
  await onFile(await historyCase({ primary: "self-harm" }), ALEX, 3, { declined: true });       // no: offered but never accepted
  await onFile(await historyCase({ primary: "adjusting-to-college" }), ALEX, 2);                // no: not a sensitive topic
  await onFile(await historyCase({ primary: "sexual-assault", isTest: true }), ALEX, 3);        // no: a test SPILL

  /* Charlie — hand-checked load: 1, by the secondary topic alone. */
  await onFile(await historyCase({ primary: "family", secondary: "violence" }), CHARLIE, 2);    // counts
  await onFile(await historyCase({ primary: "family" }), CHARLIE, 4);                           // no: no secondary topic at all

  /* Dana — hand-checked load: 1, at the window's edge. */
  await onFile(await historyCase({ primary: "abuse" }), DANA, 29);                              // counts: inside the 30 days
  await onFile(await historyCase({ primary: "violence" }), DANA, 31);                           // no: outside the 30 days

  /* Finley — a stored secondary of "none": never load, even if a stored list named it. */
  await onFile(await historyCase({ primary: "family", secondary: "none" }), FINLEY, 2);

  /* Gray — accepted exactly 30 days before this run: the window reaches back 30 days from
   * the moment matching runs, so by then the row sits just outside it. */
  await onFile(await historyCase({ primary: "abuse" }), GRAY, 30);

  /* Blake — no sensitive history at all. */

  const c = await newCase();
  await screenAndClear(c.caseId);
  targetId = c.caseId;

  /* A second cleared SPILL, itself sensitive. Emery has a row on it that matching must not
   * count when this SPILL's own list is built: a withdrawn proposal (the one status that is
   * not history on its own SPILL, so Emery stays a candidate for it) with an accepted_at
   * standing in for any same-SPILL row. For every other SPILL it is ordinary load. */
  const c2 = await newCase({ email: "fictional.flow.two@wisc.edu" });
  await screenAndClear(c2.caseId, { primary: "violence", secondary: "family" });
  target2Id = c2.caseId;
  await onFile(target2Id, EMERY, 1, { status: "withdrawn_proposal" });
});
after(async () => { await dbx.close(); });

const recommend = async (caseId) => {
  const r = await api("coord.recommend", { caseId }, { cookie: await sessionFor(RC) });
  assert.equal(r.ok, true, JSON.stringify(r));
  return r;
};
const byEmail = (r, email) => r.candidates.find((c) => c.email === email);
const nearDay = (iso, days) => Math.abs(new Date(iso) - daysAgo(days)) < 120000;

test("the counts match the hand-checked assignments", async () => {
  const r = await recommend(targetId);
  const alex = byEmail(r, ALEX);
  assert.equal(alex.sensitiveCount, 2, "Alex: the violence SPILL and the abuse-secondary SPILL only");
  assert.ok(nearDay(alex.sensitiveLastAt, 5), "Alex: the most recent is the one accepted 5 days ago");
  const charlie = byEmail(r, CHARLIE);
  assert.equal(charlie.sensitiveCount, 1, "Charlie: the violence-secondary SPILL only");
  assert.ok(nearDay(charlie.sensitiveLastAt, 2), "Charlie: accepted 2 days ago");
  const dana = byEmail(r, DANA);
  assert.equal(dana.sensitiveCount, 1, "Dana: 29 days ago counts, 31 days ago does not");
  assert.ok(nearDay(dana.sensitiveLastAt, 29), "Dana: the most recent is the one accepted 29 days ago");
  const gray = byEmail(r, GRAY);
  assert.equal(gray.sensitiveCount, 0, "Gray: accepted exactly 30 days before the run is outside the window when matching runs");
  assert.equal(gray.sensitiveLastAt, null);
});

test("a Supporter with no sensitive load shows zero and no date", async () => {
  const r = await recommend(targetId);
  const blake = byEmail(r, BLAKE);
  assert.ok(blake, "Blake is listed");
  assert.equal(blake.sensitiveCount, 0);
  assert.equal(blake.sensitiveLastAt, null);
});

test("the sensitive list is the cases.sensitive_topics setting where one is stored", async () => {
  await setSettingRaw("cases.sensitive_topics", ["none"]);
  try {
    const r = await recommend(targetId);
    assert.equal(byEmail(r, FINLEY).sensitiveCount, 0, "Finley: a stored secondary of \"none\" never counts, even when the list names it");
    assert.equal(byEmail(r, ALEX).sensitiveCount, 0, "Alex: no real topic is on a list of one \"none\"");
  } finally {
    await sql(`DELETE FROM settings WHERE key = 'cases.sensitive_topics'`);
  }
  await setSettingRaw("cases.sensitive_topics", ["violence"]);
  try {
    const r = await recommend(targetId);
    assert.equal(byEmail(r, ALEX).sensitiveCount, 1, "Alex: only the violence SPILL is on the stored list");
    assert.equal(byEmail(r, CHARLIE).sensitiveCount, 1, "Charlie: the violence secondary still counts");
    assert.equal(byEmail(r, DANA).sensitiveCount, 0, "Dana: abuse is off the stored list, and her violence SPILL is 31 days old");
  } finally {
    await sql(`DELETE FROM settings WHERE key = 'cases.sensitive_topics'`);
  }
});

test("a SPILL does not count toward the load shown for itself", async () => {
  const r = await api("coord.recommend", { caseId: target2Id, manual: true }, { cookie: await sessionFor(RC) });
  assert.equal(r.ok, true, JSON.stringify(r));
  const emery = byEmail(r, EMERY);
  assert.ok(emery, "Emery is listed for the sensitive SPILL");
  assert.equal(emery.sensitiveCount, 0, "Emery: his row on this SPILL is not in its own count");
  assert.equal(emery.sensitiveLastAt, null);
});

test("display only: a Supporter with a load can still be offered the SPILL", async () => {
  const rc = await sessionFor(RC);
  const d = await caseDetail(targetId, rc);
  const p = await api("coord.propose", { caseId: targetId, version: d.case.version, personIds: [await personId(ALEX)], manual: false }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
});
