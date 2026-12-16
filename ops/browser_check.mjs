/* The check that matters: drive the real page in a real browser and read what a person sees.
 *
 * Every other check in ops/ talks to the backend directly. This one loads the site's own HTML,
 * CSS and JavaScript, signs in through the form, and walks a few pages — because "Unknown
 * action" reached Nicholas as a message on screen, not as a failed assertion.
 *
 * Why the local server: Chromium cannot reach the internet from this sandbox, though Node can.
 * So the built site is served from 127.0.0.1 and every /api call the page makes is forwarded
 * to the live backend through Node, cookies and all. The page, the JavaScript and the backend
 * are all the real ones; only the hop between them is local.
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import url from "node:url";
import os from "node:os";
import { chromium } from "playwright";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
/* THE PAGES ARE SERVED FROM A SNAPSHOT OF public/, NOT FROM public/ ITSELF. Measured 4–5 October 2026: this Mac syncs
   Desktop and Documents to iCloud, so every build's delete-and-rewrite of public/ is followed by the sync working
   over it — a watcher counted 313 changes under public/ while this check was serving, and an empty `public/assets 2`
   conflict folder appeared beside `public/assets`. In full runs, which rebuild public/ three times, one font request
   answered 404 in three runs of four on unchanged code; alone it never did. The snapshot is taken once, here, from the
   build the rig has just made, into a folder nothing syncs, and compared file for file before it is used — so the
   check tests the built output, and nothing the sync is doing to it. */
const PUBLIC_SRC = path.join(ROOT, "public");
const listFiles = (dir, base = dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(f, base, out); else out.push(path.relative(base, f));
  }
  return out;
};
const snapshotPublic = () => {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const snap = fs.mkdtempSync(path.join(os.tmpdir(), "bsi-public-"));
    fs.cpSync(PUBLIC_SRC, snap, { recursive: true });
    const a = listFiles(PUBLIC_SRC).filter((f) => !/ \d+(\.|$|\/)/.test(f)).sort(), b = listFiles(snap).filter((f) => !/ \d+(\.|$|\/)/.test(f)).sort();
    if (a.length && JSON.stringify(a) === JSON.stringify(b)) return snap;
    fs.rmSync(snap, { recursive: true, force: true });
  }
  throw new Error("browser_check: public/ kept changing while it was copied — three snapshots disagreed with it");
};
const PUBLIC = snapshotPublic();
process.on("exit", () => { try { fs.rmSync(PUBLIC, { recursive: true, force: true }); } catch (e) {} });
const SHOTS = path.join(ROOT, "shots");
const LIVE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(LIVE, "re-seed the director account with `bootstrap … replace: true`, which deletes and recreates it, then drive a real signed-in browser session against the live site");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));

/* The local rig (ops/dev.mjs) uses its own key and its own demo password, so these can be
   overridden without editing the fixture the deployed site uses. */
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }
fs.mkdirSync(SHOTS, { recursive: true });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp", ".ico": "image/x-icon" };

const apiCalls = [];
let jar = "";

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://127.0.0.1");

  if (u.pathname === "/api") {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks).toString("utf8");
    const upstream = await fetch(`${LIVE}/api`, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
      body,
    });
    const text = await upstream.text();
    const setCookie = upstream.headers.get("set-cookie") || "";
    const m = /bsi_sess=([^;]*)/.exec(setCookie);
    if (m) jar = `bsi_sess=${m[1]}`;              // the session lives here, not in the browser
    try {
      const parsed = JSON.parse(text);
      apiCalls.push({ action: JSON.parse(body).action, ok: parsed.ok, error: parsed.error || "" });
    } catch { apiCalls.push({ action: "?", ok: false, error: `non-JSON (${upstream.status})` }); }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(text);
    return;
  }

  const rel = u.pathname === "/" ? "index.html" : u.pathname.slice(1);
  const file = path.join(PUBLIC, rel);
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end("not found"); return;
  }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
  res.end(fs.readFileSync(file));
});

await new Promise((r) => server.listen(8787, "127.0.0.1", r));
const SITE = "http://127.0.0.1:8787";

/* Put the build account back to its starting password, so this can be run repeatedly. */
{
  const seed = await fetch(`${LIVE}/api`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      action: "bootstrap", secret: fx.BOOTSTRAP_SECRET, username: "director@wisc.edu",
      password: fx.DEMO_PASSWORD, name: "Demo Director", tier: "super", replace: true,
    }),
  }).then((r) => r.json());
  if (!seed.ok) { console.log("could not re-seed the build account:", JSON.stringify(seed)); process.exit(1); }
}

const EXE = process.env.BSI_CHROMIUM
  || ["/opt/pw-browsers/chromium-1194/chrome-linux/chrome", "/opt/pw-browsers/chromium/chrome-linux/chrome"]
       .find((p) => fs.existsSync(p));
const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });

const consoleErrors = [];
const failedUrls = [];
page.on("requestfailed", (r) => failedUrls.push(`${r.url().slice(0, 90)} — ${r.failure()?.errorText || "?"}`));
page.on("response", (r) => { if (r.status() >= 400) failedUrls.push(`${r.url().slice(0, 90)} — HTTP ${r.status()}`); });
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 200)); });
page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${String(e.message).slice(0, 200)}`));

console.log(`\nBrowser check — the real page, against ${LIVE}\n${"=".repeat(64)}`);

await page.goto(SITE, { waitUntil: "networkidle" });
await page.screenshot({ path: path.join(SHOTS, "01-sign-in.png") });

await page.getByPlaceholder("you@wisc.edu").fill("director@wisc.edu");
await page.locator('input[type="password"]').first().fill(fx.DEMO_PASSWORD);
/* "Sign In", capital I. This asked for /^Sign in$/ and the locator never resolved, so the
   script died here with an uncaught TimeoutError — before one page had loaded — and
   ops/check.mjs called that "clean" for as long as it has been wrong. */
await page.getByRole("button", { name: /^Sign ?In$/i }).click();
await page.waitForTimeout(6000);

/* THE BLOCKING NOTICE. An account that has not accepted the Privacy Notice and Terms is
   held on that screen and NO address renders behind it, so every assertion below would
   have been measuring the notice. Accepted the way a person accepts it. */
if (await page.getByRole("button", { name: /^I agree$/i }).count()) {
  await page.locator('input[type="checkbox"]').first().check();
  await page.getByRole("button", { name: /^I agree$/i }).click();
  await page.waitForTimeout(3000);
}

/* THE MUST-CHANGE-PASSWORD DIALOG. bootstrap seeds must_change, so a modal then sits over
   every screen and intercepts every click. Closed rather than answered: answering it
   would change the build account's password and make this run non-repeatable, which is
   the whole reason the account is re-seeded at the top of this file. */
await page.evaluate(() => {
  document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch (e) {} });
});
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(SHOTS, "02-home.png") });

const heading = ((await page.textContent("h1").catch(() => "")) || "").trim();
let seen = (await page.textContent("body").catch(() => "")) || "";

for (const [name, hash] of [["events", "#/events"], ["people", "#/people"], ["training", "#/training"],
                            ["admin", "#/admin"], ["import", "#/admin/import"], ["addperson", "#/admin/addperson"],
                            ["yearsetup", "#/admin/yearsetup"]]) {
  await page.goto(`${SITE}/${hash}`).catch(() => {});
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(SHOTS, `03-${name}.png`), fullPage: ["import","addperson","yearsetup"].includes(name) });
  seen += (await page.textContent("body").catch(() => "")) || "";
}

/* Actually run a dry run on the import screen — the screen is the deliverable, not the
   action behind it. A file with one good row, one refusal and one unknown column, so the
   screenshot shows all three shapes at once. */
await page.goto(`${SITE}/#/admin/import`).catch(() => {});
await page.waitForTimeout(2500);
await page.locator("#imp-text").fill(
  "Email,Name,Permission,Favourite biscuit\n" +
  "director@wisc.edu,Demo Director,super,Hobnob\n" +
  "not-an-address,Nobody,member,\n" +
  "someone-new@wisc.edu,Someone New,member,\n");
