/* Local fictional native-client and file-Mock checks. Opens no production service or user browser profile. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { signatureBase } from "../netlify/lib/spill-service.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = process.env.SPILL_FORMS_EVIDENCE || path.resolve(ROOT, "../evidence");
fs.mkdirSync(OUT, { recursive: true });
const port = Number(process.env.SPILL_FORMS_PORT || 8987), origin = `http://127.0.0.1:${port}`;
const key = "own-forms-local", secret = crypto.randomBytes(32).toString("hex"), bootstrap = crypto.randomBytes(24).toString("hex");
const initialPassword = crypto.randomBytes(12).toString("hex"), password = crypto.randomBytes(12).toString("hex");
const A = "fictional.forms.alice@example.org", B = "fictional.forms.bob@example.org", R = "fictional.forms.root@example.org";
const log = fs.openSync(path.join(OUT, "native-server.log"), "w");
const server = spawn(process.execPath, ["ops/dev.mjs", "--no-build"], { cwd: ROOT,
  env: { ...process.env, PORT: String(port), BOOTSTRAP_SECRET: bootstrap,
    SPILL_SERVICE_KEYS: JSON.stringify({ [key]: { secret } }) }, stdio: ["ignore", log, log] });
let browser;
const findings = [];
function pass(name) { findings.push({ name, pass: true }); console.log(`ok ${name}`); }
async function rpc(action, body = {}, cookie = "") {
  const r = await fetch(`${origin}/api`, { method: "POST", headers: { "content-type": "text/plain", ...(cookie ? { cookie } : {}) }, body: JSON.stringify({ action, ...body }) });
  return { body: await r.json(), cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
}
async function signed(action, body = {}) {
  const raw = JSON.stringify({ action, ...body }), ts = String(Math.floor(Date.now() / 1000)), nonce = crypto.randomBytes(18).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(signatureBase(ts, nonce, "POST", "/api", raw)).digest("base64url");
  return (await fetch(`${origin}/api`, { method: "POST", headers: { "content-type": "text/plain", "x-spill-key-id": key,
    "x-spill-timestamp": ts, "x-spill-nonce": nonce, "x-spill-signature": sig }, body: raw })).json();
}
async function login(page, username, pw = password) {
  if (page.url().startsWith(origin)) await page.evaluate(() => { location.hash = "#/signin"; });
  else await page.goto(`${origin}/#/signin`);
  await page.locator("#in-user").fill(username); await page.locator("#in-pass").fill(pw);
  await page.locator("#btn-signin").click();
  await page.waitForFunction(() => !location.hash.includes("signin"));
  const skip = page.locator("#spot-skip"); if (await skip.isVisible()) await skip.click();
}
async function area(page) {
  await page.evaluate(() => { location.hash = "#/area/spill"; });
  await page.locator("#spill-hub-forms-data").waitFor();
}
async function shot(page, name, width) {
  await page.setViewportSize({ width, height: 1000 });
  await page.waitForFunction(() => !document.querySelector("#toast.show"));
  await page.screenshot({ path: path.join(OUT, `${name}-${width}.png`), fullPage: true });
  if (name === "member") await page.locator(".spill-hub-forms").screenshot({ path: path.join(OUT, `member-forms-${width}.png`) });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, `${name} overflows ${width}`);
}
try {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(origin)).ok) break; } catch {}
    if (i === 99) throw new Error("local server did not start");
    await new Promise((r) => setTimeout(r, 100));
  }
  let adminCookie;
  for (const [username, tier] of [[R, "super"], [A, "member"], [B, "member"]]) {
    const name = username === A ? "Alice Fictional" : username === B ? "Bob Fictional" : "Root Fictional";
    const r = username === R ? await rpc("bootstrap", { secret: bootstrap, username, password: initialPassword, name, tier, replace: true }) :
      await rpc("adminImportPeople", { csv: `Email,Name,Permission,Starting password\n${username},${name},${tier},${initialPassword}\n`, apply: true, only: [username] }, adminCookie);
    assert.equal(r.body.ok, true, JSON.stringify(r.body));
    const l = await rpc("login", { username, password: initialPassword }); assert.equal(l.body.ok, true);
    await rpc("acceptNotice", {}, l.cookie);
    const changed = await rpc("changePassword", { current: initialPassword, next: password }, l.cookie);
    assert.equal(changed.body.ok, true, JSON.stringify(changed.body));
    if (username === R) adminCookie = changed.cookie;
  }
  assert.equal((await rpc("adminSavePerson", { username: A, fields: { spillRole: "SPILL Membership Coordinator" } }, adminCookie)).body.ok, true);
  const who = (await signed("spillAccountFeed", { since: null, limit: 100 })).people.find((p) => p.email === A);
  assert.ok(who?.sub);
  const checkedAt = new Date().toISOString();
  const summary = { schema: 1, revision: "1", programYear: "2026-27", formsVersion: 1, accountVersion: who.updatedAt,
    checkedAt, access: "available", basis: "role", forms: [
      { key: "topic_form", title: "Coverage & Comfort: SPILL Topics", required: true, completed: false, completedAt: null, path: "/portal/#/myforms/topic_form" },
      { key: "resource_form", title: "Resource Experience", required: false, completed: true, completedAt: checkedAt, path: "/portal/#/myforms/resource_form" },
      { key: "onboarding_form", title: "Onboarding Agreement", required: true, completed: true, completedAt: checkedAt, path: "/portal/#/myforms/onboarding_form" }
    ] };
  assert.equal((await signed("spillReadinessUpdate", { updates: [{ sub: who.sub, status: "none", formsSummary: summary }] })).forms.applied, 1);
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  page.setDefaultTimeout(15000); page.setDefaultNavigationTimeout(30000);
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  let ownWire;
  page.on("request", (r) => { if (r.url().endsWith("/api") && r.postData()) { const p = JSON.parse(r.postData()); if (p.action === "spillOwnForms") ownWire = p; } });
  await login(page, A); await area(page);
  await page.locator(".spill-own-checklist li").first().waitFor();
  assert.equal(typeof ownWire.token, "string", "actual apiReal sends standard token field with the session cookie");
  assert.equal(await page.locator(".spill-own-checklist li").count(), 3);
  assert.match(await page.locator(".spill-own-checklist li").nth(1).innerText(), /Completed.*Optional/s);
  assert.equal(await page.locator("#btn-edit").isVisible(), false, "ordinary member has no floating edit control");
  pass("native apiReal renders own metadata for ordinary member including completed optional form");
  await shot(page, "member", 1280); await shot(page, "member", 320);
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => !!document.activeElement && document.activeElement !== document.body), true);
  pass("keyboard focus remains reachable at phone width");
  await page.setViewportSize({ width: 1280, height: 1000 });

  let hold = false, release, ready, oldMountMarker = false;
  console.log("begin held-response verification");
  await page.route("**/api", async (route) => {
    const p = route.request().postDataJSON();
    if (hold && p.action === "spillOwnForms") {
      hold = false; const response = await route.fetch();
      const body = await response.json();
      if (oldMountMarker && body.summary) body.summary.forms[0].title = "Held Old Checklist";
      release = () => route.fulfill({ response, json: body }); ready(); return;
    }
    return route.continue();
  });
  await page.evaluate(() => { location.hash = "#/home"; });
  console.log("requested Home before holding forms");
  await page.locator("#spill-hub-forms-data").waitFor({ state: "detached" });
  console.log("previous forms mount detached");
  const held = new Promise((r) => { ready = r; }); hold = true; await area(page);
  await Promise.race([held, new Promise((_, reject) => setTimeout(() => reject(new Error("Alice own-forms request was not held")), 30000))]);
  await page.evaluate(() => { location.hash = "#/account"; }); await page.locator("#btn-signout").click();
  await login(page, B); await area(page);
  await page.getByText("Your form status has not reached Connect yet.", { exact: false }).waitFor();
  await release(); await page.waitForTimeout(150);
  assert.equal(await page.locator(".spill-own-checklist").count(), 0);
  assert.equal(await page.locator(".spill-own-apply").count(), 1);
  pass("held Alice response cannot paint Bob's new mount or change his session");
  await shot(page, "applicant", 1280); await shot(page, "applicant", 320);

  await page.evaluate(() => { location.hash = "#/account"; }); await page.locator("#btn-signout").click();
  await login(page, A); await page.evaluate(() => { location.hash = "#/home"; });
  const sameHeld = new Promise((r) => { ready = r; }); hold = true; oldMountMarker = true;
  await area(page);
  await Promise.race([sameHeld, new Promise((_, reject) => setTimeout(() => reject(new Error("same-mount own-forms request was not held")), 30000))]);
  await page.evaluate(() => { location.hash = "#/home"; });
  await page.locator("#spill-hub-forms-data").waitFor({ state: "detached" });
  await area(page); await page.locator(".spill-own-checklist li").first().waitFor();
  await release(); await page.waitForTimeout(150);
  assert.equal(await page.getByText("Held Old Checklist", { exact: true }).count(), 0);
  pass("held same-account response cannot overwrite a new mount of the same route");

  await page.unroute("**/api");
  await page.route("**/api", async (route) => {
    const p = route.request().postDataJSON();
    if (p.action === "spillOwnForms") return route.fulfill({ json: { ok: true, state: "stale", summary: null } });
    return route.continue();
  });
  await page.evaluate(() => { location.hash = "#/home"; });
  await page.locator("#spill-hub-forms-data").waitFor({ state: "detached" }); await area(page);
  await page.getByText("Your form status needs an update.", { exact: false }).waitFor();
  await shot(page, "stale", 1280); await shot(page, "stale", 320);
  await page.unroute("**/api");
  await page.route("**/api", async (route) => {
    if (route.request().postDataJSON().action === "spillOwnForms") return route.fulfill({ json: { ok: true, state: "unlinked", summary: null } });
    return route.continue();
  });
  await page.evaluate(() => { location.hash = "#/home"; });
  await page.locator("#spill-hub-forms-data").waitFor({ state: "detached" }); await area(page);
  await page.getByText("Your SPILL account is not linked here.", { exact: false }).waitFor();
  await shot(page, "unlinked", 1280); await shot(page, "unlinked", 320);
  pass("stale and unlinked UI preserve honest open-SPILL and conditional application actions");
  assert.deepEqual(errors, []);

  const mock = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  mock.setDefaultTimeout(15000); mock.setDefaultNavigationTimeout(30000);
  await mock.goto(pathToFileURL(path.join(ROOT, "preview/Badger_Supports_Intranet_PREVIEW.html")).href);
  // The preview's public fictional login hint is the fixture source; do not duplicate its account here.
  const demoHint = await mock.locator('[data-edit="app:signin:director-wisc-edu-654321"]').innerText();
  const [mockUsername, mockPassword] = demoHint.trim().split(/\s*\/\s*/);
  assert.ok(mockUsername && mockPassword, "fictional preview login hint is complete");
  await mock.locator("#in-user").fill(mockUsername); await mock.locator("#in-pass").fill(mockPassword);
  await mock.locator("#btn-signin").click(); await mock.waitForFunction(() => !location.hash.includes("signin"));
  if (await mock.locator("#spot-skip").isVisible()) await mock.locator("#spot-skip").click();
  await mock.evaluate(({ summary: s, username: u }) => {
    const data = JSON.parse(localStorage.getItem("bsi_mock_v5"));
    data.users[u].updatedAt = s.accountVersion; data.spillOwnForms = { ["mock:" + u]: s };
    localStorage.setItem("bsi_mock_v5", JSON.stringify(data));
  }, { summary, username: mockUsername });
  await area(mock); await mock.locator(".spill-own-checklist li").first().waitFor();
  assert.match(await mock.locator(".spill-own-checklist li").nth(1).innerText(), /Completed.*Optional/s);
  await shot(mock, "mock-member", 1280); await shot(mock, "mock-member", 320);
  pass("file Mock has same own summary and optional-completed rendering as native client");
  await mock.setViewportSize({ width: 1280, height: 1000 });
  await mock.locator("#btn-edit").click();
  await mock.waitForFunction(() => document.body.classList.contains("el-editing"));
  assert.equal(await mock.locator('[data-edit="area:spill:formsTitle"]').count(), 1);
  assert.equal(await mock.locator('[data-edit="area:spill:formOptional"]').count(), 1);
  await mock.screenshot({ path: path.join(OUT, "privileged-edit-1280.png"), fullPage: true });
  pass("privileged edit mode reaches checklist labels separately from ordinary member view");
  console.log(`${findings.length} passed, 0 failed`);
} catch (e) {
  findings.push({ name: e.message, pass: false }); throw e;
} finally {
  fs.writeFileSync(path.join(OUT, "browser-results.json"), JSON.stringify(findings, null, 2));
  if (browser) await browser.close(); server.kill("SIGTERM"); fs.closeSync(log);
}
