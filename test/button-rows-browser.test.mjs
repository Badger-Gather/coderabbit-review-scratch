/* The rendered half of the split action-row check (the owner's ruling of 3 December 2026:
 * action buttons that belong to one row sit on ONE line — "I should not have to keep asking,
 * stop doing this"; layer 1 is the static scan, ops/check-button-rows.mjs).
 *
 * What it measures: sign in as the seeded administrator, walk the portal screens the shell's
 * own links offer (plus the seeded screens below), and at the standard width measure every
 * button row (.btn-row):
 *   - a row whose own buttons render on more than one line, and
 *   - two button rows standing as consecutive siblings — nothing between them but a status
 *     region, which renders nothing until a save speaks — where every control in both rows
 *     is a button. Those buttons are one action row written as two: the Save / Start a New
 *     Cycle shape in the leadership editor.
 * A row that carries a field, a select or any other control is a working row, not an action
 * row, and is left alone.
 *
 * Report only, like layer 1 and items 11–12 of ops/check.mjs: findings are listed, never
 * asserted — checks report, they never block (owner ruling, 28 November 2026). The only
 * assertions are that the probe really measured (screens visited, rows found, the leadership
 * editor reached), so an empty run cannot pass itself off as a clean one. What it cannot
 * judge — whether a stacked pair is a fault or a deliberate pattern — is why the exceptions
 * below are named, each with its reason, instead of the probe staying silent.
 *
 * The alignment measurement (added 6 December 2026, from the action-row alignment audit):
 * for every buttons-only .btn-row standing in a form, a pop-up or a card, the last button's
 * right edge is compared with the row's own right edge, and a row ending well short of it.
 * A button standing alone in a form, pop-up or card, in no row at all, is measured the
 * same way against its host's right edge — the audit's widest public gap was a bare button.
 * (more than 24px) is reported — unless the row carries .btn-row-end, or one of its buttons
 * carries .btn-push, or the row is named in ALIGNMENT_EXCEPTIONS with its reason (the audit's
 * deliberate placements: a decision pair ruled to the left, an error's one-press fix sitting
 * under the problem it clears, and the like). A lone action, or a Cancel-plus-primary group,
 * belongs at the right of its row (base.css, 25 November 2026); before this measurement no
 * check asked where in the row the buttons sat, so 71 rows stood at the left unreported.
 *
 * Two further passes walk what the administrator's crawl cannot reach: a signed-out pass
 * over the public pages, and a pass over the seeded role screens the accessibility scan
 * (ops/a11y.mjs) enumerates — the supporter, trainee, coordinator, membership, director,
 * operations, editor, purge and forms accounts on their own screens — so the public side
 * and the role-specific states are measured too. All three passes report only.
 *
 * Named exceptions (a recorded decision, not a silence):
 *   (none yet — a pair is excepted here only when a design genuinely keeps it apart, with
 *   the reason written beside it.) */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";
import { INFO_PAGES } from "../site/shared/pages.mjs";

const ADMIN = "priya.natarajan@example.org"; // the seeded administrator: sees the most rows
const MAX_ROUTES = 80;
const EXCEPTIONS = [
  /* { first: "…", second: "…", reason: "…" } — matched on the two rows' first button labels */
];

/* Rows the alignment measurement leaves alone, each a recorded placement, not a silence.
 * Matched on the row's button labels, in order. */
