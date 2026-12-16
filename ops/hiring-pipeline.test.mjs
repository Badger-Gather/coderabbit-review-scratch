/* Stage 1 of the SPILL-to-Connect hiring plan (23 November 2026): the pipeline view.
 *
 * Two halves. The first proves the stage rule itself — hiringStage in
 * netlify/lib/hiring-lifecycle.mjs — over every evidence combination that decides a stage,
 * including the crossings the proposal names: the accepted applicant with no account and no
 * open invitation stands at `decided` (the gap, counted, not filed by hand), and training
 * completed with no account bound does NOT read as onboarded, because the account step is
 * the earlier gate and the gap must stay visible.
 *
 * The second half drives adminHiringPipeline against a fresh local database and proves the
 * stages come out of real rows — a decision in hiring_application_state, an open invitation
 * in account_invites, a bound account, attendance in hiring_training_attendance — that the
 * counts add up, that the read permission is the forms read permission, and that the read
 * writes nothing at all. */
import test from "node:test";
import assert from "node:assert/strict";
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;

const { hiringStage, HIRING_STAGE_ORDER, HIRING_SETTINGS_DEFAULTS } = await import("../netlify/lib/hiring-lifecycle.mjs");

test("the stage rule: pending answers are applied until somebody picks them up", () => {
  assert.equal(hiringStage({}), "applied");
  assert.equal(hiringStage({ decision: "pending", submissionStatus: "new" }), "applied");
  assert.equal(hiringStage({ decision: "pending", submissionStatus: "seen" }), "review");
  assert.equal(hiringStage({ decision: "pending", submissionStatus: "done" }), "review");
  assert.equal(hiringStage({ decision: "pending", submissionStatus: "archived" }), "review");
  /* An answer nobody has decided, however far its other evidence runs, is still in review:
     training and account evidence only count after an acceptance. */
  assert.equal(hiringStage({ decision: "pending", submissionStatus: "seen", accountUsername: "x@example.org", trainingCompleted: true }), "review");
});

test("the stage rule: rejection is the exit, whatever else the record holds", () => {
  assert.equal(hiringStage({ decision: "rejected", submissionStatus: "new" }), "rejected");
  assert.equal(hiringStage({ decision: "rejected", submissionStatus: "seen", accountUsername: "x@example.org", openInvite: true, ownTraining: true, trainingCompleted: true }), "rejected");
});

test("the stage rule: the account gap is a stage of its own", () => {
  assert.equal(hiringStage({ decision: "accepted" }), "decided");
  assert.equal(hiringStage({ decision: "accepted", openInvite: false }), "decided");
  assert.equal(hiringStage({ decision: "accepted", openInvite: true }), "invited");
  /* Training completed before the account exists: the attendance is real, but the account
     step is the earlier gate, so the applicant stands where the gap is — decided, or
     invited while an invitation is open — never onboarded. */
  assert.equal(hiringStage({ decision: "accepted", trainingCompleted: true }), "decided");
  assert.equal(hiringStage({ decision: "accepted", openInvite: true, trainingCompleted: true }), "invited");
});

test("the stage rule: a bound account walks training, then onboarded", () => {
  const bound = { decision: "accepted", accountUsername: "x@example.org" };
  assert.equal(hiringStage(bound), "account");
  assert.equal(hiringStage({ ...bound, openInvite: true }), "account");
  assert.equal(hiringStage({ ...bound, ownTraining: true }), "training");
  /* Attendance against the cycle's session, with no assignment of their own, still completes
     the path: the effective session is the one the lifecycle itself would name. */
  assert.equal(hiringStage({ ...bound, trainingCompleted: true }), "onboarded");
  assert.equal(hiringStage({ ...bound, ownTraining: true, trainingCompleted: true }), "onboarded");
});

test("the stage order is the path, with the exit last", () => {
  assert.deepEqual(HIRING_STAGE_ORDER, ["applied", "review", "decided", "invited", "account", "training", "onboarded", "rejected"]);
});

/* ---------------- the read itself, against a fresh database ---------------- */

const { sql, trackWrites, writesSeen } = await import("../netlify/lib/db.mjs");
const { hiringRoutes: H } = await import("../netlify/actions/hiring.mjs");
const { publicSiteRoutes: P } = await import("../netlify/actions/publicsite.mjs");

const SUPER = { u: "owner@example.org", t: "super", a: true };
const EXEC = { u: "executive@example.org", t: "director", a: true };
const MEMBER = { u: "member@example.org", t: "member", a: false };
let cycle;

