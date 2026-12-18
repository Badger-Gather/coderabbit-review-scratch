/* The rendered half of the clipped-content check (the owner, 4 December 2026, over a
 * screenshot of Supporters › Membership › Onboarding: "Next step should not be cut off
 * like that, prevent this from happening again"; layer 1 is the static safeguard scan,
 * ops/check-clipped.mjs).
 *
 * What it measures: sign in as the seeded administrator and walk the portal screens the
 * shell's own links offer, at the standard width (1280, test/browser-site.mjs). On each
 * screen, every list table (.table-wrap) whose content is wider than its box — the box
 * scrolls sideways, so the last column stands past the right edge, out of sight until
 * someone scrolls the box itself — is reported, naming the screen, the table and its
 * last column. Any other element in the main column that clips its own content
 * (overflow-x: hidden with more content than fits) is reported the same way; a one-line
 * shortening drawn with its ellipsis is a design, not a clip, and is left alone.
 *
 * The seeded rows are short, and short rows fit: the fault the owner screenshotted came
 * from ordinary production content (a long name and address, a missed-training stage,
 * an application from August), which the seeded list has no stand-in for. So the
 * Onboarding list is measured a second time with production-shaped rows planted in
 * the pipeline reply — a supporter who missed training, with the long name and address
 * from the owner's screenshot (and an applicant at the same stage, on a reply that
 * carries applications) — and any table they push past its box is reported like any
 * other.
 *
 * The same walk measures pills (the owner, 5 December 2026, over the Onboarding list's
 * readiness chips standing as tall ovals): every visible chip, badge, wizard chip and
 * perm chip on every screen walked, the Onboarding list under its planted rows
 * included. A pill standing taller than one line of its own text — its words wrapped
 * inside it — is reported, naming the screen and the pill's words. A pill shortened
 * with an ellipsis is a design, not a wrap, and is left alone. This is the site-wide
 * half of the pill rule; the static half (no stylesheet lets a chip wrap inside a
 * table) is ops/check-clipped.mjs.
 *
 * The walk also measures action buttons (the owner, 6 December 2026, over the same
 * list's "Send Practice SPILL" button cut off at the table's right edge: "it is not
 * permissible to have the button go off the edge"): every visible button in the main
 * column, at the standard width and again at phone width (390, a shorter walk over
 * the same seeds, the planted rows on the Onboarding list again). A button whose
 * right edge stands past its table box's right edge — inside the box's scroll area,
 * out of sight until the box is scrolled — or past the screen's own edge is reported,
 * naming the screen and the button's words. This is the rendered half of the
 * button-edge rule; its static half (the safeguards the fix stands on) is
 * ops/check-clipped.mjs.
 *
 * Report only, like layer 1 and items 11-12 of ops/check.mjs: findings are listed,
 * never asserted — checks report, they never block (owner ruling, 28 November 2026).
 * The only assertions are that the probe really measured (screens visited, tables
 * found, pills found, the planted rows rendered), so an empty run cannot pass itself
 * off as a clean one.
 *
 * Named exceptions (a recorded decision, not a silence):
 *   (none yet — a table that is wide on purpose at the standard width is excepted
 *   here only with the reason written beside it.) */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, rewritten, dismissWelcome } from "./browser-site.mjs";

