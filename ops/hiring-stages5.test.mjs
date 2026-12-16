import test from "node:test";
import assert from "node:assert/strict";
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
process.env.MAIL_TRANSPORT_KEY = "fictional-stages5-key-never-for-live";
let network = 0;
globalThis.fetch = async () => { network++; throw new Error("Network forbidden in Hiring Stages 5 tests"); };
const { sql } = await import("../netlify/lib/db.mjs");
const { kvSet } = await import("../netlify/lib/store.mjs");
const { hiringRoutes: H, ensureHiringReceipt, hiringClaimable } = await import("../netlify/actions/hiring.mjs");
const { publicSiteRoutes: P } = await import("../netlify/actions/publicsite.mjs");
const { HIRING_SETTINGS_DEFAULTS, cleanHiringSettings } = await import("../netlify/lib/hiring-lifecycle.mjs");
const SUPER = { u: "owner@example.org", t: "super", a: true };
const DAY = 86400000, HOUR = 3600000;
function chicagoParts(ms) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms));
  const get = t => parts.find(p => p.type === t).value;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, start: `${get("hour")}:${get("minute")}` };
}
function relEvent(id, name, ms) {
  const a = chicagoParts(ms), b = chicagoParts(ms + HOUR);
  return { id, name, date: a.date, start: a.start, end: b.start, where: "Fictional Room", status: "published", type: "training" };
}
const evA = relEvent("stages5-training-a", "Fictional Training A", Date.now() + 7 * DAY);
let cycle, settingsVersion = 0;
async function saveSettings(extra = {}) {
  const r = await H.adminSaveHiringSettings.run({ body: { cycleId: cycle, expectedVersion: settingsVersion, settings: { ...HIRING_SETTINGS_DEFAULTS, actor: SUPER.u, enabled: true, trainingEventId: evA.id, reminderHours: 24, ...extra } }, session: SUPER });
  assert.equal(r.ok, true, JSON.stringify(r)); settingsVersion = r.settings.version; return r;
}
async function apply(ref, files = []) {
  await sql`INSERT INTO public_form_submissions(ref,form,form_title,columns,answers,files,received_at)
    VALUES(${ref},'staff-application','Fictional Application',${JSON.stringify([{ id: "name", label: "Name" }, { id: "email", label: "Email" }])}::jsonb,
    ${JSON.stringify({ name: "Synthetic Applicant", email: ref + "@example.org" })}::jsonb,${JSON.stringify(files)}::jsonb,${new Date().toISOString()})`;
}
async function lifecycle(ref) {
  const r = await H.adminHiringLifecycle.run({ body: { ref }, session: SUPER });
  assert.equal(r.ok, true, JSON.stringify(r)); return r.lifecycle;
}
async function decide(ref, decision) {
  const life = await lifecycle(ref);
  const p = (await H.adminHiringDecisionPreview.run({ body: { ref, decision }, session: SUPER })).preview;
  const r = await H.adminSetHiringDecision.run({ body: { ref, decision, expectedRevision: life.revision, previewKey: p.previewKey, confirm: decision }, session: SUPER });
  assert.equal(r.ok, true, JSON.stringify(r));
}
const versions = () => sql`SELECT version,settings,forms,receipt_version AS "receiptVersion",hash FROM hiring_cycle_versions WHERE cycle_id=${cycle} ORDER BY version`;
const pinOf = async ref => (await sql`SELECT cycle_version AS pin FROM hiring_application_state WHERE ref=${ref}`)[0]?.pin;
const mailOf = (ref, kind) => sql`SELECT id,state,body,meta FROM mail_outbox WHERE ref_hiring=${ref} AND kind=${kind} ORDER BY created_at DESC`;

