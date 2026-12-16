/* Onboarding (3 December 2026): everyone who has joined and is not fully set
 * up yet, in one list.
 *
 * Two halves, in the hiring pipeline suite's style. The first proves the
 * stage rule itself — joiningStage in netlify/lib/joining.mjs — over every
 * evidence combination that decides a stage, including the crossings: an
 * earlier unfinished step is the stage, however far the later evidence runs
 * (training done counts for nothing before the first sign-in).
 *
 * The second drives adminOnboarding against a fresh local database and
 * proves the stages come out of real rows — a decision in
 * hiring_application_state, open invitations in account_invites, sign-ins,
 * acceptances, the must_change flag, this year's onboarding form filings and
 * RRR completions — that the next steps name the actions
 * that already exist, that invitation scoping is Pending Invites' own, and
 * that the read writes nothing at all. */
import test from "node:test";
import assert from "node:assert/strict";
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;

const { JOINING_STAGES, joiningStage } = await import("../netlify/lib/joining.mjs");

test("the stage rule: before the account, the invitation is the gap", () => {
  assert.equal(joiningStage({ hasAccount: false, decision: "accepted" }), "accepted");
  assert.equal(joiningStage({ hasAccount: false, decision: "volunteer" }), "accepted");
  assert.equal(joiningStage({ hasAccount: false, decision: "accepted", openInvite: true }), "invited");
  assert.equal(joiningStage({ hasAccount: false, openInvite: true }), "invited");
});

test("the stage rule: an earlier gate is the stage, whatever later evidence says", () => {
  const full = { hasAccount: true, signedIn: true, noticeAccepted: true, setupFinished: true,
    formFiled: true, rrrDone: true, sessionAttended: true, connectTrainingDone: true };
  assert.equal(joiningStage(full), "onboarded");
  assert.equal(joiningStage({ ...full, signedIn: false }), "account");
  assert.equal(joiningStage({ ...full, noticeAccepted: false }), "signin");
  assert.equal(joiningStage({ ...full, setupFinished: false }), "notice");
  assert.equal(joiningStage({ ...full, formFiled: false }), "form");
  assert.equal(joiningStage({ ...full, rrrDone: false }), "rrr");
  assert.equal(joiningStage({ ...full, sessionAttended: false }), "session");
  assert.equal(joiningStage({ ...full, connectTrainingDone: false }), "training");
  /* The form runs before training in the real process, so a missing filing is
     the stage even when every training fact behind it is already done. */
  assert.equal(joiningStage({ ...full, formFiled: false, rrrDone: true }), "form");
});

test("the stage order is the path", () => {
  assert.deepEqual(JOINING_STAGES, ["accepted", "invited", "account", "signin", "notice", "form", "rrr", "session", "training"]);
});

/* ---------------- the read itself, against a fresh database ---------------- */

const { sql, trackWrites, writesSeen } = await import("../netlify/lib/db.mjs");
const { joiningRoutes: J } = await import("../netlify/actions/joining.mjs");
const { publicSiteRoutes: P } = await import("../netlify/actions/publicsite.mjs");
const { HIRING_SETTINGS_DEFAULTS } = await import("../netlify/lib/hiring-lifecycle.mjs");
const { currentNoticeVersion, NOTICE_DOC_ID } = await import("../netlify/lib/notice.mjs");
const { currentOnboardingForm } = await import("../netlify/lib/onboarding.mjs");
const refs = {};

const SUPER = { u: "owner@example.org", t: "super", a: true };
const EXEC = { u: "executive@example.org", t: "director", a: true };
let cycle, noticeVersion;

async function person(username, { tier = "member", active = true, mustChange = true, signin = false, notice = false } = {}) {
  await sql`INSERT INTO people(username,name,tier,active,must_change,profile)
    VALUES(${username},'Synthetic Person',${tier},${active},${mustChange},'{}'::jsonb)`;
  if (signin) await sql`INSERT INTO signins(ts,username,ok) VALUES(NOW(),${username},TRUE)`;
  if (notice) await sql`INSERT INTO acceptances(username,doc_id,version,text_sha256,assent_method) VALUES(${username},${NOTICE_DOC_ID},${noticeVersion},${"0".repeat(64)},'test')`;
}

