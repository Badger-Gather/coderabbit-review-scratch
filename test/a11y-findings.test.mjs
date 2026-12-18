/* The accessibility audit's SPILL findings the axe run cannot see (30 November 2026,
 * ~/workspace/A11Y-LEGAL-RISK-AUDIT-2026-11-30.md §6.1), as standing checks, plus a guard on the
 * intake form's error states — the pattern the audit held up as the model the other sites lack.
 *
 * What each check is for:
 *   - Intake errors (guard, expected to pass): a refused write-in marks the field, names the
 *     problem beside it, ties the two together for a screen reader, moves the focus to the field,
 *     and says the problem out loud. If this ever breaks, the one exemplary pattern is gone.
 *   - SPL-03 (expected to FAIL — a finding, not a broken check): when the "are you a person?"
 *     check cannot load or draw, the form offers another way to reach SPILL — a named route, a
 *     link, an address — not only a Try Again button. The same mountCaptcha serves the intake,
 *     apply and lost-link forms, so the intake case stands for all three. On the code as audited
 *     the trouble note offers Try Again and nothing else, and the server refuses the form without
 *     a token: the check is the only door.
 *   - SPL-04 (expected to FAIL — a finding): when the Today page redraws itself because a new
 *     SPILL has arrived, the announcement names what changed. On the code as audited every redraw
 *     announces the same sentence ("This page has been updated with the latest."), so a new urgent
 *     SPILL and a trivial change sound identical.
 *   - SPL-05 (expected to FAIL — a finding): "time since last action" on the Queue list carries
 *     the exact time as text a screen reader, keyboard or touch user can reach — not only in a
 *     hover-only title on a span nobody can focus. On the code as audited the text says "3 days
 *     since last action" and the exact time sits in the title alone.
 *
 * The three expected failures are the audit's findings stated as checks; they go green when the
 * fixes land, and not before. Nothing here changes product code to make a check pass.
 * Fictional people, addresses and SPILLs only; the verification check is stubbed in the rig —
 * this file never loads the real one. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, sessionFor, setSettingRaw } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, rewritten, dismissWelcome } from "./browser-site.mjs";
import { newCase, RC } from "./flow.mjs";

const ADMIN = "priya.natarajan@example.org";   // an administrator: holds applicants.read and the queue
const MSG = "A fictional message long enough to pass the minimum length check for the intake form.";

let db, site, handle;
before(async () => {
  db = await freshDatabase(); ({ handle } = await loadApp()); await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* The verification check, stubbed two ways: one that draws and never answers (the form stays
 * unsubmitted, as it does for a person still facing the widget), and one whose widget reports
 * its own failure at once, the way a blocked or broken load ends. */
const TS_NEVER = `window.turnstile = { render(el) { el.innerHTML = '<div style="width:300px;height:65px">Verification check (stubbed)</div>'; return "stub"; }, reset() {}, remove() {} };
  if (window.spillTurnstileReady) window.spillTurnstileReady();`;
const TS_BROKEN = `window.turnstile = { render(el, opts) { setTimeout(() => { if (opts["error-callback"]) opts["error-callback"](); }, 50); return "stub"; }, reset() {}, remove() {} };
  if (window.spillTurnstileReady) window.spillTurnstileReady();`;

async function publicPage(browser, turnstileBody) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "en-US", timezoneId: "America/Chicago" });
  await context.route((u) => u.href.startsWith("https://challenges.cloudflare.com/turnstile/"),
    (route) => route.fulfill({ contentType: "text/javascript", body: turnstileBody }));
  const page = await context.newPage();
  await page.goto(`${site.origin}/`);
  await page.waitForSelector("#spill-form", { timeout: 15000 });
  await sleep(1200);   // an announcement pop-up, if one is due, opens inside this window
  for (const d of await page.$$("dialog[open]")) await d.press("Escape").catch(() => {});
  return { context, page };
}

