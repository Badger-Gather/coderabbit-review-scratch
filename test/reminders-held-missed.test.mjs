/* The owner, 11 October 2026: held mail (hold, look, release, discard, and the morning reminder while any waits),
 * missed training marked by SPILL five days after a session (and never again once Membership overrides it), a roster
 * upload moving applications past the decision, and reminders sent by hand (who needs which, at most once a day).
 * Fictional people and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, drain, mailTo } from "./helpers.mjs";
import { sessionEnd } from "../site/shared/forms.mjs";

let db;
let member;
let supporter;
let ops;
const A = "fictional.held.one@wisc.edu";
const B = "fictional.missed.two@wisc.edu";
const C = "fictional.roster.three@wisc.edu";
const D = "fictional.roster.four@wisc.edu";
const E = "fictional.remind.five@wisc.edu";

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  const { tx } = await import("../netlify/lib/db.mjs");
  const { seedFictionalTraining } = await import("../netlify/lib/domain/training.mjs");
  await tx((t) => seedFictionalTraining(t));
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("applications.open", true);
  await setSettingRaw("applications.review", "manual");
  member = await sessionFor("morgan.lee@example.org");
  supporter = await sessionFor("alex.moreno@example.org");
  ops = await sessionFor("taylor.brooks@example.org");
});
after(async () => { await db.close(); await closeAdmin(); });

const answers = (email, name) => ({
  eligibility: true, name, email, graduation: "Spring 2028", why: "A fictional reason for applying, long enough to read like a real answer.",
  resource: "A fictional campus resource.", commitment: true, session: "fx-training-1", ai: true,
});
async function apply(email, name) {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'apply%'`);
  const r = await api("apply.submit", { answers: answers(email, name), captchaToken: "ok" });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  await drain();
  return (await sql(`SELECT * FROM applicants WHERE lower(email) = $1`, [email]))[0];
}
const applicant = async (email) => (await sql(`SELECT * FROM applicants WHERE lower(email) = $1`, [email]))[0];
const mail = async (id, kind) => sql(`SELECT * FROM outbound_messages WHERE recipient_kind = 'applicant' AND recipient_ref = $1 AND kind = $2 ORDER BY created_at`, [String(id), kind]);
const events = async (id) => (await sql(`SELECT kind, details FROM applicant_events WHERE applicant_id = $1 ORDER BY at`, [id]));
const domain = (name) => import(`../netlify/lib/domain/${name}.mjs`);
const inTx = async (fn) => (await import("../netlify/lib/db.mjs")).tx(fn);

/* ---------------------------------------------------------------- held mail */

test("Hold: the action happens now, its email waits in the queue marked held, and nothing goes until it is released", async () => {
  const a = await apply(A, "Fictional Held One");
  assert.equal(a.status, "applied");
  const before = mailTo(A).length;

  const r = await api("applicants.decide", { id: a.id, decision: "invite", hold: true }, { cookie: member });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  assert.equal((await applicant(A)).status, "invited", "the invitation itself is not held");
  const [m] = await mail(a.id, "application_invited");
  assert.ok(m, "the invitation email is queued");
  assert.equal(m.status, "held");
  assert.ok(m.held_at && m.held_by, "who held it, and when");
  // Everything the action queued waits, the training reminder for later included.
  const mine = await sql(`SELECT id, kind, status FROM outbound_messages WHERE recipient_kind = 'applicant' AND recipient_ref = $1`, [String(a.id)]);
  const heldIds = mine.filter((x) => x.status === "held").map((x) => x.id);
  assert.ok(heldIds.includes(m.id));
  assert.ok(mine.filter((x) => x.kind !== "application_received").every((x) => x.status === "held"), JSON.stringify(mine));
  await drain();
  assert.equal(mailTo(A).length, before, "held mail is never taken by the sender");

  // Only an action that shows its mail first can hold it.
  assert.equal((await api("applicants.connect", { id: a.id, hold: true }, { cookie: member })).code, "request.invalid");

  // Membership sees it; a Student Supporter sees only what they held themselves (WF-15) —
  // the scope narrows the rows, so their list is empty rather than the door being shut.
  const list = await api("held.list", {}, { cookie: member });
  assert.deepEqual(list.messages.map((x) => x.id).sort(), [...heldIds].sort());
  assert.ok(list.messages.some((x) => x.id === m.id && x.kind === "application_invited" && x.mine));
  const supporterList = await api("held.list", {}, { cookie: supporter });
  assert.equal(supporterList.ok, true, JSON.stringify(supporterList).slice(0, 200));
  assert.deepEqual(supporterList.messages, []);
  const look = await api("held.view", { ids: [m.id] }, { cookie: member });
  assert.equal(look.previews.length, 1);
  assert.equal(look.previews[0].id, m.id, "each one drawn with its own ID");

  // The Operations mail queue lists it under Held too.
  const q = await api("ops.queue", { status: "held" }, { cookie: ops });
  assert.ok(q.messages.some((x) => x.id === m.id && x.status === "held"));

  const rel = await api("held.release", { ids: heldIds }, { cookie: member });
  assert.equal(rel.released, heldIds.length);
  const after = (await sql(`SELECT status, released_at, released_by FROM outbound_messages WHERE id = $1`, [m.id]))[0];
  assert.equal(after.status, "queued");
  assert.ok(after.released_at && after.released_by);
  await drain();
  assert.equal(mailTo(A).length, before + 1, "released, it goes");
  assert.equal((await api("held.release", { ids: [m.id] }, { cookie: member })).released, 0, "released once");
});

