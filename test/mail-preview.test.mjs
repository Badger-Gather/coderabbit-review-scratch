/* See the email before it goes: asked with `preview: true`, an action runs with every check it always
 * has, the emails it would queue are rendered, and everything is rolled back. The real send that
 * follows sends what the preview showed. Fictional people and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, drain, mailTo } from "./helpers.mjs";
import { caseDetail, caseReadyToSend, newCase, screenAndClear, RC } from "./flow.mjs";

let db;
const MEMBERSHIP = "morgan.lee@example.org";
const SUPPORTER = "alex.moreno@example.org";
const A = "fictional.preview.one@wisc.edu";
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
  await setSettingRaw("applications.review", "manual");
  await setSettingRaw("intake.enabled", true);
});
after(async () => { await db.close(); await closeAdmin(); });

/* Everything a preview could leave behind. */
async function footprint() {
  const rows = async (q) => JSON.stringify(await sql(q));
  return {
    messages: await rows(`SELECT id, status FROM outbound_messages ORDER BY id`),
    audit: await rows(`SELECT COUNT(*)::int AS n FROM audit_log`),
    events: await rows(`SELECT COUNT(*)::int AS n FROM applicant_events`),
    tokens: await rows(`SELECT COUNT(*)::int AS n FROM applicant_tokens`),
    applicants: await rows(`SELECT id, status, attendance, updated_at FROM applicants ORDER BY id`),
    assignments: await rows(`SELECT id, status, version FROM assignments ORDER BY id`),
    cases: await rows(`SELECT id, status, version FROM cases ORDER BY id`),
    caseEvents: await rows(`SELECT COUNT(*)::int AS n FROM case_events`),
    packages: await rows(`SELECT id, status FROM final_packages ORDER BY id`),
    invitations: await rows(`SELECT COUNT(*)::int AS n FROM recipient_invitations`),
  };
}

