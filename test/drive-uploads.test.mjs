/* Uploads copied to the Badger Supports Google Drive: Workbook Sync is offered the uploads on submitted
 * forms (never a test one, never one still unsubmitted), with their bytes and where to file them; what
 * it reports back is checked before the portal links to it; a file that keeps failing stops being
 * offered until Operations tries it again. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, service, SERVICE } from "./helpers.mjs";
import { DEFAULT_FORMS } from "../site/shared/forms.mjs";

let db;
const MEMBERSHIP = "morgan.lee@example.org";
const TECH = "taylor.brooks@example.org";
const A = "fictional.drive.one@wisc.edu";
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c50000000049454e44ae426082", "hex");
const S = {};

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  const { tx } = await import("../netlify/lib/db.mjs");
  const { seedFictionalTraining } = await import("../netlify/lib/domain/training.mjs");
  await tx((t) => seedFictionalTraining(t));
  await setSettingRaw("applications.open", true);
});
after(async () => { await db.close(); await closeAdmin(); });

/* A submitted onboarding form with one upload, written straight to the tables. */
async function submitted({ applicant, name, isTest = false, submitted = true }) {
  const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  const ref = `F-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
  const r = submitted ? (await sql(
    `INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, email, answers, is_test)
     VALUES ($1, 'onboarding_form', 0, $2, $3, $4, '{}'::jsonb, $5) RETURNING id`, [ref, year, applicant, A, isTest]))[0].id : null;
  const f = (await sql(
    `INSERT INTO form_files (applicant_id, form_key, question_id, name, mime, size, sha256, bytes, response_id, is_test)
     VALUES ($1, 'onboarding_form', 'rrr', $2, 'image/png', $3, $4, $5, $6, $7) RETURNING id`,
    [applicant, name, PNG.length, crypto.createHash("sha256").update(PNG).digest("hex"), PNG, r, isTest]))[0].id;
  if (r) await sql(`UPDATE form_responses SET answers = jsonb_build_object('rrr', $2::text) WHERE id = $1`, [r, f]);
  return { response: r, file: f, ref, year };
}

test("Workbook Sync is offered submitted uploads, with their bytes and where to file them", async () => {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'apply%'`);
  const r = await api("apply.submit", { captchaToken: "ok", answers: { eligibility: true, name: "Rory Drive", pronouns: "they/them", email: A, phone: "608-555-0100",
    graduation: "Spring 2028", why: "A fictional reason for applying, long enough to read like a real answer.", resource: "A fictional campus resource.", commitment: true, session: "fx-training-1", ai: true } });
  assert.equal(r.ok, true, JSON.stringify(r));
  const a = (await sql(`SELECT id, ref FROM applicants WHERE email = $1`, [A]))[0];
  S.a = a;
  S.one = await submitted({ applicant: a.id, name: "rrr done.png" });
  await submitted({ applicant: a.id, name: "draft.png", submitted: false });
  await submitted({ applicant: a.id, name: "test.png", isTest: true });

  // Only a key with the ops:files scope may ask.
  assert.equal((await service("files.pending", {}, SERVICE.sync)).status, 401);
  const p = await service("files.pending", { limit: 5 }, SERVICE.files);
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.deepEqual(p.files.map((f) => f.id), [S.one.file], "never a draft, never a test upload");
  const f = p.files[0];
  assert.deepEqual(Buffer.from(f.bytes, "base64"), PNG);
  assert.equal(f.sha256, crypto.createHash("sha256").update(PNG).digest("hex"));
  assert.deepEqual(f.folder, [S.one.year, DEFAULT_FORMS.onboarding_form.title, `Rory Drive (${a.ref})`]);
  assert.equal(f.fileName, `rrr done · ${S.one.file.slice(0, 8)}.png`);
  assert.match(f.question, /\S/);
  assert.equal(f.response, S.one.ref);
  assert.equal(p.more, false);
});

test("what comes back is checked; the portal links to the Drive copy", async () => {
  // Not a Google address: a failure, not a link.
  let ack = await service("files.ack", { results: [{ id: S.one.file, driveFileId: "1FakeDrive00000001", url: "https://example.org/evil" }] }, SERVICE.files);
  assert.equal(ack.ok, true, JSON.stringify(ack));
  assert.deepEqual([ack.copied, ack.failed, ack.waiting], [0, 1, 1]);
  assert.equal((await sql(`SELECT drive_url, drive_attempts FROM form_files WHERE id = $1`, [S.one.file]))[0].drive_attempts, 1);

  const url = "https://drive.google.com/file/d/1FakeDrive00000001/view?usp=drivesdk";
  ack = await service("files.ack", { results: [{ id: S.one.file, driveFileId: "1FakeDrive00000001", url }, { id: "not-a-uuid", driveFileId: "x", url }] }, SERVICE.files);
  assert.deepEqual([ack.copied, ack.failed, ack.waiting, ack.stuck], [1, 0, 0, 0]);
  assert.deepEqual((await service("files.pending", {}, SERVICE.files)).files, [], "copied: not offered again");

  const view = await api("applicants.response", { id: S.one.response }, { cookie: await sessionFor(MEMBERSHIP) });
  assert.equal(view.ok, true, JSON.stringify(view));
  assert.equal(view.files.find((x) => x.id === S.one.file).driveUrl, url);
  const health = (await api("ops.health", {}, { cookie: await sessionFor(TECH) }));
  assert.ok(health.components.some((c) => c.component === "apps-script.workbook-sync.drive" && c.last_success_at));
});

test("five failures and it waits for Operations, who can offer it again", async () => {
  const two = await submitted({ applicant: S.a.id, name: "second.png" });
  for (let i = 0; i < 5; i++) {
    const ack = await service("files.ack", { results: [{ id: two.file, error: `Drive refused it for fictional.someone@wisc.edu (${i})` }] }, SERVICE.files);
    assert.equal(ack.failed, 1);
  }
  assert.deepEqual((await service("files.pending", {}, SERVICE.files)).files, []);
  const row = (await sql(`SELECT drive_error FROM form_files WHERE id = $1`, [two.file]))[0];
  assert.doesNotMatch(row.drive_error, /@/, "no address kept in the error");
  const tech = await sessionFor(TECH);
  let health = await api("ops.health", {}, { cookie: tech });
  assert.deepEqual(health.drive, { waiting: 0, stuck: 1 });
  assert.ok(health.components.some((c) => c.component === "apps-script.workbook-sync.drive" && c.last_error_at));

  // A Student Supporter is refused. (The Membership Coordinator stood here until the sunset fold
  // of 6 December 2026 gave that role the operations set, the retry included.)
  assert.equal((await api("ops.drive.retry", {}, { cookie: await sessionFor("alex.moreno@example.org") })).code, "perm.denied");
  const retry = await api("ops.drive.retry", {}, { cookie: tech });
  assert.equal(retry.retried, 1);
  assert.deepEqual((await service("files.pending", {}, SERVICE.files)).files.map((f) => f.id), [two.file]);
  health = await api("ops.health", {}, { cookie: tech });
  assert.deepEqual(health.drive, { waiting: 1, stuck: 0 });
});
