/* The owner, 20 October 2026: pages that keep themselves current without costing more database calls ("Be sure that the
 * auto refresh is working"; lib/live-marks.mjs), and days since last action on the lists (lib/last-action.mjs).
 * Fictional people and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, setSettingRaw } from "./helpers.mjs";
import { newCase, RC } from "./flow.mjs";

let db;
const TECH = "taylor.brooks@example.org";
const SUPPORTER = "alex.moreno@example.org";

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
});
after(async () => { await db.close(); await closeAdmin(); });

const marks = async (email) => {
  const r = await api("notify.summary", {}, { cookie: await sessionFor(email) });
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.marks;
};

test("the minute's counts carry a mark for each list a person can open, and none they can't", async () => {
  const ops = await marks(TECH);
  assert.equal(typeof ops.work, "string", "Today's, for everyone");
  assert.equal(typeof ops.mail, "string", "the mail queue, for Operations");
  const rc = await marks(RC);
  assert.equal(typeof rc.cases, "string", "the SPILL lists, for a coordinator");
  const ss = await marks(SUPPORTER);
  // WF-31: a Student Supporter also watches their assignments, so a coordinator's deadline
  // change or cancellation redraws the page they are writing on.
  assert.deepEqual(Object.keys(ss), ["work", "assignments"], "a Student Supporter watches Today and their assignments");
});

test("the mail mark moves when the queue changes, and stays put when nothing does", async () => {
  const { enqueue } = await import("../netlify/lib/mail/queue.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const before = (await marks(TECH)).mail;
  assert.equal((await marks(TECH)).mail, before, "nothing changed, nothing moved");
  const morgan = (await sql(`SELECT id FROM people WHERE email = 'morgan.lee@example.org'`))[0].id;
  const q = await tx((t) => enqueue(t, { kind: "applications_digest", dedupeKey: `fictional:live-marks:${Date.now()}`, recipient: { kind: "person", ref: morgan }, vars: {},
    notBefore: new Date(Date.now() + 3 * 86400000) }));
  const queued = (await marks(TECH)).mail;
  assert.notEqual(queued, before, "an email queued");
  const r = await api("ops.mail.cancel", { id: q.id }, { cookie: await sessionFor(TECH) });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.notEqual((await marks(TECH)).mail, queued, "and the same email cancelled");
});

test("the SPILL mark moves with a SPILL's history", async () => {
  const before = (await marks(RC)).cases;
  await newCase();
  assert.notEqual((await marks(RC)).cases, before);
});

test("days since last action: a SPILL's last action is its latest history entry that is someone acting, or its arrival", async () => {
  const { caseId } = await newCase();
  const at = async () => {
    const r = await api("coord.queue", { tab: "screening" }, { cookie: await sessionFor(RC) });
    assert.equal(r.ok, true, JSON.stringify(r));
    return r.cases.find((c) => c.id === caseId).last_action_at;
  };
  const arrived = (await sql(`SELECT received_at FROM cases WHERE id = $1`, [caseId]))[0].received_at;
  const first = await at();
  assert.ok(new Date(first) >= new Date(arrived), `no earlier than its arrival (${first})`);
  // A reminder SPILL sent by itself, and someone looking at it, aren't actions.
  await sql(`INSERT INTO case_events (case_id, event, actor_kind, details, at) VALUES ($1, 'reminder_sent', 'system', '{}', NOW() + INTERVAL '1 hour'),
    ($1, 'submitter_email_viewed', 'staff', '{}', NOW() + INTERVAL '2 hours')`, [caseId]);
  assert.equal(await at(), first, "a reminder or a look doesn't move it");
  await sql(`INSERT INTO case_events (case_id, event, actor_kind, details, at) VALUES ($1, 'screened', 'staff', '{}', NOW() + INTERVAL '3 hours')`, [caseId]);
  assert.ok(new Date(await at()) > new Date(first), "someone acting on it does");
});

test("days since last action: an application's last action is the latest of its history, its forms and its arrival", async () => {
  const { applicantLastAction } = await import("../netlify/lib/last-action.mjs");
  const d = (s) => new Date(s);
  assert.equal(applicantLastAction({ created_at: d("2026-09-01T10:00:00Z"), last_event_at: null, last_form_at: null }), "2026-09-01T10:00:00.000Z");
  assert.equal(applicantLastAction({ created_at: d("2026-09-01T10:00:00Z"), last_event_at: d("2026-09-03T10:00:00Z"), last_form_at: d("2026-09-02T10:00:00Z") }), "2026-09-03T10:00:00.000Z");
  assert.equal(applicantLastAction({ created_at: null, last_event_at: null, last_form_at: null }), null);
});