const ALIGNMENT_EXCEPTIONS = [
  { pattern: /^(Move (Up|Down)|Remove( This Section)?)(, (Move (Up|Down)|Remove( This Section)?))*$/,
    reason: "Reorder and item controls (alignment audit, exclusions): they position the item they sit under." },
  { labels: "Select Everyone Still to Check In, Mark Selected as Attended, Mark Selected as No Show",
    reason: "A bulk-action bar over the check-in list (alignment audit, exclusions): it acts on ticked rows and reads as part of the list's toolbar." },
  { labels: "Add Announcement",
    reason: "Placed at the top of the screen on purpose (owner comment, 6 December 2026; alignment audit, exclusions)." },
  { pattern: /^Edit, Preview, Turn (Off|On)$/,
    reason: "Per-card buttons on announcement cards (alignment audit, exclusions): each belongs to the card it sits on." },
  { labels: "Contact Options, Open or Pause Recruitment, Review Automatic Emails",
    reason: "Wizard openers on the recruitment screen (alignment audit, exclusions): an opener is not a form's closing action." },
  { labels: "Add",
    reason: "An add-item control (alignment audit, exclusions): it adds the item it names, it does not close a form." },
  { labels: "Sync Resources, Sync Training, Sync Statuses, Copy All Photos",
    reason: "Peer utility actions folded under the Workbook Sync card: each runs its own sync. The card's closing action is Sync Now, which follows the convention." },
  { labels: "Mail Queue",
    reason: "A navigation link styled as a button, not a form action." },
  { labels: "Only Refused, Only Banned Addresses",
    reason: "Filter toggles over the sign-in list (alignment audit, exclusions): filter rows are working rows, not action rows." },
  { labels: "Add a Passkey",
    reason: "A standing account control that opens the browser's passkey ceremony (an opener), not a form's closing action." },
  { labels: "Open the Homepage in a New Tab, Refresh Now, Edit the Homepage, Edit the Private Response Page",
    reason: "The site editor's page utility row (openers and a refresh), not the editor's Publish row, which follows the convention." },
  { labels: "Use This Image",
    reason: "The site editor's image-picker action: it chooses the image for the field being edited, it does not close a form." },
  { labels: "Reset This Template to Its Default",
    reason: "An editor utility action on the email template, not the editor's Publish row, which follows the convention." },
  { labels: "Try Again, Back to Today",
    reason: "An error state's remedy row (alignment audit, exclusions): alert and status actions sit with the message they answer." },
  { labels: "New email, Saved template",
    reason: "The Write an Email card's two openers (alignment audit, exclusions): an opener is not a closing action; the card's own Send below them follows the convention." },
  { labels: "Select All, Request Forms Redo",
    reason: "The forms-redo bar over the membership list (alignment audit, exclusions): a bulk-action bar acts on the list beneath it and reads as part of its toolbar." },
  { labels: "Send", routeIncludes: "concern",
    reason: "Report a Concern's Send is centred by its own CSS rule (alignment audit, exclusions), deliberately." },
  { labels: "Start Tutorial",
    reason: "The Help screen's tutorial opener (alignment audit, exclusions): an opener is not a form's closing action." },
  { labels: "Fill In Your Onboarding Forms",
    reason: "A call to action leading to the person's own forms (navigation), not a form's closing action." },
  { labels: "Show the welcome message again",
    reason: "It re-opens the welcome pop-up (an opener) from the account page; it closes nothing." },
  { labels: "Review", routeIncludes: "advancement",
    reason: "The per-application opener in the Advancement review list (alignment audit, exclusions): it belongs to the application it sits on." },
  { pattern: /^Send Reminder: /,
    reason: "A per-person reminder action on their own record (alignment audit, exclusions): it belongs to the person it sits on." },
  { labels: "Manage Recruitment Settings in Operation",
    reason: "A navigation link to Operations › Recruitment, styled as a button; not a form action." },
  { labels: "Reset to Default",
    reason: "A site-editor utility action, the same class as the email template's reset; the editor's Publish row follows the convention." },
  { labels: "SPILL", routeIncludes: "tab=theme",
    reason: "The theme editor's sample button in its live preview — a specimen of the theme, not an action." },
  { pattern: /^Start: /,
    reason: "The Settings screens' guided-change openers (alignment audit, exclusions): each card's button opens its own wizard; an opener is not a closing action." },
  { pattern: /^Add (a|an) /,
    reason: "Add-item controls (alignment audit, exclusions): they add the item they name to the list above them." },
  { labels: "Add Section",
    reason: "An add-item control in the editors (alignment audit, exclusions): it adds a section to the form being edited." },
  { pattern: /^\{\{/,
    reason: "The email editor's placeholder chips: item controls that insert the placeholder where the cursor stands." },
  { pattern: /^Open Recruitment Requests/,
    reason: "An opener on the recruitment screen leading to the requests view (navigation), not a closing action." },
];

/* An alignment finding is excepted when a named exception matches its labels exactly,
 * or matches its pattern — and, where the exception names one, the screen it was found on. */
const alignmentExcepted = (f, route = "") => ALIGNMENT_EXCEPTIONS.some((x) =>
  ((x.labels && x.labels === f.labels.join(", ")) || (x.pattern && x.pattern.test(f.labels.join(", "))))
  && (!x.routeIncludes || route.includes(x.routeIncludes)));

let db, site, origin;

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  site = await serveSite(handle);
  origin = site.origin;
});
after(async () => { if (site) await site.close(); if (db) await db.close(); await closeAdmin(); });

