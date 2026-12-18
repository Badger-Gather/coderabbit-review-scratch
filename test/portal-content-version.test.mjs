/* portal.content, portal.emailContent and their version stamps (the speed fixes, 25 and
 * 26 November 2026): the boot reply carries the site words and the operations map only —
 * the email template definitions travel on their own call, under their own stamp. A load
 * that sends the stamp of the copy it already holds gets the stamp alone back while
 * nothing in that scope has been published since; a publish moves only its own scope's
 * stamp, so an email publish no longer sends every signed-in person the whole site set
 * again, nor a wording publish the templates. A load that sends no stamp, or one that
 * does not match, always gets the whole set for that scope. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor } from "./helpers.mjs";

const STAFF = "casey.kim@example.org";
let db, ck;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); ck = await sessionFor(STAFF); });
after(async () => { await db.close(); await closeAdmin(); });

test("the boot reply carries the words and no templates; each stamp answers 'unchanged' on its own", async () => {
  const first = await api("portal.content", {}, { cookie: ck });
  assert.equal(first.ok, true, JSON.stringify(first).slice(0, 200));
  assert.ok(typeof first.version === "string" && first.version, "the boot reply carries its stamp");
  assert.ok(first.content && Object.keys(first.content).length > 100, "the boot reply carries the words");
  assert.equal(first.email, undefined, "the boot reply carries no template definitions");

  const again = await api("portal.content", { knownVersion: first.version }, { cookie: ck });
  assert.equal(again.ok, true);
  assert.equal(again.unchanged, true, "the same stamp is answered 'unchanged'");
  assert.equal(again.version, first.version);
  assert.equal(again.content, undefined, "no words travel with the short answer");
  assert.ok(JSON.stringify(again).length < JSON.stringify(first).length / 10, "the short answer is short");

  const stale = await api("portal.content", { knownVersion: "0" }, { cookie: ck });
  assert.equal(stale.unchanged, undefined, "a stamp that does not match is not answered 'unchanged'");
  assert.equal(stale.version, first.version);
  assert.ok(stale.content, "a stamp that does not match gets the whole set");

  const emFirst = await api("portal.emailContent", {}, { cookie: ck });
  assert.equal(emFirst.ok, true, JSON.stringify(emFirst).slice(0, 200));
  assert.ok(typeof emFirst.version === "string" && emFirst.version, "the email reply carries its own stamp");
  assert.ok(emFirst.email && emFirst.email.templates && emFirst.email.templates.intake_confirmation, "the email reply carries the template definitions");
  assert.ok(emFirst.email.templateKeys && emFirst.email.templateKeys.length > 0, "the email reply carries the template keys");
  assert.equal(emFirst.content, undefined, "the email reply carries no site words");

  const emAgain = await api("portal.emailContent", { knownVersion: emFirst.version }, { cookie: ck });
  assert.equal(emAgain.unchanged, true, "the email stamp is answered 'unchanged' on its own");
  assert.equal(emAgain.email, undefined, "no templates travel with the email short answer");
});

test("a publish moves only its own scope's stamp", async () => {
  const boot0 = await api("portal.content", {}, { cookie: ck });
  const em0 = await api("portal.emailContent", {}, { cookie: ck });

  // A wording publish moves the boot stamp, and the next ask gets the whole set, new word included.
  const saved = await api("editor.save", { scope: "site", changes: { "portal.nav.label": { value: "Portal Sections, Updated" } } }, { cookie: ck });
  assert.equal(saved.ok, true, JSON.stringify(saved).slice(0, 300));
  assert.equal(saved.published, true, JSON.stringify(saved).slice(0, 300));
  const afterSite = await api("portal.content", { knownVersion: boot0.version }, { cookie: ck });
  assert.equal(afterSite.unchanged, undefined, "the old boot stamp no longer matches after a wording publish");
  assert.notEqual(afterSite.version, boot0.version, "the wording publish moved the boot stamp");
  assert.equal(afterSite.content["portal.nav.label"], "Portal Sections, Updated", "the new word is in the set");
  assert.equal(afterSite.email, undefined, "the boot reply still carries no template definitions");

  const emAfterSite = await api("portal.emailContent", { knownVersion: em0.version }, { cookie: ck });
  assert.equal(emAfterSite.unchanged, true, "a wording publish does not move the email stamp");

  const caught = await api("portal.content", { knownVersion: afterSite.version }, { cookie: ck });
  assert.equal(caught.unchanged, true, "the new boot stamp is the current one");

  // An email template publish moves the email stamp only: the boot set is untouched.
  const { TEMPLATES } = await import("../site/shared/email-templates.mjs");
  const edited = { ...TEMPLATES.intake_confirmation, subject: "Fictional new subject ({{spill_id}})" };
  const ep = await api("editor.save", { scope: "email", changes: { "templates.intake_confirmation": { value: edited } } }, { cookie: ck });
  assert.equal(ep.ok, true, JSON.stringify(ep).slice(0, 300));
  const bootAfterEmail = await api("portal.content", { knownVersion: afterSite.version }, { cookie: ck });
  assert.equal(bootAfterEmail.unchanged, true, "an email publish does not move the boot stamp");
  const emAfterEmail = await api("portal.emailContent", { knownVersion: em0.version }, { cookie: ck });
  assert.equal(emAfterEmail.unchanged, undefined, "the email publish moved the email stamp");
  assert.notEqual(emAfterEmail.version, em0.version);
  assert.ok(emAfterEmail.email.templates.intake_confirmation && emAfterEmail.email.templateKeys.length > 0, "the whole definitions set is served again");
});
