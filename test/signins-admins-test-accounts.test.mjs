/* The owner's requests of 11 October 2026, server side: the portal's sign-in log, last signed in and banned
 * addresses; up to two SPILL Admins from the intranet's "SPILL Admin" label; three test accounts that sign in at
 * the Admin sign-in and can take a real SPILL; and People › Directory. Fictional accounts and addresses only
 * (documentation ranges for network addresses). */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sessionFor, setSettingRaw, sql, cookieValue, personId } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, RC } from "./flow.mjs";

let db;
const ACCOUNT = "fictional.master@example.org";
const START = "fictional-start-1";
const TECH = "casey.kim@example.org";          // Technical Coordinator: the sign-in log and bans
const AD = "priya.natarajan@example.org";      // a confirmed Associate Director
const SUPPORTER = "alex.moreno@example.org";
const at = (ip) => ({ "x-nf-client-connection-ip": ip });

before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  db = await freshDatabase();
  await loadApp();
  await seed();
  await seedMasterAccount(ACCOUNT, START);
  await setSettingRaw("intake.enabled", true);
});
after(async () => { await db.close(); await closeAdmin(); });

const resetLimits = () => sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
async function signInMaster(ip = "198.51.100.7") {
  await resetLimits();
  const r = await api("auth.master", { user: ACCOUNT, password: START }, { headers: at(ip) });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, "__Host-spill_staff");
}

/* ---------------------------------------------------------------- sign-ins and bans */

test("every Admin sign-in is logged with its address; a refusal keeps nothing typed; last signed in is set", async () => {
  await resetLimits();
  const typed = "a-password-nobody-should-see";
  const wrong = await api("auth.master", { user: ACCOUNT, password: typed }, { headers: { ...at("198.51.100.7"), "user-agent": "Fictional Browser 1.0" } });
  assert.equal(wrong.code, "auth.master_failed");
  const ck = await signInMaster();
  const me = (await sql(`SELECT id, last_signin_at FROM people WHERE master_user = $1`, [ACCOUNT]))[0];
  assert.ok(me.last_signin_at, "last signed in is set");
  const rows = await sql(`SELECT method, outcome, reason, ip, agent, person_id FROM signin_log ORDER BY id`);
  assert.deepEqual(rows.map((r) => [r.method, r.outcome, r.ip]), [["admin", "refused", "198.51.100.7"], ["admin", "ok", "198.51.100.7"]]);
  assert.equal(rows[0].reason, "wrong password");
  assert.equal(rows[0].agent, "Fictional Browser 1.0");
  assert.ok(!JSON.stringify(rows).includes(typed), "nothing typed into a failed sign-in is kept");

  const log = await api("ops.signins", {}, { cookie: ck, headers: at("198.51.100.7") });
  assert.equal(log.ok, true, JSON.stringify(log));
  assert.equal(log.yourIp, "198.51.100.7");
  assert.ok(log.people.some((p) => p.id === me.id && p.last_signin_at));
  const refused = await api("ops.signins", { outcome: "refused" }, { cookie: ck });
  assert.ok(refused.log.length >= 1 && refused.log.every((r) => r.outcome === "refused"));
  // A Student Supporter can't read it.
  assert.equal((await api("ops.signins", {}, { cookie: await sessionFor(SUPPORTER) })).code, "perm.denied");
});

