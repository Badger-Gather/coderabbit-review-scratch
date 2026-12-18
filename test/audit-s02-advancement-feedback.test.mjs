/* Audit S02 (Hydrogen cross-family audit, validated 4 December 2026) — the permission
 * proofs for HIGH-1 and HIGH-3, kept as regression tests.
 *
 * HIGH-1: a leadership reviewer must never decide their own case. Taylor Brooks holds
 * the advancement_admin duty and applies for Associate Director himself: before the fix
 * he could move his own application along the review line, confirm his own appointment,
 * and mark his own onboarding complete. Each attempt must now refuse as perm.denied,
 * while another reviewer (Priya Natarajan) walks the same case through untouched, and
 * Taylor's reviewing of someone else's application (Sam Okafor's) is unaffected.
 *
 * HIGH-3: publishing testimonials is publishing site content. With content.publish
 * removed from the editor's role (the roles.permissions override), feedback.add and an
 * approving feedback.decide must refuse and publish nothing; a decline — which
 * publishes nothing — still works on content.edit alone; and with the permission
 * restored the same editor publishes again. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw } from "./helpers.mjs";

const TAYLOR = "taylor.brooks@example.org";  // Operations Coordinator — advancement_admin
const PRIYA = "priya.natarajan@example.org"; // Associate Director, confirmed — advancement_admin
const SAM = "sam.okafor@example.org";        // Response Coordinator, confirmed — AD applicant
const CASEY = "casey.kim@example.org";       // Technical Coordinator — the content editor

let db, tx, adv, onb, content;
let taylor, priya, sam;
let taylorApp, samApp, taylorAppointmentId;

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF").toString("base64");

function fullAnswers(def, files = {}, overrides = {}) {
  const out = {};
  for (const s of def.sections) for (const q of s.questions) {
    if (q.type === "file") { if (files[q.id]) out[q.id] = files[q.id]; }
    else if (q.type === "choice" || q.type === "select") out[q.id] = q.options[0];
    else if (q.type === "checkboxes") out[q.id] = [q.options[0]];
    else if (q.type === "confirm") out[q.id] = true;
    else if (q.type === "short" || q.type === "long") out[q.id] = "A considered answer in my own words.";
  }
  return { ...out, ...overrides };
}

async function applyAs(cookie, position, overrides = {}) {
  const on = await api("advancement.interest", { position, on: true }, { cookie });
  assert.equal(on.ok, true, `interest refused: ${on.code || ""}`);
  const started = await api("advancement.start", { position }, { cookie });
  assert.equal(started.ok, true, `start refused: ${started.code || ""}`);
  const appId = started.view.application.id;
  const files = {};
  for (const s of started.form.def.sections) for (const q of s.questions) {
    if (q.type !== "file") continue;
    const up = await api("advancement.upload",
      { applicationId: appId, question: q.id, name: `${q.id}.pdf`, dataBase64: PDF }, { cookie });
    assert.equal(up.ok, true, `upload refused: ${up.code || ""}`);
    files[q.id] = up.file.id;
  }
  const sent = await api("advancement.submit",
    { applicationId: appId, answers: fullAnswers(started.form.def, files, overrides) }, { cookie });
  assert.equal(sent.ok, true, `submit refused: ${sent.code || ""}`);
  return appId;
}

const moveAs = (cookie, applicationId, to, note = "") =>
  api("advancement.review.move", { applicationId, to, note }, { cookie });
const getAs = (cookie, applicationId) => api("advancement.review.get", { applicationId }, { cookie });

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  adv = await import("../netlify/lib/domain/advancement.mjs");
  onb = await import("../netlify/lib/domain/advancement-onboarding.mjs");
  content = await import("../netlify/lib/content.mjs");
  const taylorId = await personId(TAYLOR);
  await tx(async (d) => {
    for (const position of ["coordinator", "associate_director"]) {
      const cur = await adv.currentTemplate(d, position);
      await adv.publishTemplate(d, taylorId, "Taylor Brooks", position, cur.def);
    }
  });
  await setSettingRaw("advancement.coordinator.enabled", true);
  await setSettingRaw("advancement.coordinator.eligibility",
    { active_supporter: true, good_standing: true, readiness_complete: false, confirmed_coordinator: false });
  await setSettingRaw("advancement.associate_director.enabled", true);
  await setSettingRaw("advancement.associate_director.eligibility",
    { active_supporter: false, good_standing: true, readiness_complete: false, confirmed_coordinator: true });
  /* Taylor's own Coordinator role stands confirmed, so he is eligible to apply for
   * Associate Director — the audit's HIGH-1 setup. He also carries the Student
   * Supporter label, as the validation's applicant did: the applying capability rides
   * with that label, which the fixtures do not give him. */
  await sql(`UPDATE role_confirmations SET status = 'confirmed', decided_at = NOW(), note = 'audit proof'
             WHERE person_id = $1 AND role = 'operations_coordinator'`, [taylorId]);
  await sql(`UPDATE people SET intranet_roles = intranet_roles || ARRAY['SPILL Student Supporter']
             WHERE id = $1`, [taylorId]);
  taylor = await sessionFor(TAYLOR);
  priya = await sessionFor(PRIYA);
  sam = await sessionFor(SAM);
  taylorApp = await applyAs(taylor, "associate_director");
  samApp = await applyAs(sam, "associate_director");
});
after(async () => { await db.close(); await closeAdmin(); });

