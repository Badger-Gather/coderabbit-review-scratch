/* THE TABLE GUARD — every data table Connect renders, measured as a table.
 *
 *   node ops/table-guard.mjs      (boots its own seeded rig if SITE is not already a rig)
 *   npm run table-guard
 *
 * 6 December 2026. SPILL got this guard the same day (test/table-form-browser.test.mjs on
 * branch spill-table-guard-2026-12-06) after its button-edge fix restacked every Membership
 * list as cards at every width and clipped the header to 1px — a table that was still a
 * <table> in the source and a pile of blocks on the screen, and no check measured the
 * rendered form. Connect has no stackable() helper; its one restack (.opa-sum, the Email
 * Opens summary on Admin › Email Opens) is correctly scoped inside
 * @media (max-width: 767.98px) with a dated comment — the safe pattern. What Connect did
 * not have is a rendered check that would catch the rule if it ever moved out of that
 * media query. This is that check: it walks every route in gates/routes.json on the seeded
 * rig at 1280px, opens the folds, and measures every rendered table — the table computes
 * to display: table, its header is visible at full height, its body rows are table-row,
 * its cells are table-cell. The screens that carried tables are then walked again at
 * 800px, above the 767.98px restack breakpoint, where the same must hold. A violation
 * names the route and the table (its caption, or its header words).
 *
 * IT ASSERTS IT REALLY MEASURED. A guard that walks nothing and finds nothing passes
 * vacuously, which is worse than no guard. So the run fails itself unless it walked at
 * least 150 of the registered routes, measured at least 6 tables at desktop width, and
 * found its anchor tables with their seeded rows: the import requirements table, the
 * website-forms permissions table, the resources import table, and — the table this
 * guard exists for — the .opa-sum summary on #/admin/opens at BOTH widths.
 *
 * THE SIGN-IN COMPLETES TWO STEPS a11y.mjs DOES NOT, and both are the rig's own rules,
 * not this file's invention. bootstrap seeds must_change, and the API refuses every
 * admin action until the account chooses its own password ("Choose your own password
 * first: open My Account and choose Create a New Password"), so the account page shows
 * "Unable to Load Page" for every admin pane and there is nothing to measure. The guard
 * answers the prompt the way a person does; the account is re-seeded with replace:true
 * at the top of every run, so the change never carries over. And the Email Opens summary
 * renders only for an account listed under Who Can Send in Admin › Email
 * (adminEmailOwners), so the guard lists the build account there first, through the
 * pane's own action. The Privacy Notice checkbox is ticked inside the notice dialog
 * itself: the first checkbox on the page is an accessibility-settings switch, and
 * ticking that instead is the drift that stops ops/a11y.mjs's own sign-in at this commit.
 *
 * REPORT ONLY inside ops/check.mjs (Nicholas's ruling: landing gates and laptop publish
 * files report, never block). check.mjs reads this file's tally and prints violations as
 * a WARN — never in `failed`, never in the exit code. Run by hand, the exit code does
 * carry the verdict, the way ops/a11y.mjs's does.
 *
 * No exceptions are in force. An entry in EXCEPTIONS is a dated admission that a named
 * table is allowed to render as something else, with the reason — it is never a way to
 * make a red run green quietly.
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const LIVE = process.env.LIVE === "1";
const PORT = Number(process.env.TABLE_GUARD_PORT || 8949);

/* Mirrors ops/a11y.mjs: a non-local target in LIVE mode would re-seed the live director
 * account with replace: true, which deletes and recreates it. Refused, in so many words. */
function refuseNonLocal(flag, why) {
  if (!LIVE) return;
  console.error(`\nREFUSING TO RUN. LIVE=1 was set, and this run would ${why}.`);
  console.error("It runs against its own seeded rig on this machine, and nowhere else.\n");
  process.exit(2);
}
refuseNonLocal("LIVE", "re-seed the director account with `bootstrap … replace: true`, which deletes and recreates it, then drive a real signed-in browser session against the live site");

let SITE = (process.env.SITE || "").replace(/\/$/, "");
let booted = null;
const reachable = async (u) => {
  try { const r = await fetch(u, { signal: AbortSignal.timeout(3000) }); return r.status < 500; }
  catch { return false; }
};
if (!SITE) {
  SITE = `http://127.0.0.1:${PORT}`;
  if (await reachable(`${SITE}/`)) {
    /* Something is already serving on the guard's port that this process did not boot —
     * another agent's rig answers there too, and measuring it would report on the wrong
     * checkout. Stop and say so rather than measure a stranger's site. */
    console.error(`\n${SITE}/ is already serving and this run did not boot it. Refusing to measure a rig it did not start.`);
    console.error("Stop that server, set TABLE_GUARD_PORT to a free port, or set SITE to a rig of this checkout.\n");
    process.exit(2);
  }
  booted = spawn("node", [path.join(HERE, "dev.mjs"), "--seed"], {
    env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  booted.stdout.on("data", (d) => { log += d; });
  booted.stderr.on("data", (d) => { log += d; });
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline && !(await reachable(`${SITE}/`))) {
    if (booted.exitCode !== null) { console.error(`the local rig stopped:\n${log.slice(-800)}`); process.exit(1); }
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!(await reachable(`${SITE}/`))) { console.error(`the local rig did not start:\n${log.slice(-800)}`); process.exit(1); }
}
const putRigAway = () => { if (booted) { try { booted.kill(); } catch {} } };
process.on("exit", putRigAway);

const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD;

let passed = 0;
let failed = 0;
const bad = [];
const ok = (cond, label) => {
  if (cond) { passed++; }
  else { failed++; bad.push(label); console.log(`TABLE ${label}`); }
};

/* Tables a named screen is allowed to render as something else. None in force. */
const EXCEPTIONS = [
  /* { route: "#/…", match: "caption or header words", reason: "dated reason" }, */
];
const excused = (route, name) => EXCEPTIONS.find((x) => x.route === route && name.includes(x.match));

async function closeDialogs(p) {
  await p.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));
  await p.waitForTimeout(400);
}

