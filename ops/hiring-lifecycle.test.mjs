import test from "node:test";
import assert from "node:assert/strict";
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
process.env.MAIL_TRANSPORT_KEY = "fictional-lifecycle-key-never-for-live";
let network = 0;
globalThis.fetch = async () => { network++; throw new Error("Network forbidden in Hiring lifecycle tests"); };
const { sql, trackWrites, writesSeen } = await import("../netlify/lib/db.mjs");
const { kvSet, kvGet } = await import("../netlify/lib/store.mjs");
const { hiringRoutes: H, ensureHiringReceipt, hiringClaimable, hiringInviteCompleted, hiringBeginInviteFinish, hiringEndInviteFinish, hiringEventChanged } = await import("../netlify/actions/hiring.mjs");
const { publicSiteRoutes: P } = await import("../netlify/actions/publicsite.mjs");
const { HIRING_SETTINGS_DEFAULTS, hiringHash, hiringToken, HIRING_COOKIE, trainingEvent } = await import("../netlify/lib/hiring-lifecycle.mjs");
const editlog = await import("../netlify/lib/editlog.mjs");
const SUPER = { u: "owner@example.org", t: "super", a: true };
const EXEC = { u: "executive@example.org", t: "director", a: true };
const PLAIN = { u: "director@example.org", t: "director", a: true };
const MEMBER = { u: "member@example.org", t: "member", a: false };
let cycle, settingsVersion, cookie, appRef = "suite-hiring-0001";
const app2 = "suite-hiring-0002", oldRef = "suite-hiring-legacy";
const files = [{ question: "resume", fileId: "a".repeat(32), name: "synthetic.pdf", type: "application/pdf", bytes: 12, sha256: "a".repeat(64) }, { question: "cover_letter", fileId: "b".repeat(32), name: "synthetic-cover.pdf", type: "application/pdf", bytes: 12, sha256: "b".repeat(64) }];
const event = { id: "training-one", name: "Fictional Training One", date: "2030-02-01", start: "18:00", end: "19:00", where: "Fictional Room", status: "published", type: "training" };
async function app(ref, { old = false, form = "staff-application", fileList = files } = {}) {
  await sql`INSERT INTO public_form_submissions(ref,form,form_title,columns,answers,files,received_at)
    VALUES(${ref},${form},'Fictional Application',${JSON.stringify([{ id: "name", label: "Name" }, { id: "email", label: "Email" }, { id: "work_study", label: "Private", confidential: true }])}::jsonb,
    ${JSON.stringify({ name: "Synthetic Applicant", email: ref + "@example.org", work_study: "Private own answer" })}::jsonb,${JSON.stringify(fileList)}::jsonb,${old ? "2020-01-01T00:00:00Z" : new Date().toISOString()})`;
}
async function fullFiles(ref, list = files) { for (const f of list) await sql`INSERT INTO public_form_files(ref,file_id,data) VALUES(${ref},${f.fileId},'JVBERi0=') ON CONFLICT DO NOTHING`; }
async function lifecycle(ref = appRef) { const r = await H.adminHiringLifecycle.run({ body: { ref }, session: SUPER }); assert.equal(r.ok, true); return r.lifecycle; }
async function saveSettings(overrides = {}) {
  const r = await H.adminSaveHiringSettings.run({ body: { cycleId: cycle, expectedVersion: settingsVersion, reason: "Fictional setup", settings: { ...HIRING_SETTINGS_DEFAULTS, actor: SUPER.u, enabled: true, trainingEventId: event.id, reminderHours: 24, ...overrides } }, session: SUPER });
  assert.equal(r.ok, true, JSON.stringify(r)); settingsVersion = r.settings.version; return r;
}
await test("fixture migrates without defaults, config is explicit and legacy intake cannot backfill", async () => {
  for (const [session, profile] of [[SUPER, {}], [EXEC, { area: "Executive" }], [PLAIN, {}], [MEMBER, { grants: ["applications"] }]]) await sql`INSERT INTO people(username,name,tier,active,must_change,profile) VALUES(${session.u},'Synthetic Person',${session.t},TRUE,FALSE,${JSON.stringify(profile)}::jsonb)`;
  await kvSet("email_owner_accounts", [SUPER.u]);
  await kvSet("mail_transport", { account: "directors@badgersupports.org", version: 2, lastCheckAt: new Date().toISOString() });
  await sql`INSERT INTO events(id,data) VALUES(${event.id},${JSON.stringify(event)}::jsonb),('training-two',${JSON.stringify({ ...event, id: "training-two", name: "Fictional Training Two" })}::jsonb)`;
  const created = await P.adminSaveHiringCycle.run({ body: { label: "Synthetic Cycle", reason: "Fictional test", expectedVersion: 0 }, session: SUPER });
  cycle = created.saved;
  await P.adminActivateHiringCycle.run({ body: { cycleId: cycle, forms: ["staff-application", "volunteer-application", "recommendation-letter"], reason: "Fictional test", expectedVersion: created.version }, session: SUPER });
  const initial = await H.adminHiringSettings.run({ body: { cycleId: cycle }, session: SUPER });
  assert.equal(initial.settings.enabled, false); settingsVersion = 0;
  await app(oldRef, { old: true });
  await sql`UPDATE public_form_submissions SET cycle_id=${cycle} WHERE ref=${oldRef}`;
  await fullFiles(oldRef);
  const configured = await saveSettings(); assert.equal(configured.sender.canAutoSend, true);
  assert.equal((await ensureHiringReceipt(oldRef)).queued || 0, 0);
  assert.equal((await sql`SELECT count(*)::int AS n FROM mail_outbox`)[0].n, 0);
  assert.equal((await H.adminSaveHiringSettings.run({ body: { cycleId: cycle }, session: PLAIN })).ok, false);
});
await test("receipt waits for every declared PDF, dedupes and uses only canonical recipient", async () => {
  await app(appRef); await app(app2, { form: "volunteer-application", fileList: [files[0]] });
  await fullFiles(appRef, [files[0]]);
  assert.equal((await ensureHiringReceipt(appRef)).queued || 0, 0);
  await fullFiles(appRef, [files[1]]);
  const r = await ensureHiringReceipt(appRef); assert.equal(r.queued, 1);
  assert.equal((await ensureHiringReceipt(appRef)).queued, 0);
  const row = (await sql`SELECT * FROM mail_outbox WHERE ref_hiring=${appRef}`)[0];
  assert.equal(row.to_addr, appRef + "@example.org"); assert.equal(row.username, SUPER.u);
  assert.match(row.html, /<a href="https:\/\/home.badgersupports.org\/application-status.html#t=/);
  assert.equal((await sql`SELECT count(*)::int AS n FROM people`)[0].n, 4);
  const token = row.body.match(/#t=([A-Za-z0-9_-]{43})/)[1];
  const stored = (await sql`SELECT * FROM hiring_application_state WHERE ref=${appRef}`)[0];
  assert.equal(stored.token_hash, hiringHash(token)); assert.doesNotMatch(JSON.stringify(stored), new RegExp(token));
  let writes;
  const redeemed = await trackWrites(async () => { const out = await H.applicantHiringRedeem.run({ body: { token }, setCookie: c => { cookie = c; } }); writes = writesSeen(); return out; });
  assert.equal(redeemed.ok, true); assert.equal(writes, 0);
  assert.match(cookie, /Secure; HttpOnly; SameSite=Strict; Max-Age=1800/);
  assert.equal((await H.applicantHiringRedeem.run({ body: { token }, setCookie() {} })).ok, false);
  assert.equal((await sql`SELECT count(*)::int AS n FROM sessions`)[0].n, 0);
});
await test("progress is cookie scoped, minimal, and reading never changes anything", async () => {
  const req = new Request("https://home.badgersupports.org/api", { headers: { cookie } });
  const before = (await sql`SELECT count(*)::int AS n FROM hiring_lifecycle_history`)[0].n;
  let writes;
  const r = await trackWrites(async () => { const out = await H.applicantHiringProgress.run({ body: { ref: app2 }, req }); writes = writesSeen(); return out; });
  assert.equal(r.ok, true); assert.equal(r.application.ref, appRef); assert.equal(writes, 0);
  assert.equal((await sql`SELECT count(*)::int AS n FROM hiring_lifecycle_history`)[0].n, before);
  assert.deepEqual(r.application.training, []);
  for (const word of ["Private own answer", "work_study", "reviewer", "notes", "boundUsername", "token_hash", "answers", "files"]) assert.doesNotMatch(JSON.stringify(r), new RegExp('"' + word + '"'));
  assert.equal((await H.applicantHiringProgress.run({ req: new Request("https://home.badgersupports.org/api") })).ok, false);
  for (const session of [PLAIN, MEMBER]) assert.equal((await H.adminHiringLifecycle.run({ body: { ref: appRef }, session })).ok, false);
  assert.equal((await H.adminHiringLifecycle.run({ body: { ref: appRef }, session: EXEC })).ok, true);
});
await test("decisions require current preview and explicit confirmation; audit text is masked", async () => {
  const p = (await H.adminHiringDecisionPreview.run({ body: { ref: appRef, decision: "accepted" }, session: EXEC })).preview;
  assert.equal((await H.adminSetHiringDecision.run({ body: { ref: appRef, decision: "accepted", expectedRevision: p.revision, previewKey: p.previewKey }, session: EXEC })).ok, false);
  let writes, r;
  await trackWrites(async () => {
    r = await H.adminSetHiringDecision.run({ body: { ref: appRef, decision: "accepted", expectedRevision: p.revision, previewKey: p.previewKey, confirm: "accepted" }, session: EXEC });
    writes = writesSeen();
    await editlog.record({ session: EXEC, action: "adminSetHiringDecision", body: { ref: appRef }, result: r });
  });
  assert.equal(r.ok, true); assert.ok(writes > 0); assert.equal(r.lifecycle.decision, "accepted");
  assert.equal((await H.adminSetHiringDecision.run({ body: { ref: appRef, decision: "rejected", expectedRevision: p.revision, previewKey: p.previewKey, confirm: "rejected" }, session: EXEC })).ok, false);
  assert.equal((await sql`SELECT count(*)::int AS n FROM account_invites`)[0].n, 0);
  const progress = await H.applicantHiringProgress.run({ req: new Request("https://home.badgersupports.org/api", { headers: { cookie } }) });
  assert.equal(progress.application.training.length, 1); assert.equal(progress.application.checklist.trainingComplete, false);
  const reject = (await H.adminHiringDecisionPreview.run({ body: { ref: appRef, decision: "rejected" }, session: SUPER })).preview;
  assert.equal((await H.adminSetHiringDecision.run({ body: { ref: appRef, decision: "rejected", expectedRevision: reject.revision, previewKey: reject.previewKey, confirm: "rejected" }, session: SUPER })).ok, true);
  await hiringClaimable(20);
  assert.equal((await sql`SELECT state FROM mail_outbox WHERE ref_hiring=${appRef} AND kind='hir_accept'`)[0].state, "removed");
  assert.equal((await sql`SELECT active FROM people WHERE username=${MEMBER.u}`)[0].active, true);
});
await test("real event assignment and attendance are explicit; reminders suppress on completion", async () => {
  const p = (await H.adminHiringDecisionPreview.run({ body: { ref: appRef, decision: "accepted" }, session: SUPER })).preview;
  await H.adminSetHiringDecision.run({ body: { ref: appRef, decision: "accepted", expectedRevision: p.revision, previewKey: p.previewKey, confirm: "accepted" }, session: SUPER });
  let life = await lifecycle();
  assert.equal((await H.adminHiringAttendance.run({ body: { ref: appRef, eventId: "missing-event", expectedRevision: life.revision, completed: true, reason: "Synthetic check" }, session: SUPER })).ok, false);
  const v = (await H.adminHiringTrainingPreview.run({ body: { ref: appRef, eventId: "training-two" }, session: SUPER })).preview;
  assert.equal((await H.adminAssignHiringTraining.run({ body: { ref: appRef, eventId: "training-two", expectedRevision: life.revision, reason: "Synthetic reassignment", previewKey: v.previewKey, confirm: "training" }, session: SUPER })).ok, true);
  life = await lifecycle(); assert.equal(life.training[0].eventId, "training-two");
  assert.equal((await H.adminHiringAttendance.run({ body: { ref: appRef, eventId: "training-two", expectedRevision: life.revision, completed: true, reason: "Synthetic confirmed attendance" }, session: EXEC })).ok, true);
  assert.equal((await lifecycle()).training[0].state, "completed");
  assert.equal((await sql`SELECT count(*)::int AS n FROM progress`)[0].n, 0);
  await sql`UPDATE mail_outbox SET send_after=NOW() WHERE kind='hir_training_remind'`;
  await hiringClaimable(30);
  assert.equal((await sql`SELECT count(*)::int AS n FROM mail_outbox WHERE kind='hir_training_remind' AND state='approved'`)[0].n, 0);
  assert.equal(trainingEvent({ ...event, internalNote: "one" }).revision, trainingEvent({ ...event, internalNote: "two" }).revision);
});
await test("resend is generic and bounded; expiry, revocation and signout enforce ownership", async () => {
  const fake = await H.applicantHiringRequestAccess.run({ body: { ref: "missing-ref", email: "wrong@example.org" } });
  const real = await H.applicantHiringRequestAccess.run({ body: { ref: appRef, email: appRef + "@example.org" } });
  assert.deepEqual(fake, real);
  for (let n = 0; n < 5; n++) await H.applicantHiringRequestAccess.run({ body: { ref: appRef, email: appRef + "@example.org" } });
  assert.equal((await sql`SELECT count(*)::int AS n FROM mail_outbox WHERE ref_hiring=${appRef} AND kind='hir_access'`)[0].n, 1);
  const access = (await sql`SELECT body FROM mail_outbox WHERE ref_hiring=${appRef} AND kind='hir_access'`)[0].body.match(/#t=([A-Za-z0-9_-]{43})/)[1];
  const accessMail = (await sql`SELECT subject,body FROM mail_outbox WHERE ref_hiring=${appRef} AND kind='hir_access'`)[0];
  assert.equal(accessMail.subject, "Your Badger Supports application status link"); assert.doesNotMatch(accessMail.body, /received your|uploaded files/);
  await sql`UPDATE hiring_application_state SET token_expires_at=NOW()-interval '1 second' WHERE ref=${appRef}`;
  assert.equal((await H.applicantHiringRedeem.run({ body: { token: access }, setCookie() {} })).ok, false);
  const life = await lifecycle();
  assert.equal((await H.adminRevokeHiringAccess.run({ body: { ref: appRef, expectedRevision: life.revision, reason: "Synthetic revocation" }, session: SUPER })).ok, true);
  assert.equal((await H.applicantHiringProgress.run({ req: new Request("https://home.badgersupports.org/api", { headers: { cookie } }) })).ok, false);
  let clear = ""; await H.applicantHiringEndSession.run({ req: new Request("https://home.badgersupports.org/api", { headers: { cookie } }), setCookie: v => { clear = v; } });
  assert.match(clear, /Max-Age=0/);
});
await test("existing account binding is an explicit accepted-application action", async () => {
  let life = await lifecycle();
  assert.equal(life.accountReady, false);
  assert.equal((await H.adminBindHiringAccount.run({ body: { ref: appRef, username: MEMBER.u, expectedRevision: life.revision, reason: "Synthetic verified account", confirm: "bind-account" }, session: SUPER })).ok, true);
  assert.equal((await lifecycle()).boundUsername, MEMBER.u);
  assert.equal((await sql`SELECT tier FROM people WHERE username=${MEMBER.u}`)[0].tier, "member");
  assert.equal(await hiringInviteCompleted({ id: "nonexistent-invite", source_ref: app2, username: MEMBER.u }), false);
  assert.equal(network, 0);
});
await test("held emails have private reviewed recovery and event changes replace stale reminders", async () => {
  const ref = "suite-hiring-held";
  await app(ref, { fileList: [files[0]] }); await fullFiles(ref, [files[0]]);
  await kvSet("mail_transport", { account: "wrong@example.org", version: 2, lastCheckAt: new Date().toISOString() });
  assert.equal((await ensureHiringReceipt(ref)).queued, 0);
  const p = (await H.adminHiringDecisionPreview.run({ body: { ref, decision: "accepted" }, session: SUPER })).preview;
  const decided = await H.adminSetHiringDecision.run({ body: { ref, decision: "accepted", expectedRevision: p.revision, previewKey: p.previewKey, confirm: "accepted" }, session: SUPER });
  assert.equal(decided.mailState, "pending");
  const mail = decided.lifecycle.mail.find(m => m.kind === "hir_accept");
  let preview = (await H.adminHiringMailPreview.run({ body: { id: mail.id }, session: SUPER })).preview;
  assert.equal(preview.canApprove, false);
  assert.equal((await H.adminHiringMailPreview.run({ body: { id: mail.id }, session: PLAIN })).ok, false);
  await kvSet("mail_transport", { account: "directors@badgersupports.org", version: 2, lastCheckAt: new Date().toISOString() });
  await hiringClaimable(30);
  assert.equal((await sql`SELECT count(*)::int AS n FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_receipt'`)[0].n, 1);
  preview = (await H.adminHiringMailPreview.run({ body: { id: mail.id }, session: SUPER })).preview;
  assert.equal(preview.canApprove, true);
  /* EMAIL-TEMPLATES (13 November 2026): Nicholas's acceptance copy carries no session details;
     the session, with its Central Time line, arrives in the training and reminder emails. */
  assert.doesNotMatch(preview.text, /Central Time/);
  const sessionMail = await sql`SELECT body FROM mail_outbox WHERE ref_hiring=${ref} AND kind IN ('hir_training','hir_training_remind') AND state IN ('pending','approved')`;
  assert.ok(sessionMail.some(m => /Central Time/.test(m.body)));
  assert.equal((await H.adminHiringMailAct.run({ body: { id: mail.id, act: "approve", previewKey: preview.previewKey, confirm: "approve" }, session: SUPER })).ok, true);
  const receipt = (await sql`SELECT id FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_receipt'`)[0];
  const redacted = (await H.adminHiringMailPreview.run({ body: { id: receipt.id }, session: SUPER })).preview;
  assert.match(redacted.text, /#t=\[private link\]/); assert.doesNotMatch(redacted.text, /#t=[A-Za-z0-9_-]{43}/);
  await sql`UPDATE events SET data=${JSON.stringify({ ...event, date: "2030-02-03" })}::jsonb WHERE id=${event.id}`;
  const changed = await hiringEventChanged(event.id); assert.ok(changed.queued > 0);
  assert.equal((await hiringEventChanged(event.id)).queued, 0);
  const mails = await sql`SELECT state,body FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_training_remind' ORDER BY created_at`;
  assert.ok(mails.some(m => m.state === "removed")); assert.ok(mails.some(m => m.state === "pending" && m.body.includes("February 3, 2030")));
  assert.equal(network, 0);
});
await test("sender loss holds new receipt, volunteers get the same required session, and applicant cookies grant no staff access", async () => {
  await fullFiles(app2, [files[0]]);
  await kvSet("mail_transport", { account: "wrong@example.org", version: 2, lastCheckAt: new Date().toISOString() });
  assert.equal((await ensureHiringReceipt(app2)).state, "held");
  assert.equal((await sql`SELECT count(*)::int AS n FROM mail_outbox WHERE ref_hiring=${app2}`)[0].n, 0);
  await kvSet("mail_transport", { account: "directors@badgersupports.org", version: 2, lastCheckAt: new Date().toISOString() });
  assert.equal((await ensureHiringReceipt(app2)).queued, 1);
  assert.equal((await lifecycle(app2)).training[0].eventId, event.id);
  const row = (await sql`SELECT body FROM mail_outbox WHERE ref_hiring=${app2} AND kind='hir_receipt'`)[0];
  const token = row.body.match(/#t=([A-Za-z0-9_-]{43})/)[1];
  let applicantCookie;
  assert.equal((await H.applicantHiringRedeem.run({ body: { token }, setCookie: c => { applicantCookie = c; } })).ok, true);
  const api = await import("../netlify/functions/api.mjs"); const handler = api.handler || api.default;
  const refused = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", headers: { "content-type": "text/plain;charset=utf-8", cookie: applicantCookie }, body: JSON.stringify({ action: "adminPublicFile", ref: appRef, fileId: files[0].fileId }) }), {});
  const out = await refused.json(); assert.equal(out.ok, false); assert.equal(out.data, undefined);
  await sql`UPDATE hiring_applicant_sessions SET expires_at=NOW()-interval '1 second' WHERE ref=${app2}`;
  assert.equal((await H.applicantHiringProgress.run({ req: new Request("https://home.badgersupports.org/api", { headers: { cookie: applicantCookie } }) })).ok, false);
  const p = (await H.adminHiringDecisionPreview.run({ body: { ref: app2, decision: "accepted" }, session: SUPER })).preview;
  await H.adminSetHiringDecision.run({ body: { ref: app2, decision: "accepted", expectedRevision: p.revision, previewKey: p.previewKey, confirm: "accepted" }, session: SUPER });
  await sql`UPDATE events SET data=${JSON.stringify({ ...event, date: "2030-02-02", internalNote: "Private scheduling note" })}::jsonb WHERE id=${event.id}`;
  await sql`UPDATE mail_outbox SET send_after=NOW() WHERE ref_hiring=${app2} AND kind IN ('hir_accept','hir_training_remind')`;
  await hiringClaimable(20);
  assert.equal((await sql`SELECT count(*)::int AS n FROM mail_outbox WHERE ref_hiring=${app2} AND kind IN ('hir_accept','hir_training_remind') AND state='approved'`)[0].n, 0);
  assert.equal(network, 0);
});
await test("rejection binds visible invite effects and cannot race an account completion", async () => {
  async function invite(id) {
    await sql`INSERT INTO account_invites(id,username,tier,source,source_ref,token_hash,expires_at,created_by)
      VALUES(${id},${id + "@example.org"},'member','staff_application',${appRef},${hiringHash(id)},NOW()+interval '7 days',${SUPER.u})`;
  }
  await invite("inv-000000000001");
  let p = (await H.adminHiringDecisionPreview.run({ body: { ref: appRef, decision: "rejected" }, session: SUPER })).preview;
  assert.equal(p.inviteEffects.length, 1);
  const reservation = await hiringBeginInviteFinish("inv-000000000001"); assert.equal(reservation.ok, true);
  const body = { ref: appRef, decision: "rejected", expectedRevision: p.revision, previewKey: p.previewKey, confirm: "rejected" };
  assert.equal((await H.adminSetHiringDecision.run({ body, session: SUPER })).ok, false);
  assert.equal((await lifecycle()).decision, "accepted");
  assert.equal((await sql`SELECT state FROM account_invites WHERE id='inv-000000000001'`)[0].state, "sent");
  await hiringEndInviteFinish("inv-000000000001", reservation.reservation);
  await invite("inv-000000000002");
  assert.equal((await H.adminSetHiringDecision.run({ body, session: SUPER })).ok, false);
  p = (await H.adminHiringDecisionPreview.run({ body: { ref: appRef, decision: "rejected" }, session: SUPER })).preview;
  assert.equal(p.inviteEffects.length, 2);
  assert.equal((await H.adminSetHiringDecision.run({ body: { ...body, previewKey: p.previewKey, expectedRevision: p.revision }, session: SUPER })).ok, true);
  assert.equal((await sql`SELECT count(*)::int AS n FROM account_invites WHERE source_ref=${appRef} AND state='sent'`)[0].n, 0);
  assert.equal((await hiringBeginInviteFinish("inv-000000000001")).ok, false);
  await assert.rejects(invite("inv-000000000003"), /hiring.accept-first/);
  assert.equal((await sql`SELECT active FROM people WHERE username=${MEMBER.u}`)[0].active, true);
});
await test("a crashed finish reservation has an explicit safe recovery action", async () => {
  const p = (await H.adminHiringDecisionPreview.run({ body: { ref: appRef, decision: "accepted" }, session: SUPER })).preview;
  await H.adminSetHiringDecision.run({ body: { ref: appRef, decision: "accepted", expectedRevision: p.revision, previewKey: p.previewKey, confirm: "accepted" }, session: SUPER });
  await sql`INSERT INTO account_invites(id,username,tier,source,source_ref,token_hash,expires_at,created_by)
    VALUES('inv-000000000004','interrupted@example.org','member','staff_application',${appRef},'fictionalhash',NOW()+interval '7 days',${SUPER.u})`;
  assert.equal((await hiringBeginInviteFinish("inv-000000000004")).ok, true);
  const life = await lifecycle();
  const body = { ref: appRef, inviteId: "inv-000000000004", expectedRevision: life.revision, reason: "Synthetic explicit review", confirm: "checked-no-active-setup" };
  assert.equal((await H.adminRecoverHiringFinish.run({ body, session: SUPER })).ok, false);
  await sql`UPDATE account_invites SET state='cancelled' WHERE id='inv-000000000004'`;
  assert.equal((await H.adminRecoverHiringFinish.run({ body, session: PLAIN })).ok, false);
  assert.equal((await H.adminRecoverHiringFinish.run({ body, session: SUPER })).ok, true);
  assert.equal((await lifecycle()).decision, "accepted");
  assert.equal((await lifecycle()).finishRecovery, null);
  assert.equal(network, 0);
});
await test("the existing sender preserves verified identity after a send and clears private token bodies", async () => {
  const { mailRoutes: M, mailHealthFacts } = await import("../netlify/actions/mail.mjs");
  const base = { key: process.env.MAIL_TRANSPORT_KEY, version: 2, max: 10, quota: 100 };
  const wrong = await M.mailTransport.run({ body: { ...base, account: "wrong@example.org", op: "claim" } });
  assert.equal(wrong.ok, true); assert.equal(wrong.emails.length, 0);
  const claimed = await M.mailTransport.run({ body: { ...base, account: "directors@badgersupports.org", op: "claim" } });
  assert.equal(claimed.ok, true); assert.ok(claimed.emails.length > 0);
  for (const mail of claimed.emails) { assert.equal(mail.from, "directors@badgersupports.org"); assert.doesNotMatch(mail.html, /email-open|tracking|open\.gif/); }
  const mail = claimed.emails[0];
  const result = await M.mailTransport.run({ body: { ...base, account: "directors@badgersupports.org", op: "result", outcome: "sent", id: mail.id, lease: mail.lease } });
  assert.equal(result.ok, true);
  const row = (await sql`SELECT state,body,html FROM mail_outbox WHERE id=${mail.id}`)[0];
  assert.equal(row.state, "sent"); assert.equal(row.body, ""); assert.equal(row.html, "");
  const sender = await kvGet("mail_transport", {});
  assert.equal(sender.account, "directors@badgersupports.org"); assert.equal(sender.version, 2);
  assert.equal(sender.quota, 100); assert.ok(sender.quotaAt); assert.ok(sender.lastCheckAt); assert.ok(sender.lastSendAt);
  assert.deepEqual(Object.keys((await mailHealthFacts()).transport).sort(), ["lastCheckAt", "lastCheckOkAt", "lastError", "lastErrorAt", "lastSendAt"], "the general health view keeps the current five-field projection");
  const nextDecision = await H.adminHiringDecisionPreview.run({ body: { ref: appRef, decision: "accepted" }, session: SUPER });
  assert.equal(nextDecision.ok, true); assert.equal(nextDecision.preview.canAutoSend, true, "a sent receipt must not erase verified sender readiness for the next hiring decision");
  assert.equal(network, 0);
});

await test("Reject preserves legacy invitation cancellation permissions and binds permission fields", async () => {
  const preview = (await H.adminHiringDecisionPreview.run({ body: { ref: appRef, decision: "rejected" }, session: EXEC })).preview;
  assert.ok(preview);
  await sql`INSERT INTO account_invites(id,username,tier,source,source_ref,token_hash,expires_at,created_by)
    VALUES('inv-000000000005','legacy-director@example.org','director','staff_application','','legacy-token-hash',NOW()+interval '7 days',${SUPER.u})`;
  await sql`UPDATE account_invites SET source_ref=${appRef} WHERE id='inv-000000000005'`;
  const denied = await H.adminHiringDecisionPreview.run({ body: { ref: appRef, decision: "rejected" }, session: EXEC });
  assert.equal(denied.ok, false); assert.equal(denied.preview, undefined); assert.match(denied.error, /permission to cancel/);
  const stale = await H.adminSetHiringDecision.run({ body: { ref: appRef, decision: "rejected", expectedRevision: preview.revision, previewKey: preview.previewKey, confirm: "rejected" }, session: EXEC });
  assert.equal(stale.ok, false); assert.match(stale.error, /permission to cancel/);
  assert.equal((await lifecycle()).decision, "accepted");
  assert.equal((await sql`SELECT state FROM account_invites WHERE id='inv-000000000005'`)[0].state, "sent");
  const allowed = (await H.adminHiringDecisionPreview.run({ body: { ref: appRef, decision: "rejected" }, session: SUPER })).preview;
  const legacy = allowed.inviteSnapshot.find(i => i.id === "inv-000000000005");
  assert.equal(legacy.tier, "director"); assert.equal(legacy.createdBy, SUPER.u);
  assert.equal((await H.adminSetHiringDecision.run({ body: { ref: appRef, decision: "rejected", expectedRevision: allowed.revision, previewKey: allowed.previewKey, confirm: "rejected" }, session: SUPER })).ok, true);
  assert.equal((await sql`SELECT state FROM account_invites WHERE id='inv-000000000005'`)[0].state, "cancelled");
  assert.equal(network, 0);
});

// The one-time credential belongs in the receipt body, never a subject or unrelated message.
test("private-link placeholders are confined to the receipt body", async () => {
  const { HIRING_SETTINGS_DEFAULTS, cleanHiringSettings } = await import("../netlify/lib/hiring-lifecycle.mjs");
  assert.ok(cleanHiringSettings({ ...HIRING_SETTINGS_DEFAULTS }));
  for (const key of ["receiptSubject", "acceptedBody", "rejectedBody", "trainingBody", "reminderBody"])
    assert.equal(cleanHiringSettings({ ...HIRING_SETTINGS_DEFAULTS, [key]: "Private {link}" }), null);
  /* EMAIL-TEMPLATES item 11: the recommendation fields are confined the same way, and are
     accepted in the receipt body, where the gated paragraph uses them. */
  for (const key of ["receiptSubject", "acceptedBody", "rejectedBody", "trainingBody", "reminderBody"])
    assert.equal(cleanHiringSettings({ ...HIRING_SETTINGS_DEFAULTS, [key]: "By {recommendationDeadline} at {recommendationUrl}" }), null);
  assert.ok(cleanHiringSettings({ ...HIRING_SETTINGS_DEFAULTS, receiptBody: "Hi {name},\n\nBy {recommendationDeadline} at {recommendationUrl}." }));
  assert.equal(HIRING_SETTINGS_DEFAULTS.reminderHours, 24, "a new cycle's reminder defaults to One Day Before");
});

await test("Hiring sender readiness includes newer quiet check-ins without changing delivery evidence", async () => {
  const { useQuiet } = await import("../netlify/lib/quiet.mjs");
  const now = Date.now(), recent = new Date(now - 1000).toISOString(), stale = new Date(now - 25 * 60 * 60 * 1000).toISOString();
  const saved = await kvGet("mail_transport", {});
  let heartbeat = { at: recent, details: { account: "directors@badgersupports.org", version: 2, checkOk: true }, pub: "unverified" };
  useQuiet({ store: { async get(key) { return key === "hb/mail" ? heartbeat : null; }, async setJSON() {} } });
  const readiness = async () => (await H.adminHiringSettings.run({ body: { cycleId: cycle }, session: SUPER })).sender;
  try {
    await kvSet("mail_transport", { account: "wrong@example.org", version: 1, lastCheckAt: stale, lastSendAt: "", lastError: "Fictional dated delivery error", lastErrorAt: stale });
    assert.equal((await readiness()).canAutoSend, true, "a newer verified quiet check-in supplies the current sender account and contact time");
    const unchanged = await kvGet("mail_transport", {});
    assert.equal(unchanged.lastSendAt, ""); assert.equal(unchanged.lastError, "Fictional dated delivery error");
    await kvSet("mail_transport", { account: "directors@badgersupports.org", version: 2, lastCheckAt: stale });
    heartbeat = { ...heartbeat, details: { account: "wrong@example.org", version: 2, checkOk: true } };
    assert.equal((await readiness()).senderReady, false, "newer wrong-account contact cannot enable Hiring emails");
    heartbeat = { ...heartbeat, details: { account: "directors@badgersupports.org", version: 1, checkOk: true } };
    assert.equal((await readiness()).senderReady, false, "an old sender version remains ineligible");
    heartbeat = { at: stale, details: { account: "directors@badgersupports.org", version: 2, checkOk: true } };
    assert.equal((await readiness()).senderReady, false, "stale contact remains ineligible");
    await kvSet("mail_transport", { account: "wrong@example.org", version: 2, lastCheckAt: new Date(now).toISOString() });
    heartbeat = { at: recent, details: { account: "directors@badgersupports.org", version: 2, checkOk: true } };
    assert.equal((await readiness()).senderReady, false, "an older heartbeat cannot override newer sender evidence");
  } finally { useQuiet(); await kvSet("mail_transport", saved); }
  assert.equal(network, 0);
});

/* EMAIL-TEMPLATES Phase 2 (13 November 2026): the training assignment and reminder behaviour,
   proven from saved events and assignments only — nobody re-enters session details. */
async function decideAccepted(ref) {
  const p = (await H.adminHiringDecisionPreview.run({ body: { ref, decision: "accepted" }, session: SUPER })).preview;
  const r = await H.adminSetHiringDecision.run({ body: { ref, decision: "accepted", expectedRevision: p.revision, previewKey: p.previewKey, confirm: "accepted" }, session: SUPER });
  assert.equal(r.ok, true, JSON.stringify(r));
}
async function assignTraining(ref, eventId) {
  const life = await lifecycle(ref);
  const v = (await H.adminHiringTrainingPreview.run({ body: { ref, eventId }, session: SUPER })).preview;
  const r = await H.adminAssignHiringTraining.run({ body: { ref, eventId, expectedRevision: life.revision, reason: "Synthetic assignment", previewKey: v.previewKey, confirm: "training" }, session: SUPER });
  assert.equal(r.ok, true, JSON.stringify(r));
}
const openMail = async (ref, kind, eventId) => sql`SELECT * FROM mail_outbox WHERE ref_hiring=${ref} AND kind=${kind} AND state IN ('pending','approved','failed') AND meta->>'eventId'=${eventId}`;

await test("phase 2: a cancelled (withdrawn) session pulls its queued training mail and reads unavailable", async () => {
  const ref = "suite-hiring-1001";
  const gone = { ...event, id: "training-gone", name: "Fictional Training Gone" };
  await sql`INSERT INTO events(id,data) VALUES(${gone.id},${JSON.stringify(gone)}::jsonb)`;
  await app(ref); await fullFiles(ref);
  await decideAccepted(ref);
  await assignTraining(ref, gone.id);
  assert.equal((await openMail(ref, "hir_training", gone.id)).length, 1);
  assert.equal((await openMail(ref, "hir_training_remind", gone.id)).length, 1);
  await sql`UPDATE events SET data=${JSON.stringify({ ...gone, status: "withdrawn" })}::jsonb WHERE id=${gone.id}`;
  /* The claim itself refuses the cancelled session's mail, even before the event change is
     processed: both rows come due and the claim removes them instead of handing them out. */
  await sql`UPDATE mail_outbox SET send_after=NOW()-interval '1 minute' WHERE ref_hiring=${ref} AND kind IN ('hir_training','hir_training_remind')`;
  await hiringClaimable(30);
  assert.equal((await sql`SELECT count(*)::int AS n FROM mail_outbox WHERE ref_hiring=${ref} AND kind IN ('hir_training','hir_training_remind') AND state='approved'`)[0].n, 0, "nothing is claimable for the cancelled session");
  await hiringEventChanged(gone.id);
  assert.equal((await openMail(ref, "hir_training", gone.id)).length, 0, "the assignment email is pulled");
  assert.equal((await openMail(ref, "hir_training_remind", gone.id)).length, 0, "the reminder is pulled");
  await ensureHiringReceipt(ref);
  const receipt = (await sql`SELECT body FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_receipt'`)[0];
  assert.ok(receipt, "a receipt was queued for the applicant");
  const token = receipt.body.match(/#t=([A-Za-z0-9_-]{43})/)[1];
  let progressCookie;
  assert.equal((await H.applicantHiringRedeem.run({ body: { token }, setCookie: c => { progressCookie = c; } })).ok, true);
  const progress = await H.applicantHiringProgress.run({ req: new Request("https://home.badgersupports.org/api", { headers: { cookie: progressCookie } }) });
  assert.equal(progress.application.training.length, 1);
  assert.equal(progress.application.training[0].status, "unavailable", "the status page reports the session as unavailable");
  assert.equal(progress.application.training[0].name, "");
  assert.equal(network, 0);
});

await test("phase 2: a late assignment sends the assignment email and skips the reminder", async () => {
  const { evInstant } = await import("../netlify/lib/evtime.mjs");
  /* The session must start inside the reminder window — more than an hour away,
     less than the 24-hour reminder lead — whenever the suite runs, so its Chicago
     date and start are derived from the current time: 12 hours out, on the hour.
     The fixed candidate times this used before (tomorrow and the day after at
     09:00/12:00/18:00/23:00) qualified only when the suite ran after 13:00
     Chicago time, so every morning run found no session and aborted here. */
  const target = new Date(Date.now() + 12 * 3600000);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(target).map((p) => [p.type, p.value]));
  const soon = { date: `${parts.year}-${parts.month}-${parts.day}`, start: `${parts.hour}:00` };
  const at = Date.parse(evInstant(soon.date, soon.start));
  assert.ok(at - Date.now() > 3600000 && at - Date.now() < 20 * 3600000, "the derived session starts inside the 24-hour reminder window");
  const ref = "suite-hiring-1002";
  const soonEvent = { ...event, id: "training-soon", name: "Fictional Training Soon", date: soon.date, start: soon.start, end: "23:59" };
  await sql`INSERT INTO events(id,data) VALUES(${soonEvent.id},${JSON.stringify(soonEvent)}::jsonb)`;
  await app(ref); await fullFiles(ref);
  await decideAccepted(ref);
  await assignTraining(ref, soonEvent.id);
  assert.equal((await openMail(ref, "hir_training", soonEvent.id)).length, 1, "the assignment email is queued");
  assert.equal((await openMail(ref, "hir_training_remind", soonEvent.id)).length, 0, "no reminder is queued inside its window");
  assert.equal(network, 0);
});

await test("phase 2: the event link rides only for an applicant with a Connect account", async () => {
  const ref = "suite-hiring-1003";
  await app(ref); await fullFiles(ref);
  await decideAccepted(ref);
  await assignTraining(ref, event.id);
  const before = (await openMail(ref, "hir_training", event.id))[0];
  assert.ok(before.body.includes("Fictional Training One"), "the session is named from the saved event: " + before.body);
  assert.ok(/, February \d{1,2}, 2030 · 6:00 PM – 7:00 PM Central Time/.test(before.body), "with its date in words and its Central Time hours: " + before.body);
  assert.ok(before.body.includes("Fictional Room"), "and where it meets");
  assert.ok(!before.body.includes("/#/events/"), "no event link without an account");
  const life = await lifecycle(ref);
  const bound = await H.adminBindHiringAccount.run({ body: { ref, username: MEMBER.u, confirm: "bind-account", reason: "Synthetic bind", expectedRevision: life.revision }, session: SUPER });
  assert.equal(bound.ok, true, JSON.stringify(bound));
  await assignTraining(ref, "training-two");
  const after = (await openMail(ref, "hir_training", "training-two"))[0];
  assert.ok(after.body.includes("https://home.badgersupports.org/#/events/training-two"), "the link is present once the account is bound: " + after.body);
  assert.ok(after.html.includes('<a href="https://home.badgersupports.org/#/events/training-two" style='), "the event link rides in the mail frame's link style once the account is bound");
  assert.ok(after.html.includes('>View the Event</a>'), "under the frame link's own label");
  assert.equal(network, 0);
});

await test("phase 2: changing the cycle's reminder lead time reconciles the queued reminders", async () => {
  const ref = "suite-hiring-1004";
  await app(ref); await fullFiles(ref);
  await decideAccepted(ref);
  await assignTraining(ref, event.id);
  const { readEventOne } = await import("../netlify/lib/evstore.mjs");
  const { evInstant } = await import("../netlify/lib/evtime.mjs");
  const saved = trainingEvent(await readEventOne(event.id));
  const start = Date.parse(evInstant(saved.date, saved.start));
  let reminders = await openMail(ref, "hir_training_remind", event.id);
  assert.equal(reminders.length, 1);
  assert.ok(Math.abs(Date.parse(reminders[0].send_after) - (start - 24 * 3600000)) < 60000, "queued one day before");
  await saveSettings({ reminderHours: 48 });
  reminders = await openMail(ref, "hir_training_remind", event.id);
  assert.equal(reminders.length, 1, "exactly one reminder survives the lead-time change");
  assert.ok(reminders[0].dedupe_key.endsWith(":48"), "it names the new lead time: " + reminders[0].dedupe_key);
  assert.ok(Math.abs(Date.parse(reminders[0].send_after) - (start - 48 * 3600000)) < 60000, "and sends two days before");
  await saveSettings({ reminderHours: 0 });
  assert.equal((await openMail(ref, "hir_training_remind", event.id)).length, 0, "turning reminders off removes the queued reminder");
  await saveSettings({ reminderHours: 24 });
  assert.equal(network, 0);
});
