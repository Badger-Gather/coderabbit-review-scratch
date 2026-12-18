/* The table-form guard (the owner, 6 December 2026, over the Applicants screen whose
 * lists stood as stacked cards at full desktop width minutes after a publish —
 * "Tables are missing" — and, approving the fix the same evening: "Prevent this from
 * happening again").
 *
 * The fault it guards against: a shared helper gained a treatment that stacked a
 * list table's rows as labelled cards and clipped its header away at EVERY width —
 * its stylesheet rules stood outside any media query, so the phone treatment became
 * the only treatment. The clipped-content probe (test/clipped-content-browser.test.mjs)
 * could not see it: it measures whether content fits its box, and a stacked card
 * fits. Nothing measured whether a table still renders AS a table. This test does.
 *
 * What it measures: sign in as the seeded administrator and walk the portal screens
 * the shell's own links offer, at the standard width (1280, test/browser-site.mjs)
 * and again over the seed screens at 800 — above the phone breakpoint (700), below
 * the standard width, so a stacking treatment whose breakpoint crept up is caught
 * too. On each screen, every rendered data table in the main column is measured:
 * the table itself must compute to a table, every rendered body row to a table row,
 * every rendered cell to a table cell, and a header the table carries must stand
 * visible at its full height — not display:none, not clipped to a sliver. The
 * Onboarding list is measured a second time with the production-shaped rows the
 * clipped probe plants, so the lists that broke are measured under production
 * pressure too, and the walk asserts it really measured them.
 *
 * A table that fails is named — screen, fold or caption, and its own header words —
 * and the test fails on it. That is the reporting convention of the browser suite:
 * a failed file is reported by name in the lane and in the map, and checks report,
 * they never block a publish (owner ruling, 28 November 2026). A table that is
 * stacked on purpose at desktop widths is excepted below only with the reason
 * written beside it.
 *
 * What this cannot see: a table the walk never reaches (a screen no walked link
 * offers, a state the seeded administrator never enters, a table drawn only after
 * an action the walk does not take), and a stacking treatment applied somewhere
 * other than a table — a list drawn as cards from the start is a design, not this
 * fault. The phone width itself is not asserted: stacking there is the standing
 * treatment, so there is nothing to prove at 390 — the rule this guard keeps is
 * that the treatment stays there.
 *
 * Named exceptions (a recorded decision, not a silence):
 *   (none yet — a table stacked on purpose at desktop widths is excepted here only
 *   with the reason written beside it.) */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, rewritten, dismissWelcome } from "./browser-site.mjs";

const ADMIN = "priya.natarajan@example.org"; // the seeded administrator: sees the most lists
const MAX_ROUTES = 80;
const EXCEPTIONS = [
  /* { route: "#/…", name: "…", reason: "…" } — matched on the screen and the table's name */
];

let db, site, origin;

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  site = await serveSite(handle);
  origin = site.origin;
});
after(async () => { if (site) await site.close(); if (db) await db.close(); await closeAdmin(); });

/* Production-shaped rows planted in the pipeline reply — the same rows the clipped
 * probe plants (the owner's screenshot, 4 December 2026), cloned from the reply's
 * own rows so every field the list reads is present and shaped as the server
 * shapes it. */
function plantProductionRows(j) {
  const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
  const oweAll = (tpl) => {
    const r = JSON.parse(JSON.stringify(tpl || {}));
    for (const k of Object.keys(r.requirements || {})) r.requirements[k] = { ...r.requirements[k], required: true, done: false };
    return r;
  };
  if ((j.applicants || []).length) {
    const a = JSON.parse(JSON.stringify(j.applicants[0]));
    a.applicantId = "00000000-0000-4000-8000-0000000000a1";
    a.name = "Alexandria Papadopoulos";
    a.email = "alexandria.papadopoulos@wisc.edu";
    a.appStage = "no_show";
    a.appliedAt = ago(98);
    a.lastActionAt = ago(54);
    a.readiness = oweAll(a.readiness);
    j.applicants.push(a);
  }
  if ((j.people || []).length) {
    const p = JSON.parse(JSON.stringify(j.people.find((x) => x.stage === "onboarding") || j.people[0]));
    p.personId = "00000000-0000-4000-8000-0000000000b1";
    p.name = "Alexandria Papadopoulos";
    p.email = "alexandria.papadopoulos@wisc.edu";
    p.stage = "onboarding";
    p.ssid = null;
    p.lastActionAt = ago(54);
    p.readiness = oweAll(p.readiness);
    j.people.push(p);
  }
}

