/* Leadership Applications — the foundation (stream 1, 21 November 2026): the advancement.*
 * capabilities and who holds them; templates as published, immutable, versioned content with
 * applications pinned to the version they answered; the lifecycle defaults the owner ruled
 * (decision 6) and eligibility read from them; per-material requirements; duplicating a
 * template for a new cycle; interest records; and the Connect sync queue's shape. The
 * applicant and reviewer screens are later streams; this suite pins the model they build on. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw } from "./helpers.mjs";

const TAYLOR = "taylor.brooks@example.org";   // Operations Coordinator — holds advancement.configure
const ALEX = "alex.moreno@example.org";       // Student Supporter — holds advancement.apply only
const SAM = "sam.okafor@example.org";         // Response Coordinator, confirmed in role
const MORGAN = "morgan.lee@example.org";      // Membership Coordinator — her role's confirmation row stands pending (it gates confidential permissions only)
const HARPER = "harper.quinn@example.org";    // trainee with complete onboarding evidence
const JULES = "jules.bennett@example.org";    // trainee with incomplete onboarding evidence

let db, tx, adv, shared;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  adv = await import("../netlify/lib/domain/advancement.mjs");
  shared = await import("../site/shared/leadership-templates.mjs");
});
after(async () => { await db.close(); await closeAdmin(); });

const inTx = (fn) => tx((d) => fn(d));

/* Make a fixture person an Active Student Supporter for the current program year. */
async function makeActiveSupporter(email, ssid) {
  const id = await personId(email);
  const [{ label }] = await sql(`SELECT label FROM program_years WHERE is_current`);
  await sql(`INSERT INTO supporters (person_id, ssid, activated_at) VALUES ($1,$2,NOW()) ON CONFLICT DO NOTHING`, [id, ssid]);
  await sql(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
             VALUES ($1,$2,'Returning','Active','Available',NOW()) ON CONFLICT DO NOTHING`, [id, label]);
  return id;
}

test("capabilities: advancement.* is its own prefix, held as the brief assigns, and not confidential-class", async () => {
  const { CAPABILITIES, isConfidentialCap } = await import("../netlify/lib/roles.mjs");
  assert.ok(CAPABILITIES.supporter.includes("advancement.apply"), "a Student Supporter can apply");
  // Since the sunset fold of 6 December 2026 the Membership and Response Coordinators hold the
  // Leadership Applications area too — it came with the Operations and Technical sets — so all
  // four leadership roles hold the four advancement permissions.
  for (const role of ["operations_coordinator", "associate_director", "membership_coordinator", "response_coordinator"]) {
    for (const cap of ["advancement.read", "advancement.review", "advancement.configure", "advancement.confirm"]) {
      assert.ok(CAPABILITIES[role].includes(cap), `${role} holds ${cap}`);
    }
  }
  assert.equal(isConfidentialCap("advancement.configure"), false, "personnel records are not SPILL content: no confirmation wait");
  // Through the router: Taylor (Operations) may read the templates; Alex (supporter) may not.
  const taylor = await sessionFor(TAYLOR);
  assert.equal((await api("advancement.templates.get", {}, { cookie: taylor })).ok, true);
  const alex = await sessionFor(ALEX);
  assert.equal((await api("advancement.templates.get", {}, { cookie: alex })).code, "perm.denied");
  assert.equal((await api("advancement.templates.publish", { position: "coordinator", def: {} }, { cookie: alex })).code, "perm.denied");
  assert.equal((await api("advancement.settings.save", { position: "coordinator", lifecycle: {} }, { cookie: alex })).code, "perm.denied");
});

test("the lifecycle defaults are the owner's decision 6, and both templates start as the built-in defaults", async () => {
  const r = await api("advancement.templates.get", {}, { cookie: await sessionFor(TAYLOR) });
  assert.equal(r.ok, true);
  const c = r.positions.coordinator, a = r.positions.associate_director;
  assert.equal(c.published, false);
  assert.equal(c.def.title, "SPILL Coordinator");
  assert.equal(c.def.sections.flatMap((s) => s.questions).length, 7, "seven default Coordinator questions");
  assert.deepEqual(c.def.materials, { resume: "required", cover_letter: "required" }, "both documents required by default");
  assert.equal(c.lifecycle.enabled, false, "closed until an admin opens it");
  assert.deepEqual(c.lifecycle.window, { mode: "rolling" });
  assert.deepEqual(c.lifecycle.eligibility, { active_supporter: true, good_standing: true, readiness_complete: true, confirmed_coordinator: false });
  assert.equal(a.def.sections.flatMap((s) => s.questions).length, 6, "six default Associate Director questions");
  assert.deepEqual(a.lifecycle.eligibility, { active_supporter: false, good_standing: true, readiness_complete: false, confirmed_coordinator: true });
});

test("template versioning: every publish is a new immutable version, and the other position is untouched", async () => {
  const taylor = await personId(TAYLOR);
  await inTx(async (d) => {
    const cur0 = await adv.currentTemplate(d, "coordinator");
    assert.equal(cur0.published, false);
    const v1 = await adv.publishTemplate(d, taylor, "Taylor Brooks", "coordinator", { ...cur0.def, title: "Coordinator application — first publish" });
    const v2 = await adv.publishTemplate(d, taylor, "Taylor Brooks", "coordinator", { ...cur0.def, title: "Coordinator application — second publish" });
    assert.equal(v2.version, v1.version + 1, "each publish is the next version");
    const at1 = await adv.templateAt(d, "coordinator", v1.version);
    assert.equal(at1.def.title, "Coordinator application — first publish", "version 1 still reads as it was published");
    const now = await adv.currentTemplate(d, "coordinator");
    assert.equal(now.def.title, "Coordinator application — second publish");
    assert.equal(now.published, true);
    const ad = await adv.currentTemplate(d, "associate_director");
    assert.equal(ad.published, false, "publishing one position does not publish the other");
    assert.equal(ad.def.title, "Associate Director of SPILL");
    assert.equal(await adv.templateAt(d, "coordinator", 9999), null, "a version that never existed reads as null");
  });
});

test("version pinning: an application keeps the template version it was started on", async () => {
  const alex = await personId(ALEX);
  await inTx(async (d) => {
    const taylor = await personId(TAYLOR);
    const cur = await adv.currentTemplate(d, "coordinator");
    const app = await adv.startApplication(d, alex, alex, "coordinator");
    assert.equal(app.template_version, cur.version, "the draft pins the version in force");
    assert.equal(app.status, "draft");
    await adv.publishTemplate(d, taylor, "Taylor Brooks", "coordinator", { ...cur.def, title: "Coordinator application — after Alex started" });
    const pinned = await adv.templateAt(d, "coordinator", app.template_version);
    assert.equal(pinned.def.title, cur.def.title, "the pinned version still reads the questions Alex was shown");
    const fresh = await adv.currentTemplate(d, "coordinator");
    assert.equal(fresh.def.title, "Coordinator application — after Alex started");
    const open = await adv.openApplication(d, alex, "coordinator");
    assert.equal(open.id, app.id, "the open application is there to be found");
  });
  // One open application per person per position: a second start is refused by the table
  // (in its own transaction — a refused insert aborts the one it was tried in).
  await assert.rejects(() => inTx((d) => adv.startApplication(d, alex, alex, "coordinator")));
});

test("duplicate for a new cycle: the copy publishes under the new cycle's name; the old version is untouched", async () => {
  const taylor = await personId(TAYLOR);
  await inTx(async (d) => {
    const cur = await adv.currentTemplate(d, "coordinator");
    await adv.publishTemplate(d, taylor, "Taylor Brooks", "coordinator", { ...cur.def, cycle: "2026–27" });
    const before = await adv.currentTemplate(d, "coordinator");
    const dup = await adv.duplicateTemplate(d, taylor, "Taylor Brooks", "coordinator", "2027–28");
    assert.equal(dup.version, before.version + 1);
    const now = await adv.currentTemplate(d, "coordinator");
    assert.equal(now.def.cycle, "2027–28");
    assert.deepEqual(now.def.sections, before.def.sections, "the questions carry over unchanged");
    const old = await adv.templateAt(d, "coordinator", before.version);
    assert.equal(old.def.cycle, "2026–27", "the earlier cycle's version still reads as its own");
  });
});

test("eligibility defaults: the decision-6 conditions, read from the person's real records", async () => {
  const harper = await makeActiveSupporter(HARPER, "#9901");
  await inTx(async (d) => {
    // Harper's onboarding evidence is complete; if the practice requirement is among the
    // missing, file the approval event the readiness list reads.
    const { readinessFor } = await import("../netlify/lib/domain/readiness.mjs");
    if ((await readinessFor(d, harper)).missing.includes("practice")) {
      await d.query(`INSERT INTO readiness_events (source_event_id, person_id, email, kind, value, occurred_at, detail, source)
                     VALUES ('test:harper:practice', $1, $2, 'practice_approved', TRUE, NOW(), '{}'::jsonb, 'fixture')
                     ON CONFLICT (source_event_id) DO NOTHING`, [harper, HARPER]);
    }
    const e = await adv.eligibilityFor(d, harper, "coordinator");
    assert.equal(e.eligible, true, `an Active, ready supporter in good standing is eligible (missing: ${e.missing.join(", ")})`);

    const jules = await personId(JULES);
    const ej = await adv.eligibilityFor(d, jules, "coordinator");
    assert.equal(ej.eligible, false);
    assert.ok(ej.missing.includes("an Active Student Supporter"));
    assert.ok(ej.missing.includes("readiness complete"));

    const sam = await personId(SAM);
    const es = await adv.eligibilityFor(d, sam, "associate_director");
    assert.equal(es.eligible, true, "a Coordinator in good standing can apply for Associate Director");

    const morgan = await personId(MORGAN);
    const em = await adv.eligibilityFor(d, morgan, "associate_director");
    assert.equal(em.eligible, true, "a sitting Membership Coordinator counts as a Coordinator: the condition reads the role's label on her record, not the role_confirmations ledger — that ledger gates a role's confidential permissions only, her role holds none, so its row is never decided");
    assert.equal(em.facts.holds.coordinator, true, "and she is known to hold the Coordinator role itself");

    // Good standing is a fact, not a label: suspend Sam and the same check fails.
    await d.query(`UPDATE people SET suspended_at = NOW() WHERE id = $1`, [sam]);
    const es2 = await adv.eligibilityFor(d, sam, "associate_director");
    assert.equal(es2.eligible, false);
    assert.ok(es2.missing.includes("in good standing"));
    await d.query(`UPDATE people SET suspended_at = NULL WHERE id = $1`, [sam]);
  });
});

test("eligibility conditions are settings: switching one off stops it being asked for", async () => {
  const jules = await makeActiveSupporter(JULES, "#9902");
  await inTx(async (d) => {
    const before = await adv.eligibilityFor(d, jules, "coordinator");
    assert.equal(before.eligible, false);
    assert.deepEqual(before.missing, ["readiness complete"], "an Active supporter in good standing misses only readiness");
  });
  await setSettingRaw("advancement.coordinator.eligibility",
    { active_supporter: true, good_standing: true, readiness_complete: false, confirmed_coordinator: false });
  await inTx(async (d) => {
    const after = await adv.eligibilityFor(d, jules, "coordinator");
    assert.equal(after.eligible, true, "with the readiness condition off, Jules is eligible");
    assert.equal(after.conditions.length, 2, "a switched-off condition is not asked for at all");
  });
  await setSettingRaw("advancement.coordinator.eligibility",
    { active_supporter: true, good_standing: true, readiness_complete: true, confirmed_coordinator: false });
});

test("settings save: validated, versioned, and refused when the version moved", async () => {
  const taylor = await sessionFor(TAYLOR);
  const got = await api("advancement.templates.get", {}, { cookie: taylor });
  const versions = got.positions.coordinator.versions;
  const elig = { active_supporter: true, good_standing: true, readiness_complete: true, confirmed_coordinator: false };
  const bad = await api("advancement.settings.save", { position: "coordinator", versions,
    lifecycle: { enabled: true, window: { mode: "window", opens: "2026-12-10", closes: "2026-12-01" }, eligibility: elig } }, { cookie: taylor });
  assert.equal(bad.ok, false, "a window that closes before it opens is refused");
  const ok = await api("advancement.settings.save", { position: "coordinator", versions,
    lifecycle: { enabled: true, window: { mode: "window", opens: "2026-12-01", closes: "2026-12-20" }, eligibility: elig } }, { cookie: taylor });
  assert.equal(ok.ok, true);
  const [hist] = await sql(`SELECT COUNT(*)::int AS n FROM settings_history WHERE key = 'advancement.coordinator.enabled'`);
  assert.ok(hist.n >= 1, "the change is in the settings history");
  const stale = await api("advancement.settings.save", { position: "coordinator", versions,
    lifecycle: { enabled: false, window: { mode: "rolling" }, eligibility: elig } }, { cookie: taylor });
  assert.equal(stale.code, "version.conflict", "the versions the editor read have moved");
  await inTx(async (d) => {
    const lc = await adv.lifecycle(d, "coordinator");
    assert.equal(lc.enabled, true);
    assert.equal(adv.windowOpen(lc, new Date("2026-12-05T12:00:00Z")), true, "inside the window");
    assert.equal(adv.windowOpen(lc, new Date("2026-11-20T12:00:00Z")), false, "before it opens");
    assert.equal(adv.windowOpen(lc, new Date("2026-12-25T12:00:00Z")), false, "after it closes");
  });
});

test("per-material requirements: required, optional or off — in the form an applicant is given", async () => {
  const def = JSON.parse(JSON.stringify(shared.DEFAULT_LEADERSHIP_TEMPLATES.coordinator));
  let form = shared.applicantFormDef(def);
  let docs = form.sections[form.sections.length - 1];
  assert.equal(docs.id, "documents");
  assert.deepEqual(docs.questions.map((q) => [q.id, q.required]), [["resume", true], ["cover_letter", true]], "both required by default");
  def.materials = { resume: "off", cover_letter: "optional" };
  form = shared.applicantFormDef(def);
  const files = form.sections.flatMap((s) => s.questions).filter((q) => q.type === "file");
  assert.deepEqual(files.map((q) => [q.id, q.required]), [["cover_letter", false]], "an off document is not asked for; an optional one is not required");
  def.materials = { resume: "sometimes", cover_letter: "required" };
  assert.ok(shared.validateLeadershipTemplate("coordinator", def).some((p) => p.key.includes("materials")), "an unknown material state is a problem");
  // And through the API: publishing that template is refused with the check's code.
  const bad = await api("advancement.templates.publish", { position: "coordinator", def },
    { cookie: await sessionFor(TAYLOR) });
  assert.equal(bad.code, "content.invalid");
});

test("stages: an application's stage, and the words its template version gives it", async () => {
  assert.equal(adv.stageOf(null), "interest");
  assert.equal(adv.stageOf({ status: "submitted" }), "submitted");
  assert.equal(adv.stageOf({ status: "appointed" }, null), "pending_activation");
  assert.equal(adv.stageOf({ status: "appointed" }, { activated_at: new Date() }), "active");
  const def = JSON.parse(JSON.stringify(shared.DEFAULT_LEADERSHIP_TEMPLATES.coordinator));
  assert.equal(adv.stagePresentation(def, { status: "under_review" }).label, "Under Review");
  const taylor = await personId(TAYLOR);
  await inTx(async (d) => {
    const edited = JSON.parse(JSON.stringify(def));
    edited.stages.under_review = { label: "Being read", message: "A reviewer is reading your application." };
    const v = await adv.publishTemplate(d, taylor, "Taylor Brooks", "coordinator", edited);
    const at = await adv.templateAt(d, "coordinator", v.version);
    const pres = adv.stagePresentation(at.def, { status: "under_review" });
    assert.equal(pres.label, "Being read", "the stage words come from the version the application answered");
    assert.equal(pres.message, "A reviewer is reading your application.");
  });
});

test("interest records and the Connect sync queue: the shapes the later streams build on", async () => {
  const sam = await personId(SAM);
  await inTx(async (d) => {
    const one = await adv.expressInterest(d, sam, sam, "associate_director");
    assert.ok(one && one.expressed_at, "interest is recorded with its date");
    const two = await adv.expressInterest(d, sam, sam, "associate_director");
    assert.equal(two.id, one.id, "expressing twice keeps the one live record");
    await adv.endInterest(d, sam, sam, "associate_director");
    assert.equal(await adv.activeInterest(d, sam, "associate_director"), null, "turning it off ends the record");
    const { rows: [kept] } = await d.query(`SELECT COUNT(*)::int AS n FROM leadership_interest WHERE person_id = $1`, [sam]);
    assert.equal(kept.n, 1, "the ended record is kept, never deleted");
    const again = await adv.expressInterest(d, sam, sam, "associate_director");
    assert.notEqual(again.id, one.id, "expressing again starts a new record");

    const app = await adv.startApplication(d, sam, sam, "associate_director");
    const { rows: [appt] } = await d.query(
      `INSERT INTO leadership_appointments (application_id, person_id, position, confirmed_by)
       VALUES ($1,$2,'associate_director',$2) RETURNING *`, [app.id, sam]);
    const queued = await adv.queueAppointmentSync(d, appt, { title: "Associate Director of SPILL" });
    assert.equal(queued.status, "pending");
    assert.equal(queued.subject, "sub_fx_sam", "the sync is keyed by the person's Connect subject, never a name");
    const state = await adv.syncStateFor(d, appt.id);
    assert.equal(state.sync_status, "pending", "nothing reads as synchronized before Connect confirms");
    assert.equal(state.queue.status, "pending");
  });
});
