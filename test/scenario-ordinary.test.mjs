/* Fictional end-to-end: intake → screening → five offers (approved) → acceptances → portal and
 * email responses → review → the chosen responses in one final package → one email + private web view. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, drain, outbox, mailTo, sql, service, SERVICE, cookieValue, setSettingRaw, personId, wiscAlias } from "./helpers.mjs";
import { FICTIONAL_SPILLER, FICTIONAL_MESSAGE } from "../ops/fixtures.mjs";
import { decisionDueAt } from "../site/shared/time.mjs";

let db;
const S = {};

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
  S.rc = await sessionFor("jordan.rivera@example.org");
});
after(async () => { await db.close(); await closeAdmin(); });

test("intake records the case, keeps the address out of case tables, and confirms only after durable receipt", async () => {
  const r = await api("intake.submit", { email: "  Fictional.Spiller.One@WISC.EDU ", message: FICTIONAL_MESSAGE, captchaToken: "ok", nonce: "nonce-ordinary-0001" });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.match(r.receipt.reference, /^SPILL-\d{4}$/);
  S.spillId = r.receipt.reference;
  const c = (await sql(`SELECT * FROM cases WHERE spill_id = $1`, [S.spillId]))[0];
  S.caseId = c.id;
  assert.equal(c.status, "awaiting_screening");
  // No raw address anywhere outside the encrypted identity store.
  const dump = JSON.stringify(await sql(`SELECT * FROM cases`)) + JSON.stringify(await sql(`SELECT * FROM case_messages`)) +
    JSON.stringify(await sql(`SELECT * FROM outbound_messages`)) + JSON.stringify(await sql(`SELECT * FROM case_events`)) + JSON.stringify(await sql(`SELECT * FROM audit_log`));
  assert.equal(dump.toLowerCase().includes(FICTIONAL_SPILLER), false, "address leaked into an ordinary table");
  const ident = (await sql(`SELECT * FROM identity.submitter_identities WHERE case_id = $1`, [c.id]))[0];
  assert.ok(ident.email_enc && !ident.email_enc.includes("@"));
  // A retry with the same nonce returns the same receipt, no second case.
  const again = await api("intake.submit", { email: FICTIONAL_SPILLER, message: FICTIONAL_MESSAGE, captchaToken: "ok", nonce: "nonce-ordinary-0001" });
  assert.equal(again.receipt.reference, S.spillId);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM cases`))[0].n, 1);
  await drain();
  const conf = mailTo(FICTIONAL_SPILLER);
  assert.equal(conf.length, 1);
  assert.match(conf[0].subject, /We received your SPILL/);
  assert.equal(conf[0].text.includes("no actual friends"), false, "confirmation must not repeat the SPILL");
});

test("screening clears only with urgency, topics and a reviewed screened version", async () => {
  const c = await api("coord.case", { caseId: S.caseId }, { cookie: S.rc });
  assert.equal(c.ok, true);
  assert.equal(c.original, FICTIONAL_MESSAGE);
  let v = c.case.version;
  // Nothing changes until the SPILL is someone's: "I'm Working on This" first (claims.mjs).
  const unclaimed = await api("coord.screen", { caseId: S.caseId, version: v, urgency: "Non-Urgent" }, { cookie: S.rc });
  assert.equal(unclaimed.code, "claim.required", JSON.stringify(unclaimed));
  const took = await api("coord.claim", { caseId: S.caseId, version: v }, { cookie: S.rc });
  assert.equal(took.ok, true, JSON.stringify(took));
  v = took.version;
  const early = await api("coord.clear", { caseId: S.caseId, version: v }, { cookie: S.rc });
  assert.equal(early.code, "case.screening_incomplete");
  assert.deepEqual(early.missing, ["urgency", "primary", "screened"], "the refusal names each thing still missing, so the form can point at it");
  const s = await api("coord.screen", { caseId: S.caseId, version: v, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "loneliness-and-isolation",
    screenedText: FICTIONAL_MESSAGE.replace("my club", "a club"), reviewed: true }, { cookie: S.rc });
  assert.equal(s.ok, true, JSON.stringify(s));
  const stale = await api("coord.clear", { caseId: S.caseId, version: v }, { cookie: S.rc });
  assert.equal(stale.code, "version.conflict");
  const cl = await api("coord.clear", { caseId: S.caseId, version: s.version }, { cookie: S.rc });
  assert.equal(cl.ok, true);
  S.version = cl.version;
});

test("five offers are recommended with reasons, proposed, and sent only after coordinator approval", async () => {
  const rec = await api("coord.recommend", { caseId: S.caseId }, { cookie: S.rc });
  assert.equal(rec.ok, true);
  assert.equal(rec.openSlots.length, 5);
  assert.ok(rec.candidates.length >= 5, "fixture has enough supporters");
  assert.ok(rec.candidates.every((c) => c.reasons.summary.includes("primary topic")));
  assert.equal(rec.candidates.some((c) => c.email === "hollis.park@example.org"), false, "unavailable supporter excluded");
  const top5 = rec.candidates.slice(0, 5).map((c) => c.personId);
  const prop = await api("coord.propose", { caseId: S.caseId, version: S.version, personIds: top5 }, { cookie: S.rc });
  assert.equal(prop.ok, true, JSON.stringify(prop));
  assert.equal(prop.created.length, 5);
  assert.deepEqual(prop.created.map((x) => x.split("-").pop()).sort(), ["1", "2", "3", "4", "5"]);
  await drain();
  assert.equal(outbox.filter((m) => m.subject.startsWith("SPILL offer")).length, 0, "nothing sent before approval");
  const detail = await api("coord.case", { caseId: S.caseId }, { cookie: S.rc });
  const ids = detail.assignments.map((a) => a.id);
  // What propose hands back is enough to approve straight away (the portal's one "Send offers" button).
  assert.deepEqual([...prop.createdIds].sort(), [...ids].sort());
  assert.equal(prop.version, detail.case.version);
  const ap = await api("coord.approveDispatch", { caseId: S.caseId, version: detail.case.version, assignmentIds: ids }, { cookie: S.rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  // A second approval of the same proposals is refused and sends nothing more.
  const again = await api("coord.approveDispatch", { caseId: S.caseId, version: detail.case.version + 1, assignmentIds: ids }, { cookie: S.rc });
  assert.equal(again.ok, false);
  await drain();
  const offers = outbox.filter((m) => m.subject.startsWith("SPILL offer"));
  assert.equal(offers.length, 5);
  assert.equal(new Set(offers.map((m) => m.to)).size, 5, "individual offers, one recipient each");
  assert.ok(offers.every((m) => m.html.includes("a club") && !m.html.includes("my club")), "offers carry the screened version");
  const rows = await sql(`SELECT * FROM assignments WHERE case_id = $1`, [S.caseId]);
  const pol = (await sql(`SELECT * FROM deadline_policies WHERE id = $1`, [rows[0].policy_id]))[0];
  for (const a of rows) {
    assert.equal(a.status, "offered");
    assert.ok(a.offer_sent_at && a.decision_due_at);
    // The decision window from the send, moved out of the overnight window when it lands there (G7).
    assert.equal(new Date(a.decision_due_at).toISOString(), decisionDueAt(new Date(a.offer_sent_at), a.decision_hours, pol).toISOString());
    assert.ok([24, 36, 48].includes(a.response_hours));
    assert.equal(a.accepted_at, null);
  }
  S.assignments = rows;
});

test("supporters accept in the portal and by authenticated email; the response clock starts at acceptance", async () => {
  const byEmail = {};
  for (const a of S.assignments) byEmail[(await sql(`SELECT email FROM people WHERE id = $1`, [a.person_id]))[0].email] = a;
  const people = Object.keys(byEmail);
  S.byEmail = byEmail;
  // Three accept in the portal.
  for (const email of people.slice(0, 3)) {
    const ck = await sessionFor(email);
    const a = byEmail[email];
    const view = await api("supporter.assignment", { id: a.id }, { cookie: ck });
    assert.ok(view.message.includes("a club"));
    const r = await api("supporter.accept", { id: a.id }, { cookie: ck });
    assert.equal(r.ok, true, JSON.stringify(r));
    const dup = await api("supporter.accept", { id: a.id }, { cookie: ck });
    assert.equal(dup.alreadyAccepted, true);
    const row = (await sql(`SELECT * FROM assignments WHERE id = $1`, [a.id]))[0];
    assert.equal(Math.round((new Date(row.response_due_at) - new Date(row.accepted_at)) / 3600000), row.response_hours);
  }
  // One declines.
  const declinerEmail = people[3];
  const decl = await api("supporter.decline", { id: byEmail[declinerEmail].id }, { cookie: await sessionFor(declinerEmail) });
  assert.equal(decl.ok, true);
  // One accepts by replying ACCEPT by email (authenticated, correlated by thread).
  const emailer = people[4];
  const offer = outbox.find((m) => m.to === emailer && m.subject.startsWith("SPILL offer"));
  const thread = (await sql(`SELECT provider_thread_id FROM outbound_messages WHERE id = $1`, [offer.id]))[0].provider_thread_id;
  const domain = emailer.split("@")[1];
  const r = await service("mail.inbound", { message: { gmailMessageId: "in-accept-1", gmailThreadId: thread, from: `Supporter <${emailer}>`, to: ["spill@badgersupports.org"],
    subject: `Re: ${offer.subject}`, date: new Date().toISOString(), authenticationResults: `mx.google.com; dkim=pass header.i=@${domain}; spf=pass; dmarc=pass (p=NONE) header.from=${domain}`,
    plainBody: "ACCEPT\n\nOn Tue, Oct 6, 2026 at 9:41 PM Badger SPILL <spill@badgersupports.org> wrote:\n> You've been offered a SPILL" } }, SERVICE.mail);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.disposition, "imported");
  assert.equal((await sql(`SELECT status FROM assignments WHERE id = $1`, [byEmail[emailer].id]))[0].status, "accepted");
  // A forged reply (not DMARC-authenticated) is never filed: from a wisc.edu address it waits in Replies & Exceptions;
  // from anywhere else (this fixture supporter's example.org) it is ignored.
  const forge = (id, from, authenticationResults = "mx.google.com; spf=fail") => service("mail.inbound", { message: { gmailMessageId: id, gmailThreadId: thread, from: `Supporter <${from}>`, to: ["spill@badgersupports.org"],
    subject: "Re: offer", date: new Date().toISOString(), authenticationResults, plainBody: "Here is my response pretending to be them." } }, SERVICE.mail);
  assert.equal((await forge("in-forged-1", emailer)).disposition, "ignored");
  const forgedWisc = await forge("in-forged-2", await wiscAlias(emailer));
  assert.equal(forgedWisc.disposition, "exception");
  // Nor is one whose envelope sender spells out a pass: the receiver's own verdict, dmarc=fail, is what counts.
  const spelt = "dmarc=pass.header.from=wisc.edu@attacker.example";
  const injected = `mx.google.com; dkim=pass header.i=@attacker.example header.s=s1 header.b=abc; spf=pass (google.com: domain of ${spelt} designates 192.0.2.1 as permitted sender) smtp.mailfrom=${spelt}; dmarc=fail (p=none sp=none dis=none) header.from=wisc.edu`;
  assert.equal((await forge("in-forged-3", await wiscAlias(emailer), injected)).disposition, "exception");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM responses WHERE assignment_id = $1`, [byEmail[emailer].id]))[0].n, 0);
  S.emailer = emailer;
});

test("responses arrive by portal and by email into one history and one review queue", async () => {
  const [p1, p2, p3] = Object.keys(S.byEmail).slice(0, 3);
  for (const [i, email] of [p1, p2].entries()) {
    const ck = await sessionFor(email);
    const d = await api("supporter.saveDraft", { id: S.byEmail[email].id, body: "draft text" }, { cookie: ck });
    assert.equal(d.ok, true);
    const r = await api("supporter.submit", { id: S.byEmail[email].id, body: `Fictional portal response ${i + 1}. It sounds like this term has been a lot.` }, { cookie: ck });
    assert.equal(r.ok, true, JSON.stringify(r));
    const rec = await api("supporter.recommend", { id: S.byEmail[email].id, items: [{ resourceId: "mhs-let-s-talk", note: "low-pressure first step" }] }, { cookie: ck });
    assert.equal(rec.ok, true, JSON.stringify(rec));
  }
  // Third and fourth (the email acceptor) respond by email reply, with quoted text removed.
  for (const email of [p3, S.emailer]) {
    const offer = outbox.find((m) => m.to === email && m.subject.startsWith("SPILL offer"));
    const thread = (await sql(`SELECT provider_thread_id FROM outbound_messages WHERE id = $1`, [offer.id]))[0].provider_thread_id;
    const domain = email.split("@")[1];
    if (email === p3) {
      // p3 accepted in the portal already.
    }
    const r = await service("mail.inbound", { message: { gmailMessageId: `in-resp-${email}`, gmailThreadId: thread, from: email, to: ["spill@badgersupports.org"], subject: `Re: ${offer.subject}`,
      date: new Date().toISOString(), authenticationResults: `dmarc=pass (p=QUARANTINE) header.from=${domain}`,
      plainBody: `Fictional emailed response from ${email.split("@")[0]}. You're not alone in this.\n\n-- \nSent from my phone\n\nOn Tue wrote:\n> quoted offer text` } }, SERVICE.mail);
    assert.equal(r.disposition, "imported", JSON.stringify(r));
  }
  const resp = await sql(`SELECT r.*, a.case_id FROM responses r JOIN assignments a ON a.id = r.assignment_id WHERE a.case_id = $1`, [S.caseId]);
  assert.equal(resp.length, 4);
  assert.ok(resp.filter((r) => r.source === "email").every((r) => !r.body.includes("quoted offer text") && !r.body.includes("Sent from my phone")));
  // A duplicate delivery of the same inbound message is ignored.
  const offer = outbox.find((m) => m.to === S.emailer && m.subject.startsWith("SPILL offer"));
  const thread = (await sql(`SELECT provider_thread_id FROM outbound_messages WHERE id = $1`, [offer.id]))[0].provider_thread_id;
  const dup = await service("mail.inbound", { message: { gmailMessageId: `in-resp-${S.emailer}`, gmailThreadId: thread, from: S.emailer, subject: "dup", plainBody: "x" } }, SERVICE.mail);
  assert.equal(dup.disposition, "duplicate");
  S.responses = resp;
});

test("review: revision request, then approval; the package takes the responses the coordinator chooses; approval binds the content", async () => {
  const rc = S.rc;
  const [first, ...rest] = S.responses;
  const rv = await api("coord.review.revise", { responseId: first.id, feedback: "Please add one gentle next step." }, { cookie: rc });
  assert.equal(rv.ok, true);
  await drain();
  const reviser = (await sql(`SELECT p.email FROM assignments a JOIN people p ON p.id = a.person_id WHERE a.id = $1`, [first.assignment_id]))[0].email;
  assert.ok(mailTo(reviser).some((m) => m.subject.startsWith("Revision requested")));
  const ck = await sessionFor(reviser);
  const sub = await api("supporter.submit", { id: first.assignment_id, body: "Fictional revised response with a gentle next step: try one small dinner invite." }, { cookie: ck });
  assert.equal(sub.ok, true, JSON.stringify(sub));
  const latest = await sql(`SELECT r.* FROM responses r JOIN assignments a ON a.id = r.assignment_id WHERE a.case_id = $1 AND r.review_status = 'pending'`, [S.caseId]);
  assert.equal(latest.length, 4);
  for (const r of latest) assert.equal((await api("coord.review.approve", { responseId: r.id }, { cookie: rc })).ok, true);
  let c = await api("coord.case", { caseId: S.caseId }, { cookie: rc });
  const approved = c.responses.filter((r) => r.reviewStatus === "approved").map((r) => r.id);
  assert.equal(approved.length, 4);
  assert.equal(c.case.stage, "ready_to_compile", "approved responses waiting make the SPILL ready to compile");
  const none = await api("coord.package.compose", { caseId: S.caseId, version: c.case.version, responseIds: [], resources: [] }, { cookie: rc });
  assert.equal(none.code, "package.needs_responses", "a package with nothing chosen is refused");
  const two = await api("coord.package.compose", { caseId: S.caseId, version: c.case.version, responseIds: approved.slice(0, 2), resources: [] }, { cookie: rc });
  assert.equal(two.ok, true, "two of the four may be chosen — the count is the coordinator's");
  c = await api("coord.case", { caseId: S.caseId }, { cookie: rc });
  const comp = await api("coord.package.compose", { caseId: S.caseId, version: c.case.version, responseIds: approved.slice(0, 3),
    resources: [{ resourceId: "mhs-let-s-talk", note: "A first conversation, no appointment needed." }, { resourceId: "wisconsin-union-involvement" }], note: "Fictional coordinator note." }, { cookie: rc });
  assert.equal(comp.ok, true, JSON.stringify(comp));
  c = await api("coord.case", { caseId: S.caseId }, { cookie: rc });
  assert.equal(c.case.stage, "final_ready", "a saved package waiting for approval is its own stage, not 'ready to compile' again");
  const pv = await api("coord.package.preview", { packageId: comp.packageId }, { cookie: rc });
  assert.equal(pv.ok, true);
  assert.ok(pv.email.html.includes("Let’s Talk"));
  c = await api("coord.case", { caseId: S.caseId }, { cookie: rc });
  const bad = await api("coord.package.approve", { packageId: comp.packageId, contentHash: "0".repeat(64), previewToken: pv.previewToken, version: c.case.version }, { cookie: rc });
  assert.equal(bad.code, "package.changed");
  const ok = await api("coord.package.approve", { packageId: comp.packageId, contentHash: pv.contentHash, previewToken: pv.previewToken, version: c.case.version }, { cookie: rc });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  // Editing after approval invalidates it.
  c = await api("coord.case", { caseId: S.caseId }, { cookie: rc });
  const comp2 = await api("coord.package.compose", { caseId: S.caseId, version: c.case.version, responseIds: approved.slice(0, 3), resources: [{ resourceId: "mhs-let-s-talk" }], note: "Changed note." }, { cookie: rc });
  assert.equal(comp2.ok, true);
  c = await api("coord.case", { caseId: S.caseId }, { cookie: rc });
  assert.equal(c.case.status, "cleared", "approval invalidated by the edit");
  const send0 = await api("coord.package.send", { packageId: comp2.packageId, version: c.case.version }, { cookie: rc });
  assert.equal(send0.code, "package.not_approved");
  const pv2 = await api("coord.package.preview", { packageId: comp2.packageId }, { cookie: rc });
  assert.equal((await api("coord.package.approve", { packageId: comp2.packageId, contentHash: pv2.contentHash, previewToken: pv2.previewToken, version: c.case.version }, { cookie: rc })).ok, true);
  S.packageId = comp2.packageId;
});

test("final send: one email with three responses and resources, then the private view shows the same package", async () => {
  const rc = S.rc;
  let c = await api("coord.case", { caseId: S.caseId }, { cookie: rc });
  const send = await api("coord.package.send", { packageId: S.packageId, version: c.case.version }, { cookie: rc });
  assert.equal(send.ok, true, JSON.stringify(send));
  c = await api("coord.case", { caseId: S.caseId }, { cookie: rc });
  const twice = await api("coord.package.send", { packageId: S.packageId, version: c.case.version }, { cookie: rc });
  assert.equal(twice.ok, false, "a second send is refused");
  await drain();
  const finals = mailTo("fictional.spiller.one@wisc.edu").filter((m) => m.subject.startsWith("Your Badger SPILL responses"));
  assert.equal(finals.length, 1);
  const f = finals[0];
  assert.equal((f.text.match(/RESPONSE \d/g) || []).length, 3);
  assert.ok(f.text.includes("Let’s Talk"));
  // One 1 × 1 picture, the open count's (netlify/lib/mail/opens.mjs): it names the template and a signed code, nothing
  // about the case or the SPILLer.
  const pictures = f.html.match(/<img[^>]+width="1"[^>]*>/g) || [];
  assert.equal(pictures.length, 1);
  assert.match(pictures[0], /src="http:\/\/localhost:8888\/api\/public\/open\/final_response\/[A-Za-z0-9_-]{32}\.gif"/);
  assert.ok(!pictures[0].includes(S.caseId) && !f.html.includes("track"), "nothing that says whose email it is");
  const link = /\/response\/#t=([A-Za-z0-9_-]+)/.exec(f.text)[1];
  c = await api("coord.case", { caseId: S.caseId }, { cookie: rc });
  assert.equal(c.case.status, "closed");
  assert.equal(c.assignments.filter((a) => a.status === "included").length, 3);
  // Exchange the private token; view; another recipient's cookie cannot see it.
  const ex = await api("recipient.exchange", { token: link });
  assert.equal(ex.ok, true);
  const ck = cookieValue(ex.setCookies, "__Host-spill_rcpt");
  const view = await api("recipient.view", {}, { cookie: ck });
  assert.equal(view.ok, true);
  assert.equal(view.view.responses.length, 3);
  for (const r of view.view.responses) assert.ok(f.text.includes(r.body.split("\n")[0]), "web view matches the email");
  const tampered = await api("recipient.exchange", { token: link.slice(0, -2) + "zz" });
  assert.equal(tampered.code, "link.invalid");
  const noCookie = await api("recipient.view", {});
  assert.equal(noCookie.code, "recipient.session_expired");
  // Opening the link changed nothing about the case.
  const after = await api("coord.case", { caseId: S.caseId }, { cookie: rc });
  assert.equal(after.case.version, c.case.version);
});

test("a SPILLer's reply after delivery goes to coordinator triage and is never forwarded", async () => {
  const f = mailTo("fictional.spiller.one@wisc.edu").find((m) => m.subject.startsWith("Your Badger SPILL responses"));
  const thread = (await sql(`SELECT provider_thread_id FROM outbound_messages WHERE id = $1`, [f.id]))[0].provider_thread_id;
  const before = outbox.length;
  const r = await service("mail.inbound", { message: { gmailMessageId: "in-spiller-reply", gmailThreadId: thread, from: "fictional.spiller.one@wisc.edu", to: ["spill@badgersupports.org"],
    subject: "Re: Your Badger SPILL responses", date: new Date().toISOString(), authenticationResults: "dmarc=pass header.from=wisc.edu", plainBody: "Thank you, this helped a lot." } }, SERVICE.mail);
  assert.equal(r.disposition, "triage");
  const t = await sql(`SELECT * FROM triage_items WHERE case_id = $1`, [S.caseId]);
  assert.equal(t.length, 1);
  assert.equal(t[0].kind, "recipient_reply");
  const inb = await sql(`SELECT * FROM inbound_messages WHERE provider_message_id = 'in-spiller-reply'`);
  assert.equal(JSON.stringify(inb).includes("fictional.spiller.one"), false, "SPILLer address not stored");
  await drain();
  assert.equal(outbox.length, before, "nothing was sent in response");
  const caseNow = (await sql(`SELECT status FROM cases WHERE id = $1`, [S.caseId]))[0];
  assert.equal(caseNow.status, "closed", "reply does not reopen the case");
});
