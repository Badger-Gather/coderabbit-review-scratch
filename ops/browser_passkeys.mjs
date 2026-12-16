/* ops/browser_passkeys.mjs — NATIVE PASSKEYS (13 November 2026) in a real browser.
 *
 * ops/suite_passkeys.mjs proves the server and the Mock in-process with a software
 * authenticator. This drives what a person meets, with Chromium's own virtual authenticator
 * performing REAL WebAuthn ceremonies against the real server verification: the seeded member
 * adds a passkey from My Account without leaving Connect, signs out, and is taken straight
 * through the passkey prompt by the automatic flow (email, Continue, and it moves on its own —
 * no method buttons, no step-down links, no password typed); the prompt held open shows the
 * form's waiting state; a ceremony that does not complete (the prompt rejects, as it does
 * when a person cancels it — driven here by an authenticator that holds none of the offered
 * credentials) drops the member onto the standard sign-in with no error and no penalty — the
 * password signs in at once; and removing the passkey returns the account to its previous
 * doors, the prompt gone.
 *
 * The virtual authenticator is Chromium's test double for a platform authenticator: the
 * ceremonies, the signatures and the server's checks are genuine; no physical key or
 * biometric is involved, and nothing here speaks to any outside service — the Auth0 route
 * this file used to drive was retired the same day, and the rig starts with no Auth0 and no
 * Google configuration at all. Since 6 December 2026 (GOOGLE FIRST, the owner's ruling)
 * that is exactly the case the automatic trip remains for — Google unavailable — so this
 * file now proves the Google-off order; the Google-on order, a passkey holder landing on
 * the Google step first, is proven in ops/browser_google_signin.mjs section 11.
 *
 * Section 6 drives the re-authentication pop-up (13 November 2026): a stale Add or Remove
 * opens it, and a proof inside it — the account's passkey, or its password — carries the
 * refused change through. Staleness itself is the server's (§9 of the suite proves the
 * refusals), so here it is simulated at the one seam the client keys on: the first
 * refusal-shaped answer is written at the network layer, in §3's arrangement, and every
 * call after it — the pop-up's own re-auth actions included — is the real server's. The
 * wrong password in §6 is kept to one, below the CAPTCHA gate's threshold: the rig runs
 * with no Turnstile keys, so a challenged attempt could not be answered here; the gate is
 * proven in-process in ops/suite_passkeys.mjs §10.
 *
 *   node ops/browser_passkeys.mjs            starts its own rig (ops/dev.mjs --seed) on 8897
 *   SHOTS=<folder> node ops/browser_passkeys.mjs   …and saves the proof pictures there:
 *     conn-passkeys-card-empty-2026-11-13.png  (the My Account card before any passkey),
 *     conn-passkeys-card-one-2026-11-13.png    (…with one passkey, its label and stamps),
 *     conn-signin-passkey-prompt-2026-11-13.png (the sign-in card while the passkey prompt
 *     is open — Connect's side of the prompt; the browser's own prompt is chrome and cannot
 *     be photographed by the page),
 *     passkey-reauth-popup-passkey-2026-11-13.png (the re-authentication pop-up as it
 *     opens for a stale Remove, offering the account's passkey and password),
 *     passkey-reauth-popup-password-2026-11-13.png (…the same pop-up after a wrong
 *     password, refused in place).
 *
 * Prints "N passed, M failed" last; exits 1 on any failure. No network beyond localhost.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const PORT = 8897;
const SITE = `http://localhost:${PORT}`;
const SHOTS = process.env.SHOTS || "/tmp/pk-shots";
const MEMBER = "director@wisc.edu", MEMBER_PW = "local-demo-1";
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
const ok = (c, s) => { results.push([!!c, s]); console.log(`  ${c ? "ok  " : "FAIL"}  ${s}`); };

/* ---------------------------------------------------------------- the rig */
const rigEnv = { ...process.env, PORT: String(PORT) };
for (const k of Object.keys(rigEnv)) if (/^(AUTH0_|GOOGLE_SIGNIN_|TURNSTILE_)/.test(k)) delete rigEnv[k];
const built = fs.existsSync(path.join(ROOT, "public", "index.html"));
const rig = spawn("node", [path.join(HERE, "dev.mjs"), "--seed", ...(built ? ["--no-build"] : [])], {
  cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], env: rigEnv,
});
let rigLog = "";
rig.stdout.on("data", (d) => { rigLog += d; });
rig.stderr.on("data", (d) => { rigLog += d; });
for (let i = 0; i < 600 && !/the site is at/.test(rigLog); i++) await new Promise((r) => setTimeout(r, 250));
if (!/the site is at/.test(rigLog)) { console.log(rigLog.slice(-2000)); rig.kill(); process.exit(1); }