const announcer = (page) => page.evaluate(() => (document.querySelector("div.visually-hidden[aria-live]") || {}).textContent || "");

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };
  const inBrowser = async (fn) => {
    const browser = await playwright[name].launch();
    try { await fn(browser); } finally { await browser.close(); }
  };

  test(`intake errors mark the field, name the problem, and take the focus (${name})`, opts, async () => {
    await inBrowser(async (browser) => {
      const { context, page } = await publicPage(browser, TS_NEVER);
      try {
        await page.fill("#spill-email", "someone@cs.wisc.edu");   // a lookalike domain: refused
        await page.fill("#spill-message", MSG);
        await page.click("#spill-submit");
        await page.waitForFunction(() => document.querySelector("#spill-email")?.getAttribute("aria-invalid") === "true", null, { timeout: 10000 });
        await sleep(400);   // the assertive announcement lands a breath after the marking
        const got = await page.evaluate(() => {
          const email = document.querySelector("#spill-email");
          const err = document.querySelector("#spill-email-error");
          return {
            invalid: email.getAttribute("aria-invalid"),
            describedBy: (email.getAttribute("aria-describedby") || "").split(/\s+/),
            errShown: !!err && !err.hidden && err.textContent.trim().length > 0,
            errText: err ? err.textContent.trim() : "",
            focus: document.activeElement && document.activeElement.id,
          };
        });
        assert.equal(got.invalid, "true", "the refused field is marked invalid");
        assert.ok(got.describedBy.includes("spill-email-error"), "the field points at its error sentence");
        assert.ok(got.errShown, "the error sentence is shown beside the field");
        assert.equal(got.focus, "spill-email", "the focus moves to the field with the problem");
        assert.ok((await announcer(page)).includes(got.errText), "the problem is announced out loud");
      } finally { await context.close(); }
    });
  });

  test(`SPL-03: a verification check that cannot load leaves another way in (${name})`, opts, async () => {
    await inBrowser(async (browser) => {
      const { context, page } = await publicPage(browser, TS_BROKEN);
      try {
        await page.waitForSelector(".captcha-trouble:not([hidden])", { timeout: 15000 });
        const got = await page.evaluate(() => {
          const note = document.querySelector(".captcha-trouble");
          return {
            text: note ? note.textContent.trim() : "",
            hasLink: !!note?.querySelector("a[href]"),
            buttons: note ? [...note.querySelectorAll("button")].map((b) => b.textContent.trim()) : [],
          };
        });
        assert.ok(got.hasLink || /@/.test(got.text),
          `when the check cannot load, the form names another way to reach SPILL (a link or an address), not only ${JSON.stringify(got.buttons)} — the note says: "${got.text}"`);
      } finally { await context.close(); }
    });
  });

  test(`SPL-04: a redraw that brings a new SPILL says what changed (${name})`, opts, async () => {
    const browser = await playwright[name].launch();
    try {
      const s = await signedInPage(browser, await sessionFor(ADMIN));
      await s.page.goto(`${site.origin}/portal/#/`);
      await s.page.waitForSelector(".today-list, .today-empty", { timeout: 15000 });
      await s.page.waitForLoadState("networkidle");
      for (const d of await s.page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
      await dismissWelcome(s.page);
      await sleep(4500);   // past the four seconds a press or a key holds the page (LIVE_QUIET_MS)

      // The minute's marks, made to move the way the portal-live test moves them, so the page
      // draws itself again; a real new SPILL arrives in the same moment.
      let n = 0;
      s.hooks["notify.summary"] = ({ fetch }) => rewritten(fetch, (j) => { if (n && j.marks) for (const k of Object.keys(j.marks)) j.marks[k] = `${j.marks[k]}~${n}`; });
      const arrived = await newCase({ email: `fictional.arrival-${name}@wisc.edu`, message: MSG });
      await s.page.evaluate(() => { for (const x of document.querySelectorAll("#main *")) x.dataset.was = "1"; });
      n++;
      const answered = s.page.waitForResponse((r) => (r.request().postData() || "").includes('"notify.summary"'), { timeout: 15000 });
      await s.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await answered;
      await s.page.waitForFunction(() => document.querySelectorAll("#main [data-was]").length === 0, null, { timeout: 15000 });
      await sleep(500);
      const said = await announcer(s.page);
      assert.ok(said.includes(arrived.spillId) || /urgent|new spill|arrived/i.test(said),
        `the redraw announcement names what changed (a new SPILL, ${arrived.spillId}); it said: "${said}"`);
      await s.context.close();
    } finally { await browser.close(); }
  });

  test(`SPL-05: "time since last action" carries the exact time as text (${name})`, opts, async () => {
    const c = await newCase({ email: `fictional.aged-${name}@wisc.edu`, message: MSG });
    await sql(`UPDATE cases SET received_at = received_at - INTERVAL '3 days' WHERE id = $1`, [c.caseId]);
    await sql(`UPDATE case_events SET at = at - INTERVAL '3 days' WHERE case_id = $1`, [c.caseId]);
    const browser = await playwright[name].launch();
    try {
      const s = await signedInPage(browser, await sessionFor(RC));
      await s.page.goto(`${site.origin}/portal/#/queue`);
      await s.page.waitForSelector(".since-action", { timeout: 15000 });
      await dismissWelcome(s.page).catch(() => {});
      const cell = await s.page.evaluate(() => {
        const el = [...document.querySelectorAll(".since-action")].find((x) => /3 days/.test(x.textContent));
        return el ? { text: el.textContent.trim(), title: el.getAttribute("title") } : null;
      });
      assert.ok(cell, "the queue shows a SPILL whose last action was 3 days ago");
      assert.ok(/[A-Z][a-z]+ \d{1,2}, \d{4}/.test(cell.text) && /\d{1,2}:\d{2}/.test(cell.text),
        `the exact time is text a screen reader can read, not only a hover title — text: "${cell.text}", title: "${cell.title}"`);
      await s.context.close();
    } finally { await browser.close(); }
  });
}
