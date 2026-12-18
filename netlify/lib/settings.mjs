import { validContactConfig, validateContactConfig } from "../../site/shared/recruitment.mjs";
import { isExploreState } from "../../site/shared/explore.mjs";
/* Operational settings. Values live in the `settings` table; every change is versioned in
 * `settings_history` with its author and reason. A setting can only be changed through
 * setSetting(), which validates against SETTING_RULES — so a template editor, a workbook cell or a
 * request body can never set an arbitrary key or an invalid value. */

import { SpillError } from "./errors.mjs";
import { safeHref, fill } from "../../site/shared/markup.mjs";
import { FIELD_BY_KEY } from "../../site/shared/registry.mjs";
import { isAllowedAddress } from "../../site/shared/address.mjs";
import { CAMPUS } from "../../site/shared/campus.generated.mjs";
import { refusals } from "./permissions.mjs";
import { validAnnouncements } from "../../site/shared/announcements.mjs";
import { SAFETY_EXIT_SETTING, isSafetyExitDestination, safetyExitDestination } from "../../site/shared/safety-exit.mjs";
import { validAiCheckQuestions } from "../../site/shared/ai-check.mjs";
import { localDay, PROGRAM_TZ } from "../../site/shared/time.mjs";
import { mirroredSetting, mirrorSetting, spoilSetting } from "./quiet.mjs";
import { invalidateSharedState } from "./shared-state.mjs";

const int = (min, max) => (v) => Number.isInteger(v) && v >= min && v <= max;
const oneOf = (...xs) => (v) => xs.includes(v);
const https = (v) => typeof v === "string" && /^https:\/\//.test(v) && !!safeHref(v);
const bool = (v) => typeof v === "boolean";
const domains = (v) => Array.isArray(v) && v.length <= 10 && v.every((d) => typeof d === "string" && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d));

/* Editor notes (Notes mode in the on-page editor, 15 November 2026): the shared list of notes editors
 * pin to pages, held as one array. A note is a work record, not content — it is stored here, outside
 * the content system, so it can never change what a visitor sees, and it is changed only through the
 * notes actions (netlify/actions/notes.mjs). The shape is the shared note record of the Notes mode
 * spec; `anchor.el` is SPILL's one extra: what kind of element the note is pinned to (heading, button,
 * link, …), which the copied position sentence is written from. */
const NOTE_ELS = ["page heading", "heading", "card heading", "button", "link", "image", "field", "list", "text"];
const validEditorNote = (n) => !!n && typeof n === "object" && !Array.isArray(n)
  && typeof n.id === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(n.id)
  && n.site === "spill"
  && !!n.page && typeof n.page.name === "string" && n.page.name.length <= 120
  && typeof n.page.route === "string" && n.page.route.length <= 300
  && !!n.anchor && (n.anchor.kind === "copy-key" || n.anchor.kind === "selector")
  && typeof n.anchor.id === "string" && n.anchor.id.length <= 300
  && typeof n.anchor.text === "string" && n.anchor.text.length <= 80
  && NOTE_ELS.includes(n.anchor.el)
  && typeof n.selector === "string" && n.selector.length <= 600
  && !!n.pos && Number.isFinite(n.pos.dx) && Number.isFinite(n.pos.dy) && n.pos.dx >= 0 && n.pos.dx <= 1 && n.pos.dy >= 0 && n.pos.dy <= 1
  && typeof n.text === "string" && n.text.length <= 2000
  && typeof n.author === "string" && n.author.length <= 120
  && typeof n.createdAt === "string" && n.createdAt.length <= 40
  && typeof n.fingerprint === "string" && /^[a-f0-9]{16}$/.test(n.fingerprint)
  && (n.state === "open" || n.state === "cleared")
  && (n.clearedAt === undefined || n.clearedAt === null || (typeof n.clearedAt === "string" && n.clearedAt.length <= 40));
const validEditorNotes = (v) => Array.isArray(v) && v.length <= 500 && v.every(validEditorNote)
  && new Set(v.map((n) => n.id)).size === v.length;

