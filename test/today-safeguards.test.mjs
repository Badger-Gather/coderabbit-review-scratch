/* Today's safeguards (netlify/lib/domain/work.mjs): the six waits the forgotten-work audit
 * (3 December 2026) found with no signal anywhere — recruitment requests, uploaded requirement
 * files no reviewer has checked, bug reports, decline pauses waiting on a coordinator, the
 * identity purge backlog, and a lapsed recruitment automation approval. Each one rides Today
 * only while its work waits, and only for the people who can act on it. Fictional records only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sessionFor, sql, setSettingRaw, personId, cookieValue } from "./helpers.mjs";
import { newCase } from "./flow.mjs";

let db, work, people, tx;
let morgan, priya, avery, alex, masterCookie;
const MASTER = "fictional.safeguards.master@example.org";
const START = "fictional-start-safeguards";
const MORGAN = "morgan.lee@example.org";   // Membership Coordinator: recruitment.manage, applicants.manage
const PRIYA = "priya.natarajan@example.org"; // Associate Director: recruitment.approve
const AVERY = "avery.chen@example.org";      // Associate Director: purge.preview
const ALEX = "alex.moreno@example.org";      // a supporter: none of the six gates

before(async () => {
  process.env.SPILL_MASTER_ADMINS = MASTER;
  db = await freshDatabase();
  await loadApp();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  work = await import("../netlify/lib/domain/work.mjs");
  people = await import("../netlify/lib/people.mjs");
  await seed();
  await seedMasterAccount(MASTER, START);
  await setSettingRaw("mail.mode", "paused");
  await setSettingRaw("intake.enabled", true);
  morgan = await sessionFor(MORGAN);
  priya = await sessionFor(PRIYA);
  avery = await sessionFor(AVERY);
  alex = await sessionFor(ALEX);
  const r = await api("auth.master", { user: MASTER, password: START });
  assert.equal(r.ok, true, JSON.stringify(r));
  masterCookie = cookieValue(r.setCookies, "__Host-spill_staff");
});
after(async () => { await db.close(); await closeAdmin(); });

const today = async (cookie) => (await api("work.today", {}, { cookie })).items;
const item = (items, key) => items.find((i) => i.key === key);
const countOf = (items, key) => item(items, key)?.vars?.count ?? 0;

test("recruitment requests ride Today for the people who handle them, only while open", async () => {
  const beforeCount = countOf(await today(morgan), "recruitment:requests");
  const [req] = await sql(
    `INSERT INTO recruitment_requests (kind, name, email, message, command_id, body_hash, status)
     VALUES ('question', 'Fictional Safeguard', 'fictional.safeguard@example.org', 'Fictional question about joining', gen_random_uuid()::text, 'fictional', 'open') RETURNING id`);
  const mine = item(await today(morgan), "recruitment:requests");
  assert.ok(mine, "the request is on the Membership Coordinator's Today");
  assert.equal(mine.vars.count, beforeCount + 1);
  assert.equal(mine.kind, "recruitment.requests", "the words on screen carry the count (portal.work.recruitment.requests)");
  assert.equal(mine.href, "#/membership?tab=recruitment");
  assert.equal(item(await today(alex), "recruitment:requests"), undefined, "a supporter never sees it");
  await sql(`UPDATE recruitment_requests SET status = 'done' WHERE id = $1`, [req.id]);
  assert.equal(countOf(await today(morgan), "recruitment:requests"), beforeCount, "handled, the wait leaves Today");
});

test("a lapsed recruitment approval rides Today for recruitment.approve holders while recruitment is on", async () => {
  assert.equal(item(await today(priya), "recruitment:approval"), undefined, "recruitment off: no task, however stale the approval");
  await setSettingRaw("recruitment.enabled", true);
  const mine = item(await today(priya), "recruitment:approval");
  assert.ok(mine, "the lapse is on the Associate Director's Today");
  assert.ok(!mine.test, "the lapse is a settings state, not test data: never a test item");
  assert.equal(mine.kind, "recruitment.approval");
  assert.equal(mine.href, "#/ops/recruitment");
  assert.equal(item(await today(morgan), "recruitment:approval"), undefined, "recruitment.manage alone does not carry it");
  assert.equal(item(await today(alex), "recruitment:approval"), undefined, "a supporter never sees it");
  const v = await api("member.recruitment", {}, { cookie: priya });
  const ok = await api("member.recruitment.approve", { fingerprint: v.automation.fingerprint, expectedVersion: 1, reason: "Fictional safeguard checks" }, { cookie: priya });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(item(await today(priya), "recruitment:approval"), undefined, "approved again, the task clears");
  await setSettingRaw("recruitment.enabled", false);
});

test("decline pauses waiting on a coordinator ride Today, counted by supporter", async () => {
  const beforeCount = countOf(await today(morgan), "pauses:coordinator");
  const supporter = await personId(ALEX);
  const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  const [p1] = await sql(
    `INSERT INTO supporter_pauses (person_id, program_year, set_by, coordinator_clear)
     VALUES ($1, $2, 'system', TRUE) RETURNING id`, [supporter, year]);
  const mine = item(await today(morgan), "pauses:coordinator");
  assert.ok(mine, "the pause is on the Membership Coordinator's Today");
  assert.equal(mine.vars.count, beforeCount + 1);
  assert.equal(mine.href, "#/ops/settings?set=ops.declines");
  assert.equal(item(await today(alex), "pauses:coordinator"), undefined, "the paused supporter does not carry the clearing task");
  await sql(`UPDATE supporter_pauses SET cleared_at = NOW() WHERE id = $1`, [p1.id]);
  assert.equal(countOf(await today(morgan), "pauses:coordinator"), beforeCount, "cleared, the wait leaves Today");
});

test("bug reports ride Today for the master account only, only while open", async () => {
  const beforeCount = countOf(await today(masterCookie), "ops:bugs");
  const [bug] = await sql(
    `INSERT INTO bug_reports (source, person_id, page, words) VALUES ('portal', $1, '/today/', 'Fictional safeguard bug') RETURNING id`, [await personId(ALEX)]);
  const mine = item(await today(masterCookie), "ops:bugs");
  assert.ok(mine, "the report is on the master account's Today");
  assert.equal(mine.vars.count, beforeCount + 1);
  assert.equal(mine.href, "#/ops/bugs");
  assert.equal(item(await today(priya), "ops:bugs"), undefined, "an Associate Director without ops.bugs never sees it");
  assert.equal(item(await today(morgan), "ops:bugs"), undefined);
  await sql(`UPDATE bug_reports SET status = 'fixed' WHERE id = $1`, [bug.id]);
  assert.equal(countOf(await today(masterCookie), "ops:bugs"), beforeCount, "fixed, the wait leaves Today");
});

test("the purge backlog rides Today for purge.preview holders; the purge itself stays manual", async () => {
  const beforeCount = countOf(await today(avery), "ops:purge");
  const c = await newCase({ email: "fictional.purgebacklog@wisc.edu" });
  await sql(`UPDATE cases SET status = 'closed', closed_at = NOW() - INTERVAL '40 days' WHERE id = $1`, [c.caseId]);
  await sql(`DELETE FROM outbound_messages WHERE case_id = $1`, [c.caseId]);
  const mine = item(await today(avery), "ops:purge");
  assert.ok(mine, "the backlog is on the purge holder's Today");
  assert.equal(mine.vars.count, beforeCount + 1, "the count is the Purge page's own purgeable count");
  assert.equal(mine.href, "#/purge");
  assert.equal(item(await today(morgan), "ops:purge"), undefined, "no purge.preview, no backlog task");
  const still = await sql(`SELECT purged_at FROM identity.submitter_identities WHERE case_id = $1`, [c.caseId]);
  assert.equal(still[0].purged_at, null, "nothing was erased by the task existing");
});

test("an unchecked requirement file is a task, and its stage stops reading as the applicant's wait", async () => {
  await setSettingRaw("membership.new_requirements", { rrr: true });
  const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  const filesBefore = countOf(await today(morgan), "applicants:files");
  const formsBefore = countOf(await today(morgan), "applicants:forms");

  const mkApplicant = async (ref, email) => (await sql(
    `INSERT INTO applicants (ref, program_year, email, name, status, attendance, is_test)
     VALUES ($1, $2, $3, 'Fictional Safeguard', 'invited', 'attended', FALSE) RETURNING id`, [ref, year, email]))[0];
  const blocked = await mkApplicant("SG-BLOCKED", "fictional.blocked@wisc.edu");
  const waiting = await mkApplicant("SG-WAITING", "fictional.waiting@wisc.edu");

  // The blocked applicant sent the onboarding form with the RRR file attached; nobody has
  // checked the file, so the requirement cannot count yet.
  const resp = (await sql(
    `INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
     VALUES ('F-SG1', 'onboarding_form', 1, $1, $2, NULL, 'fictional.blocked@wisc.edu', '{}'::jsonb, FALSE, NOW()) RETURNING id`, [year, blocked.id]))[0];
  const file = (await sql(
    `INSERT INTO form_files (applicant_id, person_id, form_key, question_id, name, mime, size, sha256, bytes, response_id)
     VALUES ($1, NULL, 'onboarding_form', 'rrr', 'rrr.png', 'image/png', 24, 'fx', '\\x00', $2) RETURNING id`, [blocked.id, resp.id]))[0];
  await sql(`UPDATE form_responses SET answers = $2 WHERE id = $1`, [resp.id, JSON.stringify({ rrr: file.id })]);

  let items = await today(morgan);
  assert.equal(countOf(items, "applicants:files"), filesBefore + 1, "the unchecked file is a task of its own");
  assert.equal(item(items, "applicants:files").href, "#/applicants?tab=responses");
  assert.equal(countOf(items, "applicants:forms"), formsBefore + 1,
    "only the applicant with no file sent counts as waiting on the applicant; the blocked one waits on the reviewer");
  assert.equal(item(await today(alex), "applicants:files"), undefined, "a supporter never sees the file task");

  await sql(`UPDATE form_files SET checked_at = NOW() WHERE id = $1`, [file.id]);
  items = await today(morgan);
  assert.equal(countOf(items, "applicants:files"), filesBefore, "checked, the file task clears");
  assert.equal(countOf(items, "applicants:forms"), formsBefore + 2, "with the file checked the stage is the applicant's wait again");
  await setSettingRaw("membership.new_requirements", {});
});

test("test waits are marked test only when every wait underneath is test data", async () => {
  const { resetConfig } = await import("../netlify/lib/config.mjs");
  const purge = await import("../netlify/lib/domain/purge.mjs");
  process.env.SPILL_TESTING_ALLOWED = "1";
  resetConfig();
  await setSettingRaw("testing.enabled", true);
  try {
    // A fixture person (Development Mode fictional data) and an Operations test account
    // (account_kind 'test': a standing account whose work is real work, never the marker).
    const [fixture] = await sql(
      `INSERT INTO people (email, name, account_kind) VALUES ('fictional.fixture-reporter@example.org', 'Fictional Fixture', 'fixture') RETURNING id`);
    const [testAcct] = await sql(
      `INSERT INTO people (email, name, account_kind) VALUES ('fictional.ops-test@example.org', 'Fictional Test Account', 'test') RETURNING id`);
    const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;

    // Bug reports: the item follows the sender — a fixture person's report is test work; a
    // website report names nobody, and a test account's report is real work.
    await sql(`UPDATE bug_reports SET status = 'fixed' WHERE status = 'open'`);
    await sql(`INSERT INTO bug_reports (source, person_id, page, words) VALUES ('portal', $1, '/today/', 'Fictional fixture bug')`, [fixture.id]);
    assert.equal(item(await today(masterCookie), "ops:bugs").test, true, "every open report is a fixture person's: the wait is marked test");
    await sql(`INSERT INTO bug_reports (source, person_id, page, words) VALUES ('site', NULL, '/get-involved/', 'Fictional website bug')`);
    assert.equal(item(await today(masterCookie), "ops:bugs").test, false, "a website report names nobody: never test work");
    await sql(`UPDATE bug_reports SET status = 'fixed' WHERE status = 'open'`);
    await sql(`INSERT INTO bug_reports (source, person_id, page, words) VALUES ('portal', $1, '/today/', 'Fictional fixture bug')`, [fixture.id]);
    await sql(`INSERT INTO bug_reports (source, person_id, page, words) VALUES ('portal', $1, '/today/', 'Fictional test account bug')`, [testAcct.id]);
    assert.equal(item(await today(masterCookie), "ops:bugs").test, false, "a test account's report is real work: the mixed wait is unmarked");
    await sql(`UPDATE bug_reports SET status = 'fixed' WHERE status = 'open'`);

    // Recruitment requests: the row's own is_test marker, read the same BOOL_AND way.
    await sql(`UPDATE recruitment_requests SET status = 'done' WHERE status = 'open'`);
    const [treq] = await sql(
      `INSERT INTO recruitment_requests (kind, name, email, message, command_id, body_hash, status, is_test)
       VALUES ('question', 'Fictional Test', 'fictional.testreq@example.org', 'Fictional test question', gen_random_uuid()::text, 'fictional', 'open', TRUE) RETURNING id`);
    assert.equal(item(await today(morgan), "recruitment:requests").test, true, "the only open request is a test request: marked test");
    const [rreq] = await sql(
      `INSERT INTO recruitment_requests (kind, name, email, message, command_id, body_hash, status, is_test)
       VALUES ('question', 'Fictional Real', 'fictional.realreq@example.org', 'Fictional real question', gen_random_uuid()::text, 'fictional', 'open', FALSE) RETURNING id`);
    assert.equal(item(await today(morgan), "recruitment:requests").test, false, "a real request joins: the mixed wait is unmarked");
    await sql(`UPDATE recruitment_requests SET status = 'done' WHERE id = ANY($1)`, [[treq.id, rreq.id]]);

    // Decline pauses: the supporter's account_kind is the marker, fixture only.
    await sql(`UPDATE supporter_pauses SET cleared_at = NOW() WHERE cleared_at IS NULL AND coordinator_clear`);
    const alexId = await personId(ALEX);
    const [alexRow] = await sql(`SELECT account_kind FROM people WHERE id = $1`, [alexId]);
    await sql(`UPDATE people SET account_kind = 'fixture' WHERE id = $1`, [alexId]);
    const [fp] = await sql(
      `INSERT INTO supporter_pauses (person_id, program_year, set_by, coordinator_clear) VALUES ($1, $2, 'system', TRUE) RETURNING id`, [alexId, year]);
    assert.equal(item(await today(morgan), "pauses:coordinator").test, true, "the only waiting pause is a fixture supporter's: marked test");
    const [rp] = await sql(
      `INSERT INTO supporter_pauses (person_id, program_year, set_by, coordinator_clear) VALUES ($1, $2, 'system', TRUE) RETURNING id`, [await personId(MORGAN), year]);
    assert.equal(item(await today(morgan), "pauses:coordinator").test, false, "a real supporter's pause joins: the mixed wait is unmarked");
    await sql(`UPDATE supporter_pauses SET cleared_at = NOW() WHERE id = ANY($1)`, [[fp.id, rp.id]]);
    await sql(`UPDATE people SET account_kind = $2 WHERE id = $1`, [alexId, alexRow.account_kind]);

    // Unchecked files: the response's own is_test marker. A test response's unchecked file
    // alone marks the wait; checking the file clears it.
    await setSettingRaw("membership.new_requirements", { rrr: true });
    const [tapplicant] = await sql(
      `INSERT INTO applicants (ref, program_year, email, name, status, attendance, is_test)
       VALUES ('SG-TEST', $1, 'fictional.testfile@wisc.edu', 'Fictional Test File', 'invited', 'attended', TRUE) RETURNING id`, [year]);
    const [tresp] = await sql(
      `INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
       VALUES ('F-SG2', 'onboarding_form', 1, $1, $2, NULL, 'fictional.testfile@wisc.edu', '{}'::jsonb, TRUE, NOW()) RETURNING id`, [year, tapplicant.id]);
    const [tfile] = await sql(
      `INSERT INTO form_files (applicant_id, person_id, form_key, question_id, name, mime, size, sha256, bytes, response_id, is_test)
       VALUES ($1, NULL, 'onboarding_form', 'rrr', 'rrr.png', 'image/png', 24, 'fx', '\\x00', $2, TRUE) RETURNING id`, [tapplicant.id, tresp.id]);
    await sql(`UPDATE form_responses SET answers = $2 WHERE id = $1`, [tresp.id, JSON.stringify({ rrr: tfile.id })]);
    assert.equal(item(await today(morgan), "applicants:files").test, true, "the only unchecked file rides on a test response: marked test");
    await sql(`UPDATE form_files SET checked_at = NOW() WHERE id = $1`, [tfile.id]);
    assert.equal(item(await today(morgan), "applicants:files"), undefined, "checked, the file wait clears");
    await setSettingRaw("membership.new_requirements", {});

    // The purge backlog: the preview's own per-SPILL marker. Set the real backlog aside
    // (identity rows marked purged, as a completed purge leaves them); a lone test SPILL
    // then marks the wait, and a real SPILL joining it unmarks it.
    const before = await tx((d) => purge.preview(d, {}));
    for (const i of before.items.filter((x) => !x.blockers.length && !x.test)) {
      await sql(`UPDATE identity.submitter_identities SET purged_at = NOW(), email_enc = NULL, salt = NULL WHERE case_id = $1`, [i.caseId]);
    }
    const mkClosed = async (spillId, isTest) => {
      const [c] = await sql(
        `INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref, closed_at, is_test)
         VALUES ($1, $2, 'closed', NOW() - INTERVAL '40 days', 'fictional-ref', NOW() - INTERVAL '40 days', $3) RETURNING id`,
        [spillId, year, isTest]);
      await sql(
        `INSERT INTO identity.submitter_identities (case_id, submitter_ref, salt, email_enc, enc_key_version, hmac_key_version)
         VALUES ($1, 'fictional-ref', 'fictional-salt', 'fictional-ciphertext', 'dev1', 'dev1')`, [c.id]);
      return c;
    };
    await mkClosed("SP-FICT-TEST-1", true);
    const purgeItem = item(await today(avery), "ops:purge");
    assert.ok(purgeItem, "the test SPILL's identity link is a wait");
    assert.equal(purgeItem.test, true, "every purgeable SPILL is a test SPILL: the wait is marked test");
    await mkClosed("SP-FICT-REAL-1", false);
    assert.equal(item(await today(avery), "ops:purge").test, false, "a real SPILL joins the backlog: the mixed wait is unmarked");
  } finally {
    await setSettingRaw("testing.enabled", false);
    delete process.env.SPILL_TESTING_ALLOWED;
    resetConfig();
  }
});

test("the bell's counts and Today's items agree with the safeguards in them", async () => {
  for (const email of [MORGAN, PRIYA]) {
    const id = await personId(email);
    const principal = await tx((d) => people.loadPrincipal(d, id));
    const items = await tx((d) => work.workFor(d, principal));
    const summary = await tx((d) => work.summaryCounts(d, principal));
    assert.equal(summary.digest, work.digestOfItems(items), `${email}: the lite counts fingerprint the same list Today shows`);
  }
});