test("Discard: a held email is cancelled, never sent; an email that isn't held can't be discarded this way", async () => {
  const a = await applicant(A);
  const r = await api("applicants.resend", { id: a.id, hold: true }, { cookie: member });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  const held = (await sql(`SELECT id FROM outbound_messages WHERE recipient_ref = $1 AND status = 'held' AND kind = 'applicant_link'`, [String(a.id)]));
  assert.equal(held.length, 1);
  const before = mailTo(A).length;
  assert.equal((await api("held.discard", { ids: [held[0].id] }, { cookie: member })).discarded, 1);
  assert.equal((await sql(`SELECT status FROM outbound_messages WHERE id = $1`, [held[0].id]))[0].status, "cancelled");
  await drain();
  assert.equal(mailTo(A).length, before);
  const sent = (await sql(`SELECT id FROM outbound_messages WHERE recipient_ref = $1 AND status = 'sent' LIMIT 1`, [String(a.id)]))[0];
  assert.equal((await api("held.discard", { ids: [sent.id] }, { cookie: member })).discarded, 0);
});

test("the morning reminder: from 9:00 in Madison, once a day, to whoever held it and every Membership Coordinator; never for mail held in the last hours", async () => {
  const { heldMailReminders, HELD_QUIET_HOURS } = await domain("held-mail");
  const a = await applicant(A);
  await api("applicants.resend", { id: a.id, hold: true }, { cookie: member });
  const held = (await sql(`SELECT id, held_at FROM outbound_messages WHERE status = 'held'`));
  assert.equal(held.length, 1);
  const heldAt = new Date(held[0].held_at);
  const morning = (hoursAfter) => {   // 10:00 in Madison on the day after it was held
    const d = new Date(heldAt.getTime() + 24 * 3600000);
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    return new Date(`${day}T${String(10 + hoursAfter).padStart(2, "0")}:00:00-05:00`);
  };
  const early = new Date(morning(0).getTime() - 3 * 3600000);   // 7:00
  assert.deepEqual(await inTx((t) => heldMailReminders(t, early)), { skipped: "before 9" });
  assert.equal((await inTx((t) => heldMailReminders(t, new Date(heldAt.getTime() + 3600000)))).sent || 0, 0, `held under ${HELD_QUIET_HOURS} hours ago: not yet`);

  const r = await inTx((t) => heldMailReminders(t, morning(0)));
  assert.ok(r.sent >= 1, JSON.stringify(r));
  const sent = await sql(`SELECT m.*, p.email FROM outbound_messages m JOIN people p ON p.id::text = m.recipient_ref WHERE m.kind = 'held_mail_reminder'`);
  assert.ok(sent.some((m) => m.email === "morgan.lee@example.org"), "Membership is told");
  assert.ok(sent.every((m) => m.render_spec.vars.held_count === "1"));
  assert.match(sent[0].render_spec.vars.held_list, /1 × /);
  assert.ok(!JSON.stringify(sent[0].render_spec.vars).includes(A), "never an address");
  assert.equal((await inTx((t) => heldMailReminders(t, morning(1)))).sent, 0, "once a day");

  // Released before the reminder goes: it stands down.
  await api("held.release", { all: true }, { cookie: member });
  await drain();
  const after = await sql(`SELECT status, suppressed_reason FROM outbound_messages WHERE kind = 'held_mail_reminder'`);
  assert.ok(after.every((m) => m.status === "suppressed"), JSON.stringify(after));
});