/* The per-editor copied marker for Notes mode (17 November 2026): beside the notes list, one small
 * record per editor holding the notes that editor last copied, as { noteId: hash of the note's
 * words } — the hash is computed in the browser at copy time (netlify/actions/notes.mjs). It holds
 * no note text and nothing about anyone else; it exists so the editor can mark another editor's
 * notes as new until they are copied. The key carries the editor's person id, so its rule is
 * matched by pattern (settingRule below) rather than listed: a marker is one person's own record,
 * changed only by the notes actions, and never appears in the general settings list. */
const validCopiedNotesMarker = (v) => !!v && typeof v === "object" && !Array.isArray(v)
  && Object.keys(v).length <= 500
  && Object.entries(v).every(([id, hash]) => /^[A-Za-z0-9_-]{1,40}$/.test(id) && typeof hash === "string" && /^[a-f0-9]{16}$/.test(hash));
export const editorNotesCopiedKey = (personId) => `editor.notes.copied.${personId}`;
const COPIED_MARKER_KEY = /^editor\.notes\.copied\.[0-9a-f-]{36}$/;

/* key → { perm, valid, screen? }. `perm` is the capability needed to change it. A rule with `screen` is
 * changed only on that screen's own action, never through the general settings list.
 * The words — each setting's label and the one short description under it in Operations › Settings —
 * are website text: they live in the copy registry as ops.setting.<key>.label / .desc and are read
 * through settingWords() below (3 December 2026; before that they were strings in this table, so
 * changing one took a code change). */
/* The campus's accepted address domains, as a person reads them ("@wisc.edu or @badgersupports.org"
 * at UW–Madison): the settings descriptions below name them from the campus config, so a campus
 * reads its own domains (multi-campus Phase 1, W2). */
const DOMAIN_LIST = CAMPUS.intake.domains.map((d) => `@${d}`).join(" or ");

/* The leadership settings name the campus's advising service. UW–Madison's is UHS, and its
 * leadership defaults are included; a campus whose defaults are not included reads the neutral
 * word until it names its own service (multi-campus Phase 1, W6). */
const ADVISOR_TERM = CAMPUS.leadership.defaultsIncluded ? "UHS" : "Campus";

