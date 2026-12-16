import test from "node:test";
import assert from "node:assert/strict";
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
process.env.MAIL_TRANSPORT_KEY = "fictional-import-set-key-never-for-live";
let network = 0;
globalThis.fetch = async () => { network++; throw new Error("Network forbidden in hiring import-set tests"); };
const { sql } = await import("../netlify/lib/db.mjs");
const { kvSet } = await import("../netlify/lib/store.mjs");
const { hiringRoutes: H, hiringClaimable } = await import("../netlify/actions/hiring.mjs");
const { publicSiteRoutes: P } = await import("../netlify/actions/publicsite.mjs");
const { inviteRoutes: I } = await import("../netlify/actions/invites.mjs");
const { peopleRoutes: PE } = await import("../netlify/actions/people.mjs");
const { HIRING_SETTINGS_DEFAULTS } = await import("../netlify/lib/hiring-lifecycle.mjs");
const SUPER = { u: "owner@example.org", t: "super", a: true };
const EXEC = { u: "executive@example.org", t: "director", a: true };
const PLAIN = { u: "director@example.org", t: "director", a: true };
const MEMBER = { u: "member@example.org", t: "member", a: false };
let cycle, settingsVersion;
const event = { id: "training-one", name: "Fictional Training One", date: "2030-02-01", start: "18:00", end: "19:00", where: "Fictional Room", status: "published", type: "training" };
const files = [{ question: "resume", fileId: "c".repeat(32), name: "synthetic.pdf", type: "application/pdf", bytes: 12, sha256: "c".repeat(64) }, { question: "cover_letter", fileId: "d".repeat(32), name: "synthetic-cover.pdf", type: "application/pdf", bytes: 12, sha256: "d".repeat(64) }];
async function app(ref, answers, note) {
  await sql`INSERT INTO public_form_submissions(ref,form,form_title,columns,answers,files,received_at,cycle_id,note)
    VALUES(${ref},'staff-application','Fictional Application',${JSON.stringify([{ id: "name", label: "Name" }, { id: "email", label: "Email" }])}::jsonb,
    ${JSON.stringify(answers)}::jsonb,${JSON.stringify(files)}::jsonb,${new Date().toISOString()},${cycle},${note || ""})`;
  for (const f of files) await sql`INSERT INTO public_form_files(ref,file_id,data) VALUES(${ref},${f.fileId},'JVBERi0=') ON CONFLICT DO NOTHING`;
}
async function lifecycle(ref) { const r = await H.adminHiringLifecycle.run({ body: { ref }, session: SUPER }); assert.equal(r.ok, true, JSON.stringify(r)); return r.lifecycle; }
function csvOf(rows) {
  const esc = (v) => { const s = String(v == null ? "" : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return rows.map((r) => r.map(esc).join(",")).join("\n");
}
const HEAD = ["NS Notes", "Letter of Rec", "2nd LOR", "Notes to self", "Letter of Rec ", "Status", "Directorates Considered", "Timestamp", "Email Address", "Eligbility", "Preferred Full Name", "Pronouns", "Phone Number", "How many Peer Support Groups per week would you feel comfortable *actively* facilitating?", "How many hours total?", "Are you currently eligible for Federal Work Study for the upcoming academic year?", "Active / Upcoming Commitments", "Please rank your preferred Badger Supports Directorates, from highest to lowest preference. [Wellness & Support]", "Please rank your preferred Badger Supports Directorates, from highest to lowest preference. [Operations]", "Tell us about yourself!"];
function sheetRow({ ns = "", self = "", letter = "", status = "", ts = "11/20/2026 10:15:00", email = "", name = "", elig = "", psg = "", hours = "", ws = "", rank1 = "", rank2 = "", about = "" } = {}) {
  const r = new Array(HEAD.length).fill("");
  r[0] = ns; r[3] = self; r[4] = letter; r[5] = status; r[7] = ts; r[8] = email; r[9] = elig; r[10] = name; r[13] = psg; r[14] = hours; r[15] = ws; r[17] = rank1; r[18] = rank2; r[19] = about;
  return r;
}

await test("fixture: people, cycle, settings, a legacy-noted application", async () => {
  for (const [session, profile] of [[SUPER, {}], [EXEC, { area: "Executive" }], [PLAIN, {}], [MEMBER, { grants: ["applications"] }]]) await sql`INSERT INTO people(username,name,tier,active,must_change,profile) VALUES(${session.u},'Synthetic Person',${session.t},TRUE,FALSE,${JSON.stringify(profile)}::jsonb)`;
  await kvSet("email_owner_accounts", [SUPER.u]);
  await kvSet("mail_transport", { account: "directors@badgersupports.org", version: 2, lastCheckAt: new Date().toISOString() });
  await sql`INSERT INTO events(id,data) VALUES(${event.id},${JSON.stringify(event)}::jsonb)`;
  const created = await P.adminSaveHiringCycle.run({ body: { label: "Import Cycle", reason: "Fictional test", expectedVersion: 0 }, session: SUPER });
  assert.equal(created.ok, true, JSON.stringify(created)); cycle = created.saved;
  await P.adminActivateHiringCycle.run({ body: { cycleId: cycle, forms: ["staff-application", "volunteer-application", "recommendation-letter"], reason: "Fictional test", expectedVersion: created.version }, session: SUPER });
  const r = await H.adminSaveHiringSettings.run({ body: { cycleId: cycle, expectedVersion: 0, reason: "Fictional setup", settings: { ...HIRING_SETTINGS_DEFAULTS, actor: SUPER.u, enabled: true, trainingEventId: event.id, reminderHours: 24 } }, session: SUPER });
  assert.equal(r.ok, true, JSON.stringify(r)); settingsVersion = r.settings.version;
  await app("suite-import-legacy", { name: "Legacy Applicant", email: "legacy@example.org" }, "The single note from the forms list.");
});

await test("notes: the legacy note carries over once; add, edit and delete are the author's own", async () => {
  const life = await lifecycle("suite-import-legacy");
  assert.equal(life.notesCount, 1);
  const list = await H.adminHiringNotes.run({ body: { ref: "suite-import-legacy" }, session: SUPER });
  assert.equal(list.ok, true); assert.equal(list.notes.length, 1);
  assert.equal(list.notes[0].origin, "legacy"); assert.equal(list.notes[0].authorName, "Forms list"); assert.equal(list.notes[0].mine, false);
  assert.equal(list.notes[0].body, "The single note from the forms list.");
  await lifecycle("suite-import-legacy");
  assert.equal((await H.adminHiringNotes.run({ body: { ref: "suite-import-legacy" }, session: SUPER })).notes.length, 1);
  const added = await H.adminHiringNoteSave.run({ body: { ref: "suite-import-legacy", body: "Called the applicant twice." }, session: EXEC });
  assert.equal(added.ok, true, JSON.stringify(added));
  assert.equal((await lifecycle("suite-import-legacy")).notesCount, 2);
  const id = added.notes.filter((n) => n.origin === "review")[0].id;
  assert.equal((await H.adminHiringNoteSave.run({ body: { ref: "suite-import-legacy", id, body: "Edited by someone else." }, session: SUPER })).ok, false);
  assert.equal((await H.adminHiringNoteDelete.run({ body: { ref: "suite-import-legacy", id }, session: SUPER })).ok, false);
  const edited = await H.adminHiringNoteSave.run({ body: { ref: "suite-import-legacy", id, body: "Called the applicant three times." }, session: EXEC });
  assert.equal(edited.ok, true); assert.equal(edited.notes.filter((n) => n.id === id)[0].body, "Called the applicant three times.");
  assert.equal((await H.adminHiringNoteSave.run({ body: { ref: "suite-import-legacy", body: "x".repeat(2001) }, session: EXEC })).ok, false);
  assert.equal((await H.adminHiringNoteSave.run({ body: { ref: "suite-import-legacy", body: "   " }, session: EXEC })).ok, false);
  assert.equal((await H.adminHiringNotes.run({ body: { ref: "suite-import-legacy" }, session: MEMBER })).ok, false);
  assert.equal((await H.adminHiringNoteDelete.run({ body: { ref: "suite-import-legacy", id }, session: EXEC })).ok, true);
  assert.equal((await lifecycle("suite-import-legacy")).notesCount, 1);
  assert.equal((await H.adminHiringNotes.run({ body: { ref: "no-such-ref" }, session: SUPER })).ok, false);
});

await test("import: preview counts, apply writes rows and notes, dedupe by email and cycle", async () => {
  await app("suite-import-existing", { name: "Already Here", email: "imp-a@example.org" });
  const csv = csvOf([HEAD,
    sheetRow({ ns: "Called twice", self: "Strong writer", letter: "Letter of Rec Received", status: "Interview", email: "imp-a@example.org", name: "Imported One", elig: "Yes", psg: "2", hours: "6", ws: "Yes", rank1: "1", rank2: "2", about: "About one." }),
    sheetRow({ status: "Incomplete", email: "imp-b@example.org", rank1: "1", rank2: "2" }),
    sheetRow({ status: "Interview", email: "", name: "No Address" }),
    sheetRow({ email: "imp-a@example.org", name: "Duplicate Row", elig: "Yes" })]);
  const bad = await H.adminHiringImportPreview.run({ body: { cycleId: cycle, csv: "a,b,c\n1,2,3" }, session: SUPER });
  assert.equal(bad.ok, false); assert.match(bad.error, /does not look like the hiring spreadsheet/);
  assert.equal((await H.adminHiringImportPreview.run({ body: { cycleId: "no-cycle", csv }, session: SUPER })).ok, false);
  assert.equal((await H.adminHiringImportPreview.run({ body: { cycleId: cycle, csv }, session: MEMBER })).ok, false);
  const pv = (await H.adminHiringImportPreview.run({ body: { cycleId: cycle, csv }, session: SUPER })).preview;
  assert.ok(pv);
  assert.equal(pv.total, 4); assert.equal(pv.importable, 1); assert.equal(pv.alreadyInCycle, 2); assert.equal(pv.duplicates, 1); assert.equal(pv.incomplete, 1);
  assert.equal(pv.refused.length, 1); assert.equal(pv.refused[0].row, 4);
  const ap = await H.adminHiringImportApply.run({ body: { cycleId: cycle, csv, sendTransition: false }, session: SUPER });
  assert.equal(ap.ok, true, JSON.stringify(ap)); assert.equal(ap.imported, 1); assert.equal(ap.emailed, 0);
  const row = (await sql`SELECT * FROM public_form_submissions WHERE answers->>'email'='imp-b@example.org'`)[0];
  assert.ok(row); assert.equal(row.cycle_id, cycle); assert.deepEqual(row.files, []);
  assert.deepEqual(row.answers.directorate_rank, ["Wellness & Support", "Operations"]);
  assert.deepEqual(row.option_ids.directorate_rank, ["wellness_support", "operations"]);
  assert.equal(new Date(row.received_at).toISOString().slice(0, 10), "2026-11-20");
  const life = await lifecycle(row.ref);
  assert.equal(life.missingInformation, true); assert.equal(life.decision, "pending");
  const notes = await H.adminHiringNotes.run({ body: { ref: row.ref }, session: SUPER });
  assert.equal(notes.notes.length, 2); assert.equal(notes.notes[0].origin, "import");
  assert.equal(notes.notes[0].body, "Status in the sheet: Incomplete");
  assert.equal(notes.notes[1].body, "Marked incomplete in the sheet.");
  assert.equal((await sql`SELECT count(*)::int AS n FROM mail_outbox WHERE kind='hir_transition'`)[0].n, 0);
  const again = await H.adminHiringImportApply.run({ body: { cycleId: cycle, csv, sendTransition: false }, session: SUPER });
  assert.equal(again.imported, 0); assert.equal(again.skipped, 3); assert.equal(again.refused, 1);
});

await test("import: the transition email queues only when the box is ticked", async () => {
  const csv = csvOf([HEAD, sheetRow({ email: "imp-e@example.org", name: "Moved Over", elig: "Yes", status: "Interview" })]);
  const ap = await H.adminHiringImportApply.run({ body: { cycleId: cycle, csv, sendTransition: true }, session: SUPER });
  assert.equal(ap.ok, true, JSON.stringify(ap)); assert.equal(ap.imported, 1); assert.equal(ap.emailed, 1);
  const row = (await sql`SELECT * FROM public_form_submissions WHERE answers->>'email'='imp-e@example.org'`)[0];
  const mail = (await sql`SELECT * FROM mail_outbox WHERE ref_hiring=${row.ref} AND kind='hir_transition'`)[0];
  assert.ok(mail); assert.equal(mail.state, "approved"); assert.match(mail.subject, /moved to Connect/);
  const life = await lifecycle(row.ref);
  assert.equal(life.mail.some((m) => m.kind === "hir_transition"), true);
  const again = await H.adminHiringImportApply.run({ body: { cycleId: cycle, csv, sendTransition: true }, session: SUPER });
  assert.equal(again.emailed, 0);
});

await test("volunteer award: level required, offer mail carries it, the invite locks to it, a level change re-offers", async () => {
  await app("suite-import-vol", { name: "Volunteer Bound", email: "vol@example.org" });
  const ref = "suite-import-vol";
  assert.equal((await H.adminHiringDecisionPreview.run({ body: { ref, decision: "volunteer" }, session: SUPER })).ok, false);
  assert.equal((await H.adminHiringDecisionPreview.run({ body: { ref, decision: "volunteer", awardLevel: "Wizard" }, session: SUPER })).ok, false);
  const p = (await H.adminHiringDecisionPreview.run({ body: { ref, decision: "volunteer", awardLevel: "Peer Facilitator" }, session: SUPER })).preview;
  assert.ok(p); assert.match(p.text, /Peer Facilitator/);
  const life0 = await lifecycle(ref);
  const done = await H.adminSetHiringDecision.run({ body: { ref, decision: "volunteer", awardLevel: "Peer Facilitator", expectedRevision: life0.revision, previewKey: p.previewKey, confirm: "volunteer" }, session: SUPER });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(done.lifecycle.decision, "volunteer"); assert.equal(done.lifecycle.awardLevel, "Peer Facilitator");
  const mail = (await sql`SELECT * FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_volunteer'`)[0];
  assert.ok(mail); assert.equal(mail.meta.awardLevel, "Peer Facilitator");
  const assign = (await H.adminHiringTrainingPreview.run({ body: { ref, eventId: event.id }, session: SUPER })).preview;
  const life1 = await lifecycle(ref);
  assert.equal((await H.adminAssignHiringTraining.run({ body: { ref, eventId: event.id, expectedRevision: life1.revision, previewKey: assign.previewKey, confirm: "training" }, session: SUPER })).ok, true);
  const p2 = (await H.adminHiringDecisionPreview.run({ body: { ref, decision: "volunteer", awardLevel: "Coordinator" }, session: SUPER })).preview;
  const life2 = await lifecycle(ref);
  const changed = await H.adminSetHiringDecision.run({ body: { ref, decision: "volunteer", awardLevel: "Coordinator", expectedRevision: life2.revision, previewKey: p2.previewKey, confirm: "volunteer" }, session: SUPER });
  assert.equal(changed.ok, true, JSON.stringify(changed)); assert.equal(changed.lifecycle.awardLevel, "Coordinator");
  const offers = await sql`SELECT state, meta FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_volunteer' ORDER BY created_at`;
  assert.equal(offers.length, 2); assert.equal(offers[1].meta.awardLevel, "Coordinator");
  await hiringClaimable(30);
  assert.equal((await sql`SELECT state FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_volunteer' ORDER BY created_at`)[0].state, "removed");
  const invite = await I.adminInviteCreate.run({ body: { username: "vol@example.org", tier: "member", how: "link", application: ref, as: "Staff", fields: {} }, session: SUPER });
  assert.equal(invite.ok, true, JSON.stringify(invite));
  const inv = (await sql`SELECT payload FROM account_invites ORDER BY created_at DESC LIMIT 1`)[0];
  const payload = typeof inv.payload === "string" ? JSON.parse(inv.payload) : inv.payload;
  const flat = JSON.stringify(payload);
  assert.match(flat, /Volunteer/); assert.match(flat, /Coordinator/);
});

await test("compare: the cycle side by side, with stage, decision and counts", async () => {
  const r = await H.adminHiringCompare.run({ body: { cycleId: cycle }, session: SUPER });
  assert.equal(r.ok, true, JSON.stringify(r));
  const byMail = Object.fromEntries(r.rows.map((a) => [a.email, a]));
  assert.equal(byMail["imp-b@example.org"].stage, "applied");
  assert.equal(byMail["imp-b@example.org"].missingInformation, true);
  assert.equal(byMail["imp-b@example.org"].decision, "pending");
  assert.equal(byMail["vol@example.org"].decision, "volunteer");
  assert.equal(byMail["vol@example.org"].awardLevel, "Coordinator");
  assert.deepEqual(byMail["imp-b@example.org"].files, { declared: 0, arrived: 0 });
  assert.ok(r.columns.some((c) => c.id === "directorate_rank"));
  assert.equal((await H.adminHiringCompare.run({ body: { cycleId: cycle }, session: PLAIN })).ok, false);
});

await test("roster table: grouped columns, the payroll numbers held back, onboarding columns, registry rules on save", async () => {
  await sql`INSERT INTO people(username,name,tier,active,must_change,profile) VALUES('roster@example.org','Roster Person','director',TRUE,FALSE,${JSON.stringify({ directorate: "Operations", roleLevel: "Director", wiscard: "1234567890123456", payrollSlot: "123456", workdayId: "W-1", phone: "555-0100" })}::jsonb)`;
  await sql`INSERT INTO public_form_submissions(ref,form,form_title,columns,answers,files,received_at) VALUES('suite-ob-1','onboarding','Onboarding','[]'::jsonb,${JSON.stringify({ email: "roster@example.org" })}::jsonb,'[]'::jsonb,'2026-09-01T12:00:00Z')`;
  const exec = await PE.adminRosterTable.run({ body: {}, session: EXEC });
  assert.equal(exec.ok, true, JSON.stringify(exec));
  assert.equal(exec.columns.length, 19);
  assert.deepEqual(exec.columns.filter((c) => c.confidential).map((c) => c.key), ["payrollSlot", "workdayId", "wiscard"]);
  const mine = exec.rows.filter((x) => x.username === "roster@example.org")[0];
  assert.equal(mine.values.wiscard, null); assert.equal(mine.values.payrollSlot, null); assert.equal(mine.values.workdayId, null);
  assert.equal(mine.values.obComplete, "Yes"); assert.equal(String(mine.values.obTimestamp).slice(0, 10), "2026-09-01");
  assert.equal(mine.values.directorate, "Operations");
  const top = await PE.adminRosterTable.run({ body: {}, session: SUPER });
  const mineTop = top.rows.filter((x) => x.username === "roster@example.org")[0];
  assert.equal(mineTop.values.wiscard, "1234567890123456");
  assert.equal((await PE.adminSavePerson.run({ body: { username: "roster@example.org", fields: { roleLevel: "Wizard" } }, session: SUPER })).ok, false);
  const saved = await PE.adminSavePerson.run({ body: { username: "roster@example.org", fields: { phone: "555-0199" } }, session: SUPER });
  assert.equal(saved.ok, true, JSON.stringify(saved));
  const after = await PE.adminRosterTable.run({ body: {}, session: SUPER });
  assert.equal(after.rows.filter((x) => x.username === "roster@example.org")[0].values.phone, "555-0199");
  assert.equal(network, 0);
});

await test("the three ID numbers: held back on save, export and the one-person read below the top tier", async () => {
  /* roster@example.org was seeded by the roster-table test above carrying all three
     numbers: wiscard 1234567890123456, payrollSlot 123456, workdayId W-1. */
  const attempt = await PE.adminSavePerson.run({ body: { username: "roster@example.org", fields: { wiscard: "9999888877776666", payrollSlot: "654321", workdayId: "W-2" } }, session: EXEC });
  assert.equal(attempt.ok, true, JSON.stringify(attempt));
  assert.deepEqual([...(attempt.ignored || [])].sort(), ["Payroll slot", "Wiscard number", "Workday ID"]);
  const top = await PE.adminRosterTable.run({ body: {}, session: SUPER });
  const mineTop = top.rows.filter((x) => x.username === "roster@example.org")[0];
  assert.equal(mineTop.values.wiscard, "1234567890123456");
  assert.equal(mineTop.values.payrollSlot, "123456");
  assert.equal(mineTop.values.workdayId, "W-1");

  const execExport = await PE.adminRosterExport.run({ body: {}, session: EXEC });
  assert.equal(execExport.ok, true, JSON.stringify(execExport));
  const exRow = execExport.rows.filter((x) => x.username === "roster@example.org")[0];
  assert.equal(exRow.wiscard, ""); assert.equal(exRow.payrollSlot, ""); assert.equal(exRow.workdayId, "");
  assert.equal(exRow.phone, "555-0199");
  const topExport = await PE.adminRosterExport.run({ body: {}, session: SUPER });
  const topRow = topExport.rows.filter((x) => x.username === "roster@example.org")[0];
  assert.equal(topRow.wiscard, "1234567890123456"); assert.equal(topRow.payrollSlot, "123456"); assert.equal(topRow.workdayId, "W-1");

  const execPerson = await PE.adminPerson.run({ body: { username: "roster@example.org" }, session: EXEC });
  assert.equal(execPerson.ok, true, JSON.stringify(execPerson));
  assert.equal(execPerson.person.profile.wiscard, "");
  assert.equal(execPerson.person.profile.payrollSlot, "");
  assert.equal(execPerson.person.profile.workdayId, "");
  assert.equal(execPerson.person.profile.phone, "555-0199");
  const topPerson = await PE.adminPerson.run({ body: { username: "roster@example.org" }, session: SUPER });
  assert.equal(topPerson.person.profile.wiscard, "1234567890123456");
  assert.equal(topPerson.person.profile.payrollSlot, "123456");
  assert.equal(topPerson.person.profile.workdayId, "W-1");

  const saved = await PE.adminSavePerson.run({ body: { username: "roster@example.org", fields: { workdayId: "W-9" } }, session: SUPER });
  assert.equal(saved.ok, true, JSON.stringify(saved));
  const after = await PE.adminRosterTable.run({ body: {}, session: SUPER });
  assert.equal(after.rows.filter((x) => x.username === "roster@example.org")[0].values.workdayId, "W-9");
  assert.equal(network, 0);
});
