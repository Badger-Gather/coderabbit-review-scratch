/* The account-end emails (the owner, 2 December 2026): when a person's Badger SPILL account is
 * removed, or they are marked graduated, the platform writes to them once to say so. The trigger
 * is the intranet record that ends the account (people.mjs › applyIntranetPerson): a removal
 * record queues `account_removed`, a record carrying the graduation mark as it ends their
 * standing queues `account_graduated` instead, and the neighbouring endings — a switch-off, a
 * suspension on either side, a first-seen already-removed record — queue neither. These two are
 * the only kinds the queue delivers to an account that has ended; other mail to the same person
 * still stands down, and an account-end email itself stands down if the account has its standing
 * back before it goes. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, setSettingRaw, drain, mailTo } from "./helpers.mjs";
import { tx } from "../netlify/lib/db.mjs";
import { applyIntranetPerson } from "../netlify/lib/people.mjs";
import { enqueue, claim } from "../netlify/lib/mail/queue.mjs";

let db;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
});
after(async () => { await db.close(); await closeAdmin(); });

const apply = (rec) => tx((t) => applyIntranetPerson(t, rec));
const base = (sub, email, name) => ({ sub, email, name, active: true, spillRoles: ["SPILL Student Supporter"], profileVersion: "v1" });
const queued = async (personId, kind) =>
  (await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE recipient_kind = 'person' AND recipient_ref = $1 AND kind = $2`, [String(personId), kind]))[0].n;
const rowFor = async (personId, kind) =>
  (await sql(`SELECT * FROM outbound_messages WHERE recipient_kind = 'person' AND recipient_ref = $1 AND kind = $2 ORDER BY created_at DESC LIMIT 1`, [String(personId), kind]))[0];

test("a removal writes once, and the email reaches the removed person", async () => {
  const email = "fictional.removed@example.org";
  const { person } = await apply(base("sub_fictional_removed", email, "Fictional Removed"));
  const removal = { ...base("sub_fictional_removed", email, "Fictional Removed"), active: false, spillRoles: [], removedFromSpill: true, profileVersion: "v2" };
  await apply(removal);
  assert.equal(await queued(person.id, "account_removed"), 1, "one removal email queued");
  assert.equal(await queued(person.id, "account_graduated"), 0, "no graduation email");
  await apply(removal);
  assert.equal(await queued(person.id, "account_removed"), 1, "a re-sync of the same record sends nothing more");

  await drain();
  const sent = mailTo(email).filter((m) => m.subject === "Your Badger SPILL account has been removed");
  assert.equal(sent.length, 1, "the email is delivered to the removed person");
  assert.match(sent[0].html || sent[0].text || "", /can no longer sign in/, "it says what the removal means for their access");
  assert.equal((await rowFor(person.id, "account_removed")).status, "sent");
});

test("neighbouring endings — a switch-off, a name change, a suspension — send neither email", async () => {
  const email = "fictional.neighbour@example.org";
  const { person } = await apply(base("sub_fictional_neighbour", email, "Fictional Neighbour"));
  await apply({ ...base("sub_fictional_neighbour", email, "Fictional Neighbour"), active: false });
  assert.equal(await queued(person.id, "account_removed"), 0, "a switch-off is not a removal");
  assert.equal(await queued(person.id, "account_graduated"), 0);
  await apply({ ...base("sub_fictional_neighbour", email, "Fictional Neighbour-Renamed"), active: false });
  assert.equal(await queued(person.id, "account_removed"), 0, "a name change sends nothing");

  // Suspended on SPILL, then restored: no mail at either step (suspension.mjs: no mail reaches them).
  await sql(`UPDATE people SET suspended_at = NOW(), intranet_active = FALSE WHERE id = $1`, [person.id]);
  await apply(base("sub_fictional_neighbour", email, "Fictional Neighbour-Renamed"));
  assert.equal(await queued(person.id, "account_removed"), 0, "a suspension is not a removal");
  assert.equal(await queued(person.id, "account_graduated"), 0);
  await sql(`UPDATE people SET suspended_at = NULL WHERE id = $1`, [person.id]);
  await apply(base("sub_fictional_neighbour", email, "Fictional Neighbour-Renamed"));
  assert.equal(await queued(person.id, "account_removed"), 0, "a restore sends nothing");
  assert.equal(await queued(person.id, "account_graduated"), 0);
});

test("a person first seen already removed gets neither email", async () => {
  const { person } = await apply({ sub: "sub_fictional_firstseen", email: "fictional.firstseen@example.org",
    name: "Fictional Firstseen", active: false, spillRoles: [], removedFromSpill: true, profileVersion: "v1" });
  assert.equal(await queued(person.id, "account_removed"), 0, "SPILL never held their account");
  assert.equal(await queued(person.id, "account_graduated"), 0);
});

test("restored before it goes, the removal email stands down", async () => {
  const email = "fictional.restored@example.org";
  const { person } = await apply(base("sub_fictional_restored", email, "Fictional Restored"));
  await apply({ ...base("sub_fictional_restored", email, "Fictional Restored"), active: false, spillRoles: [], removedFromSpill: true, profileVersion: "v2" });
  assert.equal(await queued(person.id, "account_removed"), 1);
  await apply({ ...base("sub_fictional_restored", email, "Fictional Restored"), profileVersion: "v3" });
  await drain();
  assert.equal(mailTo(email).filter((m) => m.subject === "Your Badger SPILL account has been removed").length, 0,
    "the account has its standing back, so the email does not go");
  assert.equal((await rowFor(person.id, "account_removed")).status, "suppressed");
});

test("other mail to a removed person still stands down — the exception is only these two kinds", async () => {
  const email = "fictional.removed@example.org";
  const person = (await sql(`SELECT id FROM people WHERE lower(email) = $1`, [email]))[0];
  await tx((t) => enqueue(t, { kind: "activation_confirmation", dedupeKey: `activation_confirmation:${person.id}:after-removal`,
    recipient: { kind: "person", ref: person.id }, vars: { first_name: "Fictional", ssid: "#0000", program_year: "2026", portal_link: "https://example.org/portal/" } }));
  await drain();
  assert.equal((await rowFor(person.id, "activation_confirmation")).status, "suppressed",
    "an ordinary kind is refused at claim time for an account that has ended");
  assert.equal(mailTo(email).filter((m) => m.subject === "You’re a registered Student Supporter!").length, 0);
});

test("a graduation mark queues the graduation email, not the removal email — once", async () => {
  const email = "fictional.graduated@example.org";
  const { person } = await apply(base("sub_fictional_graduated", email, "Fictional Graduated"));
  const graduated = { ...base("sub_fictional_graduated", email, "Fictional Graduated"),
    active: false, spillRoles: [], removedFromSpill: true, exitKind: "graduated", profileVersion: "v2" };
  await apply(graduated);
  assert.equal(await queued(person.id, "account_graduated"), 1, "one graduation email queued");
  assert.equal(await queued(person.id, "account_removed"), 0, "a graduate is not written to as removed");
  await apply(graduated);
  assert.equal(await queued(person.id, "account_graduated"), 1, "a re-sync sends nothing more");

  await drain();
  const sent = mailTo(email).filter((m) => m.subject === "Your Badger SPILL account has closed");
  assert.equal(sent.length, 1, "the graduation email is delivered");
  assert.match(sent[0].html || sent[0].text || "", /marked as graduated/);
});

test("a fired mark is not a graduation: the removal email carries it when the record removes them", async () => {
  const email = "fictional.fired@example.org";
  const { person } = await apply(base("sub_fictional_fired", email, "Fictional Fired"));
  await apply({ ...base("sub_fictional_fired", email, "Fictional Fired"),
    active: false, spillRoles: [], removedFromSpill: true, exitKind: "fired", profileVersion: "v2" });
  assert.equal(await queued(person.id, "account_graduated"), 0, "no graduation email for a firing");
  assert.equal(await queued(person.id, "account_removed"), 1, "the removal email is queued");
});

test("a graduation mark that does not end their standing sends nothing", async () => {
  const email = "fictional.markonly@example.org";
  const { person } = await apply(base("sub_fictional_markonly", email, "Fictional Markonly"));
  await apply({ ...base("sub_fictional_markonly", email, "Fictional Markonly"), exitKind: "graduated", profileVersion: "v2" });
  assert.equal(await queued(person.id, "account_graduated"), 0, "the account still stands");
  assert.equal(await queued(person.id, "account_removed"), 0);
});

test("switched off first, then marked graduated: the graduation email still goes", async () => {
  const email = "fictional.offthengrad@example.org";
  const { person } = await apply(base("sub_fictional_offthengrad", email, "Fictional OffThenGrad"));
  await apply({ ...base("sub_fictional_offthengrad", email, "Fictional OffThenGrad"), active: false });
  assert.equal(await queued(person.id, "account_graduated"), 0, "the switch-off itself sends nothing");
  await apply({ ...base("sub_fictional_offthengrad", email, "Fictional OffThenGrad"), active: false, exitKind: "graduated", profileVersion: "v2" });
  assert.equal(await queued(person.id, "account_graduated"), 1, "the marking is the event, whenever the account ended");
  assert.equal(await queued(person.id, "account_removed"), 0);
});

test("suspended on SPILL first, then marked graduated: the graduation email still goes", async () => {
  const email = "fictional.suspgrad@example.org";
  const { person } = await apply(base("sub_fictional_suspgrad", email, "Fictional SuspGrad"));
  await sql(`UPDATE people SET suspended_at = NOW(), intranet_active = FALSE WHERE id = $1`, [person.id]);
  await apply({ ...base("sub_fictional_suspgrad", email, "Fictional SuspGrad"), active: false, exitKind: "graduated", profileVersion: "v2" });
  assert.equal(await queued(person.id, "account_graduated"), 1);
  assert.equal(await queued(person.id, "account_removed"), 0);
});

test("graduated, restored, graduated again: one email for each marking", async () => {
  const email = "fictional.twicegrad@example.org";
  const sub = "sub_fictional_twicegrad";
  const { person } = await apply(base(sub, email, "Fictional TwiceGrad"));
  const graduated = { ...base(sub, email, "Fictional TwiceGrad"), active: false, spillRoles: [], removedFromSpill: true, exitKind: "graduated", profileVersion: "v2" };
  await apply(graduated);
  await drain();
  assert.equal(mailTo(email).filter((m) => m.subject === "Your Badger SPILL account has closed").length, 1, "the first marking writes once");
  await apply({ ...base(sub, email, "Fictional TwiceGrad"), exitKind: "", profileVersion: "v3" });
  await apply({ ...graduated, profileVersion: "v4" });
  assert.equal(await queued(person.id, "account_graduated"), 2, "the second marking is a new event");
  await drain();
  assert.equal(mailTo(email).filter((m) => m.subject === "Your Badger SPILL account has closed").length, 2, "and it writes again");
});

test("removed, restored, then switched off before it goes: the removal email stands down", async () => {
  const email = "fictional.remoff@example.org";
  const sub = "sub_fictional_remoff";
  const { person } = await apply(base(sub, email, "Fictional RemOff"));
  await apply({ ...base(sub, email, "Fictional RemOff"), active: false, spillRoles: [], removedFromSpill: true, profileVersion: "v2" });
  assert.equal(await queued(person.id, "account_removed"), 1);
  await apply({ ...base(sub, email, "Fictional RemOff"), profileVersion: "v3" });
  await apply({ ...base(sub, email, "Fictional RemOff"), active: false, profileVersion: "v4" });
  await drain();
  assert.equal(mailTo(email).filter((m) => m.subject === "Your Badger SPILL account has been removed").length, 0,
    "the account ended another way, so the removal email does not go");
  assert.equal((await rowFor(person.id, "account_removed")).status, "suppressed");
});

test("removed, restored, then graduated before it goes: only the graduation email arrives", async () => {
  const email = "fictional.remgrad@example.org";
  const sub = "sub_fictional_remgrad";
  const { person } = await apply(base(sub, email, "Fictional RemGrad"));
  await apply({ ...base(sub, email, "Fictional RemGrad"), active: false, spillRoles: [], removedFromSpill: true, profileVersion: "v2" });
  await apply({ ...base(sub, email, "Fictional RemGrad"), profileVersion: "v3" });
  await apply({ ...base(sub, email, "Fictional RemGrad"), active: false, spillRoles: [], exitKind: "graduated", profileVersion: "v4" });
  await drain();
  assert.equal(mailTo(email).filter((m) => m.subject === "Your Badger SPILL account has been removed").length, 0,
    "the removal email stands down once the ending is a graduation");
  assert.equal(mailTo(email).filter((m) => m.subject === "Your Badger SPILL account has closed").length, 1,
    "the graduation email goes");
  assert.equal((await rowFor(person.id, "account_removed")).status, "suppressed");
});

test("a deleted Connect account (gone, and removed from SPILL) gets the removal email", async () => {
  const email = "fictional.gone@example.org";
  const { person } = await apply(base("sub_fictional_gone", email, "Fictional Gone"));
  await apply({ sub: "sub_fictional_gone", email, name: "", active: false, gone: true, spillRoles: [], removedFromSpill: true, profileVersion: "v2" });
  assert.equal(await queued(person.id, "account_removed"), 1, "the deletion record removes them here too");
  await drain();
  assert.equal(mailTo(email).filter((m) => m.subject === "Your Badger SPILL account has been removed").length, 1);
});

test("in Development Mode the account-end emails are captured like every other kind", async () => {
  const email = "fictional.devmode@example.org";
  const { person } = await apply(base("sub_fictional_devmode", email, "Fictional Devmode"));
  // Both halves of testing mode (testing-flag.mjs): the deployment allows it, and the switch is on.
  process.env.SPILL_TESTING_ALLOWED = "1";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("testing.enabled", true);
  try {
    await apply({ ...base("sub_fictional_devmode", email, "Fictional Devmode"), active: false, spillRoles: [], removedFromSpill: true, profileVersion: "v2" });
    assert.equal(await queued(person.id, "account_removed"), 1, "queued as usual");
    const live = await tx((t) => claim(t, {}));
    assert.equal(live.messages.filter((m) => m.to === email).length, 0, "the live transport gets nothing in Development Mode");
    const captured = await tx((t) => claim(t, { capture: true }));
    const mine = captured.messages.filter((m) => m.to === email);
    assert.equal(mine.length, 1, "the test mailbox captures it");
    assert.equal(mine[0].subject, "Your Badger SPILL account has been removed");
  } finally {
    await setSettingRaw("testing.enabled", false);
    process.env.SPILL_TESTING_ALLOWED = "";
    (await import("../netlify/lib/config.mjs")).resetConfig();
  }
});
