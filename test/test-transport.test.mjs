/* The test Mail Transport (netlify/lib/mail/transports.mjs): a key with mail:test is given test mail only,
 * sent from the account it runs as with replies to that account's plus address; each transport sees only
 * its own messages; from a test transport only replies about test mail are filed; and in testing mode it
 * alone is given the copies of caught emails a master admin asked for. Fictional accounts only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sessionFor, service, SERVICE, setSettingRaw, sql, cookieValue } from "./helpers.mjs";
import { RC } from "./flow.mjs";

const TESTER = "fictional.tester@badgersupports.org";
const TESTER_REPLY = "fictional.tester+spill@badgersupports.org";
const INBOX = "fictional.inbox@badgersupports.org";
const TEST_KEY = { id: "mail-test-transport", secret: crypto.randomBytes(32).toString("hex"), scopes: ["mail:test"] };
const ACCOUNT = "fictional.master@example.org";
const START = "fictional-start-3";

let db;
before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  process.env.SPILL_TESTING_ALLOWED = "1";
  db = await freshDatabase();
  // A test transport beside the live one.
  const keys = JSON.parse(process.env.SPILL_SERVICE_KEYS);
  keys[TEST_KEY.id] = { secret: TEST_KEY.secret, scopes: TEST_KEY.scopes };
  process.env.SPILL_SERVICE_KEYS = JSON.stringify(keys);
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await loadApp();
  await seed();
  await seedMasterAccount(ACCOUNT, START);
  await setSettingRaw("mail.test_recipients", [{ key: "t1", email: INBOX, label: "Fictional test inbox" }]);
});
after(async () => { await db.close(); await closeAdmin(); });

const claimAs = (key, body = {}) => service("mail.claim", { worker: "mail-transport", max: 10, leaseSeconds: 60, inline: true, ...body }, key);
const testClaim = (body = {}) => claimAs(TEST_KEY, { account: TESTER, ...body });
const report = (key, m, outcome = "sent") => service("mail.result", { id: m.id, attempt: m.attempt, outcome }, key);

async function templateTest() {
  const r = await api("editor.testSend", { templateKey: "final_response", recipientKey: "t1" }, { cookie: await sessionFor("casey.kim@example.org") });
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.messageId;
}
/* Real mail, for the partition: anything not marked as a test. */
async function realMessage() {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { enqueue } = await import("../netlify/lib/mail/queue.mjs");
  return (await tx((t) => enqueue(t, { kind: "test_send", templateKey: "final_response", dedupeKey: `real:${crypto.randomUUID()}`, recipient: { kind: "test", ref: "t1" } }))).id;
}
async function signInMaster() {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  const r = await api("auth.master", { user: ACCOUNT, password: START });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, "__Host-spill_staff");
}

test("a test transport must say which badgersupports.org or wisc.edu account it runs as", async () => {
  await setSettingRaw("mail.mode", "live");
  for (const account of [undefined, "someone@gmail.com", "fictional.tester+x@badgersupports.org"]) {
    const r = await claimAs(TEST_KEY, account === undefined ? {} : { account });
    assert.deepEqual([r.status, r.code], [400, "mail.test_account"], String(account));
  }
  const ok = await testClaim();
  assert.deepEqual([ok.ok, ok.test, ok.replyTo, ok.messages.length], [true, true, TESTER_REPLY, 0]);
  const live = await claimAs(SERVICE.mail);
  assert.equal(live.test, false, "every claim tells the transport which it is");
});

test("the test transport gets test mail only, from its own account with replies to its plus address; the live one real mail only", async () => {
  await setSettingRaw("mail.mode", "live");
  const testId = await templateTest();
  const realId = await realMessage();

  const t = await testClaim();
  assert.deepEqual(t.messages.map((m) => m.id), [testId], "never a real message, even in Live mode");
  assert.deepEqual([t.messages[0].to, t.messages[0].from, t.messages[0].replyTo], [INBOX, TESTER, TESTER_REPLY]);
  assert.equal(t.messages[0].isTest, true);
  assert.ok(t.inline && t.inline["spill-logo"], "the logo travels with a test claim too");

  const l = await claimAs(SERVICE.mail);
  assert.deepEqual(l.messages.map((m) => m.id), [realId], "with a test transport configured, test mail is kept for it");
  assert.equal(l.messages[0].replyTo, "spill@badgersupports.org");

  // Each reports only on its own.
  assert.equal((await report(SERVICE.mail, t.messages[0])).code, "not_found");
  assert.equal((await report(TEST_KEY, l.messages[0])).code, "not_found");
  assert.equal((await report(TEST_KEY, t.messages[0], "uncertain")).ok, true);
  assert.equal((await report(SERVICE.mail, l.messages[0], "uncertain")).ok, true);
  const mine = async (key) => (await service("mail.uncertainList", {}, key)).messages.map((m) => m.id);
  assert.deepEqual(await mine(TEST_KEY), [testId]);
  assert.deepEqual(await mine(SERVICE.mail), [realId], "neither searches its Sent folder for what the other sent");
  assert.equal((await service("mail.reconcile", { id: realId, found: false }, TEST_KEY)).code, "not_found", "a 'not found' from the wrong mailbox would send it twice");
  assert.equal((await service("mail.reconcile", { id: testId, found: true }, TEST_KEY)).status, "sent");
  assert.equal((await service("mail.reconcile", { id: realId, found: true }, SERVICE.mail)).status, "sent");

  // Test mode: the live transport gets nothing at all; Paused: neither gets anything.
  await setSettingRaw("mail.mode", "test");
  const again = await templateTest();
  assert.deepEqual((await claimAs(SERVICE.mail)).messages, []);
  await setSettingRaw("mail.mode", "paused");
  assert.deepEqual((await testClaim()).messages, []);
  await setSettingRaw("mail.mode", "test");
  const t2 = await testClaim();
  assert.deepEqual(t2.messages.map((m) => m.id), [again]);
  assert.equal((await report(TEST_KEY, t2.messages[0])).ok, true);
});