await page.locator("#imp-check").click();
await page.waitForTimeout(4000);
await page.screenshot({ path: path.join(SHOTS, "04-import-dry-run.png"), fullPage: true });
const dryRunText = (await page.textContent("#imp-out").catch(() => "")) || "";
seen += dryRunText;
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${SITE}/`).catch(() => {});
await page.waitForTimeout(2500);
await page.screenshot({ path: path.join(SHOTS, "04-mobile.png") });

/* AUDIT-1 — ONE SAVE WRITES TO ONE ACCOUNT. This page's own routing holds a reply until the address has moved on to
   another person; the late reply must paint nothing, bind nothing and save nothing for anyone but the person the
   address names. Each held case is run both ways round, and "only Bravo's row changed" is read back from the server,
   never from the screen. The two accounts are fictional and made here, under this run's own addresses. */
const heldResults = [];
const held = (ok, s) => heldResults.push([!!ok, s]);
try {
  await page.setViewportSize({ width: 1440, height: 950 });
  const RUN = Date.now().toString(36);
  const A = `alpha-${RUN}@example.org`, B = `bravo-${RUN}@example.org`;
  const NAME = { [A]: `Alpha Example ${RUN}`, [B]: `Bravo Example ${RUN}` };
  const REFUSAL = "Unable to Save. This form belongs to another person: reload the page and try again.";
  const call = (action, payload) => fetch(`${SITE}/api`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action, ...payload }),
  }).then((r) => r.json());
  const made = await call("adminImportPeople", { csv: `Email,Name,Permission\n${A},${NAME[A]},member\n${B},${NAME[B]},member\n`, apply: true });
  if (!made.ok) throw new Error(`the two fictional accounts were not made: ${made.error || "?"}`);
  /* A stored row with its keys sorted, so two reads compare field by field. */
  const canon = (v) => Array.isArray(v) ? v.map(canon)
    : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v;
  const rowOf = async (u) => { const r = await call("adminPerson", { username: u }); if (!r.ok) throw new Error(`adminPerson ${u}: ${r.error}`); return canon(r.person); };
  const rows = async () => ({ [A]: await rowOf(A), [B]: await rowOf(B) });
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  /* Alpha's row is as it was; Bravo's differs only in the title, which is what was typed. */
  const onlyB = (was, now, title) => same(now[A], was[A]) &&
    same(now[B], canon({ ...was[B], profile: { ...(was[B].profile || {}), internalTitle: title } }));
  const diffOf = (was, now) => [A, B].filter((u) => !same(was[u], now[u])).map((u) => u.split("-")[0]).join("+") || "none";

  /* Every /api request this page makes, and which account it names. */
  const bodyOf = (r) => { try { return JSON.parse(r.postData() || "{}"); } catch { return {}; } };
  const isApi = (r) => r.url() === `${SITE}/api`;
  const sent = [], out = new Set();
  page.on("request", (r) => { if (!isApi(r)) return; out.add(r); const b = bodyOf(r); sent.push([b.action, String(b.username || "").toLowerCase()]); });
  page.on("requestfinished", (r) => out.delete(r));
  page.on("requestfailed", (r) => out.delete(r));
  /* A reply named in HOLD is parked until release() lets it go on to the server. */
  const HOLD = new Set(), parked = new Map();
  const keyOf = (b) => b.action === "adminPerson" ? `adminPerson:${String(b.username || "").toLowerCase()}` : b.action === "directory" ? "directory" : "";
  await page.route("**/api", async (route) => {
    const k = keyOf(bodyOf(route.request()));
    if (k && HOLD.has(k)) { HOLD.delete(k); await new Promise((r) => parked.set(k, r)); }
    await route.continue().catch(() => {});
  });
  const release = (k) => { const r = parked.get(k); parked.delete(k); if (r) r(); };
  const waitParked = async (k) => { for (let i = 0; i < 200 && !parked.has(k); i++) await page.waitForTimeout(50); if (!parked.has(k)) throw new Error(`${k} was never asked for`); };
  const idle = async () => { for (let i = 0; i < 200 && out.size > parked.size; i++) await page.waitForTimeout(50); await page.waitForTimeout(400); };
  const nav = async (h) => { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(100); };
  const undialog = () => page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch (e) {} }));
  const adminAt = (u) => `#/admin/person/${encodeURIComponent(u)}`;
  const PENCIL = '#op-facts .ip[data-ip-field="internalTitle"] .ip-pencil';
  const drawn = (u) => page.waitForFunction(([n, sel]) => {
    const h = document.querySelector("#view .adm-header h1");
    return !!h && h.textContent.includes(n) && !!document.querySelector(sel);
  }, [NAME[u], PENCIL], { timeout: 10000 }).then(() => true, () => false);
  const adminSeen = () => page.evaluate(() => ({
    h1: ((document.querySelector("#view .adm-header h1") || {}).textContent || "").trim(),
    hash: decodeURIComponent(location.hash),
    details: document.querySelectorAll("#op-details").length,
    facts: document.querySelectorAll("#op-facts").length,
  }));
  const showsB = (s) => s.h1.includes(NAME[B]) && !s.h1.includes(NAME[A]) && s.hash === `#/admin/person/${B}` && s.details === 1 && s.facts === 1;
  /* The title pencil of the first details block on the page, opened the way a click opens it. */
  const openPencil = async () => {
    for (let i = 0; i < 20; i++) {
      await undialog();
      if (await page.evaluate((sel) => { const p = document.querySelector(sel); if (p) p.click(); return !!document.querySelector("#op-facts .ip-input"); }, PENCIL)) return true;
      await page.waitForTimeout(250);
    }
    return false;
  };
  /* Type into the open box and press its Save once; answer with the saves that went out. */
  const saveTitle = async (title) => {
    const mark = sent.length;
    await page.evaluate((t) => {
      const inp = document.querySelector("#op-facts .ip-input");
      if (!inp) return;
      inp.value = t; inp.dispatchEvent(new Event("input", { bubbles: true }));
      inp.closest(".ip").querySelector(".ip-save").click();
    }, title);
    await idle();
    return sent.slice(mark).filter(([a]) => a === "adminSavePerson").map(([, u]) => u.split("-")[0]);
  };
  const oneForB = (saves) => saves.length === 1 && saves[0] === "bravo";

  /* 1 · Bravo's reply first; Alpha's held until Bravo is open and its title pencil is open. */
  await nav("#/admin/people"); await idle(); await undialog();
  let was = await rows();
  HOLD.add(`adminPerson:${A}`);
  await nav(adminAt(A)); await waitParked(`adminPerson:${A}`);
  await nav(adminAt(B)); await drawn(B); await idle();
  const pen1 = await openPencil();
  release(`adminPerson:${A}`); await idle();
  const seen1 = await adminSeen();
  held(showsB(seen1), `AUDIT-1 Admin › person: Alpha's held reply lands while Bravo is open, and the page shows Bravo, the address names Bravo, one details block — ${JSON.stringify(seen1)}`);
  const t1 = `Title one ${RUN}`, s1 = await saveTitle(t1);
  let now = await rows();
  held(pen1 && oneForB(s1) && onlyB(was, now, t1),
    `AUDIT-1 Admin › person, Alpha's reply held until Bravo's title pencil is open: one Save sends one request, for Bravo, and only Bravo's stored row changes — pencil ${pen1}, sent ${JSON.stringify(s1)}, rows changed: ${diffOf(was, now)}`);

  /* 2 · The other way round: both held, Alpha's released first, then Bravo's. */
  await nav("#/admin/people"); await idle();
  was = await rows();
  HOLD.add(`adminPerson:${A}`); HOLD.add(`adminPerson:${B}`);
  await nav(adminAt(A)); await waitParked(`adminPerson:${A}`);
  await nav(adminAt(B)); await waitParked(`adminPerson:${B}`);
  release(`adminPerson:${A}`); await idle();
  release(`adminPerson:${B}`); await drawn(B); await idle();
  const seen2 = await adminSeen();
  const pen2 = await openPencil();
  const t2 = `Title two ${RUN}`, s2 = await saveTitle(t2);
  now = await rows();
  held(showsB(seen2) && pen2 && oneForB(s2) && onlyB(was, now, t2),
    `AUDIT-1 Admin › person, the replies released the other way round: the page shows Bravo, one Save sends one request, for Bravo, and only Bravo's stored row changes — ${JSON.stringify(seen2)}, pencil ${pen2}, sent ${JSON.stringify(s2)}, rows changed: ${diffOf(was, now)}`);

  /* 3 · The person page: A's directory reply held until B's page is drawn. */
  HOLD.add("directory");
  await nav(`#/person/${encodeURIComponent(A)}`); await waitParked("directory");
  await nav(`#/person/${encodeURIComponent(B)}`);
  await page.waitForFunction((n) => { const h = document.querySelector(".person-head h1"); return !!h && h.textContent.trim() === n; }, NAME[B], { timeout: 10000 }).catch(() => {});
  await idle();
  release("directory"); await idle(); await page.waitForTimeout(800);
  const seen3 = await page.evaluate(() => ({
    heads: [...document.querySelectorAll(".person-head h1")].map((h) => h.textContent.trim()),
    hash: decodeURIComponent(location.hash),
  }));
  held(seen3.heads.length === 1 && seen3.heads[0] === NAME[B] && seen3.hash === `#/person/${B}`,
    `AUDIT-1 person page: A's held reply lands while B is open, and the page shows B, the address names B, one person block — ${JSON.stringify(seen3)}`);

  /* 4 · People: a name typed while the directory is out filters the first list of cards drawn. */
  await nav("#/admin"); await idle();
  HOLD.add("directory");
  await nav("#/module/people"); await waitParked("directory");
  await page.evaluate(() => {
    window.__audit1First = null;
    const w = document.getElementById("dir-list");
    new MutationObserver(() => {
      const c = w.querySelectorAll("a.person .person-name");
      if (c.length && !window.__audit1First) window.__audit1First = [...c].map((x) => x.textContent.trim());
    }).observe(w, { childList: true, subtree: true });
  });
  await page.locator("#dir-q").pressSequentially(NAME[B]);
  release("directory"); await idle(); await page.waitForTimeout(800);
  const first = await page.evaluate(() => window.__audit1First);
  held(Array.isArray(first) && first.length === 1 && first[0].startsWith(NAME[B]),
    `AUDIT-1 People: a name typed into the search before the directory arrives filters the first list of cards to that person — ${JSON.stringify(first && first.slice(0, 4))}${first && first.length > 4 ? ` and ${first.length - 4} more` : ""}`);

  /* 5 · One person after another at an ordinary pace, two Saves in a row. */
  await nav(adminAt(A)); await drawn(A); await idle();
  await nav(adminAt(B)); await drawn(B); await idle();
  was = await rows();
  const pen5a = await openPencil(); const s5a = await saveTitle(`Title five ${RUN}`);
  await drawn(B); await idle();
  const pen5b = await openPencil(); const t5 = `Title six ${RUN}`, s5b = await saveTitle(t5);
  await drawn(B); await idle();
  const seen5 = await adminSeen();
  now = await rows();
  held(showsB(seen5) && pen5a && pen5b && oneForB(s5a) && oneForB(s5b) && onlyB(was, now, t5),
    `AUDIT-1 Admin › person, one person after another at an ordinary pace: one list, and one request per Save, for Bravo — ${JSON.stringify(seen5)}, sent ${JSON.stringify(s5a)} then ${JSON.stringify(s5b)}, rows changed: ${diffOf(was, now)}`);

  /* 6 · A form whose account is not the one the address names: the address moved without a redraw. */
  was = await rows();
  const pen6 = await openPencil();
  await page.evaluate((h) => history.replaceState(null, "", h), adminAt(A));
  const s6 = await saveTitle(`Title seven ${RUN}`);
  const msg6 = await page.evaluate(() => ((document.querySelector("#op-facts .ip-msg") || {}).textContent || "").trim());
  now = await rows();
  await page.evaluate((h) => history.replaceState(null, "", h), adminAt(B));
  held(pen6 && s6.length === 0 && msg6 === REFUSAL && same(was, now),
    `AUDIT-1 Admin › person: a form whose account does not match the address refuses to send and says so — sent ${JSON.stringify(s6)}, said ${JSON.stringify(msg6)}, rows changed: ${diffOf(was, now)}`);

  /* 7 · AUDIT-AFTER line 1: the page's other writes refuse the same way. Each is armed on Alpha's page, the
     address is moved to Bravo without a redraw (as in 6), and the confirm is pressed: nothing is sent for
     Alpha, the refusal is said, and neither stored row changes. */
  was = await rows();
  const moved = (h) => page.evaluate((x) => history.replaceState(null, "", x), h);
  const bodySays = () => page.evaluate((t) => (document.body.innerText || "").includes(t), REFUSAL);
  const sentAction = (mark, a) => sent.slice(mark).filter(([x]) => x === a);
  const atPart = async (u, partName, sel) => {
    await nav(`${adminAt(u)}/${partName}`); await idle();
    await page.waitForSelector(sel, { timeout: 10000 });
  };
  /* Reset Password */
  await atPart(A, "access", "#op-reset");
  await page.click("#op-reset");
  await page.waitForSelector('#op-confirm [data-go]', { timeout: 10000 });
  let mark = sent.length;
  await moved(`${adminAt(B)}/access`);
  await page.click('#op-confirm [data-go]'); await idle();
  held(sentAction(mark, "adminResetPassword").length === 0 && await bodySays(),
    `AUDIT-AFTER 1 Admin › person: Reset Password armed on Alpha, confirmed after the address moved to Bravo — nothing sent, the refusal said`);
  /* Suspend */
  await atPart(A, "access", "#op-active");
  await page.click("#op-active");
  await page.waitForSelector('#op-status-confirm [data-go]', { timeout: 10000 });
  mark = sent.length;
  await moved(`${adminAt(B)}/access`);
  await page.click('#op-status-confirm [data-go]'); await idle();
  held(sentAction(mark, "adminSetActive").length === 0 && await bodySays(),
    `AUDIT-AFTER 1 Admin › person: Suspend armed on Alpha, confirmed after the address moved — nothing sent, the refusal said`);
  /* Role */
  await atPart(A, "access", "#op-tier");
  await page.evaluate(() => { const s = document.querySelector("#op-tier"); s.value = "director"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await page.waitForSelector("#role-dlg", { timeout: 10000 });
  await page.waitForTimeout(600);
  mark = sent.length;
  await moved(`${adminAt(B)}/access`);
  await page.locator("#role-dlg").getByRole("button", { name: /Save Role Change/ }).click();
  await page.waitForTimeout(700);
  const roleSaid = await page.evaluate(() => ((document.querySelector("#role-dlg .form-error") || {}).textContent || "").trim());
  held(sentAction(mark, "adminSetTier").length === 0 && roleSaid === REFUSAL,
    `AUDIT-AFTER 1 Admin › person: the role change armed on Alpha, saved after the address moved — nothing sent, the dialog says ${JSON.stringify(roleSaid)}`);
  await undialog(); await page.waitForTimeout(300);
  /* Permissions */
  await atPart(A, "access", "#op-g-save");
  await page.locator(".op-g").first().click();
  mark = sent.length;
  await moved(`${adminAt(B)}/access`);
  await page.click("#op-g-save"); await idle();
  const permSaid = await page.evaluate(() => ((document.querySelector("#op-g-msg") || {}).textContent || "").trim());
  held(sentAction(mark, "adminSetGrants").length === 0 && permSaid === REFUSAL,
    `AUDIT-AFTER 1 Admin › person: permissions armed on Alpha, saved after the address moved — nothing sent, the line says ${JSON.stringify(permSaid)}`);
  /* Merge (its form sits inside a closed details element, so open it first) */
  await atPart(A, "signin", "#op-signin");
  await page.click(".op-merge summary");
  await page.waitForSelector("#al-merge", { state: "visible", timeout: 10000 });
  await page.fill("#al-merge", B);
  await page.click("#al-go");
  await page.waitForSelector("#al-yes", { timeout: 10000 });
  mark = sent.length;
  await moved(`${adminAt(B)}/signin`);
  await page.click("#al-yes"); await idle();
  held(sentAction(mark, "adminMergePeople").length === 0 && await bodySays(),
    `AUDIT-AFTER 1 Admin › person: a merge armed on Alpha, confirmed after the address moved — nothing sent, the refusal said`);
  now = await rows();
  held(same(was, now), `AUDIT-AFTER 1 Admin › person: after all five refusals, neither stored row changed — rows changed: ${diffOf(was, now)}`);

  await page.unroute("**/api");
} catch (e) {
  held(false, `the AUDIT-1 checks stopped: ${String(e && e.message || e).split("\n")[0].slice(0, 200)}`);
}

// AUDIT-10 BEGIN
/* AUDIT-10 — MY ACCOUNT SHOWS THE PROFILE THE SERVER HOLDS NOW. A fictional member signs in on a page of their own and
   stays signed in throughout; a director changes their role level and internal title in Admin; the member's next open of
   My Account shows the stored values in the heading and in Employment Details, and what was painted from the copy taken
   at sign-in is replaced on the screen, not merely joined. No action writes an older `title` key into a stored profile,
   so that field is put where the page reads it: the copy of the profile the page keeps. The proxy holds the member's
   session from their sign-in on; the director's travels with the director's own requests. Tallied with AUDIT-1's lines. */
const DIRJAR10 = jar;
let mp10 = null;
try {
  const RUN = Date.now().toString(36);
  const C = `charlie-${RUN}@example.org`, NAME_C = `Charlie Example ${RUN}`, PW_C = `Cx-${globalThis.crypto.randomUUID()}`;
  const OLD = `Older Title ${RUN}`, T0 = `Staff Writer ${RUN}`, T1 = `Senior Writer ${RUN}`, T2 = `Lead Writer ${RUN}`;
  const L0 = "Volunteer", L1 = "Coordinator", KT = "Internal title", KL = "Role level";
  /* The director's requests carry the director's session straight to the backend, so the member's page, whose
     requests the proxy answers under the member's session, is never answered as anybody else. */
  const call = (action, payload) => fetch(`${LIVE}/api`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", cookie: DIRJAR10 }, body: JSON.stringify({ action, ...payload }),
  }).then((r) => r.json());
  /* The Admin save, then the stored row it left, read back rather than taken from the reply. */
  const asDirector = async (fields) => {
    const saved = await call("adminSavePerson", { username: C, fields });
    const row = await call("adminPerson", { username: C });
    const stored = (row.person && row.person.profile) || {};
    if (!saved.ok || Object.keys(fields).some((k) => stored[k] !== fields[k])) {
      throw new Error(`the director's save did not land: ${saved.error || JSON.stringify(stored).slice(0, 120)}`);
    }
  };
  const made = await call("adminImportPeople", { apply: true,
    csv: `Email,Name,Permission,Starting password,${KT},${KL}\n${C},${NAME_C},member,${PW_C},${T0},${L0}\n` });
  if (!made.ok) throw new Error(`the fictional member was not made: ${made.error || "?"}`);
  await page.goto("about:blank").catch(() => {});

  const mp = mp10 = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const mpErrors = [], mpSent = [];
  const bodyOf = (r) => { try { return JSON.parse(r.postData() || "{}"); } catch { return {}; } };
  mp.on("pageerror", (e) => mpErrors.push(String(e.message).slice(0, 160)));
  mp.on("request", (r) => { if (r.url() === `${SITE}/api`) mpSent.push(bodyOf(r).action || "?"); });
  /* `me` is parked while holdMe is set, until letMe() lets it go on to the server. */
  let holdMe = false, parkedMe = null;
  await mp.route("**/api", async (route) => {
    if (holdMe && bodyOf(route.request()).action === "me") { holdMe = false; await new Promise((r) => { parkedMe = r; }); }
    await route.continue().catch(() => {});
  });
  const letMe = () => { const r = parkedMe; parkedMe = null; holdMe = false; if (r) r(); };
  const meParked = async () => { for (let i = 0; i < 100 && !parkedMe; i++) await mp.waitForTimeout(50); return !!parkedMe; };
  const settle = () => mp.waitForTimeout(1200);
  const undialog = () => mp.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch (e) {} }));
  const go = async (h) => { await mp.evaluate((x) => { location.hash = x; }, h); };
  const openAcct = async () => { await go("#/account"); await mp.waitForSelector("#acct-you", { timeout: 10000 }).catch(() => {}); await undialog(); };
  /* What My Account shows: the heading's title, the Employment Details rows by label, and the first card's text. */
  const acct = () => mp.evaluate((who) => {
    const cards = document.querySelectorAll("#acct-you");
    const lines = [...document.querySelectorAll("#acct-you .person-head p.muted")].map((p) => p.textContent.trim()).filter((t) => !t.includes(who));
    const work = {};
    document.querySelectorAll("#acct-you details.acct-work .acct-f").forEach((f) => {
      work[((f.querySelector(".acct-k") || {}).textContent || "").trim()] = ((f.querySelector(".acct-v") || {}).textContent || "").trim();
    });
    return { cards: cards.length, hash: location.hash, title: (lines[0] || "").split(" · ")[0], work, text: cards.length ? cards[0].textContent : "" };
  }, C);
  const signedInAs = () => mp.evaluate(() => {
    try { return JSON.parse(sessionStorage.getItem("bsi_session") || localStorage.getItem("bsi_session")).user.username; } catch (e) { return ""; }
  });

  /* The member signs in once, through the form, and agrees to the notice the way a person does. */
  jar = "";
  await mp.goto(SITE, { waitUntil: "networkidle" });
  await mp.getByPlaceholder("you@wisc.edu").fill(C);
  await mp.locator('input[type="password"]').first().fill(PW_C);
  await mp.getByRole("button", { name: /^Sign ?In$/i }).click();
  await mp.locator('#acct-you, button:text-matches("^I agree$", "i")').first().waitFor({ timeout: 15000 }).catch(() => {});
  if (await mp.getByRole("button", { name: /^I agree$/i }).count()) {
    await mp.locator('input[type="checkbox"]').first().check();
    await mp.getByRole("button", { name: /^I agree$/i }).click();
  }
  await openAcct();
  const CJAR = jar;
  if (!CJAR || CJAR === DIRJAR10 || (await signedInAs()) !== C) throw new Error("the member's sign-in did not open a session of its own");

  /* 1 · An older `title` in the copy the page reads, the saved internal title on the server. Reloaded, so the page paints
     from that copy; the refresh is held so the first paint is read before anything can replace it. */
  await mp.evaluate((old) => {
    const st = sessionStorage.getItem("bsi_session") ? sessionStorage : localStorage;
    const s = JSON.parse(st.getItem("bsi_session"));
    s.user.profile = { ...(s.user.profile || {}), title: old };
    st.setItem("bsi_session", JSON.stringify(s));
  }, OLD);
  holdMe = true;
  await mp.reload({ waitUntil: "domcontentloaded" });
  await mp.waitForSelector("#acct-you", { timeout: 15000 }).catch(() => {});
  await undialog();
  const asked1 = await meParked();
  const first1 = await acct();
  letMe(); await settle();
  const then1 = await acct();
  held(first1.title === T0 && then1.title === T0 && !first1.text.includes(OLD) && !then1.text.includes(OLD),
    `AUDIT-10 My Account: the heading shows the saved internal title, never an older title field in the copy the page holds — first paint ${JSON.stringify(first1.title)}, after the refresh ${JSON.stringify(then1.title)}, refresh asked: ${asked1}`);

  /* 2 · While the member is on Home, a director changes the role level and the title in Admin. */
  await go("#/home"); await settle();
  await asDirector({ roleLevel: L1, internalTitle: T1 });

  /* 3 · The member's next open of My Account, with the refresh held so what is painted from the old copy can be read. */
  const mark = mpSent.length;
  holdMe = true;
  await openAcct();
  const asked3 = await meParked();
  const before3 = await acct();
  letMe();
  await mp.waitForFunction(([k, v]) => [...document.querySelectorAll("#acct-you details.acct-work .acct-f")]
    .some((f) => ((f.querySelector(".acct-k") || {}).textContent || "").trim() === k && ((f.querySelector(".acct-v") || {}).textContent || "").trim() === v),
    [KL, L1], { timeout: 8000 }).catch(() => {});
  await settle();
  const after3 = await acct();
  const who3 = await signedInAs();
  const again = mpSent.slice(mark).filter((a) => a === "login" || a === "resume" || a === "logout").length;
  held(before3.work[KL] === L0 && after3.work[KL] === L1 && !Object.values(after3.work).includes(L0) &&
       after3.cards === 1 && after3.hash === "#/account" && who3 === C && jar === CJAR && again === 0,
    `AUDIT-10 My Account: after a director changes the role level in Admin, the member's next open shows the new value without signing out, and the value painted from the old copy is replaced — painted ${JSON.stringify(before3.work[KL])}, then ${JSON.stringify(after3.work[KL])}, cards ${after3.cards}, still signed in as the member: ${who3 === C && jar === CJAR}, sign-in requests ${again}, refresh asked: ${asked3}`);
  held(first1.work[KT] === T0 && first1.title === first1.work[KT] && then1.title === then1.work[KT] &&
       before3.title === T0 && after3.title === T1 && after3.work[KT] === T1 && !after3.text.includes(T0),
    `AUDIT-10 My Account: Employment Details and the heading show the same title, and a title changed in Admin replaces the one painted before — first ${JSON.stringify([first1.title, first1.work[KT]])}, painted ${JSON.stringify([before3.title, before3.work[KT]])}, then ${JSON.stringify([after3.title, after3.work[KT]])}`);

  /* 4 · A reply carrying a change that lands after the member has gone to Home draws nothing there. */
  await asDirector({ internalTitle: T2 });
  await go("#/home"); await settle();
  holdMe = true;
  await openAcct();
  const asked4 = await meParked();
  await go("#/home");
  await mp.waitForFunction(() => !document.querySelector("#acct-you"), null, { timeout: 8000 }).catch(() => {});
  letMe(); await settle();
  const seen4 = await mp.evaluate(() => ({ hash: location.hash, cards: document.querySelectorAll("#acct-you").length }));
  held(seen4.hash === "#/home" && seen4.cards === 0,
    `AUDIT-10 My Account: a reply that lands after the member has gone to Home draws nothing there — ${JSON.stringify(seen4)}, refresh asked: ${asked4}`);

  /* 5 · An unchanged profile does not draw the page again: a password half typed before the reply survives it. */
  holdMe = true;
  await openAcct();
  const asked5 = await meParked();
  await mp.evaluate(() => { const f = document.getElementById("p-cur"); if (f) f.value = "half typed"; });
  letMe(); await settle();
  const seen5 = await mp.evaluate(() => ({ kept: (document.getElementById("p-cur") || {}).value || "", cards: document.querySelectorAll("#acct-you").length }));
  held(seen5.kept === "half typed" && seen5.cards === 1,
    `AUDIT-10 My Account: a reply that changes nothing draws nothing, and a password half typed before it is kept — ${JSON.stringify(seen5)}, refresh asked: ${asked5}`);
  held(mpErrors.length === 0, `AUDIT-10 My Account: the member's page threw no script error — ${mpErrors.slice(0, 3).join(" | ") || "none"}`);
} catch (e) {
  held(false, `the AUDIT-10 checks stopped: ${String(e && e.message || e).split("\n")[0].slice(0, 200)}`);
} finally {
  if (mp10) await mp10.close().catch(() => {});
  jar = DIRJAR10;
}
// AUDIT-10 END