await test("fixture: cycle, settings and a session exist; the first save settles version 1", async () => {
  await sql`INSERT INTO people(username,name,tier,active,must_change,profile) VALUES(${SUPER.u},'Synthetic Person','super',TRUE,FALSE,'{}'::jsonb)`;
  await kvSet("email_owner_accounts", [SUPER.u]);
  await kvSet("mail_transport", { account: "directors@badgersupports.org", version: 2, lastCheckAt: new Date().toISOString() });
  await sql`INSERT INTO events(id,data) VALUES(${evA.id},${JSON.stringify(evA)}::jsonb)`;
  const created = await P.adminSaveHiringCycle.run({ body: { label: "Synthetic Cycle", reason: "Fictional test", expectedVersion: 0 }, session: SUPER });
  cycle = created.saved;
  await P.adminActivateHiringCycle.run({ body: { cycleId: cycle, forms: ["staff-application", "volunteer-application", "recommendation-letter"], reason: "Fictional test", expectedVersion: created.version }, session: SUPER });
  const configured = await saveSettings();
  assert.equal(configured.sender.canAutoSend, true);
  const rows = await versions();
  assert.equal(rows.length, 1, JSON.stringify(rows));
  assert.equal(rows[0].version, 1);
  assert.equal(rows[0].settings.reviewMode, "manual");
  assert.equal(rows[0].receiptVersion, 1);
  const staff = rows[0].forms.find(f => f.form === "staff-application");
  assert.deepEqual(staff.columns, [], "no submission yet: the snapshot holds no questions");
});

await test("a receipt pins the version in force; a later edit settles a new version and never moves the pin", async () => {
  await apply("suite-s5-one");
  const r = await ensureHiringReceipt("suite-s5-one");
  assert.equal(r.queued, 1, JSON.stringify(r));
  assert.equal(await pinOf("suite-s5-one"), 1);
  const receipt = (await mailOf("suite-s5-one", "hir_receipt"))[0];
  assert.equal(receipt.meta.receiptVersion, 1);
  assert.equal((await lifecycle("suite-s5-one")).cycleVersion, 1);
  await saveSettings({ receiptBody: HIRING_SETTINGS_DEFAULTS.receiptBody + "\n\nVersion two receipt words.", acceptedBody: "Hi {name},\n\nVersion two acceptance words for {cycle}. Your application reference is {reference}." });
  const rows = await versions();
  assert.equal(rows.length, 2, JSON.stringify(rows.map(x => x.version)));
  const staff = rows[1].forms.find(f => f.form === "staff-application");
  assert.equal(staff.columns.length, 2, "the second version's snapshot carries the form's questions from the first submission");
  assert.equal(await pinOf("suite-s5-one"), 1, "the pin does not move when the cycle is edited");
  const view = await H.adminHiringSettings.run({ body: { cycleId: cycle }, session: SUPER });
  assert.deepEqual(view.cycleVersions.map(v => v.version), [2, 1]);
  /* The same words saved again settle nothing new. */
  await saveSettings({ receiptBody: HIRING_SETTINGS_DEFAULTS.receiptBody + "\n\nVersion two receipt words.", acceptedBody: "Hi {name},\n\nVersion two acceptance words for {cycle}. Your application reference is {reference}." });
  assert.equal((await versions()).length, 2, "settle-by-hash: identical settings take no new version");
});

await test("a pinned application's decision email renders from its pinned version's words", async () => {
  await decide("suite-s5-one", "accepted");
  const accept = (await mailOf("suite-s5-one", "hir_accept"))[0];
  assert.ok(accept.body.includes("has been accepted"), accept.body);
  assert.ok(!accept.body.includes("Version two acceptance words"), "the pinned applicant is not written to under the newer words");
  await apply("suite-s5-two");
  await ensureHiringReceipt("suite-s5-two");
  assert.equal(await pinOf("suite-s5-two"), 2);
  await decide("suite-s5-two", "accepted");
  const accept2 = (await mailOf("suite-s5-two", "hir_accept"))[0];
  assert.ok(accept2.body.includes("Version two acceptance words"), accept2.body);
});

