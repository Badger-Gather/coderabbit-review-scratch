/* ops/browser_google_signin.mjs — GOOGLE-SIGNIN (his request of 30 October 2026) in a real browser.
 *
 * ops/suite_google_signin.mjs proves the server and the Mock in-process. This drives what a person meets: the main
 * sign-in and both SSO doors with Google switched on, at 320, 390, 768 and 1280 pixels and at 200% zoom, the logo
 * override by keyboard, the quote holding still while somebody types, a wrong domain, a double press, cancelling at
 * Google, the wrong Google account, Google not answering, a full sign-in, Google switched off ending that session,
 * and a passkey holder landing on the Google step first (GOOGLE FIRST, 6 December 2026, section 11).
 *
 * GOOGLE HERE IS A STAND-IN, started below on 127.0.0.1 with a key made for this run. The rig reaches it only because
 * GOOGLE_SIGNIN_DEV_ISSUER is read when the redirect address is itself loopback (netlify/lib/google-auth.mjs), which a
 * live Google Web client cannot have. Nothing here is evidence that the real Google client works; that is a separate,
 * manual test with a real account before the switch goes on.
 *
 *   node ops/browser_google_signin.mjs            starts its own rig (ops/dev.mjs --seed) on 8893 and Google on 8971
 *   SHOTS=<folder> node ops/browser_google_signin.mjs   …and saves a picture of each width there
 *
 * Prints "N passed, M failed" last; exits 1 on any failure. No network beyond 127.0.0.1.
 */

import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const PORT = 8893, GPORT = 8971;
const SITE = `http://127.0.0.1:${PORT}`, ISSUER = `http://127.0.0.1:${GPORT}`;
const CLIENT_ID = "123456789012-browsercheckgoogle01.apps.googleusercontent.com";
const SECRET = "browser-check-secret-not-real-0001";
const SHOTS = process.env.SHOTS || "";
const QUOTES = ["A browser-check line, number one.", "A browser-check line, number two.", "A browser-check line, number three."];

const results = [];
const ok = (c, s) => { results.push([!!c, s]); console.log(`  ${c ? "ok  " : "FAIL"}  ${s}`); };

/* ---------------------------------------------------------------- a stand-in Google */
const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const JWK = { ...publicKey.export({ format: "jwk" }), kid: "browser-check-1", alg: "RS256", use: "sig" };
const G = { mode: "ok", as: null, codes: new Map(), authHits: 0, last: null };
const b64j = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const idToken = (claims) => {
  const h = b64j({ alg: "RS256", kid: JWK.kid, typ: "JWT" }), p = b64j(claims);
  return `${h}.${p}.${crypto.sign("RSA-SHA256", Buffer.from(`${h}.${p}`), privateKey).toString("base64url")}`;
};
const sendJson = (res, status, o) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
const google = http.createServer(async (req, res) => {
  const u = new URL(req.url, ISSUER);
  if (u.pathname === "/auth") {
    G.authHits++;
    G.last = Object.fromEntries(u.searchParams);
    const back = new URL(u.searchParams.get("redirect_uri"));
    back.searchParams.set("state", u.searchParams.get("state") || "");
    if (G.mode === "cancel") back.searchParams.set("error", "access_denied");
    else {
      const code = crypto.randomBytes(16).toString("hex");
      G.codes.set(code, { nonce: u.searchParams.get("nonce"), challenge: u.searchParams.get("code_challenge"), email: G.as || u.searchParams.get("login_hint") });
      back.searchParams.set("code", code);
    }
    res.writeHead(302, { location: back.toString() });
    return res.end();
  }
  if (u.pathname === "/token" && req.method === "POST") {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const f = new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
    if (G.mode === "down") return sendJson(res, 503, { error: "unavailable" });
    const c = G.codes.get(f.get("code"));
    G.codes.delete(f.get("code"));
    const verifierOk = c && crypto.createHash("sha256").update(f.get("code_verifier") || "").digest("base64url") === c.challenge;
    if (!c || !verifierOk || f.get("client_id") !== CLIENT_ID || f.get("client_secret") !== SECRET) return sendJson(res, 400, { error: "invalid_grant" });
    const now = Math.floor(Date.now() / 1000);
    return sendJson(res, 200, {
      access_token: "unused-by-connect", token_type: "Bearer", expires_in: 3600,
      id_token: idToken({ iss: ISSUER, aud: CLIENT_ID, azp: CLIENT_ID, sub: "g" + crypto.createHash("sha256").update(c.email).digest("hex").slice(0, 20),
        email: c.email, email_verified: true, hd: c.email.slice(c.email.indexOf("@") + 1), iat: now, exp: now + 3600, nonce: c.nonce }),
    });
  }
  if (u.pathname === "/certs") return sendJson(res, 200, { keys: [JWK] });
  res.writeHead(404); res.end();
});
await new Promise((r) => google.listen(GPORT, "127.0.0.1", r));