test("a banned address can't use the portal or sign in; the SPILL form stays open; lifting the ban lets it back", async () => {
  const tech = await signInMaster();
  const own = "198.51.100.9";
  assert.equal((await api("ops.ban.add", { pattern: own }, { cookie: tech, headers: at(own) })).code, "ban.own_address");
  assert.equal((await api("ops.ban.add", { pattern: "10.0.0.0/8" }, { cookie: tech, headers: at(own) })).code, "ban.too_wide");
  assert.equal((await api("ops.ban.add", { pattern: "not an address" }, { cookie: tech, headers: at(own) })).code, "ban.invalid");
  const ban = await api("ops.ban.add", { pattern: "203.0.113.0/24", note: "fictional test" }, { cookie: tech, headers: at(own) });
  assert.equal(ban.ok, true, JSON.stringify(ban));
  assert.equal((await api("ops.ban.add", { pattern: "203.0.113.0/24" }, { cookie: tech, headers: at(own) })).code, "ban.exists");

  const supporter = await sessionFor(SUPPORTER);
  const blocked = await api("me", {}, { cookie: supporter, headers: at("203.0.113.40") });
  assert.deepEqual([blocked.status, blocked.code], [403, "auth.banned"]);
  assert.equal((await api("me", {}, { cookie: supporter, headers: at("192.0.2.10") })).ok, true, "another address is unaffected");
  await resetLimits();
  assert.equal((await api("auth.master", { user: ACCOUNT, password: START }, { headers: at("203.0.113.41") })).code, "auth.banned");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM signin_log WHERE outcome = 'banned' AND ip = '203.0.113.41'`))[0].n, 1);
  // The public SPILL form: campus networks share addresses, so a ban never closes it.
  const spill = await api("intake.submit", { email: "fictional.banned@wisc.edu", message: "A fictional SPILL sent from a banned network address, which still has to reach a coordinator.",
    captchaToken: "ok", nonce: "ban-test-nonce-0001" }, { headers: at("203.0.113.42") });
  assert.equal(spill.ok, true, JSON.stringify(spill));

  assert.equal((await api("ops.ban.lift", { id: ban.id }, { cookie: tech, headers: at(own) })).ok, true);
  assert.equal((await api("me", {}, { cookie: supporter, headers: at("203.0.113.40") })).ok, true);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM ip_bans WHERE lifted_at IS NOT NULL`))[0].n, 1, "a lifted ban keeps its row");
});

test("IPv6 ranges ban and match; a range wider than /32 is refused", async () => {
  const { parsePattern, matches } = await import("../netlify/lib/signins.mjs");
  const p = parsePattern("2001:db8:abcd::/48");
  assert.equal(p.error, undefined);
  assert.equal(matches(p, "2001:db8:abcd:12::1"), true);
  assert.equal(matches(p, "2001:db8:abce::1"), false);
  assert.equal(parsePattern("2001:db8::/16").error, "too_wide");
  assert.equal(matches(parsePattern("192.0.2.5"), "::ffff:192.0.2.5"), true, "an IPv4 address seen through IPv6");
});

/* ---------------------------------------------------------------- SPILL Admin */

async function adminLabelled(n) {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  const email = `fictional.admin${n}@example.org`;
  await tx((d) => applyIntranetPerson(d, { sub: `sub_fx_admin${n}`, email, name: `Fictional Admin ${n}`, spillRoles: ["SPILL Admin"] }, { source: "feed" }));
  return { email, id: await personId(email) };
}

test("SPILL Admin: the label gives nothing until an Admin confirms it; then the Admin's standing but its password", async () => {
  const one = await adminLabelled(1);
  let ck = await sessionFor(one.email);
  let me = await api("me", {}, { cookie: ck });
  assert.equal(me.ok, true, "they can sign in to see that it waits");
  assert.deepEqual(me.caps, ["portal.access"]);
  assert.equal(me.admin, false);
  assert.equal((await api("ops.health", {}, { cookie: ck })).code, "perm.denied");
  assert.equal((await sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'spill_admin'`, [one.id]))[0].status, "pending");

  // A confirmed Associate Director confirms roles, but not this one.
  const ad = await api("ops.roles.decide", { personId: one.id, role: "spill_admin", decision: "confirm" }, { cookie: await sessionFor(AD) });
  assert.equal(ad.code, "perm.denied");
  const master = await signInMaster();
  assert.equal((await api("ops.roles.decide", { personId: one.id, role: "spill_admin", decision: "confirm" }, { cookie: master })).ok, true);
  me = await api("me", {}, { cookie: ck });
  assert.equal(me.admin, true);
  for (const c of ["testing.manage", "roles.permissions", "testing.accounts", "ops.signins", "membership.activate", "content.publish", "case.queue"]) assert.ok(me.caps.includes(c), c);
  assert.equal(me.caps.includes("master.password"), false, "the Admin account's password stays its own");
  assert.equal(me.caps.includes("assignment.own"), false, "never matched");

  // Losing the label on the intranet ends it.
  await sql(`UPDATE people SET intranet_roles = '{}' WHERE id = $1`, [one.id]);
  me = await api("me", {}, { cookie: ck });
  assert.ok(!me.ok || !me.caps.includes("testing.manage"));
  await sql(`UPDATE people SET intranet_roles = ARRAY['SPILL Admin'] WHERE id = $1`, [one.id]);
  ck = await sessionFor(one.email);
  assert.equal((await api("me", {}, { cookie: ck })).admin, true, "the confirmation stands while the label does");
});

test("SPILL Admin: no more than two at a time", async () => {
  const master = await signInMaster();
  const two = await adminLabelled(2);
  const three = await adminLabelled(3);
  assert.equal((await api("ops.roles.decide", { personId: two.id, role: "spill_admin", decision: "confirm" }, { cookie: master })).ok, true);
  const third = await api("ops.roles.decide", { personId: three.id, role: "spill_admin", decision: "confirm" }, { cookie: master });
  assert.equal(third.code, "admin.limit");
  assert.equal((await sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'spill_admin'`, [three.id]))[0].status, "pending");
  assert.equal((await api("me", {}, { cookie: await sessionFor(three.email) })).admin, false);
});

