/* TESTING MODE — THE PRESSER'S OWN COPY (the owner, 25 November 2026).
 * While testing mode is on, an email a signed-in person presses send on is also delivered to that
 * person's own inbox through the live transport; the addressed recipient gets nothing, and the test
 * mailbox keeps its copy exactly as before. Proven here for a single send and a bulk send, for a
 * test transport (never given a presser copy), for a send with no presser (capture-only, as before),
 * and for an Act As session (the copy goes to the admin behind it). With testing off, delivery goes
 * to the real recipient as before and leftover presser copies are cleared with the fictional world. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, sql, api, service, sessionFor, setSettingRaw, drain, outbox, personId, cookieValue, SERVICE } from "./helpers.mjs";

const MASTER = "owner.presser@badgersupports.org";   // the master admin account name: an address on a campus domain
const START = "presser-start-7";
const CASEY = "casey.presser@badgersupports.org";    // Casey Kim, Technical Coordinator (content.edit)
const MORGAN = "morgan.presser@badgersupports.org";  // Morgan Lee, Membership Coordinator (membership.year)
const T1 = "fictional.inbox@badgersupports.org";     // an address mail can be addressed to in these tests
const TEST_KEY = { id: "mail-test-transport", secret: crypto.randomBytes(32).toString("hex"), scopes: ["mail:test"] };

let db, masterCookie, caseyId, morganId, masterId;

const copiesFor = (ref) => sql(`SELECT * FROM outbound_messages WHERE kind = 'presser_copy' AND recipient_ref = $1 ORDER BY created_at`, [ref]);
const copyCount = async () => Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages WHERE kind = 'presser_copy'`))[0].n);

before(async () => {
  process.env.SPILL_MASTER_ADMINS = MASTER;
  process.env.SPILL_TESTING_ALLOWED = "1";
  db = await freshDatabase();
  // A test transport beside the live one, from the start.
  const keys = JSON.parse(process.env.SPILL_SERVICE_KEYS);
  keys[TEST_KEY.id] = { secret: TEST_KEY.secret, scopes: TEST_KEY.scopes };
  process.env.SPILL_SERVICE_KEYS = JSON.stringify(keys);
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await loadApp();
  await seed();
  await seedMasterAccount(MASTER, START);
  // The seeded coordinators live at example.org addresses, which no real delivery may use; give the
  // two pressers addresses on a campus domain, as a real coordinator's Connect record would carry.
  await sql(`UPDATE people SET email = $1 WHERE lower(email) = 'casey.kim@example.org'`, [CASEY]);
  await sql(`UPDATE people SET email = $1 WHERE lower(email) = 'morgan.lee@example.org'`, [MORGAN]);
  const m = await api("auth.master", { user: MASTER, password: START });
  assert.equal(m.ok, true, JSON.stringify(m));
  masterCookie = cookieValue(m.setCookies, "__Host-spill_staff");
  caseyId = await personId(CASEY);
  morganId = await personId(MORGAN);
  masterId = (await sql(`SELECT id FROM people WHERE account_kind = 'master'`))[0].id;
  await setSettingRaw("mail.test_recipients", [{ key: "t1", email: T1, label: "Fictional test inbox" }]);
  // Real copies of caught mail to the designated recipient are ON, so both kinds of copy exist.
  await setSettingRaw("testing.mail_copies_to", "t1");
  // The operator's mail mode is PAUSED for the first test: a presser copy must be released anyway —
  // the testing-mode diversion is bypassed for that copy alone.
  await setSettingRaw("mail.mode", "paused");
  const on = await api("testing.set", { on: true }, { cookie: masterCookie });
  assert.equal(on.ok, true, JSON.stringify(on));
});
after(async () => { await db.close(); await closeAdmin(); });

test("single send: delivered to the presser, not the addressee; the mailbox keeps its copy", async () => {
  const ck = await sessionFor(CASEY);
  const r = await api("editor.testSend", { templateKey: "final_response", recipientKey: "t1" }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));

  // (c) The test mailbox's copy exists, addressed as the email was addressed, and the original is
  // recorded sent — capture exactly as before this change.
  const box = await sql(`SELECT * FROM test_mailbox WHERE kind = 'test_send'`);
  assert.equal(box.length, 1);
  assert.equal(box[0].to_address, T1);
  const orig = await sql(`SELECT * FROM outbound_messages WHERE kind = 'test_send'`);
  assert.equal(orig[0].status, "sent");

  // The presser copy waits for the live transport, addressed to the presser by person reference, and
  // is not itself test mail (the live transport alone may claim and report on it).
  const mine = await copiesFor(caseyId);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].is_test, false);
  assert.equal(mine[0].status, "queued");

  // (a) + (b): the live transport is given exactly that copy — to the presser, under the [Testing]
  // marking, even though the mail mode is paused — and never anything addressed to T1.
  const claim = await service("mail.claim", { max: 10 }, SERVICE.mail);
  assert.equal(claim.mode, "captured");
  assert.equal(claim.messages.length, 1);
  const msg = claim.messages[0];
  assert.equal(msg.id, mine[0].id);
  assert.equal(msg.to, CASEY);
  assert.ok(msg.subject.startsWith("[Development] "), msg.subject);
  const rep = await service("mail.result", { id: msg.id, attempt: msg.attempt, outcome: "sent", gmailMessageId: "g-presser-single" }, SERVICE.mail);
  assert.equal(rep.ok, true, JSON.stringify(rep));
  assert.equal((await sql(`SELECT status FROM outbound_messages WHERE id = $1`, [mine[0].id]))[0].status, "sent");
});

test("a test transport is never given a presser copy", async () => {
  await setSettingRaw("mail.mode", "live");
  const ck = await sessionFor(CASEY);
  const r = await api("editor.testSend", { templateKey: "final_response", recipientKey: "t1" }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  const mine = await copiesFor(caseyId);
  assert.equal(mine.length, 2);
  assert.equal(mine[1].status, "queued");

  // The designated-recipient copy of the same email IS the test transport's — and it is all it gets:
  // the presser copy is never handed to it.
  const asTest = await service("mail.claim", { max: 10, account: T1 }, TEST_KEY);
  assert.equal(asTest.messages.length, 1);
  assert.equal(asTest.messages[0].to, T1);
  assert.notEqual(asTest.messages[0].id, mine[1].id);
  const asLive = await service("mail.claim", { max: 10 }, SERVICE.mail);
  assert.equal(asLive.messages.length, 1);
  assert.equal(asLive.messages[0].id, mine[1].id);
  assert.equal(asLive.messages[0].to, CASEY);
});

test("bulk send: one copy of each email lands in the presser's inbox, none with the addressees", async () => {
  const ck = await sessionFor(MORGAN);
  const r = await api("mail.custom.send", { audience: "coordinators", batch: "presser-bulk-1", create: { name: "Presser bulk check", subject: "Presser bulk check", heading: "Hello", body: "Bulk body." } }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.queued >= 3, `audience of ${r.queued}`);

  // One presser copy per email in the bulk send, and the mailbox kept its copy of every one.
  const mine = await copiesFor(morganId);
  assert.equal(mine.length, r.queued);
  const box = await sql(`SELECT * FROM test_mailbox WHERE kind = 'custom_email'`);
  assert.equal(box.length, r.queued);

  const before = outbox.length;
  await drain();
  const delivered = outbox.slice(before);
  const toPresser = delivered.filter((m) => m.to === MORGAN);
  assert.equal(toPresser.length, r.queued);
  assert.ok(toPresser.every((m) => m.subject === "[Development] Presser bulk check"), toPresser[0] && toPresser[0].subject);
  assert.equal(delivered.filter((m) => m.to.endsWith("@example.org")).length, 0, "no addressed coordinator was delivered anything");
});

test("a send with no presser stays capture-only", async () => {
  const { enqueue } = await import("../netlify/lib/mail/queue.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const beforeCopies = await copyCount();
  // Queued the way the worker, a schedule or a public form queues it: no staff action, no presser.
  await tx(async (d) => { await enqueue(d, { kind: "intake_confirmation", dedupeKey: "presser-copy-test:no-presser", recipient: { kind: "person", ref: morganId } }); });
  const view = await api("testing.mailbox", {}, { cookie: masterCookie });
  assert.equal(view.ok, true, JSON.stringify(view));
  const box = await sql(`SELECT * FROM test_mailbox WHERE kind = 'intake_confirmation'`);
  assert.equal(box.length, 1, "caught in the test mailbox, as before");
  assert.equal(box[0].to_address, MORGAN);
  assert.equal(await copyCount(), beforeCopies, "no presser copy was made");
  const row = await sql(`SELECT * FROM outbound_messages WHERE dedupe_key = 'presser-copy-test:no-presser'`);
  assert.equal(row[0].status, "sent", "recorded sent by the capture, never handed to a transport");
});


test("a send pressed with hold is held in testing mode too: it waits in Held Mail (audit fix F-02)", async () => {
  const ck = await sessionFor(MORGAN);
  const copiesBefore = (await copiesFor(morganId)).length;
  const r = await api("mail.custom.send", { audience: "coordinators", batch: "presser-hold-1", hold: true, create: { name: "Presser hold check", subject: "Presser hold check", heading: "Hello", body: "Hold body." } }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.queued >= 3, `audience of ${r.queued}`);

  // Every email in the send waits as held, and they are what Held Mail shows — the sender's own
  // confirmation ("the emails will wait in Held Mail") is true with testing on, as it is off.
  const held = await sql(`SELECT * FROM outbound_messages WHERE kind = 'custom_email' AND status = 'held'`);
  assert.equal(held.length, r.queued, "every email in the send waits as held");
  const list = await api("held.list", {}, { cookie: ck });
  assert.equal(list.ok, true, JSON.stringify(list));
  assert.equal(list.messages.length, r.queued, "and they are what Held Mail shows");

  // Held mail is never claimed, so the test mailbox catches none of it and no presser copy is
  // made from it; a drain delivers nothing from the send.
  const box = await sql(`SELECT * FROM test_mailbox WHERE kind = 'custom_email' AND subject = 'Presser hold check'`);
  assert.equal(box.length, 0, "the test mailbox never catches held mail");
  assert.equal((await copiesFor(morganId)).length, copiesBefore, "no presser copy is made from a held send");
  const before = outbox.length;
  await drain();
  const delivered = outbox.slice(before).filter((m) => m.subject.includes("Presser hold check"));
  assert.equal(delivered.length, 0, "held mail is delivered to no one");

  // Leave no held rows behind: the testing-off test below counts held custom email as its own
  // send's alone.
  await sql(`UPDATE outbound_messages SET status = 'cancelled' WHERE kind = 'custom_email' AND status = 'held'`);
});

test("Act As: the copy goes to the admin behind the session, at the name they sign in with", async () => {
  const load = await api("testing.load", {}, { cookie: masterCookie });
  assert.equal(load.ok, true, JSON.stringify(load));
  const acting = await api("testing.actAs", { personId: caseyId }, { cookie: masterCookie });
  assert.equal(acting.ok, true, JSON.stringify(acting));
  const actingCookie = cookieValue(acting.setCookies, "__Host-spill_staff");
  const r = await api("editor.testSend", { templateKey: "final_response", recipientKey: "t1" }, { cookie: actingCookie });
  assert.equal(r.ok, true, JSON.stringify(r));

  // The fictional world the load seeded queued its own mail; none of it counts as pressed, so the
  // only presser copy for the master is this send's.
  const mine = await copiesFor(masterId);
  assert.equal(mine.length, 1);
  const claim = await service("mail.claim", { max: 10 }, SERVICE.mail);
  const msg = claim.messages.find((m) => m.id === mine[0].id);
  assert.ok(msg, "the live transport was given the copy");
  assert.equal(msg.to, MASTER, "delivered to the address the admin signs in with — not the fictional person's example.org address");
  // Stepping back issues the admin's own session afresh (the original cookie ended at actAs).
  const back = await api("testing.return", {}, { cookie: actingCookie });
  assert.equal(back.ok, true, JSON.stringify(back));
  masterCookie = cookieValue(back.setCookies, "__Host-spill_staff");
});

test("testing off: leftover presser copies are cleared, and delivery goes to the real recipient as before", async () => {
  assert.ok(await copyCount() > 0, "a presser copy is still outstanding from the Act As test");
  const off = await api("testing.set", { on: false, confirm: "END" }, { cookie: masterCookie });
  assert.equal(off.ok, true, JSON.stringify(off));
  assert.equal(await copyCount(), 0, "presser copies are cleared with the fictional world");

  // The same held send with testing off is held, exactly as today: every email waits in Held Mail
  // and none is delivered. (The seeded coordinators were the fictional world's to switch off, so
  // the audience gets one fresh coordinator of its own.)
  await sql(
    `INSERT INTO people (intranet_subject, email, aliases, name, preferred_name, pronouns, intranet_active, intranet_roles,
                         removed_from_spill, profile_version, connect_active, account_kind, suspended_at, synced_at)
     VALUES ($1, $2, $3, $4, $4, '', TRUE, $5, FALSE, '', TRUE, 'intranet', NULL, NOW())`,
    ["sub_off_presser", "off.presser@badgersupports.org", [], "Off Presser", ["SPILL Operations Coordinator"]]);
  const heldSend = await api("mail.custom.send", { audience: "coordinators", batch: "presser-hold-2", hold: true, create: { name: "Presser hold check off", subject: "Presser hold check off", heading: "Hello", body: "Hold body." } }, { cookie: masterCookie });
  assert.equal(heldSend.ok, true, JSON.stringify(heldSend));
  const heldRows = await sql(`SELECT * FROM outbound_messages WHERE kind = 'custom_email' AND status = 'held'`);
  assert.equal(heldRows.length, heldSend.queued, "every email in the send waits as held");
  const heldList = await api("held.list", {}, { cookie: masterCookie });
  assert.equal(heldList.messages.length, heldSend.queued, "and they are what Held Mail shows");
  const beforeHeld = outbox.length;
  await drain();
  assert.equal(outbox.slice(beforeHeld).filter((m) => m.subject.includes("Presser hold check off")).length, 0, "held mail is delivered to no one");

  const r = await api("editor.testSend", { templateKey: "final_response", recipientKey: "t1" }, { cookie: masterCookie });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(await copyCount(), 0, "no presser copy is made with testing off");
  // A template test send is test mail: with a test transport configured it is that transport's to
  // deliver — to the designated recipient it was addressed to, exactly as before this change.
  const claim = await service("mail.claim", { max: 10, account: T1 }, TEST_KEY);
  const delivered = claim.messages.filter((m) => m.to === T1);
  assert.equal(delivered.length, 1, "the addressed recipient receives it, as before");
  assert.equal(delivered[0].subject, "Your Badger SPILL responses are ready", "no [Development] marking outside development mode");
});
