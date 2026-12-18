/* Master admin sign-in, testing mode, the optional feedback on the private response page, and the
 * homepage's training sessions. Fictional accounts and data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sessionFor, setSettingRaw, drain, outbox, sql, cookieValue, get, service, SERVICE } from "./helpers.mjs";
import { caseReadyToSend, caseDetail, newCase, screenAndClear, RC } from "./flow.mjs";

let db;

// Fictional values only. The account name is an address, as the owner's is.
const ACCOUNT = "fictional.master@example.org";
const PASSWORD = "fictional-password-1";

async function masterEnv(names) {
  process.env.SPILL_MASTER_ADMINS = names;
  (await import("../netlify/lib/config.mjs")).resetConfig();
  return import("../netlify/lib/master.mjs");
}

before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  delete process.env.SPILL_TESTING_ALLOWED;
  db = await freshDatabase();
  await loadApp();
  await seed();
  await seedMasterAccount(ACCOUNT, PASSWORD);
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
  // Not this suite's subject: the monthly assignment cap, seeded at 1 (migration 085),
  // would stop the repeat offers below, so the suite turns it off.
  await setSettingRaw("matching.max_assignments_per_month", 0);

});
after(async () => { await db.close(); await closeAdmin(); });

const bundle = async () => (await get("/api/public/bundle")).json();
let password = PASSWORD;
// The sign-in rate limits (ten tries per network per 15 minutes) are spent by the refusal tests: forget
// them so the later tests can sign in.
async function signInMaster() {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  const r = await api("auth.master", { user: ACCOUNT, password });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, "__Host-spill_staff");
}

/* ---------------------------------------------------------------- master admin sign-in */

test("master sign-in: nothing on the public pages mentions it, and an account with no row yet is refused like any failure", async () => {
  assert.equal((await bundle()).auth, undefined, "the public bundle doesn't advertise master sign-in");
  // No row yet: the password door refuses, exactly as for a wrong password. A row is made by an
  // activation code, never by a password (test/master-codes.test.mjs covers it end to end).
  await sql(`DELETE FROM master_accounts WHERE account = $1`, [ACCOUNT]);
  const r = await api("auth.master", { user: ACCOUNT, password: PASSWORD });
  assert.deepEqual([r.status, r.code], [401, "auth.master_failed"]);
  await seedMasterAccount(ACCOUNT, PASSWORD);
  await sql(`DELETE FROM audit_log WHERE action = 'auth.master_refused'`);   // the refusal count below starts clean
  await masterEnv("");
  assert.deepEqual((await api("auth.master", { user: ACCOUNT, password: PASSWORD })).missing, ["SPILL_MASTER_ADMINS"]);
  await masterEnv(ACCOUNT);
});

test("master sign-in: the account password opens a session with every capability; failures all look alike", async () => {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  const wrongPw = await api("auth.master", { user: ACCOUNT, password: "not-the-password" });
  const unknown = await api("auth.master", { user: "nobody@example.org", password: PASSWORD });
  const empty = await api("auth.master", { user: ACCOUNT, password: "" });
  for (const r of [wrongPw, unknown, empty]) assert.deepEqual([r.status, r.code], [401, "auth.master_failed"]);

  const ck = await signInMaster();
  const me = await api("me", {}, { cookie: ck });
  assert.equal(me.ok, true);
  assert.equal(me.master, true);
  assert.ok(me.caps.includes("testing.manage") && me.caps.includes("case.queue") && me.caps.includes("content.publish") && me.caps.includes("master.password"));
  assert.equal(me.person.email, "", "the reserved address is never shown");
  assert.equal(me.person.name, ACCOUNT);
  assert.equal(me.stage, undefined, "a master account has no supporter stage");
  // Upper case and spaces in the name are forgiven.
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  assert.equal((await api("auth.master", { user: `  ${ACCOUNT.toUpperCase()} `, password: PASSWORD })).ok, true);

  const row = (await sql(`SELECT * FROM master_accounts WHERE account = $1`, [ACCOUNT]))[0];
  assert.ok(row.password_hash.startsWith("scrypt$") && !row.password_hash.includes(PASSWORD), "only a hash is stored");
  const refused = await sql(`SELECT details FROM audit_log WHERE action = 'auth.master_refused'`);
  assert.equal(refused.length, 3);
  assert.equal(JSON.stringify(refused).includes(PASSWORD) || JSON.stringify(refused).includes("not-the-password"), false, "no password in the audit log");
  const p = (await sql(`SELECT email FROM people WHERE master_user = $1`, [ACCOUNT]))[0];
  assert.match(p.email, /^master-[0-9a-f]{16}@master-admin\.invalid$/, "never the account's own address");
});

