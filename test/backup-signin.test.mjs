/* The backup sign-in door (the owner, 23 November 2026): on a Connect campus, a second
 * door beside Connect SSO — the campus's own Google client (here the fake IdP of
 * ops/fake-oidc.mjs), the verified address matched against the roster Connect syncs in
 * (people rows, account_kind 'intranet'), and the session it grants marked via_backup.
 * The provider selection stays Connect throughout: the door is a second door, and the
 * standalone campus door (test/standalone-identity.test.mjs) is untouched. Fictional
 * people only. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, sql, api, loadApp, cookieValue } from "./helpers.mjs";
import { startFakeOidc } from "../ops/fake-oidc.mjs";
import { playwright, skipUnless, serveSite } from "./browser-site.mjs";

const SITE = "http://localhost:8888";
const AUTH = "__Host-spill_auth", STAFF = "__Host-spill_staff";
const CLIENT_PW = ["test", "client", "pw"].join("-");

const USERS = [
  { sub: "g-ada", email: "ada@wisc.edu", name: "Ada Example", hd: "wisc.edu" },
  { sub: "g-al", email: "al@badgersupports.org", name: "Al Example", hd: "badgersupports.org" },
  { sub: "g-stranger", email: "stranger@wisc.edu", name: "Stranger", hd: "wisc.edu" },
  { sub: "g-removed", email: "removed@wisc.edu", name: "Rem Example", hd: "wisc.edu" },
  { sub: "g-stale", email: "stale@wisc.edu", name: "Stale Example", hd: "wisc.edu" },
];

let db, fake, standalone, sessions, tx, site;

/* A roster row the way Connect's sync leaves it: its subject, its role labels, and when
 * it was last synced. */
async function addPerson({ email, subject, aliases = [], removed = false, syncedHoursAgo = 0 }) {
  const rows = await sql(
    `INSERT INTO people (intranet_subject, email, aliases, name, preferred_name, pronouns, intranet_active, intranet_roles,
                         removed_from_spill, profile_version, connect_active, account_kind, suspended_at, synced_at)
     VALUES ($1, $2, $3, $4, $4, '', TRUE, $5, $6, '', TRUE, 'intranet', NULL, NOW() - ($7 * INTERVAL '1 hour')) RETURNING id`,
    [subject, email, aliases, "Example Person", ["SPILL Student Supporter"], removed, syncedHoursAgo]);
  return rows[0].id;
}

before(async () => {
  process.env[["SPILL_OIDC", "CLIENT", "SECRET"].join("_")] = CLIENT_PW;
  fake = await startFakeOidc({ users: USERS, clientId: "spill-test" });
  // Connect is unreachable in this suite: its address points at the fake IdP, which
  // answers nothing Connect-shaped, so a revalidation attempt fails the way an outage does.
  process.env.INTRANET_ORIGIN = fake.url;
  (await import("../netlify/lib/config.mjs")).resetConfig();
  standalone = await import("../netlify/lib/providers/standalone-identity.mjs");
  standalone.setIdentityConfigForTest({ backup: true, oidc: { provider: "google", clientId: "spill-test", issuer: fake.url }, domains: ["wisc.edu", "badgersupports.org"] });
  sessions = await import("../netlify/lib/sessions.mjs");
  ({ tx } = await import("../netlify/lib/db.mjs"));
  db = await freshDatabase();
  const { handle } = await loadApp();
  site = await serveSite(handle);
  await addPerson({ email: "ada@wisc.edu", subject: "conn-ada" });
  await addPerson({ email: "al@wisc.edu", subject: "conn-al", aliases: ["al@badgersupports.org"] });
  await addPerson({ email: "removed@wisc.edu", subject: "conn-removed", removed: true });
  await addPerson({ email: "stale@wisc.edu", subject: "conn-stale", syncedHoursAgo: 25 });
});

after(async () => {
  if (site) await site.close();
  if (fake) await fake.close();
  await db.close();
  await closeAdmin();
  delete process.env[["SPILL_OIDC", "CLIENT", "SECRET"].join("_")];
  delete process.env.INTRANET_ORIGIN;
  (await import("../netlify/lib/config.mjs")).resetConfig();
});

async function go(url, cookie = "") {
  const { handle } = await import("../netlify/lib/router.mjs");
  const res = await handle(new Request(url, { headers: { cookie } }));
  return { status: res.status, location: res.headers.get("location") || "", setCookies: res.headers.getSetCookie() };
}