let seq = 0;
async function application({ decision = null, account = "", ownEvent = null, invite = null, attendedEvent = null } = {}) {
  const ref = "suite-joining-" + String(++seq).padStart(4, "0");
  await sql`INSERT INTO public_form_submissions(ref,form,form_title,columns,answers,files,received_at,status,cycle_id)
    VALUES(${ref},'staff-application','Fictional Application','[]'::jsonb,${JSON.stringify({ name: "Applicant " + seq, email: ref + "@example.org" })}::jsonb,'[]'::jsonb,NOW(),'seen',${cycle})`;
  if (decision || account || ownEvent)
    await sql`INSERT INTO hiring_application_state(ref,decision,account_username,training_event_id) VALUES(${ref},${decision || "pending"},${account || null},${ownEvent})`;
  if (invite)
    await sql`INSERT INTO account_invites(id,source_ref,state,username,tier,created_by,links,token_hash,expires_at)
      VALUES(${"inv-" + ref.slice(-12)},${ref},${invite},${ref + "@example.org"},'member',${SUPER.u},1,${"tok-" + ref},NOW() + INTERVAL '30 days')`;
  if (attendedEvent)
    await sql`INSERT INTO hiring_training_attendance(ref,event_id,completed,confirmed_by) VALUES(${ref},${attendedEvent},TRUE,${SUPER.u})`;
  return ref;
}

