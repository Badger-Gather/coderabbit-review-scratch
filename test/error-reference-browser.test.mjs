/* The error reference, rendered (the error-reference scheme, adopted 4 December 2026):
 * the portal's error box shows the reference as its last line, under the message — proven
 * here with the advancement not-interested error, the scheme's specimen. The body the box
 * renders is not invented for the test: it is the exact body the server itself returned
 * for the same call moments earlier (captured through the API door below), replayed at
 * the page through the rig's hook, because in the live flow the page reaches the start
 * button only with interest recorded — where the server would let the start through.
 * Chromium only; skipped where Playwright has no browser installed. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";
import { isValidIncidentCode } from "../netlify/lib/refcode.mjs";
import { errorNumberFor } from "../site/shared/error-registry.mjs";

const TAYLOR = "taylor.brooks@example.org";   // Operations Coordinator — holds advancement.configure
const ALEX = "alex.moreno@example.org";       // Student Supporter — holds advancement.apply only

let db, site, origin, cookie, realBody;

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  const { tx } = await import("../netlify/lib/db.mjs");
  const adv = await import("../netlify/lib/domain/advancement.mjs");
  const taylorId = await personId(TAYLOR);
  await tx(async (d) => {
    const cur = await adv.currentTemplate(d, "coordinator");
    await adv.publishTemplate(d, taylorId, "Taylor Brooks", "coordinator", cur.def);
  });
  await setSettingRaw("advancement.coordinator.enabled", true);
  await setSettingRaw("advancement.coordinator.eligibility",
    { active_supporter: true, good_standing: true, readiness_complete: false, confirmed_coordinator: false });
  const alexId = await personId(ALEX);
  const [{ label }] = await sql(`SELECT label FROM program_years WHERE is_current`);
  await sql(`INSERT INTO supporters (person_id, ssid, activated_at) VALUES ($1,'#9001',NOW()) ON CONFLICT DO NOTHING`, [alexId]);
  await sql(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
             VALUES ($1,$2,'Returning','Active','Available',NOW()) ON CONFLICT DO NOTHING`, [alexId, label]);
  cookie = await sessionFor(ALEX);
  // The server's own answer to a start with no interest recorded: the body the box must render.
  const { setCookies, ...body } = await api("advancement.start", { position: "coordinator" }, { cookie });
  assert.equal(body.code, "advancement.not_interested", JSON.stringify(body));
  assert.ok(body.reference, "the server's body carries the reference");
  realBody = body;
  // Interest on, so the apply page shows its start sheet (where the start press happens).
  const on = await api("advancement.interest", { position: "coordinator", on: true }, { cookie });
  assert.equal(on.ok, true, JSON.stringify(on));
  site = await serveSite(handle);
  origin = site.origin;
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

test("the advancement not-interested error box ends with its reference line (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page, hooks } = await signedInPage(browser, cookie, { width: 1280, height: 900 });
    page.setDefaultTimeout(15000);
    hooks["advancement.start"] = () => ({ status: 200, contentType: "application/json", body: JSON.stringify(realBody) });
    await page.goto(`${origin}/portal/#/advancement/apply/coordinator`);
    await page.getByRole("button", { name: "Begin", exact: true }).click();
    // The start sheet's error opens as the error pop-up (ui.js showError sends a
    // non-dialog target there), carrying the box's own nodes.
    const box = page.locator("dialog.error-dialog[open] .error-popup-body");
    await box.waitFor({ state: "visible" });
    const text = (await box.textContent()).replace(/\s+/g, " ").trim();
    assert.ok(text.startsWith("Record your interest in this position first."), `the message stands first: ${text}`);
    const m = new RegExp(`Reference: E${errorNumberFor("advancement.not_interested")} · ([0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4})$`).exec(text);
    assert.ok(m, `the reference is the box's last line: ${text}`);
    assert.ok(isValidIncidentCode(m[1]), "the shown incident code passes its check character");
    assert.equal(m[1], realBody.reference.split(" · ")[1], "the box shows the very incident the server sent");
  } finally { await browser.close(); }
});
