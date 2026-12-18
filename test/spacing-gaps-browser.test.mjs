/* The rendered half of the spacing check (the spacing audit of 3 December 2026, prevention
 * layer 2; layer 1 is the static scan, ops/check-spacing.mjs).
 *
 * What it measures: sign in as the seeded administrator, walk the portal screens the shell's
 * own links offer, and inside every card measure the rendered gap between each visible control
 * row (.btn-row, .segmented, .tab-bar, .tabbar, .list-bar, .filter-bar, .step-foot) and its next
 * visible sibling. A gap under 12px (--s3, the smallest gap the portal puts between a control
 * row and what follows it) before a field, a label, a heading, a list, a table or another
 * control row is printed as a finding. This layer exists for the shapes the static scan cannot
 * see: rows assembled by appendChild, rows whose sibling is chosen at run time, wrappers a
 * helper inserts.
 *
 * Report only, like layer 1 and items 11–12 of ops/check.mjs: findings are listed, never
 * asserted — checks report, they never block (owner ruling, 28 November 2026). The one
 * assertion is that the probe really measured (screens visited, rows found), so an empty run
 * cannot pass itself off as a clean one. What it cannot judge — whether a tight gap is a fault
 * or a deliberate compact pattern — is why the exceptions below are named, each with its reason,
 * instead of the probe staying silent.
 *
 * Named exceptions (a recorded decision, not a silence):
 *   - Tab strips (.tab-bar, .tabbar, .tabs-row): their own rhythm is 18px, larger than the
 *     pattern, never a crowding fault (the audit's named exception).
 *   The audit also named the content editor image control's 4px grid as a possible exception
 *   if the fix batch kept it; the fix batch did not keep it — the row inside the grid carries
 *   its own 12px margin, so the rendered gap is the control's 16px rhythm and no exception
 *   is carried for it. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

const ADMIN = "priya.natarajan@example.org"; // the seeded administrator: sees the most control rows
const ROWS = ".btn-row, .segmented, .tab-bar, .tabbar, .list-bar, .filter-bar, .step-foot";
const MAX_ROUTES = 80;

let db, site, origin;

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  site = await serveSite(handle);
  origin = site.origin;
});
after(async () => { if (site) await site.close(); if (db) await db.close(); await closeAdmin(); });

/* Runs in the page: measure every control row in every card. Returns plain data only. */
function measurePage() {
  const ROW_SEL = ".btn-row, .segmented, .tab-bar, .tabbar, .list-bar, .filter-bar, .step-foot";
  const visible = (el) => {
    if (!el || el.nodeType !== 1) return false;
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const inFlow = (el) => {
    const p = getComputedStyle(el).position;
    return p !== "absolute" && p !== "fixed";
  };
  const kindOf = (el) => {
    if (el.matches(ROW_SEL)) return "control row";
    if (el.matches(".field, fieldset, input, select, textarea")) return "field";
    if (el.matches("label, legend, .field-label")) return "label";
    if (el.matches("h2, h3, h4")) return "heading";
    if (el.matches("ul, ol")) return "list";
    if (el.matches("table, .table-wrap")) return "table";
    return null;
  };
  const describe = (el) => {
    const cls = (el.getAttribute("class") || "").trim().split(/\s+/).filter(Boolean).slice(0, 3).join(" .");
    const text = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
    return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""}${text ? ` "${text}"` : ""}`;
  };
  // Whether nothing visible stands between this element and the end of its card: the
  // element and every wrapper around it up to the card are each the last in theirs.
  const endsCard = (el, card) => {
    let n = el;
    while (n && n !== card) {
      let s = n.nextElementSibling;
      while (s && (!visible(s) || !inFlow(s))) s = s.nextElementSibling;
      if (s) return false;
      n = n.parentElement;
    }
    return true;
  };
  let measured = 0;
  const findings = [];
  for (const card of document.querySelectorAll(".card")) {
    if (!visible(card)) continue;
    for (const row of card.querySelectorAll(ROW_SEL)) {
      if (!visible(row) || !inFlow(row)) continue;
      if (row.closest("table")) continue; // a row inside a table cell is spaced by the cell
      let sib = row.nextElementSibling;
      while (sib && (!visible(sib) || !inFlow(sib))) sib = sib.nextElementSibling;
      if (!sib) {
        // A row that ends its card has no next sibling: what follows it is the card's own
        // bottom edge, and the whitespace to that edge is the gap that matters there.
        // (Settings cards have ended with their action row since the settings wizards
        // moved the editing into dialogs; before that, the editor stood under the row
        // and the row was measured against it. Without this, the probe measures almost
        // none of the settings rows it was built around.)
        if (!endsCard(row, card)) continue;
        const border = parseFloat(getComputedStyle(card).borderBottomWidth) || 0;
        const gap = Math.round((card.getBoundingClientRect().bottom - border - row.getBoundingClientRect().bottom) * 10) / 10;
        measured++;
        if (gap >= 12) continue;
        if (row.matches(".tab-bar, .tabbar, .tabs-row")) continue; // named exception: tab strips
        findings.push({ row: describe(row), sibling: "the card's bottom edge", kind: "card edge", gap });
        continue;
      }
      const kind = kindOf(sib);
      if (!kind) continue;
      measured++;
      const gap = Math.round((sib.getBoundingClientRect().top - row.getBoundingClientRect().bottom) * 10) / 10;
      if (gap >= 12) continue;
      if (row.matches(".tab-bar, .tabbar, .tabs-row")) continue; // named exception: tab strips
      findings.push({ row: describe(row), sibling: describe(sib), kind, gap });
    }
  }
  return { measured, findings };
}

test("spacing gaps: rendered control-row gaps, reported not gated", { skip: skipUnless("chromium"), timeout: 900000 }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page } = await signedInPage(browser, await sessionFor(ADMIN));
    const seen = new Set();
    // Seeded with the screens link-crawling alone does not reach: Write an Email hangs off a
    // button in the Mail queue, not an anchor, and Settings is the audit's densest ground.
    const queue = ["#/", "#/write", "#/ops/settings"];
    const allFindings = [];
    let totalMeasured = 0;
    while (queue.length && seen.size < MAX_ROUTES) {
      const route = queue.shift();
      const key = route.split("?")[0];
      if (seen.has(key)) continue;
      seen.add(key);
      await page.goto(`${origin}/portal/${route}`, { waitUntil: "domcontentloaded" }).catch(() => {});
      await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
      await dismissWelcome(page, 3000).catch(() => {});
      // Offer every screen this screen links to; hash routes are views, never actions.
      const links = await page.evaluate(() => [...document.querySelectorAll('a[href^="#/"]')]
        .map((a) => a.getAttribute("href")).filter((h) => h && !/signout|log-?out/i.test(h)));
      for (const h of links) if (!seen.has(h.split("?")[0])) queue.push(h);
      // Open folds so rows inside them are measured too.
      await page.evaluate(() => { for (const d of document.querySelectorAll("details:not([open])")) d.open = true; });
      await page.waitForTimeout(150);
      const { measured, findings } = await page.evaluate(measurePage);
      totalMeasured += measured;
      for (const f of findings) allFindings.push({ route: key, ...f });
    }
    const deduped = [...new Map(allFindings.map((f) => [`${f.route}|${f.row}|${f.sibling}`, f])).values()];
    for (const f of deduped) {
      console.log(`spacing-gap [${f.route}] ${f.row} sits ${f.gap}px above ${f.kind} ${f.sibling} (pattern: 12px or more)`);
    }
    console.log(`spacing-gaps: ${totalMeasured} control row(s) measured on ${seen.size} screen(s), ${deduped.length} finding(s)`);
    assert.ok(seen.size >= 10, `the probe visited only ${seen.size} screen(s) — it did not really walk the portal`);
    assert.ok(totalMeasured >= 40, `the probe measured only ${totalMeasured} control row(s) — it did not really measure`);
  } finally {
    await browser.close();
  }
});