await test("review mode is a closed pick, and manual mode invites nobody", async () => {
  assert.equal(cleanHiringSettings({ ...HIRING_SETTINGS_DEFAULTS, reviewMode: "bogus" }), null);
  assert.equal(cleanHiringSettings({ ...HIRING_SETTINGS_DEFAULTS, reviewMode: "auto-invite" }).reviewMode, "auto-invite");
  await apply("suite-s5-manual");
  await hiringClaimable(50);
  const life = await lifecycle("suite-s5-manual");
  assert.equal(life.decision, "pending");
  assert.equal(life.training.length, 1, "the cycle default shows through");
  assert.equal(life.training[0].assigned, false, "manual mode assigns no session of the applicant's own");
  assert.equal((await mailOf("suite-s5-manual", "hir_training")).length, 0);
});

await test("auto-invite: a complete pending application is assigned the session and sent the invitation; the decision stays manual", async () => {
  await saveSettings({ reviewMode: "auto-invite", receiptBody: HIRING_SETTINGS_DEFAULTS.receiptBody + "\n\nVersion two receipt words.", acceptedBody: "Hi {name},\n\nVersion two acceptance words for {cycle}. Your application reference is {reference}." });
  await apply("suite-s5-auto");
  await hiringClaimable(50);
  const life = await lifecycle("suite-s5-auto");
  assert.equal(life.decision, "pending", "nothing is auto-accepted");
  assert.equal(life.training[0].assigned, true, "the cycle's session is now the applicant's own");
  assert.equal(life.training[0].eventId, evA.id);
  const invite = (await mailOf("suite-s5-auto", "hir_training"))[0];
  assert.ok(invite, "the training invitation was queued");
  assert.equal(invite.state, "approved");
  assert.equal(invite.meta.autoInvite, true);
  await hiringClaimable(50);
  assert.equal((await mailOf("suite-s5-auto", "hir_training")).length, 1, "the sweep does not invite twice");
  /* An incomplete application is not invited: its declared file never arrived. */
  await apply("suite-s5-incomplete", [{ fileId: "s5-missing-file", name: "resume.pdf" }]);
  await hiringClaimable(50);
  assert.equal((await mailOf("suite-s5-incomplete", "hir_training")).length, 0);
  assert.equal((await lifecycle("suite-s5-incomplete")).training[0].assigned, false);
});

await test("a rejection pulls a queued auto-invitation unsent", async () => {
  await decide("suite-s5-auto", "rejected");
  await hiringClaimable(50);
  const invite = (await mailOf("suite-s5-auto", "hir_training"))[0];
  assert.equal(invite.state, "removed", JSON.stringify(invite));
});

await test("auto-invite waits for the recommendation the cycle requires", async () => {
  await saveSettings({ reviewMode: "auto-invite", recommendationRequired: true, receiptBody: HIRING_SETTINGS_DEFAULTS.receiptBody + "\n\nVersion two receipt words.", acceptedBody: "Hi {name},\n\nVersion two acceptance words for {cycle}. Your application reference is {reference}." });
  await apply("suite-s5-letter");
  await hiringClaimable(50);
  assert.equal((await mailOf("suite-s5-letter", "hir_training")).length, 0, "no letter yet: no invitation");
  await sql`INSERT INTO public_form_submissions(ref,form,form_title,columns,answers,files,received_at)
    VALUES('suite-s5-letter-1','recommendation-letter','Fictional Letter','[]'::jsonb,${JSON.stringify({ applicant: "Synthetic Applicant" })}::jsonb,${JSON.stringify([{ fileId: "s5-letter-file", name: "letter.pdf" }])}::jsonb,${new Date().toISOString()})`;
  await sql`INSERT INTO public_form_files(ref,file_id,data) VALUES('suite-s5-letter-1','s5-letter-file','JVBERi0=')`;
  await sql`INSERT INTO public_form_letter_links(application_ref,letter_ref,linked_by) VALUES('suite-s5-letter','suite-s5-letter-1',${SUPER.u})`;
  await hiringClaimable(50);
  const invite = (await mailOf("suite-s5-letter", "hir_training"))[0];
  assert.ok(invite && invite.state === "approved", "the letter's arrival completes the application and the invitation follows");
});

await test("no network was touched", async () => { assert.equal(network, 0); });
