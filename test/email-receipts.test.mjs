/* Tracing an email: every email carries its ID (OM-…) under the footer with an editable label; the
 * screens a coordinator works from list each email with that ID and whether the mail service took it;
 * Operations can find any email by the ID someone quotes. Fictional people and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, drain, mailTo } from "./helpers.mjs";
import { renderEmail, validateShared, sharedText } from "../site/shared/render-email.mjs";
import { EMAIL_SHARED } from "../site/shared/email-templates.mjs";
import { SAMPLE_VARS, SAMPLE_DATA } from "../site/shared/sample-data.mjs";

let db;
const MEMBERSHIP = "morgan.lee@example.org";
const TECH = "taylor.brooks@example.org";
const SUPPORTER = "alex.moreno@example.org";
const A = "fictional.receipt.one@wisc.edu";
const S = {};

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  const { tx } = await import("../netlify/lib/db.mjs");
  const { seedFictionalTraining } = await import("../netlify/lib/domain/training.mjs");
  await tx((t) => seedFictionalTraining(t));
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("applications.open", true);
});
after(async () => { await db.close(); await closeAdmin(); });

test("every email ends with its ID; the label and the logo's description are editable, the ID is not", () => {
  const plain = renderEmail({ templateKey: "forms_reminder", vars: SAMPLE_VARS, data: SAMPLE_DATA });
  assert.match(plain.text, new RegExp(`${EMAIL_SHARED.idLabel}: ${SAMPLE_VARS.reference}`));
  assert.match(plain.html, new RegExp(`${EMAIL_SHARED.idLabel}: ${SAMPLE_VARS.reference}`));
  assert.match(plain.html, /alt="Badger SPILL"/);

  const edited = renderEmail({ templateKey: "forms_reminder", vars: SAMPLE_VARS, data: SAMPLE_DATA, emailData: { shared: { idLabel: "Trace this email with", logoAlt: "Badger SPILL logo" } } });
  assert.match(edited.text, /Trace this email with: OM-SAMPLE0001/);
  assert.match(edited.html, /alt="Badger SPILL logo"/);
  // An empty label falls back to the default: the ID is never printed without one, never left out.
  assert.equal(sharedText({ shared: { idLabel: "  " } }).idLabel, EMAIL_SHARED.idLabel);

  assert.deepEqual(validateShared({ idLabel: "Email ID" }), []);
  for (const bad of [{ idLabel: "" }, { idLabel: "x".repeat(41) }, { idLabel: "two\nlines" }, { idLabel: "{{reference}}" }, { idLabel: "<b>x</b>" }, "text"]) {
    assert.ok(validateShared(bad).length, JSON.stringify(bad));
  }
  // A text for a field that doesn't exist is a stray (the owner, 24 November 2026): not
  // refused here — publishing drops it with a warning (publish-warnings.test.mjs).
  assert.deepEqual(validateShared({ colour: "red" }), []);
});

test("publishing refuses a bad shared label, and accepts a good one", async () => {
  const { validateScopeData } = await import("../netlify/lib/content.mjs");
  assert.ok(validateScopeData("email", { shared: { idLabel: "" } }).length);
  assert.deepEqual(validateScopeData("email", { shared: { idLabel: "Email ID", logoAlt: "Badger SPILL" } }), []);
});

test("Membership sees every email to an applicant with its ID and whether it went", async () => {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'apply%'`);
  const r = await api("apply.submit", { captchaToken: "ok", answers: { eligibility: true, name: "Rory Fictional", pronouns: "they/them", email: A, phone: "608-555-0100",
    graduation: "Spring 2028", why: "A fictional reason for applying, long enough to read like a real answer.", resource: "A fictional campus resource.", commitment: true, session: "fx-training-1", ai: true } });
  assert.equal(r.ok, true, JSON.stringify(r));
  const a = (await sql(`SELECT * FROM applicants WHERE email = $1`, [A]))[0];
  S.a = a.id;
  const ck = await sessionFor(MEMBERSHIP);

  let d = await api("applicants.detail", { id: a.id }, { cookie: ck });
  const invite = d.emails.find((m) => m.kind === "application_invited");
  assert.ok(invite, JSON.stringify(d.emails.map((m) => m.kind)));
  assert.equal(invite.status, "queued");
  assert.match(invite.id, /^OM-[0-9A-HJKMNP-TV-Z]{10}$/);
  assert.ok(d.emails.some((m) => m.kind === "training_reminder" && new Date(m.not_before) > new Date()), "the reminder shows as scheduled");
  for (const m of d.emails) for (const k of Object.keys(m)) assert.doesNotMatch(String(m[k]), /@/, `no address in ${k}`);

  await drain();
  const sent = mailTo(A).find((m) => /invited/i.test(m.subject));
  assert.ok(sent.text.includes(`Email ID: ${invite.id}`), "the email carries the same ID the portal shows");
  const again = (await api("applicants.emails", { id: a.id }, { cookie: ck })).emails.find((m) => m.id === invite.id);
  assert.equal(again.status, "sent");
  assert.ok(again.sent_at);

  const sup = await sessionFor(SUPPORTER);
  assert.equal((await api("applicants.emails", { id: a.id }, { cookie: sup })).code, "perm.denied");
  assert.equal((await api("applicants.emails", { id: "00000000-0000-4000-8000-000000000000" }, { cookie: ck })).code, "not_found");
  S.id = invite.id;
});

test("Operations finds an email by the ID however it is typed", async () => {
  const ck = await sessionFor(TECH);
  for (const typed of [S.id, S.id.toLowerCase(), S.id.slice(3), ` om ${S.id.slice(3).toLowerCase()} `]) {
    const r = await api("ops.queue", { id: typed }, { cookie: ck });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.messages.map((m) => m.id), [S.id], typed);
    assert.equal(r.messages[0].applicant_id, S.a);
    assert.match(r.messages[0].applicant_ref, /^AP-/);
  }
  assert.deepEqual((await api("ops.queue", { id: "OM-0000000000" }, { cookie: ck })).messages, []);
  // A Student Supporter is refused. (The Membership Coordinator stood here until the sunset fold
  // of 6 December 2026 gave that role the operations set, the mail queue included.)
  assert.equal((await api("ops.queue", { id: S.id }, { cookie: await sessionFor(SUPPORTER) })).code, "perm.denied");
});
