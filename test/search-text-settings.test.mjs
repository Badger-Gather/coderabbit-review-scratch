/* Search All Text's settings corpus (admin.mjs › ops.settings.index, lib/settings-find.mjs): every
 * setting's label and description as a searchable text, generated from the setting rules and
 * their registry words — the same words the settings UI reads — and offered only to someone
 * who may open the surface the setting lives on (the rule the 15 November 2026 unfindable-settings audit verified for search, and that
 * portal search's settings half applies). Proven here: the corpus is the settings themselves, so no
 * second copy can drift; the master account is offered all 62 settings; each role is offered
 * exactly the settings on surfaces it may open — no more, so nothing surfaces for a role that
 * cannot open it; an editor who may open no settings surface is offered none; and every hit lands
 * on the surface that changes the setting, folded under the area the settings page itself uses. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { SETTING_RULES, allSettingWords } from "../netlify/lib/settings.mjs";
import { CAPABILITIES, MASTER_ONLY_CAPS } from "../netlify/lib/roles.mjs";
import { settingsTextsFor } from "../netlify/lib/settings-find.mjs";

const principalWith = (caps) => { const s = new Set(caps); return { has: (c) => s.has(c) }; };
const MASTER = principalWith([...Object.values(CAPABILITIES).flat(), ...MASTER_ONLY_CAPS]);
const keysOf = (rows) => rows.map((r) => r.key);
const ALL_KEYS = Object.keys(SETTING_RULES);
/* The settings' words as the registry holds them (no published edits): what the corpus
 * is generated from, through the same resolver the actions use. */
const WORDS = allSettingWords({});

test("the corpus is the settings themselves: every setting, its own label and description", () => {
  const rows = settingsTextsFor(MASTER, WORDS);
  // editor.notes (Notes mode's data, merged into this tree after this corpus was built) names
  // no surface — notes are changed in place on the pages themselves — so it is one of the
  // rules the corpus cannot point at, and not offered. mail.route (multi-campus Phase 3, W3)
  // is the other: its surface is the setup wizard, which is not a settings surface — the
  // route is changed there, pre-open, and on an open instance there is nowhere to land.
  assert.equal(rows.length, ALL_KEYS.filter((k) => k !== "editor.notes" && k !== "mail.route").length);
  // 78 rules: mail.route joined with multi-campus Phase 3 (W3); matching.decline_pause_at
  // joined with the decline build (18 November 2026) and matching.required_responses left
  // with the caps removal (19 November 2026); the six advancement.* lifecycle settings
  // joined with Leadership Applications (21 November 2026); matching.decline_pause_days,
  // program.break, program.break_from, program.break_until and alumni.signups_open joined
  // with the settings wizards (28 November 2026); alerts.cleared_days, alerts.delivery_days
  // and alerts.question_days joined with the middle aging alerts (2 December 2026);
  // cases.sensitive_topics joined with the supporter check-ins (2 December 2026), and
  // matching.strikes_enabled and matching.strikes_alert_at with the strikes build (2 December 2026),
  // and matching.max_assignments_per_month and matching.max_sensitive_per_month with the caps build (2 December 2026);
  // mail.send_cadence and mail.send_cadence_request joined with the send pace (3 December 2026);
  // intake.typing_note joined with the homepage typing line (4 December 2026).
  assert.equal(ALL_KEYS.length, 81);
  for (const row of rows) {
    const rule = SETTING_RULES[row.key];
    assert.ok(rule, `${row.key} is a real setting`);
    assert.equal(row.label, WORDS[row.key].label, `${row.key} label comes from the registry words`);
    assert.equal(row.desc, WORDS[row.key].desc || "", `${row.key} description comes from the registry words`);
  }
});

test("every hit lands on the surface that changes the setting", () => {
  const byKey = Object.fromEntries(settingsTextsFor(MASTER, WORDS).map((r) => [r.key, r]));
  assert.equal(byKey["alerts.quiet_days"].href, "#/ops/settings?set=alerts.quiet_days");
  assert.equal(byKey["recruitment.enabled"].href, "#/ops/recruitment?set=recruitment.enabled");
  assert.equal(byKey["announcements"].href, "#/ops/announcements?set=announcements");
  assert.equal(byKey["policy.ai_check"].href, "#/ops/settings?set=policy.ai_check");
  assert.equal(byKey["roles.permissions"].href, "#/ops/roles?set=roles.permissions");
  assert.equal(byKey["testing.mail_copies_to"].href, "#/ops/testing?set=testing.mail_copies_to");
});

