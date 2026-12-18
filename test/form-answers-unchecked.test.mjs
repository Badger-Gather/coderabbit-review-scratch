/* Form Answers is the home of the file-checking job (combine candidate 22, 3 December 2026):
 * the files sent with a form's responses that still wait for a reviewer's check — the RRR
 * screenshot above all — are listed by the applicants.forms reply itself, with the response
 * each one rides on, so the job no longer starts by opening one person at a time. Checking
 * the file (the same applicants.fileCheck the response page presses) empties the list, and
 * only then does the file's requirement count. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, drain, mailTo, cookieValue } from "./helpers.mjs";

let db;
const MEMBERSHIP = "morgan.lee@example.org";
const A = "fictional.applicant.unchecked@wisc.edu";
const JOIN = "__Host-spill_join";
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c60000000049454e44ae426082", "hex").toString("base64");

const S = {};
const tokenIn = (m) => { const x = /\/join\/#t=([A-Za-z0-9_-]+)/.exec((m && m.text) || ""); return x ? x[1] : ""; };
const lastLink = (email) => tokenIn(mailTo(email).filter((m) => tokenIn(m)).pop());

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  const { tx } = await import("../netlify/lib/db.mjs");
  const { seedFictionalTraining } = await import("../netlify/lib/domain/training.mjs");
  await tx((t) => seedFictionalTraining(t));
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("applications.open", true);

  // Apply, be invited, and follow the private link, as applications.test.mjs does.
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'apply%' OR bucket LIKE 'join%'`);
  const r = await api("apply.submit", { captchaToken: "ok", answers: {
    eligibility: true, name: "Robin Fictional", pronouns: "they/them", email: A, phone: "608-555-0100", graduation: "Spring 2028",
    why: "A fictional reason for applying, long enough to read like a real answer.", resource: "A fictional campus resource I would invite a friend to.",
    commitment: true, session: "fx-training-1", ai: true } });
  assert.equal(r.ok, true, JSON.stringify(r));
  S.a = (await sql(`SELECT id FROM applicants WHERE lower(email) = $1`, [A]))[0].id;
  await drain();
  const ex = await api("join.exchange", { token: lastLink(A) });
  assert.equal(ex.ok, true, JSON.stringify(ex));
  S.join = cookieValue(ex.setCookies, JOIN);
  S.staff = await sessionFor(MEMBERSHIP);
  // Checked in: the onboarding forms open.
  assert.equal((await api("applicants.attendance", { ids: [S.a], value: "attended" }, { cookie: S.staff })).changed, 1);
  // The onboarding form, with its RRR screenshot.
  const up = await api("join.upload", { form: "onboarding_form", question: "rrr", name: "rrr.png", dataBase64: PNG }, { cookie: S.join });
  assert.equal(up.ok, true, JSON.stringify(up));
  S.file = up.file.id;
  const ob = await api("join.submit", { form: "onboarding_form", answers: { rrr: S.file, win: true, wiscard: "123456", tshirt: "M", majors: "Fictional Studies" } }, { cookie: S.join });
  assert.equal(ob.ok, true, JSON.stringify(ob));
});
after(async () => { await db.close(); await closeAdmin(); });

test("Form Answers lists the file waiting to be checked, on its response", async () => {
  const r = await api("applicants.forms", { form: "onboarding_form" }, { cookie: S.staff });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  const mine = r.unchecked.filter((f) => f.email === A);
  assert.equal(mine.length, 1);
  const f = mine[0];
  assert.deepEqual([f.id, f.fileName, f.kind, f.name, f.email], [S.file, "rrr.png", "rrr", "Robin Fictional", A]);
  assert.ok(r.rows.some((x) => x.id === f.responseId && x.email === A), "the unchecked file rides on a listed response");
  // A form with no checkable uploads has none waiting.
  const other = await api("applicants.forms", { form: "application" }, { cookie: S.staff });
  assert.deepEqual(other.unchecked, []);
});

test("checking the file empties the list, and only then does the requirement count", async () => {
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM readiness_events WHERE lower(email) = $1 AND kind = 'rrr'`, [A]))[0].n, 0, "nothing counts before the check");
  assert.equal((await api("applicants.fileCheck", { id: S.file }, { cookie: S.staff })).ok, true);
  const r = await api("applicants.forms", { form: "onboarding_form" }, { cookie: S.staff });
  assert.deepEqual(r.unchecked.filter((f) => f.email === A), []);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM readiness_events WHERE lower(email) = $1 AND kind = 'rrr'`, [A]))[0].n, 1, "the check is what records it");
});