test("changing the password ends the other sessions, and the old password stops working", async () => {
  const other = await signInMaster();
  const ck = await signInMaster();
  assert.equal((await api("auth.master.password", { current: "wrong-one", next: "fictional-new-2" }, { cookie: ck })).code, "master.current_wrong");
  assert.equal((await api("auth.master.password", { current: password, next: "short" }, { cookie: ck })).code, "master.password_short");
  assert.equal((await api("auth.master.password", { current: password, next: password }, { cookie: ck })).code, "master.password_same");
  assert.equal((await api("auth.master.password", { current: password, next: "fictional-new-2" }, { cookie: ck })).ok, true);
  assert.equal((await api("me", {}, { cookie: ck })).ok, true, "this session carries on");
  assert.equal((await api("me", {}, { cookie: other })).code, "auth.expired", "the other session ended");
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  assert.equal((await api("auth.master", { user: ACCOUNT, password })).code, "auth.master_failed", "the old password no longer works");
  password = "fictional-new-2";
  await signInMaster();
  // A forgotten password is recovered with a one-time code, not a new starting password
  // (test/master-codes.test.mjs covers both recovery routes end to end).
  // Only a master account can use the change-password action.
  const staff = await sessionFor(RC);
  assert.equal((await api("auth.master.password", { current: "x", next: "fictional-new-5" }, { cookie: staff })).code, "perm.denied");
});

test("a master account is never matched, never on a report, and holds no supporter record", async () => {
  const p = (await sql(`SELECT id, account_kind, intranet_active FROM people WHERE master_user = $1`, [ACCOUNT]))[0];
  assert.deepEqual([p.account_kind, p.intranet_active], ["master", false]);
  assert.equal((await sql(`SELECT 1 FROM supporters WHERE person_id = $1`, [p.id])).length, 0);
  // A Connect account carrying the master row's address is refused, not handed the master row.
  const { masterAddress } = await import("../netlify/lib/master.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  await assert.rejects(tx((t) => applyIntranetPerson(t, { sub: "sub_fictional_claimant", email: masterAddress(ACCOUNT), name: "Fictional Claimant",
    spillRoles: ["Associate Director of Badger SPILL"], active: true })), { code: "people.address_clash" });
  const still = (await sql(`SELECT intranet_subject, account_kind FROM people WHERE id = $1`, [p.id]))[0];
  assert.deepEqual([still.intranet_subject, still.account_kind], [null, "master"]);
});

test("more than two master accounts, or a malformed name, turns master sign-in off entirely", async () => {
  let m = await masterEnv(`${ACCOUNT}, b@example.org, c@example.org`);
  assert.equal(m.masterSigninAvailable(), false);
  assert.equal((await api("auth.master", { user: ACCOUNT, password })).code, "config.missing");
  m = await masterEnv(`${ACCOUNT}, not a name!`);
  assert.equal(m.masterSigninAvailable(), false);
  m = await masterEnv(`${ACCOUNT}, second.master@example.org`);
  assert.equal(m.masterSigninAvailable(), true);
  m = await masterEnv(JSON.stringify({ [ACCOUNT]: { name: "Earlier form" } }));
  assert.equal(m.masterSigninAvailable(), true, "the earlier JSON form still names the accounts");
  await masterEnv(ACCOUNT);
});

test("removing a master account from the configuration ends its session at the next request", async () => {
  const ck = await signInMaster();
  assert.equal((await api("me", {}, { cookie: ck })).ok, true);
  await masterEnv("");
  assert.equal((await api("me", {}, { cookie: ck })).code, "auth.inactive");
  await masterEnv(ACCOUNT);
});

/* ---------------------------------------------------------------- optional feedback */

