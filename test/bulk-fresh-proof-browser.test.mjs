/* Fresh proof for bulk email sends, in a real browser (the owner's split ruling,
 * 23 November 2026): enrol a passkey on Your Account, then send from Membership › Active
 * Supporters on a session gone stale — the preview and the typed "send" run as they
 * always did, the proof pop-up follows in place, and only then does the email queue.
 * Cancelling the proof queues nothing; a hold asks for the proof too, then holds.
 * The passkey is Chromium's WebAuthn virtual authenticator (CDP), which answers the
 * ceremonies the way a platform authenticator does. Screenshots are saved to
 * evidence/bulk-fresh-proof/. Fictional data only; Sending mode is paused, so nothing
 * leaves the rig. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, sql, sessionFor, setSettingRaw } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";
import { sha256Hex } from "../netlify/lib/crypto.mjs";

const MEMBERSHIP = "morgan.lee@example.org";
const OUT = path.join(process.cwd(), "evidence/bulk-fresh-proof");

let db, site, ck, browser, page, errors;
const ageSession = async () => {
  const token = decodeURIComponent(ck.split("=").slice(1).join("="));
  await sql(`UPDATE staff_sessions SET auth_at = NOW() - INTERVAL '2 hours' WHERE token_hash = $1`, [sha256Hex(token)]);
};
const queued = async (kind, status = null) => (await sql(
  `SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = $1 AND ($2::text IS NULL OR status = $2)`, [kind, status]))[0].n;
const stepupDialog = () => page.locator("dialog[open]", { has: page.getByRole("heading", { name: "Verify Identity" }) });

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  ck = await sessionFor(MEMBERSHIP);
  site = await serveSite(handle);
  fs.mkdirSync(OUT, { recursive: true });
});
after(async () => { if (browser) await browser.close(); if (site) await site.close(); await db.close(); await closeAdmin(); });

test("enrol a passkey, prove at the send press, cancel, and hold — in a real browser",
  { skip: skipUnless("chromium"), timeout: 240000 }, async () => {
    browser = await playwright.chromium.launch();
    const s = await signedInPage(browser, ck);
    page = s.page; errors = s.errors;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    await cdp.send("WebAuthn.addVirtualAuthenticator", { options: {
      protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true,
      isUserVerified: true, automaticPresenceSimulation: true } });

    /* 1. Enrol on Your Account. A new session is fresh, so enrolment runs at once. */
    await page.goto(`${site.origin}/portal/#/account`);
    const pkCard = page.locator("section.card", { has: page.getByRole("heading", { name: "Passkeys", exact: true }) });
    await pkCard.waitFor({ timeout: 20000 });
    await page.locator("#passkey-name").fill("Browser Key");
    await page.getByRole("button", { name: "Add a Passkey" }).click();
    await pkCard.locator(".alert", { hasText: "Passkey added." }).waitFor({ timeout: 20000 });
    await pkCard.getByText("Browser Key", { exact: true }).waitFor({ timeout: 10000 });
    await pkCard.screenshot({ path: path.join(OUT, "01-account-passkey.png") });

    /* 2. The portal-changes send on a stale session: preview, the typed word, then the proof. */
    await ageSession();
    await page.goto(`${site.origin}/portal/#/membership?tab=active`);
    const callout = page.locator("section.send-callout", { hasText: "Tell Active Supporters the Portal Has Changed" });
    await callout.waitFor({ timeout: 20000 });
    await callout.getByRole("button", { name: "Send Email" }).click();
    const preview = page.locator("dialog.mail-preview[open]");
    await preview.waitFor({ timeout: 20000 });
    await preview.getByRole("button", { name: "Continue" }).click();
    const typed = page.locator("dialog[open]", { has: page.locator("#confirm-input") });
    await typed.waitFor({ timeout: 10000 });
    await page.locator("#confirm-input").fill("send");
    await typed.screenshot({ path: path.join(OUT, "02-typed-send.png") });
    await typed.getByRole("button", { name: "Send", exact: true }).click();
    const proof = stepupDialog();
    await proof.waitFor({ timeout: 20000 });
    assert.equal(await queued("portal_update"), 0, "nothing queued before the proof");
    await proof.screenshot({ path: path.join(OUT, "03-stepup-popup.png") });
    await proof.getByRole("button", { name: "Use Your Passkey" }).click();
    await page.locator(".alert", { hasText: /emails queued\./ }).waitFor({ timeout: 20000 });
    assert.ok(await queued("portal_update") > 0, "the email queued after the proof");
    await page.screenshot({ path: path.join(OUT, "04-sent.png"), fullPage: true });

    /* 3. Cancelling the proof queues nothing. The transition callout this time. */
    await ageSession();
    await page.goto(`${site.origin}/portal/#/membership?tab=active`);
    const tCallout = page.locator("section.send-callout", { hasText: "Tell Active Supporters Badger SPILL Has Moved" });
    await tCallout.waitFor({ timeout: 20000 });
    await tCallout.getByRole("button", { name: "Send Transition Email" }).click();
    const preview2 = page.locator("dialog.mail-preview[open]");
    await preview2.waitFor({ timeout: 20000 });
    await preview2.getByRole("button", { name: "Continue" }).click();
    const typed2 = page.locator("dialog[open]", { has: page.locator("#confirm-input") });
    await typed2.waitFor({ timeout: 10000 });
    await page.locator("#confirm-input").fill("send");
    await typed2.getByRole("button", { name: "Send", exact: true }).click();
    const proof2 = stepupDialog();
    await proof2.waitFor({ timeout: 20000 });
    await proof2.getByRole("button", { name: "Cancel" }).click();
    await proof2.waitFor({ state: "detached", timeout: 10000 });
    assert.equal(await queued("supporter_transition"), 0, "a cancelled proof queues nothing");
    // The refusal stands as the flow's error, in the portal's error pop-up, as any refused send does.
    const refused = page.locator("dialog.error-dialog[open]");
    await refused.waitFor({ timeout: 10000 });
    assert.match(await refused.innerText(), /Verify your identity before this email sends\./);
    await refused.screenshot({ path: path.join(OUT, "05-cancelled.png") });
    await refused.locator(".btn-primary").click();
    await refused.waitFor({ state: "detached", timeout: 10000 });

    /* 4. A hold asks for the proof too — and then holds, exactly as before. */
    await tCallout.getByRole("button", { name: "Send Transition Email" }).click();
    const preview3 = page.locator("dialog.mail-preview[open]");
    await preview3.waitFor({ timeout: 20000 });
    await preview3.getByRole("button", { name: "Hold in Mail Queue" }).click();
    const proof3 = stepupDialog();
    await proof3.waitFor({ timeout: 20000 });
    assert.equal(await queued("supporter_transition"), 0, "the hold waits for the proof too");
    await proof3.getByRole("button", { name: "Use Your Passkey" }).click();
    await page.locator(".alert", { hasText: /emails held in the mail queue\./ }).waitFor({ timeout: 20000 });
    assert.ok(await queued("supporter_transition", "held") > 0, "the emails are held");
    assert.equal(await queued("supporter_transition", "queued"), 0, "and none went straight to the queue");
    await page.screenshot({ path: path.join(OUT, "06-held.png"), fullPage: true });

    assert.deepEqual(errors.filter((e) => /stepup|passkey/i.test(e)), [], `no passkey errors in the page: ${errors.join(" | ")}`);
    await s.context.unrouteAll({ behavior: "ignoreErrors" });
  });
