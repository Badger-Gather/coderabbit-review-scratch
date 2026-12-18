/* The sign-in journey from the portal (the lean boot of 26 November 2026, with the
 * pop-up restored the same day).
 *
 * The member sign-in is a pop-up over the homepage (the owner, preview v6,
 * 14 November 2026): the portal's sign-in route sends a signed-out visitor to
 * "/?signin=1" — carrying an error, the signed-out line, and where signing in
 * returns to — and the pop-up opens there. The portal shell used to download its
 * whole core before learning there was no session; the lean boot (boot.js) now
 * asks first, with the same `me` action and the same session rules, and makes
 * the same send when there is no session, so the core is never fetched for a
 * signed-out visitor. A signed-in visit hands the proven `me` to the core and
 * boots exactly as before (one `me` call, counted below). (For a few hours on
 * 26 November 2026 the boot drew a sign-in page inside the shell instead; the
 * owner reported the pop-up missing and the send was restored.)
 *
 * The failure modes are the stricter-tier ones for a sign-in change, and each
 * lands where it has always landed: no session and an expired session get the
 * pop-up; a backup session opens the portal (its bars are the server's, and are
 * re-checked here at the action); an applicant session — a different cookie,
 * for /join/ — does not open the portal and gets the pop-up. The backup door's
 * reveal is the pop-up's own: only the verified Connect-failure error
 * (auth.intranet_unavailable) swaps Authenticate for the lone email field.
 * Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, sessionFor, api, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";
import { startFakeOidc } from "../ops/fake-oidc.mjs";

const ALEX = "alex.moreno@example.org";
const CLIENT_PW = ["test", "client", "pw"].join("-");
const USERS = [{ sub: "g-ada", email: "ada@wisc.edu", name: "Ada Example", hd: "wisc.edu" }];

let db, site, fake, alexCookie, backupCookie, expiredCookie, applicantCookie;

before(async () => {
  process.env[["SPILL_OIDC", "CLIENT", "SECRET"].join("_")] = CLIENT_PW;
  fake = await startFakeOidc({ users: USERS, clientId: "spill-test" });
  process.env.INTRANET_ORIGIN = fake.url;
  (await import("../netlify/lib/config.mjs")).resetConfig();
  const standalone = await import("../netlify/lib/providers/standalone-identity.mjs");
  standalone.setIdentityConfigForTest({ backup: true, oidc: { provider: "google", clientId: "spill-test", issuer: fake.url }, domains: ["wisc.edu", "badgersupports.org"] });
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  alexCookie = await sessionFor(ALEX);
  const { tx } = await import("../netlify/lib/db.mjs");
  const sessions = await import("../netlify/lib/sessions.mjs");
  const alexId = await personId(ALEX);
  const backup = await tx((db) => sessions.createStaffSession(db, alexId, { viaBackup: true }));
  backupCookie = `__Host-spill_staff=${encodeURIComponent(backup.token)}`;
  const stale = await tx((db) => sessions.createStaffSession(db, alexId));
  expiredCookie = `__Host-spill_staff=${encodeURIComponent(stale.token)}`;
  const { sha256Hex } = await import("../netlify/lib/crypto.mjs");
  await sql(`UPDATE staff_sessions SET expires_at = NOW() - INTERVAL '1 hour' WHERE token_hash = $1`, [sha256Hex(stale.token)]);
  // An applicant session for a fictional applicant (the /join/ door's cookie).
  const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  const applicant = (await sql(`INSERT INTO applicants (ref, program_year, email, name, status, display_id)
    VALUES ('signin-shell-test', $1, 'applicant@example.org', 'Fictional Applicant', 'applied', 'A-TEST') RETURNING id`, [year]))[0];
  const as = await tx((db) => sessions.createApplicantSession(db, applicant.id));
  applicantCookie = `__Host-spill_join=${encodeURIComponent(as.token)}`;
  site = await serveSite(handle);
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

const opts = { skip: skipUnless("chromium") };

async function openPortal(browser, cookie, hash = "#/") {
  if (cookie) {
    const signed = await signedInPage(browser, cookie);
    await signed.page.goto(`${site.origin}/portal/${hash}`);
    return signed;
  }
  const context = await browser.newContext({ locale: "en-US", timezoneId: "America/Chicago" });
  const page = await context.newPage();
  const requests = [];
  page.on("request", (r) => requests.push(new URL(r.url()).pathname));
  await page.goto(`${site.origin}/portal/${hash}`);
  return { context, page, requests, errors: [] };
}

/* The homepage sign-in pop-up, open. */
async function popOpen(page) {
  await page.waitForFunction(() => { const d = document.querySelector("#signin-pop"); return !!d && d.open; }, null, { timeout: 15000 });
}