/* ---------------------------------------------------------------- missed training */

test("missed training: five days after the session, anyone not checked in is marked as missed and emailed, once", async () => {
  const { markMissedTraining } = await domain("applicants");
  // A came to training; B didn't, and nobody checked them in.
  await api("applicants.attendance", { ids: [(await applicant(A)).id], value: "attended" }, { cookie: member });
  await drain();
  const b = await apply(B, "Fictional Missed Two");
  await api("applicants.decide", { id: b.id, decision: "invite" }, { cookie: member });
  await drain();
  const end = sessionEnd((await applicant(B)).training_event);
  assert.ok(end);
  const day = 86400000;

  assert.deepEqual(await inTx((t) => markMissedTraining(t, { now: new Date(end.getTime() + 4 * day) })), { marked: 0 }, "four days: not yet");
  assert.equal((await applicant(B)).attendance, "rsvp");

  const r = await inTx((t) => markMissedTraining(t, { now: new Date(end.getTime() + 5 * day + 60000) }));
  assert.equal(r.marked, 1);
  const x = await applicant(B);
  assert.equal(x.attendance, "no_show");
  const ev = (await events(b.id)).find((e) => e.kind === "attendance_no_show_auto");
  assert.ok(ev, "recorded as SPILL's own doing");
  assert.deepEqual([ev.details.session, ev.details.days], [x.training_event_id, 5]);
  assert.ok((await mail(b.id, "training_missed")).length >= 1, "the usual email");
  const aud = await sql(`SELECT * FROM audit_log WHERE action = 'applicant.attendance_auto'`);
  assert.equal(aud.length, 1);

  // The override: Membership puts it back, and SPILL never marks it again for this session.
  const undo = await api("applicants.attendance", { ids: [b.id], value: "rsvp" }, { cookie: member });
  assert.equal(undo.ok, true, JSON.stringify(undo).slice(0, 300));
  assert.equal((await applicant(B)).attendance, "rsvp");
  assert.deepEqual(await inTx((t) => markMissedTraining(t, { now: new Date(end.getTime() + 9 * day) })), { marked: 0 });
  assert.equal((await applicant(B)).attendance, "rsvp");

  // The page says so.
  const d = await api("applicants.detail", { id: b.id }, { cookie: member });
  assert.equal(d.missedAfterDays, 5);
});

test("missed training: 0 days switches it off; anyone with a form or training on record is never marked", async () => {
  const { markMissedTraining } = await domain("applicants");
  const c = await apply(C, "Fictional Roster Three");
  await api("applicants.decide", { id: c.id, decision: "invite" }, { cookie: member });
  await drain();
  const end = sessionEnd((await applicant(C)).training_event);
  await setSettingRaw("applications.missed_after_days", 0);
  assert.deepEqual(await inTx((t) => markMissedTraining(t, { now: new Date(end.getTime() + 30 * 86400000) })), { skipped: "off" });
  await setSettingRaw("applications.missed_after_days", 5);

  // Training already on record (the check-in was missed, not the training).
  const { recordEvidence, applicantOwner } = await domain("forms");
  await inTx((t) => recordEvidence(t, applicantOwner(c), [{ sourceEventId: `checked:training:${c.id}`, kind: "training_attendance", value: true, email: C, occurredAt: new Date().toISOString(), detail: {} }]));
  assert.deepEqual(await inTx((t) => markMissedTraining(t, { now: new Date(end.getTime() + 30 * 86400000) })), { marked: 0 });
  assert.equal((await applicant(C)).attendance, "rsvp");
});

/* ---------------------------------------------------------------- roster upload */