test("feedback: a rating and a testimonial are stored apart, with the month only, and need a private-page session", async () => {
  const c = await caseReadyToSend({ email: "fictional.feedback@wisc.edu" });
  const rc = await sessionFor(RC);
  const d = await caseDetail(c.caseId, rc);
  assert.equal((await api("coord.package.send", { packageId: c.packageId, version: d.case.version }, { cookie: rc })).ok, true);
  await drain();
  const mail = outbox.find((m) => m.to === "fictional.feedback@wisc.edu" && m.subject.startsWith("Your Badger SPILL responses"));
  assert.ok(mail);
  const token = /#t=([A-Za-z0-9_-]+)&s=feedback/.exec(mail.text)?.[1];
  assert.ok(token, "the final email links to the feedback section");

  assert.equal((await api("recipient.rate", { rating: 5 })).code, "recipient.session_expired", "no session, no rating");
  const ex = await api("recipient.exchange", { token });
  const rcpt = cookieValue(ex.setCookies, "__Host-spill_rcpt");
  assert.equal((await api("recipient.rate", { rating: 6 }, { cookie: rcpt })).code, "request.invalid");
  assert.equal((await api("recipient.rate", { rating: 4 }, { cookie: rcpt })).ok, true);
  assert.equal((await api("recipient.testimonial", { text: "Fictional words about a good experience.", consent: false }, { cookie: rcpt })).code, "feedback.consent");
  assert.equal((await api("recipient.testimonial", { text: "Fictional words about a good experience.", consent: true }, { cookie: rcpt })).ok, true);

  // The two tables hold nothing that could tie them to the SPILL, the session or each other.
  // (Migration 076 added is_test: it says only that a row is Development Mode fictional data —
  // it names nobody and links to nothing, so the apartness this test guards is unchanged.)
  const ratingCols = (await sql(`SELECT column_name FROM information_schema.columns WHERE table_name = 'experience_ratings' ORDER BY 1`)).map((r) => r.column_name);
  assert.deepEqual(ratingCols, ["id", "is_test", "month", "rating"]);
  const r = (await sql(`SELECT * FROM experience_ratings`))[0];
  assert.equal(new Date(r.month).getUTCDate(), 1);
  assert.equal(r.is_test, false, "a recipient's own rating is real, never marked");
  const auditHit = await sql(`SELECT 1 FROM audit_log WHERE action LIKE 'recipient.%' OR details::text LIKE '%Fictional words%'`);
  assert.equal(auditHit.length, 0, "neither is in the audit log");

  // An editor approves it (shortened), and it is live at once: approval publishes the Testimonials list
  // itself (17 November 2026, the owner's ruling — no Publish step follows). The submitted copy is cleared.
  const editor = await sessionFor("casey.kim@example.org");
  const subs = await api("feedback.submissions", {}, { cookie: editor });
  assert.equal(subs.submissions.length, 1);
  const before = await api("editor.state", { scope: "site" }, { cookie: editor });
  assert.equal(before.ok, true);
  const dec = await api("feedback.decide", { id: subs.submissions[0].id, decision: "approve", quote: "Fictional words." }, { cookie: editor });
  assert.equal(dec.ok, true, JSON.stringify(dec));
  const state = await api("editor.state", { scope: "site" }, { cookie: editor });
  assert.equal(state.published.version, before.published.version + 1, "approval published a new version");
  assert.equal(state.draft.meta["panel.testimonials.items"], undefined, "nothing is left waiting in the draft");
  const list = state.published.data["panel.testimonials.items"];
  assert.equal(list.at(-1).quote, "Fictional words.");
  assert.equal(list.length, 12, "the eleven published testimonials plus the new one");
  assert.equal((await bundle()).content["panel.testimonials.items"].at(-1).quote, "Fictional words.", "the public bundle carries it");
  assert.equal((await sql(`SELECT body, status FROM testimonial_submissions`))[0].body, "");
  const sum = await api("feedback.summary", {}, { cookie: editor });
  assert.deepEqual([sum.overall.n, sum.overall.average, sum.pending], [1, 4, 0]);
  // A supporter can't see any of it.
  assert.equal((await api("feedback.summary", {}, { cookie: await sessionFor("alex.moreno@example.org") })).code, "perm.denied");
});