/* A whole backup round trip: the door, the IdP (which signs in whoever the hint names),
 * and the callback. A refusal at the door itself comes back as { refusedAt }. */
async function backupRoundTrip(email) {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.%'`);
  const start = await go(`${SITE}/api/auth/backup?email=${encodeURIComponent(email)}&next=/portal/`);
  if (!start.location.startsWith(fake.url)) return { refusedAt: start.location };
  assert.equal(new URL(start.location).searchParams.get("login_hint"), email, "the typed address goes to Google as the sign-in hint");
  const res = await fetch(start.location, { redirect: "manual" });
  assert.equal(res.status, 302);
  return go(res.headers.get("location"), cookieValue(start.setCookies, AUTH));
}

test("a roster address signs in through the backup door, and the session is marked", async () => {
  const out = await backupRoundTrip("ada@wisc.edu");
  assert.equal(out.location, "/portal/");
  const staff = cookieValue(out.setCookies, STAFF);
  assert.ok(staff, "a staff session cookie is set");
  const row = (await sql(`SELECT s.via_backup FROM staff_sessions s JOIN people p ON p.id = s.person_id WHERE p.email = 'ada@wisc.edu' ORDER BY s.created_at DESC LIMIT 1`))[0];
  assert.equal(row.via_backup, true);
  const log = (await sql(`SELECT method, outcome FROM signin_log WHERE method = 'backup' ORDER BY id DESC LIMIT 1`))[0];
  assert.deepEqual([log.method, log.outcome], ["backup", "ok"]);
});

test("an alias address on the roster row signs in", async () => {
  const out = await backupRoundTrip("al@badgersupports.org");
  assert.equal(out.location, "/portal/");
  assert.ok(cookieValue(out.setCookies, STAFF));
});

