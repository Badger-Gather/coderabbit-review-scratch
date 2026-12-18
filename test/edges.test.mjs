/* Workflow edges: decline → linked replacement, return, not usable, early/late/unmatched replies,
 * shortage surfaced; content drafts, conflicts, publish, rollback and pinned versions; resource
 * withdrawal; readiness events and year rollover; workbook reports carry no SPILLer identity. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, drain, outbox, service, SERVICE, setSettingRaw, personId, wiscAlias } from "./helpers.mjs";
import { newCase, screenAndClear, offer, caseDetail, acceptAndRespond, approveAllPending, RC } from "./flow.mjs";

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live"); });
after(async () => { await db.close(); await closeAdmin(); });

test("decline and return create linked replacements in the same slot; history is kept; shortage is surfaced", async () => {
  const c = await newCase();
  await screenAndClear(c.caseId);
  const asg = await offer(c.caseId, 5);
  const rc = await sessionFor(RC);
  assert.equal((await api("supporter.decline", { id: asg[0].id }, { cookie: await sessionFor(asg[0].email) })).ok, true);
  await acceptAndRespond(asg[1]);
  const ck2 = await sessionFor(asg[2].email);
  assert.equal((await api("supporter.accept", { id: asg[2].id }, { cookie: ck2 })).ok, true);
  assert.equal((await api("supporter.return", { id: asg[2].id }, { cookie: ck2 })).ok, true);
  const rec = await api("coord.recommend", { caseId: c.caseId }, { cookie: rc });
  // Since the decline-pause build (18 November 2026) the declined slot is not open: the decline pre-filled
  // it with the next ranked candidate as a proposal. Only the returned slot still waits for a person.
  assert.deepEqual(rec.openSlots.map((s) => [s.slot, s.type]), [[3, "Replacement"]]);
  assert.equal(rec.candidates.some((x) => asg.some((a) => a.person_id === x.personId)), false, "nobody with history on this SPILL");
  let d = await caseDetail(c.caseId, rc);
  const prefilled = d.assignments.find((a) => /-A1$/.test(a.assignmentId));
  assert.ok(prefilled && prefilled.status === "proposed" && prefilled.reasons.prefilled, "the freed slot was pre-filled as a proposal");
  const p = await api("coord.propose", { caseId: c.caseId, version: d.case.version, personIds: rec.candidates.slice(0, rec.openSlots.length).map((x) => x.personId) }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.ok(p.created.some((id) => /-R1$/.test(id)), JSON.stringify(p.created));
  const rows = await sql(`SELECT assignment_id, status, replaces_id FROM assignments WHERE case_id = $1 ORDER BY created_at`, [c.caseId]);
  assert.ok(rows.find((r) => /-A1$/.test(r.assignment_id)).replaces_id, "replacement linked to the declined offer");
  assert.equal(rows.length, 7, "original history kept");
  // Not usable → replacement needed again.
  d = await caseDetail(c.caseId, rc);
  const r1 = d.responses.find((r) => r.assignmentId === asg[1].id);
  assert.equal((await api("coord.review.notUsable", { responseId: r1.id, reason: "Fictional: off-topic" }, { cookie: rc })).ok, true);
  const rec2 = await api("coord.recommend", { caseId: c.caseId }, { cookie: rc });
  assert.ok(rec2.openSlots.some((s) => s.slot === 2 && s.type === "Replacement"));
});

test("an emailed response before acceptance goes to exceptions; the coordinator can file it; unmatched mail is held, from wisc.edu only", async () => {
  const c = await newCase();
  await screenAndClear(c.caseId);
  const asg = await offer(c.caseId, 1);
  const a = asg[0];
  const offerMsg = outbox.find((m) => m.to === a.email && m.subject === `SPILL offer ${a.assignment_id}`);
  const thread = (await sql(`SELECT provider_thread_id FROM outbound_messages WHERE id = $1`, [offerMsg.id]))[0].provider_thread_id;
  const early = await service("mail.inbound", { message: { gmailMessageId: "early-1", gmailThreadId: thread, from: await wiscAlias(a.email), subject: "Re: offer", date: new Date().toISOString(),
    authenticationResults: "dmarc=pass header.from=wisc.edu", plainBody: "Here is my fictional response, sent before accepting." } }, SERVICE.mail);
  assert.equal(early.disposition, "exception");
  const ex = (await sql(`SELECT * FROM inbound_messages WHERE provider_message_id = 'early-1'`))[0];
  assert.equal(ex.classification, "early_response");
  const rc = await sessionFor(RC);
  const t = await api("coord.triage", {}, { cookie: rc });
  assert.ok(t.exceptions.some((e) => e.id === ex.id));
  assert.equal((await api("coord.inbound.resolve", { id: ex.id, resolution: "file_response" }, { cookie: rc })).ok, true);
  const st = (await sql(`SELECT status, accepted_at FROM assignments WHERE id = $1`, [a.id]))[0];
  assert.equal(st.status, "submitted");
  assert.ok(st.accepted_at);
  const unmatched = await service("mail.inbound", { message: { gmailMessageId: "stray-1", from: "fictional.someone@wisc.edu", subject: "Question about SPILL-0001", date: new Date().toISOString(), plainBody: "Hello?" } }, SERVICE.mail);
  assert.equal(unmatched.disposition, "exception", "a typed SPILL number is not correlation");
  // From outside wisc.edu the same mail never reaches Replies & Exceptions, and nothing of it is kept.
  const outside = await service("mail.inbound", { message: { gmailMessageId: "stray-2", from: "Someone <someone@example.net>", subject: "Question about SPILL-0001", date: new Date().toISOString(), plainBody: "Hello?" } }, SERVICE.mail);
  assert.deepEqual([outside.disposition, outside.label], ["ignored", "SPILL/Ignored"]);
  const kept = (await sql(`SELECT status, body_text, case_id FROM inbound_messages WHERE provider_message_id = 'stray-2'`))[0];
  assert.deepEqual([kept.status, kept.body_text, kept.case_id], ["ignored", "", null]);
  const listed = await api("coord.triage", {}, { cookie: rc });
  assert.ok(listed.exceptions.some((e) => e.subject === "Question about SPILL-0001"));
  assert.equal(listed.exceptions.filter((e) => e.subject === "Question about SPILL-0001").length, 1, "only the wisc.edu one is listed");
  // A lookalike domain is outside too.
  const lookalike = await service("mail.inbound", { message: { gmailMessageId: "stray-3", from: "someone@cs.wisc.edu", subject: "Hi", date: new Date().toISOString(), plainBody: "Hello?" } }, SERVICE.mail);
  assert.equal(lookalike.disposition, "ignored");
  const auto = await service("mail.inbound", { message: { gmailMessageId: "ooo-1", from: a.email, subject: "Automatic reply: away", autoSubmitted: "auto-replied", plainBody: "away" } }, SERVICE.mail);
  assert.equal(auto.disposition, "ignored");
});

async function setEnv(vars) {
  for (const [k, v] of Object.entries(vars)) { if (v === null) delete process.env[k]; else process.env[k] = v; }
  (await import("../netlify/lib/config.mjs")).resetConfig();
}

test("Replies & Exceptions says whether the reply channel is live, from the Mail Transport's check-ins", async () => {
  const rc = await sessionFor(RC);
  assert.equal((await api("coord.triage", {}, { cookie: rc })).replyChannelLive, false,
    "the rig's mail goes to the sink, which never checks in and reads no inbox: not live");
  await setEnv({ SPILL_MAIL_TRANSPORT: "apps_script" });
  try {
    assert.equal((await api("coord.triage", {}, { cookie: rc })).replyChannelLive, false, "a transport that has never checked in");
    assert.equal((await service("mail.claim", { max: 1 }, SERVICE.mail)).ok, true);
    assert.equal((await api("coord.triage", {}, { cookie: rc })).replyChannelLive, true, "it checked in: replies are being filed");
    await sql(`UPDATE integration_status SET last_success_at = NOW() - INTERVAL '2 hours' WHERE component = 'apps-script.mail-transport.claim'`);
    assert.equal((await api("coord.triage", {}, { cookie: rc })).replyChannelLive, false, "the check-in went stale");
  } finally {
    await setEnv({ SPILL_MAIL_TRANSPORT: null });
  }
});

test("content: a publishing Save conflicts on a stale base and writes nothing, validates, rollback restores, sent mail keeps its version", async () => {
  const casey = await sessionFor("casey.kim@example.org");
  const { digest } = await import("../netlify/lib/content.mjs");
  const base = digest("Need to vent?");
  const pub = await api("editor.save", { scope: "site", changes: { "home.title": { value: "Need to vent!", base } } }, { cookie: casey });
  assert.equal(pub.ok, true, JSON.stringify(pub));
  assert.equal(pub.published, true, JSON.stringify(pub));
  // A second Save of the same key from the stale base conflicts, and a publishing Save is all or
  // nothing: the subtitle sent with it is not written either.
  const tagBase = digest("Spill it to a fellow Badger");
  const second = await api("editor.save", { scope: "site", changes: { "home.subtitle": { value: "A fictional subtitle", base: tagBase }, "home.title": { value: "Someone else's title", base } } }, { cookie: casey });
  assert.equal(second.applied, 0);
  assert.equal(second.conflicts.length, 1, "the same key edited from a stale base conflicts");
  assert.equal(second.conflicts[0].key, "home.title");
  // HTML is refused at publish, and nothing goes live.
  assert.equal((await api("editor.save", { scope: "site", changes: { "home.intro": { value: "<script>alert(1)</script>" } } }, { cookie: casey })).code, "content.invalid");
  let st = await api("editor.state", { scope: "site" }, { cookie: casey });
  assert.equal(st.published.data["home.title"], "Need to vent!");
  const pub2 = await api("editor.save", { scope: "site", changes: { "home.subtitle": { value: "A fictional subtitle" } } }, { cookie: casey });
  assert.equal(pub2.ok, true, JSON.stringify(pub2));
  const bundle = await (await import("./helpers.mjs")).get("/api/public/bundle");
  const b = await bundle.json();
  assert.equal(b.content["home.title"], "Need to vent!");
  assert.equal(b.content["home.subtitle"], "A fictional subtitle");
  // A theme with unreadable contrast cannot be published.
  assert.equal((await api("editor.save", { scope: "theme", changes: { "tokens.color.ink": { value: "#f0f0f0" } } }, { cookie: casey })).code, "content.contrast");
  // An email template that loses a required section cannot be published.
  const { TEMPLATES } = await import("../site/shared/email-templates.mjs");
  const broken = { ...TEMPLATES.final_response, blocks: TEMPLATES.final_response.blocks.filter((x) => x.type !== "responses") };
  assert.equal((await api("editor.save", { scope: "email", changes: { "templates.final_response": { value: broken } } }, { cookie: casey })).code, "content.invalid");
  // A valid subject change publishes by Save; a message queued before it keeps the old subject.
  await setSettingRaw("mail.mode", "paused");
  const before = await newCase({ email: "fictional.pinned@wisc.edu" });
  const edited = { ...TEMPLATES.intake_confirmation, subject: "Fictional new subject ({{spill_id}})" };
  const ep = await api("editor.save", { scope: "email", changes: { "templates.intake_confirmation": { value: edited } } }, { cookie: casey });
  assert.equal(ep.ok, true, JSON.stringify(ep));
  assert.equal(ep.published, true, JSON.stringify(ep));
  await newCase({ email: "fictional.after@wisc.edu" });
  await setSettingRaw("mail.mode", "live");
  await drain();
  assert.match(outbox.find((m) => m.to === "fictional.pinned@wisc.edu").subject, /^We received your SPILL/);
  assert.match(outbox.find((m) => m.to === "fictional.after@wisc.edu").subject, /^Fictional new subject/);
  // Rollback publishes a new version equal to an old one; history is kept.
  const hist = await api("editor.state", { scope: "email" }, { cookie: casey });
  const rb = await api("editor.rollback", { scope: "email", toVersion: 1, expectedVersion: hist.published.version }, { cookie: casey });
  assert.equal(rb.ok, true);
  const h2 = await api("editor.state", { scope: "email" }, { cookie: casey });
  assert.equal(h2.history[0].source, "rollback");
  assert.deepEqual(h2.published.data, {});
  // A stale Restore is refused.
  assert.equal((await api("editor.rollback", { scope: "email", toVersion: 2, expectedVersion: hist.published.version }, { cookie: casey })).code, "version.conflict");
});

test("resources: a withdrawn resource is never offered again and blocks an unsent package; history keeps its copy", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { applyExport } = await import("../netlify/lib/domain/resources.mjs");
  const { FIXTURE_RESOURCES, fixtureExport } = await import("../ops/fixtures.mjs");
  const c = await newCase();
  await screenAndClear(c.caseId);
  const asg = await offer(c.caseId, 3);
  for (const a of asg) await acceptAndRespond(a);
  await approveAllPending(c.caseId);
  const rc = await sessionFor(RC);
  let d = await caseDetail(c.caseId, rc);
  const ids = d.responses.filter((r) => r.reviewStatus === "approved").map((r) => r.id);
  const comp = await api("coord.package.compose", { caseId: c.caseId, version: d.case.version, responseIds: ids, resources: [{ resourceId: "osas" }] }, { cookie: rc });
  assert.equal(comp.ok, true);
  await tx((t) => applyExport(t, fixtureExport(FIXTURE_RESOURCES.filter((r) => r.id !== "osas"), { version: "fixture-v2" })));
  const pv = await api("coord.package.preview", { packageId: comp.packageId }, { cookie: rc });
  assert.equal(pv.web.resources[0].withdrawn, true);
  d = await caseDetail(c.caseId, rc);
  assert.equal((await api("coord.package.approve", { packageId: comp.packageId, contentHash: pv.contentHash, previewToken: pv.previewToken, version: d.case.version }, { cookie: rc })).code, "package.resource_withdrawn");
  const search = await api("resources.search", { q: "student assistance" }, { cookie: rc });
  assert.equal(search.resources.some((r) => r.id === "osas"), false);
  const pub = await (await (await import("./helpers.mjs")).get("/api/public/resources")).json();
  assert.equal(pub.resources.some((r) => r.id === "osas"), false);
  // An empty export when resources are approved is a failure, not a silent wipe.
  await assert.rejects(() => tx((t) => applyExport(t, { ...fixtureExport([]), publication: { count: 5 } })));
});

test("readiness events apply once, hold until the person is linked, and last year's evidence does not renew this year", async () => {
  const ev = { sourceEventId: "admin:form:Agreement:row:9:2026-09-01T10:00:00Z", kind: "agreement", email: "new.applicant@example.org", occurredAt: "2026-09-01T15:00:00Z" };
  let r = await service("readiness.events", { events: [ev] }, SERVICE.sync);
  assert.equal(r.results[0].status, "held_unlinked");
  r = await service("readiness.events", { events: [ev] }, SERVICE.sync);
  assert.equal(r.results[0].status, "duplicate");
  const { tx } = await import("../netlify/lib/db.mjs");
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  const { person } = await tx((t) => applyIntranetPerson(t, { sub: "sub_fx_newapplicant", email: "new.applicant@example.org", name: "New Applicant", spillRoles: ["SPILL Student Supporter"], active: true }));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM readiness_events WHERE person_id = $1`, [person.id]))[0].n, 1, "held event linked");
  // Year rollover is blocked while any SPILL is open.
  const mc = await sessionFor("morgan.lee@example.org");
  assert.equal((await api("member.startYear", { label: "2027-28" }, { cookie: mc })).code, "membership.year_blocked");
  await sql(`UPDATE cases SET status = 'closed'`);
  const sy = await api("member.startYear", { label: "2027-28" }, { cookie: mc });
  assert.equal(sy.ok, true, JSON.stringify(sy));
  const alex = await personId("alex.moreno@example.org");
  const rd = await api("member.person", { personId: alex }, { cookie: mc });
  assert.equal(rd.readiness.annualStatus, "Renewal Required");
  assert.equal(rd.readiness.participation, "Returning");
  assert.equal(rd.readiness.requirements.agreement.done, false, "old evidence does not satisfy the new year");
  assert.equal(rd.years.length, 2, "previous year kept");
  await sql(`UPDATE program_years SET is_current = FALSE WHERE label = '2027-28'`);
  await sql(`UPDATE program_years SET is_current = TRUE WHERE label = '2026-27'`);
});

test("workbook reports: no SPILLer address anywhere, no SPILL IDs in Membership, and acks are recorded", async () => {
  const pull = await service("sync.pull", { cursor: null, limit: 2000 }, SERVICE.sync);
  assert.equal(pull.ok, true);
  const dump = JSON.stringify(pull);
  assert.equal(/fictional\.[a-z.]+@(wisc\.edu|badgersupports\.org)/.test(dump), false, "no SPILLer address in any report");
  const mem = pull.changes.filter((c) => c.topic === "membership_report");
  assert.ok(mem.length > 0);
  assert.equal(/SPILL-\d{4}/.test(JSON.stringify(mem)), false, "Membership & Roster carries no SPILL IDs");
  assert.ok(pull.changes.some((c) => c.topic === "case_report" && c.row && c.row["SPILL ID"]));
  assert.equal((await service("sync.ack", { cursor: pull.cursor, topics: ["case_report"], appliedCount: 3 }, SERVICE.sync)).ok, true);
  const cur = await sql(`SELECT acked_seq FROM sync_cursors WHERE consumer = 'workbook-sync' AND topic = 'case_report'`);
  assert.equal(String(cur[0].acked_seq), pull.cursor);
  const snap = await service("sync.snapshot", { topic: "assignment_report" }, SERVICE.sync);
  assert.ok(snap.total > 0);
});