/* Runs in the page: measure every button row on the screen. Returns plain data only. */
function measurePage() {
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
  const label = (b) => (b.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
  const buttonsOf = (row) => [...row.querySelectorAll("button, a.btn")]
    .filter((b) => visible(b) && b.closest(".btn-row") === row);
  const buttonsOnly = (row) => {
    if (row.querySelector("input, select, textarea, fieldset")) return false;
    const buttons = buttonsOf(row);
    if (!buttons.length) return false;
    // Every visible direct child is a button, or a plain wrapper holding only buttons.
    for (const child of row.children) {
      if (!visible(child)) continue;
      if (child.matches("button, a.btn")) continue;
      const inner = [...child.querySelectorAll("button, a.btn")].filter((b) => visible(b));
      if (inner.length && child.querySelectorAll("*").length === inner.length) continue;
      return false;
    }
    return true;
  };
  let measured = 0, actionRows = 0;
  const findings = [];
  for (const row of document.querySelectorAll(".btn-row")) {
    if (!visible(row) || !inFlow(row)) continue;
    if (row.closest("table")) continue; // a row inside a table cell is spaced by the cell
    const buttons = buttonsOf(row);
    if (!buttons.length) continue;
    measured++;
    const tops = [...new Set(buttons.map((b) => Math.round(b.getBoundingClientRect().top)))];
    if (buttons.length > 1 && Math.max(...tops) - Math.min(...tops) > 2) {
      findings.push({ kind: "wrapped", first: label(buttons[0]), labels: buttons.map(label) });
    }
    if (!buttonsOnly(row)) continue;
    actionRows++;
    // Alignment: the last button against the row's own right edge (see the header). A row
    // whose buttons wrap is the wrapped finding above, not this one; per-item rows
    // (.row-actions) belong to the item they sit on and are out of scope, as are rows
    // outside a form, a pop-up or a card.
    const wrapped = buttons.length > 1 && Math.max(...tops) - Math.min(...tops) > 2;
    if (!wrapped && !row.classList.contains("row-actions") && !row.classList.contains("btn-row-end")
      && !buttons.some((b) => b.classList.contains("btn-push")) && row.closest("form, dialog, .card")) {
      const cs = getComputedStyle(row);
      const edge = row.getBoundingClientRect().right - (parseFloat(cs.paddingRight) || 0) - (parseFloat(cs.borderRightWidth) || 0);
      const gap = Math.round(edge - buttons[buttons.length - 1].getBoundingClientRect().right);
      if (gap > 24) findings.push({ kind: "short", first: label(buttons[0]), labels: buttons.map(label), gap });
    }
    let sib = row.nextElementSibling;
    while (sib && (!visible(sib) || !inFlow(sib))) sib = sib.nextElementSibling;
    if (!sib || !sib.classList || !sib.classList.contains("btn-row")) continue;
    if (!buttonsOnly(sib)) continue;
    const sibButtons = buttonsOf(sib);
    findings.push({ kind: "stacked", first: label(buttons[0]), second: label(sibButtons[0]), labels: buttons.map(label), secondLabels: sibButtons.map(label) });
  }
  // Bare closing actions: a button standing alone in a form, pop-up or card, in no row
  // at all, is measured against its host's right edge the same way — the records page's
  // "Email Me a Link" stood like this, a bare button at its form's left, and a row-only
  // scan cannot see it.
  for (const btn of document.querySelectorAll("button, a.btn")) {
    if (!visible(btn) || !inFlow(btn)) continue;
    if (!label(btn)) continue; // a closing action carries words; an unlabelled button is an icon control
    if (btn.closest(".btn-row, table, nav, header, label")) continue;
    if (btn.closest("[id*='captcha' i], [class*='captcha' i]")) continue; // the human-check widget's own buttons stand with their widget
    const host = btn.closest("form, dialog, .card");
    if (!host) continue;
    // Alone on its own line: no sibling in its parent element is another button. (A
    // captcha widget elsewhere in the same form carries its own buttons; they are
    // nested in their own box and do not make this button a row.)
    const parent = btn.parentElement;
    if (!parent) continue;
    if ([...parent.children].some((el) => el !== btn && el.matches("button, a.btn") && visible(el))) continue;
    measured++;
    actionRows++;
    const cs = getComputedStyle(host);
    const edge = host.getBoundingClientRect().right - (parseFloat(cs.paddingRight) || 0) - (parseFloat(cs.borderRightWidth) || 0);
    const gap = Math.round(edge - btn.getBoundingClientRect().right);
    if (gap > 24) findings.push({ kind: "short", first: label(btn), labels: [label(btn)], gap });
  }
  return { measured, actionRows, findings };
}

test("button rows: rendered action rows on one line, reported not gated", { skip: skipUnless("chromium"), timeout: 900000 }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page } = await signedInPage(browser, await sessionFor(ADMIN));
    const seen = new Set();
    // Seeded with the screens link-crawling alone does not reach: the leadership editor is
    // chosen from a picker, not an anchor, and it carries the pair this check exists for.
    const seeds = ["#/content?tab=forms&form=leadership_coordinator", "#/content?tab=forms&form=leadership_associate_director", "#/", "#/write", "#/ops/settings"];
    const queue = [...seeds];
    const allFindings = [];
    let totalMeasured = 0, totalActionRows = 0, leadershipRows = 0;
    while (queue.length && seen.size < MAX_ROUTES) {
      const route = queue.shift();
      const key = route.split("?")[0];
      const isSeed = seeds.includes(route);
      if (!isSeed && seen.has(key)) continue;
      seen.add(key);
      await page.goto(`${origin}/portal/${route}`, { waitUntil: "domcontentloaded" }).catch(() => {});
      await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
      await dismissWelcome(page, 3000).catch(() => {});
      await page.waitForTimeout(400);
      const links = await page.evaluate(() => [...document.querySelectorAll('a[href^="#/"]')]
        .map((a) => a.getAttribute("href")).filter((h) => h && !/signout|log-?out/i.test(h)));
      for (const h of links) if (!seen.has(h.split("?")[0])) queue.push(h);
      // Open folds so rows inside them are measured too.
      await page.evaluate(() => { for (const d of document.querySelectorAll("details:not([open])")) d.open = true; });
      await page.waitForTimeout(150);
      const { measured, actionRows, findings } = await page.evaluate(measurePage);
      totalMeasured += measured;
      totalActionRows += actionRows;
      if (route.includes("leadership_")) leadershipRows += measured;
      for (const f of findings) {
        if (f.kind === "stacked" && EXCEPTIONS.some((x) => x.first === f.first && x.second === f.second)) continue;
        if (f.kind === "short" && alignmentExcepted(f, route)) continue;
        allFindings.push({ route, ...f });
      }
    }
    const deduped = [...new Map(allFindings.map((f) => [`${f.route}|${f.kind}|${f.labels.join(", ")}|${f.second || ""}`, f])).values()];
    for (const f of deduped) {
      if (f.kind === "wrapped") console.log(`button-row [${f.route}] one row's buttons render on separate lines: "${f.labels.join(", ")}"`);
      else if (f.kind === "short") console.log(`button-row [${f.route}] an action row ends ${f.gap}px short of its right edge: "${f.labels.join(", ")}"`);
      else console.log(`button-row [${f.route}] two action rows are stacked: "${f.labels.join(", ")}" and "${f.secondLabels.join(", ")}" belong on one line`);
    }
    console.log(`button-rows: ${totalMeasured} button row(s) measured (${totalActionRows} action row(s)) on ${seen.size} screen(s), ${deduped.length} finding(s)`);
    assert.ok(seen.size >= 10, `the probe visited only ${seen.size} screen(s) — it did not really walk the portal`);
    assert.ok(totalMeasured >= 30, `the probe measured only ${totalMeasured} button row(s) — it did not really measure`);
    assert.ok(leadershipRows >= 1, "the probe never measured a row in the leadership editor — it did not reach the screen this check exists for");
  } finally {
    await browser.close();
  }
});