async function seed() {
  /* The notice read seeds the current document on its first call anywhere;
     warm it here so the tracked read below is measured on the read alone. */
  noticeVersion = await currentNoticeVersion();
  await sql`INSERT INTO events(id,data) VALUES('training-one',${JSON.stringify({ id: "training-one", name: "Fictional Training One", date: "2030-02-01", start: "18:00", end: "19:00", status: "published" })}::jsonb),
    ('training-two',${JSON.stringify({ id: "training-two", name: "Fictional Training Two", date: "2030-02-08", start: "18:00", end: "19:00", status: "published" })}::jsonb)`;
  const created = await P.adminSaveHiringCycle.run({ body: { label: "Synthetic Cycle", expectedVersion: 0 }, session: SUPER });
  assert.equal(created.ok, true, JSON.stringify(created));
  cycle = created.saved;
  await P.adminActivateHiringCycle.run({ body: { cycleId: cycle, forms: ["staff-application", "volunteer-application", "recommendation-letter"], expectedVersion: created.version }, session: SUPER });
  await sql`INSERT INTO hiring_lifecycle_settings(cycle_id,settings,version,enabled_since,updated_by)
    VALUES(${cycle},${JSON.stringify({ ...HIRING_SETTINGS_DEFAULTS, enabled: true, actor: SUPER.u, trainingEventId: "training-one" })}::jsonb,1,NOW(),${SUPER.u})`;

  await person("newbie@example.org");
  await person("signedin@example.org", { signin: true });
  await person("noticeok@example.org", { signin: true, notice: true });
  await person("setupdone@example.org", { mustChange: false, signin: true, notice: true });
  await person("filed@example.org", { mustChange: false, signin: true, notice: true });
  await person("bound-training@example.org", { mustChange: false, signin: true, notice: true });
  await person("bound-assign@example.org", { mustChange: false, signin: true, notice: true });
  await person("bound-done@example.org", { mustChange: false, signin: true, notice: true });
  await person("inactive@example.org", { active: false });
  await person("boss@example.org", { tier: "super", mustChange: false, signin: true, notice: true });

  await application({ decision: "accepted" });                                                     // accepted
  await application({ decision: "accepted", invite: "sent" });                                     // invited
  await application({ decision: "accepted", account: "bound-training@example.org", ownEvent: "training-two" });
  await application({ decision: "accepted", account: "bound-assign@example.org" });
  await application({ decision: "accepted", account: "bound-done@example.org", attendedEvent: "training-one" });

  await sql`INSERT INTO account_invites(id,username,name,tier,state,how,created_by,links,token_hash,expires_at)
    VALUES('inv-solo-sent','solo@example.org','Solo Joiner','member','sent','email',${SUPER.u},1,'tok-solo',NOW() + INTERVAL '30 days'),
           ('inv-solo-held','heldjoiner@example.org','Held Joiner','director','held','email',${SUPER.u},1,'tok-held',NOW() + INTERVAL '30 days'),
           ('inv-dir-own','dirjoiner@example.org','Director Joiner','director','sent','email',${EXEC.u},1,'tok-dir',NOW() + INTERVAL '30 days')`;

  /* A webadmin account is a super-tier account: never listed. */
  await person("webadmin@example.org", { tier: "webadmin" });
  /* An accepted applicant bound to an account that has been switched off:
     the binding's foreign key keeps a vanished account from existing, but
     an inactive one can stand — and the gap is the stage, not nowhere. */
  await person("ghost@example.org", { mustChange: false, signin: true, notice: true });
  await sql`INSERT INTO public_form_submissions(ref,form,form_title,columns,answers,files,received_at,status,cycle_id)
    VALUES('suite-joining-ghost','staff-application','Fictional Application','[]'::jsonb,${JSON.stringify({ name: "Ghost Applicant", email: "ghost@example.org" })}::jsonb,'[]'::jsonb,NOW(),'seen',${cycle})`;
  await sql`INSERT INTO hiring_application_state(ref,decision,account_username) VALUES('suite-joining-ghost','accepted','ghost@example.org')`;
  refs.ghost = "suite-joining-ghost";
  await sql`UPDATE people SET active = FALSE WHERE username = 'ghost@example.org'`;
  /* An accepted applicant whose address already has an account: listed at
     the accepted stage, but the invitation step is not offered — the
     account is the next step's business, and it stands as its own row. */
  await person("taken@example.org");
  await sql`INSERT INTO public_form_submissions(ref,form,form_title,columns,answers,files,received_at,status,cycle_id)
    VALUES('suite-joining-taken','staff-application','Fictional Application','[]'::jsonb,${JSON.stringify({ name: "Taken Applicant", email: "taken@example.org" })}::jsonb,'[]'::jsonb,NOW(),'seen',${cycle})`;
  await sql`INSERT INTO hiring_application_state(ref,decision) VALUES('suite-joining-taken','accepted')`;

  /* A second cycle that requires the Leadership Onboarding form. Training
     done is not onboarded while the form is outstanding (lifecycle()'s own
     reading); a filed form finishes the path. */
  const stateRow = await sql`SELECT version FROM hiring_cycle_state WHERE id = TRUE`;
  const created2 = await P.adminSaveHiringCycle.run({ body: { label: "Synthetic Form Cycle", expectedVersion: stateRow[0].version }, session: SUPER });
  assert.equal(created2.ok, true, JSON.stringify(created2));
  const cycle2 = created2.saved;
  await P.adminActivateHiringCycle.run({ body: { cycleId: cycle2, forms: ["staff-application"], expectedVersion: created2.version }, session: SUPER });
  await sql`INSERT INTO hiring_lifecycle_settings(cycle_id,settings,version,enabled_since,updated_by)
    VALUES(${cycle2},${JSON.stringify({ ...HIRING_SETTINGS_DEFAULTS, enabled: true, actor: SUPER.u, trainingEventId: "training-one", onboardingRequired: true })}::jsonb,1,NOW(),${SUPER.u})`;
  await person("bound-formless@example.org", { mustChange: false, signin: true, notice: true });
  await person("bound-form@example.org", { mustChange: false, signin: true, notice: true });
  await application({ decision: "accepted", account: "bound-formless@example.org", attendedEvent: "training-one" });
  await application({ decision: "accepted", account: "bound-form@example.org", attendedEvent: "training-one" });
  const form = await currentOnboardingForm();
  await sql`INSERT INTO onboarding_responses(username,year,form_version,complete) VALUES('bound-form@example.org',${form.year},1,TRUE)`;
  /* The new stages' evidence, seeded as rows the way the doors write them:
     a complete form filing for this year, and an RRR completion for this
     program year. bound-done and bound-form stop at the RRR stage (form
     filed, no completion); bound-training and bound-assign carry both, so
     their gap is the session itself; filed@example.org is not an applicant,
     so no session applies and their gap is Connect's own training. */
  for (const u of ["bound-training@example.org", "bound-assign@example.org", "bound-done@example.org", "filed@example.org"])
    await sql`INSERT INTO onboarding_responses(username,year,form_version,complete) VALUES(${u},${form.year},1,TRUE)`;
  for (const u of ["bound-training@example.org", "bound-assign@example.org", "filed@example.org"])
    await sql`INSERT INTO rrr_completions(username,year,source,filed_by) VALUES(${u},${form.year},'spreadsheet',${SUPER.u})`;
}