test("from a test transport only replies about test mail are filed; anything else is ignored and not stored", async () => {
  await setSettingRaw("mail.mode", "test");
  const stored = async () => Number((await sql(`SELECT COUNT(*) AS n FROM inbound_messages`))[0].n);
  const stray = (id, extra = {}) => ({ message: { gmailMessageId: id, gmailThreadId: `thread-${id}`, from: "Someone <someone@wisc.edu>", to: [TESTER_REPLY],
    subject: "Lunch on Friday?", date: new Date().toISOString(), plainBody: "Are you free on Friday?", authenticationResults: "", ...extra } });

  const before = await stored();
  const ignored = await service("mail.inbound", stray("stray-1"), TEST_KEY);
  assert.deepEqual([ignored.disposition, ignored.label], ["ignored", "SPILL/Ignored"]);
  const bounce = await service("mail.inbound", stray("stray-2", { from: "Mail Delivery Subsystem <mailer-daemon@googlemail.com>", subject: "Delivery Status Notification (Failure)",
    plainBody: "Reference: OM-0000000000" }), TEST_KEY);
  assert.equal(bounce.disposition, "ignored");
  assert.equal(await stored(), before, "nothing about the account's own mail is kept");
  assert.equal((await service("mail.inbound", stray("stray-3"), SERVICE.mail)).disposition, "exception", "the live transport still keeps what it can't link");

  // A reply to a test SPILL's confirmation (it names the email's reference) is filed, as from the live transport.
  const made = await api("coord.testCase", { recipientKey: "t1" }, { cookie: await sessionFor(RC) });
  assert.equal(made.ok, true, JSON.stringify(made));
  const confirmation = (await sql(`SELECT id FROM outbound_messages WHERE case_id = $1 AND kind = 'intake_confirmation'`, [made.caseId]))[0].id;
  const reply = await service("mail.inbound", stray("reply-1", { from: `Fictional <${INBOX}>`, subject: "Re: We received your SPILL",
    plainBody: `Thank you.\n\nReference: ${confirmation}` }), TEST_KEY);
  assert.equal(reply.disposition, "triage", JSON.stringify(reply));
});

test("testing mode: the copies of caught emails go only to the test transport, to the chosen inbox, under a note; testing off clears them", async () => {
  await setSettingRaw("mail.mode", "test");
  const ck = await signInMaster();
  assert.equal((await api("testing.set", { on: true }, { cookie: ck })).ok, true);
  assert.equal((await api("testing.copies", { to: "nobody" }, { cookie: ck })).code, "mail.no_test_recipients");
  assert.equal((await api("testing.copies", { to: "t1" }, { cookie: await sessionFor(RC) })).code, "perm.denied", "a master admin's choice");
  assert.deepEqual((await api("testing.copies", { to: "t1" }, { cookie: ck })).to, "t1");
  const st = (await api("testing.status", {}, { cookie: ck })).status.copies;
  assert.deepEqual([st.to, st.testTransport, st.env, st.paused], ["t1", true, true, false]);

  // A fictional supporter's email is caught, and a copy queued for the inbox.
  const made = await api("coord.testCase", { recipientKey: "t1" }, { cookie: await sessionFor(RC) });
  assert.equal(made.ok, true, JSON.stringify(made));
  const box = await api("testing.mailbox", {}, { cookie: ck });
  const caught = box.messages.find((m) => m.kind === "intake_confirmation");
  assert.ok(caught, JSON.stringify(box.messages.map((m) => m.kind)));

  assert.deepEqual((await claimAs(SERVICE.mail)).messages, [], "the live transport gets nothing while testing");
  const c = await testClaim();
  assert.equal(c.messages.length, 1, JSON.stringify(c.messages.map((m) => m.subject)));
  const copy = c.messages[0];
  assert.equal(copy.to, INBOX);
  assert.equal(copy.from, TESTER);
  assert.match(copy.subject, /^\[Development\] /);
  assert.match(copy.text, new RegExp(`^Development mode: a copy of an email Badger SPILL caught instead of sending\\. It would have gone to the SPILLer who wrote ${made.spillId}, who was sent nothing\\. Reference: ${copy.id}`));
  assert.match(copy.html, /<body[^>]*>\n<div style="[^"]*">Development mode: a copy/);
  assert.match(copy.html, /<img src="cid:spill-logo"/);
  assert.equal((await report(TEST_KEY, copy)).ok, true);
  assert.equal(Number((await sql(`SELECT COUNT(*) AS n FROM test_mailbox WHERE kind = 'test_copy'`))[0].n), 0, "a copy is never caught itself");

  // Paused: nothing is copied, so nothing piles up to go later.
  await setSettingRaw("mail.mode", "paused");
  await templateTest();
  await api("testing.mailbox", {}, { cookie: ck });
  assert.equal(Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages WHERE kind = 'test_copy' AND status = 'queued'`))[0].n), 0);
  await setSettingRaw("mail.mode", "test");

  const off = await api("testing.set", { on: false, confirm: "END" }, { cookie: ck });
  assert.equal(off.ok, true, JSON.stringify(off));
  assert.equal(Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages WHERE kind = 'test_copy'`))[0].n), 0, "the copies go with the mailbox");
});
