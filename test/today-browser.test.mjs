/* Today in a real browser, Chromium and WebKit (Safari's engine): urgent work drawn above the ordinary list, the lead
 * step on the first urgent card, the server's order kept within each group on the opening view, every filter and the empty states,
 * the take and open buttons,
 * and a signed-out link to a filter coming back to it after sign-in. From e72f1f5 until this test the page threw before
 * drawing anything whenever urgent work was listed: `lead` was read before it was set. Fictional SPILLs only. Skipped
 * for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, sql, api, setSettingRaw, sessionFor } from "./helpers.mjs";
import { newCase, RC, screenAndClear } from "./flow.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";
import { localDay, zonedInstant } from "../site/shared/time.mjs";

let db, site, origin, cookie;

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle); origin = site.origin;
  cookie = await sessionFor(RC);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

/* What Today shows: the urgent strip, the ordinary groups, which card carries the lead (primary) step, the empty state,
 * and whether the page failed instead. */
const readToday = (page) => page.evaluate(() => {
  const keys = (sel) => [...document.querySelectorAll(sel)].map((c) => c.dataset.key);
  return {
    failed: document.querySelector(".today-list") ? false : document.querySelector("main h1")?.textContent.trim() || true,
    urgent: keys(".today-urgent .task-card"),
    urgentHeading: document.querySelector("#today-urgent-h")?.textContent.trim() || null,
    rest: keys(".today-group .task-card"),
    leads: [...document.querySelectorAll(".today-list .task-card")].filter((c) => c.querySelector(".task-actions a.btn-primary")).map((c) => c.dataset.key),
    empty: document.querySelector(".today-empty h2")?.textContent.trim() || null,
    pressed: [...document.querySelectorAll(".today-filters .segmented-btn")].map((b) => b.getAttribute("aria-pressed")),
  };
});

/* The server's order of the work to do; on screen the work is grouped by area (work-ui.js › AREAS): the page
 * opens on By Category (the owner, 3 December 2026), which keeps the server's order inside a group, except
 * that SPILL INBOX draws its workflow stages first, in their order, and the rest after. Urgent work stands
 * twice (the owner, 6 December 2026): in the urgent strip, and in its own place in its section — the drawn
 * order the helpers below compute counts it in both. The First Received order, one press of the sort button
 * away, is exercised by the sort test below. */
async function serverOrder() {
  const r = await api("work.today", {}, { cookie });
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.items.filter((x) => x.state === "action");
}
/* The order the sections draw a set of items in, and the lead steps that order carries: the first card of
 * the urgent strip and the first card of every section (the owner, 6 December 2026) — inside SPILLs, the
 * first card of every workflow-stage section too (the owner, 6 December 2026, the stage sections included).
 * Both are computed from the server's own answer, with the stage order read from the served work-ui.js
 * like AREAS is. */
const drawnList = (a, stages, items) => {
  const g = items.filter((x) => x.area === a);
  if (a !== "spills") return g;
  return [...stages.flatMap((k) => g.filter((x) => x.kind === k)), ...g.filter((x) => !stages.includes(x.kind))];
};
const drawnOrder = (areas, stages, items) => areas.flatMap((a) => drawnList(a, stages, items)).map((x) => x.key);
const expectedLeads = (areas, stages, items) => {
  const first = (list) => list.find((x) => x.href)?.key;
  const sectionLeads = new Set();
  for (const a of areas) {
    const f = first(drawnList(a, stages, items)); if (f) sectionLeads.add(f);
    if (a === "spills") for (const k of stages) { const sf = first(items.filter((x) => x.area === a && x.kind === k)); if (sf) sectionLeads.add(sf); }
  }
  return [first(items.filter((x) => x.urgent)),
    ...areas.flatMap((a) => drawnList(a, stages, items).filter((x) => sectionLeads.has(x.key)).map((x) => x.key))].filter(Boolean);
};

const urgentNow = async (caseId) => { await sql(`UPDATE cases SET status = 'delivery_problem' WHERE id = $1`, [caseId]); };