test("feedback: one rating per recipient session \u2014 a second in the same session is refused, a fresh session from the same link may rate", async () => {
  // LB-1 (live-behaviour audit, 6 December 2026): a recipient could rate repeatedly in one
  // session and every rating counted. The owner's ruling (7 December 2026) is one rating per
  // recipient session \u2014 named as exactly that: the same link opened again starts a new
  // session, and that session may rate once itself. The limit is not per response or per SPILL.
  const c = await caseReadyToSend({ email: "fictional.one.rating@wisc.edu" });
  const rc = await sessionFor(RC);
  const d = await caseDetail(c.caseId, rc);
  assert.equal((await api("coord.package.send", { packageId: c.packageId, version: d.case.version }, { cookie: rc })).ok, true);
  await drain();
  const mail = outbox.find((m) => m.to === "fictional.one.rating@wisc.edu" && m.subject.startsWith("Your Badger SPILL responses"));
  assert.ok(mail);
  const token = /#t=([A-Za-z0-9_-]+)&s=feedback/.exec(mail.text)?.[1];
  assert.ok(token, "the final email links to the feedback section");
  const count = async () => (await sql(`SELECT COUNT(*)::int AS n FROM experience_ratings`))[0].n;
  const before = await count();

  const ex1 = await api("recipient.exchange", { token });
  const s1 = cookieValue(ex1.setCookies, "__Host-spill_rcpt");
  assert.equal((await api("recipient.view", {}, { cookie: s1 })).view.rated, false, "a fresh session has not rated");
  assert.equal((await api("recipient.rate", { rating: 5 }, { cookie: s1 })).ok, true, "the first rating is taken");
  const second = await api("recipient.rate", { rating: 1 }, { cookie: s1 });
  assert.equal(second.ok, false);
  assert.equal(second.code, "feedback.already_rated", "the same session cannot rate twice");
  assert.equal(second.reference?.startsWith("E725"), true, "the refusal carries its registry reference");
  assert.equal(await count(), before + 1, "only the first rating was stored");
  assert.equal((await api("recipient.view", {}, { cookie: s1 })).view.rated, true, "the view tells the page this session has rated");
  // An invalid rating in a fresh session spends nothing: it is refused as invalid, and the
  // session can still give its one rating afterwards.
  const ex2 = await api("recipient.exchange", { token });
  const s2 = cookieValue(ex2.setCookies, "__Host-spill_rcpt");
  assert.notEqual(s2, s1, "opening the link again starts a new session");
  assert.equal((await api("recipient.rate", { rating: 6 }, { cookie: s2 })).code, "request.invalid");
  assert.equal((await api("recipient.rate", { rating: 2 }, { cookie: s2 })).ok, true, "the new session may rate once itself");
  assert.equal(await count(), before + 2, "one stored rating per session, no more");
});

test("feedback: a testimonial an editor adds directly is live at once, with no Publish step", async () => {
  // The ruling (17 November 2026): "Remove the Publish step — Save publishes, testimonial approval
  // publishes its own item." A direct add takes the same route as an approval: the words are in the
  // published version and in the public bundle, and nothing is left waiting in the draft.
  const editor = await sessionFor("casey.kim@example.org");
  const before = await api("editor.state", { scope: "site" }, { cookie: editor });
  const add = await api("feedback.add", { quote: "Fictional words added directly by an editor.", attribution: "A fictional writer" }, { cookie: editor });
  assert.equal(add.ok, true, JSON.stringify(add));
  const state = await api("editor.state", { scope: "site" }, { cookie: editor });
  assert.equal(state.published.version, before.published.version + 1, "the add published a new version");
  assert.equal(state.draft.meta["panel.testimonials.items"], undefined, "nothing waits in the draft");
  assert.equal(state.published.data["panel.testimonials.items"].at(-1).quote, "Fictional words added directly by an editor.");
  assert.equal((await bundle()).content["panel.testimonials.items"].at(-1).quote, "Fictional words added directly by an editor.", "the public bundle carries it");
});

/* ---------------------------------------------------------------- testing mode */

test("testing mode is off by default and can't be switched on unless the deployment allows it", async () => {
  const b = await bundle();
  assert.equal(b.testing.on, false);
  const ck = await signInMaster();
  assert.equal((await api("testing.set", { on: true }, { cookie: ck })).code, "testing.not_allowed");
  assert.equal((await api("testing.set", { on: true }, { cookie: await sessionFor("taylor.brooks@example.org") })).code, "perm.denied", "only a master admin");
});