async function seed() {
  for (const [session, profile] of [[SUPER, {}], [EXEC, { area: "Executive" }], [MEMBER, {}]])
    await sql`INSERT INTO people(username,name,tier,active,must_change,profile) VALUES(${session.u},'Synthetic Person',${session.t},TRUE,FALSE,${JSON.stringify(profile)}::jsonb)`;
  await sql`INSERT INTO people(username,name,tier,active,must_change,profile) VALUES('newmember@example.org','Synthetic Member','member',TRUE,FALSE,'{}'::jsonb)`;
  await sql`INSERT INTO events(id,data) VALUES('training-one',${JSON.stringify({ id: "training-one", name: "Fictional Training One", date: "2030-02-01", start: "18:00", end: "19:00", status: "published" })}::jsonb),
    ('training-two',${JSON.stringify({ id: "training-two", name: "Fictional Training Two", date: "2030-02-08", start: "18:00", end: "19:00", status: "published" })}::jsonb)`;
  /* The unassigned application is made before any cycle exists: the intake trigger
     (migration 042) files every new answer under the one open window for its form, so an
     answer with no cycle is only possible while no window is open. */
  refs.unassigned = await application({ inCycle: false });
  const created = await P.adminSaveHiringCycle.run({ body: { label: "Synthetic Cycle", expectedVersion: 0 }, session: SUPER });
  assert.equal(created.ok, true, JSON.stringify(created));
  cycle = created.saved;
  await P.adminActivateHiringCycle.run({ body: { cycleId: cycle, forms: ["staff-application", "volunteer-application", "recommendation-letter"], expectedVersion: created.version }, session: SUPER });
  await sql`INSERT INTO hiring_lifecycle_settings(cycle_id,settings,version,enabled_since,updated_by)
    VALUES(${cycle},${JSON.stringify({ ...HIRING_SETTINGS_DEFAULTS, enabled: true, actor: SUPER.u, trainingEventId: "training-one" })}::jsonb,1,NOW(),${SUPER.u})`;
}

let seq = 0;
async function application({ form = "staff-application", status = "new", inCycle = true, decision = null, account = "", ownEvent = null, invite = null, attendedEvent = null } = {}) {
  const ref = "suite-pipeline-" + String(++seq).padStart(4, "0");
  await sql`INSERT INTO public_form_submissions(ref,form,form_title,columns,answers,files,received_at,status,cycle_id)
    VALUES(${ref},${form},'Fictional Application','[]'::jsonb,${JSON.stringify({ name: "Applicant " + seq, email: ref + "@example.org" })}::jsonb,'[]'::jsonb,${new Date(Date.now() + seq * 1000).toISOString()},${status},${inCycle ? cycle : null})`;
  if (decision || account || ownEvent)
    await sql`INSERT INTO hiring_application_state(ref,decision,account_username,training_event_id) VALUES(${ref},${decision || "pending"},${account || null},${ownEvent})`;
  if (invite)
    await sql`INSERT INTO account_invites(id,source_ref,state,username,tier,created_by,links,token_hash,expires_at)
      VALUES(${"inv-" + ref.slice(-12)},${ref},${invite},${ref + "@example.org"}, 'member',${SUPER.u}, 1, ${"tok-" + ref}, NOW() + INTERVAL '30 days')`;
  if (attendedEvent)
    await sql`INSERT INTO hiring_training_attendance(ref,event_id,completed,confirmed_by) VALUES(${ref},${attendedEvent},TRUE,${SUPER.u})`;
  return ref;
}

