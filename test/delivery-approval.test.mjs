/* Autonomous delivery and approval (P S3; the owner, 24 October 2026: "Known routine delivery failures retry autonomously
 * within 30 minutes without another visitor … decisions and bulk messages require director preview and explicit
 * approval").
 *   · a send the mail service refused is due again within 30 minutes at every stage, and the transport's own timer takes
 *     it (that a quiet "nothing to send" never hides a message once it is due is test/quiet-path.test.mjs's "an email
 *     queued for later is claimed on the first call after it comes due");
 *   · an unknown outcome (a lease that ran out with no report) is never sent again by itself: it waits to be reconciled;
 *   · the same trigger twice queues one email;
 *   · a decision or bulk send is bound to the preview approved: the preview gives a fingerprint of who gets what, the send
 *     carries it, and a change in between (a template published, the recipients changed) voids it — nothing is sent,
 *     and the coordinator is asked to look again. Fictional data only; nothing leaves the test. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, service, SERVICE, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, RC } from "./flow.mjs";

let db;
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live");
});
after(async () => { await db.close(); await closeAdmin(); });

/* The send pace (lib/mail/cadence.mjs, 3 December 2026) batches the transport's claims: a claim
 * that handed mail out starts the pace and the next batch waits. Each claim here stands for a
 * later batch, so the pace's release stamp is cleared first. */
const claimAll = async () => {
  await sql(`DELETE FROM integration_status WHERE component = 'mail.release'`);
  return service("mail.claim", { max: 50 }, SERVICE.mail);
};

test("a refused send is due again within 30 minutes at every stage, until it is given up and the workflow told", async () => {
  const { MAX_ATTEMPTS, RETRY_CAP_MINUTES } = await import("../netlify/lib/mail/queue.mjs");
  assert.ok(RETRY_CAP_MINUTES <= 30, "the cap");
  const { caseId } = await newCase({ email: "fictional.retry@wisc.edu" });
  const id = (await sql(`SELECT id FROM outbound_messages WHERE case_id = $1 AND kind = 'intake_confirmation'`, [caseId]))[0].id;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    await sql(`UPDATE outbound_messages SET not_before = NOW() WHERE id = $1`, [id]);
    const cl = await claimAll();
    const m = cl.messages.find((x) => x.id === id);
    assert.ok(m, `attempt ${attempt} was claimed by the transport's timer`);
    for (const other of cl.messages.filter((x) => x.id !== id)) await service("mail.result", { id: other.id, attempt: other.attempt, outcome: "sent", gmailMessageId: `t-${other.id}` }, SERVICE.mail);
    const r = await service("mail.result", { id, attempt: m.attempt, outcome: "failed", error: "fictional routine refusal" }, SERVICE.mail);
    if (attempt < MAX_ATTEMPTS) {
      const row = (await sql(`SELECT status, EXTRACT(EPOCH FROM (not_before - NOW())) AS wait FROM outbound_messages WHERE id = $1`, [id]))[0];
      assert.equal(row.status, "queued", `attempt ${attempt}: queued again`);
      assert.ok(Number(row.wait) <= 30 * 60 + 5, `attempt ${attempt}: due again in ${Math.round(row.wait)} s`);
    } else assert.equal(r.status, "failed", "given up after the last attempt");
  }
});

test("the 30-minute cap holds for any number of attempts", async () => {
  const { retryDelayMinutes } = await import("../netlify/lib/mail/queue.mjs");
  for (let n = 1; n <= 20; n++) assert.ok(retryDelayMinutes(n) <= 30 && retryDelayMinutes(n) >= 1, `attempt ${n}: ${retryDelayMinutes(n)}`);
});