const browser = await chromium.launch();
const errors = [];
const requests = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 160)));
page.on("request", (r) => requests.push(r.url()));

/* The virtual authenticator: a platform authenticator with resident keys and user
   verification, present from the start; its presence simulation is toggled per section. */
const cdp = await ctx.newCDPSession(page);
await cdp.send("WebAuthn.enable");
let authenticatorId = null;
const addAuthenticator = async (presence) => {
  const r = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true,
               hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: presence },
  });
  authenticatorId = r.authenticatorId;
  return authenticatorId;
};
const setPresence = (onOff) => cdp.send("WebAuthn.setAutomaticPresenceSimulation", { authenticatorId, enabled: onOff });
const removeAuthenticator = async () => { await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId }); authenticatorId = null; };
await addAuthenticator(true);

/* The notice is accepted per account, not per session: accept it once through the API
   (the old Auth0 suite's arrangement) so the browser's own sign-ins are not gated by it. */
async function post(action, body, cookie) {
  const res = await fetch(`${SITE}/api`, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify({ action, ...body }) });
  const set = res.headers.get("set-cookie") || "";
  return { out: await res.json(), cookie: set ? set.split(";")[0] : "" };
}
async function acceptNoticeOnce() {
  const first = await post("login", { username: MEMBER, password: MEMBER_PW }, "");
  let cookie = first.cookie;
  const st = await post("noticeState", {}, cookie);
  if (st.out && st.out.outstanding) { const a = await post("acceptNotice", {}, cookie); if (a.cookie) cookie = a.cookie; }
  return cookie;
}

/* ---------------------------------------------------------------- helpers */
const press = (id) => page.evaluate((i) => document.getElementById(i).click(), id);
const formMode = () => page.evaluate(() => {
  const f = document.getElementById("f-signin");
  return f ? f.getAttribute("data-mode") : null;
});
const waitMode = (mode) => page.waitForFunction((m) => {
  const f = document.getElementById("f-signin");
  return !!f && f.getAttribute("data-mode") === m;
}, mode, { timeout: 15000 });
const waitSignedIn = () => page.waitForFunction(() => !document.getElementById("f-signin"), null, { timeout: 20000 });
const dismissPwModal = async () => {
  const notNow = page.getByRole("button", { name: "Not Now" });
  if (await notNow.count()) await notNow.first().click().catch(() => {});
  await page.waitForTimeout(300);
};
const gotoSignin = async () => {
  await page.goto(`${SITE}/#/signin`, { waitUntil: "networkidle" });
  await page.waitForSelector("#f-signin", { timeout: 15000 });
  await waitMode("email");
};
const signinByPassword = async () => {
  await page.fill("#in-user", MEMBER);
  await page.click("#btn-signin");
  await waitMode("password");
  await page.fill("#in-pass", MEMBER_PW);
  await page.click("#btn-signin");
  await waitSignedIn();
  await dismissPwModal();
};
const gotoAccount = async () => {
  await page.goto(`${SITE}/#/account`, { waitUntil: "networkidle" });
  await page.waitForSelector("#acct-pk", { timeout: 15000 });
  await dismissPwModal();
  await page.waitForSelector("#acct-pk-add", { timeout: 15000 });
};
const signOut = async () => {
  await page.goto(`${SITE}/#/account`, { waitUntil: "networkidle" });
  await page.waitForSelector("#btn-signout", { timeout: 15000 });
  await press("btn-signout");
  await page.waitForSelector("#f-signin", { timeout: 15000 });
  await waitMode("email");
};
const cardText = () => page.evaluate(() => (document.getElementById("acct-pk") || {}).innerText || "");
const cardShot = (name) => page.locator("#acct-pk").screenshot({ path: path.join(SHOTS, name) });