const refs = {};
test("the pipeline read: every stage from its evidence, counts that add up, and no writes", async () => {
  await seed();
  refs.applied = await application({});
  refs.review = await application({ status: "seen" });
  refs.volunteer = await application({ form: "volunteer-application" });
  refs.decided = await application({ decision: "accepted" });
  refs.invited = await application({ decision: "accepted", invite: "sent" });
  refs.invitedHeld = await application({ decision: "accepted", invite: "held" });
  /* An invitation that finished without the binding landing: no account, nothing open. */
  refs.inviteFinishedUnbound = await application({ decision: "accepted", invite: "completed" });
  refs.account = await application({ decision: "accepted", account: "newmember@example.org" });
  refs.training = await application({ decision: "accepted", account: "newmember@example.org", ownEvent: "training-two" });
  refs.onboardedDefault = await application({ decision: "accepted", account: "newmember@example.org", attendedEvent: "training-one" });
  refs.onboardedOwn = await application({ decision: "accepted", account: "newmember@example.org", ownEvent: "training-two", attendedEvent: "training-two" });
  refs.trainedNoAccount = await application({ decision: "accepted", attendedEvent: "training-one" });
  refs.rejected = await application({ decision: "rejected", status: "seen" });
  await application({ form: "recommendation-letter" });

  let r, writes;
  await trackWrites(async () => { r = await H.adminHiringPipeline.run({ body: {}, session: SUPER }); writes = writesSeen(); });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(writes, 0);
  const stageOf = Object.fromEntries(r.applicants.map(a => [a.ref, a.stage]));
  assert.equal(stageOf[refs.applied], "applied");
  assert.equal(stageOf[refs.review], "review");
  assert.equal(stageOf[refs.volunteer], "applied");
  assert.equal(stageOf[refs.decided], "decided");
  assert.equal(stageOf[refs.invited], "invited");
  assert.equal(stageOf[refs.invitedHeld], "invited");
  assert.equal(stageOf[refs.inviteFinishedUnbound], "decided");
  assert.equal(stageOf[refs.account], "account");
  assert.equal(stageOf[refs.training], "training");
  assert.equal(stageOf[refs.onboardedDefault], "onboarded");
  assert.equal(stageOf[refs.onboardedOwn], "onboarded");
  assert.equal(stageOf[refs.trainedNoAccount], "decided");
  assert.equal(stageOf[refs.rejected], "rejected");
  assert.equal(stageOf[refs.unassigned], "applied");
  /* The unassigned answer really is unassigned — no cycle was open when it arrived. */
  assert.equal(r.applicants.filter(a => a.ref === refs.unassigned)[0].cycleId, "");
  /* The letter is not an application and never appears. */
  assert.equal(r.total, 14);
  assert.deepEqual(r.counts, { applied: 3, review: 1, decided: 3, invited: 2, account: 1, training: 1, onboarded: 2, rejected: 1 });
  assert.equal(Object.values(r.counts).reduce((a, b) => a + b, 0), r.total);
  /* The list walks the path: stages in pipeline order, oldest first inside a stage. */
  const order = r.applicants.map(a => HIRING_STAGE_ORDER.indexOf(a.stage));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  /* An Executive director reads the same pipeline; a member reads none of it. */
  const exec = await H.adminHiringPipeline.run({ body: {}, session: EXEC });
  assert.equal(exec.ok, true); assert.equal(exec.total, 14);
  const member = await H.adminHiringPipeline.run({ body: {}, session: MEMBER });
  assert.equal(member.ok, true); assert.equal(member.noAccess, true); assert.equal(member.total, 0);
});

test("the pipeline read: the row fields — email, the applicant's own session, and the last action", async () => {
  const r = await H.adminHiringPipeline.run({ body: {}, session: SUPER });
  assert.equal(r.ok, true, JSON.stringify(r));
  const byRef = Object.fromEntries(r.applicants.map(a => [a.ref, a]));
  /* The address on the answers comes through on every row. */
  for (const a of r.applicants) assert.equal(a.email, a.ref + "@example.org");
  /* The training-stage applicant carries their own session — the second one, not the
     cycle's default — with its date and start. */
  assert.deepEqual(byRef[refs.training].training, { name: "Fictional Training Two", date: "2030-02-08", start: "18:00" });
  /* Attendance against the cycle's default, with no assignment of their own, names no
     session: the row never shows the default as if it were theirs. */
  assert.equal(byRef[refs.onboardedDefault].training, null);
  /* Attendance completed against their own session: training is behind them, no session. */
  assert.equal(byRef[refs.onboardedOwn].training, null);
  /* Nobody else carries a session. */
  assert.equal(byRef[refs.applied].training, null);
  assert.equal(byRef[refs.decided].training, null);
  assert.equal(byRef[refs.rejected].training, null);
  /* The last action is present on every row and never before the application arrived —
     the arrival itself is one of its candidates. */
  for (const a of r.applicants) { assert.ok(a.lastActionAt, a.ref); assert.ok(a.lastActionAt >= a.receivedAt, a.ref); }
  /* And it is the LATEST evidence, not the arrival: move one application's own
     timestamps back and put its decision after them — the decision's time is the answer. */
  await sql`UPDATE public_form_submissions SET received_at = '2026-01-01T00:00:00Z', updated_at = '2026-01-01T00:00:00Z' WHERE ref = ${refs.decided}`;
  await sql`UPDATE hiring_application_state SET decided_at = '2026-02-02T00:00:00Z', updated_at = '2026-01-15T00:00:00Z' WHERE ref = ${refs.decided}`;
  const r2 = await H.adminHiringPipeline.run({ body: {}, session: SUPER });
  const moved = r2.applicants.filter(a => a.ref === refs.decided)[0];
  assert.equal(moved.receivedAt, "2026-01-01T00:00:00.000Z");
  assert.equal(moved.lastActionAt, "2026-02-02T00:00:00.000Z");
});

test("the pipeline read: the cycle filter narrows the list and the counts together", async () => {
  const all = await H.adminHiringPipeline.run({ body: { cycleId: cycle }, session: SUPER });
  assert.equal(all.total, 13);
  const un = await H.adminHiringPipeline.run({ body: { cycleId: "unassigned" }, session: SUPER });
  assert.equal(un.total, 1); assert.equal(un.applicants[0].ref, refs.unassigned);
  assert.deepEqual(un.counts, { applied: 1, review: 0, decided: 0, invited: 0, account: 0, training: 0, onboarded: 0, rejected: 0 });
  const bad = await H.adminHiringPipeline.run({ body: { cycleId: "not a cycle" }, session: SUPER });
  assert.equal(bad.ok, false);
});