/* One visit, measured the same way in every pass: arrive, let the page settle, open its
 * folds, measure its rows. */
async function measureVisit(page, url, waitSelector = null) {
  await page.goto(url, { waitUntil: "domcontentloaded" }).catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
  // A page drawn by script from its bundle (the records page) can settle its network
  // before its form stands; where a pass names a selector, wait for the thing measured.
  if (waitSelector) await page.waitForSelector(waitSelector, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(400);
  await page.evaluate(() => { for (const d of document.querySelectorAll("details:not([open])")) d.open = true; });
  await page.waitForTimeout(150);
  return page.evaluate(measurePage);
}

function reportFindings(tag, allFindings) {
  const deduped = [...new Map(allFindings.map((f) => [`${f.route}|${f.kind}|${f.labels.join(", ")}|${f.second || ""}`, f])).values()];
  for (const f of deduped) {
    if (f.kind === "wrapped") console.log(`button-row [${tag} ${f.route}] one row's buttons render on separate lines: "${f.labels.join(", ")}"`);
    else if (f.kind === "short") console.log(`button-row [${tag} ${f.route}] an action row ends ${f.gap}px short of its right edge: "${f.labels.join(", ")}"`);
    else console.log(`button-row [${tag} ${f.route}] two action rows are stacked: "${f.labels.join(", ")}" and "${f.secondLabels.join(", ")}" belong on one line`);
  }
  return deduped;
}

function keepFinding(f, route = "") {
  if (f.kind === "stacked" && EXCEPTIONS.some((x) => x.first === f.first && x.second === f.second)) return false;
  if (f.kind === "short" && alignmentExcepted(f, route)) return false;
  return true;
}

test("button rows: signed-out pass over the public pages, reported not gated", { skip: skipUnless("chromium"), timeout: 600000 }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "en-US", timezoneId: "America/Chicago" });
    const page = await context.newPage();
    // The public pages the accessibility scan enumerates (ops/a11y.mjs, its signed-out
    // entries): the home page, every information page, the apply and status pages, the
    // records pages, the invalid-link states of the response and join pages, and the
    // portal's own signed-out screens.
    const pages = ["/", ...INFO_PAGES.map((p) => p.path), "/apply/", "/status/",
      "/records-d5zqrrql6dlk05jwj9/index.html",
      "/response/#t=not-a-real-token-for-the-alignment-probe-0000",
      "/join/#t=not-a-real-token-for-the-alignment-probe-0000",
      "/portal/#/signin", "/portal/#/set-password"];
    const allFindings = [];
    let totalMeasured = 0, totalActionRows = 0, recordsRows = 0;
    for (const p of pages) {
      const { measured, actionRows, findings } = await measureVisit(page, `${origin}${p}`, p.startsWith("/records") ? "form button" : null);
      totalMeasured += measured;
      totalActionRows += actionRows;
      if (p.startsWith("/records")) recordsRows += measured;
      for (const f of findings) if (keepFinding(f, p)) allFindings.push({ route: p, ...f });
    }
    const deduped = reportFindings("public", allFindings);
    console.log(`button-rows (public): ${totalMeasured} button row(s) measured (${totalActionRows} action row(s)) on ${pages.length} page(s), ${deduped.length} finding(s)`);
    assert.ok(recordsRows >= 1, "the signed-out pass never measured a row on the records page — it did not reach the screen this pass exists for");
    assert.ok(totalMeasured >= 5, `the signed-out pass measured only ${totalMeasured} button row(s) — it did not really measure`);
    await context.close();
  } finally {
    await browser.close();
  }
});