test("Membership: the invite is shown exactly, and nothing is saved until it is sent", async () => {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'apply%'`);
  const r = await api("apply.submit", { captchaToken: "ok", answers: { eligibility: true, name: "Rory Preview", pronouns: "they/them", email: A, phone: "608-555-0100",
    graduation: "Spring 2028", why: "A fictional reason for applying, long enough to read like a real answer.", resource: "A fictional campus resource.", commitment: true, session: "fx-training-1", ai: true } });
  assert.equal(r.ok, true, JSON.stringify(r));
  const a = (await sql(`SELECT * FROM applicants WHERE email = $1`, [A]))[0];
  assert.equal(a.status, "applied");
  S.a = a.id;
  const ck = await sessionFor(MEMBERSHIP);

  const before = await footprint();
  const p = await api("applicants.decide", { id: a.id, decision: "invite", notify: true, preview: true }, { cookie: ck });
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.deepEqual(await footprint(), before, "a preview leaves nothing behind");

  const invite = p.previews.find((x) => x.kind === "application_invited");
  assert.ok(invite, JSON.stringify(p.previews.map((x) => x.kind)));
  assert.equal(p.previews[0].kind, "application_invited", "what goes now comes first");
  assert.deepEqual(invite.to, { kind: "applicant", name: "Rory Preview" });
  assert.match(invite.subject, /\S/);
  assert.match(invite.html, /Email ID: OM-PREVIEW/);
  assert.match(invite.text, /Email ID: OM-PREVIEW/);
  assert.ok(invite.html.includes("/#preview"), "the private link is a placeholder");
  assert.doesNotMatch(invite.html + invite.text, /\/join\/#t=/, "no real onboarding link in a preview");
  assert.ok(p.previews.some((x) => x.kind === "training_reminder" && new Date(x.notBefore) > new Date()), "a reminder for later shows as later");
  assert.equal(p.total, p.previews.length);
  for (const x of p.previews) assert.doesNotMatch(JSON.stringify(x.to), /@/, "never an address");

  // Without the email: nothing to show, still nothing saved.
  const quiet = await api("applicants.decide", { id: a.id, decision: "invite", notify: false, preview: true }, { cookie: ck });
  assert.equal(quiet.ok, true);
  assert.ok(!quiet.previews.some((x) => x.kind === "application_invited"));
  assert.deepEqual(await footprint(), before);

  // The real send sends what the preview showed.
  const go = await api("applicants.decide", { id: a.id, decision: "invite", notify: true }, { cookie: ck });
  assert.equal(go.ok, true, JSON.stringify(go));
  await drain();
  const sent = mailTo(A).find((m) => m.subject === invite.subject);
  assert.ok(sent, `sent: ${mailTo(A).map((m) => m.subject).join(" | ")}`);
  assert.match(sent.text, /Email ID: OM-[0-9A-HJKMNP-TV-Z]{10}/);
  assert.match(sent.text, /\/join\/#t=/, "the real email has the real link");
});

test("a preview is checked like the action: capability, refusals, and only actions that offer one", async () => {
  const ck = await sessionFor(MEMBERSHIP);
  // No capability: refused before anything runs.
  assert.equal((await api("applicants.attendance", { ids: [S.a], value: "no_show", preview: true }, { cookie: await sessionFor(SUPPORTER) })).code, "perm.denied");
  // The action's own refusal comes back from the preview, as it would from the send.
  assert.equal((await api("applicants.decide", { id: S.a, decision: "maybe", preview: true }, { cookie: ck })).code, "request.invalid");
  // An action without a preview refuses `preview` instead of quietly doing the real thing.
  const w = await api("applicants.withdraw", { id: S.a, confirm: true, preview: true }, { cookie: ck });
  assert.equal(w.code, "request.invalid");
  assert.equal((await sql(`SELECT status FROM applicants WHERE id = $1`, [S.a]))[0].status, "invited");
  // Missed training: the "we missed you" email, now.
  const before = await footprint();
  const m = await api("applicants.attendance", { ids: [S.a], value: "no_show", preview: true }, { cookie: ck });
  assert.equal(m.ok, true, JSON.stringify(m));
  assert.equal(m.previews[0].kind, "training_missed");
  assert.ok(new Date(m.previews[0].notBefore) <= new Date(Date.now() + 60000));
  assert.deepEqual(await footprint(), before);
  // Putting attendance back sends nothing.
  assert.equal((await api("applicants.attendance", { ids: [S.a], value: "rsvp", preview: true }, { cookie: ck })).total, 0);
});

test("a new onboarding link: shown with a placeholder, and each real one is still new", async () => {
  const ck = await sessionFor(MEMBERSHIP);
  const before = await footprint();
  const p = await api("applicants.resend", { id: S.a, preview: true }, { cookie: ck });
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.deepEqual(p.previews.map((x) => x.kind), ["applicant_link"]);
  assert.deepEqual(await footprint(), before);
});

test("Response Coordinator: the offers and the final response are shown before they go", async () => {
  const rc = await sessionFor(RC);
  const c = await newCase({ email: "fictional.preview.spiller@wisc.edu" });
  await screenAndClear(c.caseId);
  const rec = await api("coord.recommend", { caseId: c.caseId }, { cookie: rc });
  let d = await caseDetail(c.caseId, rc);
  const ids = rec.candidates.slice(0, 2).map((x) => x.personId);
  assert.equal((await api("coord.propose", { caseId: c.caseId, version: d.case.version, personIds: ids }, { cookie: rc })).ok, true);
  d = await caseDetail(c.caseId, rc);
  const proposed = d.assignments.filter((a) => a.status === "proposed").map((a) => a.id);

  const before = await footprint();
  const p = await api("coord.approveDispatch", { caseId: c.caseId, version: d.case.version, assignmentIds: proposed, preview: true }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.deepEqual(await footprint(), before, "no offer, no status change, no case event");
  assert.equal(p.total, proposed.length);
  const slots = (await sql(`SELECT a.assignment_id FROM assignments a WHERE a.id = ANY($1::uuid[]) ORDER BY a.slot`, [proposed])).map((x) => x.assignment_id);
  assert.deepEqual(p.previews.map((x) => x.subject.match(/SPILL-\d+-\d+/)[0]), slots, "in the order they are queued");
  for (const x of p.previews) {
    assert.equal(x.kind, "assignment_offer");
    assert.equal(x.to.kind, "person");
    assert.match(x.to.name, /\S/);
    assert.doesNotMatch(x.to.name, /@/);
    assert.match(x.html, /Email ID: OM-PREVIEW/);
  }
  // A stale version is refused by the preview just as by the send.
  assert.equal((await api("coord.approveDispatch", { caseId: c.caseId, version: d.case.version - 1, assignmentIds: proposed, preview: true }, { cookie: rc })).code, "version.conflict");
  // Someone without dispatch can't look.
  assert.equal((await api("coord.approveDispatch", { caseId: c.caseId, version: d.case.version, assignmentIds: proposed, preview: true }, { cookie: await sessionFor(SUPPORTER) })).code, "perm.denied");

  const ready = await caseReadyToSend({ email: "fictional.preview.final@wisc.edu" });
  const d2 = await caseDetail(ready.caseId, rc);
  const before2 = await footprint();
  const f = await api("coord.package.send", { packageId: ready.packageId, version: d2.case.version, preview: true }, { cookie: rc });
  assert.equal(f.ok, true, JSON.stringify(f));
  assert.deepEqual(await footprint(), before2, "the package is still approved, no private link was made");
  /* The send also closes the two offers still out on this SPILL (WF-1, 18 November 2026):
   * their "no longer needed" notices are queued by the same action, so the preview shows
   * them too — the final response first, then the two cancellations. */
  assert.equal(f.previews.length, 3);
  assert.equal(f.previews[0].kind, "final_response");
  assert.deepEqual(f.previews.slice(1).map((x) => x.kind), ["assignment_cancelled", "assignment_cancelled"]);
  for (const x of f.previews.slice(1)) assert.equal(x.to.kind, "person");
  assert.equal(f.previews[0].to.kind, "submitter");
  assert.equal(f.previews[0].to.name, "", "a SPILLer has no name here, and never an address");
  assert.ok(f.previews[0].html.includes("/#preview"));
  assert.doesNotMatch(f.previews[0].html, /\/response\/#t=/);
});

test("only a staff write in one transaction can offer a preview", async () => {
  const { assertActions } = await import("../netlify/lib/router.mjs");
  const run = async () => ({});
  assert.throws(() => assertActions({ x: { auth: "staff", perm: "applicants.manage", previewMail: true, tx: false, run } }), /cannot be previewed/);
  assert.throws(() => assertActions({ x: { auth: "staff", perm: "applicants.manage", previewMail: true, write: false, run } }), /cannot be previewed/);
  assert.throws(() => assertActions({ x: { auth: "public", previewMail: true, run } }), /cannot be previewed/);
  assert.doesNotThrow(() => assertActions({ x: { auth: "staff", perm: "applicants.manage", previewMail: true, run } }));
});