// SESSION3-PROOFS BEGIN
/* AUDIT-11, AUDIT-13 AND AUDIT-15 IN A REAL BROWSER. Each is read back from the server, never from the screen alone, and
   every account it makes is fictional and named for this run. The director's requests carry the director's session
   straight to the backend; the proxy's session is the director's too, except where AUDIT-15's last case signs a second
   super admin in on a page of their own, and it is put back after. Tallied under its own heading. */
const s3Results = [];
const s3 = (ok, s) => s3Results.push([!!ok, s]);
const DIRJAR3 = jar;
const s3Errors = [];
const s3OnError = (e) => s3Errors.push(String(e.message).slice(0, 160));
const s3Extra = [];
page.on("pageerror", s3OnError);
try {
  const RUN = Date.now().toString(36);
  const call = (action, payload, cookie = DIRJAR3) => fetch(`${LIVE}/api`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(cookie ? { cookie } : {}) }, body: JSON.stringify({ action, ...payload }),
  }).then(async (r) => { const m = /bsi_sess=([^;]*)/.exec(r.headers.get("set-cookie") || ""); const j = await r.json(); if (m) j.__cookie = `bsi_sess=${m[1]}`; return j; });
  const csvCell = (c) => /[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c;
  const importPerson = async (username, name, tier, password, area = "") => {
    const r = await call("adminImportPeople", { apply: true, only: [username],
      csv: "Email,Name,Permission,Starting password,SPILL role,Directorate\n" + [username, name, tier, password, "", area].map(csvCell).join(",") + "\n" });
    if (!r.ok) throw new Error(`${username} was not made: ${r.error || "?"}`);
  };
  const go = async (pg, h, ms = 900) => { await pg.evaluate((x) => { location.hash = x; }, h); await pg.waitForTimeout(ms); };
  const undialog = (pg) => pg.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch (e) {} }));
  const fresh = async (h, close = true) => { await page.goto("about:blank"); await page.goto(`${SITE}/${h}`, { waitUntil: "networkidle" }); await page.waitForTimeout(800); if (close) await undialog(page); };
  /* Where a page is, for a failure line: its address, its open dialogs and the start of what it shows. */
  const where = (pg) => pg.evaluate(() => `${location.hash} · dialogs ${[...document.querySelectorAll("dialog[open]")].map((d) => d.id || "?").join(",") || "none"} · ${((document.querySelector("#view") || {}).innerText || "").replace(/\s+/g, " ").slice(0, 90)}`).catch(() => "page closed");
  let at = page;
  /* A page in a browser context of its own, signed in through the form, so it boots with nothing cached. The proxy then
     carries that sign-in's session until `finally` puts the director's back. */
  const signedIn = async (vp, user, pw) => {
    const pg = await (await browser.newContext({ viewport: vp })).newPage(); s3Extra.push(pg);
    pg.on("pageerror", s3OnError);
    await pg.goto(SITE, { waitUntil: "networkidle" });
    await pg.getByPlaceholder("you@wisc.edu").fill(user);
    await pg.locator('input[type="password"]').first().fill(pw);
    await pg.getByRole("button", { name: /^Sign ?In$/i }).click();
    await pg.waitForTimeout(2500);
    if (await pg.getByRole("button", { name: /^I agree$/i }).count()) {
      await pg.locator('input[type="checkbox"]').first().check();
      await pg.getByRole("button", { name: /^I agree$/i }).click(); await pg.waitForTimeout(1200);
    }
    await undialog(pg);
    return pg;
  };
  /* A narrow page of its own, signed in as the director. */
  const besidePage = (w, h) => signedIn({ width: w, height: h }, "director@wisc.edu", fx.DEMO_PASSWORD);
  await page.setViewportSize({ width: 1280, height: 900 });

  /* AUDIT-11 · Contacts follow a person change without a reload. The two accounts exist before the page boots, so the
     copy it reads at boot names Alpha; the handoff is then made on the person pages, and nothing reloads after it. */
  try {
    const A = `alpha11-${RUN}@example.org`, B = `bravo11-${RUN}@example.org`;
    await importPerson(A, `Alpha Eleven ${RUN}`, "member", `Ax-${globalThis.crypto.randomUUID()}`, "business");
    await importPerson(B, `Bravo Eleven ${RUN}`, "member", `Bx-${globalThis.crypto.randomUUID()}`, "programs");
    await call("adminSavePerson", { username: A, fields: { internalTitle: "Financial Director", roleLevel: "Director", memberType: "Staff" } });
    await call("adminSavePerson", { username: B, fields: { internalTitle: "Programs Coordinator", memberType: "Staff" } });
    const pg = at = await signedIn({ width: 1280, height: 900 }, "director@wisc.edu", fx.DEMO_PASSWORD);
    await go(pg, "#/module/report");
    await pg.waitForSelector(".rc-person", { timeout: 10000 }).catch(() => {});
    const named = (cards, who) => cards.some((t) => t.includes(who));
    const card0 = await pg.locator(".rc-person").allTextContents();
    s3(named(card0, `Alpha Eleven ${RUN}`), `AUDIT-11 before the handoff, the report's contact card names Alpha — ${JSON.stringify(card0).slice(0, 200)}`);
    const setTitle = async (email, title) => {
      await go(pg, `#/person/${encodeURIComponent(email)}`);
      const row = pg.locator('.fact-list .ip[data-ip-field="internalTitle"]');
      await row.evaluate((e) => { const dd = e.closest("details"); if (dd) dd.open = true; });
      await row.hover();
      await row.locator(".ip-pencil").click();
      await pg.waitForTimeout(200);
      const sel = row.locator("select.ip-input");
      if (await sel.count()) {
        if (await sel.locator(`option[value="${title}"]`).count()) await sel.selectOption(title); else await sel.selectOption({ index: 0 });
        const txt = row.locator('input.ip-input, input[type="text"]');
        if (await txt.count()) await txt.first().fill(title);
      } else await row.locator("input.ip-input").first().fill(title);
      await row.locator('button:has-text("Save")').first().click();
      await pg.waitForTimeout(900);
    };
    await setTitle(A, "Programs Coordinator");
    await setTitle(B, "Financial Director");
    const dir = await call("directory", {});
    const titleOf = (e) => ((dir.people || []).find((p) => p.email === e) || {}).title;
    s3(titleOf(B) === "Financial Director" && titleOf(A) === "Programs Coordinator",
      `AUDIT-11 the handoff made on the person pages is what the server stores — ${JSON.stringify([titleOf(A), titleOf(B)])}`);
    await go(pg, "#/module/people");
    const bravoCard = (await pg.locator(`a.person-link[href$="${B}"]`).first().textContent().catch(() => "")) || "";
    s3(/Financial Director/.test(bravoCard), `AUDIT-11 the People card says Bravo holds it, with no reload — ${JSON.stringify(bravoCard.slice(0, 120))}`);
    await go(pg, "#/module/report");
    const card1 = await pg.locator(".rc-person").allTextContents();
    s3(named(card1, `Bravo Eleven ${RUN}`) && !named(card1, `Alpha Eleven ${RUN}`),
      `AUDIT-11 a report's contact card names Bravo, with no reload — ${JSON.stringify(card1).slice(0, 200)}`);
    /* A training contact token resolves through the same copy: the payroll compliance training names its contact. */
    await go(pg, "#/module/compliance/payroll");
    let vars = [];
    for (let i = 0; i < 10 && !vars.length; i++) {
      await pg.waitForTimeout(500);
      vars = await pg.evaluate(() => [...document.querySelectorAll("[data-edit-vars]")].map((e) => e.getAttribute("data-edit-vars")).filter((v) => /c3/.test(v)));
      if (vars.length) break;
      const next = pg.locator("#view button:visible, #view a.btn:visible").filter({ hasText: /^(Next|Continue)/ }).first();
      if (await next.count()) await next.click().catch(() => {}); else break;
    }
    s3(vars.some((v) => v.includes(`Bravo Eleven ${RUN}`)) && !vars.some((v) => v.includes(`Alpha Eleven ${RUN}`)),
      `AUDIT-11 a training contact token names Bravo, with no reload — ${JSON.stringify(vars).slice(0, 200)}`);
  } catch (e) { s3(false, `the AUDIT-11 checks stopped: ${String(e && e.message || e).split("\n")[0].slice(0, 200)}`); }

  /* AUDIT-13 · Edit One Resource edits every field a person maintains, and each one clears. Read back through the
     resources download, which reports what is stored, merged over the shipped file. */
  /* This item runs on a page of its own, signed in when it starts, so nothing an earlier section's page read can answer it. */
  try {
    let page = at = await signedIn({ width: 1280, height: 900 }, "director@wisc.edu", fx.DEMO_PASSWORD);
    const fresh = async (h, close = true) => { await page.goto("about:blank"); await page.goto(`${SITE}/${h}`, { waitUntil: "networkidle" }); await page.waitForTimeout(800); if (close) await undialog(page); };
    const ID = "mental-health-services";
    const fileDoc = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/resources.json"), "utf8"));
    const parseCsvLine = (l) => { const o = []; let c = "", q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"' && l[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; } else if (ch === '"') q = true; else if (ch === ",") { o.push(c); c = ""; } else c += ch; } o.push(c); return o; };
    /* Before the first save the server holds no copy and is given the shipped file to read from; after it, its own. */
    const stored = async (base = false) => {
      const r = await call("adminResourcesCsv", base ? { current: fileDoc } : {});
      if (!r.ok || !r.csv) throw new Error(`adminResourcesCsv: ${r.error || "no csv"}`);
      const lines = r.csv.split(/\r?\n/); const head = parseCsvLine(lines[0]);
      const row = lines.slice(1).map(parseCsvLine).find((x) => x[0] === ID);
      return Object.fromEntries(head.map((h, i) => [h, row[i]]));
    };
    /* Edit One Resource is a pop-up over the list: Done keeps its edits in the list, and Save the list stores them. */
    const body = { locator: (sel) => page.locator(`dialog[open]:has([data-rsx="${ID}"])`).locator(sel), evaluate: (fn) => page.locator(`dialog[open]:has([data-rsx="${ID}"])`).evaluate(fn) };
    const open = async () => { await fresh(`#/admin/resources/edit/${ID}`, false); await page.waitForSelector(`dialog[open] [data-rsx="${ID}"] [data-f="name"]`, { timeout: 20000 }); await page.waitForTimeout(700); };
    const save = async () => {
      const done = page.locator("dialog[open]").getByRole("button", { name: /^Done$/ });
      if (await done.count()) { await done.first().click(); await page.waitForTimeout(300); }
      await page.locator("#rsx-save").click();
      await page.waitForFunction(() => /Saved|Unable|Finish/.test((document.getElementById("rsx-save-msg") || {}).textContent || ""), null, { timeout: 8000 }).catch(() => {});
      saidOnSave = ((await page.locator("#rsx-save-msg").textContent().catch(() => "")) || "").trim();
    };
    let saidOnSave = "", lastEdits = "";
    page.on("request", (q) => { if (q.url() === `${SITE}/api`) { try { const b = JSON.parse(q.postData() || "{}"); if (b.action === "adminSaveResources") lastEdits = JSON.stringify(b.edits || {}); } catch (e) {} } });
    await open();
    const before = await stored(true);
    await body.locator("[data-rsx-find]").fill("limits"); await page.waitForTimeout(150);
    const dims = await body.evaluate((b) => ({ limits: b.querySelector('[data-f="limits"]').closest("label").classList.contains("frow-dim"), hours: b.querySelector('[data-f="hours"]').closest("label").classList.contains("frow-dim") }));
    s3(!dims.limits && dims.hours, `AUDIT-13 the find box dims every field that does not match, and leaves the one that does — ${JSON.stringify(dims)}`);
    await body.locator("[data-rsx-find]").fill("");
    await save();
    const same = await stored();
    s3(JSON.stringify(same) === JSON.stringify(before), `AUDIT-13 a save with nothing edited changes no stored value — ${Object.keys(before).filter((k) => before[k] !== same[k]).join(", ") || "none changed"}`);
    const texts = { aka: "Fictional Other Name", best: "Fictional recommended sentence", limits: "Fictional limits sentence", step: "Fictional first step",
      long: "Fictional longer description", eligibility: "Fictional eligibility", hours: "Fictional hours", where: "Fictional room", phone: "608-555-0100",
      email: "fictional@example.org", text: "Text 000", book: "https://example.org/book", actLabel: "Fictional Button", actUrl: "https://example.org/go",
      costNote: "Fictional cost note", languages: "Fictional language", accessibility: "Fictional access note", topic: "fictional", access: "one_way; two_way" };
    await open();
    for (const [f, v] of Object.entries(texts)) await body.locator(`[data-f="${f}"]`).fill(v);
    await body.locator('[data-f="afterHours"][value="yes"]').check();
    await body.locator('[data-f="actChan"]').selectOption("call");
    await body.locator('[data-f="campus"][value="national"]').check();
    await body.locator('[data-f="cost"]').selectOption("paid");
    await body.locator('[data-f="rank"]').fill("42");
    await body.locator('[data-f="verified"]').fill("2026-11-02");
    await body.locator('[data-fflag="dep"]').check();
    await save();
    const s1 = await stored();
    const wrong1 = Object.keys(texts).filter((f) => (f === "access" ? s1[f] !== "one_way;two_way" : s1[f] !== texts[f]));
    s3(!wrong1.length && s1.afterHours === "yes" && s1.actChan === "call" && s1.campus === "national" && s1.cost === "paid" && s1.rank === "42" && s1.verified === "2026-11-02" && s1.dep === "yes",
      `AUDIT-13 each edited field is stored — said ${JSON.stringify(saidOnSave)}; ${wrong1.length ? JSON.stringify(Object.fromEntries(wrong1.map((f) => [f, s1[f]]))) : "all"}`);
    await open();
    s3((await body.locator('[data-f="limits"]').inputValue()) === texts.limits, "AUDIT-13 a fresh page shows what was saved");
    /* What the next reader sees: each read is a page that signs in when it reads. */
    /* The proxy holds one session for every page, so a reader's sign-in would answer the editing page too: each reader
       hands the editing page's session back when it closes. */
    const editorJar = jar;
    const reader = async (h) => {
      const pg = await signedIn({ width: 1280, height: 900 }, "director@wisc.edu", fx.DEMO_PASSWORD); await go(pg, h, 300);
      const close = pg.close.bind(pg); pg.close = async () => { await close(); jar = editorJar; };
      return pg;
    };
    const shown = (pg, t) => pg.waitForFunction((x) => ((document.querySelector("#view") || {}).textContent || "").includes(x), t, { timeout: 10000 }).then(() => true, () => false);
    const cp = at = await reader("#/resources/s/fictional%20recommended");
    s3(await shown(cp, "Fictional recommended sentence"), "AUDIT-13 Recommended For shows on the resource card");
    await cp.locator(`.rs-morebtn[data-more="${ID}"]`).click(); await cp.waitForTimeout(500);
    const openText = await cp.evaluate(() => document.body.textContent);
    await cp.close();
    s3(/Fictional limits sentence/.test(openText), "AUDIT-13 Limits shows on the resource card");
    await open();
    await body.locator('[data-fopt="evenings"]').setChecked(false);
    await body.locator('[data-fopt="weekends"]').setChecked(true);
    await save();
    const s2 = await stored();
    s3(/weekends/.test(s2.avail), `AUDIT-13 a facet changed in the editor is stored — ${JSON.stringify(s2.avail)}`);
    const count = async (tail) => { const pg = await reader(`#/resources/s/fictional%20recommended/${tail}`); await pg.waitForSelector("#view .rs-best", { timeout: 6000 }).catch(() => {}); await pg.waitForTimeout(500); const n = await pg.locator("#view .rs-best").count(); await pg.close(); return n; };
    const weekends = await count("f/when.weekends"), evenings = await count("f/when.evenings");
    s3(weekends === 1 && evenings === 0, `AUDIT-13 the changed facet changes what the filter shows: weekends finds it, evenings does not — ${JSON.stringify({ weekends, evenings })}`);
    /* The clearing is done in a sign-in of its own, as a director coming back to it later would. */
    {
      const fresh2 = await signedIn({ width: 1280, height: 900 }, "director@wisc.edu", fx.DEMO_PASSWORD);
      fresh2.on("request", (q) => { if (q.url() === `${SITE}/api`) { try { const b = JSON.parse(q.postData() || "{}"); if (b.action === "adminSaveResources") lastEdits = JSON.stringify(b.edits || {}); } catch (e) {} } });
      await page.close(); page = at = fresh2;
    }
    await open();
    for (const f of Object.keys(texts)) await body.locator(`[data-f="${f}"]`).fill("");
    await body.locator('[data-f="afterHours"][value=""]').check();
    await body.locator('[data-f="actChan"]').selectOption("");
    await body.locator('[data-f="rank"]').fill("");
    await body.locator('[data-fflag="dep"]').uncheck();
    await body.locator('[data-fopt="weekends"]').setChecked(false);
    await save();
    const s3row = await stored();
    const left = Object.keys(texts).filter((f) => s3row[f] !== "");
    s3(!left.length && s3row.afterHours === "" && s3row.actChan === "" && s3row.rank === "" && s3row.dep === "" && !/weekends/.test(s3row.avail),
      `AUDIT-13 each one clears, and stays cleared on a fresh read — said ${JSON.stringify(saidOnSave)}, sent ${lastEdits.slice(0, 300)}; ${left.length ? JSON.stringify(Object.fromEntries(left.map((f) => [f, s3row[f]]))) : "all cleared"}`);
    await fresh("#/resources/s/mental%20health%20services"); await page.waitForSelector(`[data-edit-res="${ID}"]`, { timeout: 10000 });
    await page.locator(`[data-edit-res="${ID}"]`).first().click(); await page.waitForSelector("#rf-edit-dlg [name=limits]", { timeout: 8000 });
    await page.locator("#rf-edit-dlg [name=limits]").fill("Fictional pop-up limits");
    await page.locator("#rf-edit-dlg").getByRole("button", { name: /Save Changes/ }).click(); await page.waitForTimeout(1500);
    const popLimits = (await stored()).limits;
    s3(popLimits === "Fictional pop-up limits", `AUDIT-13 Limits saves from the card's pop-up — ${JSON.stringify(popLimits)}`);
    await page.locator(`[data-edit-res="${ID}"]`).first().click(); await page.waitForSelector("#rf-edit-dlg .frow-more a", { timeout: 8000 });
    await page.locator("#rf-edit-dlg .frow-more a").click(); await page.waitForTimeout(1200);
    const hash13 = await page.evaluate(() => location.hash);
    s3(hash13 === `#/admin/resources/edit/${ID}` && (await page.locator("#rf-edit-dlg[open]").count()) === 0 && (await body.locator('[data-f="limits"]').inputValue()) === "Fictional pop-up limits",
      `AUDIT-13 the pop-up's Edit All Fields closes it and opens the resource's row — ${hash13}`);
    const nar = at = await besidePage(320, 800);
    await nar.goto(`${SITE}/#/admin/resources/edit/${ID}`, { waitUntil: "networkidle" });
    await nar.waitForSelector(`dialog[open] [data-rsx="${ID}"] [data-f="name"]`, { timeout: 20000 });
    const over13 = await nar.evaluate(() => { const d = document.querySelector("dialog[open]"); return Math.max(document.documentElement.scrollWidth - window.innerWidth, d ? d.scrollWidth - d.clientWidth : 0); });
    s3(over13 <= 0, `AUDIT-13 the form fits a 320 pixel screen — ${over13} px over`);
    await nar.screenshot({ path: path.join(SHOTS, "audit13-res-320.png") });
    await nar.close();
  } catch (e) { s3(false, `the AUDIT-13 checks stopped: ${String(e && e.message || e).split("\n")[0].slice(0, 200)} — at ${await where(at)}`); }

  /* AUDIT-15 · A promotion or demotion previews everything it changes and everything it keeps, writes nothing until each
     line has its own Keep or Remove, and the stored row then matches what the preview listed. */
  try {
    const D = `fifteen-${RUN}@example.org`;
    await importPerson(D, `Fifteen Example ${RUN}`, "director", `Dx-${globalThis.crypto.randomUUID()}`, "Programs");
    await call("adminSavePerson", { username: D, fields: { internalTitle: "Director of Programs", memberType: "Staff", roleLevel: "Director", spillRole: "SPILL Response Coordinator" } });
    await call("adminSetGrants", { username: D, grants: ["events", "applications"] });
    await call("adminSetPersonArea", { username: D, area: "programs" });
    await call("adminSetSpillAdmin", { username: D, spillAdmin: true });
    const stored = async (u = D) => { const r = await call("adminPerson", { username: u }); const p = (r.person && r.person.profile) || {};
      return { tier: r.person && r.person.tier, grants: r.grants || [], area: p.area || "", spill: p.spillRole || "", spillAdmin: p.spillAdmin === true }; };
    const access = async (u = D) => { at = page; await fresh(`#/admin/person/${encodeURIComponent(u)}/access`); await page.waitForSelector("#op-tier", { timeout: 15000 }); await page.waitForTimeout(300); };
    const lines = () => page.evaluate(() => [...document.querySelectorAll("#role-stays [data-role-stay]")].map((x) => x.getAttribute("data-role-stay")));
    const choose = async (pg, keep = {}) => { for (const it of await pg.evaluate(() => [...document.querySelectorAll("#role-stays [data-role-stay]")].map((x) => x.getAttribute("data-role-stay")))) await pg.locator(`[data-role-stay="${it}"] input[value="${keep[it] || "keep"}"]`).check(); };
    const pickTier = async (t) => { await page.selectOption("#op-tier", t); await page.waitForSelector("#role-dlg[open]", { timeout: 8000 }); };
    const saveRole = async (ms = 1500) => { await page.locator("#role-dlg").getByRole("button", { name: /Save Role Change/ }).click(); await page.waitForTimeout(ms); };
    await access();
    const before = await stored();
    await pickTier("member");
    const listing = await page.evaluate(() => ({
      changes: [...document.querySelectorAll("#role-changes li")].map((x) => x.textContent),
      stays: [...document.querySelectorAll("#role-stays [data-role-stay]")].map((x) => x.getAttribute("data-role-stay")),
      same: [...document.querySelectorAll("#role-same li")].map((x) => x.textContent.toLowerCase()),
    }));
    s3(listing.stays.includes("grant:events") && listing.stays.includes("area:programs") && listing.stays.includes("spillAdmin:spillAdmin") && listing.stays.some((x) => /^spill:/.test(x)),
      `AUDIT-15 demoting a Director lists the extra grant, the area, the SPILL role and SPILL Admin before saving — ${JSON.stringify(listing.stays)}`);
    s3(/Director to Member/.test(listing.changes[0] || "") && listing.changes.some((x) => /cannot hold it/.test(x)),
      `AUDIT-15 …and the role change itself, and the permission a Member cannot hold — ${JSON.stringify(listing.changes).slice(0, 200)}`);
    s3(["member", "internal", "role", "directorate", "status", "account"].every((w) => listing.same.some((x) => x.includes(w))),
      `AUDIT-15 …and what it does not change — ${JSON.stringify(listing.same).slice(0, 200)}`);
    s3(JSON.stringify(await stored()) === JSON.stringify(before), "AUDIT-15 nothing is written while the preview is open");
    await page.locator("#role-dlg").getByRole("button", { name: /^Cancel$/ }).click(); await page.waitForTimeout(400);
    s3(JSON.stringify(await stored()) === JSON.stringify(before) && (await page.inputValue("#op-tier")) === "director" && (await page.locator("#role-dlg").count()) === 0,
      "AUDIT-15 Cancel writes nothing, closes the preview and puts the control back");
    await pickTier("member");
    await saveRole(300);
    const unchosen = (await page.locator("#role-dlg .form-error").textContent().catch(() => "")) || "";
    s3(/Keep or Remove/.test(unchosen) && JSON.stringify(await stored()) === JSON.stringify(before),
      `AUDIT-15 Save with a line not chosen writes nothing and asks for Keep or Remove on each — ${JSON.stringify(unchosen)}`);
    await choose(page, { "grant:events": "remove", "spillAdmin:spillAdmin": "remove" });
    await saveRole(1800);
    const after = await stored();
    s3(after.tier === "member" && after.grants.length === 0 && after.area === "programs" && after.spill === before.spill && after.spillAdmin === false,
      `AUDIT-15 each line stays or goes as chosen, and the stored row matches the preview — ${JSON.stringify(after)}`);
    s3((await page.locator("#role-dlg").count()) === 0 && (await page.inputValue("#op-tier")) === "member", "AUDIT-15 the preview closes on a match, and the screen shows the new role");
    await pickTier("director");
    const up = await page.evaluate(() => ({ goes: document.querySelectorAll("#role-changes li").length, stays: document.querySelectorAll("#role-stays [data-role-stay]").length }));
    s3(up.goes === 1 && up.stays === 2, `AUDIT-15 a promotion lists what stays and takes nothing off — ${JSON.stringify(up)}`);
    await choose(page); await saveRole();
    s3((await stored()).tier === "director", "AUDIT-15 …and saves");
    await pickTier("member");
    await choose(page, { "area:programs": "remove", [`spill:${before.spill}`]: "remove" });
    await saveRole();
    const a3 = await stored();
    s3(a3.tier === "member" && a3.area === "" && a3.spill === "" && (await page.locator("#role-dlg").count()) === 0,
      `AUDIT-15 removing the area and the SPILL role takes each off through the action that owns it — ${JSON.stringify(a3)}`);
    /* The last Super Admin: the refusal stays in the preview, says why and changes nothing. */
    const supers = ((await call("adminRoster", {})).roster || []).filter((p) => p.tier === "super").length;
    if (supers === 1) {
      await access("director@wisc.edu");
      await pickTier("director"); await choose(page); await saveRole(1000);
      const refused = (await page.locator("#role-dlg .form-error").textContent().catch(() => "")) || "";
      s3(/Super Admin|last/i.test(refused) && (await stored("director@wisc.edu")).tier === "super",
        `AUDIT-15 refusing the last Super Admin stays in the preview, says why and changes nothing — ${JSON.stringify(refused)}`);
      await page.locator("#role-dlg").getByRole("button", { name: /^Cancel$/ }).click().catch(() => {}); await page.waitForTimeout(300);
    } else s3(false, `AUDIT-15 the last-Super-Admin case needs the build account to be the only super admin; this rig has ${supers}`);
    /* The record as stored when the role is chosen, not as the page was drawn. */
    await access();
    await call("adminSetGrants", { username: D, grants: ["links"] });
    await pickTier("director");
    const freshList = await lines();
    s3(freshList.includes("grant:links"), `AUDIT-15 the preview lists the record as stored now, not as the page was drawn — ${JSON.stringify(freshList)}`);
    /* Escape while the save is out: the control stays held, and the result still reaches the page. */
    await choose(page);
    await page.route("**/api", async (route) => { if ((route.request().postData() || "").includes("adminSetTier")) await new Promise((r) => setTimeout(r, 900)); await route.continue().catch(() => {}); });
    await page.locator("#role-dlg").getByRole("button", { name: /Save Role Change/ }).click();
    await page.keyboard.press("Escape"); await page.waitForTimeout(250);
    const midway = await page.locator("#op-tier").isDisabled();
    await page.waitForTimeout(1800);
    await page.unroute("**/api");
    const shown = await page.inputValue("#op-tier"), heldTier = (await stored()).tier;
    s3(midway && shown === "director" && heldTier === "director", `AUDIT-15 closing the preview while it saves keeps the control held, then shows the new role — ${JSON.stringify([midway, shown, heldTier])}`);
    await fresh(`#/admin/person/${encodeURIComponent(D)}`); await page.waitForSelector("#op-dir-line", { timeout: 15000 });
    s3(/does not change the Directorate Page/.test(await page.locator("#op-dir-line").textContent()), "AUDIT-15 the individual editor says a Directorate label does not change the assigned area");
    const nar = at = await besidePage(320, 800);
    await nar.goto(`${SITE}/#/admin/person/${encodeURIComponent(D)}/access`, { waitUntil: "networkidle" }); await undialog(nar);
    await nar.waitForSelector("#op-tier", { timeout: 15000 }); await nar.waitForTimeout(400);
    await nar.selectOption("#op-tier", "member"); await nar.waitForSelector("#role-dlg[open]", { timeout: 8000 }); await nar.waitForTimeout(300);
    const over15 = await nar.evaluate(() => { const b = document.querySelector("#role-dlg"); return Math.max(document.documentElement.scrollWidth - window.innerWidth, b.scrollWidth - b.clientWidth); });
    s3(over15 <= 0, `AUDIT-15 the preview fits a 320 pixel screen — ${over15} px over`);
    await nar.screenshot({ path: path.join(SHOTS, "audit15-role-320.png") });
    await nar.close();
    /* A super admin changing their own role: one write, and their page draws again as that role. The proxy carries the
       second account's session for this page only; the director's is put back in `finally`. */
    const S2 = `second15-${RUN}@example.org`, PW2 = `Sx-${globalThis.crypto.randomUUID()}`, PW2b = `${PW2}-next`;
    await importPerson(S2, `Second Example ${RUN}`, "super", PW2, "Programs");
    await call("adminSetGrants", { username: S2, grants: ["events"] });
    const in2 = await call("login", { username: S2, password: PW2 }, "");
    if (!in2.ok || !in2.__cookie) throw new Error(`the second super admin could not sign in: ${in2.error || "?"}`);
    const changed = await call("changePassword", { current: PW2, oldPassword: PW2, next: PW2b, newPassword: PW2b, password: PW2b }, in2.__cookie);
    if (!changed.ok) throw new Error(`the second super admin's password step: ${changed.error || "?"}`);
    const sec = at = await signedIn({ width: 1280, height: 900 }, S2, PW2b);
    await go(sec, `#/admin/person/${encodeURIComponent(S2)}/access`, 300);
    await sec.waitForSelector("#op-tier", { timeout: 15000 }); await sec.waitForTimeout(300);
    await sec.selectOption("#op-tier", "member"); await sec.waitForSelector("#role-dlg[open]", { timeout: 8000 });
    await choose(sec, { "grant:events": "remove" });
    await sec.locator("#role-dlg").getByRole("button", { name: /Save Role Change/ }).click();
    await sec.waitForTimeout(2500);
    const selfRow = await stored(S2);
    s3(selfRow.tier === "member" && selfRow.grants.length === 0 && (await sec.locator("#role-dlg").count()) === 0,
      `AUDIT-15 a super admin demoting themselves: the role and the removal both land, and the page draws again — ${JSON.stringify([selfRow.tier, selfRow.grants])}`);
    await sec.close();
  } catch (e) { s3(false, `the AUDIT-15 checks stopped: ${String(e && e.message || e).split("\n")[0].slice(0, 200)} — at ${await where(at)}`); }
  s3(s3Errors.length === 0, `AUDIT-11, 13 and 15: the director's page threw no script error — ${s3Errors.slice(0, 3).join(" | ") || "none"}`);
} catch (e) {
  s3(false, `the AUDIT-11, 13 and 15 checks stopped: ${String(e && e.message || e).split("\n")[0].slice(0, 200)}`);
} finally {
  page.off("pageerror", s3OnError);
  for (const p of s3Extra) { const c = p.context(); await p.close().catch(() => {}); if (c !== page.context()) await c.close().catch(() => {}); }
  jar = DIRJAR3;
  await page.unroute("**/api").catch(() => {});
  await page.setViewportSize({ width: 1440, height: 950 }).catch(() => {});
}
// SESSION3-PROOFS END

