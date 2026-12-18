/* Aging alerts (audit proposal C-27, approved 13 November 2026): a SPILL that waits in
 * awaiting_screening or in flagged waits on a person, and until now nothing timed either wait.
 * alertsNow derives screening.aging and flagged.aging like every other alert; the thresholds are
 * the settings alerts.screening_days (1) and alerts.flagged_days (2), 0 never warns.
 * Fictional people, addresses and SPILLs only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, get, setSettingRaw, sessionFor, drain } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, RC } from "./flow.mjs";

let db;
let ops;
let rc;
let supporter;
const TECH = "taylor.brooks@example.org";

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
  ops = await sessionFor(TECH);
  rc = await sessionFor(RC);
  supporter = await sessionFor("alex.moreno@example.org");
});
after(async () => { await db.close(); await closeAdmin(); });

const inTx = async (fn) => (await import("../netlify/lib/db.mjs")).tx(fn);
const alerts = async () => (await import("../netlify/lib/domain/alerts.mjs")).alertsNow((await import("../netlify/lib/db.mjs")).viaPool());
const kinds = async () => (await alerts()).map((a) => a.kind).sort();
const aging = async (kind) => (await alerts()).find((a) => a.kind === kind);
const alertEmails = async () => inTx(async (t) => (await import("../netlify/lib/domain/alerts.mjs")).alertEmails(t));
const backdate = async (column, caseId, days) =>
  sql(`UPDATE cases SET ${column} = NOW() - make_interval(days => $2) WHERE id = $1`, [caseId, days]);

test("screening.aging: an unscreened SPILL past the threshold warns, a fresh one does not, and screening it clears the warning", async () => {
  assert.deepEqual(await kinds(), [], "a clean slate warns about nothing");
  const a = await newCase({ email: "fictional.aging-a@wisc.edu" });
  const b = await newCase({ email: "fictional.aging-b@wisc.edu" });
  await drain();
  assert.equal(await aging("screening.aging"), undefined, "fresh SPILLs are not yet a wait");

  await backdate("received_at", a.caseId, 3);
  const one = await aging("screening.aging");
  assert.ok(one, "past the 1-day threshold, it warns");
  assert.deepEqual(one.vars, { n: 1, days: 1 }, "only the old one counts, against the default threshold");
  assert.ok(one.since, "since is the oldest waiter's arrival");

  const res = await get("/api/health/alerts");
  assert.equal(res.status, 503);
  assert.ok((await res.json()).alerts.includes("screening.aging"), "the uptime monitor's address names it");

  await backdate("received_at", b.caseId, 5);
  assert.deepEqual((await aging("screening.aging")).vars, { n: 2, days: 1 }, "the still-fresh queue-mate joins once old");

  // Who hears: the Response Coordinators and Operations, under the portal's own copy key; a supporter never.
  const meRc = await api("me", {}, { cookie: rc });
  assert.equal(meRc.alerts.find((x) => x.kind === "screening.aging").key, "portal.alert.screening.aging");
  assert.ok((await api("notify.summary", {}, { cookie: ops })).alerts.some((x) => x.kind === "screening.aging"));
  assert.deepEqual((await api("me", {}, { cookie: supporter })).alerts, [], "a Student Supporter isn't told");

  // The email: once a day to the same people; it stands down if the queue clears before it goes.
  const first = await alertEmails();
  assert.ok(first.sent >= 2, JSON.stringify(first));
  assert.equal((await alertEmails()).sent, 0, "not twice in a day");
  const to = (await sql(`SELECT p.email FROM outbound_messages m JOIN people p ON p.id::text = m.recipient_ref
    WHERE m.kind = 'ops_alert' AND m.render_spec->'data'->>'alert' = 'screening.aging'`)).map((r) => r.email);
  assert.ok(to.includes(TECH) && to.includes(RC), to.join(", "));
  assert.ok(!to.includes("alex.moreno@example.org"));

  // Merge reconciliation (SPILL merge pass, 13 November 2026): the settled rows are found by
  // dedupe_key, not render_spec data — S-7 drops render_spec data at terminal states, so the
  // suppressed rows no longer carry the alert kind the first version of this query looked up.
  await screenAndClear(a.caseId);
  await screenAndClear(b.caseId);
  assert.equal(await aging("screening.aging"), undefined, "screened, the warning is over");
  await drain();
  const after2 = await sql(`SELECT status, suppressed_reason FROM outbound_messages
    WHERE kind = 'ops_alert' AND dedupe_key LIKE 'ops_alert:screening.aging:%'`);
  assert.ok(after2.length && after2.every((m) => m.status === "suppressed" && m.suppressed_reason === "alert cleared"),
    JSON.stringify(after2));
});

test("the screening threshold is the setting: 0 never warns, and raising it past a wait ends the warning", async () => {
  const c = await newCase({ email: "fictional.aging-c@wisc.edu" });
  await drain();
  await backdate("received_at", c.caseId, 3);
  assert.ok(await aging("screening.aging"), "3 days against the default 1 warns");
  await setSettingRaw("alerts.screening_days", 5);
  assert.equal(await aging("screening.aging"), undefined, "under a 5-day setting, a 3-day wait is not yet a warning");
  await setSettingRaw("alerts.screening_days", 0);
  assert.equal(await aging("screening.aging"), undefined, "0 never warns");
  await setSettingRaw("alerts.screening_days", 1);
  assert.ok(await aging("screening.aging"), "back at the default, it warns again");
  await screenAndClear(c.caseId);
  assert.equal(await aging("screening.aging"), undefined);
});

test("flagged.aging: a flagged SPILL past the threshold warns until it no longer waits, and its email stands down", async () => {
  const d = await newCase({ email: "fictional.aging-d@wisc.edu" });
  const e = await newCase({ email: "fictional.aging-e@wisc.edu" });
  await drain();
  const flag = async (c) => {
    const det = await caseDetail(c.caseId, rc);
    const f = await api("coord.flag", { caseId: c.caseId, version: det.case.version, reason: "Fictional concern for the aging test", urgency: "Urgent" }, { cookie: rc });
    assert.equal(f.ok, true, JSON.stringify(f));
  };
  await flag(d);
  await flag(e);
  assert.equal(await aging("flagged.aging"), undefined, "freshly flagged is not yet a wait");

  await backdate("flagged_at", d.caseId, 8);
  const one = await aging("flagged.aging");
  assert.ok(one, "past the 2-day threshold, it warns");
  assert.deepEqual(one.vars, { n: 1, days: 2 }, "only the old flag counts; the fresh one does not");
  assert.ok(one.since, "since is when the oldest was flagged");

  const meRc = await api("me", {}, { cookie: rc });
  assert.equal(meRc.alerts.find((x) => x.kind === "flagged.aging").key, "portal.alert.flagged.aging");
  assert.deepEqual((await api("me", {}, { cookie: supporter })).alerts, [], "a Student Supporter isn't told");

  const first = await alertEmails();
  assert.ok(first.sent >= 2, JSON.stringify(first));

  // Recovery the way the queue itself recovers: the wait ends (here the flag's age is reset,
  // as a disposition would end it), the warning stops, and the waiting email stands down.
  await sql(`UPDATE cases SET flagged_at = NOW() WHERE id = $1`, [d.caseId]);
  assert.equal(await aging("flagged.aging"), undefined, "no flagged SPILL past the threshold, no warning");
  await drain();
  const after = await sql(`SELECT status, suppressed_reason FROM outbound_messages
    WHERE kind = 'ops_alert' AND dedupe_key LIKE 'ops_alert:flagged.aging:%'`);
  assert.ok(after.length && after.every((m) => m.status === "suppressed" && m.suppressed_reason === "alert cleared"),
    JSON.stringify(after));

  await backdate("flagged_at", d.caseId, 8);
  assert.ok(await aging("flagged.aging"), "it warns again while the wait lasts");
  await setSettingRaw("alerts.flagged_days", 0);
  assert.equal(await aging("flagged.aging"), undefined, "0 never warns");
  await setSettingRaw("alerts.flagged_days", 2);
  await sql(`UPDATE cases SET flagged_at = NOW() WHERE id = $1`, [d.caseId]);
  assert.equal(await aging("flagged.aging"), undefined, "left at rest: nothing past its threshold");
});
