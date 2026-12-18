/* The five new settings wizards (28 November 2026): Decline Pause, Leadership Applications,
 * Break Mode, Daily Email, Alumni Sign-Ups. What is proven here is the server half each wizard
 * stands on: every wizard key reads in ops.settings with its seeded default and is editable by
 * the role that holds its permission; a wizard's changes round-trip through ops.settings.apply
 * (the save path four of the five use); the Leadership Applications lifecycle reads through
 * guidedSettings and saves through advancement.settings.save (the path that wizard uses); and
 * each enforcement holds — an automatic decline pause ends by itself only after its set length
 * and never when a coordinator must clear it, Break Mode refuses a new offer while it runs and
 * stops applying after its end date, a closed leadership window refuses a start, and closed
 * alumni sign-ups refuse the public form. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw, drain } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, RC } from "./flow.mjs";
import { localDay } from "../site/shared/time.mjs";

const PRIYA = "priya.natarajan@example.org";   // Associate Director: every settings permission + advancement.configure
const ALEX = "alex.moreno@example.org";        // Student Supporter: advancement.apply only
const BLAKE = "blake.oneill@example.org";      // Student Supporter, for the decline flow
const TAYLOR = "taylor.brooks@example.org";    // Operations Coordinator (publishes the template)

let db, tx, priya, rc, alex;
const day = (n) => localDay(new Date(Date.now() + n * 86400000));

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("intake.enabled", true);
  ({ tx } = await import("../netlify/lib/db.mjs"));
  priya = await sessionFor(PRIYA);
  rc = await sessionFor(RC);
  alex = await sessionFor(ALEX);
  // Publish the Coordinator template, as leadership-applicant.test.mjs does, so a start can succeed.
  const adv = await import("../netlify/lib/domain/advancement.mjs");
  const taylor = await personId(TAYLOR);
  await tx(async (d) => {
    const cur = await adv.currentTemplate(d, "coordinator");
    await adv.publishTemplate(d, taylor, "Taylor Brooks", "coordinator", cur.def);
  });
  // Alex is an Active supporter, and the Coordinator eligibility the wizard carries through is
  // the one leadership-applicant.test.mjs uses (readiness not required).
  const alexId = await personId(ALEX);
  const [{ label }] = await sql(`SELECT label FROM program_years WHERE is_current`);
  await sql(`INSERT INTO supporters (person_id, ssid, activated_at) VALUES ($1,'#9001',NOW()) ON CONFLICT DO NOTHING`, [alexId]);
  await sql(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
             VALUES ($1,$2,'Returning','Active','Available',NOW()) ON CONFLICT DO NOTHING`, [alexId, label]);
  await setSettingRaw("advancement.coordinator.eligibility",
    { active_supporter: true, good_standing: true, readiness_complete: false, confirmed_coordinator: false });
});
after(async () => { await db.close(); await closeAdmin(); });

const settingsOf = async (cookie) => {
  const r = await api("ops.settings", {}, { cookie });
  assert.equal(r.ok, true, JSON.stringify(r));
  return r;
};
const rowOf = (r, key) => (r.settings || []).find((x) => x.key === key);
const guidedOf = (r, key) => (r.guidedSettings || []).find((x) => x.key === key);

/* Save through the wizard path: ops.settings.apply with the versions the settings read gave. */
async function applyWizard(cookie, values) {
  const r = await settingsOf(cookie);
  const changes = Object.entries(values).map(([key, value]) => {
    const row = rowOf(r, key);
    assert.ok(row, `${key} reads in ops.settings`);
    return { key, value, version: row.version };
  });
  const out = await api("ops.settings.apply", { changes }, { cookie });
  assert.equal(out.ok, true, JSON.stringify(out));
  return out;
}

/* Save one position through the Leadership Applications wizard's path, built from the
 * guidedSettings rows exactly as the wizard builds it (eligibility carried through). */