// SESSION3-13 BEGIN
/* SESSION3-AFTER line 13 — AN OPENED ANSWER KEEPS ITS UNSAVED FIELDS ACROSS A LETTER'S REDRAW. Confirm and Remove
   on a letter reload the opened answer; the owner, date, status and note typed but not yet saved must still be
   there afterwards. The fixtures are fictional, made here through the signed hand-over the website uses, and the
   link itself is read back from the server. Tallied under its own heading. */
const s13Results = [];
const s13 = (ok, s) => s13Results.push([!!ok, s]);
try {
  const RUN13 = Date.now().toString(36);
  const SA13 = `s13-sa-${RUN13}`, RL13 = `s13-rl-${RUN13}`;
  const crypto13 = await import("node:crypto");
  const { signatureBase } = await import(url.pathToFileURL(path.join(HERE, "../netlify/lib/spill-service.mjs")).href);
  const call13 = (action, payload, signed) => {
    const raw = JSON.stringify({ action, ...payload });
    const headers = { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) };
    if (signed) {
      const ts = String(Math.floor(Date.now() / 1000)), n = crypto13.randomBytes(16).toString("base64url");
      headers["x-public-key-id"] = fx.PUBLIC_SITE_SERVICE_KEY_ID;
      headers["x-public-timestamp"] = ts; headers["x-public-nonce"] = n;
      headers["x-public-signature"] = crypto13.createHmac("sha256", fx.PUBLIC_SITE_SERVICE_SECRET).update(signatureBase(ts, n, "POST", "/api", raw)).digest("base64url");
    }
    return fetch(`${LIVE}/api`, { method: "POST", headers, body: raw }).then((r) => r.json());
  };
  const staff13 = { ref: SA13, form: "staff-application", formTitle: "Staff application", version: 2, anonymous: false,
    columns: [{ id: "name", label: "Name" }, { id: "email", label: "Email" }],
    answers: { name: "Riley Example", email: "riley.example@example.org" }, files: [], receivedAt: "2026-11-10T10:00:00.000Z" };
  const letter13 = { ref: RL13, form: "recommendation-letter", formTitle: "Recommendation letter", version: 1, anonymous: false,
    columns: [{ id: "name", label: "Your name" }, { id: "applicant", label: "Applicant" }],
    answers: { name: "Avery Referee", applicant: "Riley Example" }, files: [], receivedAt: "2026-11-10T10:05:00.000Z" };
  if (!(await call13("publicFormIngest", staff13, true)).ok || !(await call13("publicFormIngest", letter13, true)).ok)
    throw new Error("the fictional application and letter were not handed over");
  const cyc13 = await call13("adminHiringCycles", {});
  const saved13 = await call13("adminSaveHiringCycle", { label: `Session13 Cycle ${RUN13}`, reason: "browser check fixture", expectedVersion: cyc13.version });
  if (!saved13.ok) throw new Error(`the cycle was not made: ${saved13.error || "?"}`);
  for (const ref of [SA13, RL13]) {
    const cur = await call13("adminPublicSubmission", { ref });
    const asg = await call13("adminAssignHiringCycle", { ref, cycleId: saved13.saved, reason: "browser check fixture", expectedUpdatedAt: cur.submission.updatedAt });
    if (!asg.ok) throw new Error(`${ref} was not assigned: ${asg.error || "?"}`);
  }
  const read4 = () => page.evaluate(() => {
    const keep = document.querySelector(".wfa-dlg .wfa-keep");
    if (!keep) return null;
    const sels = keep.querySelectorAll("select");
    const st = Array.from(sels).find((s) => Array.from(s.options).some((o) => o.value === "archived"));
    const own = Array.from(sels).find((s) => Array.from(s.options).some((o) => o.value.indexOf("@") !== -1));
    const note = keep.querySelector('input[type="text"]');
    const due = keep.querySelector('input[type="date"]');
    return { status: st && st.value, note: note && note.value, owner: own && own.value, due: due && due.value };
  });
  const edit4 = (vals) => page.evaluate((v) => {
    const keep = document.querySelector(".wfa-dlg .wfa-keep");
    const sels = keep.querySelectorAll("select");
    const fire = (el) => { el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
    const st = Array.from(sels).find((s) => Array.from(s.options).some((o) => o.value === "archived"));
    st.value = v.status; fire(st);
    const own = Array.from(sels).find((s) => Array.from(s.options).some((o) => o.value.indexOf("@") !== -1));
    own.value = v.owner; fire(own);
    const note = keep.querySelector('input[type="text"]');
    note.value = v.note; fire(note);
    const due = keep.querySelector('input[type="date"]');
    due.value = v.due; fire(due);
  }, vals);
  const want = { status: "seen", note: `Unsaved note ${RUN13}`, owner: "director@wisc.edu", due: "2027-01-15" };
  const same4 = (a, b) => !!a && a.status === b.status && a.note === b.note && a.owner === b.owner && a.due === b.due;
  await page.goto(`${SITE}/#/admin/hiring/staff-application`, { waitUntil: "networkidle" });
  await page.locator(`[data-wfa-ref="${SA13}"]`).first().waitFor({ timeout: 15000 });
  await page.locator(`[data-wfa-ref="${SA13}"]`).first().click();
  await page.locator(".wfa-dlg .wfa-keep").waitFor({ timeout: 15000 });
  await page.waitForTimeout(600);
  await edit4(want);
  s13(same4(await read4(), want), `SESSION3-13: the four fields hold what was typed before the letter is touched — ${JSON.stringify(await read4())}`);
  await page.locator('.wfa-dlg [data-sec="maybe"] button', { hasText: "Confirm" }).first().click();
  await page.waitForTimeout(3000);
  const linked = await call13("adminPublicSubmission", { ref: SA13 });
  s13(same4(await read4(), want) && (linked.letters || []).some((x) => x.ref === RL13),
    `SESSION3-13: Confirm redraws the pane and the unsaved owner, date, status and note are still there — ${JSON.stringify(await read4())}`);
  const want2 = { ...want, status: "done", note: `Second unsaved note ${RUN13}` };
  await edit4(want2);
  await page.locator('.wfa-dlg [data-sec="letters"] button', { hasText: "Remove" }).first().click();
  await page.waitForTimeout(3000);
  const unlinked = await call13("adminPublicSubmission", { ref: SA13 });
  s13(same4(await read4(), want2) && !(unlinked.letters || []).length,
    `SESSION3-13: Remove redraws the pane and the four unsaved fields are still there — ${JSON.stringify(await read4())}`);
  await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch (e) {} }));
} catch (e) {
  s13(false, `the SESSION3-13 checks stopped: ${String(e && e.message || e).split("\n")[0].slice(0, 200)}`);
}
// SESSION3-13 END

