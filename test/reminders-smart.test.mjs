/* Smart reminders (lib/domain/reminders.mjs, lib/mail/reminder-gap.mjs; the owner, 16 October 2026: "a more obvious
 * button to mass send reminders during the application, onboarding and the spill response process. The reminders should
 * be smart, and not send more than one reminder than necessary"). One button per process sends everyone in it who needs
 * a reminder now; anyone reminded within reminders.gap_hours, with an automatic reminder on its way, or offered a SPILL
 * less than two hours ago is left out and says why; the queue stands down a second reminder inside the gap, however it
 * was made. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, drain } from "./helpers.mjs";
import { newCase, screenAndClear, offer, RC } from "./flow.mjs";

let db, member, rc, supporter;
const E = "fictional.smart.remind@wisc.edu";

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
  await setSettingRaw("intake.enabled", true);
  member = await sessionFor("morgan.lee@example.org");
  rc = await sessionFor(RC);
  supporter = await sessionFor("alex.moreno@example.org");
});
after(async () => { await db.close(); await closeAdmin(); });

const answers = (email, name) => ({
  eligibility: true, name, email, graduation: "Spring 2028", why: "A fictional reason for applying, long enough to read like a real answer.",
  resource: "A fictional campus resource.", commitment: true, session: "fx-training-1", ai: true,
});
const row = (view, type, id) => view.types.find((g) => g.type === type).people.find((x) => x.id === id);

test("one button per process: everyone who needs a reminder, once; then left out for the gap, with the reason", async () => {
  const r = await api("apply.submit", { answers: answers(E, "Fictional Smart Remind"), captchaToken: "ok" });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  await drain();
  const e = (await sql(`SELECT * FROM applicants WHERE lower(email) = $1`, [E]))[0];
  await sql(`UPDATE applicants SET training_event_id = NULL, training_event = NULL WHERE id = $1`, [e.id]);

  const s0 = await api("reminders.summary", {}, { cookie: member });
  assert.equal(s0.ok, true, JSON.stringify(s0));
  assert.ok(s0.processes.application.ready >= 1);
  assert.equal(s0.processes.response, undefined, "Membership doesn't send SPILL reminders");
  assert.equal((await api("reminders.summary", {}, { cookie: supporter })).status, 403);

  const preview = await api("reminders.send", { processes: ["application"], preview: true }, { cookie: member });
  assert.equal(preview.ok, true);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE recipient_ref = $1 AND kind = 'application_reminder'`, [String(e.id)]))[0].n, 0, "a preview sends nothing");
  const sent = await api("reminders.send", { processes: ["application"] }, { cookie: member });
  assert.ok(sent.queued >= 1, JSON.stringify(sent));
  assert.ok(sent.types.choose_session >= 1);

  let view = await api("reminders.list", {}, { cookie: member });
  assert.deepEqual(view.processes.map((p) => p.process), ["application", "onboarding"]);
  assert.equal(row(view, "choose_session", e.id).hold, "scheduled", "queued and about to go: nothing more");
  await drain();
  view = await api("reminders.list", {}, { cookie: member });
  const x = row(view, "choose_session", e.id);
  assert.equal(x.hold, "recent");
  assert.equal(new Date(x.holdUntil).getTime() - new Date(x.holdAt).getTime(), 12 * 3600 * 1000, "the default gap is 12 hours");
  assert.equal(view.gapHours, 12);

  const again = await api("reminders.send", { targets: [{ who: "applicant", id: e.id }] }, { cookie: member });
  assert.deepEqual([again.queued, again.held.recent], [0, 1], "left out, and said why");
  const detail = await api("applicants.detail", { id: e.id }, { cookie: member });
  assert.equal(detail.reminder.hold, "recent", "their page says so too");

  // Pressed anyway from their page (the greyed button, the owner, 16 October 2026: "greyed out but still pressable if a
  // reminder was sent less than 24 hours"): one more goes, and the queue lets it through. Never for a process's button.
  assert.equal((await api("reminders.send", { processes: ["application"], again: true }, { cookie: member })).queued, 0, "a process's button never sends again");
  const forced = await api("reminders.send", { targets: [{ who: "applicant", id: e.id }], again: true }, { cookie: member });
  assert.equal(forced.queued, 1, JSON.stringify(forced));
  await drain();
  const extra = await sql(`SELECT status FROM outbound_messages WHERE dedupe_key LIKE $1`, [`manual_reminder:choose_session:${e.id}:%:again:%`]);
  assert.deepEqual(extra.map((x) => x.status), ["sent"], "the queue's gap check lets a deliberate one through");
  const audited = await sql(`SELECT details FROM audit_log WHERE action = 'reminders.send' ORDER BY id DESC LIMIT 1`);
  assert.equal(audited[0].details.again, true);

  // However a second one comes about (here as an automatic one would), the queue stands it down inside the gap.
  const { tx } = await import("../netlify/lib/db.mjs");
  const { remindApplicant, progressRows } = await import("../netlify/lib/domain/applicants.mjs");
  const [pr] = await progressRows({ query: (...a) => sql(...a).then((rows) => ({ rows })) }, { id: e.id });
  await tx((t) => remindApplicant(t, pr, "application_reminder", { dedupeKey: `fictional:automatic:${e.id}` }));
  await drain();
  const auto = (await sql(`SELECT status, suppressed_reason FROM outbound_messages WHERE dedupe_key = $1`, [`fictional:automatic:${e.id}`]))[0];
  assert.equal(auto.status, "suppressed");
  assert.match(auto.suppressed_reason, /within 12 hours/);

  // A gap of 0 waits for nothing (still once a day by hand).
  await setSettingRaw("reminders.gap_hours", 0);
  view = await api("reminders.list", {}, { cookie: member });
  assert.equal(row(view, "choose_session", e.id).hold, null);
  await setSettingRaw("reminders.gap_hours", 12);
});

test("SPILL responses: offered just now or with an automatic reminder due soon, left out; otherwise one reminder", async () => {
  const c = await newCase({ email: "fictional.smart.spill@wisc.edu" });
  await screenAndClear(c.caseId);
  const [a] = await offer(c.caseId, 1);
  assert.equal(a.status, "offered");

  // Offered just now: too soon to chase.
  let view = await api("reminders.list", {}, { cookie: rc });
  assert.ok(view.processes.some((p) => p.process === "response"), JSON.stringify(view.processes.map((p) => p.process)));
  assert.equal(row(view, "spill_offer", a.id).hold, "just_asked");

  // Offered three hours ago, with the automatic reminder due within the gap: that one will do.
  await sql(`UPDATE assignments SET offer_sent_at = NOW() - INTERVAL '3 hours', decision_due_at = NOW() + INTERVAL '6 hours' WHERE id = $1`, [a.id]);
  const { tx } = await import("../netlify/lib/db.mjs");
  const { scheduleReminders } = await import("../netlify/lib/domain/worker.mjs");
  await tx((t) => scheduleReminders(t));
  view = await api("reminders.list", {}, { cookie: rc });
  assert.equal(row(view, "spill_offer", a.id).hold, "scheduled");

  // Nothing on its way: one reminder goes, noted on the SPILL.
  await sql(`UPDATE outbound_messages SET status = 'cancelled' WHERE assignment_id = $1 AND kind = 'decision_reminder'`, [a.id]);
  const s = await api("reminders.summary", {}, { cookie: rc });
  assert.ok(s.processes.response.ready >= 1, JSON.stringify(s));
  const sent = await api("reminders.send", { processes: ["response"] }, { cookie: rc });
  assert.equal(sent.types.spill_offer, 1, JSON.stringify(sent));
  const q = await sql(`SELECT kind, status FROM outbound_messages WHERE assignment_id = $1 AND dedupe_key LIKE '%:manual:%'`, [a.id]);
  assert.deepEqual(q.map((m) => m.kind), ["decision_reminder"]);
  assert.ok((await sql(`SELECT 1 FROM case_events WHERE case_id = $1 AND event = 'reminder_sent'`, [c.caseId])).length);
  await drain();
  const twice = await api("reminders.send", { processes: ["response"] }, { cookie: rc });
  assert.equal(twice.queued, 0);
  assert.equal(twice.held.recent, 1);
});
