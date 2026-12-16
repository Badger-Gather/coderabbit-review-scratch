/* Form sync — the recency rule, the queue, and the switch.
 * Run:  BSI_LOCAL_DB=1 node --test ops/form-sync.test.mjs
 *
 * Fixtures are fictional people at example.edu addresses. The effects (account creation,
 * merge, invite) are stubs here: the suite tests the sync core's decisions, and the wiring
 * test at the end only checks that the actions module loads with the right doors. The
 * 10/10-vs-10/11 case is Nicholas's own example: a form answered 10/10 must not override
 * a Connect update made 10/11; a form answered 10/12 may propose, never silently apply. */
process.env.BSI_LOCAL_DB = "1";
process.env.FORM_SYNC_SERVICE_KEYS = JSON.stringify({ t1: { secret: "test-secret-test-secret-test-secret-42" } });

import { test, before } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const { sql } = await import("../netlify/lib/db.mjs");
const core = await import("../netlify/lib/formsync.mjs");
const { verifyFormSyncCall } = await import("../netlify/lib/form-sync-service.mjs");
const { formSyncRoutes } = await import("../netlify/actions/formsync.mjs");
/* The form sync is off in the shipped code (netlify/lib/sync-off.mjs, his ruling of
 * 10 December 2026); this suite proves the sync's working path, so the switch is
 * lifted for it here. The off state itself is proved in ops/suite_quiet.mjs §11. */
const { useSyncOff } = await import("../netlify/lib/sync-off.mjs");
useSyncOff({ policy: false, form: false, newsletter: false, backup: false, identity: false });

const ADMIN = { u: "fsync-admin@example.edu", tier: "director" };
const T = (d) => `2026-10-${d}T12:00:00.000Z`;