test("an unknown outcome is never sent again by itself", async () => {
  const { caseId } = await newCase({ email: "fictional.unknown@wisc.edu" });
  const id = (await sql(`SELECT id FROM outbound_messages WHERE case_id = $1 AND kind = 'intake_confirmation'`, [caseId]))[0].id;
  await sql(`UPDATE outbound_messages SET not_before = NOW() WHERE id = $1`, [id]);
  const cl = await claimAll();
  assert.ok(cl.messages.some((x) => x.id === id));
  for (const other of cl.messages.filter((x) => x.id !== id)) await service("mail.result", { id: other.id, attempt: other.attempt, outcome: "sent", gmailMessageId: `t-${other.id}` }, SERVICE.mail);
  await sql(`UPDATE outbound_messages SET lease_until = NOW() - INTERVAL '1 minute' WHERE id = $1`, [id]);
  const { expireLeases } = await import("../netlify/lib/mail/queue.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  await tx((t) => expireLeases(t));
  assert.equal((await sql(`SELECT status FROM outbound_messages WHERE id = $1`, [id]))[0].status, "uncertain");
  const again = await claimAll();
  assert.ok(!again.messages.some((x) => x.id === id), "not claimed again");
});

test("the same trigger twice queues one email", async () => {
  const { enqueue } = await import("../netlify/lib/mail/queue.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const person = (await sql(`SELECT id FROM people WHERE email = 'jordan.rivera@example.org'`))[0].id;
  const spec = { kind: "coordinator_notice", dedupeKey: "coordinator_notice:fictional:twice", recipient: { kind: "person", ref: person }, vars: {} };
  const [a, b] = await Promise.all([tx((t) => enqueue(t, spec)), tx((t) => enqueue(t, spec))]);
  assert.equal(a.id, b.id);
  assert.equal(Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages WHERE dedupe_key = $1`, [spec.dedupeKey]))[0].n), 1);
});

/* Offers ready to approve for a fresh fictional SPILL: the coordinator's next press is Approve and Send. */
async function proposed() {
  const { caseId } = await newCase({ email: `fictional.approve.${Date.now()}@wisc.edu` });
  await screenAndClear(caseId);
  const rc = await sessionFor(RC);
  const rec = await api("coord.recommend", { caseId }, { cookie: rc });
  let d = await caseDetail(caseId, rc);
  const ids = rec.candidates.slice(0, 2).map((c) => c.personId);
  assert.equal((await api("coord.propose", { caseId, version: d.case.version, personIds: ids }, { cookie: rc })).ok, true);
  d = await caseDetail(caseId, rc);
  return { rc, caseId, payload: { caseId, version: d.case.version, assignmentIds: d.assignments.filter((a) => a.status === "proposed").map((a) => a.id) } };
}

test("a decision sent with the fingerprint of the preview approved goes; with no change in between it always matches", async () => {
  const { rc, caseId, payload } = await proposed();
  const p = await api("coord.approveDispatch", { ...payload, preview: true }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.match(p.previewHash, /^[0-9a-f]{16}$/);
  const again = await api("coord.approveDispatch", { ...payload, preview: true }, { cookie: rc });
  assert.equal(again.previewHash, p.previewHash, "looking twice gives the same fingerprint");
  const r = await api("coord.approveDispatch", { ...payload, previewHash: p.previewHash }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages WHERE case_id = $1 AND kind = 'assignment_offer'`, [caseId]))[0].n), 2);
});

test("a template published between the preview and the send voids the approval: nothing is sent, and it says to look again", async () => {
  const { rc, caseId, payload } = await proposed();
  const p = await api("coord.approveDispatch", { ...payload, preview: true }, { cookie: rc });
  const editor = await sessionFor("casey.kim@example.org");
  const { TEMPLATES } = await import("../site/shared/email-templates.mjs");
  const { digest } = await import("../netlify/lib/content.mjs");
  const t = TEMPLATES.assignment_offer;
  const current = { subject: t.subject, preheader: t.preheader, blocks: t.blocks, footer: t.footer };
  const saved = await api("editor.save", { scope: "email", changes: { "templates.assignment_offer": { value: { ...current, subject: "Fictional new subject for offers" }, base: digest(current) } } }, { cookie: editor });
  assert.equal(saved.published, true, JSON.stringify(saved));
  const r = await api("coord.approveDispatch", { ...payload, previewHash: p.previewHash }, { cookie: rc });
  assert.equal(r.ok, false);
  assert.equal(r.code, "mail.preview_changed");
  assert.equal(r.status, 409);
  assert.equal(Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages WHERE case_id = $1 AND kind = 'assignment_offer'`, [caseId]))[0].n), 0, "nothing queued");
  assert.equal((await caseDetail(caseId, rc)).assignments.filter((a) => a.status === "proposed").length, 2, "the offers are still waiting for approval");
  const fresh = await api("coord.approveDispatch", { ...payload, preview: true }, { cookie: rc });
  assert.notEqual(fresh.previewHash, p.previewHash);
  assert.equal((await api("coord.approveDispatch", { ...payload, previewHash: fresh.previewHash }, { cookie: rc })).ok, true, "approved again after looking");
});

test("bulk mail: a reminders send refuses a fingerprint that isn't the preview's, and goes with the right one", async () => {
  const { FIELD_BY_KEY } = await import("../site/shared/registry.mjs");
  assert.ok(FIELD_BY_KEY["errors.mail.preview_changed"], "an editable message for it");
  const ms = await sessionFor("morgan.lee@example.org");
  const payload = { processes: ["application", "onboarding", "response"] };
  const p = await api("reminders.send", { ...payload, preview: true }, { cookie: ms });
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.ok(p.total > 0, "the fictional fixtures have someone due a reminder");
  const before = Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages`))[0].n);
  const wrong = await api("reminders.send", { ...payload, previewHash: "0000000000000000" }, { cookie: ms });
  assert.equal(wrong.code, "mail.preview_changed");
  assert.equal(wrong.status, 409);
  assert.equal(Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages`))[0].n), before, "nothing queued");
  const right = await api("reminders.send", { ...payload, previewHash: p.previewHash }, { cookie: ms });
  assert.equal(right.ok, true, JSON.stringify(right));
  assert.equal(Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages`))[0].n), before + p.total, "exactly what the preview showed");
});