// MOCK-TWINS BEGIN
/* THE MOCK'S HALF, ON THE FOLDED PREVIEW. The role preview, My Account's Public Team Page card and Admin › Wall of
   Support each have a server half proved by the suites; these lines drive the Mock inside app.js the way the preview's
   reader meets it, signed in as the preview's demo director, and read what the Mock stored back out of its own store.
   A missing preview is a failure here, never a skip. */
const mockResults = [];
const mk = (ok, s) => mockResults.push([!!ok, s]);
let mockPage = null;
try {
  const PREVIEW_FILE = path.join(ROOT, "preview", "Badger_Supports_Intranet_PREVIEW.html");
  if (!fs.existsSync(PREVIEW_FILE)) throw new Error("preview/Badger_Supports_Intranet_PREVIEW.html is missing: fold it first (CLAUDE.md, Commands)");
  const STORE = "bsi_mock_v5";
  const mp = mockPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = []; mp.on("pageerror", (e) => errs.push(String(e.message).slice(0, 160)));
  await mp.goto(url.pathToFileURL(PREVIEW_FILE).href, { waitUntil: "load" });
  await mp.getByPlaceholder("you@wisc.edu").fill("director@wisc.edu");
  await mp.locator('input[type="password"]').first().fill("654321");
  await mp.getByRole("button", { name: /^Sign ?In$/i }).click();
  await mp.waitForTimeout(1200);
  if (await mp.getByRole("button", { name: /^I agree$/i }).count()) {
    await mp.locator('input[type="checkbox"]').first().check();
    await mp.getByRole("button", { name: /^I agree$/i }).click(); await mp.waitForTimeout(600);
  }
  const go = async (h, sel) => { await mp.evaluate((x) => { location.hash = x; }, h); await mp.waitForSelector(sel, { timeout: 10000 }); await mp.waitForTimeout(300); };
  const store = () => mp.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORE);
  const api = (action, body) => mp.evaluate(([a, b]) => window.BSI.host.api(a, b), [action, body]);

  /* AUDIT-15, the Mock: the same preview lines as the server, each kept or removed as chosen, and the SPILL role refused
     unless it is one of the roles, in one sentence whichever way it arrives. */
  try {
    const U = "demo@wisc.edu", SPILL = "SPILL Student Supporter";
    await mp.evaluate(([k, u, sp]) => { const s = JSON.parse(localStorage.getItem(k)); const r = s.users[u];
      r.tier = "director"; r.admin = true; r.profile.grants = ["events", "applications"]; r.profile.area = "programs"; r.profile.spillAdmin = true; r.profile.spillRole = sp;
      localStorage.setItem(k, JSON.stringify(s)); }, [STORE, U, SPILL]);
    await mp.reload({ waitUntil: "load" }); await mp.waitForTimeout(800);
    await go(`#/admin/person/${encodeURIComponent(U)}/access`, "#op-tier");
    await mp.selectOption("#op-tier", "member"); await mp.waitForSelector("#role-dlg[open]", { timeout: 6000 });
    const stays = await mp.evaluate(() => [...document.querySelectorAll("#role-stays [data-role-stay]")].map((x) => x.getAttribute("data-role-stay")));
    mk(["grant:events", "area:programs", "spillAdmin:spillAdmin", `spill:${SPILL}`].every((x) => stays.includes(x)),
      `AUDIT-15 Mock: demoting a Director lists the grant, the area, the SPILL role and SPILL Admin — ${JSON.stringify(stays)}`);
    for (const [k, v] of [["grant:events", "remove"], ["spillAdmin:spillAdmin", "remove"], ["area:programs", "keep"], [`spill:${SPILL}`, "keep"]]) await mp.locator(`[data-role-stay="${k}"] input[value="${v}"]`).check();
    for (const it of stays.filter((x) => !["grant:events", "spillAdmin:spillAdmin", "area:programs", `spill:${SPILL}`].includes(x))) await mp.locator(`[data-role-stay="${it}"] input[value="keep"]`).check();
    await mp.locator("#role-dlg").getByRole("button", { name: /Save Role Change/ }).click(); await mp.waitForTimeout(800);
    const r1 = (await store()).users[U];
    mk(r1.tier === "member" && (r1.profile.grants || []).length === 0 && r1.profile.area === "programs" && r1.profile.spillRole === SPILL && r1.profile.spillAdmin !== true && !(await mp.locator("#role-dlg").count()),
      `AUDIT-15 Mock: each line stays or goes as chosen, and the stored row matches — ${JSON.stringify([r1.tier, r1.profile.grants, r1.profile.area, r1.profile.spillRole, r1.profile.spillAdmin])}`);
    const bad = await api("adminSavePerson", { username: U, fields: { spillRole: "Not A Real Role" } });
    const add = await api("adminSavePerson", { username: U, fields: {}, roles: { spillRole: { add: ["Not A Real Role"] } } });
    const heldRole = (await store()).users[U].profile.spillRole;
    mk(bad.ok === false && !!bad.error && bad.error === add.error && heldRole === SPILL,
      `AUDIT-15 Mock: an unknown SPILL role is refused in one sentence either way it arrives, and nothing changes — ${JSON.stringify([bad.error, add.error, heldRole])}`);
  } catch (e) { mk(false, `the AUDIT-15 Mock checks stopped: ${String(e && e.message || e).split("\n")[0].slice(0, 200)}`); }

  /* The Public Team Page card on My Account: the profile switch and the typed-in address are gone; the one
     email switch stores the member's choice, and a save naming an address stores nothing. */
  try {
    await go("#/account", "#acct-team");
    const mail = await mp.locator("#acct-team-email").count();
    const gone = await mp.locator("#acct-team-show, #acct-team-contact").count();
    const good = await api("saveMyPublicProfile", { supporter: true, email: true, contact: "someone@gmail.com" });
    const prof = (await store()).users["director@wisc.edu"].profile;
    mk(mail === 1 && gone === 0 && good.ok === true && good.email === true && prof.publicEmail === true && prof.publicSupporter === true && !("publicContact" in prof),
      `Team page Mock: the card carries the one email switch, the old controls are gone, and a good save is stored — ${JSON.stringify({ mail, gone, good: [good.ok, good.email], stored: [prof.publicEmail, prof.publicSupporter, prof.publicContact] })}`);
  } catch (e) { mk(false, `the team page Mock checks stopped: ${String(e && e.message || e).split("\n")[0].slice(0, 200)}`); }

  /* Admin › Wall of Support: approving moves a note out of Waiting into Approved, and withdrawing it moves it to Rejected. */
  try {
    await mp.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); const at = new Date().toISOString();
      s.wallNotes = [{ id: 1, text: "You are not alone, fictional.", status: "waiting", status_by: "", status_at: null, at },
                     { id: 2, text: "A second fictional note.", status: "waiting", status_by: "", status_at: null, at }];
      localStorage.setItem(k, JSON.stringify(s)); }, STORE);
    await mp.reload({ waitUntil: "load" }); await mp.waitForTimeout(800);
    await go("#/admin/wallnotes", "#wln-show");
    const names = () => mp.locator(".wln-list .adm-item-name").allTextContents();
    const w0 = await names();
    await mp.locator('[data-wln-id="1"][data-wln-to="approved"]').click(); await mp.waitForTimeout(400);
    const w1 = await names();
    await mp.selectOption("#wln-show", "approved"); await mp.waitForTimeout(200);
    const ap = await names();
    await mp.locator('[data-wln-id="1"][data-wln-to="rejected"]').click(); await mp.waitForTimeout(400);
    await mp.selectOption("#wln-show", "rejected"); await mp.waitForTimeout(200);
    const rj = await names();
    const st = ((await store()).wallNotes || []).find((n) => n.id === 1) || {};
    const has1 = (xs) => xs.some((x) => x.includes("You are not alone, fictional."));
    mk(w0.length === 2 && w1.length === 1 && !has1(w1) && has1(ap) && has1(rj) && st.status === "rejected",
      `Wall of Support Mock: approve moves a note to Approved, withdraw moves it to Rejected, and the store agrees — ${JSON.stringify({ waiting: [w0.length, w1.length], approved: ap.length, rejected: rj.length, stored: st.status })}`);
  } catch (e) { mk(false, `the Wall of Support Mock checks stopped: ${String(e && e.message || e).split("\n")[0].slice(0, 200)}`); }
  mk(errs.length === 0, `the preview threw no script error — ${errs.slice(0, 3).join(" | ") || "none"}`);
} catch (e) {
  mk(false, `the Mock checks stopped: ${String(e && e.message || e).split("\n")[0].slice(0, 200)}`);
} finally {
  if (mockPage) await mockPage.close().catch(() => {});
}
// MOCK-TWINS END