test("the onboarding read: every stage from its evidence, and no writes", async () => {
  await seed();
  let r, writes;
  await trackWrites(async () => { r = await J.adminOnboarding.run({ body: {}, session: SUPER }); writes = writesSeen(); });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(writes, 0);
  assert.deepEqual(r.counts, { accepted: 3, invited: 4, account: 2, signin: 1, notice: 1, form: 2, rrr: 2, session: 2, training: 1 });
  assert.equal(r.total, 18);
  const byEmail = new Map(r.rows.map(x => [x.email, x]));
  assert.equal(byEmail.get("newbie@example.org").stage, "account");
  assert.equal(byEmail.get("signedin@example.org").stage, "signin");
  assert.equal(byEmail.get("noticeok@example.org").stage, "notice");
  assert.equal(byEmail.get("setupdone@example.org").stage, "form");
  assert.equal(byEmail.get("setupdone@example.org").step.kind, "open");
  assert.equal(byEmail.get("filed@example.org").stage, "training");
  assert.equal(byEmail.get("bound-training@example.org").stage, "session");
  assert.equal(byEmail.get("bound-training@example.org").step.kind, "open");
  assert.equal(byEmail.get("bound-training@example.org").training.name, "Fictional Training Two");
  assert.equal(byEmail.get("bound-assign@example.org").stage, "session");
  const assignStep = byEmail.get("bound-assign@example.org").step;
  assert.equal(assignStep.kind, "assign");
  assert.equal(assignStep.eventId, "training-one");
  assert.ok(/^suite-joining-\d+$/.test(assignStep.ref), "the assign step names the application it acts on");
  assert.equal(byEmail.get("bound-done@example.org").stage, "rrr");
  assert.equal(byEmail.has("inactive@example.org"), false);
  assert.equal(byEmail.has("boss@example.org"), false);
  assert.equal(byEmail.has("webadmin@example.org"), false);
  assert.equal(byEmail.get("bound-form@example.org").stage, "rrr");
  assert.equal(byEmail.get("bound-formless@example.org").stage, "form");
  const ghost = r.rows.find(x => x.ref === refs.ghost);
  assert.equal(ghost.stage, "accepted");
  assert.equal(ghost.step.kind, "open", "an account stands at the address, switched off — no invitation is offered");
  const takenApp = r.rows.find(x => x.ref === "suite-joining-taken");
  assert.equal(takenApp.stage, "accepted");
  assert.equal(takenApp.step.kind, "open");
  assert.equal(byEmail.get("taken@example.org").stage, "account");
  assert.equal(byEmail.get("dirjoiner@example.org").step.kind, "resend");
  const appRows = r.rows.filter(x => x.kind === "application");
  assert.equal(appRows.find(x => x.stage === "accepted").step.kind, "invite");
  assert.equal(appRows.find(x => x.stage === "invited").step.kind, "resend");
  assert.equal(byEmail.get("solo@example.org").stage, "invited");
  assert.equal(byEmail.get("solo@example.org").step.kind, "resend");
  assert.equal(byEmail.get("heldjoiner@example.org").step.kind, "resend");
  for (const row of r.rows) assert.ok(row.lastActionAt, "every row carries its last action: " + row.email);
});

