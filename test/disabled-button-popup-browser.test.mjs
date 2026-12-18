/* A button that can't be used says why (the owner, 7 December 2026: "When I try and click
 * on something and I can't there should be a pop up, similar to the claim piece").
 * On Replies & Exceptions (#/triage), an email linked to no SPILL carries a
 * "File as Response For…" button that stands greyed: there is no assignment to file it
 * under. A press on it is answered the claim piece's way — its note
 * (coordinator.js › cornerNote, the case page's answer to a press on a claim-greyed
 * control), anchored to the button so it stands clear of the button and of the corner
 * controls, naming the reason in the site's own words — and the button stays unusable
 * for filing: nothing is filed and no call leaves the page. On pristine the press is
 * answered by nothing and this test fails at the wrap that isn't there.
 * Chromium only; skipped where Playwright has no browser installed. Fictional text only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor, service, SERVICE, setSettingRaw } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const ADMIN = "priya.natarajan@example.org"; // the seeded administrator: can triage and resolve

let db, site, cookie;

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "live");
  // An unmatched email from a wisc.edu address lands in Exceptions linked to no SPILL —
  // the shape edges.test.mjs pins at the API, and the one whose button stands greyed.
  const stray = await service("mail.inbound", { message: { gmailMessageId: "stray-popup-1", from: "fictional.someone@wisc.edu", subject: "Question about SPILL-0001", date: new Date().toISOString(), plainBody: "A fictional unmatched email, standing in Exceptions." } }, SERVICE.mail);
  assert.equal(stray.disposition, "exception");
  cookie = await sessionFor(ADMIN);
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

test("a press on the greyed File as Response For… button is answered with why", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, cookie, { width: 1280, height: 900 });
    const { page, errors, log } = s;
    page.setDefaultTimeout(10000);
    await page.goto(site.origin + "/portal/#/triage");
    for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
    const card = page.locator("li.card", { hasText: "Question about SPILL-0001" });
    await card.waitFor();
    const fileBtn = card.getByRole("button", { name: /File as Response For/ });
    await fileBtn.waitFor();
    assert.equal(await fileBtn.isDisabled(), true, "the button stands greyed: no assignment to file under");

    /* The press lands on the wrap (the disabled button takes none, portal.css), and the
     * corner note answers it: the button's own name, then why, in the site's words. */
    await card.locator(".claim-hint").click();
    const note = page.locator(".claim-toast.is-front");
    await note.waitFor();
    const words = await note.textContent();
    assert.match(words, /File as Response For/, "the note names the button that was pressed");
    assert.match(words, /isn't linked to a SPILL/, "and says why it can't be used");
    assert.match(words, /no assignment to file it under/, "in the site's own words for the reason");

    /* The note stands clear of what it must never cover (the owner, 7 December 2026):
     * not the button it explains — the corner stack covered it, heading and all, on a
     * short page — and not the corner controls, the accessibility button in the note's
     * own corner or the Safety Exit in the other. The note is anchored to the button
     * (coordinator.js › placeClaimStack); let its rise settle, then measure the boxes. */
    await page.waitForTimeout(700);
    const overlaps = (a, b) => a && b && a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1
      && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
    const noteBox = await note.boundingBox();
    assert.ok(noteBox, "the note has a box to measure");
    assert.equal(overlaps(noteBox, await fileBtn.boundingBox()), false, "the note does not cover the File as Response For… button");
    assert.equal(overlaps(noteBox, await page.locator(".a11y-fab").boundingBox()), false, "the note does not cover the accessibility button");
    assert.equal(overlaps(noteBox, await page.locator(".safety-exit").boundingBox()), false, "the note does not cover the Safety Exit");

    /* The explanation is all that was added: nothing was filed, no call left the page,
     * the email still stands in Exceptions, and the button is still unusable. */
    assert.equal(log.some((x) => x.action === "coord.inbound.resolve"), false, "the press filed nothing");
    assert.equal(await fileBtn.isDisabled(), true, "the button is still unusable for filing");
    assert.deepEqual(errors, [], "no page errors");
  } finally { await browser.close(); }
});