async function savePositionWizard(cookie, position, { enabled, window }) {
  const r = await settingsOf(cookie);
  const g = (part) => guidedOf(r, `advancement.${position}.${part}`);
  const out = await api("advancement.settings.save", {
    position, lifecycle: { enabled, window, eligibility: g("eligibility").value },
    versions: { [`advancement.${position}.enabled`]: g("enabled").version, [`advancement.${position}.window`]: g("window").version, [`advancement.${position}.eligibility`]: g("eligibility").version },
  }, { cookie });
  assert.equal(out.ok, true, JSON.stringify(out));
  return out;
}

test("every wizard key reads in ops.settings at its seeded default, editable by the Associate Director", async () => {
  const r = await settingsOf(priya);
  const expected = {
    "matching.decline_pause_at": 3, "matching.decline_pause_days": 0,
    "program.break": false, "program.break_from": "", "program.break_until": "",
    "mail.morning_hour": 9, "applications.digest": true, "alumni.signups_open": true,
  };
  for (const [key, value] of Object.entries(expected)) {
    const row = rowOf(r, key);
    assert.ok(row, `${key} is listed`);
    assert.equal(row.value, value, `${key} default`);
    assert.equal(row.editable, true, `${key} editable`);
  }
  // The Leadership Applications lifecycle reads through guidedSettings, defaults filled in.
  assert.equal((r.guidedSettings || []).length, 6);
  assert.equal(guidedOf(r, "advancement.coordinator.enabled").value, false);
  assert.deepEqual(guidedOf(r, "advancement.coordinator.window").value, { mode: "rolling" });
  assert.equal(guidedOf(r, "advancement.coordinator.enabled").editable, true);
  // A supporter holds none of it: ops.settings itself is refused.
  const asAlex = await api("ops.settings", {}, { cookie: alex });
  assert.equal(asAlex.ok, false, "ops.settings is staff-gated for a supporter");
});

test("Daily Email: the wizard's changes round-trip through ops.settings.apply", async () => {
  await applyWizard(priya, { "mail.morning_hour": 14 });
  const r = await settingsOf(priya);
  assert.equal(rowOf(r, "mail.morning_hour").value, 14);
  // The digest switch is not the Daily Email wizard's to change (combine ruling, 3 December 2026).
  assert.equal(rowOf(r, "applications.digest").value, true);
  await applyWizard(priya, { "mail.morning_hour": 9 });
});

test("Onboarding Reminders: the digest switch round-trips with the wizard's other timings", async () => {
  const before = await settingsOf(priya);
  const cur = {};
  for (const k of ["applications.reminder_hours", "applications.nudge_days", "applications.nudge_max", "applications.missed_after_days", "applications.link_days", "applications.digest"]) cur[k] = rowOf(before, k).value;
  await applyWizard(priya, { ...cur, "applications.digest": !cur["applications.digest"] });
  const r = await settingsOf(priya);
  assert.equal(rowOf(r, "applications.digest").value, !cur["applications.digest"]);
  for (const k of Object.keys(cur)) if (k !== "applications.digest") assert.equal(rowOf(r, k).value, cur[k], `${k} unchanged`);
  await applyWizard(priya, cur);
});