export const SETTING_RULES = {
  "recruitment.contact_config": { perm: "recruitment.manage", valid: validContactConfig, screen: "recruitment" },
  "recruitment.enabled": { perm: "recruitment.manage", valid: bool, screen: "recruitment" },
  "recruitment.groups_enabled": { perm: "recruitment.manage", valid: bool, screen: "recruitment" },
  "recruitment.automation_approval": { perm: "recruitment.approve", valid: v => v === null || (v && /^[a-f0-9]{64}$/.test(v.fingerprint)), screen: "recruitment" },
  "program.mode": { perm: "settings.program", valid: oneOf("standard", "finals") },
  /* Break Mode (settings wizard, 28 November 2026): a dated mode for breaks. While it runs, response
   * windows use the finals window and no new offers go out; it stops applying after its end date. */
  "program.break": { perm: "settings.program", valid: bool },
  "program.break_from": { perm: "settings.program", valid: (v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(String(v)) },
  "program.break_until": { perm: "settings.program", valid: (v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(String(v)) },
  // The Explore page switch (owner, 12 November 2026): on / hidden / off; site/shared/explore.mjs holds the rule.
  "site.explore_page": { perm: "settings.program", valid: isExploreState },
  "intake.enabled": { perm: "settings.intake", valid: bool },
  "intake.break": { perm: "settings.intake", valid: bool },
  "intake.break_until": { perm: "settings.intake", valid: (v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(String(v)) },
  "intake.min_length": { perm: "settings.intake", valid: int(1, 200) },
  "intake.max_length": { perm: "settings.intake", valid: int(500, 10000) },
  /* The typing line in the homepage message form (the owner, 4 December 2026): the plain line
   * that appears when a visitor starts writing, asking for at least the shortest message.
   * Ships on (migration 092 seeds it); off, the line never appears and nothing else changes. */
  "intake.typing_note": { perm: "settings.intake", valid: bool },
  "alerts.quiet_days": { perm: "settings.intake", valid: int(0, 60) },
  "alerts.screening_days": { perm: "settings.intake", valid: int(0, 60) },
  "alerts.flagged_days": { perm: "settings.intake", valid: int(0, 60) },
  "alerts.cleared_days": { perm: "settings.intake", valid: int(0, 60) },
  "alerts.delivery_days": { perm: "settings.intake", valid: int(0, 60) },
  "alerts.question_days": { perm: "settings.intake", valid: int(0, 60) },
  "matching.initial_offers": { perm: "settings.workflow", valid: int(1, 10) },
  "matching.minimum_topic_score": { perm: "settings.workflow", valid: int(0, 2) },
  "matching.max_open_assignments": { perm: "settings.workflow", valid: int(0, 10) },
  "matching.max_assignments_per_month": { perm: "settings.workflow", valid: int(0, 100) },
  "matching.max_sensitive_per_month": { perm: "settings.workflow", valid: int(0, 100) },
  "matching.decline_pause_at": { perm: "settings.workflow", valid: int(0, 20) },
  "matching.decline_pause_days": { perm: "settings.workflow", valid: int(0, 365) },
  /* Strikes (G10; the draft Procedure's strike system, behind this switch — owner ruling, 2 December 2026):
   * off, the system is inert and nothing is recorded. On, a supporter who accepts a SPILL, misses the
   * response deadline and does not notify earns one strike (domain/strikes.mjs). The alert count only
   * emails coordinators; nothing is ever suspended or paused by a strike. */
  "matching.strikes_enabled": { perm: "settings.workflow", valid: bool },
  "matching.strikes_alert_at": { perm: "settings.workflow", valid: int(0, 20) },
  "reminders": { perm: "settings.workflow", valid: (v) => v && int(1, 48)(v.decision_before_hours) && int(1, 72)(v.response_before_hours) },
  "reminders.gap_hours": { perm: "settings.workflow", valid: int(0, 168) },
  "mail.mode": { perm: "settings.mail", valid: oneOf("paused", "test", "live") },
  /* The mail send pace (Nicholas, 3 December 2026; lib/mail/cadence.mjs): how often queued mail
   * goes out in batches, and the scheduled worker's rhythm with it. Locked: it changes only
   * through the cadence actions — the owner directly, or a change he approves — so both keys are
   * screen-marked and never appear in the general settings list. */
  "mail.send_cadence": { perm: "settings.mail", valid: oneOf(30, 60), screen: "mail-cadence" },
  "mail.send_cadence_request": { perm: "settings.mail", valid: (v) => v === null || (!!v && typeof v === "object" && !Array.isArray(v) && [30, 60].includes(Number(v.minutes)) && typeof v.by === "string" && typeof v.at === "string"), screen: "mail-cadence" },
  "mail.test_recipients": { perm: "settings.mail", valid: (v) => Array.isArray(v) && v.length <= 10 && v.every((r) => r && isAllowedAddress(r.email) && typeof r.label === "string") },
  "mail.route": { perm: "settings.mail", valid: (v) => v === "campus" || v === "central", screen: "setup" },
  "mail.morning_hour": { perm: "settings.workflow", valid: int(0, 23) },
  "mail.sender": { perm: "settings.mail", valid: (v) => v && isAllowedAddress(v.address) && typeof v.name === "string" && v.name.length <= 60 && typeof v.plus_addressing === "boolean" },
  "offers.include_message_in_email": { perm: "settings.workflow", valid: bool },
  "recipient.invitation_days": { perm: "settings.workflow", valid: int(1, 90) },
  "recipient.session_minutes": { perm: "settings.workflow", valid: int(10, 480) },
  "questions.enabled": { perm: "settings.workflow", valid: bool },
  "feedback.enabled": { perm: "settings.program", valid: bool },
  "recipient.link_requests_per_day": { perm: "settings.workflow", valid: int(1, 10) },
  "resources.max_age_days": { perm: "settings.workflow", valid: int(1, 90) },
  "completion.rule": { perm: "settings.workflow", valid: oneOf("on_provider_acceptance", "manual") },
  "cases.sensitive_topics": { perm: "settings.workflow", valid: (v) => Array.isArray(v) && v.length <= 20 && v.every((k) => typeof k === "string" && k.length <= 60 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(k)) },
  "membership.new_requirements": { perm: "settings.membership", valid: (v) => v && typeof v === "object" },
  "membership.returning_requirements": { perm: "settings.membership", valid: (v) => v && typeof v === "object" },
  "leadership.uhs_advisors": { perm: "settings.leadership", valid: (v) => Array.isArray(v) && v.length <= 10 && v.every((a) => a && typeof a.name === "string" && a.name.length <= 80 && typeof a.contact === "string" && a.contact.length <= 160) },
  "leadership.soc_form_url": { perm: "settings.leadership", valid: https },
  "leadership.soc_guidance_url": { perm: "settings.leadership", valid: https },
  "leadership.uhs_consult_url": { perm: "settings.leadership", valid: https },
  "leadership.urgent_help_url": { perm: "settings.leadership", valid: https },
  "practice.default_reviewer": { perm: "practice.send", valid: (v) => v === null || (typeof v === "string" && /^[0-9a-f-]{36}$/.test(v)) },
  "topics.comfort_scores": { perm: "settings.workflow", valid: (v) => v && typeof v === "object" },
  "applications.open": { perm: "settings.membership", valid: bool },
  "applications.review": { perm: "settings.membership", valid: oneOf("auto", "manual") },
  "applications.email_domains": { perm: "settings.membership", valid: domains },
  "applications.link_days": { perm: "settings.membership", valid: int(7, 365) },
  "applications.reminder_hours": { perm: "settings.membership", valid: int(0, 96) },
  "applications.nudge_days": { perm: "settings.membership", valid: int(0, 60) },
  "applications.connect_accounts": { perm: "settings.membership", valid: oneOf("auto", "manual") },
  "applications.nudge_max": { perm: "settings.membership", valid: int(0, 6) },
  "applications.missed_after_days": { perm: "settings.membership", valid: int(0, 60) },
  "applications.digest": { perm: "settings.membership", valid: bool },
  "alumni.signups_open": { perm: "settings.membership", valid: bool },
  "deadlines.policy_version": { perm: "settings.deadlines", valid: int(1, 10000) },
  "roles.permissions": { perm: "roles.permissions", valid: (v) => refusals(v).length === 0, screen: "permissions" },
  "announcements": { perm: "settings.intake", valid: validAnnouncements, screen: "announcements" },
  /* The Safety Exit button on every page, public and portal: where it leaves for. Empty is unset, and the
   * default (Google) applies; a set value counts only as a complete https address
   * (site/shared/safety-exit.mjs holds the one rule). */
  "safety.exit_url": { perm: "settings.intake", valid: (v) => v === "" || isSafetyExitDestination(v) },
  /* The AI Policy understanding check (owner, 12 November 2026): the questions a supporter answers before
   * agreeing to the AI Policy, changed only in their own editor (Operations › Settings). */
  "policy.ai_check": { perm: "settings.program", valid: validAiCheckQuestions, screen: "ai-policy-check" },
  /* G1, 30 October 2026 — Google sign-in through Connect. Only an Admin changes it (actions/admin.mjs › saveSetting). */
  "testing.mail_copies_to": { perm: "testing.manage", valid: (v) => typeof v === "string" && v.length <= 80, screen: "testing" },
  /* Notes mode (15 November 2026): changed only by the notes actions, which stamp each note's
   * author from the signed-in editor. Editing, removing and reading stay with content.edit;
   * creating a note is also open to any coordinator and the Associate Director (the owner,
   * 23 November 2026; netlify/actions/notes.mjs). Never in the general settings list. */
  "editor.notes": { perm: "content.edit", valid: validEditorNotes, screen: "editor-notes" },
  /* Leadership Applications (the owner's build, 21 November 2026): each position's lifecycle —
   * open or closed, its window, and who is eligible. Screen-marked: they change only through
   * the advancement.settings.save action, never the general settings list. */
  "advancement.coordinator.enabled": { perm: "advancement.configure", valid: bool, screen: "leadership-apps" },
  "advancement.coordinator.window": { perm: "advancement.configure", valid: (v) => !!v && typeof v === "object" && !Array.isArray(v) && (v.mode === "rolling" || (v.mode === "window" && /^\d{4}-\d{2}-\d{2}$/.test(v.opens || "") && /^\d{4}-\d{2}-\d{2}$/.test(v.closes || "") && v.closes >= v.opens)), screen: "leadership-apps" },
  "advancement.coordinator.eligibility": { perm: "advancement.configure", valid: (v) => !!v && typeof v === "object" && !Array.isArray(v) && ["active_supporter", "good_standing", "readiness_complete", "confirmed_coordinator"].every((k) => typeof v[k] === "boolean") && Object.keys(v).every((k) => ["active_supporter", "good_standing", "readiness_complete", "confirmed_coordinator"].includes(k)), screen: "leadership-apps" },
  "advancement.associate_director.enabled": { perm: "advancement.configure", valid: bool, screen: "leadership-apps" },
  "advancement.associate_director.window": { perm: "advancement.configure", valid: (v) => !!v && typeof v === "object" && !Array.isArray(v) && (v.mode === "rolling" || (v.mode === "window" && /^\d{4}-\d{2}-\d{2}$/.test(v.opens || "") && /^\d{4}-\d{2}-\d{2}$/.test(v.closes || "") && v.closes >= v.opens)), screen: "leadership-apps" },
  "advancement.associate_director.eligibility": { perm: "advancement.configure", valid: (v) => !!v && typeof v === "object" && !Array.isArray(v) && ["active_supporter", "good_standing", "readiness_complete", "confirmed_coordinator"].every((k) => typeof v[k] === "boolean") && Object.keys(v).every((k) => ["active_supporter", "good_standing", "readiness_complete", "confirmed_coordinator"].includes(k)), screen: "leadership-apps" },
};

/* Settings the Blobs mirror never answers for (NC-7, ruled 21 November 2026): safety-relevant switches
 * always read the table — the intake break and the sending pause must take effect the moment they are
 * saved, with no mirror between the save and the next read. Every other setting reads through the
 * mirror (lib/quiet.mjs): a hit is served without waking the database; a miss reads the table and
 * mirrors what it found; a save spoils the key's entry. Without Blobs, reads go to the table as before. */
/* testing.load_claim joins them: it is a lock written directly (lib/testing.mjs),
 * and a mirrored copy would hand the fictional load to two runs at once. */
const TABLE_ONLY_SETTINGS = new Set(["intake.break", "mail.mode", "testing.load_claim"]);
/* The words for the settings, resolved from the published site content (the raw published
 * data, or a resolved copy — either reads the same): each setting's label and description
 * from its registry keys, the registry default standing in for a key nobody has edited.
 * Three of the words name campus facts — the advising service's name, the accepted address
 * domains, the time-zone label — which the registry texts carry as placeholders, filled
 * here from the campus config so each campus reads its own. */
const SETTING_WORD_VARS = {
  "leadership.uhs_advisors": () => ({ advisor: ADVISOR_TERM }),
  "leadership.uhs_consult_url": () => ({ advisor: ADVISOR_TERM }),
  "leadership.urgent_help_url": () => ({ advisor: ADVISOR_TERM }),
  "mail.test_recipients": () => ({ domains: DOMAIN_LIST }),
  "mail.morning_hour": () => ({ timezone: CAMPUS.campus.timeZoneLabel }),
};
export function settingWords(copy, key) {
  const vars = SETTING_WORD_VARS[key] ? SETTING_WORD_VARS[key]() : {};
  const read = (suffix) => {
    const k = `ops.setting.${key}.${suffix}`;
    const v = copy && typeof copy[k] === "string" ? copy[k] : FIELD_BY_KEY[k] && FIELD_BY_KEY[k].default;
    return typeof v === "string" ? fill(v, vars) : "";
  };
  return { label: read("label") || key, desc: read("desc") };
}
export function allSettingWords(copy) {
  const out = {};
  for (const key of Object.keys(SETTING_RULES)) out[key] = settingWords(copy, key);
  return out;
}

export async function getSetting(db, key, fallback = null) {
  if (!TABLE_ONLY_SETTINGS.has(key)) {
    const m = await mirroredSetting(key);
    if (m) return m.value;
  }
  const r = await db.query(`SELECT value, version FROM settings WHERE key = $1`, [key]);
  if (!r.rows.length) return fallback;
  if (!TABLE_ONLY_SETTINGS.has(key)) await mirrorSetting(key, r.rows[0].value, r.rows[0].version);
  return r.rows[0].value;
}

export async function getSettings(db, keys) {
  const out = {};
  const wanted = [];
  for (const key of keys) {
    if (TABLE_ONLY_SETTINGS.has(key)) { wanted.push(key); continue; }
    const m = await mirroredSetting(key);
    if (m) out[key] = m.value; else wanted.push(key);
  }
  if (wanted.length) {
    const r = await db.query(`SELECT key, value, version, updated_at FROM settings WHERE key = ANY($1)`, [wanted]);
    for (const row of r.rows) { out[row.key] = row.value; if (!TABLE_ONLY_SETTINGS.has(row.key)) await mirrorSetting(row.key, row.value, row.version); }
  }
  return out;
}

/* The rule for a key: its listed rule, or the copied-marker rule for a per-editor marker key. */
export function settingRule(key) {
  if (Object.prototype.hasOwnProperty.call(SETTING_RULES, key)) return SETTING_RULES[key];
  if (COPIED_MARKER_KEY.test(key)) return { perm: "content.edit", valid: validCopiedNotesMarker, screen: "editor-notes" };
  return undefined;
}

export async function setSetting(db, key, value, { actorId, reason = "", expectedVersion } = {}) {
  const rule = settingRule(key);
  if (!rule) throw new SpillError("request.invalid", `unknown setting ${key}`);
  if (key === "recruitment.contact_config") {
    const problem = validateContactConfig(value);
    if (problem) throw new SpillError(problem.code, `invalid value for ${key}`, { extra: problem.field ? { field: problem.field } : {} });
  }
  if (!rule.valid(value)) throw new SpillError("request.invalid", `invalid value for ${key}`);
  if (key === "recruitment.enabled" && value === true) {
    const r = await import("./domain/recruitment.mjs");
    if (!await r.automationReady(db)) throw new SpillError("recruitment.approval", "approve automation before opening signup");
    await r.baselineEvents(db);
  }
  if (key === "recruitment.enabled" && value === false) {
    await db.query(`UPDATE outbound_messages SET status='suppressed',suppressed_reason='recruitment automation paused',render_spec=render_spec-'sealed'-'data' WHERE kind IN ('recruitment_intro','recruitment_training','recruitment_summary','recruitment_preferences') AND status IN ('queued','held')`);
    await (await import("./domain/recruitment.mjs")).baselineEvents(db);
  }
  if (key === "recruitment.contact_config" || key === "recruitment.enabled") await db.query(`DELETE FROM recruitment_summary_clock`);
  const cur = await db.query(`SELECT version FROM settings WHERE key = $1 FOR UPDATE`, [key]);
  const version = cur.rows.length ? Number(cur.rows[0].version) : 0;
  if (expectedVersion !== undefined && expectedVersion !== null && Number(expectedVersion) !== version) {
    throw new SpillError("version.conflict", "setting changed since it was loaded", { status: 409 });
  }
  const next = version + 1;
  await db.query(
    `INSERT INTO settings (key, value, version, updated_by, updated_at) VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, version = EXCLUDED.version,
       updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [key, JSON.stringify(value), next, actorId || null]);
  await db.query(`INSERT INTO settings_history (key, value, version, updated_by, reason) VALUES ($1, $2, $3, $4, $5)`,
    [key, JSON.stringify(value), next, actorId || null, String(reason).slice(0, 300)]);
  await spoilSetting(key, next);
  // The announcement rows and the break flag are carried by the shared-state note (shared-state.mjs):
  // a change to either empties the note at once, so the next read shows the new words.
  if (key === "announcements" || key === "intake.break") await invalidateSharedState();
  return next;
}

/* Where the Safety Exit button leaves for: the setting when it holds a usable https address, the default
 * otherwise. Decided by site/shared/safety-exit.mjs at the moment it is read, so a value that reached the
 * table past validation (a migration, a workbook) still can't send the button anywhere unusable. */
export async function safetyExitUrl(db) {
  return safetyExitDestination(await getSetting(db, SAFETY_EXIT_SETTING, ""));
}

export async function currentPolicy(db) {
  const v = await getSetting(db, "deadlines.policy_version", 1);
  const r = await db.query(`SELECT * FROM deadline_policies WHERE version = $1`, [Number(v)]);
  if (!r.rows.length) throw new SpillError("config.missing", "deadline policy missing");
  return r.rows[0];
}

/* When a SPILLer's responses usually arrive, in hours, from the deadline settings (the owner, 10 October 2026:
 * "use the settings for either finals or normal, so normal is 48 hours"): the time supporters have to accept plus
 * the longest writing window in the current program mode (overnight in normal times, the finals window during
 * finals). With the settings of 7 October: 12 + 36 = 48 normally, 12 + 48 = 60 in finals. 0 without a policy. */
/* Break Mode (settings wizard, 28 November 2026): on, and today inside its dates — the intake break's
 * rule (intakeOpen) applied to a second dated mode. An empty start date starts at once; an empty end
 * date stays on until the mode is switched off. After the end date the mode stops applying by itself. */
export async function breakActive(db, now = new Date()) {
  const s = await getSettings(db, ["program.break", "program.break_from", "program.break_until"]);
  if (s["program.break"] !== true) return false;
  const today = localDay(now, PROGRAM_TZ);
  if (s["program.break_from"] && today < s["program.break_from"]) return false;
  if (s["program.break_until"] && today > s["program.break_until"]) return false;
  return true;
}

/* The window mode in force: "finals" in Finals Mode or while a break runs, "standard" otherwise.
 * Every place that read program.mode to pick a response window reads this instead. */
export async function windowMode(db, now = new Date()) {
  if ((await getSetting(db, "program.mode", "standard")) === "finals") return "finals";
  return (await breakActive(db, now)) ? "finals" : "standard";
}

export async function expectedResponseHours(db) {
  try {
    const p = await currentPolicy(db);
    const finals = (await windowMode(db)) === "finals";
    return Number(p.decision_hours) + Number(finals ? p.finals_hours : Math.max(Number(p.standard_hours), Number(p.overnight_hours)));
  } catch { return 0; }
}

export async function policyById(db, id) {
  const r = await db.query(`SELECT * FROM deadline_policies WHERE id = $1`, [id]);
  return r.rows[0] || null;
}

export async function currentYear(db) {
  const r = await db.query(`SELECT label, starts_at FROM program_years WHERE is_current`);
  if (!r.rows.length) throw new SpillError("config.missing", "no current program year");
  return r.rows[0];
}

export async function senderSettings(db) {
  return (await getSetting(db, "mail.sender", null)) || { address: "spill@badgersupports.org", name: "Badger SPILL", plus_addressing: false };
}