for (const name of ["chromium", "webkit"]) {
  test(`Today with no, one and several urgent items, mixed with ordinary work (${name})`, { skip: skipUnless(name) }, async () => {
    await sql(`UPDATE cases SET status = 'closed', current_coordinator = NULL`);   // each browser starts with no SPILLs open
    const browser = await playwright[name].launch();
    try {
      const { context, page, errors } = await signedInPage(browser, cookie);
      const settle = async () => {
        await page.waitForSelector(".today-list, .page-failed, main h1", { timeout: 15000 });
        await page.waitForLoadState("networkidle");
        for (const d of await page.$$("dialog.ann-dialog[open]")) { await d.press("Escape").catch(() => {}); }
        await dismissWelcome(page);
      };
      // Today's own Refresh: done when it says so under the filters.
      const refresh = async () => {
        await page.evaluate(() => document.querySelector(".today-status").replaceChildren());
        await page.click(".today-fresh button");
        await page.waitForSelector(".today-status .alert-success");
      };

      // Nothing to do yet: the empty state, no urgent strip.
      await page.goto(`${origin}/portal/#/`); await settle();
      let s = await readToday(page);
      assert.equal(s.failed, false, "Today drew"); assert.deepEqual(s.urgent, []);
      // The built site serves this file under a name carrying its content hash; find the name in
      // whichever directory the browser suites are serving (site/ by default, dist/ when built).
      const workUi = fs.readdirSync(new URL(process.env.SPILL_SITE_DIR ? `../${process.env.SPILL_SITE_DIR}/assets/js/portal/` : "../site/assets/js/portal/", import.meta.url)).find((f) => /^work-ui(\.[0-9a-f]{10})?\.js$/.test(f));
      const AREAS = await page.evaluate(async (src) => (await import(src)).AREAS, `/assets/js/portal/${workUi}`);
      const caseList = fs.readdirSync(new URL(process.env.SPILL_SITE_DIR ? `../${process.env.SPILL_SITE_DIR}/assets/js/portal/` : "../site/assets/js/portal/", import.meta.url)).find((f) => /^case-list(\.[0-9a-f]{10})?\.js$/.test(f));
      const STAGES = await page.evaluate(async (src) => (await import(src)).CASE_STAGE_ORDER, `/assets/js/portal/${caseList}`);
      assert.deepEqual(s.rest, drawnOrder(AREAS, STAGES, await serverOrder()), "the work in the page's order");

      // One urgent item and no ordinary work: the strip alone, its card the lead.
      const a = await newCase({ email: `fictional.today.a.${name}@wisc.edu` });
      await urgentNow(a.caseId);
      await page.reload(); await settle();
      s = await readToday(page);
      assert.equal(s.failed, false, `Today drew with one urgent item (${errors.join(" | ")})`);
      assert.deepEqual(s.urgent, [`case:${a.caseId}`]);
      assert.deepEqual(s.rest, drawnOrder(AREAS, STAGES, await serverOrder()), "the urgent SPILL stands in its own section too — the same work, shown twice");
      assert.deepEqual(s.leads, expectedLeads(AREAS, STAGES, await serverOrder()), "the lead step stands on the urgent card in both of its showings");
      assert.equal(s.empty, null, "no empty state under urgent work");

      // Ordinary work arrives (two SPILLs to screen), then a second urgent one. Brought up to date in place.
      const b = await newCase({ email: `fictional.today.b.${name}@wisc.edu` });
      const c = await newCase({ email: `fictional.today.c.${name}@wisc.edu` });
      await refresh();
      s = await readToday(page);
      assert.deepEqual(s.urgent, [`case:${a.caseId}`]);
      for (const x of [b, c]) assert.ok(s.rest.includes(`case:${x.caseId}`), "the SPILLs to screen are listed below");
      assert.deepEqual(s.leads, expectedLeads(AREAS, STAGES, await serverOrder()), "the urgent card keeps the strip's lead, and the first card of the section carries one too");
      const d = await newCase({ email: `fictional.today.d.${name}@wisc.edu` });
      await urgentNow(d.caseId);
      await refresh();
      s = await readToday(page);
      const order = await serverOrder();
      assert.deepEqual(s.urgent, order.filter((x) => x.urgent).map((x) => x.key), "urgent work in the server's order");
      assert.equal(s.urgent.length, 2);
      assert.deepEqual(s.rest, drawnOrder(AREAS, STAGES, order), "the sections hold all the work in the page's order, urgent work standing in its own place among it");
      assert.deepEqual(s.leads, expectedLeads(AREAS, STAGES, order), "the first card of the strip and of each section carries the lead step");
      assert.match(s.urgentHeading, /2/);
      if (process.env.SPILL_SHOTS) {
        await page.screenshot({ path: path.join(process.env.SPILL_SHOTS, `today-urgent-desktop-${name}.png`), fullPage: true });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.screenshot({ path: path.join(process.env.SPILL_SHOTS, `today-urgent-phone-${name}.png`), fullPage: true });
        await page.setViewportSize({ width: 1280, height: 900 });
      }

      // Every filter: the others' empty states draw, and back again. Urgent work stays on top
      // only under To Do (action): the Waiting and Completed views' own counts exclude it, so
      // drawing the strip there contradicted them (filter fix, 21 November 2026).
      for (const [i, f] of [[1, "waiting"], [2, "done"], [0, "action"]]) {
        await page.locator(".today-filters .segmented-btn").nth(i).click();
        s = await readToday(page);
        assert.equal(s.failed, false, `the ${f} filter drew`);
        assert.equal(s.pressed[i], "true");
        assert.equal(s.urgent.length, f === "action" ? 2 : 0, `urgent work on top under ${f}`);
        if (f === "action") assert.deepEqual(s.leads, expectedLeads(AREAS, STAGES, await serverOrder()), "under To Do the lead steps are the first cards of the strip and the sections");
      }
      assert.equal(new URL(page.url()).hash, "#/");

      // Take the first urgent SPILL: the list comes back with it marked as taken, on its card, and the strip intact.
      const first = s.urgent[0];
      await page.locator(`.today-urgent .task-card[data-key="${first}"] .task-claim`).click();
      await page.waitForSelector(`.task-card[data-key="${first}"] .task-note .alert-success`);
      s = await readToday(page);
      assert.equal(s.failed, false);
      // The strip follows the server's order on the opening view, so it is read back from the server
      // again after the take: still both cards, the lead steps still the first cards of strip and sections.
      assert.deepEqual(s.urgent, (await serverOrder()).filter((x) => x.urgent).map((x) => x.key));
      assert.ok(s.urgent.includes(first)); assert.deepEqual(s.leads, expectedLeads(AREAS, STAGES, await serverOrder()), "the lead steps survive the take");
      assert.equal((await sql(`SELECT current_coordinator FROM cases WHERE id = $1`, [first.split(":")[1]]))[0].current_coordinator !== null, true, "taken on the server");

      // Open it, then come back: Today draws again.
      await page.locator(`.today-urgent .task-card[data-key="${first}"] .task-actions a`).click();
      await page.waitForFunction((id) => location.hash.startsWith(`#/cases/${id}`), first.split(":")[1]);
      await page.goBack(); await settle();
      s = await readToday(page);
      assert.equal(s.failed, false, "Today drew after coming back"); assert.equal(s.urgent.length, 2);

      assert.deepEqual(errors, [], "no script errors");
      await context.unrouteAll({ behavior: "ignoreErrors" });
    } finally { await browser.close(); }
  });

  // The cards' references stay hidden until the "Show Email IDs" toggle asks for them, as on the Mail and
  // queue pages (Nicholas, 17 November 2026): hidden on arrival, shown while ticked, hidden again when unticked.
  // The toggle is the queue bar's pill (Variant A, 23 November 2026); the box inside it is unchanged.
  test(`Today keeps card references behind the Show Email IDs checkbox (${name})`, { skip: skipUnless(name) }, async () => {
    await sql(`UPDATE cases SET status = 'closed', current_coordinator = NULL`);
    const a = await newCase({ email: `fictional.today.ids.${name}@wisc.edu` });
    const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
    const applicantDisplay = name === "chromium" ? "AP-0142" : "AP-0143";
    const applicant = (await sql(
      `INSERT INTO applicants (ref, program_year, email, name, status, display_id)
       VALUES ($1, $2, $3, 'Fictional Today Applicant', 'applied', $4) RETURNING id`,
      [`AP-FXREV${applicantDisplay.slice(3)}`, year, `fictional.today.applicant.${name}@wisc.edu`, applicantDisplay]))[0];
    const browser = await playwright[name].launch();
    try {
      const { page, errors } = await signedInPage(browser, cookie);
      await page.goto(`${origin}/portal/#/`);
      await page.waitForSelector(`.task-card[data-key="case:${a.caseId}"]`, { timeout: 15000 });
      await page.waitForLoadState("networkidle");
      await dismissWelcome(page);
      const refs = () => page.evaluate(() => [...document.querySelectorAll(".today-list .task-ref")].map((s) => s.textContent.trim()));
      assert.deepEqual(await refs(), [], "no reference on any card before the box is ticked");
      const box = page.locator("#today-show-ids");
      assert.equal(await box.count(), 1, "the checkbox is on the page");
      assert.equal(await box.isChecked(), false, "and starts unticked");
      await page.locator(".today-tools label.pill-toggle").click();
      assert.deepEqual(await refs(), [a.spillId], "the SPILL's ID shows on its card while the box is ticked");
      await page.locator(".today-tools label.pill-toggle").click();
      assert.deepEqual(await refs(), [], "and hides again when the box is unticked");
      assert.deepEqual(errors, [], "no script errors");

      // An application-review card follows the same rule: no number until the box is ticked,
      // then the applicant's sequential AP number in the card's meta line.
      const member = await signedInPage(browser, await sessionFor("morgan.lee@example.org"));
      await member.page.goto(`${origin}/portal/#/`);
      const card = member.page.locator(`.task-card[data-key="applicant:${applicant.id}"]`);
      await card.waitFor({ timeout: 15000 });
      await member.page.waitForLoadState("networkidle");
      await dismissWelcome(member.page);
      assert.equal(await card.locator(".task-ref").count(), 0, "no applicant number before the box is ticked");
      await member.page.locator(".today-tools label.pill-toggle").click();
      assert.equal((await card.locator(".task-ref").textContent()).trim(), applicantDisplay, "the sequential number shows on the review card");
      await member.page.locator(".today-tools label.pill-toggle").click();
      assert.equal(await card.locator(".task-ref").count(), 0, "and hides again when the box is unticked");
      assert.deepEqual(member.errors, [], "no script errors");
    } finally { await browser.close(); }
  });

  // Development Mode fictional work carries the portal's test pill on its card — the same "Test"
  // badge that stands beside a SPILL's ID in the cases list — and real work does not. The pill
  // stands while the card's reference is still behind the Show Email IDs box, as it starts.
  test(`Today marks Development Mode fictional work with the test pill (${name})`, { skip: skipUnless(name) }, async () => {
    await sql(`UPDATE cases SET status = 'closed', current_coordinator = NULL`);
    // Filed with the mode off, as the server suite does: Development Mode refuses intake outright.
    const real = await newCase({ email: `fictional.today.pill.real.${name}@wisc.edu` });
    const fic = await newCase({ email: `fictional.today.pill.fic.${name}@wisc.edu` });
    await sql(`UPDATE cases SET is_test = TRUE WHERE id = $1`, [fic.caseId]);
    process.env.SPILL_TESTING_ALLOWED = "1";
    (await import("../netlify/lib/config.mjs")).resetConfig();
    await setSettingRaw("testing.enabled", true);
    const browser = await playwright[name].launch();
    try {
      const { page, errors } = await signedInPage(browser, cookie);
      await page.goto(`${origin}/portal/#/`);
      await page.waitForSelector(`.task-card[data-key="case:${fic.caseId}"]`, { timeout: 15000 });
      await page.waitForLoadState("networkidle");
      await dismissWelcome(page);
      const pill = (key) => page.locator(`.task-card[data-key="${key}"] .task-meta .badge`);
      assert.equal(await pill(`case:${fic.caseId}`).count(), 1, "the fictional SPILL's card carries the pill");
      assert.equal((await pill(`case:${fic.caseId}`).textContent()).trim(), "Test", "the pill is the portal's own test badge");
      assert.equal(await pill(`case:${real.caseId}`).count(), 0, "the real SPILL's card does not");
      assert.deepEqual(errors, [], "no script errors");
    } finally {
      await browser.close();
      await setSettingRaw("testing.enabled", false);
      process.env.SPILL_TESTING_ALLOWED = "";
      (await import("../netlify/lib/config.mjs")).resetConfig();
    }
  });

  // Signed out, a link to one of Today's filters asks to sign in, and the sign-in comes back to that filter, without the
  // one-time notice (site/shared/return-path.mjs; the server's half is test/return-path.test.mjs).
  // The sort choice (the owner, 25 November 2026; corrected 28 November 2026; opening order
  // changed 3 December 2026): the page opens on "By Category", which leaves the group in the
  // order the server sent it; "First Received" puts the longest-waiting SPILL at the top of its
  // stage group. There is no "Urgent First" order.
  // Two SPILLs at the Offer stage, worked on in the opposite order to the order they arrived in,
  // tell the two orders apart. On By Category the button carries its pressed colour; on First
  // Received it does not (the owner, 28 November 2026). Each order also shows itself on the cards
  // (the owner, 30 November 2026: switching changed nothing he could see). A card once named its
  // category under By Category — here, the stage it sits under, in the stage heading's own words;
  // the pill repeated the heading over its group and came off (the owner, 6 December 2026), and
  // this test now holds that no card carries it in either order.
  // The received time stands on the card in both orders now (the owner, 3 December 2026, later:
  // "Be sure to have time indications to be sure what things are stale").
  // The sections follow the order too (the owner, 3 December 2026): under First Received they
  // are the day buckets — Today, Yesterday, Last Week, Earlier — and two more SPILLs, received
  // three and ten days ago, prove the buckets and their order.
  test(`Today opens ordered by category and can switch to first received (${name})`, { skip: skipUnless(name) }, async () => {
    await sql(`UPDATE cases SET status = 'closed', current_coordinator = NULL`);
    const a = await newCase({ email: `fictional.today.sort.a.${name}@wisc.edu` });
    const b = await newCase({ email: `fictional.today.sort.b.${name}@wisc.edu` });
    await screenAndClear(b.caseId);
    await screenAndClear(a.caseId);
    /* Both received today on the program's clock, A before B — set as fractions of the
     * local day so far, never as "hours ago": between 02:00 and 03:00 local, a pair set
     * 3 and 2 hours ago straddles midnight, and under First Received the sections are
     * the day buckets (the owner, 3 December 2026), so the pair then reads newest
     * bucket first — the page keeping its design while this test's premise broke
     * (remainder R-1, proven 7 December 2026: the straddled pair reads [B, A] with A
     * standing in Yesterday; the cross-midnight test below pins that design). The
     * elapsed floor of three minutes keeps the two rendered received times a minute
     * apart even in the day's first minutes. */
    const nowMs = Date.now();
    const dayStartMs = zonedInstant(localDay(new Date(nowMs)), "00:00").getTime();
    const elapsedMs = Math.max(nowMs - dayStartMs, 3 * 60000);
    await sql(`UPDATE cases SET received_at = $2 WHERE id = $1`, [a.caseId, new Date(dayStartMs + Math.floor(elapsedMs / 3)).toISOString()]);
    await sql(`UPDATE cases SET received_at = $2 WHERE id = $1`, [b.caseId, new Date(dayStartMs + Math.floor((2 * elapsedMs) / 3)).toISOString()]);
    const c = await newCase({ email: `fictional.today.sort.c.${name}@wisc.edu` });
    const d = await newCase({ email: `fictional.today.sort.d.${name}@wisc.edu` });
    await screenAndClear(c.caseId);
    await screenAndClear(d.caseId);
    await sql(`UPDATE cases SET received_at = now() - interval '3 days' WHERE id = $1`, [c.caseId]);
    await sql(`UPDATE cases SET received_at = now() - interval '10 days' WHERE id = $1`, [d.caseId]);
    const browser = await playwright[name].launch();
    try {
      const { page, errors } = await signedInPage(browser, cookie);
      await page.goto(`${origin}/portal/#/`);
      await page.waitForSelector(`.task-card[data-key="case:${a.caseId}"]`, { timeout: 15000 });
      await page.waitForLoadState("networkidle");
      await dismissWelcome(page);
      const pair = async () => (await page.evaluate(() => [...document.querySelectorAll(".today-group .task-card")].map((c) => c.dataset.key)))
        .filter((k) => k === `case:${a.caseId}` || k === `case:${b.caseId}`);
      const btn = page.locator("#today-sort");
      assert.equal(await btn.count(), 1, "the sort button is on the page");
      assert.equal(await btn.evaluate((el) => el.tagName), "BUTTON", "the sort choice is a button, not a dropdown (the owner, 26 November 2026)");
      assert.equal((await btn.textContent()).trim(), "By Category", "and the page opens on By Category (the owner, 3 December 2026)");
      assert.equal(await btn.getAttribute("aria-pressed"), "true", "By Category is the pressed state");
      const pressedBg = await btn.evaluate((el) => getComputedStyle(el).backgroundColor);
      assert.deepEqual(await pair(), [`case:${b.caseId}`, `case:${a.caseId}`], "by category keeps the server's order in the group: B, which reached the stage first, leads");
      const marks = (key) => page.evaluate((k) => {
        const c = document.querySelector(`.task-card[data-key="${k}"]`);
        return { received: c.querySelector(".task-received")?.textContent.trim() || null,
          category: c.querySelector(".task-category")?.textContent.trim() || null,
          stage: c.closest(".today-stage")?.querySelector(".today-stage-name")?.textContent.trim() || null };
      }, key);
      const [ca, cb] = [await marks(`case:${a.caseId}`), await marks(`case:${b.caseId}`)];
      assert.match(ca.received || "", /^Received (today|yesterday), /, "by category: the received time stands on the card too (the owner, 3 December 2026, later)");
      assert.match(cb.received || "", /^Received (today|yesterday), /, "by category: the received time stands on B's card too");
      assert.notEqual(ca.received, cb.received, "by category: the two received times differ, as they do in the other order");
      assert.equal(ca.category, null, "by category: no category pill stands on A's card — the stage heading over its group names the category (the owner, 6 December 2026)");
      assert.equal(cb.category, null, "by category: no category pill stands on B's card either");
      assert.equal(await page.locator(".today-group > h2[id^='today-when-']").count(), 0, "by category: no day sections stand");
      assert.ok((await page.locator(".today-stage").count()) >= 1, "by category: the stage sections stand");
      await btn.click();
      assert.equal((await btn.textContent()).trim(), "First Received", "pressed, the button names the other order");
      assert.equal(await btn.getAttribute("aria-pressed"), "false", "First Received is not the pressed state");
      assert.notEqual(await btn.evaluate((el) => getComputedStyle(el).backgroundColor), pressedBg, "and pressing it changed its colour");
      assert.deepEqual(await pair(), [`case:${a.caseId}`, `case:${b.caseId}`], "first received: A, which arrived first, leads");
      const [ma, mb] = [await marks(`case:${a.caseId}`), await marks(`case:${b.caseId}`)];
      assert.match(ma.received || "", /^Received (today|yesterday), /, "first received: A's card says when its SPILL was received");
      assert.match(mb.received || "", /^Received (today|yesterday), /, "and B's card says when its SPILL was received");
      assert.notEqual(ma.received, mb.received, "and the two received times differ, so the order can be checked on the cards");
      assert.equal(ma.category, null, "first received: no category is named on the card");
      assert.equal(mb.category, null, "first received: no category is named on B's card either");
      const sections = await page.evaluate(() => [...document.querySelectorAll(".today-group")].map((s) => ({
        id: s.querySelector("h2")?.id || "",
        name: [...(s.querySelector("h2")?.childNodes || [])].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(""),
        keys: [...s.querySelectorAll(".task-card")].map((card) => card.dataset.key),
      })).filter((s) => s.id.startsWith("today-when-")));
      assert.deepEqual(sections.map((s) => s.name), ["Today", "Last Week", "Earlier"], "first received: the sections are the day buckets, in their order");
      assert.deepEqual(sections[0].keys.filter((k) => k === `case:${a.caseId}` || k === `case:${b.caseId}`), [`case:${a.caseId}`, `case:${b.caseId}`], "today's section holds A then B, longest waiting first");
      assert.ok(sections[1].keys.includes(`case:${c.caseId}`), "last week's section holds the SPILL received three days ago");
      assert.ok(sections[2].keys.includes(`case:${d.caseId}`), "the earlier section holds the SPILL received ten days ago");
      assert.equal(await page.locator(".today-stage").count(), 0, "first received: no stage sections stand");
      assert.equal(await page.locator(".today-group").count(), sections.length, "first received: every section is a day section");
      await btn.click();
      assert.equal((await btn.textContent()).trim(), "By Category", "pressed again, the button names By Category");
      assert.equal(await btn.getAttribute("aria-pressed"), "true", "and the pressed state is on again");
      assert.deepEqual(await pair(), [`case:${b.caseId}`, `case:${a.caseId}`], "and by category comes back");
      const back = await marks(`case:${a.caseId}`);
      assert.equal(back.received, ca.received, "and the received time stands on the card still — it stands in both orders");
      assert.equal(back.category, null, "and no category pill stands on the card in this order either");
      assert.equal(await page.locator(".today-group > h2[id^='today-when-']").count(), 0, "and the day sections are gone again");
      assert.ok((await page.locator(".today-stage").count()) >= 1, "and the stage sections are back");
      assert.deepEqual(errors, [], "no script errors");
    } finally { await browser.close(); }
  });

  /* The First Received sections are the day buckets (the owner, 3 December 2026), so
   * across local midnight the order is bucket first, longest-waiting inside a bucket:
   * a SPILL received late yesterday stands in Yesterday, below everything received
   * today, however long it has waited. This pins that design (remainder R-1,
   * 7 December 2026): the sort test above once read this shape as an ordering fault
   * whenever its "hours ago" pair straddled midnight, and a change that flattened
   * the buckets into one longest-waiting list would break the owner's sections —
   * it should fail here, by name. */
  test(`Today under first received sections by day across midnight (${name})`, { skip: skipUnless(name) }, async () => {
    await sql(`UPDATE cases SET status = 'closed', current_coordinator = NULL`);
    const e = await newCase({ email: `fictional.today.buckets.e.${name}@wisc.edu` });
    const f = await newCase({ email: `fictional.today.buckets.f.${name}@wisc.edu` });
    await screenAndClear(f.caseId);
    await screenAndClear(e.caseId);
    const todayYmd = localDay(new Date());
    const yesterdayYmd = localDay(new Date(Date.now() - 86400000));
    await sql(`UPDATE cases SET received_at = $2 WHERE id = $1`, [e.caseId, zonedInstant(yesterdayYmd, "23:50").toISOString()]);
    await sql(`UPDATE cases SET received_at = $2 WHERE id = $1`, [f.caseId, zonedInstant(todayYmd, "00:10").toISOString()]);
    const browser = await playwright[name].launch();
    try {
      const { page, errors } = await signedInPage(browser, cookie);
      await page.goto(`${origin}/portal/#/`);
      await page.waitForSelector(`.task-card[data-key="case:${e.caseId}"]`, { timeout: 15000 });
      await page.waitForLoadState("networkidle");
      await dismissWelcome(page);
      await page.locator("#today-sort").click();
      const sections = await page.evaluate(() => [...document.querySelectorAll(".today-group")].map((s) => ({
        name: [...(s.querySelector("h2")?.childNodes || [])].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(""),
        keys: [...s.querySelectorAll(".task-card")].map((card) => card.dataset.key),
      })).filter((s) => s.name));
      const names = sections.map((s) => s.name);
      assert.ok(names.indexOf("Today") !== -1 && names.indexOf("Today") < names.indexOf("Yesterday"), "first received: the Today section stands above Yesterday");
      assert.ok(sections.find((s) => s.name === "Today").keys.includes(`case:${f.caseId}`), "first received: the SPILL received after midnight stands in Today");
      assert.ok(sections.find((s) => s.name === "Yesterday").keys.includes(`case:${e.caseId}`), "first received: the SPILL received before midnight stands in Yesterday, longest-waiting overall but in its day's section");
      const pair = (await page.evaluate(() => [...document.querySelectorAll(".today-group .task-card")].map((c) => c.dataset.key)))
        .filter((k) => k === `case:${e.caseId}` || k === `case:${f.caseId}`);
      assert.deepEqual(pair, [`case:${f.caseId}`, `case:${e.caseId}`], "first received: across midnight the pair reads bucket first — today's SPILL above yesterday's");
      assert.deepEqual(errors, [], "no script errors");
    } finally { await browser.close(); }
  });

  // Every card on Today carries a time a reader can judge staleness by (the owner,
  // 3 December 2026): its received time, its done time, or its last action — in both
  // orders, across the To Do, Waiting and Completed lists. Two viewers: a coordinator
  // (SPILLs, trainees to send a practice SPILL to, their own onboarding cards) and
  // Membership (the pipeline, the stage aggregates, finished activations).
  test(`every card on Today carries a time indication (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const sweep = async (page, label) => {
        const cards = () => page.evaluate(() => [...document.querySelectorAll(".task-card")].map((c) => ({
          key: c.dataset.key,
          timed: !!(c.querySelector(".task-received") || c.querySelector(".task-when") || c.querySelector(".task-since")),
        })));
        let total = 0;
        for (const [i, show] of ["action", "waiting", "done"].entries()) {
          await page.locator(".today-filters .segmented-btn").nth(i).click();
          const first = await cards();
          total += first.length;
          assert.deepEqual(first.filter((c) => !c.timed).map((c) => c.key), [], `${label}: every card on the ${show} list carries a time indication, by category`);
          if (show === "done") continue;
          await page.locator("#today-sort").click();
          const second = await cards();
          assert.deepEqual(second.filter((c) => !c.timed).map((c) => c.key), [], `${label}: every card on the ${show} list carries a time indication, first received`);
          await page.locator("#today-sort").click();
        }
        assert.ok(total > 0, `${label}: cards stood on the lists to judge`);
      };
      const rc = await signedInPage(browser, cookie);
      await rc.page.goto(`${origin}/portal/#/`);
      await rc.page.waitForSelector(".today-list", { timeout: 15000 });
      await rc.page.waitForLoadState("networkidle");
      await dismissWelcome(rc.page);
      await sweep(rc.page, "coordinator");
      const member = await signedInPage(browser, await sessionFor("morgan.lee@example.org"));
      await member.page.goto(`${origin}/portal/#/`);
      await member.page.waitForSelector(".today-list", { timeout: 15000 });
      await member.page.waitForLoadState("networkidle");
      await dismissWelcome(member.page);
      await sweep(member.page, "membership");
      assert.deepEqual(rc.errors, [], "no script errors");
      assert.deepEqual(member.errors, [], "no script errors");
    } finally { await browser.close(); }
  });

  test(`signed out, a link to Today's Completed filter signs in back to it (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`${origin}/portal/#/?show=done&saved=1`);
      await page.waitForSelector(".signin-solo a.signin-connect", { timeout: 15000 });
      const next = await page.evaluate(() => new URL(document.querySelector("a.signin-connect").href).searchParams.get("next"));
      assert.equal(next, "/portal/#/?show=done");
      assert.deepEqual(errors, [], "no script errors");
    } finally { await browser.close(); }
  });
}