/* ---------------------------------------------------------------- the rig */
const built = fs.existsSync(path.join(ROOT, "public", "index.html"));
const rig = spawn("node", [path.join(HERE, "dev.mjs"), "--seed", ...(built ? ["--no-build"] : [])], {
  cwd: ROOT, stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, PORT: String(PORT), GOOGLE_SIGNIN_CLIENT_ID: CLIENT_ID, GOOGLE_SIGNIN_CLIENT_SECRET: SECRET,
         GOOGLE_SIGNIN_REDIRECT_URI: `${SITE}/api/google/callback`, GOOGLE_SIGNIN_DEV_ISSUER: ISSUER },
});
let rigLog = "";
rig.stdout.on("data", (d) => { rigLog += d; });
rig.stderr.on("data", (d) => { rigLog += d; });
for (let i = 0; i < 600 && !/the site is at/.test(rigLog); i++) await new Promise((r) => setTimeout(r, 250));
if (!/the site is at/.test(rigLog)) { console.log(rigLog.slice(-2000)); rig.kill(); google.close(); process.exit(1); }

async function post(action, body, cookie) {
  const res = await fetch(`${SITE}/api`, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify({ action, ...body }) });
  const set = res.headers.get("set-cookie") || "";
  return { out: await res.json(), cookie: set ? set.split(";")[0] : "" };
}
async function superSession() {
  const first = await post("login", { username: "director@wisc.edu", password: "local-demo-1" }, "");
  let cookie = first.cookie;
  const st = await post("noticeState", {}, cookie);
  if (st.out && st.out.outstanding) { const a = await post("acceptNotice", {}, cookie); if (a.cookie) cookie = a.cookie; }
  return cookie;
}
async function setGoogle(cookie, enabled) {
  const now = (await post("adminSigninSettings", {}, cookie)).out;
  return (await post("adminSetGoogleSignin", { enabled, reason: "browser check", expectedVersion: now.google.version }, cookie)).out;
}

const browser = await chromium.launch();
const errors = [];
const trail = [];
const watch = (page) => {
  page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 160)));
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") trail.push(`console ${m.type()}: ${m.text().slice(0, 160)}`); });
  page.on("response", async (r) => {
    if (r.url() !== `${SITE}/api`) return;
    let a = "?", o = {};
    try { a = JSON.parse(r.request().postData() || "{}").action; o = await r.json(); } catch { /* not JSON */ }
    trail.push(`${a} → ${o.ok === true ? "ok" : `refused ${JSON.stringify(o).slice(0, 140)}`}`);
  });
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) trail.push(`at ${f.url()}`); });
};
const view = async (width, height = 800, scale = 1) => {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale });
  const page = await ctx.newPage();
  watch(page);
  return { ctx, page };
};
const signinReady = async (page, mode) => {
  await page.goto(`${SITE}/#/signin`, { waitUntil: "networkidle" });
  await page.waitForSelector(`#f-signin[data-mode="${mode}"]`, { timeout: 15000 });
};
const main = (page) => page.evaluate(() => {
  const vis = (e) => !!e && getComputedStyle(e).display !== "none" && !e.closest("[hidden]") && e.getClientRects().length > 0;
  const logo = document.getElementById("signin-logo-btn"), q = document.querySelector(".signin-quote"), btn = document.getElementById("btn-signin");
  const box = logo ? logo.getBoundingClientRect() : null;
  const pw = [...document.querySelectorAll("input[type=password]")].filter(vis).length;
  return {
    mode: document.getElementById("f-signin").getAttribute("data-mode"), pwShown: pw,
    pass: document.getElementById("in-pass") ? { disabled: document.getElementById("in-pass").disabled } : null,
    logo: logo ? { name: logo.getAttribute("aria-label"), w: box.width, h: box.height, tag: logo.tagName } : null,
    quote: vis(q) ? q.textContent.trim() : "", email: vis(document.getElementById("in-user")), button: vis(btn),
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    text: document.body.innerText, err: (document.getElementById("signin-err") || {}).textContent || "",
    user: (document.getElementById("in-user") || {}).value || "",
    forgot: vis(document.querySelector(".signin-forgot")),
  };
});