/* The owner, 19 October 2026: "remove me as a reviewing coordinator … Josie who is a student can be a reviewing
 * coordinator … I as the advisor should not be available as an option as a reviewing coordinator" (practice.mjs ›
 * reviewers). The SPILL Admin label alone keeps every permission; it just isn't offered, or accepted, as the reviewer. */
test("SPILL Admin: the label alone isn't a practice SPILL's reviewing coordinator; with a student SPILL role it is", async () => {
  const admin = await personId("fictional.admin1@example.org");   // confirmed in the first SPILL Admin test
  const rcId = await personId(RC);
  const rc = await sessionFor(RC);
  // Since Practice SPILL closed to the Admin tier (24 November 2026) the options are an Admin's to
  // read at all: a Response Coordinator is refused the page, and no longer reviews practice either.
  assert.equal((await api("practice.options", {}, { cookie: rc })).code, "perm.denied");
  const asAdmin = await sessionFor("fictional.admin1@example.org");
  let opts = await api("practice.options", {}, { cookie: asAdmin });
  assert.equal(opts.ok, true, JSON.stringify(opts));
  assert.equal(opts.reviewers.some((r) => r.personRef === admin), false, "not offered with the label alone");
  assert.equal(opts.reviewers.some((r) => r.personRef === rcId), false, "a Response Coordinator no longer reviews practice");
  await sql(`UPDATE people SET intranet_roles = ARRAY['SPILL Admin', 'SPILL Student Supporter'] WHERE id = $1`, [admin]);
  opts = await api("practice.options", {}, { cookie: asAdmin });
  assert.equal(opts.reviewers.some((r) => r.personRef === admin), true, "a student in a SPILL role who is also an Admin is offered");
  await sql(`UPDATE people SET intranet_roles = ARRAY['SPILL Admin'] WHERE id = $1`, [admin]);
});

/* ---------------------------------------------------------------- test accounts */

const TEST_PW = "fictional-test-pw-1";

