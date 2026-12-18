/* The two monthly workload caps (the draft policies' aims, built 2 December 2026):
 * matching.max_assignments_per_month and matching.max_sensitive_per_month, beside the
 * open-assignment cap. Both count the assignments a supporter accepted in the current
 * calendar month; at a cap, matching and offers stop reaching them until the month
 * turns. The sensitive cap counts only SPILLs on a sensitive topic (the
 * cases.sensitive_topics list) and blocks only sensitive SPILLs. The numbers are
 * settings — seeded by migration 085, changed under Operations › Settings. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, drain, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, offer, caseDetail, RC } from "./flow.mjs";
import { PROGRAM_TZ } from "../site/shared/time.mjs";

let db; const S = {};
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  // The procedure's sensitive topics are not fixture topics; topics are rows a
  // Coordinator maintains, so the test adds them the same way, in the table.
  await sql(`INSERT INTO topics (key, label) VALUES ('suicide','Suicide'), ('self-harm','Self-Harm'), ('violence','Violence'), ('abuse','Abuse'), ('sexual-assault','Sexual Assault') ON CONFLICT (key) DO NOTHING`);
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
});
after(async () => { await db.close(); await closeAdmin(); });

let caseNo = 0;
async function clearedCase(topics) {
  caseNo++;
  const c = await newCase({ email: `fictional.caps.${caseNo}@wisc.edu` });
  await screenAndClear(c.caseId, topics);
  return c.caseId;
}
async function recommendIds(caseId) {
  const rc = await sessionFor(RC);
  const rec = await api("coord.recommend", { caseId }, { cookie: rc });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  return rec.candidates.map((c) => c.personId);
}
async function propose(caseId, personIds, manual = true) {
  const rc = await sessionFor(RC);
  const d = await caseDetail(caseId, rc);
  return api("coord.propose", { caseId, version: d.case.version, personIds, manual }, { cookie: rc });
}
async function accept(assignment) {
  const ck = await sessionFor(assignment.email);
  const r = await api("supporter.accept", { id: assignment.id }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
}
/* Propose and dispatch one named supporter, the flow helper's steps for one person. */
async function dispatchTo(caseId, personId) {
  const rc = await sessionFor(RC);
  const p = await propose(caseId, [personId], false);
  assert.equal(p.ok, true, JSON.stringify(p));
  const d = await caseDetail(caseId, rc);
  const proposed = d.assignments.filter((a) => a.status === "proposed").map((a) => a.id);
  const ap = await api("coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: proposed }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  await drain();
  return (await sql(`SELECT a.*, p.email FROM assignments a JOIN people p ON p.id = a.person_id WHERE a.case_id = $1 AND a.person_id = $2`, [caseId, personId]))[0];
}

test("monthly cap: a supporter who accepted an assignment this month is offered no more", async () => {
  await setSettingRaw("matching.max_assignments_per_month", 1);
  await setSettingRaw("matching.max_sensitive_per_month", 0);
  const case1 = await clearedCase();
  const asg = await offer(case1, 1);
  assert.equal(asg.length, 1);
  const a = asg[0];
  await accept(a);
  S.monthly = a;

  const case2 = await clearedCase();
  const ids = await recommendIds(case2);
  assert.ok(!ids.includes(a.person_id), "at the monthly cap, the supporter is not a candidate");
  assert.ok(ids.length > 0, "other supporters remain candidates");
  const p = await propose(case2, [a.person_id]);
  assert.equal(p.ok, false, JSON.stringify(p));
  assert.ok(JSON.stringify(p).includes("cap_month"), `the refusal names the monthly cap: ${JSON.stringify(p)}`);
  const p2 = await propose(case2, [ids[0]], false);
  assert.equal(p2.ok, true, `an uncapped supporter is still proposed: ${JSON.stringify(p2)}`);
});

test("monthly cap at 0: no limit — the same supporter is offered again", async () => {
  await setSettingRaw("matching.max_assignments_per_month", 0);
  const case3 = await clearedCase();
  const ids = await recommendIds(case3);
  assert.ok(ids.includes(S.monthly.person_id), "with the cap off, the supporter is a candidate again");
  const p = await propose(case3, [S.monthly.person_id], false);
  assert.equal(p.ok, true, JSON.stringify(p));
});

test("sensitive cap: blocks sensitive SPILLs only, not plain ones", async () => {
  await setSettingRaw("matching.max_assignments_per_month", 0);
  await setSettingRaw("matching.max_sensitive_per_month", 1);
  const scase = await clearedCase({ primary: "adjusting-to-college", secondary: "suicide" });
  const asg = await offer(scase, 1);
  assert.equal(asg.length, 1);
  const b = asg[0];
  await accept(b);

  const scase2 = await clearedCase({ primary: "adjusting-to-college", secondary: "suicide" });
  const ids = await recommendIds(scase2);
  assert.ok(!ids.includes(b.person_id), "at the sensitive cap, the supporter is not a candidate for a sensitive SPILL");
  const p = await propose(scase2, [b.person_id]);
  assert.equal(p.ok, false, JSON.stringify(p));
  assert.ok(JSON.stringify(p).includes("cap_sensitive"), `the refusal names the sensitive cap: ${JSON.stringify(p)}`);

  const pcase = await clearedCase();
  const ids2 = await recommendIds(pcase);
  assert.ok(ids2.includes(b.person_id), "the sensitive cap does not block a plain SPILL");
  const p2 = await propose(pcase, [b.person_id], false);
  assert.equal(p2.ok, true, JSON.stringify(p2));
});

test("the window passes: an assignment accepted last month does not count", async () => {
  await setSettingRaw("matching.max_assignments_per_month", 1);
  await setSettingRaw("matching.max_sensitive_per_month", 0);
  const caseA = await clearedCase();
  const ids = await recommendIds(caseA);
  const accepted = new Set((await sql(`SELECT DISTINCT person_id FROM assignments WHERE accepted_at IS NOT NULL`)).map((r) => r.person_id));
  const fresh = ids.find((id) => !accepted.has(id));
  assert.ok(fresh, "a supporter with no acceptance yet exists");
  const a = await dispatchTo(caseA, fresh);
  await accept(a);
  await sql(`UPDATE assignments SET accepted_at = (date_trunc('month', NOW() AT TIME ZONE $1) - INTERVAL '1 day') WHERE id = $2`, [PROGRAM_TZ, a.id]);

  const caseB = await clearedCase();
  const ids2 = await recommendIds(caseB);
  assert.ok(ids2.includes(fresh), "last month's acceptance leaves this month's cap untouched");
});

test("the caps are settings: seeded as the drafts say, saved through the settings door", async () => {
  const tech = await sessionFor("taylor.brooks@example.org");
  const list = await api("ops.settings", {}, { cookie: tech });
  assert.equal(list.ok, true, JSON.stringify(list));
  const byKey = Object.fromEntries(list.settings.map((r) => [r.key, r]));
  assert.equal(byKey["matching.max_assignments_per_month"].value, 1, "seeded at the drafts' one per month");
  assert.equal(byKey["matching.max_assignments_per_month"].label, "Maximum assignments per supporter per month");
  assert.equal(byKey["matching.max_sensitive_per_month"].value, 0, "seeded at no limit — the drafts name no number");
  assert.equal(byKey["matching.max_sensitive_per_month"].label, "Maximum sensitive assignments per supporter per month");
  assert.deepEqual(byKey["cases.sensitive_topics"].value, ["suicide", "self-harm", "violence", "abuse", "sexual-assault"]);

  const row = byKey["matching.max_assignments_per_month"];
  const saved = await api("ops.setting.save", { key: "matching.max_assignments_per_month", value: 3, version: row.version }, { cookie: tech });
  assert.equal(saved.ok, true, JSON.stringify(saved));
  const bad = await api("ops.setting.save", { key: "matching.max_assignments_per_month", value: 101, version: saved.version }, { cookie: tech });
  assert.equal(bad.ok, false, "a value outside the setting's range is refused");
  const hist = await sql(`SELECT updated_by FROM settings_history WHERE key = 'matching.max_assignments_per_month' ORDER BY version DESC LIMIT 1`);
  assert.ok(hist[0] && hist[0].updated_by, "the save is in the settings history, with who made it");
  await setSettingRaw("matching.max_assignments_per_month", 1);
});