test("an address the roster doesn't know is refused", async () => {
  const out = await backupRoundTrip("stranger@wisc.edu");
  assert.match(out.location, /^\/portal\/#\/signin\?error=auth\.not_member&ref=E113%20%C2%B7%20[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/, "the redirect names the error and carries its reference (the error-reference scheme, 4 December 2026)");
});

test("a person removed from SPILL is refused", async () => {
  const out = await backupRoundTrip("removed@wisc.edu");
  assert.match(out.location, /^\/portal\/#\/signin\?error=auth\.not_member&ref=E113%20%C2%B7%20[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/, "the redirect names the error and carries its reference (the error-reference scheme, 4 December 2026)");
});

test("a roster record older than the 24-hour cap is refused", async () => {
  const out = await backupRoundTrip("stale@wisc.edu");
  assert.match(out.location, /^\/portal\/#\/signin\?error=auth\.backup_stale&ref=E102%20%C2%B7%20[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/, "the redirect names the error and carries its reference (the error-reference scheme, 4 December 2026)");
});

test("a backup session is refused a bulk email send", async () => {
  const out = await backupRoundTrip("ada@wisc.edu");
  const staff = cookieValue(out.setCookies, STAFF);
  const r = await api("mail.custom.send", {}, { cookie: staff });
  assert.equal(r.ok, false);
  assert.equal(r.code, "auth.backup_limited");
});

test("while Connect is unreachable, a backup session is re-checked against the local row", async () => {
  const id = (await sql(`SELECT id FROM people WHERE email = 'ada@wisc.edu'`))[0].id;
  const s = await tx((db) => sessions.createStaffSession(db, id, { viaBackup: true }));
  await sql(`UPDATE staff_sessions SET validated_at = NOW() - INTERVAL '20 minutes' WHERE person_id = $1`, [id]);
  const out = await tx((db) => sessions.readStaffSession(db, s.token));
  assert.equal(out.session.via_backup, true, "still marked: Connect never answered");
  // The local row's own bars end it: removed from SPILL, the next check refuses.
  await sql(`UPDATE people SET removed_from_spill = TRUE WHERE id = $1`, [id]);
  await sql(`UPDATE staff_sessions SET validated_at = NOW() - INTERVAL '20 minutes' WHERE person_id = $1`, [id]);
  await assert.rejects(tx((db) => sessions.readStaffSession(db, s.token)), (e) => e.code === "auth.inactive");
  await sql(`UPDATE people SET removed_from_spill = FALSE WHERE id = $1`, [id]);
});

test("the door stays closed while the campus client id is still the placeholder", async () => {
  standalone.setIdentityConfigForTest({ backup: true, oidc: { provider: "google", clientId: "REPLACE-WITH-THE-GOOGLE-CLIENT-ID", issuer: fake.url }, domains: ["wisc.edu", "badgersupports.org"] });
  try {
    const start = await go(`${SITE}/api/auth/backup?email=${encodeURIComponent("ada@wisc.edu")}`);
    assert.match(start.location, /^\/portal\/#\/signin\?error=auth\.backup_unavailable&ref=E503%20%C2%B7%20[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/, "the redirect names the error and carries its reference (the error-reference scheme, 4 December 2026)");
    assert.equal(standalone.backupReady(), false);
  } finally {
    standalone.setIdentityConfigForTest({ backup: true, oidc: { provider: "google", clientId: "spill-test", issuer: fake.url }, domains: ["wisc.edu", "badgersupports.org"] });
  }
});

/* The door's visibility (the owner, 23 November 2026; widened 2 December 2026): hidden
 * by default — "never on my default" — and revealed only after a clear indication that
 * Connect sign-in has failed. The indications are the ones the failed round trip itself
 * leaves on the page, and netlify/actions/auth.mjs carries the code back to the sign-in
 * pop-up. error=auth.intranet_unavailable: Connect did not answer — the code
 * netlify/lib/intranet.mjs throws when SPILL's server-to-server call to Connect cannot
 * complete (unreachable, timed out, or a failure answer). error=auth.state_mismatch:
 * Connect answered and SPILL refused the answer — the signed proof did not check out,
 * or the round trip's state did not match; on 1 December 2026 that code alone was on
 * the page through a real outage and the door stayed hidden, which is what the
 * widening fixes. A refusal of the person is decided after the proof has checked out
 * and carries its own code — here auth.not_member, and auth.inactive, which is thrown
 * from inside the proof check itself once the proof verifies and reports the account
 * inactive — and must not reveal the door; neither must the Admin door's
 * wrong-password refusal, auth.master_failed, nor auth.expired, which does reach
 * this page (an expired proof is carried back by the callback, and the portal
 * forwards it when a session ends) and is the session-ended code — a session ending
 * is the ordinary case the never-by-default rule guards. Throughout this suite the campus
 * carries the door and the bundle says it is set up to run (the test identity config and
 * the client secret above), so visibility turns on the error alone. The pop-up is wired
 * before it opens, so once it is visible the door's presence or absence is settled.
 * In the failure state the Authenticate button is removed with its row, and the form
 * is the email field under the owner's label and its button — no heading, no helper
 * text (the owner, 23 November 2026, later). */
async function signinPop(browser, query) {
  const context = await browser.newContext({ locale: "en-US", timezoneId: "America/Chicago" });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.goto(`${site.origin}/?signin=1${query}`);
  await page.locator("#signin-pop").waitFor({ state: "visible" });
  return { context, page };
}

test("the sign-in pop-up shows no backup door by default", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await signinPop(browser, "");
    assert.equal(await page.locator("form.signin-backup").count(), 0);
    assert.equal(await page.locator("#signin-backup-email").count(), 0);
    assert.equal(await page.locator("#signin-pop-auth").count(), 1, "Authenticate stands by default");
    await context.close();
  } finally { await browser.close(); }
});

test("a Connect failure (auth.intranet_unavailable) swaps in the email door alone", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await signinPop(browser, "&error=auth.intranet_unavailable");
    await page.locator("#signin-backup-email").waitFor({ state: "attached" });
    assert.equal(await page.locator("form.signin-backup").count(), 1);
    // The verified error itself stays (the owner, 23 November 2026, later).
    const bodyText = await page.locator(".signin-body").innerText();
    assert.match(bodyText, /isn.t reachable right now/, "the Connect-unreachable error line stays");
    // The Authenticate button is gone.
    assert.equal(await page.locator("#signin-pop-auth").count(), 0, "no Authenticate button in the failure state");
    assert.doesNotMatch(bodyText, /Authenticate/);
    // What remains of the door: the email field under the owner's label, and its button.
    const formText = await page.locator("form.signin-backup").innerText();
    assert.doesNotMatch(formText, /Sign In with Google/, "no Sign In with Google heading");
    assert.doesNotMatch(formText, /Use this door/, "neither helper paragraph stands in the form");
    assert.match(formText, /Try your @wisc\.edu email\./, "the field carries the owner's wording");
    assert.match(formText, /Continue with Google/, "the Continue with Google button stays");
    await context.close();
  } finally { await browser.close(); }
});