test("a list setting is folded under the area its own perm names, as the settings page folds it", () => {
  const byKey = Object.fromEntries(settingsTextsFor(MASTER, WORDS).map((r) => [r.key, r]));
  assert.equal(byKey["alerts.quiet_days"].area, "intake");
  assert.equal(byKey["mail.morning_hour"].area, "workflow");
  assert.equal(byKey["mail.mode"].area, "mail");
  assert.equal(byKey["deadlines.policy_version"].area, "deadlines");
  assert.equal(byKey["recruitment.enabled"].area, "", "a screen setting has no list area");
});

test("the Technical Coordinator is offered every surface it may open — and not Recruitment or Testing", () => {
  const keys = keysOf(settingsTextsFor(principalWith(CAPABILITIES.technical_coordinator), WORDS));
  assert.equal(keys.length, 68);
  assert.ok(!keys.some((k) => k.startsWith("recruitment.")), "Recruitment does not open for this role");
  assert.ok(!keys.includes("testing.mail_copies_to"), "Testing does not open for this role");
  assert.ok(keys.includes("mail.mode"));
  assert.ok(keys.includes("safety.exit_url"));
  assert.ok(keys.includes("roles.permissions"), "Roles & Permissions opens to view for this role");
});

test("the Associate Director is offered all but the master-only Testing copies setting", () => {
  const keys = keysOf(settingsTextsFor(principalWith(CAPABILITIES.associate_director), WORDS));
  assert.equal(keys.length, 78);
  assert.ok(!keys.includes("testing.mail_copies_to"));
  assert.ok(keys.includes("recruitment.automation_approval"));
  assert.ok(keys.includes("alerts.screening_days"));
});

test("the Response Coordinator is offered the settings it owns, and nothing on a closed surface", () => {
  const keys = keysOf(settingsTextsFor(principalWith(CAPABILITIES.response_coordinator), WORDS));
  assert.equal(keys.length, 74, "66 before the sunset fold of 6 December 2026 added the operations and technical settings areas");
  assert.ok(keys.includes("alerts.screening_days"), "the setting this role changes and could not find");
  assert.ok(keys.includes("alerts.cleared_days") && keys.includes("alerts.delivery_days") && keys.includes("alerts.question_days"), "the middle aging thresholds sit beside it");
  assert.ok(keys.includes("safety.exit_url"));
  assert.ok(!keys.some((k) => k.startsWith("recruitment.")));
  assert.ok(!keys.includes("testing.mail_copies_to"));
});

test("the Membership Coordinator reaches Recruitment and the list, and — since the fold — the operations and technical surfaces too", () => {
  const keys = keysOf(settingsTextsFor(principalWith(CAPABILITIES.membership_coordinator), WORDS));
  assert.equal(keys.length, 78, "67 before the sunset fold of 6 December 2026 added the operations and technical settings areas");
  assert.ok(keys.includes("recruitment.contact_config"));
  assert.ok(keys.includes("applications.digest"));
  assert.ok(keys.includes("announcements"), "Announcements needs settings.intake, which the fold gave this role");
  assert.ok(keys.includes("policy.ai_check"), "the AI Policy editor needs settings.program, which the fold gave this role");
  assert.ok(keys.includes("roles.permissions"), "Roles & Permissions opens to view since the owner's grant of roles.view (6 December 2026)");
  assert.ok(!keys.includes("testing.mail_copies_to"));
});

test("an editor who may open no settings surface is offered no setting", () => {
  const contentOnly = principalWith(["portal.access", "directory.read", "content.edit", "content.publish", "content.test_send", "practice.library"]);
  assert.deepEqual(settingsTextsFor(contentOnly, WORDS), []);
});

test("a Student Supporter is offered no setting", () => {
  assert.deepEqual(settingsTextsFor(principalWith(CAPABILITIES.supporter), WORDS), []);
});