/* One press of Sign In that goes to Google: resolves once the browser is back on this site from the callback, with the
   callback's own answer kept for the report. */
const backs = [];
async function viaGoogle(page, press) {
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().startsWith(`${SITE}/api/google/callback`), { timeout: 20000 }),
    press(),
  ]);
  backs.push(`${res.status()} ${res.headers().location || ""}`);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);
}

try {
  console.log(`\nGoogle sign-in in a real browser — rig ${SITE}, stand-in Google ${ISSUER}\n${"=".repeat(72)}`);
  const sup = await superSession();
  ok(sup, "the seeded super admin signs in by password");

  /* 1. Off by default: the password route, no override. */
  {
    const { ctx, page } = await view(1280);
    await signinReady(page, "password");
    const s = await main(page);
    ok(s.pwShown === 1 && !s.logo, "switched off: the password field shows and the logo is only a picture");
    ok(s.forgot, "switched off: the reset line shows under the password field");
    ok(!/NetID password or Duo|More About Signing In/.test(s.text), "the NetID line and the help are gone");
    await ctx.close();
  }

  /* 2. A super admin switches it on and adds three quotes in one go. */
  const on = await setGoogle(sup, true);
  ok(on && on.ok, "a super admin switches Google on");
  const qv = (await post("adminSigninSettings", {}, sup)).out.quotes.version;
  const qs = (await post("adminSetSigninQuotes", { show: true, add: QUOTES.join("\n") + "\n\n", expectedVersion: qv }, sup)).out;
  ok(qs && qs.ok, "three quotes added as lines of plain text, blank lines ignored");

  /* 3. Every width, and 200% zoom (1280 at 200% is 640 CSS pixels). */
  for (const [w, h, scale, label] of [[320, 700, 1, "320"], [390, 844, 1, "390"], [768, 1024, 1, "768"], [1280, 800, 1, "1280"], [640, 400, 2, "1280 at 200% zoom"]]) {
    const { ctx, page } = await view(w, h, scale);
    await signinReady(page, "google");
    const s = await main(page);
    ok(s.pwShown === 0 && s.pass && s.pass.disabled && !s.forgot, `${label}: no password field or reset line shows, and the hidden field is disabled`);
    ok(s.email && s.button, `${label}: the email field and Sign In show`);
    ok(s.logo && s.logo.tag === "BUTTON" && s.logo.name === "Use password sign-in" && s.logo.w >= 44 && s.logo.h >= 44,
      `${label}: the logo is a button named "Use password sign-in", at least 44 by 44 (${s.logo ? `${Math.round(s.logo.w)}×${Math.round(s.logo.h)}` : "missing"})`);
    ok(QUOTES.includes(s.quote), `${label}: one of the three quotes shows`);
    ok(s.overflow <= 0, `${label}: nothing wider than the screen (${s.overflow}px over)`);
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `signin-google-${label.replace(/[^0-9a-z]+/gi, "-")}.png`), fullPage: true }); }
    await ctx.close();
  }

  /* 4. The quote holds while somebody types; the logo works from the keyboard; a refresh is Google again. */
  const { ctx, page } = await view(1280);
  const sent = [];
  page.on("request", (r) => { if (r.url() === `${SITE}/api`) { try { sent.push(JSON.parse(r.postData() || "{}").action); } catch { /* not ours */ } } });
  await signinReady(page, "google");
  const q1 = (await main(page)).quote;
  await page.click("#in-user");
  await page.keyboard.type("director@wisc.edu", { delay: 40 });
  ok((await main(page)).quote === q1, "the quote does not change while an address is typed");
  let tabs = 0;
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  while (tabs < 40 && await page.evaluate(() => (document.activeElement || {}).id) !== "signin-logo-btn") { await page.keyboard.press("Tab"); tabs++; }
  const ring = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0 || s.boxShadow !== "none"; });
  ok(tabs < 40 && ring, `the logo button is reached with Tab (${tabs} presses) and shows a focus ring`);
  await page.keyboard.press("Enter");
  let s = await main(page);
  ok(s.mode === "password" && s.pwShown === 1 && s.forgot && s.user === "director@wisc.edu", "Enter on the logo shows the password field and its reset line, and keeps the address");
  ok(await page.evaluate(() => document.activeElement && document.activeElement.id) === "in-pass", "focus goes to the password field");
  ok(s.quote === q1, "the quote is the same one after the switch");
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector('#f-signin[data-mode="google"]');
  ok((await main(page)).pwShown === 0, "a refresh is Google-first again");

  /* 5. A wrong domain never leaves the page. */
  await page.fill("#in-user", "someone@gmail.com");
  let mark = sent.length, hits = G.authHits;
  await page.click("#btn-signin");
  await page.waitForTimeout(400);
  s = await main(page);
  ok(/wisc\.edu/.test(s.err) && G.authHits === hits && !sent.slice(mark).includes("googleStart"), "a gmail.com address is refused on the page, and nothing is sent");

  /* 6. A double press sends one start; cancelling at Google comes back with the address in place. */
  G.mode = "cancel";
  await page.fill("#in-user", "director@wisc.edu");
  mark = sent.length; hits = G.authHits;
  await viaGoogle(page, () => page.evaluate(() => { const b = document.getElementById("btn-signin"); b.click(); b.click(); }));
  await page.waitForSelector('#f-signin[data-mode="google"]', { timeout: 15000 });
  s = await main(page);
  ok(sent.slice(mark).filter((a) => a === "googleStart").length === 1 && G.authHits === hits + 1, "two presses, one start, one trip to Google");
  ok(G.last && G.last.login_hint === "director@wisc.edu" && G.last.hd === "wisc.edu" && G.last.code_challenge_method === "S256" && G.last.scope === "openid email" && !G.last.prompt,
    "Google is asked with the address and domain as hints, PKCE S256, openid email, and no forced prompt");
  ok(/cancel/i.test(s.err) && s.user === "director@wisc.edu", `cancelled at Google: says so (“${s.err.trim()}”) and the address is still there`);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "signin-back-cancelled.png"), fullPage: true });
  ok(!/google=/.test(page.url()) && !/code=|state=/.test(page.url()), "the address bar carries no code, state or return word");

  /* 7. The wrong Google account, and Google not answering. */
  G.mode = "ok"; G.as = "not-a-member@wisc.edu";
  await viaGoogle(page, () => page.click("#btn-signin"));
  await page.waitForSelector('#f-signin[data-mode="google"]', { timeout: 15000 });
  s = await main(page);
  ok(s.err.trim() && s.user === "director@wisc.edu", `a Google account that is not this person's is refused (“${s.err.trim()}”), address kept`);
  G.mode = "down"; G.as = null;
  await viaGoogle(page, () => page.click("#btn-signin"));
  await page.waitForSelector('#f-signin[data-mode="google"]', { timeout: 15000 });
  s = await main(page);
  ok(s.err.trim() && s.user === "director@wisc.edu", `Google not answering: a plain word (“${s.err.trim()}”), address kept`);

  /* 8. The whole way through, then Google switched off ends that session. */
  G.mode = "ok";
  await viaGoogle(page, () => page.click("#btn-signin"));
  await page.waitForFunction(() => !document.getElementById("f-signin"), null, { timeout: 20000 }).catch(() => {});
  s = await page.evaluate(() => ({ signin: !!document.getElementById("f-signin"), hash: location.hash, pw: [...document.querySelectorAll("input[type=password]")].filter((e) => e.getClientRects().length).length, text: document.body.innerText.slice(0, 400) }));
  ok(!s.signin && s.pw === 0, `signed in through Google, with no password prompt on the way (${s.hash || "/"})`);
  const off = await setGoogle(sup, false);
  ok(off && off.ok && off.ended >= 1, `switching Google off ends the Google sessions (${off && off.ended} ended)`);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector('#f-signin[data-mode="password"]', { timeout: 15000 }).catch(() => {});
  s = await main(page).catch(() => null);
  ok(s && s.mode === "password" && s.pwShown === 1, "after a refresh that browser is signed out, on the password route");
  await ctx.close();

  /* 9. Both doors, Google on: email first, the logo override for this visit, the quote, the narrowest width. */
  ok((await setGoogle(sup, true)).ok, "switched on again for the doors");
  /* SIGNIN-DOOR-SENTENCE-CASE: each door keeps its own words — the website door's are sentence case, SPILL's the
     reviewed title case — and the checks below name them exactly, so swapping a door's words fails the run. */
  const DOORS = [
    { file: "public-sso.html", id: "public-sso", logo: "Use password sign-in", cancelled: "Google sign-in cancelled. Please select Sign in to try again.", hash: { client: "badgersupports-public", redirect: "http://localhost:8899/api/auth/callback" } },
    { file: "spill-sso.html", id: "spill-sso", logo: "Use Password Sign-In", cancelled: "Google Sign-In Cancelled. Please select Sign In to try again.", hash: { client: "badger-spill", redirect: "http://localhost:8888/api/auth/callback", provider: "google" } },
  ];
  for (const d of DOORS) for (const w of [320, 1280]) {
    const { ctx: c2, page: p2 } = await view(w);
    const frag = "#" + new URLSearchParams({ state: "state-google-browser-0001", challenge: "c".repeat(43), nonce: "nonce-google-0001", ...d.hash });
    await p2.goto(`${SITE}/${d.file}${frag}`, { waitUntil: "networkidle" });
    await p2.waitForSelector(`#${d.id}-login:not([hidden])`, { timeout: 15000 }).catch(() => {});
    const look = () => p2.evaluate((id) => {
      const vis = (e) => !!e && getComputedStyle(e).display !== "none" && !e.closest("[hidden]") && e.getClientRects().length > 0;
      const logo = document.getElementById(id + "-logo-btn"), b = logo && logo.getBoundingClientRect();
      return { pass: vis(document.getElementById(id + "-pass-row")), logo: logo ? [logo.getAttribute("aria-label"), b.width, b.height] : null,
        quote: vis(document.getElementById(id + "-quote")) ? document.getElementById(id + "-quote").textContent.trim() : "",
        pwOnly: [...document.querySelectorAll("[data-pw-only]")].some(vis), forgot: vis(document.querySelector(".forgot")), overflow: document.documentElement.scrollWidth - window.innerWidth,
        text: document.body.innerText };
    }, d.id);
    let t = await look();
    ok(!t.pass && !t.pwOnly && !t.forgot && t.logo && t.logo[0] === d.logo && t.logo[1] >= 44 && t.logo[2] >= 44,
      `${d.file} at ${w}: email first, the password and its note hidden, the logo a 44px "${d.logo}" button`);
    ok(QUOTES.includes(t.quote) && !/NetID/.test(t.text) && t.overflow <= 0, `${d.file} at ${w}: a shared quote, no NetID line, nothing wider than the screen`);
    if (SHOTS) await p2.screenshot({ path: path.join(SHOTS, `${d.id}-google-${w}.png`), fullPage: true });
    await p2.click(`#${d.id}-logo-btn`);
    t = await look();
    ok(t.pass && t.forgot, `${d.file} at ${w}: the logo shows the password route and its reset line`);
    await p2.reload({ waitUntil: "networkidle" });
    await p2.waitForSelector(`#${d.id}-login:not([hidden])`, { timeout: 15000 }).catch(() => {});
    ok(!(await look()).pass, `${d.file} at ${w}: a refresh is Google-first again`);
    await c2.close();
  }
  /* 10. Through Google from each door: cancelling comes back to the door with the address; finishing hands the website
     its code with no password asked for (Badger SPILL refuses an account with no SPILL role, which is the door working). */
  for (const d of DOORS) {
    const { ctx: c3, page: p3 } = await view(1280);
    const reached = [];
    await c3.route(/^http:\/\/localhost:(8888|8899)\//, (route) => { reached.push(route.request().url()); return route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>callback</title><p>Back on the other site.</p>" }); });
    const frag = "#" + new URLSearchParams({ state: "state-google-door-0001", challenge: "c".repeat(43), nonce: "nonce-google-0002", ...d.hash });
    await p3.goto(`${SITE}/${d.file}${frag}`, { waitUntil: "networkidle" });
    await p3.waitForSelector(`#${d.id}-login:not([hidden])`, { timeout: 15000 });
    await p3.fill(`#${d.id}-user`, "director@wisc.edu");
    G.mode = "cancel";
    await viaGoogle(p3, () => p3.click(`#${d.id}-login button[type=submit]`));
    await p3.waitForSelector(`#${d.id}-login:not([hidden])`, { timeout: 15000 }).catch(() => {});
    const t = await p3.evaluate((id) => ({ err: (document.getElementById(id + "-login-error") || {}).textContent || "",
      user: (document.getElementById(id + "-user") || {}).value || "", url: location.href }), d.id);
    ok(t.err.trim() === d.cancelled && t.user === "director@wisc.edu", `${d.file}: cancelled at Google, back at the door saying so in the door's own words (“${t.err.trim()}”), address kept`);
    G.mode = "ok";
    await viaGoogle(p3, () => p3.click(`#${d.id}-login button[type=submit]`));
    await p3.waitForTimeout(1500);
    const end = await p3.evaluate((id) => ({ url: location.href, pw: [...document.querySelectorAll("input[type=password]")].filter((e) => e.getClientRects().length && !e.closest("[hidden]")).length,
      text: document.body.innerText.slice(0, 300) })).catch(() => ({ url: "", pw: 0, text: "" }));
    const handed = reached.some((u) => /[?&]code=/.test(u) && /state=state-google-door-0001/.test(u));
    ok(end.pw === 0 && (handed || (d.id === "spill-sso" && /SPILL/i.test(end.text))),
      `${d.file}: through Google with no password asked for — ${handed ? "the site got its code" : `the door answered: “${end.text.replace(/\s+/g, " ").slice(0, 90)}”`}`);
    await c3.close();
  }
  ok((await setGoogle(sup, false)).ok, "left switched off");
  /* 11. GOOGLE FIRST, 6 December 2026: an account holding a passkey lands on the Google step
     first. The director chooses their own password (the seed's is a starting password, and
     the passkey actions refuse until it is chosen), gains a passkey (Chromium's virtual
     authenticator, the arrangement ops/browser_passkeys.mjs uses), signs out, and presses
     the button on the typed address: the form must land on the standard step in Google mode
     WITHOUT the passkey prompt — no passkeyAuthOptions is sent and nobody is signed in —
     and the Sign In press then takes the Google trip as usual. Under the order this
     replaced, that first press fired the prompt at once and the waiting authenticator would
     have signed the director straight in. Choosing a password ends every session the
     account holds, which is why this section runs last and works with its own sign-ins. */
  ok((await setGoogle(sup, true)).ok, "switched on for the passkey holder");
  {
    const own = await post("login", { username: "director@wisc.edu", password: "local-demo-1" }, "");
    const changed = await post("changePassword", { current: "local-demo-1", next: "local-demo-1-Own1" }, own.cookie);
    ok(!!(changed.out && changed.out.ok), "the director chooses their own password, so the passkey actions open");
    const { ctx: c4, page: p4 } = await view(1280);
    const sent4 = [];
    p4.on("request", (r) => { if (r.url() === `${SITE}/api`) { try { sent4.push(JSON.parse(r.postData() || "{}").action); } catch { /* not ours */ } } });
    const cdp4 = await c4.newCDPSession(p4);
    await cdp4.send("WebAuthn.enable");
    await cdp4.send("WebAuthn.addVirtualAuthenticator", {
      options: { protocol: "ctap2", transport: "internal", hasResidentKey: true,
                 hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
    });
    const waitMode4 = (m) => p4.waitForSelector(`#f-signin[data-mode="${m}"]`, { timeout: 15000 });
    await signinReady(p4, "google");
    await p4.fill("#in-user", "director@wisc.edu");
    await p4.click("#btn-signin");
    await waitMode4("google");
    await p4.click("#signin-logo-btn");
    await waitMode4("password");
    await p4.fill("#in-pass", "local-demo-1-Own1");
    await p4.click("#btn-signin");
    await p4.waitForFunction(() => !document.getElementById("f-signin"), null, { timeout: 20000 });
    ok(true, "the director signs in by password to add a passkey");
    await p4.goto(`${SITE}/#/account`, { waitUntil: "networkidle" });
    await p4.waitForSelector("[data-acct-door=\"security\"]", { timeout: 15000 });
    await p4.evaluate(() => document.querySelector("[data-acct-door=\"security\"]").click());
    await p4.waitForSelector("#acct-pk-add", { timeout: 15000 });
    await p4.evaluate(() => document.getElementById("acct-pk-add").click());
    await p4.waitForSelector("[data-pk-remove]", { timeout: 20000 });
    ok(true, "the passkey is added from My Account, the ceremony in-page");
    await p4.evaluate(() => document.getElementById("btn-signout").click());
    await p4.waitForSelector("#f-signin", { timeout: 15000 });
    await p4.waitForTimeout(500);
    const mark4 = sent4.length;
    await p4.fill("#in-user", "director@wisc.edu");
    await p4.click("#btn-signin");
    await waitMode4("google");
    await p4.waitForTimeout(500);
    const after4 = sent4.slice(mark4);
    ok(after4.includes("signinLookup") && !after4.includes("passkeyAuthOptions") && !after4.includes("passkeyAuthFinish"),
      "the press asks the lookup and lands on the Google step — the passkey prompt is never fired");
    ok(!!await p4.$("#f-signin"), "nobody is signed in by the landing: the form is still showing");
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p4.locator(".signin-card").screenshot({ path: path.join(SHOTS, "signin-google-first-passkey-holder.png") }); }
    G.mode = "ok"; G.as = null;
    await viaGoogle(p4, () => p4.click("#btn-signin"));
    await p4.waitForFunction(() => !document.getElementById("f-signin"), null, { timeout: 20000 }).catch(() => {});
    ok(!await p4.$("#f-signin"), "the Sign In press takes the Google trip and signs the passkey holder in");
    await c4.close();
    const nowG = (await post("adminSigninSettings", {}, changed.cookie)).out;
    const offG = (await post("adminSetGoogleSignin", { enabled: false, reason: "browser check", expectedVersion: nowG.google.version }, changed.cookie)).out;
    ok(!!(offG && offG.ok), "left switched off");
  }

  ok(errors.length === 0, `no script errors on any page${errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""}`);
} catch (e) {
  ok(false, `the run stopped: ${String(e && e.stack || e).slice(0, 400)}`);
} finally {
  await browser.close().catch(() => {});
  rig.kill();
  google.close();
}
const failed = results.filter(([c]) => !c).length;
if (failed) console.log(`\n  the trail, last 40:\n    ${trail.slice(-40).join("\n    ")}\n  the callback answered: ${backs.join(" · ") || "never"}\n  rig log, last lines:\n${rigLog.slice(-1500)}`);
console.log(`\n${results.length - failed} passed, ${failed} failed  (stand-in Google only; not evidence of a real Google client)`);
process.exit(failed ? 1 : 0);