test("test accounts: an Admin sets a password and switches one on; it signs in at the Admin sign-in as a live Student Supporter", async () => {
  const master = await signInMaster();
  assert.equal((await api("ops.testAccounts", {}, { cookie: await sessionFor(TECH) })).code, "perm.denied", "Admins only");
  let list = await api("ops.testAccounts", {}, { cookie: master });
  assert.deepEqual(list.accounts.map((a) => [a.email, a.enabled, a.passwordSet]), [
    ["spill-test1@badgersupports.org", false, false], ["spill-test2@badgersupports.org", false, false], ["spill-test3@badgersupports.org", false, false]]);
  assert.equal((await api("ops.testAccounts.switch", { slot: 1, on: true }, { cookie: master })).code, "test_account.no_password");
  assert.equal((await api("ops.testAccounts.password", { slot: 1, password: "short" }, { cookie: master })).code, "master.password_short");
  assert.equal((await api("ops.testAccounts.password", { slot: 1, password: TEST_PW }, { cookie: master })).ok, true);
  const stored = (await sql(`SELECT password_hash FROM test_accounts WHERE slot = 1`))[0].password_hash;
  assert.ok(stored.startsWith("scrypt$") && !stored.includes(TEST_PW), "only a hash is kept");
  assert.equal((await api("ops.testAccounts.switch", { slot: 1, on: true }, { cookie: master })).ok, true);
  list = await api("ops.testAccounts", {}, { cookie: master });
  assert.deepEqual([list.accounts[0].enabled, list.accounts[0].passwordSet, list.accounts[1].enabled], [true, true, false]);

  const row = (await sql(`SELECT p.account_kind, p.intranet_subject, s.ssid, s.record_status, y.annual_status, y.availability
                            FROM people p JOIN supporters s ON s.person_id = p.id JOIN supporter_years y ON y.person_id = p.id
                           WHERE p.email = 'spill-test1@badgersupports.org'`))[0];
  assert.deepEqual(row, { account_kind: "test", intranet_subject: null, ssid: "TEST-1", record_status: "Active", annual_status: "Active", availability: "Available" });

  await resetLimits();
  for (const [user, password] of [["spill-test1", "wrong-password-1"], ["spill-test2", TEST_PW]]) {
    const r = await api("auth.master", { user, password }, { headers: at("192.0.2.20") });
    assert.deepEqual([r.status, r.code], [401, "auth.master_failed"], "the same refusal as any Admin sign-in");
  }
  const ok = await api("auth.master", { user: "SPILL-Test1@BadgerSupports.org ", password: TEST_PW }, { headers: at("192.0.2.20") });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  const ck = cookieValue(ok.setCookies, "__Host-spill_staff");
  const me = await api("me", {}, { cookie: ck });
  assert.deepEqual(me.roles, ["supporter"]);
  assert.ok(me.caps.includes("assignment.own") && me.caps.includes("availability.own"), "a live Student Supporter");
  assert.equal(!!me.master, false);
  assert.equal(me.caps.includes("case.read"), false);
  const log = await sql(`SELECT method, outcome, reason FROM signin_log WHERE method = 'test' ORDER BY id`);
  assert.deepEqual(log.map((r) => [r.outcome, r.reason]), [["refused", "wrong password"], ["refused", "not set up"], ["ok", ""]]);
});

test("test accounts: listed after every real Student Supporter and can be offered a real SPILL; never in the directory or Membership", async () => {
  const testId = await personId("spill-test1@badgersupports.org");
  const { caseId } = await newCase();
  await screenAndClear(caseId);
  const rc = await sessionFor(RC);
  const rec = await api("coord.recommend", { caseId }, { cookie: rc });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  const mine = rec.candidates.find((c) => c.personId === testId);
  assert.ok(mine, "a test account can be a candidate for a real SPILL");
  assert.equal(mine.isTest, true);
  assert.deepEqual(mine.formsMissing, [], "the forms gate does not apply to a test account (the owner's ruling, 18 November 2026)");
  assert.ok(rec.candidates.filter((c) => !c.isTest).length >= 1);
  assert.ok(rec.candidates.filter((c) => !c.isTest).every((c) => c.rank < mine.rank), "after every real Student Supporter");
  const d = await caseDetail(caseId, rc);
  const p = await api("coord.propose", { caseId, version: d.case.version, personIds: [testId] }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));

  // The exemption is for test accounts only: a real supporter in the same position — neither form's
  // information on file — is still kept out of the automatic list and refused on a manual proposal,
  // naming each form.
  const dana = await personId("dana.walsh@example.org");
  await sql(`DELETE FROM topic_comfort WHERE person_id = $1`, [dana]);
  await sql(`DELETE FROM form_responses WHERE form_key = 'resource_form' AND person_id = $1`, [dana]);
  const second = await newCase();
  await screenAndClear(second.caseId);
  const auto = await api("coord.recommend", { caseId: second.caseId }, { cookie: rc });
  assert.equal(auto.candidates.some((c) => c.personId === dana), false, "a real supporter with no forms on file is not a candidate");
  const d2 = await caseDetail(second.caseId, rc);
  const refused = await api("coord.propose", { caseId: second.caseId, version: d2.case.version, personIds: [dana], manual: true }, { cookie: rc });
  assert.equal(refused.ok, false, JSON.stringify(refused));
  assert.equal(refused.code, "assignment.supporter_ineligible");
  assert.deepEqual(refused.ineligible.map((b) => b.reason), ["forms_coverage", "forms_resource"]);

  const dir = await api("people.directory", {}, { cookie: await sessionFor(SUPPORTER) });
  assert.equal(dir.ok, true);
  assert.equal(dir.people.some((x) => x.email.includes("badgersupports.org")), false);
  const pipeline = await api("member.pipeline", {}, { cookie: await sessionFor("morgan.lee@example.org") });
  assert.equal(pipeline.ok, true, JSON.stringify(pipeline));
  assert.equal(pipeline.people.some((x) => x.personId === testId), false);
  // The intranet can't claim its row by address.
  const { tx } = await import("../netlify/lib/db.mjs");
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  await assert.rejects(tx((x) => applyIntranetPerson(x, { sub: "sub_fx_claimer", email: "spill-test1@badgersupports.org", name: "Fictional Claimer", spillRoles: [] })),
    (e) => e.code === "people.address_clash");
  assert.equal((await sql(`SELECT account_kind FROM people WHERE id = $1`, [testId]))[0].account_kind, "test");
});