/* THE TWO SIGN-IN DOORS — SIGNIN-PARITY, 25 October 2026. public-sso.html (the public website's staff sign-in) and
   spill-sso.html (Badger SPILL's) each carry a small sign-in form of their own, outside app.js. Measured before the
   fix, on both: two quick presses of Sign in sent two `login` requests, and two of Try again sent two authorize
   requests. Each case is met the way a person meets it — the clicks are two in one task, so the double press is
   certain rather than a race — and each ends with the controls working and nothing left waiting. The proxy's
   session is dropped before each door, so the door meets nobody signed in. The answers the local rig cannot give
   (a code, the agreement, a director the website does not know) come from the page's own route, never from the
   server: those prove the door, not the server, which has its own suites. */
const doorResults = [];
const door = (ok, s) => doorResults.push([!!ok, s]);
try {
  const DOORS = [
    /* The rig's own clients and return addresses (ops/dev.mjs): the server answers nothing else past "not set up". */
    { file: "public-sso.html", id: "public-sso", authorize: "publicSsoAuthorize", site: "the website",
      signInLabel: "Sign in", waitingLabel: "Signing in…", offlineError: "We couldn’t reach Connect. Try again.",
      failureTitle: "We couldn’t sign you in", agreementTitle: "One step on Connect first",
      passwordTitle: "Set your password first", incompleteTitle: "This sign-in link is incomplete",
      client: "badgersupports-public", redirect: "http://localhost:8899/api/auth/callback", back: "http://localhost:8899/",
      refusal: ["an account that is not a director's", { ok: false, notStaff: true, error: "Not a director." }, "This part of the website is for directors"] },
    { file: "spill-sso.html", id: "spill-sso", authorize: "spillSsoAuthorize", site: "Badger SPILL",
      signInLabel: "Sign In", waitingLabel: "Signing In…", offlineError: "Unable to Reach Badger Supports Connect. Please try again.",
      failureTitle: "Unable to Sign In", agreementTitle: "Agreement Required",
      passwordTitle: "Set Your Password First", incompleteTitle: "Incomplete Sign-In Link",
      client: "badger-spill", redirect: "http://localhost:8888/api/auth/callback", back: "http://localhost:8888/",
      refusal: ["an account with no Badger SPILL role", { ok: false, noSpillRole: true, error: "No Badger SPILL role." }, "Unable to Sign In"] },
  ];
  const STATE = "state-browser-check-0001";
  const ask = (d, o = {}) => "#" + new URLSearchParams({ client: d.client, state: STATE, challenge: "c".repeat(43), redirect: d.redirect, nonce: "nonce-0001", ...o });
  /* The way back is never reached: the browser is answered here, so nothing on 8888 or 8899 is touched. */
  const CALLBACK = /^http:\/\/localhost:(8888|8899)\//;
  const dp = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const isApi = (r) => r.url() === `${SITE}/api`;
  const actionOf = (r) => { try { return JSON.parse(r.postData() || "{}").action || "?"; } catch { return "?"; } };
  const sent = [], callbacks = [], doorErrors = [];
  let inflight = 0;
  dp.on("request", (r) => {
    if (isApi(r)) { inflight++; sent.push(actionOf(r)); }
    if (CALLBACK.test(r.url()) && r.isNavigationRequest()) callbacks.push(r.url());
  });
  dp.on("requestfinished", (r) => { if (isApi(r)) inflight--; });
  dp.on("requestfailed", (r) => { if (isApi(r)) inflight--; });
  dp.on("pageerror", (e) => doorErrors.push(String(e.message).slice(0, 160)));
  const since = (mark, action) => sent.slice(mark).filter((a) => a === action).length;
  const idle = async () => { for (let i = 0; i < 200 && inflight > 0; i++) await dp.waitForTimeout(50); await dp.waitForTimeout(200); };
  const open = async (d, hash = ask(d)) => { await dp.goto("about:blank"); await dp.goto(`${SITE}/${d.file}${hash}`, { waitUntil: "networkidle" }); await idle(); };
  /* What a person sees: an element counts as shown only if the browser draws it, so a rule that beats [hidden] fails here. */
  const state = (d) => dp.evaluate((id) => {
    const el = (s) => document.getElementById(id + "-" + s);
    const vis = (e) => !!e && getComputedStyle(e).display !== "none" && !e.closest("[hidden]") && e.getClientRects().length > 0;
    const b = document.querySelector("#" + id + "-login button[type=submit]"), err = el("login-error");
    return {
      title: (el("title").textContent || "").trim(), form: vis(el("login")), next: vis(el("next")), wait: vis(el("wait")),
      retry: vis(el("retry")), enabled: !!b && !b.disabled, label: b ? b.textContent.trim() : "",
      busy: el("login").getAttribute("aria-busy") === "true",
      err: vis(err) ? err.textContent.trim() : "", errFocused: document.activeElement === err, errAlert: err.getAttribute("role") === "alert",
    };
  }, d.id);
  const press = (d, which) => dp.evaluate(([id, which]) => {
    const t = which === "retry" ? document.getElementById(id + "-retry") : document.querySelector("#" + id + "-login button[type=submit]");
    t.click(); t.click();
  }, [d.id, which]);
  const answerWith = (d, pick) => dp.route("**/api", (route) => {
    const a = actionOf(route.request()), body = a === d.authorize ? pick() : null;
    return body ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) }) : route.continue();
  });
  await dp.route(CALLBACK, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>callback</title><p>Back on the website.</p>" }));

  for (const d of DOORS) {
    const sel = (s) => `#${d.id}-${s}`;
    const run = Date.now().toString(36);
    jar = "";
    let mark = sent.length;
    await open(d);
    let s = await state(d);
    door(s.form && !s.wait && since(mark, d.authorize) === 1, `${d.file}: nobody signed in — one ${d.authorize}, then the sign-in form, nothing waiting`);
    door(await dp.evaluate((id) => document.activeElement && document.activeElement.id === id + "-user", d.id), `${d.file}: the email field has the focus`);
    const passLabel = ((await dp.textContent(`label[for="${d.id}-pass"]`)) || "").trim();
    door(passLabel === "Badger Supports Password", `${d.file}: the password field is named Badger Supports Password — ${JSON.stringify(passLabel)}`);
    /* GOOGLE-SIGNIN, 30 October 2026 — the sentence was removed by his revision; the door must not carry it any more. */
    door(!/never ask for your NetID password or Duo\/MFA code/.test((await dp.textContent("main")) || ""), `${d.file}: the NetID and Duo sentence is gone (GOOGLE-SIGNIN)`);

    /* The reveal: the field's type, the button's pressed state and its name move together, and the caret stays put. */
    if (await dp.locator(sel("pass-show")).count()) {
      const rv = () => dp.evaluate((id) => {
        const p = document.getElementById(id + "-pass"), b = document.getElementById(id + "-pass-show");
        return [p.type, b.getAttribute("aria-pressed"), b.getAttribute("aria-label"), document.activeElement === p].join("|");
      }, d.id);
      await dp.fill(sel("pass"), "abc");
      const r0 = await rv(); await dp.click(sel("pass-show")); const r1 = await rv(); await dp.click(sel("pass-show")); const r2 = await rv();
      door(r0.startsWith("password|false|Show Password") && r1 === "text|true|Hide Password|true" && r2 === "password|false|Show Password|true",
        `${d.file}: Show Password reveals the field and Hide Password covers it again, the focus kept in the field — ${r0} / ${r1} / ${r2}`);
    } else door(false, `${d.file}: has no Show Password control`);

    /* Keyboard only: email, password, the reveal, Sign in. */
    await dp.focus(sel("user"));
    const order = [];
    for (let i = 0; i < 3; i++) {
      await dp.keyboard.press("Tab");
      order.push(await dp.evaluate(() => { const a = document.activeElement; return a ? (a.id || `${a.tagName}:${(a.textContent || "").trim().slice(0, 30)}`) : ""; }));
    }
    door(order[0] === `${d.id}-pass` && order[1] === `${d.id}-pass-show` && (order[2] === `BUTTON:${d.signInLabel}` || /-submit$/.test(order[2])),
      `${d.file}: Tab goes email, password, Show Password, Sign in — ${order.join(", ")}`);

    /* A wrong password, pressed twice at once. A made-up address per run, so a lockout from an earlier run cannot answer. */
    const who = `door-check-${d.id}-${run}@example.org`;
    await dp.fill(sel("user"), who); await dp.fill(sel("pass"), "not-the-password");
    mark = sent.length;
    await press(d, "submit"); await idle();
    let n = since(mark, "login");
    s = await state(d);
    door(n === 1, `${d.file}: two quick presses of Sign in send one request — ${n} sent`);
    door(s.form && s.enabled && s.label === d.signInLabel && !s.busy && !s.wait, `${d.file}: after a wrong password the form is back and its button says Sign in — ${JSON.stringify(s.label)}`);
    door(!!s.err && s.errFocused && s.errAlert, `${d.file}: the error is shown beside the button, has the focus and is announced — ${JSON.stringify(s.err)}`);

    /* Enter, twice, in the password field. */
    await dp.fill(sel("pass"), "not-the-password-2");
    mark = sent.length;
    await dp.focus(sel("pass"));
    await dp.keyboard.press("Enter"); await dp.keyboard.press("Enter"); await idle();
    n = since(mark, "login");
    door(n === 1, `${d.file}: Enter pressed twice in the password field sends one request — ${n} sent`);

    /* Slow: the answer held for 1.5 seconds. Waiting while it is out, and only then. */
    await dp.route("**/api", async (route) => { if (actionOf(route.request()) === "login") await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
    await dp.fill(sel("user"), `slow-${who}`); await dp.fill(sel("pass"), "not-the-password-3");
    await dp.click(`#${d.id}-login button[type=submit]`);
    await dp.waitForTimeout(400);
    const during = await state(d);
    await idle();
    s = await state(d);
    await dp.unroute("**/api");
    door(!during.enabled && during.label === d.waitingLabel && during.busy, `${d.file}: while the request is out the button is held and says ${d.waitingLabel} — ${JSON.stringify(during.label)}`);
    door(s.enabled && s.label === d.signInLabel && !s.busy && !!s.err, `${d.file}: once the slow answer is in, the waiting state is gone and the error shows`);

    /* Offline: the request never leaves the browser. */
    await dp.route("**/api", (route) => route.abort("internetdisconnected"));
    await dp.fill(sel("pass"), "not-the-password-4");
    mark = sent.length;
    await press(d, "submit"); await idle();
    n = since(mark, "login");
    s = await state(d);
    await dp.unroute("**/api");
    door(n === 1 && s.enabled && s.label === d.signInLabel && s.err === d.offlineError && s.errFocused, `${d.file}: offline — one attempt, the error says it could not reach, and the button is back — ${n} sent, ${JSON.stringify(s.err)}`);

    /* The right password, pressed twice: one request, then the password change the seeded account owes. */
    await dp.fill(sel("user"), "director@wisc.edu"); await dp.fill(sel("pass"), fx.DEMO_PASSWORD);
    mark = sent.length;
    await press(d, "submit"); await idle();
    n = since(mark, "login");
    s = await state(d);
    door(n === 1, `${d.file}: two quick presses with the right password send one request — ${n} sent`);
    door(/password/i.test(s.title) && s.next && s.retry && !s.form && !s.wait, `${d.file}: a starting password is sent to be changed first, with the way on shown and nothing waiting — ${JSON.stringify(s.title)}`);

    /* Try again, pressed twice: one authorize. */
    mark = sent.length;
    await press(d, "retry"); await idle();
    n = since(mark, d.authorize);
    s = await state(d);
    door(n === 1, `${d.file}: two quick presses of Try again send one request — ${n} sent`);
    door(s.next && s.retry && !s.wait, `${d.file}: after Try again the way on is shown again and nothing is left waiting — ${JSON.stringify(s.title)}`);

    /* Remembered: a new request while signed in goes straight to Connect. */
    mark = sent.length;
    await open(d);
    s = await state(d);
    door(since(mark, "login") === 0 && since(mark, d.authorize) === 1 && !s.form && !s.wait, `${d.file}: already signed in — straight to the account check, no form, nothing waiting — ${JSON.stringify(s.title)}`);
    const backHref = await dp.evaluate((id) => { const a = document.getElementById(id + "-back"); return a ? a.href : ""; }, d.id);
    door(backHref === d.back, `${d.file}: the way back goes to the site that asked — ${JSON.stringify(backHref)}`);

    /* The answers the rig cannot give. Each must leave a way on and nothing waiting, and none may leave this page. */
    const answers = [
      ["the agreement still owed", { ok: false, accept: true, error: "Agree first." }, d.agreementTitle],
      ["a password still to be changed", { ok: false, mustChange: true, error: "Set your password first." }, d.passwordTitle],
      d.refusal,
      ["an expired or replayed request", { ok: false, error: "This sign-in request has expired." }, d.failureTitle],
      ["a code for another return address",
        { ok: true, formPost: { action: "https://elsewhere.example/callback", fields: { code: "x", state: "y" } } }, d.failureTitle],
    ];
    for (const [what, hash] of [["a malformed request", ask(d, { state: "short" })], ["a return address the server does not list", ask(d, { redirect: "http://localhost:9/cb" })]]) {
      mark = sent.length;
      await open(d, hash);
      s = await state(d);
      door(s.title === d.failureTitle && since(mark, d.authorize) === 1 && s.next && s.retry && !s.wait && !s.form, `${d.file}: ${what}, refused by the server — ${JSON.stringify(s.title)}, the way on shown, nothing waiting`);
    }
    for (const [what, answer, title] of answers) {
      await answerWith(d, () => answer);
      await open(d);
      s = await state(d);
      await dp.unroute("**/api");
      door(s.title === title && s.next && s.retry && !s.wait && !s.form && dp.url().startsWith(SITE), `${d.file}: ${what} — ${JSON.stringify(s.title)}, the way on shown, nothing waiting`);
    }

    /* The way back: Try again pressed twice once a code is ready goes back once, and Back does not return to the door. */
    let calls = 0;
    await answerWith(d, () => (++calls === 1 ? { ok: false, error: "Try once more." }
      : { ok: true, formPost: { action: d.redirect, fields: { code: "browser-check", state: STATE } } }));
    await open(d);
    const cb0 = callbacks.length;
    mark = sent.length;
    await press(d, "retry");
    await dp.waitForURL(`${d.redirect}**`, { timeout: 8000 }).catch(() => {});
    await idle();
    await dp.unroute("**/api");
    const went = callbacks.length - cb0;
    n = since(mark, d.authorize);
    door(n === 1 && went === 1 && dp.url().startsWith(d.redirect), `${d.file}: a ready code goes back to ${d.site} once — ${n} request(s), ${went} trip(s)`);
    await dp.goBack().catch(() => {});
    door(!dp.url().includes(d.file), `${d.file}: Back from ${d.site} does not land on the door again — ${dp.url().slice(0, 60)}`);

    /* Reloaded: the door took its request out of the address when it opened, so a reload (or a bookmark of it) has none. */
    jar = "";
    await open(d);
    mark = sent.length;
    await dp.reload({ waitUntil: "networkidle" }); await idle();
    s = await state(d);
    door(s.title === d.incompleteTitle && !s.form && !s.wait && sent.length === mark, `${d.file}: reloaded, it says the link is incomplete, asks nothing and waits for nothing — ${JSON.stringify(s.title)}`);

    /* Every width, and 1280 at 200% (640 CSS pixels): nothing scrolls sideways, no field is narrower than its form, no label is cut. */
    jar = "";
    for (const w of [320, 390, 768, 1280, 640]) {
      await dp.setViewportSize({ width: w, height: 900 });
      await open(d);
      const m = await dp.evaluate((id) => {
        const f = document.getElementById(id + "-login"), fw = f.getBoundingClientRect().width, doc = document.documentElement;
        const narrow = [...f.querySelectorAll("input, button[type=submit]")].filter((e) => e.getBoundingClientRect().width < fw - 2).map((e) => e.id || e.type);
        const cut = [...f.querySelectorAll("label")].filter((l) => l.scrollWidth > l.clientWidth + 1).map((l) => l.textContent.trim());
        const b = document.getElementById(id + "-pass-show"), p = document.getElementById(id + "-pass");
        let inside = !!b;
        if (b) { const x = b.getBoundingClientRect(), y = p.getBoundingClientRect(); inside = x.left >= y.left && x.right <= y.right && x.top >= y.top - 1 && x.bottom <= y.bottom + 1; }
        return { over: doc.scrollWidth - doc.clientWidth, narrow, cut, inside };
      }, d.id);
      door(m.over <= 0 && !m.narrow.length && !m.cut.length && m.inside,
        `${d.file} at ${w} px${w === 640 ? " (1280 at 200%)" : ""}: ${m.over > 0 ? `${m.over} px sideways scroll` : "no sideways scroll"}, narrow ${JSON.stringify(m.narrow)}, cut ${JSON.stringify(m.cut)}, Show Password ${m.inside ? "inside" : "outside"} the field`);
    }
    await dp.setViewportSize({ width: 1280, height: 900 });

    /* Reduced motion: the waiting dots stand still. */
    await dp.emulateMedia({ reducedMotion: "reduce" });
    await open(d);
    const anim = await dp.evaluate((id) => [...document.querySelectorAll("#" + id + "-wait span")].map((x) => getComputedStyle(x).animationName), d.id);
    await dp.emulateMedia({ reducedMotion: "no-preference" });
    door(anim.length > 0 && anim.every((a) => a === "none"), `${d.file}: with reduced motion the waiting dots stand still — ${JSON.stringify(anim)}`);
  }
  door(doorErrors.length === 0, doorErrors.length ? `the doors threw: ${doorErrors.slice(0, 3).join(" | ")}` : "neither door threw a script error");
  await dp.close();
} catch (e) {
  door(false, `the door checks stopped: ${String(e && e.message || e).split("\n")[0].slice(0, 200)}`);
}

await browser.close();
server.close();

const unknown = apiCalls.filter((c) => c.error === "Unknown action.");
const broke = apiCalls.filter((c) => /Something went wrong/.test(c.error));
const onScreen = /Unknown action/.test(seen);
const refusals = apiCalls.filter((c) => c.ok === false && !c.error.includes("Unknown action") && !/Something went wrong/.test(c.error));

/* The tally is what ops/check.mjs reads to know this ran at all. Without it a crash
   and a clean pass produce the same silence — see CHECKBLIND-BUILD.py. */
let bcPass = 0, bcFail = 0;
const line = (ok, s) => { ok ? bcPass++ : bcFail++; console.log(`${ok ? "  ok  " : " FAIL "} ${s}`); };
line(!!heading, `the page renders — heading ${JSON.stringify(heading.slice(0, 60))}`);
line(apiCalls.length > 0, `the page reached the backend — ${apiCalls.length} calls`);
line(unknown.length === 0, unknown.length
  ? `${unknown.length} call(s) answered "Unknown action": ${[...new Set(unknown.map((u) => u.action))].join(", ")}`
  : `no call answered "Unknown action"`);
line(!onScreen, onScreen ? `"Unknown action" is visible on the page` : `"Unknown action" appears nowhere on screen`);
line(broke.length === 0, broke.length ? `${broke.length} call(s) threw: ${[...new Set(broke.map((b) => b.action))].join(", ")}` : "no call threw");
/* Only the site's own errors count. This sandbox cannot reach Google Fonts or the
   location-lookup service, so those fail here and nowhere a person actually is — and a check
   that goes red every run for a reason that is never the site is a check people stop reading.
   They are still printed, just not counted. */
/* Two different things get called "a console error" and only one of them is the site's fault.
   "Failed to load resource" is a network event — it is already listed below with its URL, and
   here it is nearly always a host this sandbox cannot reach. What matters is a script that
   threw or code that called console.error: those are the site talking about itself. Counting
   them together made this go red every run for a reason that was never the site, which is how
   a check stops being read. */
const realErrors = consoleErrors.filter((e) => !/^Failed to load resource/.test(e));
const ownFailures = failedUrls.filter((u) => u.startsWith(SITE));
line(realErrors.length === 0 && ownFailures.length === 0,
  realErrors.length || ownFailures.length
    ? `${realErrors.length} script error(s), ${ownFailures.length} request(s) to this site failed: ${[...realErrors, ...ownFailures].slice(0, 3).join(" | ")}`
    : `no script errors, and nothing this site serves failed to load`);
line(/new|changes?|no change/i.test(dryRunText) && /refused/i.test(dryRunText),
  /refused/i.test(dryRunText)
    ? "the import screen shows a row-by-row dry run, refusals included"
    : `the dry run did not render as expected: ${JSON.stringify(dryRunText.slice(0, 160))}`);
line(/Favourite biscuit/.test(dryRunText), "the unknown column is named back on screen");
console.log(`\n  AUDIT-1, a late reply never takes over the page it arrived on:`);
for (const [ok, s] of heldResults) line(ok, s);
console.log(`\n  AUDIT-11, 13 and 15 — contacts, Edit One Resource and the role preview:`);
for (const [ok, s] of s3Results) line(ok, s);
console.log(`\n  SESSION3-13 — an opened answer keeps its unsaved fields across a letter's redraw:`);
for (const [ok, s] of s13Results) line(ok, s);
console.log(`\n  the Mock's half on the folded preview — role preview, team page card, Wall of Support:`);
for (const [ok, s] of mockResults) line(ok, s);
console.log(`\n  the two sign-in doors, public-sso.html and spill-sso.html:`);
for (const [ok, s] of doorResults) line(ok, s);

if (refusals.length) {
  console.log(`\n  answered ok:false (may be legitimate):`);
  for (const f of [...new Map(refusals.map((r) => [r.action + r.error, r])).values()].slice(0, 12)) {
    console.log(`    ${f.action}: ${f.error}`);
  }
}
if (failedUrls.length) {
  console.log(`\n  requests that did not succeed — check each is the sandbox and not the site:`);
  for (const u of [...new Set(failedUrls)]) console.log(`    ${u}`);
}
console.log(`\n  actions the page called: ${[...new Set(apiCalls.map((c) => c.action))].sort().join(", ")}`);
console.log(`  screenshots in shots/\n`);
console.log(`  ${bcPass} passed, ${bcFail} failed\n`);