test("testing mode: the public form is on a break, every SPILL inside is a test, every email is caught, and nothing reaches the mail sink", async () => {
  // A real (non-test) SPILL from before testing mode, which must survive it.
  const real = await newCase({ email: "fictional.realcase@wisc.edu" });
  await drain();
  process.env.SPILL_TESTING_ALLOWED = "1";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("intake.enabled", false);
  const ck = await signInMaster();
  assert.equal((await api("testing.set", { on: true }, { cookie: ck })).ok, true);
  const b = await bundle();
  // The break overlay (24 November 2026): while testing is on, the bundle puts the form on a break —
  // closed, with no back-on date of its own — whatever the saved intake settings say.
  assert.deepEqual([b.testing.on, b.intake.open, b.intake.onBreak, b.intake.backOn, b.intake.captchaSiteKey], [true, false, true, "", "test-site-key"]);

  const sent = outbox.length;
  const load = await api("testing.load", {}, { cookie: ck });
  assert.equal(load.ok, true, JSON.stringify(load));
  assert.ok(load.people >= 10);
  assert.equal(load.spills, 2);
  // The form itself refuses, with the break's own answer, and records nothing.
  const caseCount = async () => (await sql(`SELECT COUNT(*)::int AS n FROM cases`))[0].n;
  const beforeRefusal = await caseCount();
  const refused = await api("intake.submit", { email: "fictional.tester@wisc.edu", message: "A fictional SPILL sent while testing mode is on, long enough to pass.", captchaToken: "XXXX.DUMMY.TOKEN.XXXX", nonce: "testing-1" });
  assert.equal(refused.code, "intake.break", JSON.stringify(refused));
  assert.equal(await caseCount(), beforeRefusal, "the refusal recorded no case");
  // A test SPILL that exists inside testing mode (seeded the way the load seeds its own, through
  // recordIntake) for the identity and mailbox checks below.
  const { recordIntake } = await import("../netlify/lib/domain/cases.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const seeded = await tx((t) => recordIntake(t, { address: "fictional.tester@wisc.edu", message: "A fictional SPILL seeded while testing mode is on, long enough to pass.", nonce: null, isTest: true }));
  const r = { receipt: { reference: seeded.spillId } };
  assert.equal((await sql(`SELECT is_test FROM cases WHERE spill_id = $1`, [r.receipt.reference]))[0].is_test, true);
  // A test SPILL's address never goes to the identity workbook: turning testing mode off could not take it back.
  const identityRows = async (spillId) => (await sql(`SELECT COUNT(*)::int AS n FROM sync_outbox o JOIN cases c ON o.record_key = c.id::text WHERE o.topic = 'identity' AND c.spill_id = $1`, [spillId]))[0].n;
  assert.equal(await identityRows(r.receipt.reference), 0);
  assert.equal(await identityRows((await sql(`SELECT spill_id FROM cases WHERE id = $1`, [real.caseId]))[0].spill_id), 1, "a real SPILL's does");
  await sql(`INSERT INTO sync_outbox (topic, record_key) SELECT 'identity', id::text FROM cases WHERE spill_id = $1`, [r.receipt.reference]);
  const pulled = await service("identity.pull", { cursor: null }, SERVICE.identity);
  assert.equal(pulled.ok, true, JSON.stringify(pulled));
  assert.equal(pulled.changes.some((c) => c.spillId === r.receipt.reference), false, "even one touched by hand is never sent");
  assert.ok(pulled.changes.some((c) => c.caseKey === real.caseId && c.status === "active"));
  assert.equal((await api("intake.submit", { email: "fictional.tester@wisc.edu", message: "Another fictional SPILL sent while testing.", captchaToken: "ok", nonce: "testing-2" })).code, "intake.break");

  await drain();
  assert.equal(outbox.length, sent, "the mail sink receives nothing while testing");
  const box = await api("testing.mailbox", {}, { cookie: ck });
  assert.ok(box.messages.length >= 3, JSON.stringify(box.messages.length));
  const m = await api("testing.mail", { id: box.messages.find((x) => x.to_address === "fictional.tester@wisc.edu").id }, { cookie: ck });
  assert.ok(/<html|<table/i.test(m.message.html));
  // Kept as a transport gets it (the logo inline), shown with the logo inside the page.
  assert.match((await sql(`SELECT html FROM test_mailbox WHERE id = $1`, [m.message.id]))[0].html, /<img src="cid:spill-logo"/);
  assert.match(m.message.html, /<img src="data:image\/png;base64,/);
  assert.ok(!m.message.html.includes("cid:spill-logo"));
  const st = (await sql(`SELECT status FROM outbound_messages WHERE id = $1`, [m.message.message_id ?? (await sql(`SELECT message_id FROM test_mailbox WHERE id = $1`, [m.message.id]))[0].message_id]))[0];
  assert.equal(st.status, "sent", "a caught email moves its workflow on");

  // The homepage shows fictional training sessions.
  const tr = await (await get("/api/public/training")).json();
  assert.equal(tr.fictional, true);
  assert.ok(tr.events.length >= 2);

  // Fictional people are offered only test SPILLs.
  const rc = await sessionFor(RC);
  const recReal = await api("coord.recommend", { caseId: real.caseId }, { cookie: rc });
  const fixtureIds = new Set((await sql(`SELECT id FROM people WHERE account_kind = 'fixture'`)).map((x) => x.id));
  assert.equal((recReal.candidates || []).some((c) => fixtureIds.has(c.personId)), false);

  global.__testingReal = real.caseId;
});

test("testing mode: fictional supporters can be offered a test SPILL and approved; a refusal names who, why and what to do", async () => {
  const rc = await sessionFor(RC);
  const fictional = Object.fromEntries((await sql(`SELECT preferred_name, id FROM people WHERE account_kind = 'fixture'`)).map((p) => [p.preferred_name, p.id]));
  const caseId = (await sql(`SELECT id FROM cases WHERE is_test ORDER BY created_at LIMIT 1`))[0].id;
  await screenAndClear(caseId);
  const rec = await api("coord.recommend", { caseId }, { cookie: rc });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  for (const name of ["Gray", "Charlie", "Alex", "Blake"]) assert.ok(rec.candidates.some((c) => c.personId === fictional[name]), `${name} is a candidate`);

  // The owner's report: Gray and Charlie proposed, then the email preview and the approval both refused
  // them, because approval checked them against no SPILL at all, and a fictional person is eligible
  // only for a test SPILL.
  let d = await caseDetail(caseId, rc);
  const p = await api("coord.propose", { caseId, version: d.case.version, personIds: [fictional.Gray, fictional.Charlie] }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  d = await caseDetail(caseId, rc);
  const pv = await api("coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: p.createdIds, preview: true }, { cookie: rc });
  assert.equal(pv.ok, true, JSON.stringify(pv));
  assert.deepEqual(pv.previews.map((x) => x.kind), ["assignment_offer", "assignment_offer"]);
  const ap = await api("coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: p.createdIds }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  assert.deepEqual(ap.approved, p.created);

  // Someone who stops being available between proposal and approval: one refusal names them, the
  // reason and the next step, and nothing is approved, the others included.
  d = await caseDetail(caseId, rc);
  const p2 = await api("coord.propose", { caseId, version: d.case.version, personIds: [fictional.Alex, fictional.Blake] }, { cookie: rc });
  assert.equal(p2.ok, true, JSON.stringify(p2));
  await sql(`UPDATE supporter_years SET availability = 'Unavailable' WHERE person_id = $1`, [fictional.Blake]);
  d = await caseDetail(caseId, rc);
  const no = await api("coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: p2.createdIds }, { cookie: rc });
  assert.equal(no.code, "assignment.supporter_ineligible", JSON.stringify(no));
  assert.equal(no.step, "approve");
  assert.deepEqual(no.ineligible.map((b) => [b.name, b.reason, b.assignment]), [["Blake", "unavailable", p2.created[1]]]);
  assert.equal(JSON.stringify(no).includes("@"), false, "never an address");
  assert.deepEqual((await sql(`SELECT status FROM assignments WHERE id = ANY($1)`, [p2.createdIds])).map((x) => x.status), ["proposed", "proposed"]);
  await sql(`UPDATE supporter_years SET availability = 'Available' WHERE person_id = $1`, [fictional.Blake]);
  assert.equal((await api("coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: p2.createdIds }, { cookie: rc })).ok, true, "approved once put right");

  // Choosing someone who can't be offered it is refused before anything is saved, with the reason:
  // unavailable (Hollis), an offer already on this SPILL (Gray), and a fictional person on a real SPILL.
  for (const [name, reason] of [["Hollis", "unavailable"], ["Gray", "history"]]) {
    d = await caseDetail(caseId, rc);
    const x = await api("coord.propose", { caseId, version: d.case.version, personIds: [fictional[name]] }, { cookie: rc });
    assert.deepEqual([x.code, x.step, x.ineligible.map((b) => [b.name, b.reason])], ["assignment.supporter_ineligible", "propose", [[name, reason]]], JSON.stringify(x));
  }
  d = await caseDetail(caseId, rc);
  const junk = await api("coord.propose", { caseId, version: d.case.version, personIds: ["not-a-person"] }, { cookie: rc });
  assert.deepEqual([junk.code, junk.ineligible.map((b) => b.reason)], ["assignment.supporter_ineligible", ["access"]], JSON.stringify(junk));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM assignments WHERE case_id = $1`, [caseId]))[0].n, 4, "nothing saved");

  await screenAndClear(global.__testingReal);
  const recReal = await api("coord.recommend", { caseId: global.__testingReal }, { cookie: rc });
  assert.equal(recReal.ok, true, JSON.stringify(recReal));
  // Every seeded supporter is one of the fictional people, so nobody is left to offer a real SPILL to.
  assert.deepEqual(recReal.candidates.filter((c) => Object.values(fictional).includes(c.personId)).map((c) => c.name), [], "a real SPILL is offered only to real supporters");
  d = await caseDetail(global.__testingReal, rc);
  const real = await api("coord.propose", { caseId: global.__testingReal, version: d.case.version, personIds: [fictional.Alex] }, { cookie: rc });
  assert.deepEqual([real.code, real.step, real.ineligible.map((b) => [b.name, b.reason])], ["assignment.supporter_ineligible", "propose", [["Alex", "fictional"]]], JSON.stringify(real));
});

test("testing mode: a master admin sees the portal as a fictional person, leaves a note, and comes back", async () => {
  const ck = await signInMaster();
  const st = await api("testing.status", {}, { cookie: ck });
  const alex = st.people.find((p) => p.name === "Alex Moreno");
  const me0 = await api("me", {}, { cookie: ck });
  assert.equal((await api("testing.actAs", { personId: me0.person.id }, { cookie: ck })).code, "testing.not_fictional");
  const as = await api("testing.actAs", { personId: alex.id }, { cookie: ck });
  assert.equal(as.ok, true, JSON.stringify(as));
  const asCk = cookieValue(as.setCookies, "__Host-spill_staff");
  assert.equal((await api("me", {}, { cookie: ck })).code !== undefined, true, "the master session it replaced has ended");
  const me = await api("me", {}, { cookie: asCk });
  assert.deepEqual([me.person.name, me.fictional, me.actingFor, me.testing], ["Alex Moreno", true, ACCOUNT, true]);
  assert.equal(me.caps.includes("testing.manage"), false);
  const note = await api("testing.note", { text: "The accept button could be bigger.", page: "/portal/#/assignments", view: "/assignments" }, { cookie: asCk });
  assert.equal(note.ok, true, JSON.stringify(note));
  const back = await api("testing.return", {}, { cookie: asCk });
  assert.equal(back.ok, true, JSON.stringify(back));
  const mCk = cookieValue(back.setCookies, "__Host-spill_staff");
  const notes = await api("testing.notes", {}, { cookie: mCk });
  assert.equal(notes.notes[0].author_name, `${ACCOUNT} (as Alex)`);
  assert.equal((await api("testing.noteStatus", { id: notes.notes[0].id, status: "done" }, { cookie: mCk })).status, "done");
  global.__testingMasterCk = mCk;
  global.__testingAlexCk = (await (async () => { const a = await api("testing.actAs", { personId: alex.id }, { cookie: mCk }); return cookieValue(a.setCookies, "__Host-spill_staff"); })());
});


/* The owner, 10 October 2026: "a test account that I can reset to be able to see how other people navigate". */
test("testing mode: Robin Newcomer starts with nothing done, and Reset puts a trainee back to the start", async () => {
  const ck = await signInMaster();
  const st = await api("testing.status", {}, { cookie: ck });
  const robin = st.people.find((p) => p.name === "Robin Newcomer");
  const alex = st.people.find((p) => p.name === "Alex Moreno");
  assert.ok(robin && !robin.ssid);
  const as = await api("testing.actAs", { personId: robin.id }, { cookie: ck });
  const rCk = cookieValue(as.setCookies, "__Host-spill_staff");
  let me = await api("me", {}, { cookie: rCk });
  assert.equal(me.readiness.requirements.training.done, false);
  assert.ok(me.training && Array.isArray(me.training.options), "a newcomer sees sessions to register for");
  const pid = robin.id;
  await sql(`INSERT INTO readiness_events (person_id, email, source_event_id, kind, value, occurred_at, source) VALUES ($1, 'robin.newcomer@example.org', 'spill:test:robin', 'rrr', TRUE, NOW(), 'portal')`, [pid]);
  const mCk = cookieValue((await api("testing.return", {}, { cookie: rCk })).setCookies, "__Host-spill_staff");
  assert.equal((await api("testing.reset", { personId: alex.id }, { cookie: mCk })).code, "testing.not_resettable", "an active supporter isn't reset");
  const r = await api("testing.reset", { personId: robin.id }, { cookie: mCk });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM readiness_events WHERE person_id = $1`, [pid]))[0].n, 0, "nothing done again");
  const harper = st.people.find((p) => p.name === "Harper Quinn");
  assert.equal((await api("testing.reset", { personId: harper.id }, { cookie: mCk })).ok, true);
  assert.ok((await sql(`SELECT COUNT(*)::int AS n FROM readiness_events WHERE person_id = $1`, [harper.id]))[0].n >= 7, "a fixture trainee gets their own evidence back");
  global.__testingMasterCk = mCk;
});

test("turning development mode off needs END, removes every test SPILL and test email, and switches fictional people off", async () => {
  const ck = await signInMaster();
  // Today has told the master admin about the test SPILLs; those updates must go with them.
  assert.equal((await api("work.today", {}, { cookie: ck })).ok, true);
  const testRefs = (await sql(`SELECT spill_id FROM cases WHERE is_test`)).map((r) => r.spill_id);
  assert.ok((await sql(`SELECT COUNT(*)::int AS n FROM portal_notifications WHERE ref = ANY($1)`, [testRefs]))[0].n > 0, "updates exist before");
  // A supporter's question on a test SPILL goes with it, and never stops testing mode turning off.
  const asked = await sql(`INSERT INTO case_questions (case_id, assignment_id, asked_by, question)
    SELECT a.case_id, a.id, a.person_id, 'A fictional question about a test SPILL.' FROM assignments a JOIN cases c ON c.id = a.case_id WHERE c.is_test LIMIT 1 RETURNING id`);
  assert.equal(asked.length, 1, "a test SPILL with an assignment to ask from");
  assert.equal((await api("testing.set", { on: false }, { cookie: ck })).code, "testing.confirm");
  assert.equal((await api("testing.set", { on: false, confirm: "END DEVELOPMENT" }, { cookie: ck })).code, "testing.confirm", "the pre-ruling word no longer turns it off");
  assert.equal((await api("testing.set", { on: false, confirm: "END TESTING" }, { cookie: ck })).code, "testing.confirm", "the pre-rename word no longer turns it off");
  const off = await api("testing.set", { on: false, confirm: "END" }, { cookie: ck });
  assert.equal(off.ok, true, JSON.stringify(off));
  assert.ok(off.cleared.spills >= 3);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM cases WHERE is_test`))[0].n, 0);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM test_mailbox`))[0].n, 0);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM case_questions WHERE id = $1`, [asked[0].id]))[0].n, 0);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM cases WHERE id = $1`, [global.__testingReal]))[0].n, 1, "the real SPILL is untouched");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM people WHERE account_kind = 'fixture' AND intranet_active`))[0].n, 0);
  assert.ok(["auth.expired", "auth.inactive"].includes((await api("me", {}, { cookie: global.__testingAlexCk })).code), "a fictional person's session ends");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM review_notes`))[0].n, 1, "review notes stay");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM portal_notifications WHERE ref = ANY($1)`, [testRefs]))[0].n, 0, "updates about test SPILLs are gone");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM portal_notifications n JOIN people p ON p.id = n.person_id WHERE p.account_kind = 'fixture'`))[0].n, 0, "fictional people's updates are gone");
  const b = await bundle();
  assert.deepEqual([b.testing.on, b.intake.open], [false, false]);
  const tr = await (await get("/api/public/training")).json();
  assert.equal(tr.events.length, 0, "fictional training sessions are gone");
});

/* The owner, 10 October 2026: "for some reason I can't claim a SPILL". A master admin holds no role, so the
 * check that the new coordinator can take SPILLs refused them; claiming for yourself needs only the
 * permission the request already proved. Handing off to someone without it is still refused. */
test("a master admin can claim a SPILL, and can't hand one to someone who can't take it", async () => {
  await masterEnv(ACCOUNT);
  const ck = await signInMaster();
  await setSettingRaw("intake.enabled", true);
  const c = await newCase({ email: "fictional.master.claim@wisc.edu" });
  const d = await caseDetail(c.caseId, ck);
  const r = await api("coord.claim", { caseId: c.caseId, version: d.case.version }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  const me = await api("me", {}, { cookie: ck });
  assert.equal((await caseDetail(c.caseId, ck)).case.coordinator.id, me.person.id);
  const sup = (await sql(`SELECT id FROM people WHERE email = 'alex.moreno@example.org'`))[0].id;
  const h = await api("coord.claim", { caseId: c.caseId, version: r.version, personId: sup }, { cookie: ck });
  assert.equal(h.code, "request.invalid", "a Student Supporter can't be made coordinator");
});