try {
  console.log(`\nNative passkeys in a real browser — rig ${SITE}, Chromium virtual authenticator\n${"=".repeat(72)}`);

  /* 1 · The card, empty; then the in-page ceremony adds a passkey. */
  const apiCookie = await acceptNoticeOnce();
  ok(!!apiCookie, "the seeded member's notice is accepted for the account (API, once)");
  await gotoSignin();
  await signinByPassword();
  ok(true, "the seeded member signs in by password (the standard step, Google unconfigured)");
  await gotoAccount();
  const emptyText = await cardText();
  ok(/no passkeys/i.test(emptyText) && !!await page.$("#acct-pk-add"),
    "the Passkeys card starts empty, with its Add button");
  await cardShot("conn-passkeys-card-empty-2026-11-13.png");
  const reqBefore = requests.length;
  await press("acct-pk-add");
  await page.waitForSelector("[data-pk-remove]", { timeout: 20000 });
  const oneText = await cardText();
  ok(/Passkey 1/.test(oneText) && /Added:/.test(oneText),
    "Add a Passkey ran the ceremony in-page and the card lists the passkey, labelled, with its date");
  const leftSite = requests.slice(reqBefore).filter((u) => !u.startsWith(SITE) && !u.startsWith("data:") && !u.startsWith("blob:"));
  ok(leftSite.length === 0 && (await page.evaluate(() => location.origin)) === SITE,
    "the ceremony never left Connect — no outside request, no redirect", );
  /* The later pass (migration 056): the member's list carries the backup record the
     registration stored — the fields exist whatever this authenticator reported. */
  const mineApi = await post("myPasskeys", {}, apiCookie);
  ok(!!(mineApi.out && mineApi.out.ok && mineApi.out.passkeys.length >= 1 &&
        "backupEligible" in mineApi.out.passkeys[0] && "backupState" in mineApi.out.passkeys[0]),
    "the member's list carries the backup record for the passkey (migration 056)");
  await cardShot("conn-passkeys-card-one-2026-11-13.png");

  /* 2 · The automatic sign-in: email, Continue, and the prompt carries the member in. */
  await signOut();
  await page.fill("#in-user", MEMBER);
  await page.click("#btn-signin");
  await waitSignedIn();
  ok(true, "Continue moved on its own: the passkey prompt signed the member in, no password typed, no method choice shown");

  /* 3 · The ceremony in flight: the form waits in its Signing In state. The wait is held
     deterministically — the options answer is delayed at the network layer — because a
     presence-held virtual authenticator does not resume when presence is switched back
     on mid-request in this Chromium. The browser's own prompt is chrome and cannot be
     photographed; what Connect shows while it is open is the held form, and that is the
     picture. Releasing the answer lets the prompt complete and sign the member in. */
  await signOut();
  let holdOptions = true;
  await page.route("**/api", async (route) => {
    const req = route.request();
    let action = "";
    try { action = JSON.parse(req.postData() || "{}").action || ""; } catch { /* not JSON */ }
    if (holdOptions && action === "passkeyAuthOptions") await new Promise((r) => setTimeout(r, 3000));
    try { await route.continue(); } catch { /* the page moved on while this was held */ }
  });
  await page.fill("#in-user", MEMBER);
  await page.click("#btn-signin");
  await page.waitForTimeout(1200);
  const heldText = await page.evaluate(() => (document.querySelector(".signin-card") || {}).innerText || "");
  ok(!!await page.$("#f-signin") && /Signing In/.test(heldText),
    "while the passkey prompt is open, the form waits in its Signing In state");
  await page.locator(".signin-card").screenshot({ path: path.join(SHOTS, "conn-signin-passkey-prompt-2026-11-13.png") });
  holdOptions = false;
  await waitSignedIn();
  ok(true, "…and answering the prompt lands the member inside");

  /* 4 · A ceremony that does not complete: standard step, no error, no penalty. The
     member's authenticator is swapped for an empty one, so the prompt the flow opens
     finds none of the offered credentials and rejects — the same promise rejection a
     person cancelling the browser's own prompt produces, which is the event the
     client's fallback exists for. (Removing a virtual authenticator mid-ceremony
     leaves Chromium's request hanging instead of rejecting it, so the swap is done
     before Continue; the rejection the client answers is identical.) */
  await signOut();
  await removeAuthenticator();
  await addAuthenticator(true);
  await page.fill("#in-user", MEMBER);
  await page.click("#btn-signin");
  await waitMode("password");
  const errText = await page.evaluate(() => {
    const e = document.querySelector("#f-signin .form-error, #f-signin [role=alert]");
    return e ? e.textContent.trim() : "";
  });
  ok(errText === "", "an uncompleted ceremony lands on the standard sign-in with no error shown");
  await page.fill("#in-pass", MEMBER_PW);
  await page.click("#btn-signin");
  await waitSignedIn();
  ok(true, "…and the password signs in at once — the uncompleted attempt counted for nothing");

  /* 5 · Removal returns the account to its previous doors. The passkey §4's cancelled
     ceremony orphaned is still on the account — a lost device looks exactly like this —
     and removing it is the whole job here. */
  await gotoAccount();
  ok(!!await page.$("[data-pk-remove]"), "the orphaned passkey is still listed on the card, as a lost device would be");
  await page.evaluate(() => document.querySelector("[data-pk-remove]").click());
  await page.waitForSelector("#acct-pk-remove-yes-0", { timeout: 10000 });
  await press("acct-pk-remove-yes-0");
  await page.waitForFunction(() => {
    const b = document.getElementById("acct-pk-body");
    return !!b && /no passkeys/i.test(b.innerText) && !b.querySelector("[data-pk-remove]");
  }, null, { timeout: 15000 });
  ok(true, "removing the passkey empties the card");
  await signOut();
  await page.fill("#in-user", MEMBER);
  await page.click("#btn-signin");
  await waitMode("password");
  ok(true, "with no passkey left, Continue lands on the standard sign-in — the previous doors, no residue");

  /* 6 · The re-authentication pop-up: a stale press opens it, a proof inside it carries
     the refused change through, and a cancel changes nothing. The staleness is written at
     the network layer for exactly one answer per flow (see the header); the pop-up, its
     proofs and the retried change are the site's own, against the real server. */
  const REAUTH_REFUSAL = { ok: false, reauthRequired: true,
    error: "Sign in again to add or remove a passkey. For safety, adding or removing a passkey needs a sign-in from the last few minutes." };
  let rewriteOnce = null;
  await page.route("**/api", async (route) => {
    const req = route.request();
    let action = "";
    try { action = JSON.parse(req.postData() || "{}").action || ""; } catch { /* not JSON */ }
    if (rewriteOnce && action === rewriteOnce.action) {
      const reply = rewriteOnce.reply;
      rewriteOnce = null;
      try { await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(reply) }); } catch { /* the page moved on while this was answered */ }
      return;
    }
    try { await route.fallback(); } catch { /* the page moved on */ }
  });
  const popupOpen = () => page.waitForSelector("#pk-reauth-dlg[open]", { timeout: 15000 });
  const popupShot = (name) => page.locator("#pk-reauth-dlg").screenshot({ path: path.join(SHOTS, name) });
  /* §5 left the form standing on its password step for this member; completing that step
     is the sign-in (a fresh gotoSignin would wait for an email step the form, already on
     this hash, never redraws). */
  await page.fill("#in-pass", MEMBER_PW);
  await page.click("#btn-signin");
  await waitSignedIn();
  await dismissPwModal();
  await gotoAccount();
  await press("acct-pk-add");
  await page.waitForSelector("[data-pk-remove]", { timeout: 20000 });
  ok(!(await page.$("#pk-reauth-dlg[open]")),
    "on a fresh session, Add runs its ceremony with no pop-up — the pop-up belongs to stale sessions only");

  /* A stale Remove, proved by the passkey. */
  rewriteOnce = { action: "passkeyRemove", reply: REAUTH_REFUSAL };
  await page.evaluate(() => document.querySelector("[data-pk-remove]").click());
  await page.waitForSelector("#acct-pk-remove-yes-0", { timeout: 10000 });
  await press("acct-pk-remove-yes-0");
  await popupOpen();
  ok(true, "a stale Remove opens the re-authentication pop-up — no banner, no sign-in-again button on the card");
  ok(!!await page.$("#pk-reauth-pk") && !!await page.$("#pk-reauth-pass"),
    "the pop-up offers the account's own proofs: its passkey, and its password");
  await popupShot("passkey-reauth-popup-passkey-2026-11-13.png");
  await press("pk-reauth-pk");
  await page.waitForFunction(() => {
    const b = document.getElementById("acct-pk-body");
    return !!b && /no passkeys/i.test(b.innerText) && !b.querySelector("[data-pk-remove]");
  }, null, { timeout: 20000 });
  ok(true, "the passkey proof closes the pop-up and the refused removal completes, with no further press");
  ok(!(await page.$("#pk-reauth-dlg[open]")), "…and the pop-up is gone");

  /* A stale Add, proved by the password — a wrong one first, refused in place. The setup
     passkey is first taken off the virtual authenticator: an authenticator refuses a
     create() whose excludeCredentials name a credential it still holds (the server's
     list doing its job), so on this device the setup key stands as the member's OTHER
     device's key — on the account, not in this browser. */
  await press("acct-pk-add");
  await page.waitForSelector("[data-pk-remove]", { timeout: 20000 });
  const heldCreds = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
  for (const hc of heldCreds.credentials || []) {
    await cdp.send("WebAuthn.removeCredential", { authenticatorId, credentialId: hc.credentialId });
  }
  rewriteOnce = { action: "passkeyRegisterOptions", reply: REAUTH_REFUSAL };
  await press("acct-pk-add");
  await popupOpen();
  ok(true, "a stale Add opens the same pop-up");
  await page.fill("#pk-reauth-pass", "not-the-password");
  await press("pk-reauth-go");
  await page.waitForFunction(() => {
    const e = document.getElementById("pk-reauth-err");
    return !!e && /Current password is incorrect/.test(e.textContent || "");
  }, null, { timeout: 15000 });
  ok(true, "a wrong password is refused inside the pop-up, with the password-check sentence — nothing proceeds");
  await popupShot("passkey-reauth-popup-password-2026-11-13.png");
  await page.fill("#pk-reauth-pass", MEMBER_PW);
  await press("pk-reauth-go");
  await page.waitForFunction(() => document.querySelectorAll("[data-pk-remove]").length === 2, null, { timeout: 20000 });
  ok(true, "the right password closes the pop-up and the refused Add completes — a second passkey is listed");

  /* A cancel: the pop-up closes and the card is as it was. */
  rewriteOnce = { action: "passkeyRemove", reply: REAUTH_REFUSAL };
  await page.evaluate(() => document.querySelector("[data-pk-remove]").click());
  await page.waitForSelector("#acct-pk-remove-yes-0", { timeout: 10000 });
  await press("acct-pk-remove-yes-0");
  await popupOpen();
  await press("pk-reauth-cancel");
  await page.waitForFunction(() => !document.querySelector("#pk-reauth-dlg[open]"), null, { timeout: 10000 });
  await page.waitForTimeout(600);
  ok((await page.evaluate(() => document.querySelectorAll("[data-pk-remove]").length)) === 2,
    "cancelling the pop-up changes nothing — both passkeys stand, and no ceremony was started");

  ok(errors.length === 0, "no page errors anywhere in the run", );
  if (errors.length) console.log("    " + errors.slice(0, 4).join("\n    "));
} catch (e) {
  ok(false, "the run completed — " + String(e && e.message).slice(0, 220));
} finally {
  const failed = results.filter((r) => !r[0]).length;
  console.log(`\n${"=".repeat(72)}\n${results.length - failed} passed, ${failed} failed`);
  await browser.close().catch(() => {});
  rig.kill();
  process.exit(failed ? 1 : 0);
}
