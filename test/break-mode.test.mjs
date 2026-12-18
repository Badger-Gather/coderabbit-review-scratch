/* Vacation mode ("on a break"): the homepage keeps the message box but nothing can be sent, whatever
 * a browser does; the public bundle says so and gives the back-on date. And the final package has
 * no coordinator note: the owner removed "A note from your coordinator". */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, setSettingRaw, drain, outbox } from "./helpers.mjs";
import { caseReadyToSend, caseDetail, RC } from "./flow.mjs";

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live"); });
after(async () => { await db.close(); await closeAdmin(); });

const MSG = "A fictional message written during the break, long enough to pass the minimum length.";
const bundle = async () => {
  const { handle } = await import("../netlify/lib/router.mjs");
  return (await handle(new Request("http://localhost:8888/api/public/bundle"))).json();
};

test("on a break: the bundle says so, intake is refused on the server, and switching it off reopens intake", async () => {
  const tech = await sessionFor("taylor.brooks@example.org");
  assert.equal((await api("ops.setting.save", { key: "intake.break", value: true, reason: "winter break" }, { cookie: tech })).ok, true);
  assert.equal((await api("ops.setting.save", { key: "intake.break_until", value: "2027-01-19", reason: "winter break" }, { cookie: tech })).ok, true);
  assert.equal((await api("ops.setting.save", { key: "intake.break_until", value: "next week", reason: "bad" }, { cookie: tech })).ok, false, "a date or nothing");
  let b = await bundle();
  assert.deepEqual([b.intake.onBreak, b.intake.open, b.intake.backOn], [true, false, "2027-01-19"]);
  assert.equal((await api("intake.submit", { email: "fictional.break@wisc.edu", message: MSG, captchaToken: "ok", nonce: "break-1" })).code, "intake.break");
  assert.equal((await api("ops.setting.save", { key: "intake.break", value: false, reason: "back" }, { cookie: tech })).ok, true);
  b = await bundle();
  assert.deepEqual([b.intake.onBreak, b.intake.open, b.intake.backOn], [false, true, ""]);
  assert.equal((await api("intake.submit", { email: "fictional.break@wisc.edu", message: MSG, captchaToken: "ok", nonce: "break-2" })).ok, true);
});

test("the bundle says when responses usually arrive, from the deadline settings: 48 hours normally, 60 in finals", async () => {
  // 12 hours to accept, plus the longest writing window for the mode (36 overnight; 48 during finals).
  assert.equal((await bundle()).intake.expectHours, 48);
  await setSettingRaw("program.mode", "finals");
  assert.equal((await bundle()).intake.expectHours, 60);
  await setSettingRaw("program.mode", "standard");
  assert.equal((await bundle()).intake.expectHours, 48);
});

test("a Student Supporter can't turn break mode on (it needs the intake setting permission)", async () => {
  const supporter = await sessionFor("alex.moreno@example.org");
  assert.equal((await api("ops.setting.save", { key: "intake.break", value: true, reason: "x" }, { cookie: supporter })).ok, false);
});

test("the final email and package carry no coordinator note, even if one is sent", async () => {
  const c = await caseReadyToSend({ email: "fictional.nonote@wisc.edu" });
  const rc = await sessionFor(RC);
  let d = await caseDetail(c.caseId, rc);
  const ids = d.responses.filter((r) => r.reviewStatus === "approved").map((r) => r.id).slice(0, 3);
  const comp = await api("coord.package.compose", { caseId: c.caseId, version: d.case.version, responseIds: ids, resources: [], note: "A note that should not appear." }, { cookie: rc });
  assert.equal(comp.ok, true, JSON.stringify(comp));
  const pv = await api("coord.package.preview", { packageId: comp.packageId }, { cookie: rc });
  assert.equal(/A note that should not appear|note from your coordinator/i.test(pv.email.html + pv.email.text), false);
  assert.equal(pv.web.note === undefined || pv.web.note === "", true);
  d = await caseDetail(c.caseId, rc);
  assert.equal((await api("coord.package.approve", { packageId: comp.packageId, contentHash: pv.contentHash, previewToken: pv.previewToken, version: d.case.version }, { cookie: rc })).ok, true);
  d = await caseDetail(c.caseId, rc);
  assert.equal((await api("coord.package.send", { packageId: comp.packageId, version: d.case.version }, { cookie: rc })).ok, true);
  await drain();
  const f = outbox.find((m) => m.to === "fictional.nonote@wisc.edu" && m.subject.startsWith("Your Badger SPILL responses"));
  assert.ok(f);
  assert.equal(/note from your coordinator|should not appear/i.test(f.html + f.text), false);
});