/* Runs in the page: measure the form of every rendered table in the main column.
 * A table is named by its caption, else the fold it stands in, else its own header
 * words. Returns plain data only: for each table, how the table, its header, its
 * rendered rows and their cells actually compute. A row or table the page has
 * hidden outright (display:none — a filter, a closed state) is not rendered and
 * is not measured; a stacked card is rendered, and is. */
function measureTables() {
  const visible = (el) => {
    if (!el || el.nodeType !== 1) return false;
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const main = document.querySelector(".portal-main") || document.body;
  const out = [];
  for (const table of main.querySelectorAll("table")) {
    if (!visible(table)) continue;
    const thead = table.querySelector("thead");
    const ths = thead ? [...thead.querySelectorAll("th")] : [];
    let head = null;
    if (thead && ths.length) {
      const hr = thead.getBoundingClientRect();
      head = {
        display: getComputedStyle(thead).display,
        height: Math.round(hr.height * 10) / 10,
        visible: visible(thead),
        ths: ths.map((th) => th.textContent.trim().slice(0, 24)),
      };
    }
    const rows = [];
    for (const tr of table.querySelectorAll("tbody tr")) {
      const d = getComputedStyle(tr).display;
      if (d === "none") continue; // not rendered: a filter or a closed state, not a stacking
      const cells = [...tr.children].map((td) => getComputedStyle(td).display);
      rows.push({ display: d, cells });
    }
    const det = table.closest("details");
    const fold = det ? ((det.querySelector("summary") || {}).textContent || "").trim().replace(/\s+/g, " ").slice(0, 48) : "";
    const caption = ((table.querySelector("caption") || {}).textContent || "").trim().replace(/\s+/g, " ").slice(0, 48);
    out.push({
      name: caption || fold || (head ? head.ths.join(" / ") : ""),
      heads: head ? head.ths : [],
      tableDisplay: getComputedStyle(table).display,
      head,
      rows,
    });
  }
  return out;
}

/* The violations in one screen's measurements, in words a reader can act on. */
function violations(route, tables) {
  const out = [];
  for (const t of tables) {
    if (EXCEPTIONS.some((x) => x.route === route && x.name === t.name)) continue;
    const label = `[${route}] the table "${t.name || "(unnamed)"}"`;
    if (t.tableDisplay !== "table" && t.tableDisplay !== "inline-table") {
      out.push(`${label} computes to display: ${t.tableDisplay} — it does not render as a table`);
    }
    if (t.head) {
      if (!t.head.visible || t.head.display === "none") {
        out.push(`${label} has a header (${t.head.ths.join(", ")}) that is not shown — a table's header stands visible at desktop widths`);
      } else if (t.head.height <= 4) {
        out.push(`${label} has a header (${t.head.ths.join(", ")}) clipped to ${t.head.height}px — a table's header stands at its full height, not in a hidden sliver`);
      }
    }
    const badRow = t.rows.find((r) => r.display !== "table-row");
    if (badRow) {
      out.push(`${label} stacks its rows as cards at desktop width (a row computes to display: ${badRow.display}) — card stacking is the phone treatment, under the 700px breakpoint only`);
    }
    const badCell = t.rows.flatMap((r) => r.cells).find((d) => d !== "table-cell");
    if (badCell) {
      out.push(`${label} has a cell computing to display: ${badCell} — a data table's cells render as table cells at desktop widths`);
    }
  }
  return out;
}

test("table form: every rendered table renders as a table at desktop widths", { skip: skipUnless("chromium"), timeout: 900000 }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const problems = [];
    let totalTables = 0;
    let membershipTables = 0;
    const measure = async (page, route, tag = "") => {
      const tables = await page.evaluate(measureTables);
      totalTables += tables.length;
      if (route.startsWith("#/membership")) membershipTables += tables.length;
      problems.push(...violations(tag + route, tables));
      return tables;
    };
    const walk = async (page, seeds, { maxRoutes = MAX_ROUTES, tag = "" } = {}) => {
      const seen = new Set();
      const queue = [...seeds];
      while (queue.length && seen.size < maxRoutes) {
        const route = queue.shift();
        const key = route.split("?")[0];
        const isSeed = seeds.includes(route);
        if (!isSeed && seen.has(key)) continue;
        seen.add(key);
        await page.goto(`${origin}/portal/${route}`, { waitUntil: "domcontentloaded" }).catch(() => {});
        await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
        await dismissWelcome(page, 3000).catch(() => {});
        await page.waitForTimeout(400);
        const links = await page.evaluate(() => [...document.querySelectorAll("a[href^=\"#/\"]")]
          .map((a) => a.getAttribute("href")).filter((h) => h && !/signout|log-?out/i.test(h)));
        for (const h of links) if (!seen.has(h.split("?")[0])) queue.push(h);
        // Open folds so tables inside them are measured too.
        await page.evaluate(() => { for (const d of document.querySelectorAll("details:not([open])")) d.open = true; });
        await page.waitForTimeout(150);
        await measure(page, route, tag);
      }
      return seen.size;
    };

    const SEEDS = ["#/membership?tab=pipeline", "#/membership?tab=active", "#/directory", "#/", "#/ops/settings"];
    const plain = await signedInPage(browser, await sessionFor(ADMIN));
    const screens = await walk(plain.page, SEEDS);

    // The seed screens again just above the phone breakpoint: a stacking treatment
    // whose breakpoint crept up from 700 is caught here even when 1280 is clean.
    const narrow = await signedInPage(browser, await sessionFor(ADMIN), { width: 800, height: 900 });
    const narrowScreens = await walk(narrow.page, SEEDS, { maxRoutes: SEEDS.length, tag: "800px " });

    // The Membership pipeline again, with the production-shaped rows planted: the
    // lists that broke, measured under production pressure.
    const planted = await signedInPage(browser, await sessionFor(ADMIN));
    planted.hooks["member.pipeline"] = ({ fetch }) => rewritten(fetch, plantProductionRows);
    await planted.page.goto(`${origin}/portal/#/membership?tab=pipeline`, { waitUntil: "domcontentloaded" }).catch(() => {});
    await planted.page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
    await dismissWelcome(planted.page, 3000).catch(() => {});
    await planted.page.waitForTimeout(500);
    await planted.page.evaluate(() => { for (const d of document.querySelectorAll("details:not([open])")) d.open = true; });
    await planted.page.waitForTimeout(150);
    const plantedRow = await planted.page.evaluate(() => [...document.querySelectorAll("tbody tr")].some((tr) => tr.textContent.includes("Alexandria Papadopoulos")));
    await measure(planted.page, "#/membership?tab=pipeline (production-shaped rows)");

    for (const p of problems) console.log(`table-form ${p}`);
    console.log(`table-form: ${totalTables} table(s) measured on ${screens} screen(s) at 1280, ${narrowScreens} seed screen(s) at 800, plus the planted-rows list — ${problems.length} violation(s)`);
    assert.ok(screens >= 10, `the guard visited only ${screens} screen(s) — it did not really walk the portal`);
    assert.ok(totalTables >= 20, `the guard measured only ${totalTables} table(s) — it did not really measure`);
    assert.ok(membershipTables >= 1, "the guard measured no table on the Membership screens — the lists this guard exists for went unmeasured");
    assert.ok(plantedRow, "the planted production-shaped rows never rendered — the Membership lists were not measured under production pressure");
    assert.deepEqual(problems, [], `${problems.length} table(s) do not render as tables at desktop widths:\n${problems.join("\n")}`);
  } finally {
    await browser.close();
  }
});