/* ---- the decline flow (the shape of decline-pause.test.mjs) ---- */
let caseSeq = 0;
async function proposeTo(email) {
  const { caseId } = await newCase({ email: `fictional.wiz${++caseSeq}@wisc.edu` });
  await screenAndClear(caseId);
  const pid = await personId(email);
  const d = await caseDetail(caseId, rc);
  const p = await api("coord.propose", { caseId, version: d.case.version, personIds: [pid] }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  const d2 = await caseDetail(caseId, rc);
  return { caseId, version: d2.case.version, ids: d2.assignments.filter((a) => a.status === "proposed").map((a) => a.id) };
}
async function declineOnce(email) {
  const { caseId, version, ids } = await proposeTo(email);
  const ap = await api("coord.approveDispatch", { caseId, version, assignmentIds: ids }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  await drain();
  const row = (await sql(`SELECT * FROM assignments WHERE case_id = $1 AND person_id = $2`, [caseId, await personId(email)]))[0];
  assert.equal(row.status, "offered");
  const ck = await sessionFor(email);
  const r = await api("supporter.decline", { id: row.id }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  await drain();
}
const availabilityOf = async (email) => (await sql(
  `SELECT sy.availability FROM supporter_years sy JOIN people p ON p.id = sy.person_id
    WHERE p.email = $1 ORDER BY sy.program_year DESC LIMIT 1`, [email]))[0].availability;
const openPauseOf = async (email) => (await sql(
  `SELECT sp.* FROM supporter_pauses sp JOIN people p ON p.id = sp.person_id WHERE p.email = $1 AND sp.cleared_at IS NULL`, [email]))[0] || null;
const expirePauses = async () => {
  const { expireDeclinePauses } = await import("../netlify/lib/domain/pauses.mjs");
  return tx((d) => expireDeclinePauses(d));
};

test("Decline Pause: at the default length a pause never ends by itself; at 7 days an old one does", async () => {
  await declineOnce(BLAKE); await declineOnce(BLAKE); await declineOnce(BLAKE);
  assert.equal(await availabilityOf(BLAKE), "Unavailable");
  const pause = await openPauseOf(BLAKE);
  assert.ok(pause && pause.set_by === "system" && pause.coordinator_clear === false, JSON.stringify(pause));
  await sql(`UPDATE supporter_pauses SET set_at = now() - interval '8 days' WHERE person_id = $1 AND cleared_at IS NULL`, [await personId(BLAKE)]);
  // Default (0 days, set by migration 077): even an 8-day-old pause stays.
  assert.equal((await expirePauses()).cleared, 0);
  assert.equal(await availabilityOf(BLAKE), "Unavailable");
  // The wizard's save: 7 days. Now the same pause ends by itself.
  await applyWizard(priya, { "matching.decline_pause_days": 7 });
  assert.equal((await expirePauses()).cleared, 1);
  assert.equal(await availabilityOf(BLAKE), "Available");
  assert.equal(await openPauseOf(BLAKE), null);
});

test("Decline Pause: a second automatic pause is coordinator-clear only and never ends by itself", async () => {
  // The streak is still at the count, so one more decline pauses Blake again — a second
  // automatic pause with no completed SPILL since the first, which only a coordinator clears.
  await declineOnce(BLAKE);
  const pause = await openPauseOf(BLAKE);
  assert.ok(pause && pause.coordinator_clear === true, JSON.stringify(pause));
  await sql(`UPDATE supporter_pauses SET set_at = now() - interval '30 days' WHERE person_id = $1 AND cleared_at IS NULL`, [await personId(BLAKE)]);
  assert.equal((await expirePauses()).cleared, 0, "a coordinator-clear pause stays, however old");
  assert.equal(await availabilityOf(BLAKE), "Unavailable");
  await applyWizard(priya, { "matching.decline_pause_days": 0 });
});

test("Break Mode: while it runs a new offer is refused; after its end date the mode stops applying", async () => {
  const { breakActive, windowMode } = await import("../netlify/lib/settings.mjs");
  const mode = () => tx((d) => windowMode(d));
  const active = () => tx((d) => breakActive(d));
  assert.equal(await mode(), "standard");
  // On, starting today, ending in a week — saved through the wizard's apply path.
  await applyWizard(priya, { "program.break": true, "program.break_from": day(0), "program.break_until": day(7) });
  assert.equal(await active(), true);
  assert.equal(await mode(), "finals", "the response window is the Finals window while a break runs");
  const { caseId, version, ids } = await proposeTo(ALEX);
  const refused = await api("coord.approveDispatch", { caseId, version, assignmentIds: ids }, { cookie: rc });
  assert.equal(refused.ok, false, JSON.stringify(refused));
  assert.equal(refused.code, "offers.on_break");
  // The end date passes: the mode stops applying by itself, and the same approval goes out.
  await setSettingRaw("program.break_until", day(-1));
  assert.equal(await active(), false);
  assert.equal(await mode(), "standard");
  const d2 = await caseDetail(caseId, rc);
  const ok = await api("coord.approveDispatch", { caseId, version: d2.case.version, assignmentIds: ids }, { cookie: rc });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  await applyWizard(priya, { "program.break": false, "program.break_from": "", "program.break_until": "" });
});

test("Alumni Sign-Ups: closed refuses the public form and the page data says so; open accepts again", async () => {
  const { handle } = await import("../netlify/lib/router.mjs");
  const page = async () => (await (await handle(new Request("http://localhost:8888/api/public/alumni"))).json());
  assert.equal((await page()).signupsOpen, true);
  const ok = await api("alumni.signup", { name: "Fictional Alum", email: "fictional.wiz.alum@example.org", years: "2016–18", captchaToken: "XXXX.DUMMY.TOKEN.XXXX" });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  await applyWizard(priya, { "alumni.signups_open": false });
  assert.equal((await page()).signupsOpen, false);
  const refused = await api("alumni.signup", { name: "Fictional Alum", email: "fictional.wiz2@example.org", years: "2016–18", captchaToken: "XXXX.DUMMY.TOKEN.XXXX" });
  assert.equal(refused.ok, false, JSON.stringify(refused));
  assert.equal(refused.code, "alumni.closed");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM alumni_signups WHERE email = 'fictional.wiz2@example.org'`))[0].n, 0, "nothing was written");
  await applyWizard(priya, { "alumni.signups_open": true });
  const again = await api("alumni.signup", { name: "Fictional Alum", email: "fictional.wiz2@example.org", years: "2016–18", captchaToken: "XXXX.DUMMY.TOKEN.XXXX" });
  assert.equal(again.ok, true, JSON.stringify(again));
});

test("Leadership Applications: the wizard's save opens and closes the window, and a closed window refuses a start", async () => {
  const on = await api("advancement.interest", { position: "coordinator", on: true }, { cookie: alex });
  assert.equal(on.ok, true, JSON.stringify(on));
  // Closed (the default): a start is refused on the server.
  const closed = await api("advancement.start", { position: "coordinator" }, { cookie: alex });
  assert.equal(closed.code, "advancement.closed", JSON.stringify(closed));
  // Open with a future window: still refused, and the applicant sees the dates.
  await savePositionWizard(priya, "coordinator", { enabled: true, window: { mode: "window", opens: day(7), closes: day(14) } });
  const early = await api("advancement.start", { position: "coordinator" }, { cookie: alex });
  assert.equal(early.code, "advancement.closed", JSON.stringify(early));
  const opp = await api("advancement.opportunities", {}, { cookie: alex });
  const coord = opp.positions.find((p) => p.position === "coordinator");
  assert.equal(coord.window.opens, day(7), "the applicant sees the opening date");
  assert.equal(coord.window.closes, day(14), "the applicant sees the closing date");
  // The guided read carries what the wizard saved.
  const r = await settingsOf(priya);
  assert.equal(guidedOf(r, "advancement.coordinator.enabled").value, true);
  assert.deepEqual(guidedOf(r, "advancement.coordinator.window").value, { mode: "window", opens: day(7), closes: day(14) });
  // Rolling, still open: the start goes through.
  await savePositionWizard(priya, "coordinator", { enabled: true, window: { mode: "rolling" } });
  const started = await api("advancement.start", { position: "coordinator" }, { cookie: alex });
  assert.equal(started.ok, true, JSON.stringify(started));
  assert.equal(started.view.application.status, "draft");
});