test("HIGH-1: a reviewer cannot move their own application; another reviewer can", async () => {
  const own = await moveAs(taylor, taylorApp, "under_review");
  assert.equal(own.ok, false, JSON.stringify(own));
  assert.equal(own.status, 403);
  assert.equal(own.code, "perm.denied");
  const row = (await sql(`SELECT status FROM leadership_applications WHERE id = $1`, [taylorApp]))[0];
  assert.equal(row.status, "submitted", "the refused move changed nothing");

  /* The same reviewer on someone else's application is untouched by the gate. */
  assert.equal((await moveAs(taylor, samApp, "under_review")).ok, true);

  /* Another reviewer walks Taylor's own case along the whole line. */
  assert.equal((await moveAs(priya, taylorApp, "under_review")).ok, true);
  assert.equal((await moveAs(priya, taylorApp, "recommended")).ok, true);
  assert.equal((await moveAs(priya, taylorApp, "approved")).ok, true);
});

test("HIGH-1: a reviewer cannot confirm their own appointment; another reviewer can", async () => {
  const detail = await getAs(priya, taylorApp);
  assert.equal(detail.ok, true, JSON.stringify(detail));
  const own = await api("advancement.confirm", {
    applicationId: taylorApp, roles: detail.confirmRoles, effectiveDate: "2027-01-05",
    expectedUpdatedAt: detail.application.updatedAt,
  }, { cookie: taylor });
  assert.equal(own.ok, false, JSON.stringify(own));
  assert.equal(own.status, 403);
  assert.equal(own.code, "perm.denied");
  const appts = await sql(`SELECT id FROM leadership_appointments WHERE application_id = $1`, [taylorApp]);
  assert.equal(appts.length, 0, "no appointment was made by the refused confirm");

  const done = await api("advancement.confirm", {
    applicationId: taylorApp, roles: detail.confirmRoles, effectiveDate: "2027-01-05",
    expectedUpdatedAt: detail.application.updatedAt,
  }, { cookie: priya });
  assert.equal(done.ok, true, `another reviewer's confirm refused: ${done.code || ""}`);
  taylorAppointmentId = done.appointmentId;
});