async function signIn(p) {
  const seed = await fetch(`${SITE}/api`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "bootstrap", secret: fx.BOOTSTRAP_SECRET, username: "director@wisc.edu", password: fx.DEMO_PASSWORD, replace: true }),
  }).then((r) => r.json());
  if (!seed.ok) throw new Error(`could not re-seed the build account: ${JSON.stringify(seed)}`);
  await p.goto(`${SITE}/`, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(3000);
  await p.getByPlaceholder("you@wisc.edu").fill("director@wisc.edu");
  await p.click("#btn-signin");
  await p.waitForTimeout(2500);
  await p.locator('input[type="password"]').first().fill(fx.DEMO_PASSWORD);
  await p.getByRole("button", { name: /^Sign ?In$/i }).click();
  await p.waitForTimeout(3000);
  /* The blocking notice, accepted the way a person accepts it — the checkbox INSIDE the
   * notice dialog, not the first checkbox on the page (an accessibility switch). */
  if (await p.getByRole("button", { name: /^I agree$/i }).count()) {
    await p.evaluate(() => {
      const btn = [...document.querySelectorAll("button")].find((b) => /^I agree$/i.test(b.textContent.trim()));
      const box = btn ? (btn.closest("dialog") || btn.closest("form") || document) : document;
      const cb = box.querySelector('input[type="checkbox"]:not(.a11y-switch)');
      if (cb && !cb.checked) cb.click();
    });
    await p.getByRole("button", { name: /^I agree$/i }).click();
    await p.waitForTimeout(2500);
  }
  await closeDialogs(p);
  /* The must-change step, answered the way a person answers it: My Account's Create
   * Password opens the Sign-In & Security pop, whose form this fills. Without it every
   * admin action is refused and every admin pane paints "Unable to Load Page". */
  await p.goto(`${SITE}/#/account`, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(2000);
  const NEW = fx.DEMO_PASSWORD + "2";
  await p.getByRole("button", { name: /Create Password/i }).first().click();
  await p.waitForTimeout(1500);
  await p.locator("#p-cur").fill(fx.DEMO_PASSWORD);
  await p.locator("#p-new").fill(NEW);
  await p.locator("#p-new2").fill(NEW);
  await p.getByRole("button", { name: /^Change Password$/i }).click();
  await p.waitForTimeout(3500);
  await closeDialogs(p);
  /* Who Can Send: the Email Opens summary renders only for a listed account. */
  const owners = await p.evaluate(async () => {
    const r = await fetch("/api", { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "adminEmailOwners", owners: ["director@wisc.edu"] }) }).then((x) => x.json()).catch((e) => ({ fetchError: String(e) }));
    return r;
  });
  if (!owners.ok) throw new Error(`could not list the build account under Who Can Send: ${JSON.stringify(owners).slice(0, 200)}`);
}

/* Every visible table on the screen, measured the way SPILL's guard measures: the table
 * itself, its header, its first body rows, their cells — computed form, not source form. */