test("test accounts: switching one off signs it out and takes it out of matching", async () => {
  await resetLimits();
  const r = await api("auth.master", { user: "spill-test1", password: TEST_PW }, { headers: at("192.0.2.21") });
  const ck = cookieValue(r.setCookies, "__Host-spill_staff");
  assert.equal((await api("me", {}, { cookie: ck })).ok, true);
  const master = await signInMaster();
  assert.equal((await api("ops.testAccounts.switch", { slot: 1, on: false }, { cookie: master })).ok, true);
  const after1 = await api("me", {}, { cookie: ck });
  assert.equal(after1.status, 401);
  await resetLimits();
  assert.equal((await api("auth.master", { user: "spill-test1", password: TEST_PW }, { headers: at("192.0.2.21") })).code, "auth.master_failed");
  const { caseId } = await newCase();
  await screenAndClear(caseId);
  const rec = await api("coord.recommend", { caseId, manual: true }, { cookie: await sessionFor(RC) });
  assert.equal(rec.candidates.some((c) => c.isTest), false);
  // On again: back in matching, with the same SSID.
  assert.equal((await api("ops.testAccounts.switch", { slot: 1, on: true }, { cookie: master })).ok, true);
  assert.equal((await sql(`SELECT ssid FROM supporters s JOIN people p ON p.id = s.person_id WHERE p.email = 'spill-test1@badgersupports.org'`))[0].ssid, "TEST-1");
});

test("test accounts: an account's address and its short name share one allowance of attempts (security audit run 1)", async () => {
  await resetLimits();
  // Twelve wrong passwords for the short name, each from its own network, use up the account's allowance.
  for (let i = 0; i < 12; i++) {
    const r = await api("auth.master", { user: "spill-test1", password: `wrong-password-${i}` }, { headers: at(`192.0.2.${60 + i}`) });
    assert.equal(r.code, "auth.master_failed", `attempt ${i + 1}`);
  }
  // The address is the same account: refused before any password is checked, even the right one.
  const r = await api("auth.master", { user: "spill-test1@badgersupports.org", password: TEST_PW }, { headers: at("192.0.2.80") });
  assert.deepEqual([r.status, r.code], [429, "rate.limited"]);
  // Another test account keeps its own.
  assert.equal((await api("auth.master", { user: "spill-test2@badgersupports.org", password: "wrong-password-x" }, { headers: at("192.0.2.81") })).code, "auth.master_failed");
  await resetLimits();
});

/* ---------------------------------------------------------------- directory */

test("directory: everyone with SPILL access, their pronouns, roles and Connect address; nobody without a role", async () => {
  const r = await api("people.directory", {}, { cookie: await sessionFor(SUPPORTER) });
  assert.equal(r.ok, true);
  const jordan = r.people.find((p) => p.email === "jordan.rivera@example.org");
  assert.deepEqual([jordan.name, jordan.pronouns, jordan.roles], ["Jordan", "they/them", ["response_coordinator"]]);
  const sam = r.people.find((p) => p.email === "sam.okafor@example.org");
  assert.deepEqual(sam.roles, ["response_coordinator", "supporter"]);
  assert.equal(r.people.some((p) => p.email === "kai.outsider@example.org"), false, "no SPILL role, not listed");
  assert.equal(r.people.some((p) => p.email.endsWith(".invalid")), false, "no Admin account");
  assert.deepEqual(Object.keys(r.people[0]).sort(), ["email", "id", "isTest", "name", "photo", "pronouns", "roles"], "nothing about readiness, SPILLs or applications (photo: the version of their Connect photo)");
  const names = r.people.map((p) => p.name.toLowerCase());
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)), "in name order");
});
