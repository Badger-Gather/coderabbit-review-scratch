/* Opening an email from a case's Messages and History list (coord.email; the owner, 25 November
 * 2026: "you should be able to click on it, and there is a pop up of what the email looks like").
 * What the answer carries depends on what was kept: a Development Mode email is read back from
 * the test mailbox exactly as rendered; an email still waiting is drawn from what is stored; a
 * sent email's body was never kept (the body goes to the mail service alone at claim), so the
 * answer carries its subject and no body. The message must belong to the case named, and reading
 * one takes the same case.read as the case itself. Fictional people and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, drain, mailTo } from "./helpers.mjs";
import { newCase, caseDetail } from "./flow.mjs";

process.env.SPILL_TESTING_ALLOWED = "1";   // the deployment half of Development Mode (testing-flag.mjs)

const RC = "jordan.rivera@example.org";              // Response Coordinator: holds case.read
const SUPPORTER = "alex.moreno@example.org";         // Student Supporter: no case.read
const S = {};

before(async () => {
  S.db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("intake.enabled", true);
});
after(async () => { await S.db.close(); await closeAdmin(); });

test("an email still waiting is drawn whole, with its subject", async () => {
  const c = await newCase({ email: "fictional.viewer@wisc.edu" });
  S.caseId = c.caseId; S.spiller = c.email;
  const d = await caseDetail(c.caseId);
  const m = d.outbound.find((x) => x.kind === "intake_confirmation");
  assert.ok(m, JSON.stringify(d.outbound.map((x) => x.kind)));
  assert.equal(m.status, "queued");
  S.messageId = m.id; S.displayId = m.display_id;

  const r = await api("coord.email", { caseId: c.caseId, messageId: m.id }, { cookie: await sessionFor(RC) });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.email.id, m.display_id);
  assert.equal(r.email.kind, "intake_confirmation");
  assert.ok(typeof r.email.subject === "string" && r.email.subject.length > 0, "the drawn subject");
  assert.ok(typeof r.email.html === "string" && r.email.html.length > 0, "the drawn body");
  assert.ok(r.email.html.includes(m.id), "the drawing carries the email's own ID, as the sent email does");
  S.subject = r.email.subject;
});

test("once it has gone, the subject is kept and no body comes back", async () => {
  await drain();
  const sent = mailTo(S.spiller).find((x) => x.subject === S.subject);
  assert.ok(sent, "the intake email went to the sink with the subject the pop-up showed");

  const r = await api("coord.email", { caseId: S.caseId, messageId: S.messageId }, { cookie: await sessionFor(RC) });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.email.status, "sent");
  assert.equal(r.email.subject, S.subject, "the subject kept at claim is the subject that went");
  assert.equal(r.email.html, null, "a sent email's body was not kept");
  assert.ok(r.email.sentAt, "when it went is still known");
});

test("the message must belong to the case named, and reading one takes case.read", async () => {
  const rc = await sessionFor(RC);
  const other = await newCase({ email: "fictional.viewer.other@wisc.edu" });

  const wrongCase = await api("coord.email", { caseId: other.caseId, messageId: S.messageId }, { cookie: rc });
  assert.equal(wrongCase.ok, false, "another case's page cannot open this email");
  assert.equal(wrongCase.status, 404);

  const unknown = await api("coord.email", { caseId: S.caseId, messageId: "OM-0000000000" }, { cookie: rc });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.status, 404);

  const noPerm = await api("coord.email", { caseId: S.caseId, messageId: S.messageId }, { cookie: await sessionFor(SUPPORTER) });
  assert.equal(noPerm.ok, false, "a Student Supporter may not read a case's email");
});

test("a Development Mode email is read back from the test mailbox, exactly as rendered", async () => {
  await setSettingRaw("testing.enabled", true);
  try {
    // A SPILL received while Development Mode is on, seeded the way the testing suites seed one
    // (the public form is on a break while testing, so no live submission is used).
    const { recordIntake } = await import("../netlify/lib/domain/cases.mjs");
    const { tx } = await import("../netlify/lib/db.mjs");
    const { showInPortal } = await import("../netlify/lib/mail/logo.mjs");
    const seeded = await tx((t) => recordIntake(t, { address: "fictional.viewer.test@wisc.edu",
      message: "A fictional SPILL written while Development Mode is on, long enough to pass.", nonce: null, isTest: true }));
    const caseId = (await sql(`SELECT id FROM cases WHERE spill_id = $1`, [seeded.spillId]))[0].id;
    const d = await caseDetail(caseId);
    const m = d.outbound.find((x) => x.kind === "intake_confirmation");
    assert.ok(m, JSON.stringify(d.outbound.map((x) => x.kind)));

    const r = await api("coord.email", { caseId, messageId: m.id }, { cookie: await sessionFor(RC) });
    assert.equal(r.ok, true, JSON.stringify(r));
    const box = (await sql(`SELECT subject, html FROM test_mailbox WHERE message_id = $1`, [m.id]))[0];
    assert.ok(box, "the email was caught in the test mailbox");
    assert.equal(r.email.subject, box.subject, "the subject is the caught email's own");
    assert.equal(r.email.html, showInPortal(box.html), "the body is the caught email itself, shown in the portal");
    assert.match(box.html, /cid:spill-logo/, "the mailbox keeps the email as a transport gets it");
    assert.ok(!r.email.html.includes("cid:spill-logo"), "the pop-up is not handed the inline reference");
    assert.equal(r.email.status, "sent", "a caught email counts as sent, as the list shows it");
  } finally { await setSettingRaw("testing.enabled", false); }
});
