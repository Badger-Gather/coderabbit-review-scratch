/* The accessibility gate (WCAG pass, 28 November 2026): axe-core over the scoped journeys — the public
 * submission journey and the portal's core screens — as a standing test-lane gate, so a barrier fixed
 * once cannot silently return. The target is UW–Madison policy UW-519's standard, WCAG 2.1 Level AA,
 * applied without exception (the owner's ruling of 28 November 2026); the scan also runs axe's WCAG 2.2
 * AA tags, the same set ops/a11y.mjs uses. The gate fails on any serious or critical violation; lesser
 * findings are printed with the run, not hidden. The full sweep (ops/a11y.mjs, every page at two
 * widths, plus its keyboard checks) still runs in the scheduled verification run (ops/scheduled.mjs);
 * this gate is the per-commit floor over the journeys that matter most. Fictional data only: the seeded
 * fixtures and one fictional case made by test/flow.mjs. Chromium only — the other browser tests carry
 * the WebKit coverage, and axe's verdicts do not vary by engine. Skipped when Playwright's Chromium is
 * not installed, like every browser-lane file. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor, setSettingRaw } from "./helpers.mjs";
import { newCase, RC } from "./flow.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

let db, site, caseId;

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "paused");
  caseId = (await newCase()).caseId;
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); if (db) await db.close(); await closeAdmin(); });

async function scan(page, target) {
  await page.goto(`${site.origin}${target}`);
  // The portal polls, so its network never idles: settle for load plus a beat, as the page allows.
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(900);
  // The announcement pop-ups a fresh page opens, closed the way ops/a11y.mjs closes them.
  for (let i = 0; i < 6 && (await page.$("dialog.ann-dialog[open]")); i++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  await page.addScriptTag({ content: AXE });
  const res = await page.evaluate(async (tags) => window.axe.run(document, { runOnly: { type: "tag", values: tags } }), TAGS);
  return res.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, target: v.nodes[0] && v.nodes[0].target.join(" ") }));
}

function gate(name, violations) {
  for (const v of violations) console.log(`a11y-gate [${name}] ${v.id} (${v.impact} x${v.nodes}) ${v.target || ""}`);
  const blocking = violations.filter((v) => ["serious", "critical"].includes(v.impact));
  assert.deepEqual(blocking, [], `${name}: serious/critical axe violations`);
}

const opts = { skip: skipUnless("chromium"), timeout: 300000 };

test("a11y gate: the public submission journey has no serious or critical axe violation", opts, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await signedInPage(browser, "");
    gate("home (submission form)", await scan(page, "/"));
    gate("how-it-works", await scan(page, "/how-it-works/"));
    gate("apply", await scan(page, "/apply/index.html"));
    gate("portal-signin", await scan(page, "/portal/#/signin"));
    await context.close();
  } finally { await browser.close(); }
});

test("a11y gate: the portal's core screens have no serious or critical axe violation", opts, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const coord = await signedInPage(browser, await sessionFor(RC));
    await dismissWelcome(coord.page).catch(() => {});
    gate("portal-today", await scan(coord.page, "/portal/#/"));
    gate("portal-queue", await scan(coord.page, "/portal/#/queue?tab=active"));
    gate("portal-case", await scan(coord.page, `/portal/#/cases/${caseId}`));
    await coord.context.close();
    const ops = await signedInPage(browser, await sessionFor("taylor.brooks@example.org"));
    gate("portal-ops-settings", await scan(ops.page, "/portal/#/ops/settings"));
    await ops.context.close();
  } finally { await browser.close(); }
});