test("a roster upload moves applications past the decision: invited without an email; past training marks training as attended; Withdrawn stays", async () => {
  const d = await apply(D, "Fictional Roster Four");
  const e = await apply(E, "Fictional Remind Five");
  assert.deepEqual([d.status, e.status], ["applied", "applied"]);
  const invitesBefore = (await mail(d.id, "training_invite")).length;

  const rows = [
    { line: 2, name: "Fictional Roster Four", email: D, status: "Onboarding", stage: "Post-Training Requirements" },
    { line: 3, name: "Fictional Remind Five", email: E, status: "Withdrawn" },
  ];
  const p = await api("member.roster.preview", { rows }, { cookie: member });
  assert.equal(p.ok, true, JSON.stringify(p).slice(0, 300));
  assert.equal(p.counts.applications, 1, "one application moves; the withdrawn one doesn't");
  const by = Object.fromEntries(p.rows.map((r) => [r.line, r.notes.map((n) => n.code)]));
  assert.ok(by[2].includes("application_invite") && by[2].includes("application_trained"), JSON.stringify(by[2]));
  assert.ok(by[3].includes("application_stays"), JSON.stringify(by[3]));

  const r = await api("member.roster.import", { rows, hash: p.hash, reason: "Fictional fall roster.", confirmed: true }, { cookie: member });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  const x = await applicant(D);
  assert.deepEqual([x.status, x.attendance], ["invited", "attended"]);
  assert.ok((await events(d.id)).some((ev) => ev.kind === "roster_advanced"));
  assert.equal((await mail(d.id, "training_invite")).length, invitesBefore, "invited with no email");
  assert.equal((await applicant(E)).status, "applied", "Withdrawn on the roster: still Membership's to decide");
});

test("an application from someone a roster already recorded moves on when Applicants opens, once", async () => {
  const F = "fictional.backfill.six@wisc.edu";
  const rows = [{ line: 2, name: "Fictional Backfill Six", email: F, status: "Onboarding" }];
  const p = await api("member.roster.preview", { rows }, { cookie: member });
  assert.equal((await api("member.roster.import", { rows, hash: p.hash, reason: "Fictional roster.", confirmed: true }, { cookie: member })).ok, true);
  const f = await apply(F, "Fictional Backfill Six");
  assert.equal(f.status, "applied");
  await api("applicants.overview", {}, { cookie: member });
  const x = await applicant(F);
  assert.equal(x.status, "invited", "invited by the roster that came first");
  assert.notEqual(x.attendance, "attended", "no supporter ID or stage past training: training stays theirs to come to");
  const ev = (await events(f.id)).filter((e) => e.kind === "roster_advanced");
  assert.equal(ev.length, 1);
  assert.equal(ev[0].details.via, "backfill");
  await api("applicants.overview", {}, { cookie: member });
  assert.equal((await events(f.id)).filter((e) => e.kind === "roster_advanced").length, 1, "once");
});

/* ---------------------------------------------------------------- reminders by hand */

test("reminders: who needs which is read from where they are; sending queues each once a day; Student Supporters can't", async () => {
  const e = await applicant(E);
  await sql(`UPDATE applicants SET training_event_id = NULL, training_event = NULL WHERE id = $1`, [e.id]);
  const view = await api("reminders.list", {}, { cookie: member });
  assert.equal(view.ok, true, JSON.stringify(view).slice(0, 300));
  const type = (t) => view.types.find((x) => x.type === t);
  assert.ok(type("choose_session").people.some((x) => x.id === e.id), "applied with no session: choose one");
  assert.equal(type("choose_session").kind, "application_reminder");
  assert.equal((await api("reminders.list", {}, { cookie: supporter })).status, 403);

  const one = await api("reminders.send", { targets: [{ who: "applicant", id: e.id }] }, { cookie: member });
  assert.deepEqual([one.queued, one.skipped], [1, 0]);
  assert.equal((await mail(e.id, "application_reminder")).length, 1);
  const again = await api("reminders.send", { targets: [{ who: "applicant", id: e.id }] }, { cookie: member });
  assert.deepEqual([again.queued, again.skipped], [0, 1], "once a day");

  // Someone who doesn't need one (here, nobody at all) is skipped, whatever the screen said.
  const none = await api("reminders.send", { targets: [{ who: "applicant", id: "00000000-0000-4000-8000-000000000000" }] }, { cookie: member });
  assert.deepEqual([none.queued, none.skipped], [0, 1]);
  // Past training by the roster, forms still to do: the forms reminder.
  const dId = (await applicant(D)).id;
  assert.ok(type("forms").people.some((x) => x.id === dId));

  // A person's page offers theirs.
  const detail = await api("applicants.detail", { id: e.id }, { cookie: member });
  assert.equal(detail.reminder.type, "choose_session");
  assert.equal(detail.reminder.today, true);

  // Held instead of sent.
  await sql(`DELETE FROM outbound_messages WHERE recipient_ref = $1 AND kind = 'application_reminder'`, [String(e.id)]);
  const held = await api("reminders.send", { targets: [{ who: "applicant", id: e.id }], hold: true }, { cookie: member });
  assert.equal(held.queued, 1);
  assert.equal((await mail(e.id, "application_reminder"))[0].status, "held");
});
