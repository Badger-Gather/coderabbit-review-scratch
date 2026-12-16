import test from "node:test";
import assert from "node:assert/strict";
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
process.env.MAIL_TRANSPORT_KEY = "fictional-applicant-key-never-for-live";
let network = 0;
globalThis.fetch = async () => { network++; throw new Error("Network forbidden in Hiring applicant tests"); };
const { sql, trackWrites, writesSeen } = await import("../netlify/lib/db.mjs");
const { kvSet } = await import("../netlify/lib/store.mjs");
const { hiringRoutes: H, ensureHiringReceipt, hiringClaimable } = await import("../netlify/actions/hiring.mjs");
const { publicSiteRoutes: P } = await import("../netlify/actions/publicsite.mjs");
const { HIRING_SETTINGS_DEFAULTS, hiringStage } = await import("../netlify/lib/hiring-lifecycle.mjs");
const SUPER = { u: "owner@example.org", t: "super", a: true };
const MEMBER = "member@example.org";
let cycle, settingsVersion;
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
const now = Date.now();
const evA = relEvent("applicant-training-a", "Fictional Training A", now + 7 * DAY);
const evB = relEvent("applicant-training-b", "Fictional Training B", now + 9 * DAY);
const evP2 = relEvent("applicant-training-past2", "Fictional Training Past Two", now - 2 * DAY);
const evP5 = relEvent("applicant-training-past5", "Fictional Training Past Five", now - 5 * DAY);
const evRecent = relEvent("applicant-training-recent", "Fictional Training Recent", now - 20 * HOUR);
async function saveSettings() {
  const r = await H.adminSaveHiringSettings.run({ body: { cycleId: cycle, expectedVersion: settingsVersion, reason: "Fictional setup", settings: { ...HIRING_SETTINGS_DEFAULTS, actor: SUPER.u, enabled: true, trainingEventId: evA.id, reminderHours: 24 } }, session: SUPER });
  assert.equal(r.ok, true, JSON.stringify(r)); settingsVersion = r.settings.version; return r;
}
async function apply(ref) {
  await sql`INSERT INTO public_form_submissions(ref,form,form_title,columns,answers,files,received_at)
    VALUES(${ref},'staff-application','Fictional Application',${JSON.stringify([{ id: "name", label: "Name" }, { id: "email", label: "Email" }])}::jsonb,
    ${JSON.stringify({ name: "Synthetic Applicant", email: ref + "@example.org" })}::jsonb,'[]'::jsonb,${new Date().toISOString()})`;
}
async function cookieFor(ref) {
  const r = await ensureHiringReceipt(ref); assert.equal(r.queued, 1, JSON.stringify(r));
  const row = (await sql`SELECT body FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_receipt'`)[0];
  const token = row.body.match(/#t=([A-Za-z0-9_-]{43})/)[1];
  let cookie = "";
  const out = await H.applicantHiringRedeem.run({ body: { token }, setCookie: c => { cookie = c; } });
  assert.equal(out.ok, true, JSON.stringify(out));
  return cookie;
}
const reqFor = cookie => new Request("https://home.badgersupports.org/api", { headers: { cookie } });
async function progress(cookie) {
  const r = await H.applicantHiringProgress.run({ req: reqFor(cookie) });
  assert.equal(r.ok, true, JSON.stringify(r)); return r.application;
}
async function lifecycle(ref) {
  const r = await H.adminHiringLifecycle.run({ body: { ref }, session: SUPER });
  assert.equal(r.ok, true, JSON.stringify(r)); return r.lifecycle;
}
async function decide(ref) {
  const p = (await H.adminHiringDecisionPreview.run({ body: { ref, decision: "accepted" }, session: SUPER })).preview;
  const r = await H.adminSetHiringDecision.run({ body: { ref, decision: "accepted", expectedRevision: p.revision, previewKey: p.previewKey, confirm: "accepted" }, session: SUPER });
  assert.equal(r.ok, true, JSON.stringify(r));
}
async function assign(ref, eventId) {
  const life = await lifecycle(ref);
  const v = (await H.adminHiringTrainingPreview.run({ body: { ref, eventId }, session: SUPER })).preview;
  const r = await H.adminAssignHiringTraining.run({ body: { ref, eventId, expectedRevision: life.revision, previewKey: v.previewKey, confirm: "training" }, session: SUPER });
  assert.equal(r.ok, true, JSON.stringify(r));
}
async function attend(ref, eventId) {
  const life = await lifecycle(ref);
  const r = await H.adminHiringAttendance.run({ body: { ref, eventId, expectedRevision: life.revision, completed: true }, session: SUPER });
  assert.equal(r.ok, true, JSON.stringify(r));
}
const missedRows = ref => sql`SELECT id,state,meta FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_missed_remind' ORDER BY created_at`;

await test("the stage twin reads the evidence the way Stage 1 settled it", async () => {
  assert.equal(hiringStage({ decision: "pending", submissionStatus: "new" }), "applied");
  assert.equal(hiringStage({ decision: "pending", submissionStatus: "reviewing" }), "review");
  assert.equal(hiringStage({ decision: "rejected", submissionStatus: "reviewing", accountUsername: "x", trainingCompleted: true }), "rejected");
  assert.equal(hiringStage({ decision: "accepted" }), "decided");
  assert.equal(hiringStage({ decision: "accepted", openInvite: true }), "invited");
  /* The crossing rule: training completed with no account bound does NOT read as onboarded. */
  assert.equal(hiringStage({ decision: "accepted", trainingCompleted: true }), "decided");
  assert.equal(hiringStage({ decision: "accepted", trainingCompleted: true, openInvite: true }), "invited");
  assert.equal(hiringStage({ decision: "accepted", accountUsername: "x" }), "account");
  assert.equal(hiringStage({ decision: "accepted", accountUsername: "x", ownTraining: true }), "training");
  assert.equal(hiringStage({ decision: "accepted", accountUsername: "x", trainingCompleted: true }), "onboarded");
  assert.equal(hiringStage({ decision: "accepted", accountUsername: "x", ownTraining: true, trainingCompleted: true }), "onboarded");
});

await test("fixture: cycle, settings and sessions exist", async () => {
  await sql`INSERT INTO people(username,name,tier,active,must_change,profile) VALUES(${SUPER.u},'Synthetic Person','super',TRUE,FALSE,'{}'::jsonb),(${MEMBER},'Synthetic Member','member',TRUE,FALSE,'{}'::jsonb)`;
  await kvSet("email_owner_accounts", [SUPER.u]);
  await kvSet("mail_transport", { account: "directors@badgersupports.org", version: 2, lastCheckAt: new Date().toISOString() });
  for (const e of [evA, evB, evP2, evP5, evRecent]) await sql`INSERT INTO events(id,data) VALUES(${e.id},${JSON.stringify(e)}::jsonb)`;
  const created = await P.adminSaveHiringCycle.run({ body: { label: "Synthetic Cycle", reason: "Fictional test", expectedVersion: 0 }, session: SUPER });
  cycle = created.saved;
  await P.adminActivateHiringCycle.run({ body: { cycleId: cycle, forms: ["staff-application", "volunteer-application", "recommendation-letter"], reason: "Fictional test", expectedVersion: created.version }, session: SUPER });
  settingsVersion = 0;
  const configured = await saveSettings(); assert.equal(configured.sender.canAutoSend, true);
});

await test("the status page stage follows the evidence, and reading it writes nothing", async () => {
  const ref = "suite-applicant-stage";
  await apply(ref);
  const cookie = await cookieFor(ref);
  let writes;
  const first = await trackWrites(async () => { const out = await progress(cookie); writes = writesSeen(); return out; });
  assert.equal(writes, 0);
  assert.equal(first.stage, "applied");
  await sql`UPDATE public_form_submissions SET status='seen' WHERE ref=${ref}`;
  assert.equal((await progress(cookie)).stage, "review");
  await decide(ref);
  let page = await progress(cookie);
  assert.equal(page.stage, "decided");
  assert.equal(page.training[0].eventId, evA.id);
  assert.equal("trainingChoices" in page, false, "one session per cycle: the page is offered no choice");
  await sql`INSERT INTO account_invites(id,username,token_hash,created_by,expires_at,source_ref,state)
    VALUES('inv-applicant-stage','pending-applicant','x',${SUPER.u},NOW()+interval '7 days',${ref},'sent')`;
  assert.equal((await progress(cookie)).stage, "invited");
  const life = await lifecycle(ref);
  const bound = await H.adminBindHiringAccount.run({ body: { ref, username: MEMBER, expectedRevision: life.revision, confirm: "bind-account" }, session: SUPER });
  assert.equal(bound.ok, true, JSON.stringify(bound));
  assert.equal((await progress(cookie)).stage, "account");
  await assign(ref, evB.id);
  assert.equal((await progress(cookie)).stage, "training");
  await attend(ref, evB.id);
  page = await progress(cookie);
  assert.equal(page.stage, "onboarded");
  assert.equal(page.checklist.trainingComplete, true);
});

await test("missed-session reminders queue once per mark, only while the step is unfinished", async () => {
  const m1 = "suite-applicant-missed-1", m2 = "suite-applicant-missed-2", m3 = "suite-applicant-missed-3", m4 = "suite-applicant-missed-4";
  for (const ref of [m1, m2, m3, m4]) { await apply(ref); await decide(ref); }
  await assign(m1, evP2.id); await assign(m2, evP5.id); await assign(m3, evP2.id); await assign(m4, evRecent.id);
  await attend(m3, evP2.id);
  const ids = await hiringClaimable(50);
  const one = await missedRows(m1);
  assert.equal(one.length, 1, JSON.stringify(one));
  assert.equal(one[0].meta.missed, 1);
  assert.equal(one[0].state, "approved");
  assert.ok(ids.includes(one[0].id), "the queued reminder passes its claim check in the same beat");
  const two = await missedRows(m2);
  assert.equal(two.length, 1, JSON.stringify(two));
  assert.equal(two[0].meta.missed, 4, "five days past queues the day-4 mark only, not both late");
  assert.equal((await missedRows(m3)).length, 0, "attendance recorded: no reminder");
  assert.equal((await missedRows(m4)).length, 0, "twenty hours past: the first mark is not due");
  await hiringClaimable(50);
  assert.equal((await missedRows(m1)).length, 1, "a second sweep queues no duplicate");
  assert.equal((await missedRows(m2)).length, 1);
  /* The session is rescheduled into the future: the queued reminder is pulled unsent. */
  const moved = { ...evP2, ...chicagoParts(Date.now() + 3 * DAY), end: chicagoParts(Date.now() + 3 * DAY + HOUR).start };
  await sql`UPDATE events SET data=${JSON.stringify(moved)}::jsonb WHERE id=${evP2.id}`;
  await hiringClaimable(50);
  const pulled = await missedRows(m1);
  assert.equal(pulled.length, 1);
  assert.equal(pulled[0].state, "removed");
  assert.equal(network, 0);
});