async function seedPerson(email, name, profile, updatedAt) {
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
            VALUES (${email}, ${name}, 'member', TRUE, FALSE, ${JSON.stringify(profile)}::jsonb)
            ON CONFLICT (username) DO UPDATE SET name = EXCLUDED.name, profile = EXCLUDED.profile`;
  if (updatedAt) await sql`UPDATE people SET updated_at = ${updatedAt} WHERE username = ${email}`;
}
const person = async (email) => (await sql`SELECT * FROM people WHERE username = ${email}`)[0] || null;
const ev = (id, form, email, occurredAt, answers, detail) => ({
  sourceEventId: id, kind: form === "onboarding" ? "onboarding" : "application",
  form, email, occurredAt, answers: answers || {}, ...(detail ? { detail } : {}),
});
const obEvent = (id, email, occurredAt, strings) => ev(id, "onboarding", email, occurredAt, strings);
const queueOf = async (kind) => (await core.listQueue({ status: "open" })).filter((i) => !kind || i.kind === kind);

const stubEffects = (calls) => ({
  createAccount: async (session, acct) => {
    calls.push(["createAccount", acct.email]);
    await seedPerson(acct.email, acct.name || acct.email, {});
    return { ok: true };
  },
  mergePeople: async (session, keep, absorb) => { calls.push(["mergePeople", keep, absorb]); return { ok: true }; },
  createInvite: async () => ({ ok: true }),
  cancelInvite: async (session, id) => { calls.push(["cancelInvite", id]); return { ok: true }; },
});

before(async () => {
  await sql`SELECT 1`;   // the local database applies the migration files as it opens
  await sql`DELETE FROM form_sync_queue`;
  await sql`DELETE FROM form_sync_events`;
  await sql`DELETE FROM form_sync_fields`;
  await sql`DELETE FROM kv WHERE key LIKE 'form_sync%'`;
  await sql`DELETE FROM people WHERE username LIKE 'fsync-%' OR username LIKE '%@example.edu'`;
  await sql`DELETE FROM account_invites WHERE username LIKE '%@example.edu'`;
  await sql`DELETE FROM public_form_submissions WHERE ref LIKE 'FSYNC-%'`;
  await seedPerson(ADMIN.u, "Sync Admin", {});
});

test("recency: a 10/10 form cannot override a 10/11 Connect update; a 10/12 form proposes", async () => {
  await seedPerson("fsync-ada@example.edu", "Ada Lovelace",
    { memberType: "Volunteer", roleLevel: "Volunteer", bio: "Old bio" }, T("11"));
  const staged = await core.stageEvents([
    obEvent("t:ada:1", "fsync-ada@example.edu", T("10"), { name: "Ada Lovelace", phone: "608-555-0101", bio: "Form bio" }),
  ]);
  assert.deepEqual(staged.map((s) => s.stored), ["new"]);

  const plan = await core.planSync({ mode: "manual" });
  const fills = plan.fills.filter((f) => f.username === "fsync-ada@example.edu");
  assert.equal(fills.length, 1);
  assert.equal(fills[0].field, "phone", "the blank phone fills even from the older form");
  assert.equal(plan.proposals.filter((p) => p.username === "fsync-ada@example.edu").length, 0,
    "the older form proposes nothing against the newer Connect record");
  const conflicts = plan.queueItems.filter((i) => i.kind === "value_conflict" && i.email === "fsync-ada@example.edu");
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].payload.connectValue, "Old bio");
  assert.equal(conflicts[0].payload.formValue, "Form bio");

  const applied = await core.applyPlan({ planId: plan.id, session: ADMIN,
    proposalIds: [], createAccountEmails: [], effects: stubEffects([]) });
  assert.equal(applied.ok, true);
  const ada = await person("fsync-ada@example.edu");
  assert.equal(ada.profile.bio, "Old bio", "the 10/10 answer did not override the 10/11 update");
  assert.equal(ada.profile.phone, "(608) 555-0101", "stored in the registry's phone spelling");

  /* The conflict is the staff member's call, and resolving it records who and when only. */
  const item = (await queueOf("value_conflict")).find((i) => i.email === "fsync-ada@example.edu");
  assert.ok(item);
  const r = await core.resolveQueueItem({ id: item.id, choice: "keep_connect", session: ADMIN, effects: stubEffects([]) });
  assert.equal(r.ok, true);
  const row = (await sql`SELECT * FROM form_sync_queue WHERE id = ${item.id}`)[0];
  assert.equal(row.status, "dismissed", "keeping Connect's value closes the item with no change");
  assert.equal(row.resolution, "keep_connect");
  assert.equal(row.resolved_by, ADMIN.u);
  assert.ok(row.resolved_at);
  assert.equal((await person("fsync-ada@example.edu")).profile.bio, "Old bio");

  /* The other half of the rule: a form answered 10/12, after the 10/11 Connect update, is
   * genuinely newer — the manual run proposes it, and Apply is what writes it. */
  await seedPerson("fsync-gus@example.edu", "Gus Hale", { bio: "Old bio" }, T("11"));
  await core.stageEvents([
    obEvent("t:gus:1", "fsync-gus@example.edu", T("12"), { name: "Gus Hale", bio: "Newer bio" }),
  ]);
  const plan2 = await core.planSync({ mode: "manual" });
  const props = plan2.proposals.filter((p) => p.username === "fsync-gus@example.edu");
  assert.equal(props.length, 1);
  assert.equal(props[0].formValue, "Newer bio");
  assert.equal((await person("fsync-gus@example.edu")).profile.bio, "Old bio", "a proposal writes nothing by itself");
  const applied2 = await core.applyPlan({ planId: plan2.id, session: ADMIN,
    proposalIds: props.map((p) => p.id), createAccountEmails: [], effects: stubEffects([]) });
  assert.equal(applied2.ok, true);
  assert.equal((await person("fsync-gus@example.edu")).profile.bio, "Newer bio");
});

test("idempotent: the same event pushed twice is stored once and never re-planned", async () => {
  const again = await core.stageEvents([
    obEvent("t:ada:1", "fsync-ada@example.edu", T("10"), { name: "Ada Lovelace", phone: "608-555-0101", bio: "Form bio" }),
  ]);
  assert.equal(again[0].stored, "already");
  const plan = await core.planSync({ mode: "manual" });
  assert.equal(plan.queueItems.filter((i) => i.email === "fsync-ada@example.edu").length, 0);
  assert.equal(plan.fills.filter((f) => f.username === "fsync-ada@example.edu").length, 0);
});

test("duplicate person: a near match holds the account; 'different people' releases it", async () => {
  await seedPerson("fsync-ben@example.edu", "Ben Ruiz", { phone: "(608) 555-0117" }, T("11"));
  await core.stageEvents([
    obEvent("t:ben:1", "fsync-ben.ruiz@example.edu", T("09"), { name: "Ben Ruiz", phone: "608-555-0117" }),
  ]);
  const plan = await core.planSync({ mode: "manual" });
  assert.equal(plan.accounts.filter((a) => a.email === "fsync-ben.ruiz@example.edu").length, 0,
    "no account is proposed while a near match is unresolved");
  const dup = plan.queueItems.find((i) => i.kind === "duplicate_person" && i.email === "fsync-ben.ruiz@example.edu");
  assert.ok(dup);
  assert.equal(dup.payload.candidate.username, "fsync-ben@example.edu");
  await core.applyPlan({ planId: plan.id, session: ADMIN, effects: stubEffects([]) });

  const item = (await queueOf("duplicate_person")).find((i) => i.email === "fsync-ben.ruiz@example.edu");
  const r = await core.resolveQueueItem({ id: item.id, choice: "different_people", session: ADMIN, effects: stubEffects([]) });
  assert.equal(r.ok, true);

  const plan2 = await core.planSync({ mode: "manual" });
  const acct = plan2.accounts.find((a) => a.email === "fsync-ben.ruiz@example.edu");
  assert.ok(acct, "once staff say they are different people, the account is proposed");
  /* The other answer to the same question: a second near match, resolved as the same
   * person, re-points the form at the Connect record instead of proposing an account. */
  await core.stageEvents([
    obEvent("t:ben:2", "fsync-b.ruiz@example.edu", T("09"), { name: "Ben Ruiz", phone: "608-555-0117" }),
  ]);
  const planM = await core.planSync({ mode: "manual" });
  assert.ok(planM.queueItems.some((i) => i.kind === "duplicate_person" && i.email === "fsync-b.ruiz@example.edu"));
  await core.applyPlan({ planId: planM.id, session: ADMIN, effects: stubEffects([]) });
  const itemM = (await queueOf("duplicate_person")).find((i) => i.email === "fsync-b.ruiz@example.edu"
    && i.payload.candidate.username === "fsync-ben@example.edu");
  const rm = await core.resolveQueueItem({ id: itemM.id, choice: "merge",
    extra: { keep: "fsync-ben@example.edu" }, session: ADMIN, effects: stubEffects([]) });
  assert.equal(rm.ok, true);
  const evRow = (await sql`SELECT email, status FROM form_sync_events WHERE source_event_id = 't:ben:2'`)[0];
  assert.equal(evRow.email, "fsync-ben@example.edu");
  assert.equal(evRow.status, "staged");
  const calls = [];
  const applied = await core.applyPlan({ planId: plan2.id, session: ADMIN,
    createAccountEmails: ["fsync-ben.ruiz@example.edu"], effects: stubEffects(calls) });
  assert.equal(applied.ok, true);
  assert.deepEqual(calls, [["createAccount", "fsync-ben.ruiz@example.edu"]]);
  assert.ok(await person("fsync-ben.ruiz@example.edu"));
});

test("withdrawn application: filed for staff; cancelling the invite is their click", async () => {
  await sql`INSERT INTO account_invites (id, username, name, tier, payload, source, how, token_hash, created_by, expires_at)
            VALUES ('fsync-inv-1', 'fsync-cyd@example.edu', 'Cyd Vale', 'member', '{}'::jsonb, 'add_account', 'email',
                    'fsync-token-hash', ${ADMIN.u}, NOW() + INTERVAL '7 days')`;
  await core.stageEvents([
    ev("t:cyd:1", "staff-application", "fsync-cyd@example.edu", T("08"),
      { name: "Cyd Vale" }, { withdrawn: true, targetRef: "exec:Applications:row:9" }),
  ]);
  const plan = await core.planSync({ mode: "manual" });
  const w = plan.queueItems.find((i) => i.kind === "withdrawn" && i.email === "fsync-cyd@example.edu");
  assert.ok(w, "a withdrawal with an open invite is filed");
  assert.equal(w.payload.inviteId, "fsync-inv-1");
  await core.applyPlan({ planId: plan.id, session: ADMIN, effects: stubEffects([]) });

  const item = (await queueOf("withdrawn")).find((i) => i.email === "fsync-cyd@example.edu");
  const calls = [];
  const r = await core.resolveQueueItem({ id: item.id, choice: "cancel_invite", session: ADMIN, effects: stubEffects(calls) });
  assert.equal(r.ok, true);
  assert.deepEqual(calls, [["cancelInvite", "fsync-inv-1"]]);
  const row = (await sql`SELECT status, resolution FROM form_sync_queue WHERE id = ${item.id}`)[0];
  assert.equal(row.resolution, "cancel_invite");
  /* The hiring decision enum is untouched: withdrawal lives in the sync's own records. */
  const states = await sql`SELECT COUNT(*)::int AS n FROM hiring_application_state WHERE decision NOT IN ('pending','accepted','rejected')`;
  assert.equal(states[0].n, 0);
});

test("the switch: titles-only mode drops the staff/volunteer split everywhere", async () => {
  await seedPerson("fsync-dee@example.edu", "Dee Park",
    { memberType: "Volunteer", roleLevel: "Coordinator", directorate: "Programs" }, T("11"));
  await core.stageEvents([
    obEvent("t:dee:1", "fsync-dee@example.edu", T("12"), { membertype: "Staff" }),
  ]);
  /* Split on: the track change is a proposal. */
  let plan = await core.planSync({ mode: "manual" });
  assert.ok(plan.proposals.some((p) => p.field === "memberType" && p.formValue === "Staff"));

  /* Split off: the same form says nothing about a track at all. */
  const s0 = await core.syncSettings();
  const saved = await core.saveSyncSettings({ titlesOnly: true }, s0.version);
  assert.equal(saved.ok, true);
  plan = await core.planSync({ mode: "manual" });
  assert.equal(plan.proposals.filter((p) => p.field === "memberType").length, 0);
  assert.equal(plan.fills.filter((f) => f.field === "memberType").length, 0);
  assert.ok(!JSON.stringify(plan.queueItems).includes("memberType"));
  assert.equal(core.ladderPlace({ roleLevel: "Coordinator", directorate: "Programs" }), "Coordinator");
  assert.equal(core.ladderPlace({ roleLevel: "Volunteer", directorate: "" }), "General volunteer");
  assert.equal(core.ladderPlace({ roleLevel: "Volunteer", directorate: "Programs" }), "Volunteer, Programs");

  /* A title that does not exist is held, and staff place it on the ladder. */
  await core.stageEvents([
    obEvent("t:dee:2", "fsync-dee@example.edu", T("12"), { rolelevel: "Grand Poobah" }),
  ]);
  plan = await core.planSync({ mode: "manual" });
  const ut = plan.queueItems.find((i) => i.kind === "unknown_title" && i.email === "fsync-dee@example.edu");
  assert.ok(ut);
  assert.equal(ut.payload.raw, "Grand Poobah");
  await core.applyPlan({ planId: plan.id, session: ADMIN, effects: stubEffects([]) });
  const item = (await queueOf("unknown_title")).find((i) => i.email === "fsync-dee@example.edu");
  const r = await core.resolveQueueItem({ id: item.id, choice: "set_level",
    extra: { level: "Director" }, session: ADMIN, effects: stubEffects([]) });
  assert.equal(r.ok, true);
  assert.equal((await person("fsync-dee@example.edu")).profile.roleLevel, "Director");

  const s1 = await core.syncSettings();
  await core.saveSyncSettings({ titlesOnly: false }, s1.version);
});

test("unmatchable row: held, then matched by setting the address", async () => {
  await core.stageEvents([obEvent("t:bad:1", "not-an-email", T("10"), { name: "No Addr" })]);
  const plan = await core.planSync({ mode: "manual" });
  assert.ok(plan.queueItems.some((i) => i.kind === "unmatchable"));
  await core.applyPlan({ planId: plan.id, session: ADMIN, effects: stubEffects([]) });
  const item = (await queueOf("unmatchable"))[0];
  const r = await core.resolveQueueItem({ id: item.id, choice: "set_email",
    extra: { email: "fsync-ada@example.edu" }, session: ADMIN, effects: stubEffects([]) });
  assert.equal(r.ok, true);
  const row = (await sql`SELECT email, status FROM form_sync_events WHERE source_event_id = 't:bad:1'`)[0];
  assert.equal(row.email, "fsync-ada@example.edu");
  assert.equal(row.status, "staged");
});

test("automated run: fills land on their own; a newer value is filed, never applied", async () => {
  await seedPerson("fsync-eli@example.edu", "Eli Moss", { bio: "Connect bio" }, T("11"));
  await core.stageEvents([
    obEvent("t:eli:1", "fsync-eli@example.edu", T("12"), { instagram: "@elimoss", bio: "Form bio" }),
  ]);
  const run = await core.runAuto({ effects: stubEffects([]) });
  assert.equal(run.applied.ok, true);
  const eli = await person("fsync-eli@example.edu");
  assert.equal(eli.profile.instagram, "@elimoss", "the blank filled itself");
  assert.equal(eli.profile.bio, "Connect bio", "the newer form value waits for staff");
  const item = (await queueOf("newer_value")).find((i) => i.email === "fsync-eli@example.edu");
  assert.ok(item);
  const r = await core.resolveQueueItem({ id: item.id, choice: "use_form", session: ADMIN, effects: stubEffects([]) });
  assert.equal(r.ok, true);
  assert.equal((await person("fsync-eli@example.edu")).profile.bio, "Form bio");
});

test("website submissions are reconciled in place, never re-imported", async () => {
  await sql`INSERT INTO public_form_submissions (ref, form, answers, received_at)
            VALUES ('FSYNC-1', 'volunteer-application',
                    ${JSON.stringify({ name: "Fay Wren", email: "fsync-fay@example.edu" })}::jsonb, ${T("09")})`;
  let plan = await core.planSync({ mode: "manual" });
  const evRows = await sql`SELECT COUNT(*)::int AS n FROM form_sync_events WHERE source_event_id = 'connect:form:FSYNC-1'`;
  assert.equal(evRows[0].n, 1, "the submission is materialised as one event by the planning pass");
  await core.planSync({ mode: "manual" });
  const evRows2 = await sql`SELECT COUNT(*)::int AS n FROM form_sync_events WHERE source_event_id = 'connect:form:FSYNC-1'`;
  assert.equal(evRows2[0].n, 1, "a second pass materialises nothing new");
  assert.equal(plan.queueItems.filter((i) => i.email === "fsync-fay@example.edu").length, 0,
    "a pending application awaiting review in Hiring is not a sync problem");
  await core.applyPlan({ planId: plan.id, session: ADMIN, effects: stubEffects([]) });
  /* Accepted, and still no account and no invite: now it is a staff question. */
  await sql`INSERT INTO hiring_application_state (ref, decision, decided_by, decided_at)
            VALUES ('FSYNC-1', 'accepted', ${ADMIN.u}, NOW())`;
  plan = await core.planSync({ mode: "manual" });
  const item = plan.queueItems.find((i) => i.kind === "no_account" && i.email === "fsync-fay@example.edu");
  assert.ok(item, "an accepted application with no account is filed");
  assert.equal(item.payload.mapped.memberType, "Volunteer", "the form itself names the track");
});

test("the script's door: a signed push verifies; a replay and a tampered body do not", async () => {
  const body = JSON.stringify({ events: [] });
  const ts = String(Math.floor(Date.now() / 1000));
  const digest = crypto.createHash("sha256").update(body).digest("hex");
  const sign = (nonce) => crypto.createHmac("sha256", "test-secret-test-secret-test-secret-42")
    .update([ts, nonce, "POST", "/api/formSyncPush", digest].join("\n")).digest("base64url");
  const mkReq = (nonce) => new Request("https://home.badgersupports.org/api/formSyncPush", {
    method: "POST",
    headers: { "x-public-key-id": "t1", "x-public-timestamp": ts, "x-public-nonce": nonce,
      "x-public-signature": sign(nonce) },
  });
  assert.equal(await verifyFormSyncCall(mkReq("fsync-test-nonce-1"), body), "t1");
  assert.equal(await verifyFormSyncCall(mkReq("fsync-test-nonce-1"), body), "", "the nonce is spent");
  assert.equal(await verifyFormSyncCall(mkReq("fsync-test-nonce-2"), body + " "), "", "a tampered body fails");
});

test("the actions module wires the right doors at the right tiers", async () => {
  assert.equal(formSyncRoutes.formSyncPush.tier, "public");
  assert.equal(formSyncRoutes.adminFormSyncSaveSettings.tier, "super");
  assert.equal(formSyncRoutes.adminFormSyncPreview.tier, "admin");
  assert.equal(formSyncRoutes.adminFormSyncResolve.tier, "admin");
});