/* The seeded role screens, mirroring the portal entries of the accessibility scan's
 * enumeration (ops/a11y.mjs): each account on the screens its own role opens. States the
 * scan builds by driving the API (a case mid-flow, an applicant mid-review) are reached by
 * the administrator's crawl above through the shell's links; this pass covers the screens
 * a plain address reaches. */
const ROLE_SCREENS = [
  ["alex.moreno@example.org", ["#/", "#/assignments", "#/announcements", "#/directory"]],
  ["harper.quinn@example.org", ["#/", "#/practice"]],
  ["jordan.rivera@example.org", ["#/", "#/local-resources", "#/queue?tab=active", "#/triage", "#/coverage", "#/practice-review", "#/account"]],
  ["morgan.lee@example.org", ["#/training-sessions", "#/practice-send", "#/membership", "#/membership?tab=recruitment", "#/ops/recruitment", "#/applicants?tab=overview", "#/applicants?tab=checkin", "#/applicants?tab=responses", "#/people", "#/reminders", "#/held", "#/applicants"]],
  ["priya.natarajan@example.org", ["#/membership?tab=recruitment", "#/ops/recruitment", "#/leadership"]],
  ["taylor.brooks@example.org", ["#/", "#/ops", "#/ops/health", "#/mail", "#/ops/announcements", "#/ops/roles", "#/ops/settings", "#/setup", "#/ops/signins"]],
  ["casey.kim@example.org", ["#/", "#/content?tab=site", "#/content?tab=theme", "#/content?tab=email", "#/content?tab=forms"]],
  ["avery.chen@example.org", ["#/purge"]],
  ["jules.bennett@example.org", ["#/myforms", "#/myforms/topic_form"]],
  ["sam.okafor@example.org", ["#/"]],
];

test("button rows: seeded role screens, reported not gated", { skip: skipUnless("chromium"), timeout: 900000 }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const allFindings = [];
    let totalMeasured = 0, totalActionRows = 0, screens = 0;
    for (const [email, routes] of ROLE_SCREENS) {
      const { context, page } = await signedInPage(browser, await sessionFor(email));
      for (const route of routes) {
        const { measured, actionRows, findings } = await measureVisit(page, `${origin}/portal/${route}`);
        screens++;
        totalMeasured += measured;
        totalActionRows += actionRows;
        for (const f of findings) if (keepFinding(f, route)) allFindings.push({ route: `${email} ${route}`, ...f });
      }
      await context.close();
    }
    const deduped = reportFindings("role", allFindings);
    console.log(`button-rows (roles): ${totalMeasured} button row(s) measured (${totalActionRows} action row(s)) on ${screens} screen(s), ${deduped.length} finding(s)`);
    assert.ok(screens >= 30, `the role pass visited only ${screens} screen(s) — it did not really walk the roles`);
    assert.ok(totalMeasured >= 30, `the role pass measured only ${totalMeasured} button row(s) — it did not really measure`);
  } finally {
    await browser.close();
  }
});