test("the RRR doors: the member's screenshot, and the admin's spreadsheet", async () => {
  const { rrrRoutes: R } = await import("../netlify/actions/rrr.mjs");
  const { rrrYear } = await import("../netlify/lib/rrr.mjs");
  const year = await rrrYear();
  const MEMBER = { u: "noticeok@example.org", t: "member" };
  const shot = "data:image/png;base64," + Buffer.from("fictional screenshot bytes").toString("base64");
  const bad = await R.fileMyRrr.run({ body: { image: "not-an-image" }, session: MEMBER });
  assert.equal(bad.ok, false, "a filing that is not an image is refused");
  const filed = await R.fileMyRrr.run({ body: { image: shot }, session: MEMBER });
  assert.equal(filed.ok, true, JSON.stringify(filed));
  assert.equal(filed.done, true);
  const mine = await R.myRrr.run({ session: MEMBER });
  assert.equal(mine.done, true);
  assert.equal(mine.source, "screenshot");
  assert.equal(mine.year, year);
  /* The upload: one new match, one person already on record — whose own
     screenshot row the spreadsheet must not overwrite — and one address that
     matches nobody, reported back rather than dropped. */
  const up = await R.adminRrrUpload.run({ body: { emails: ["signedin@example.org", "noticeok@example.org", "nobody@example.org"] }, session: SUPER });
  assert.equal(up.ok, true, JSON.stringify(up));
  assert.deepEqual(up.recorded.map(x => x.username), ["signedin@example.org"]);
  assert.deepEqual(up.already.map(x => x.username), ["noticeok@example.org"]);
  assert.deepEqual(up.unmatched, ["nobody@example.org"]);
  const kept = await sql`SELECT source FROM rrr_completions WHERE username = 'noticeok@example.org' AND year = ${year}`;
  assert.equal(kept[0].source, "screenshot");
  const empty = await R.adminRrrUpload.run({ body: { emails: [] }, session: SUPER });
  assert.equal(empty.ok, false, "an upload with no addresses in it is refused in plain words");
  /* An address on the profile, not the account name, matches too — a Canvas
     roster does not always name the account's own address. */
  await sql`UPDATE people SET profile = '{"contactEmail":"setupdone.alias@example.org"}'::jsonb WHERE username = 'setupdone@example.org'`;
  const viaContact = await R.adminRrrUpload.run({ body: { emails: ["setupdone.alias@example.org"] }, session: SUPER });
  assert.equal(viaContact.ok, true, JSON.stringify(viaContact));
  assert.deepEqual(viaContact.recorded.map(x => x.username), ["setupdone@example.org"]);
  /* The other direction of the rule: a person's own screenshot replaces the
     row a spreadsheet made for them. */
  const ownShot = await R.fileMyRrr.run({ body: { image: shot }, session: { u: "signedin@example.org", t: "member" } });
  assert.equal(ownShot.ok, true, JSON.stringify(ownShot));
  const flipped = await sql`SELECT source FROM rrr_completions WHERE username = 'signedin@example.org' AND year = ${year}`;
  assert.equal(flipped[0].source, "screenshot");
  /* The two size stops: a screenshot past the ceiling, a roster past the cap. */
  const big = await R.fileMyRrr.run({ body: { image: "data:image/png;base64," + "A".repeat(800000) }, session: MEMBER });
  assert.equal(big.ok, false, "a screenshot past the ceiling is refused");
  const huge = await R.adminRrrUpload.run({ body: { emails: Array.from({ length: 2001 }, (_, i) => "p" + i + "@example.org") }, session: SUPER });
  assert.equal(huge.ok, false, "a roster past the cap is refused");
  /* An entry that is not an address is reported back, not dropped. */
  const junk = await R.adminRrrUpload.run({ body: { emails: ["not-an-address"] }, session: SUPER });
  assert.equal(junk.ok, true, JSON.stringify(junk));
  assert.deepEqual(junk.unmatched, ["not-an-address"]);
});

test("the onboarding read: invitation scoping is Pending Invites' own", async () => {
  const r = await J.adminOnboarding.run({ body: {}, session: EXEC });
  assert.equal(r.ok, true, JSON.stringify(r));
  const emails = r.rows.map(x => x.email);
  assert.ok(emails.includes("solo@example.org"), "a member-tier invitation is every director's to see");
  assert.ok(!emails.includes("heldjoiner@example.org"), "a held director-tier invitation made by someone else is not");
  assert.ok(emails.includes("newbie@example.org"), "people rows stand on the admin tier itself");
  const dirjoiner = r.rows.find(x => x.email === "dirjoiner@example.org");
  assert.ok(dirjoiner, "a director sees the invitation they made");
  assert.equal(dirjoiner.step.kind, "open", "but may not resend a director-tier invitation — adminInviteAct would refuse it");
});