test("no session: the visitor is sent to the homepage pop-up, and the portal core is never fetched", opts, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page, requests } = await openPortal(browser, "");
    await popOpen(page);
    const url = new URL(page.url());
    assert.equal(url.pathname, "/", "the visitor lands on the homepage, where the pop-up lives");
    assert.equal(url.searchParams.get("signin"), "1", "the arrival carries the pop-up signal");
    assert.match(await page.locator("#signin-pop-auth").getAttribute("href"), /^\/api\/auth\/login\?next=/, "Authenticate is the same Connect hand-off");
    assert.equal(requests.filter((p) => p.startsWith("/assets/js/portal/") && p !== "/assets/js/portal/boot.js" && p !== "/assets/js/portal/boot-me.js").length, 0,
      `no portal core scripts were fetched: ${requests.filter((p) => p.includes("/portal/")).join(", ")}`);
    assert.equal(await page.locator("form.signin-backup").count(), 0, "no backup door by default");
    await context.close();
  } finally { await browser.close(); }
});

test("the verified Connect failure swaps Authenticate for the backup door's lone email field", opts, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await openPortal(browser, "", "#/signin?error=auth.intranet_unavailable");
    await popOpen(page);
    await page.locator("form.signin-backup").waitFor({ state: "attached" });
    assert.equal(await page.locator("form.signin-backup").count(), 1);
    assert.equal(await page.locator("#signin-pop-auth").count(), 0, "no Authenticate button in the failure state");
    const formText = await page.locator("form.signin-backup").innerText();
    assert.match(formText, /Try your @wisc\.edu email\./, "the field carries the owner's wording");
    assert.match(formText, /Continue with Google/);
    assert.doesNotMatch(formText, /Sign In with Google/, "no heading in the form");
    await context.close();
  } finally { await browser.close(); }
});

test("a refusal of the person does not reveal the backup door", opts, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await openPortal(browser, "", "#/signin?error=auth.not_member");
    await popOpen(page);
    await page.locator("#signin-pop-auth").waitFor({ state: "visible" });
    assert.equal(await page.locator("form.signin-backup").count(), 0);
    assert.equal(await page.locator("#signin-backup-email").count(), 0);
    await context.close();
  } finally { await browser.close(); }
});

test("an expired session lands on the pop-up, with no error line", opts, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await openPortal(browser, expiredCookie);
    await popOpen(page);
    assert.equal(await page.locator("#signin-pop .alert-error").count(), 0, "auth.expired carries no error line, as before");
    await context.close();
  } finally { await browser.close(); }
});

test("an applicant session does not open the portal: the pop-up again", opts, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await openPortal(browser, applicantCookie);
    await popOpen(page);
    assert.equal(new URL(page.url()).pathname, "/", "the applicant session never became a portal session");
    await context.close();
  } finally { await browser.close(); }
});

test("a backup session opens the portal, and its bars still hold at the action", opts, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await openPortal(browser, backupCookie);
    await page.locator("#main h1, main h1").first().waitFor({ state: "visible" });
    assert.equal(await page.locator("#signin-pop").count(), 0, "a live backup session is a session: no sign-in pop-up");
    await context.close();
    const r = await api("mail.custom.send", {}, { cookie: backupCookie });
    assert.equal(r.ok, false);
    assert.equal(r.code, "auth.backup_limited", "bulk sends stay barred for a backup session");
  } finally { await browser.close(); }
});

test("a signed-in visit boots the portal as before, with the boot's one me call handed to the core", opts, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page, log } = await openPortal(browser, alexCookie);
    await page.locator("#main h1, main h1").first().waitFor({ state: "visible" });
    await dismissWelcome(page).catch(() => {});
    assert.equal(new URL(page.url()).pathname, "/portal/", "a signed-in visit stays in the portal");
    assert.equal(log.filter((x) => x.action === "me").length, 1, "the boot's me is the core's me: no second session check");
    await context.close();
  } finally { await browser.close(); }
});
