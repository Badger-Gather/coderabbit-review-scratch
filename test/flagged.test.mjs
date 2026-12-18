/* Flagged SPILL: removed from the supporter path at once, leadership review with UHS consultation,
 * an audited reveal, a Student of Concern link that proves nothing by being opened, and no way back. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, drain, outbox, service, SERVICE, setSettingRaw, wiscAlias } from "./helpers.mjs";
import { newCase, screenAndClear, offer, caseDetail, RC } from "./flow.mjs";

let db; const S = {};
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "paused");
  S.c = await newCase({ email: "fictional.flagged@wisc.edu" });
  await screenAndClear(S.c.caseId);
  await setSettingRaw("mail.mode", "live");
  S.asg = await offer(S.c.caseId, 5);
  const ck = await sessionFor(S.asg[0].email);
  assert.equal((await api("supporter.accept", { id: S.asg[0].id }, { cookie: ck })).ok, true);
  assert.equal((await api("supporter.saveDraft", { id: S.asg[0].id, body: "a fictional draft in progress" }, { cookie: ck })).ok, true);
  await drain();
});
after(async () => { await db.close(); await closeAdmin(); });

test("flagging needs no reason, holds every assignment, suppresses queued mail and alerts leadership minimally", async () => {
  const rc = await sessionFor(RC);
  // Queue a reminder-like message first, so we can see it suppressed.
  await setSettingRaw("mail.mode", "paused");
  const d = await caseDetail(S.c.caseId, rc);
  const changed = await api("coord.changeDeadline", { assignmentId: S.asg[0].id, which: "response", newDue: new Date(Date.now() + 40 * 3600e3).toISOString() }, { cookie: rc });
  assert.equal(changed.ok, true, JSON.stringify(changed));
  // The flag dialog sends an empty note when the coordinator leaves it blank; that must still flag.
  const fresh = await caseDetail(S.c.caseId, rc);
  const f = await api("coord.flag", { caseId: S.c.caseId, version: fresh.case.version, reason: "", urgency: "Urgent" }, { cookie: rc });
  assert.equal(f.ok, true, JSON.stringify(f));
  assert.ok(f.held >= 5);
  const reviewRow = (await sql(`SELECT flag_reason FROM leadership_reviews WHERE case_id = $1`, [S.c.caseId]))[0];
  assert.equal(reviewRow.flag_reason, "", "a flag placed with no note records none");
  const statuses = await sql(`SELECT DISTINCT status FROM assignments WHERE case_id = $1`, [S.c.caseId]);
  assert.deepEqual(statuses.map((s) => s.status), ["held_flagged"]);
  const queued = await sql(`SELECT kind, status FROM outbound_messages WHERE case_id = $1 AND kind = 'deadline_changed'`, [S.c.caseId]);
  assert.equal(queued[0].status, "suppressed");
  await setSettingRaw("mail.mode", "live");
  await drain();
  const alerts = outbox.filter((m) => m.subject.startsWith("A SPILL needs leadership review"));
  assert.equal(alerts.length, 2, "both confirmed leadership reviewers");
  for (const a of alerts) {
    assert.equal(a.text.includes("unsafe"), false, "no flag reason in the alert");
    assert.equal(a.text.includes("far from home"), false, "no SPILL text in the alert");
    assert.equal(a.text.includes("fictional.flagged"), false, "no identity in the alert");
  }
});

test("supporters lose access to the text and every supporter action, but their draft is kept", async () => {
  const ck = await sessionFor(S.asg[0].email);
  const v = await api("supporter.assignment", { id: S.asg[0].id }, { cookie: ck });
  assert.equal(v.assignment.status, "held_flagged");
  assert.equal(v.message, undefined);
  assert.equal((await api("supporter.submit", { id: S.asg[0].id, body: "late text" }, { cookie: ck })).code, "case.flagged");
  const ck2 = await sessionFor(S.asg[1].email);
  assert.equal((await api("supporter.accept", { id: S.asg[1].id }, { cookie: ck2 })).code, "case.flagged");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM response_drafts WHERE assignment_id = $1`, [S.asg[0].id]))[0].n, 1, "draft preserved");
  const rc = await sessionFor(RC);
  assert.equal((await api("coord.recommend", { caseId: S.c.caseId }, { cookie: rc })).code, "case.flagged");
  const d = await caseDetail(S.c.caseId, rc);
  assert.equal((await api("coord.clear", { caseId: S.c.caseId, version: d.case.version }, { cookie: rc })).ok, false);
});

test("a supporter's late email about a flagged SPILL is kept for review only", async () => {
  const offerMsg = outbox.find((m) => m.to === S.asg[0].email && m.subject.startsWith("SPILL offer"));
  const thread = (await sql(`SELECT provider_thread_id FROM outbound_messages WHERE id = $1`, [offerMsg.id]))[0].provider_thread_id;
  const r = await service("mail.inbound", { message: { gmailMessageId: "in-flagged-1", gmailThreadId: thread, from: await wiscAlias(S.asg[0].email), subject: "Re: offer",
    date: new Date().toISOString(), authenticationResults: "dmarc=pass header.from=wisc.edu", plainBody: "Here is my fictional response anyway." } }, SERVICE.mail);
  assert.equal(r.disposition, "triage");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM responses r JOIN assignments a ON a.id = r.assignment_id WHERE a.case_id = $1`, [S.c.caseId]))[0].n, 0);
  assert.equal((await sql(`SELECT restricted FROM triage_items WHERE case_id = $1`, [S.c.caseId]))[0].restricted, true);
});

test("leadership: consult, reveal (audited, address only in the reply), SOC link is not proof, close without return", async () => {
  const pr = await sessionFor("priya.natarajan@example.org");
  const list = await api("lead.list", {}, { cookie: pr });
  assert.equal(list.reviews.length, 1);
  const d = await api("lead.case", { caseId: S.c.caseId }, { cookie: pr });
  assert.equal(d.ok, true);
  assert.ok(d.message.includes("far from home"));
  assert.equal(JSON.stringify(d).includes("fictional.flagged@wisc.edu"), false, "address not in the review payload");
  assert.equal(d.links.socForm, "https://cm.maxient.com/reportingform.php?UnivofWisconsinMadison=&layout_id=2");
  let v = d.review.version;
  assert.equal((await api("lead.assign", { caseId: S.c.caseId, version: v }, { cookie: pr })).ok, true); v++;
  assert.equal((await api("lead.consult", { caseId: S.c.caseId, version: v, status: "completed", contact: "Fictional advisor", outcome: "Fictional outcome" }, { cookie: pr })).ok, true); v++;
  assert.equal((await api("lead.socOpened", { caseId: S.c.caseId }, { cookie: pr })).ok, true); v++;
  let detail = await api("lead.case", { caseId: S.c.caseId }, { cookie: pr });
  assert.equal(detail.review.soc_status, "link_opened", "opening is recorded as opening, not submission");
  const rev = await api("lead.reveal", { caseId: S.c.caseId }, { cookie: pr });
  assert.equal(rev.address, "fictional.flagged@wisc.edu");
  const reveals = await sql(`SELECT * FROM identity_reveals WHERE case_id = $1`, [S.c.caseId]);
  assert.equal(reveals.length, 1);
  assert.equal(JSON.stringify(await sql(`SELECT * FROM audit_log`)).includes("fictional.flagged"), false, "address never in the audit log");
  // A Response Coordinator cannot use the leadership reveal; a supporter cannot read the review.
  assert.equal((await api("lead.reveal", { caseId: S.c.caseId }, { cookie: await sessionFor("sam.okafor@example.org") })).code, "perm.denied");
  detail = await api("lead.case", { caseId: S.c.caseId }, { cookie: pr });
  assert.equal((await api("lead.soc", { caseId: S.c.caseId, version: detail.review.version, status: "submitted_confirmed", note: "Fictional confirmation" }, { cookie: pr })).ok, true);
  detail = await api("lead.case", { caseId: S.c.caseId }, { cookie: pr });
  assert.equal((await api("lead.close", { caseId: S.c.caseId, version: detail.review.version, disposition: "Consulted; no further action (fictional)" }, { cookie: pr })).ok, true);
  const c = (await sql(`SELECT status FROM cases WHERE id = $1`, [S.c.caseId]))[0];
  assert.equal(c.status, "closed_flagged");
  const rc = await sessionFor(RC);
  const cd = await caseDetail(S.c.caseId, rc);
  assert.equal((await api("coord.clear", { caseId: S.c.caseId, version: cd.case.version }, { cookie: rc })).ok, false, "no return to supporters");
});

test("a flag with a note records it for leadership, and a flag with no reason field at all also succeeds", async () => {
  const rc = await sessionFor(RC);
  const noted = await newCase({ email: "fictional.flagged-note@wisc.edu" });
  await screenAndClear(noted.caseId);
  let d = await caseDetail(noted.caseId, rc);
  const f = await api("coord.flag", { caseId: noted.caseId, version: d.case.version, reason: "Fictional: mentions feeling unsafe at home.", urgency: "Urgent" }, { cookie: rc });
  assert.equal(f.ok, true, JSON.stringify(f));
  const row = (await sql(`SELECT flag_reason FROM leadership_reviews WHERE case_id = $1`, [noted.caseId]))[0];
  assert.equal(row.flag_reason, "Fictional: mentions feeling unsafe at home.");
  const pr = await sessionFor("priya.natarajan@example.org");
  const detail = await api("lead.case", { caseId: noted.caseId }, { cookie: pr });
  assert.equal(detail.review.flag_reason, "Fictional: mentions feeling unsafe at home.", "the note shows in the leadership review");

  const bare = await newCase({ email: "fictional.flagged-bare@wisc.edu" });
  await screenAndClear(bare.caseId);
  d = await caseDetail(bare.caseId, rc);
  const g = await api("coord.flag", { caseId: bare.caseId, version: d.case.version, urgency: "Urgent" }, { cookie: rc });
  assert.equal(g.ok, true, JSON.stringify(g));
});
