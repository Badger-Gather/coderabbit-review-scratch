/* The content editor's own validators (audit stage 08, HIGH 1): validateField and
 * validateTemplate in staff-data.js each declared a loop variable named `t`, shadowing
 * the translator they call inside the loop, so the first field problem they existed to
 * report threw `TypeError: t is not a function` instead — and the editor's publish path
 * showed a crash where the validation message belonged. These tests call the served
 * site's own module in a real browser with the two inputs that crashed it: a list field
 * whose item carries a javascript: URL, and a template using an unknown placeholder.
 * Each must come back as problem objects carrying their messages. Fictional data only.
 * Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

const RC = "jordan.rivera@example.org";
let db, site, cookie;

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
  cookie = await sessionFor(RC);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };
  test(`validateField and validateTemplate report problems instead of throwing (${name})`, opts, async () => {
    const browser = await playwright[name].launch();
    try {
      const s = await signedInPage(browser, cookie);
      await s.page.goto(`${site.origin}/portal/`);
      await dismissWelcome(s.page);
      const out = await s.page.evaluate(async () => {
        const sd = await import("/assets/js/lib/staff-data.js");
        await sd.loadPortalData();
        await sd.loadEmailData();
        const res = {};
        const listField = { key: "proof.links", label: "Links", type: "list", item: { link: "url" } };
        try { res.field = sd.validateField(listField, [{ link: "javascript:alert(1)" }]); }
        catch (e) { res.fieldError = `${e.name}: ${e.message}`; }
        try { res.fieldClean = sd.validateField(listField, [{ link: "https://example.org" }]); }
        catch (e) { res.fieldCleanError = `${e.name}: ${e.message}`; }
        const key = sd.TEMPLATE_KEYS[0];
        const base = sd.effectiveTemplate(key, null);
        try { res.template = sd.validateTemplate(key, { ...base, subject: "Hello {{not_a_real_var}}" }); }
        catch (e) { res.templateError = `${e.name}: ${e.message}`; }
        return res;
      });
      assert.equal(out.fieldError, undefined, "validateField must not throw on the problem it reports");
      const unsafe = (out.field || []).filter((p) => p.code === "content.unsafe_link");
      assert.equal(unsafe.length, 1, "the javascript: link is reported as an unsafe link");
      assert.ok(unsafe[0].message && unsafe[0].message.length > 0, "the problem carries its message");
      assert.equal(out.fieldCleanError, undefined);
      assert.deepEqual(out.fieldClean, [], "a sound list field reports no problems");
      assert.equal(out.templateError, undefined, "validateTemplate must not throw on the problem it reports");
      const missing = (out.template || []).filter((p) => p.code === "content.missing_variable");
      assert.ok(missing.length >= 1, "the unknown placeholder is reported");
      assert.ok(missing[0].message && missing[0].message.length > 0, "the problem carries its message");
    } finally { await browser.close(); }
  });
}
