/* READ-STATE GATE — the gate new list surfaces must pass (shared read-state piece, 3 December 2026).
 *
 * For every surface that has adopted the read-state piece (site/assets/js/lib/read-state.js),
 * this test simulates a failed read at the API door (the signedInPage hook answers the
 * surface's own action with a server error) and fails if the failed state renders as the
 * empty state. The failed state must show the piece's own line, "This could not be loaded.",
 * with a "Try again" button inside the error itself, and the surface's empty wording must
 * not appear. It also checks the piece itself: its three states (loading, failed, empty)
 * render distinctly, and "Try again" on Today really does read again.
 *
 * Adopted surfaces covered here: Today (work.today), My Assignments (supporter.assignments),
 * Membership (member.pipeline), Applicants list (applicants.list). A new list surface adopts
 * the piece by adding its surface to this gate. Fictional data only. Skipped for a browser
 * Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

const MEMBER = "emery.santos@example.org";   // a supporter: Today and My Assignments
const ADMIN = "priya.natarajan@example.org";  // an Associate Director: Membership and Applicants
const FAIL = { status: 500, contentType: "application/json", body: JSON.stringify({ ok: false, code: "server.error" }) };

let db, site;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const SURFACES = [
  { name: "Today", email: MEMBER, hash: "/", action: "work.today", emptyWording: "You’re All Caught Up" },
  { name: "My Assignments", email: MEMBER, hash: "/assignments", action: "supporter.assignments", emptyWording: "No open SPILL assignments" },
  { name: "Membership", email: ADMIN, hash: "/membership", action: "member.pipeline", emptyWording: "No one is in onboarding right now." },
  { name: "Applicants list", email: ADMIN, hash: "/applicants?tab=list", action: "applicants.list", emptyWording: "No applications yet this program year." },
];

for (const surface of SURFACES) {
  test(`read-state gate: a failed read on ${surface.name} shows "This could not be loaded." with Try again, never the empty state (chromium)`,
    { skip: skipUnless("chromium") }, async () => {
      // Since the combine (3 December 2026) a caller with membership.read who opens the
      // Applicants list lands on Membership > Onboarding; the standalone list this surface
      // gates is the one a caller without membership.read keeps. For the Applicants surface
      // the director's membership.read is removed in the setting, and restored after.
      if (surface.name === "Applicants list") await setSettingRaw("roles.permissions", { associate_director: { remove: ["membership.read"] } });
      const browser = await playwright.chromium.launch();
      try {
        const s = await signedInPage(browser, await sessionFor(surface.email));
        s.hooks[surface.action] = () => FAIL;
        await s.page.goto(`${site.origin}/portal/#${surface.hash}`);
        const failed = s.page.locator("#main .read-state-failed");
        await failed.waitFor({ timeout: 15000 });
        assert.equal(await failed.count(), 1, `${surface.name}: exactly one failed read-state is drawn`);
        assert.match(await failed.innerText(), /This could not be loaded\./, `${surface.name}: the failed line is shown`);
        const retry = failed.getByRole("button", { name: "Try again" });
        assert.equal(await retry.count(), 1, `${surface.name}: a "Try again" button sits inside the error itself`);
        assert.equal(await s.page.locator("#main .read-state-empty").count(), 0, `${surface.name}: the failed read does not render the piece's empty state`);
        assert.doesNotMatch(await s.page.locator("#main").innerText(), new RegExp(surface.emptyWording.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
          `${surface.name}: the surface's empty wording ("${surface.emptyWording}") does not appear for a failed read`);
      } finally { await browser.close(); if (surface.name === "Applicants list") await setSettingRaw("roles.permissions", {}); }
    });
}

test("read-state gate: Try again on Today reads again and the list replaces the failed state (chromium)",
  { skip: skipUnless("chromium") }, async () => {
    const browser = await playwright.chromium.launch();
    try {
      const s = await signedInPage(browser, await sessionFor(MEMBER));
      s.hooks["work.today"] = () => FAIL;
      await s.page.goto(`${site.origin}/portal/#/`);
      const failed = s.page.locator("#main .read-state-failed");
      await failed.waitFor({ timeout: 15000 });
      delete s.hooks["work.today"];
      await failed.getByRole("button", { name: "Try again" }).click();
      await s.page.waitForSelector("#main .today-list", { timeout: 15000 });
      assert.equal(await s.page.locator("#main .read-state-failed").count(), 0, "the failed state is gone once the read succeeds");
      await dismissWelcome(s.page, 3000);
    } finally { await browser.close(); }
  });

test("read-state gate: the piece renders loading, failed and empty as three distinct states (chromium)",
  { skip: skipUnless("chromium") }, async () => {
    const browser = await playwright.chromium.launch();
    try {
      const s = await signedInPage(browser, await sessionFor(MEMBER));
      await s.page.goto(`${site.origin}/portal/#/assignments`);
      await s.page.waitForSelector("#main h1", { timeout: 15000 });
      const out = await s.page.evaluate(async () => {
        const { readState } = await import("/assets/js/lib/read-state.js");
        const host = document.createElement("div");
        const seen = {};
        for (const state of ["loading", "failed", "empty"]) {
          const el = readState({ state, emptyText: "Nothing here yet.", onRetry: () => {} });
          host.replaceChildren(el);
          seen[state] = { cls: el.className, text: el.textContent, state: el.getAttribute("data-read-state"),
            retry: !!el.querySelector("button") && el.querySelector("button").textContent };
        }
        return seen;
      });
      assert.equal(out.loading.state, null, "loading keeps the site's existing loading pattern (no read-state marker)");
      assert.match(out.loading.cls, /loading-state/, "loading renders the existing loading-state pattern");
      assert.equal(out.failed.state, "failed", "failed is marked as the failed state");
      assert.match(out.failed.text, /This could not be loaded\./, "failed shows the shared line");
      assert.equal(out.failed.retry, "Try again", "failed carries the Try again button");
      assert.equal(out.empty.state, "empty", "empty is marked as the empty state");
      assert.match(out.empty.text, /Nothing here yet\./, "empty keeps the caller's own empty wording");
      assert.notEqual(out.failed.cls, out.empty.cls, "failed and empty render distinctly");
    } finally { await browser.close(); }
  });