const measure = () => {
  const visible = (el) => {
    if (!el || el.nodeType !== 1) return false;
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const out = [];
  for (const table of document.querySelectorAll("table")) {
    if (!visible(table)) continue;
    const thead = table.querySelector("thead");
    const headVisible = visible(thead);
    const headH = thead ? thead.getBoundingClientRect().height : 0;
    const ths = thead ? [...thead.querySelectorAll("th")].map((th) => th.textContent.trim().replace(/\s+/g, " ")).filter(Boolean) : [];
    const caption = ((table.querySelector("caption") || {}).textContent || "").trim().replace(/\s+/g, " ");
    const rows = [...table.querySelectorAll("tbody tr")].filter(visible).slice(0, 3).map((tr) => ({
      display: getComputedStyle(tr).display,
      cells: [...tr.children].map((c) => getComputedStyle(c).display),
    }));
    out.push({
      name: caption || ths.slice(0, 3).join(" / ") || table.className || "(unnamed table)",
      caption,
      cls: table.className || "",
      inOpaSum: !!table.closest(".opa-sum"),
      display: getComputedStyle(table).display,
      headPresent: !!thead,
      headVisible,
      headH,
      headCells: ths.length,
      rowCount: table.querySelectorAll("tbody tr").length,
      rows,
    });
  }
  return out;
};

function judge(route, t) {
  const at = `${route} — "${t.name}"`;
  if (excused(route, t.name)) { passed++; return; }
  ok(t.display === "table" || t.display === "inline-table",
    `${at} — the table computes to display: ${t.display}, not table (a restack has taken it out of table form)`);
  ok(t.headPresent && t.headVisible && t.headH > 4 && t.headCells > 0,
    `${at} — the header is missing or clipped (present ${t.headPresent}, visible ${t.headVisible}, height ${Math.round(t.headH)}px, cells ${t.headCells})`);
  for (const [i, r] of t.rows.entries()) {
    ok(r.display === "table-row", `${at} — body row ${i + 1} computes to display: ${r.display}, not table-row`);
    ok(r.cells.length > 0 && r.cells.every((c) => c === "table-cell"),
      `${at} — body row ${i + 1} cells compute to ${[...new Set(r.cells)].join(", ") || "none"}, not table-cell`);
  }
}

const routes = JSON.parse(fs.readFileSync(path.join(ROOT, "gates", "routes.json"), "utf8")).routes;
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, bypassCSP: true });
  const p = await ctx.newPage();
  await signIn(p);

  /* ---- 1280px: every registered route ---- */
  let walked = 0;
  const bearing = new Map(); /* route -> tables measured there */
  for (const route of routes) {
    try {
      await p.goto(`${SITE}/${route}`, { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1200);
      await p.evaluate(() => { for (const d of document.querySelectorAll("details:not([open])")) d.open = true; });
      await p.waitForTimeout(200);
      const tables = await p.evaluate(measure);
      walked++;
      if (tables.length) bearing.set(route, tables);
      for (const t of tables) judge(route, t);
    } catch (e) {
      console.log(`TABLE ${route} — the walk itself failed: ${String(e.message || e).slice(0, 140)}`);
      failed++; bad.push(`${route} — walk failed`);
    }
  }
  const tables1280 = [...bearing.values()].reduce((n, ts) => n + ts.length, 0);
  console.log(`table guard — 1280px: walked ${walked} of ${routes.length} routes; ${tables1280} tables on ${bearing.size} screens`);
  for (const [route, ts] of bearing) console.log(`  ${route} :: ${ts.map((t) => `"${t.name}" (${t.rowCount} rows)`).join(" ; ")}`);

  /* ---- the guard asserts it really measured ---- */
  ok(walked >= 150, `the walk reached only ${walked} of ${routes.length} routes — a guard that walks nothing proves nothing`);
  ok(tables1280 >= 6, `only ${tables1280} tables measured at 1280px — the seeded rig renders more than that when it is working`);
  const anchor = (route, part, minRows) => {
    const ts = bearing.get(route) || [];
    const t = ts.find((x) => x.name.includes(part));
    ok(!!t && t.rowCount >= minRows,
      `${route} — the anchor table "${part}" ${t ? `rendered with ${t.rowCount} rows, fewer than the seeded ${minRows}` : "did not render"} — the walk is not measuring what it claims`);
  };
  anchor("#/admin/import", "Import Requirements", 30);
  anchor("#/admin/webforms/permissions", "On the Website", 30);
  anchor("#/admin/resources/list", "Import Requirements", 40);
  const opens1280 = (bearing.get("#/admin/opens") || []).find((t) => t.inOpaSum || /email over the last/i.test(t.caption));
  ok(!!opens1280, `#/admin/opens — the Email Opens summary table (.opa-sum) did not render at 1280px — the table this guard exists for was never measured`);

  /* ---- 800px: the table-bearing screens again, above the 767.98px restack breakpoint ---- */
  await p.setViewportSize({ width: 800, height: 900 });
  let tables800 = 0;
  let opens800 = null;
  for (const route of bearing.keys()) {
    await p.goto(`${SITE}/${route}`, { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1200);
    await p.evaluate(() => { for (const d of document.querySelectorAll("details:not([open])")) d.open = true; });
    await p.waitForTimeout(200);
    const tables = await p.evaluate(measure);
    tables800 += tables.length;
    if (route === "#/admin/opens") opens800 = tables.find((t) => t.inOpaSum || /email over the last/i.test(t.caption)) || null;
    for (const t of tables) judge(`${route} @800px`, t);
  }
  console.log(`table guard — 800px: ${tables800} tables on the ${bearing.size} table-bearing screens`);
  ok(!!opens800, `#/admin/opens — the Email Opens summary table (.opa-sum) did not render at 800px`);
} finally {
  await browser.close().catch(() => {});
  putRigAway();
}

console.log(`\n${passed} passed, ${failed} failed`);
if (bad.length) console.log(`table guard — ${bad.length} problem(s), named above.`);
process.exit(failed ? 1 : 0);
