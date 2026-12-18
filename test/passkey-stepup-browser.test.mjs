/* The Passkeys card on a stale session, in a real browser (the owner's ruling,
 * 23 November 2026: the site prompts for the proof in place — nobody signs out and
 * back in by hand). With no passkey yet, adding one takes the sign-in round trip:
 * the Verify Identity pop-up's button goes through /api/auth/login and returns to
 * this card with a fresh session, the typed name kept. With a passkey, removing it
 * proves with that passkey in the same pop-up the bulk sends use, and the removal
 * completes where it started. The passkey is Chromium's WebAuthn virtual
 * authenticator (CDP). Screenshots are saved to evidence/passkey-stepup/.
 * Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, sql, sessionFor } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";
import { sha256Hex } from "../netlify/lib/crypto.mjs";

const MEMBER = "morgan.lee@example.org";
const OUT = path.join(process.cwd(), "evidence/passkey-stepup");

let db, site, ck, browser, page;
const setAuthAge = async (age) => {
  const token = decodeURIComponent(ck.split("=").slice(1).join("="));
  await sql(`UPDATE staff_sessions SET auth_at = NOW() - INTERVAL '${age}' WHERE token_hash = $1`, [sha256Hex(token)]);
};
const stepupDialog = () => page.locator("dialog[open]", { has: page.getByRole("heading", { name: "Verify Identity" }) });

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  ck = await sessionFor(MEMBER);
  site = await serveSite(handle);
  fs.mkdirSync(OUT, { recursive: true });
});
after(async () => { if (browser) await browser.close(); if (site) await site.close(); await db.close(); await closeAdmin(); });

test("a stale session adds its first passkey by the sign-in round trip, and removes by proof — in a real browser",
  { skip: skipUnless("chromium"), timeout: 240000 }, async () => {
    browser = await playwright.chromium.launch();
    const s = await signedInPage(browser, ck);
    page = s.page;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    await cdp.send("WebAuthn.addVirtualAuthenticator", { options: {
      protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true,
      isUserVerified: true, automaticPresenceSimulation: true } });

    /* 1. No passkey, session gone stale: the Add press opens the Verify Identity
       pop-up offering the round trip — never the old sign-in-again line. */
    await setAuthAge("2 hours");
    await page.goto(`${site.origin}/portal/#/account`);
    const pkCard = page.locator("section.card", { has: page.getByRole("heading", { name: "Passkeys", exact: true }) });
    await pkCard.waitFor({ timeout: 20000 });
    await page.locator("#passkey-name").fill("Phone");
    await page.getByRole("button", { name: "Add a Passkey" }).click();
    const dlg = stepupDialog();
    await dlg.waitFor({ timeout: 20000 });
    assert.match(await dlg.innerText(), /Passkeys are added within 15 minutes of signing in\. Sign in to continue\./);
    assert.equal(await pkCard.getByText("Sign in again to add or remove a passkey.").count(), 0,
      "the dead-end line is never drawn");
    await page.screenshot({ path: path.join(OUT, "after-verify-identity.png") });

    /* The button takes the portal's own sign-in door and names this card as the
       way back; the typed name is kept for the return. The rig has no Connect to
       answer the trip, so the door is answered here with the return the real one
       makes — straight back to this card. */
    await setAuthAge("0 hours");
    let loginUrl = null;
    await page.route("**/api/auth/login**", (route) => {
      loginUrl = route.request().url();
      route.fulfill({ status: 302, headers: { location: "/portal/#/account" } });
    });
    await dlg.getByRole("button", { name: "Sign In" }).click();
    await pkCard.waitFor({ timeout: 20000 });
    assert.ok(loginUrl, "the Sign In button set off for the sign-in door");
    assert.equal(new URL(loginUrl).searchParams.get("next"), "/portal/#/account",
      "the round trip returns to the Passkeys card");
    assert.equal(await page.locator("#passkey-name").inputValue(), "Phone",
      "the typed name survived the round trip");
    assert.equal(await page.evaluate(() => sessionStorage.getItem("spill.passkeyName")), null,
      "the kept name is spent on return");
    await page.unrouteAll({ behavior: "ignoreErrors" });

    /* 2. The card the trip returned to is fresh: the add runs at once. */
    await page.getByRole("button", { name: "Add a Passkey" }).click();
    await pkCard.locator(".alert", { hasText: "Passkey added." }).waitFor({ timeout: 20000 });
    await pkCard.getByText("Phone", { exact: true }).waitFor({ timeout: 10000 });

    /* 3. Stale again, now holding a passkey: the card's own read still says fresh
       (it was read on load), so the server's refusal is what surfaces — and the
       recovery proves in place and the removal completes where it started. */
    await setAuthAge("2 hours");
    await pkCard.getByRole("button", { name: "Remove" }).click();
    const proof = stepupDialog();
    await proof.waitFor({ timeout: 20000 });
    await proof.getByRole("button", { name: "Use Your Passkey" }).click();
    await pkCard.locator(".alert", { hasText: "Passkey removed." }).waitFor({ timeout: 20000 });
    await pkCard.getByText("No passkeys yet.").waitFor({ timeout: 10000 });

    await s.context.unrouteAll({ behavior: "ignoreErrors" });
  });
