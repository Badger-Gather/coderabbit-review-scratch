/* Portal search names the settings themselves: a search that matches a setting offers it as a result
 * landing on the setting, ready to change. A setting is offered only to someone who may open the
 * surface it lives on — the settings list for anyone holding a settings capability (the list itself
 * renders what they cannot change read-only), and each other surface by its own capabilities. A
 * supporter, who can open no settings surface, is offered none. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor } from "./helpers.mjs";
import { searchSettings } from "../netlify/lib/settings-search.mjs";
import { allSettingWords } from "../netlify/lib/settings.mjs";

/* The settings' words as the registry holds them (no published edits). */
const WORDS = allSettingWords({});

let db;
const TECH = "casey.kim@example.org";        // technical coordinator: every settings.* capability
const RESPONSE = "jordan.rivera@example.org"; // response coordinator: program/workflow/intake, roles.view
const MEMBERSHIP = "morgan.lee@example.org";  // membership coordinator: settings.membership, recruitment.manage
const SUPPORTER = "alex.moreno@example.org";   // no settings capability at all

before(async () => { db = await freshDatabase(); await loadApp(); await seed(); });
after(async () => { await db.close(); await closeAdmin(); });

const search = async (who, q) => {
  const r = await api("portal.search", { q }, { cookie: await sessionFor(who) });
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.settings;
};
const forKey = (rows, key) => rows.find((x) => x.key === key);

test("'sign in' offers the Connect account creation setting, landing on it in Settings", async () => {
  for (const who of [TECH, MEMBERSHIP, RESPONSE]) {
    const row = forKey(await search(who, "sign in"), "applications.connect_accounts");
    assert.ok(row, `${who} is offered the setting`);
    assert.equal(row.href, "#/ops/settings?set=applications.connect_accounts");
    assert.equal(row.label, "Connect account creation");
    assert.equal(row.extra, "Settings");
    assert.deepEqual(Object.keys(row).sort(), ["extra", "href", "key", "label"], "a result is a name, a surface and an address — no value, no description");
  }
});

test("a mail setting is found by the words in its name, best match first", async () => {
  const rows = await search(TECH, "email sending mode");
  assert.equal(rows[0].key, "mail.mode");
  assert.equal(rows[0].href, "#/ops/settings?set=mail.mode");
  // The response coordinator cannot change mail settings but can open the list: the result is
  // offered, and the list itself renders the setting read-only for them.
  assert.ok(forKey(await search(RESPONSE, "email sending mode"), "mail.mode"));
});

test("a screening setting is found by its subject", async () => {
  const row = forKey(await search(RESPONSE, "screening"), "alerts.screening_days");
  assert.ok(row);
  assert.equal(row.href, "#/ops/settings?set=alerts.screening_days");
});

test("recruitment settings land inside Recruitment, and only for its own capabilities", async () => {
  const row = forKey(await search(MEMBERSHIP, "recruitment form"), "recruitment.enabled");
  assert.ok(row, "the membership coordinator is offered it");
  assert.equal(row.href, "#/ops/recruitment?set=recruitment.enabled");
  assert.equal(row.extra, "Recruitment");
  for (const who of [RESPONSE, TECH]) {
    const rows = await search(who, "recruitment form");
    assert.ok(!rows.some((x) => x.href.startsWith("#/ops/recruitment")), `${who} holds no recruitment capability and is offered none of its settings`);
  }
});

test("the announcements setting follows its own surface's capability", async () => {
  const row = forKey(await search(RESPONSE, "announcements"), "announcements");
  assert.ok(row);
  assert.equal(row.href, "#/ops/announcements?set=announcements");
  // Membership is offered it since the sunset fold (6 December 2026) gave that role the intake
  // settings area; the setting still follows the announcements surface's own capability.
  assert.ok(forKey(await search(MEMBERSHIP, "announcements"), "announcements"), "the fold gave Membership the announcements area");
});

test("role permissions are found by the word, for roles.view and not without it", async () => {
  const row = forKey(await search(RESPONSE, "permissions"), "roles.permissions");
  assert.ok(row);
  assert.equal(row.href, "#/ops/roles?set=roles.permissions");
  assert.equal(row.extra, "Roles & Permissions");
  // The Membership Coordinator finds it since the owner's ruling of 6 December 2026 gave that role
  // roles.view; without roles.view it stays hidden (the supporter search below covers that side).
  assert.ok(forKey(await search(MEMBERSHIP, "permissions"), "roles.permissions"));
});

test("a supporter is offered no settings, whatever the search", async () => {
  for (const q of ["sign in", "email sending mode", "screening", "permissions", "settings"]) {
    assert.deepEqual(await search(SUPPORTER, q), [], `nothing for "${q}"`);
  }
});

test("the master-only surfaces answer only to their own capabilities", () => {
  const all = { has: () => true };
  const copies = forKey(searchSettings(all, "real copies", WORDS), "testing.mail_copies_to");
  assert.ok(copies, "a master admin is offered the copies setting");
  assert.equal(copies.href, "#/ops/testing?set=testing.mail_copies_to");
  const none = { has: () => false };
  assert.deepEqual(searchSettings(none, "real copies", WORDS), []);
  assert.deepEqual(searchSettings(none, "sign in", WORDS), []);
  const programOnly = { has: (c) => c === "settings.program" };
  assert.ok(!forKey(searchSettings(programOnly, "real copies", WORDS), "testing.mail_copies_to"), "testing.manage is its own capability");
  assert.ok(forKey(searchSettings(programOnly, "ai policy", WORDS), "policy.ai_check"), "the AI policy check rides the settings page for settings.program");
});

test("results are capped and carry no setting values", () => {
  const rows = searchSettings({ has: () => true }, "email", WORDS);
  assert.ok(rows.length >= 1 && rows.length <= 6);
  for (const row of rows) assert.deepEqual(Object.keys(row).sort(), ["extra", "href", "key", "label"]);
});