test("HIGH-1: an appointee cannot complete their own onboarding; another reviewer can", async () => {
  const [appt] = await sql(`SELECT * FROM leadership_appointments WHERE id = $1`, [taylorAppointmentId]);
  await tx((d) => onb.assignOnboarding(d, appt));
  const reqs = await sql(`SELECT requirement FROM leadership_onboarding_requirements WHERE appointment_id = $1`, [taylorAppointmentId]);
  assert.ok(reqs.length >= 1, "the appointment carries onboarding requirements");

  const own = await api("advancement.onboarding.complete",
    { applicationId: taylorApp, requirement: "role_training" }, { cookie: taylor });
  assert.equal(own.ok, false, JSON.stringify(own));
  assert.equal(own.status, 403);
  assert.equal(own.code, "perm.denied");
  const [row] = await sql(`SELECT completed_at FROM leadership_onboarding_requirements
                           WHERE appointment_id = $1 AND requirement = 'role_training'`, [taylorAppointmentId]);
  assert.equal(row.completed_at, null, "the refused completion changed nothing");

  const done = await api("advancement.onboarding.complete",
    { applicationId: taylorApp, requirement: "role_training" }, { cookie: priya });
  assert.equal(done.ok, true, `another reviewer's completion refused: ${done.code || ""}`);
  const [after] = await sql(`SELECT completed_at, completed_by FROM leadership_onboarding_requirements
                             WHERE appointment_id = $1 AND requirement = 'role_training'`, [taylorAppointmentId]);
  assert.ok(after.completed_at);
  assert.equal(after.completed_by, await personId(PRIYA));
});

test("HIGH-3: testimonials never publish on content.edit alone", async () => {
  const editor = await sessionFor(CASEY);
  /* The published list is read the way the publish path itself reads it: the content
   * head's effective value for the Testimonials key. */
  const published = async () => tx(async (d) => {
    const head = await content.head(d, "site");
    const v = content.effectiveValue("site", head.data, "panel.testimonials.items");
    return { version: head.version, count: Array.isArray(v) ? v.length : 0 };
  });
  const base = await published();
  const baseVersion = base.version;
  const baseCount = base.count;

  await setSettingRaw("roles.permissions", { technical_coordinator: { remove: ["content.publish"] } });
  try {
    const me = await api("me", {}, { cookie: editor });
    assert.ok(me.caps.includes("content.edit") && !me.caps.includes("content.publish"), JSON.stringify(me.caps));

    const add = await api("feedback.add",
      { quote: "Fictional words an editor without publish tried to add.", attribution: "Audit proof" },
      { cookie: editor });
    assert.equal(add.ok, false, JSON.stringify(add));
    assert.equal(add.status, 403);
    assert.equal(add.code, "perm.denied");

    const [pending] = await sql(`INSERT INTO testimonial_submissions (body, month)
                                 VALUES ('Fictional pending words for the audit proof.', date_trunc('month', NOW())::date)
                                 RETURNING id`);
    const dec = await api("feedback.decide",
      { id: pending.id, decision: "approve", quote: "Fictional pending words." }, { cookie: editor });
    assert.equal(dec.ok, false, JSON.stringify(dec));
    assert.equal(dec.status, 403);
    assert.equal(dec.code, "perm.denied");
    const [sub] = await sql(`SELECT status FROM testimonial_submissions WHERE id = $1`, [pending.id]);
    assert.equal(sub.status, "pending", "the refused approval left the submission waiting");

    /* A decline publishes nothing, so content.edit alone still carries it. */
    const [pending2] = await sql(`INSERT INTO testimonial_submissions (body, month)
                                   VALUES ('Fictional words to decline.', date_trunc('month', NOW())::date)
                                   RETURNING id`);
    const decline = await api("feedback.decide", { id: pending2.id, decision: "decline" }, { cookie: editor });
    assert.equal(decline.ok, true, JSON.stringify(decline));

    const now = await published();
    assert.equal(now.version, baseVersion, "nothing published without the permission");
    assert.equal(now.count, baseCount);
  } finally {
    await setSettingRaw("roles.permissions", {});
  }

  /* With the permission back, the same editor publishes again. */
  const add = await api("feedback.add",
    { quote: "Fictional words added once publish is restored.", attribution: "Audit proof" }, { cookie: editor });
  assert.equal(add.ok, true, JSON.stringify(add));
  assert.equal((await published()).count, baseCount + 1);
});