const ADMIN = "priya.natarajan@example.org"; // the seeded administrator: sees the most lists
const MAX_ROUTES = 80;
const EXCEPTIONS = [
  /* { route: "#/…", caption: "…", reason: "…" } — matched on the screen and the table's caption */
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

/* Production-shaped rows planted in the pipeline reply (the owner's screenshot,
 * 4 December 2026): a long name, a long address, an application from August, last
 * active 54 days ago, every onboarding step still owed. Cloned from the reply's own
 * rows, so every field the list reads is present and shaped as the server shapes it.
 * The seeded reply carries no applications, so the applicant clone plants only on a
 * reply that has one; the supporter clone always plants. */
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

/* Runs in the page: measure every table box, anything else in the main column that
 * clips its own content, every pill standing taller than one line, and every action
 * button standing past its table box's or the screen's right edge. Returns plain
 * data only. */
function measurePage() {
  const visible = (el) => {
    if (!el || el.nodeType !== 1) return false;
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const tables = [];
  for (const wrap of document.querySelectorAll(".table-wrap")) {
    if (!visible(wrap)) continue;
    const table = wrap.querySelector("table");
    if (!table) continue;
    const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent.trim());
    tables.push({
      caption: (table.querySelector("caption") || {}).textContent || "",
      over: wrap.scrollWidth - wrap.clientWidth,
      last: heads[heads.length - 1] || "",
    });
  }
  const clipped = [];
  const main = document.querySelector(".portal-main") || document.body;
  for (const el of main.querySelectorAll("*")) {
    if (!visible(el)) continue;
    if (el.closest(".table-wrap")) continue; // a table is measured as a table, above
    if (el.classList && el.classList.contains("visually-hidden")) continue;
    const s = getComputedStyle(el);
    if (s.overflowX !== "hidden") continue;
    if (s.textOverflow === "ellipsis") continue; // a deliberate one-line shortening, drawn with its dots
    if (el.scrollWidth > el.clientWidth + 1) {
      clipped.push({
        what: `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : ""}`,
        text: (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40),
        over: el.scrollWidth - el.clientWidth,
      });
    }
  }
  const pills = [];
  let pillsSeen = 0;
  for (const el of main.querySelectorAll(".chip, .badge, .wizard-chip, .perm-chip")) {
    if (!visible(el)) continue;
    if (el.classList.contains("visually-hidden")) continue;
    const s = getComputedStyle(el);
    if (s.textOverflow === "ellipsis") continue; // a deliberate one-line shortening, drawn with its dots
    pillsSeen++;
    const line = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.4;
    const r = el.getBoundingClientRect();
    if (line > 0 && r.height > line * 1.6) {
      pills.push({
        what: `${el.tagName.toLowerCase()}${typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/).join(".") : ""}`,
        text: (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40),
        height: Math.round(r.height),
        line: Math.round(line),
      });
    }
  }
  const buttons = [];
  let buttonsSeen = 0;
  for (const el of main.querySelectorAll("button, .btn")) {
    if (!visible(el)) continue;
    if (el.classList && el.classList.contains("visually-hidden")) continue;
    buttonsSeen++;
    const r = el.getBoundingClientRect();
    const what = `${el.tagName.toLowerCase()}${typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/).join(".") : ""}`;
    const text = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
    if (r.right > window.innerWidth + 1) {
      buttons.push({ what, text, edge: "screen", over: Math.round(r.right - window.innerWidth) });
      continue;
    }
    const wrap = el.closest(".table-wrap");
    if (wrap) {
      const wr = wrap.getBoundingClientRect();
      // The box's visible right edge is its border box less the 2px border: a button
      // past it stands in the box's scroll area, out of sight.
      const over = Math.round(r.right - (wr.right - 2));
      if (over > 1) buttons.push({ what, text, edge: "box", over });
    }
  }
  return { tables, clipped, pills, pillsSeen, buttons, buttonsSeen };
}

test("clipped content and button edges: tables, clipped elements and buttons past their edge, reported not gated", { skip: skipUnless("chromium"), timeout: 900000 }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const findings = [];
    let totalTables = 0;
    let totalPills = 0;
    let totalButtons = 0;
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
        const { tables, clipped, pills, pillsSeen, buttons, buttonsSeen } = await page.evaluate(measurePage);
        totalTables += tables.length;
        totalPills += pillsSeen;
        totalButtons += buttonsSeen;
        for (const t of tables) {
          if (t.over <= 1) continue;
          if (EXCEPTIONS.some((x) => x.route === route && x.caption === t.caption)) continue;
          findings.push({ route: tag + route, kind: "table", ...t });
        }
        for (const c of clipped) findings.push({ route: tag + route, kind: "element", ...c });
        for (const p of pills) findings.push({ route: tag + route, kind: "pill", ...p });
        for (const b of buttons) findings.push({ route: tag + route, kind: "button", ...b });
      }
      return seen.size;
    };

    const plain = await signedInPage(browser, await sessionFor(ADMIN));
    const screens = await walk(plain.page, ["#/membership?tab=pipeline", "#/membership?tab=active", "#/directory", "#/", "#/ops/settings"]);

    // The Onboarding list again, with the production-shaped rows planted.
    const planted = await signedInPage(browser, await sessionFor(ADMIN));
    planted.hooks["member.pipeline"] = ({ fetch }) => rewritten(fetch, plantProductionRows);
    await planted.page.goto(`${origin}/portal/#/membership?tab=pipeline`, { waitUntil: "domcontentloaded" }).catch(() => {});
    await planted.page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
    await dismissWelcome(planted.page, 3000).catch(() => {});
    await planted.page.waitForTimeout(500);
    await planted.page.evaluate(() => { for (const d of document.querySelectorAll("details:not([open])")) d.open = true; });
    await planted.page.waitForTimeout(150);
    const plantedRow = await planted.page.evaluate(() => [...document.querySelectorAll("tbody tr")].some((tr) => tr.textContent.includes("Alexandria Papadopoulos")));
    const pm = await planted.page.evaluate(measurePage);
    totalTables += pm.tables.length;
    totalPills += pm.pillsSeen;
    totalButtons += pm.buttonsSeen;
    for (const t of pm.tables) {
      if (t.over <= 1) continue;
      findings.push({ route: "#/membership?tab=pipeline (production-shaped rows)", kind: "table", ...t });
    }
    for (const p of pm.pills) findings.push({ route: "#/membership?tab=pipeline (production-shaped rows)", kind: "pill", ...p });
    for (const b of pm.buttons) findings.push({ route: "#/membership?tab=pipeline (production-shaped rows)", kind: "button", ...b });

    // The same seeds at phone width (390), the planted rows on the Onboarding list
    // again: the edge rule bites hardest where the screen is narrowest.
    const phone = await signedInPage(browser, await sessionFor(ADMIN), { width: 390, height: 844 });
    phone.hooks["member.pipeline"] = ({ fetch }) => rewritten(fetch, plantProductionRows);
    const phoneScreens = await walk(phone.page, ["#/membership?tab=pipeline", "#/membership?tab=active", "#/directory", "#/", "#/ops/settings"], { maxRoutes: 20, tag: "390px " });

    const deduped = [...new Map(findings.map((f) => [`${f.route}|${f.kind}|${f.caption || f.what || ""}|${f.text || ""}`, f])).values()];
    for (const f of deduped) {
      if (f.kind === "table") console.log(`clipped [${f.route}] the table "${f.caption}" is ${f.over}px wider than its box — its last column ("${f.last}") stands past the right edge`);
      else if (f.kind === "pill") console.log(`clipped [${f.route}] a ${f.what} wraps its words ("${f.text}") — it stands ${f.height}px tall on a ${f.line}px line`);
      else if (f.kind === "button") console.log(`button-edge [${f.route}] a ${f.what} ("${f.text}") stands ${f.over}px past its ${f.edge === "screen" ? "screen's" : "table box's"} right edge`);
      else console.log(`clipped [${f.route}] a ${f.what} clips its content ("${f.text}") — ${f.over}px past its right edge`);
    }
    console.log(`clipped-content: ${totalTables} table(s) measured on ${screens} screen(s) plus the planted-rows list and ${phoneScreens} phone-width screen(s), ${totalPills} pill(s) measured, ${totalButtons} button(s) measured, ${deduped.length} finding(s)`);
    assert.ok(screens >= 10, `the probe visited only ${screens} screen(s) — it did not really walk the portal`);
    assert.ok(phoneScreens >= 5, `the phone-width walk visited only ${phoneScreens} screen(s) — it did not really walk the portal`);
    assert.ok(totalTables >= 20, `the probe measured only ${totalTables} table(s) — it did not really measure`);
    assert.ok(totalPills >= 20, `the probe measured only ${totalPills} pill(s) — it did not really measure pills`);
    assert.ok(totalButtons >= 20, `the probe measured only ${totalButtons} button(s) — it did not really measure buttons`);
    assert.ok(plantedRow, "the planted production-shaped rows never rendered — the Onboarding list was not measured under production pressure");
  } finally {
    await browser.close();
  }
});