test("a refusal of the person (auth.not_member) does not reveal the backup door", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await signinPop(browser, "&error=auth.not_member");
    assert.equal(await page.locator("form.signin-backup").count(), 0);
    assert.equal(await page.locator("#signin-backup-email").count(), 0);
    assert.equal(await page.locator("#signin-pop-auth").count(), 1, "Authenticate stays when the person is refused");
    await context.close();
  } finally { await browser.close(); }
});

test("a refused Connect proof (auth.state_mismatch) swaps in the email door alone", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await signinPop(browser, "&error=auth.state_mismatch");
    await page.locator("#signin-backup-email").waitFor({ state: "attached" });
    assert.equal(await page.locator("form.signin-backup").count(), 1);
    // The refusal line itself stays.
    const bodyText = await page.locator(".signin-body").innerText();
    assert.match(bodyText, /could not be confirmed between Badger Supports Connect and Badger SPILL. Please try again/, "the proof-refusal error line stays");
    // The Authenticate button is gone.
    assert.equal(await page.locator("#signin-pop-auth").count(), 0, "no Authenticate button in the failure state");
    assert.doesNotMatch(bodyText, /Authenticate/);
    // What remains of the door: the email field under the owner's label, and its button.
    const formText = await page.locator("form.signin-backup").innerText();
    assert.match(formText, /Try your @wisc\.edu email\./, "the field carries the owner's wording");
    assert.match(formText, /Continue with Google/, "the Continue with Google button stays");
    await context.close();
  } finally { await browser.close(); }
});

test("a refusal of the person from inside the proof check (auth.inactive) does not reveal the backup door", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await signinPop(browser, "&error=auth.inactive");
    assert.equal(await page.locator("form.signin-backup").count(), 0);
    assert.equal(await page.locator("#signin-backup-email").count(), 0);
    assert.equal(await page.locator("#signin-pop-auth").count(), 1, "Authenticate stays when the account is inactive");
    await context.close();
  } finally { await browser.close(); }
});

test("the Admin door's wrong-password refusal (auth.master_failed) does not reveal the backup door", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await signinPop(browser, "&error=auth.master_failed");
    assert.equal(await page.locator("form.signin-backup").count(), 0);
    assert.equal(await page.locator("#signin-backup-email").count(), 0);
    assert.equal(await page.locator("#signin-pop-auth").count(), 1, "Authenticate stays when the Admin door refuses");
    await context.close();
  } finally { await browser.close(); }
});

test("a suspension refusal (auth.suspended) does not reveal the backup door", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await signinPop(browser, "&error=auth.suspended");
    assert.equal(await page.locator("form.signin-backup").count(), 0);
    assert.equal(await page.locator("#signin-backup-email").count(), 0);
    assert.equal(await page.locator("#signin-pop-auth").count(), 1, "Authenticate stays when the person is suspended");
    await context.close();
  } finally { await browser.close(); }
});

test("a no-access refusal (auth.no_spill_access) does not reveal the backup door", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await signinPop(browser, "&error=auth.no_spill_access");
    assert.equal(await page.locator("form.signin-backup").count(), 0);
    assert.equal(await page.locator("#signin-backup-email").count(), 0);
    assert.equal(await page.locator("#signin-pop-auth").count(), 1, "Authenticate stays when the person has no SPILL access");
    await context.close();
  } finally { await browser.close(); }
});

test("an expired code (auth.expired) shows its line and does not reveal the backup door", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await signinPop(browser, "&error=auth.expired");
    const bodyText = await page.locator(".signin-body").innerText();
    assert.match(bodyText, /Your session ended/, "the session-ended line shows");
    assert.equal(await page.locator("form.signin-backup").count(), 0);
    assert.equal(await page.locator("#signin-backup-email").count(), 0);
    assert.equal(await page.locator("#signin-pop-auth").count(), 1, "Authenticate stays when a session has ended");
    await context.close();
  } finally { await browser.close(); }
});
