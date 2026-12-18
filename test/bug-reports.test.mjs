/* Report a Bug (netlify/lib/bugs.mjs): the website's form names nobody, whoever sends it, keeps a page as its path,
 * and asks for the verification check; the portal's keeps its sender; the Technical Coordinator and admins read them; a status change is
 * audited without the words; closed reports go after a year. Fictional accounts and words only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sessionFor, sql, personId, cookieValue } from "./helpers.mjs";

let db;
const ACCOUNT = "fictional.bugs.master@example.org";
const START = "fictional-start-bugs";
const WORDS = "The Resources page shows the crisis line twice on a phone.";

before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  db = await freshDatabase();
  await loadApp();
  await seed();
  await seedMasterAccount(ACCOUNT, START);
});
after(async () => { await db.close(); await closeAdmin(); });

async function master() {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  const r = await api("auth.master", { user: ACCOUNT, password: START });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, "__Host-spill_staff");
}
const clearRate = () => sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'bug.%'`);

test("a website report names nobody, even from a signed-in staff member, and keeps a page as its path", async () => {
  await clearRate();
  const casey = await sessionFor("casey.kim@example.org");
  assert.equal((await api("bug.report", { words: WORDS, page: "/response/?c=fictional-link#reply", captchaToken: "ok" }, { cookie: casey })).ok, true);
  const rows = await sql(`SELECT * FROM bug_reports`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].source, "site");
  assert.equal(rows[0].person_id, null, "the session is never read");
  assert.equal(rows[0].page, "/response/", "the private link after ? and # is dropped");
  assert.equal(rows[0].words, WORDS);
  assert.deepEqual(Object.keys(rows[0]).sort(), ["created_at", "id", "page", "person_id", "source", "status", "status_at", "status_by", "words"],
    "no network address, browser or cookie column");
  for (const [page, kept] of [["https://elsewhere.example/", ""], ["/about/<script>", ""], ["", ""], ["/join/", "/join/"]]) {
    await api("bug.report", { words: WORDS, page, captchaToken: "ok" });
    assert.equal((await sql(`SELECT page FROM bug_reports ORDER BY id DESC LIMIT 1`))[0].page, kept, page);
  }
  // The table itself refuses a person on a website report.
  await assert.rejects(sql(`INSERT INTO bug_reports (source, person_id, words) VALUES ('site', $1, 'fictional')`, [await personId("casey.kim@example.org")]),
    /bug_reports_site_names_nobody/);
});

test("the website's form asks for the verification check and for a few words; nothing is kept when it refuses", async () => {
  await clearRate();
  const before = (await sql(`SELECT COUNT(*)::int AS n FROM bug_reports`))[0].n;
  assert.equal((await api("bug.report", { words: WORDS, page: "/" })).code, "captcha.required");
  assert.equal((await api("bug.report", { words: WORDS, page: "/", captchaToken: "fail" })).code, "captcha.failed");
  assert.equal((await api("bug.report", { words: "  broken  ", page: "/", captchaToken: "ok" })).code, "bug.describe");
  assert.equal((await api("bug.report", { words: "x".repeat(2001), page: "/", captchaToken: "ok" })).code, "bug.too_long");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM bug_reports`))[0].n, before);
  const { bugActions } = await import("../netlify/actions/bugs.mjs");
  const { LIMITS } = await import("../netlify/lib/ratelimit.mjs");
  assert.deepEqual(bugActions["bug.report"].rate, ["bug.ip", "bug.ip.day", "bug.global"]);
  for (const k of bugActions["bug.report"].rate) assert.ok(LIMITS[k], k);
});

test("a portal report keeps its sender and its screen, thirty a day", async () => {
  await sql(`DELETE FROM bug_reports`);
  assert.equal((await api("portal.bug.report", { words: WORDS, page: "#/queue" })).status, 401, "signed in only");
  const taylor = await sessionFor("taylor.brooks@example.org");
  assert.equal((await api("portal.bug.report", { words: WORDS, page: "#/ops/settings?tab=intake" }, { cookie: taylor })).ok, true);
  const row = (await sql(`SELECT * FROM bug_reports`))[0];
  assert.equal(row.source, "portal");
  assert.equal(row.person_id, await personId("taylor.brooks@example.org"));
  assert.equal(row.page, "#/ops/settings");
  for (let i = 1; i < 30; i++) await sql(`INSERT INTO bug_reports (source, person_id, words) VALUES ('portal', $1, 'fictional')`, [row.person_id]);
  const r = await api("portal.bug.report", { words: WORDS, page: "#/queue" }, { cookie: taylor });
  assert.equal(r.code, "bug.limit");
  assert.equal(r.status, 429);
});

test("the Technical Coordinator and an admin read them and change their status; the audit log never holds the words", async () => {
  const { MASTER_ONLY_CAPS, ADMIN_LABEL_CAPS, CAPABILITIES } = await import("../netlify/lib/roles.mjs");
  const { addRefusal } = await import("../netlify/lib/permissions.mjs");
  // The owner's ruling, 7 December 2026 (permissions review recommendation 6), superseding his
  // ruling of 16 October 2026: ops.bugs is no longer master-only. The Technical Coordinator
  // holds it in the standard set; the master account and SPILL Admin standing keep it through
  // that set, so neither list below carries it any more.
  assert.equal(MASTER_ONLY_CAPS.includes("ops.bugs"), false);
  assert.equal(ADMIN_LABEL_CAPS.includes("ops.bugs"), false);
  assert.ok(CAPABILITIES.technical_coordinator.includes("ops.bugs"));
  assert.equal(addRefusal("technical_coordinator", "ops.bugs"), "already");
  assert.equal(addRefusal("supporter", "ops.bugs"), "own_work");
  const alex = await sessionFor("alex.moreno@example.org");
  assert.equal((await api("ops.bugs", {}, { cookie: alex })).status, 403);
  assert.equal((await api("ops.bugs.status", { id: 1, status: "fixed" }, { cookie: alex })).status, 403);

  await sql(`DELETE FROM bug_reports`);
  await clearRate();
  await api("bug.report", { words: WORDS, page: "/resources/", captchaToken: "ok" });
  const taylor = await sessionFor("taylor.brooks@example.org");
  await api("portal.bug.report", { words: "The queue's filter forgets itself after a reload.", page: "#/queue" }, { cookie: taylor });
  const m = await master();
  const list = await api("ops.bugs", {}, { cookie: m });
  assert.equal(list.ok, true, JSON.stringify(list));
  assert.deepEqual(list.counts, { open: 2, fixed: 0, dismissed: 0 });
  assert.equal(list.keepDays, 365);
  const site = list.reports.find((r) => r.source === "site");
  const portal = list.reports.find((r) => r.source === "portal");
  assert.equal(site.person_name, null);
  assert.equal(portal.person_name, "Taylor Brooks");

  assert.equal((await api("ops.bugs.status", { id: site.id, status: "fixed" }, { cookie: m })).ok, true);
  assert.equal((await api("ops.bugs.status", { id: site.id, status: "deleted" }, { cookie: m })).code, "request.invalid");
  assert.equal((await api("ops.bugs.status", { id: 999999, status: "fixed" }, { cookie: m })).status, 404);
  const after = await api("ops.bugs", {}, { cookie: m });
  assert.deepEqual(after.counts, { open: 1, fixed: 1, dismissed: 0 });
  const fixed = after.reports.find((r) => r.id === site.id);
  assert.equal(fixed.status, "fixed");
  assert.ok(fixed.status_at);
  assert.equal(after.reports[0].status, "open", "open first");
  assert.equal((await api("ops.bugs.status", { id: site.id, status: "open" }, { cookie: m })).ok, true);
  assert.equal((await sql(`SELECT status_at FROM bug_reports WHERE id = $1`, [site.id]))[0].status_at, null, "reopened, it is kept again");

  const audits = await sql(`SELECT * FROM audit_log WHERE action = 'bug.status'`);
  assert.equal(audits.length, 2);
  const everywhere = JSON.stringify(await sql(`SELECT * FROM audit_log`));
  assert.ok(!everywhere.includes("crisis line twice") && !everywhere.includes("forgets itself"), "the words are never audited");

  // The Technical Coordinator (Casey Kim) reads the same list and closes a report on the role
  // alone - the grant of 7 December 2026, recommendation 6.
  const casey = await sessionFor("casey.kim@example.org");
  const tcList = await api("ops.bugs", {}, { cookie: casey });
  assert.equal(tcList.ok, true, JSON.stringify(tcList).slice(0, 300));
  assert.deepEqual(tcList.counts, { open: 2, fixed: 0, dismissed: 0 });
  const portalRow = tcList.reports.find((r) => r.source === "portal");
  assert.equal((await api("ops.bugs.status", { id: portalRow.id, status: "fixed" }, { cookie: casey })).ok, true);
  const tcAfter = await api("ops.bugs", {}, { cookie: casey });
  assert.deepEqual(tcAfter.counts, { open: 1, fixed: 1, dismissed: 0 });
});

test("housekeeping deletes a closed report after a year and never an open one", async () => {
  const { sweepBugs } = await import("../netlify/lib/bugs.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  await sql(`DELETE FROM bug_reports`);
  await sql(`INSERT INTO bug_reports (source, words, status, status_at, created_at) VALUES
    ('site', 'old-closed', 'fixed', NOW() - INTERVAL '366 days', NOW() - INTERVAL '400 days'),
    ('site', 'new-closed', 'dismissed', NOW() - INTERVAL '300 days', NOW() - INTERVAL '400 days'),
    ('site', 'old-open', 'open', NULL, NOW() - INTERVAL '900 days')`);
  await tx((d) => sweepBugs(d));
  assert.deepEqual((await sql(`SELECT words FROM bug_reports ORDER BY words`)).map((r) => r.words), ["new-closed", "old-open"]);
});
