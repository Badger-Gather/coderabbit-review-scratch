/* LEADERSHIP APPLICATIONS — ADVANCEMENT (the owner's build, 21 November 2026).
 *
 * The domain half of the Leadership Applications and Advancement System: templates as published
 * content, the lifecycle settings (whether a position is open, its window, who is eligible),
 * interest records, applications pinned to the template version they answered, appointments,
 * and the Connect sync queue. The portal actions live in netlify/actions/advancement.mjs; the
 * later streams (interest and applying, review, appointment and sync) build on this file and on
 * the contract in the foundation handoff.
 *
 * The capability prefix is advancement.* on purpose: leadership.* already means the flagged-
 * SPILL review workflow (netlify/actions/leadership.mjs). Templates live in the leadership_apps
 * content scope — every edit publishes a new immutable version at once, no draft state (the
 * owner's ruling, 21 November 2026) — and leadership_applications.template_version pins the
 * version an application answered (0 = the built-in template), the form_responses pattern. */

import crypto from "node:crypto";
import * as content from "../content.mjs";
import { SpillError } from "../errors.mjs";
import { getSetting, getSettings } from "../settings.mjs";
import { audit } from "../audit.mjs";
import { readinessFor } from "./readiness.mjs";
import { sniffFile } from "./forms.mjs";
import { localDay, PROGRAM_TZ } from "../../../site/shared/time.mjs";
import { FILE_ACCEPT, FILE_MAX_BYTES, validateAnswers, allQuestions } from "../../../site/shared/forms.mjs";
import {
  LEADERSHIP_POSITIONS, effectiveLeadershipTemplate, validateLeadershipTemplate, templateStage,
  applicantFormDef,
} from "../../../site/shared/leadership-templates.mjs";
import { LABEL_FOR_ROLE, holdsRoleSql } from "../roles.mjs";

export { LEADERSHIP_POSITIONS };
export const TEMPLATE_SCOPE = "leadership_apps";
export const templateKey = (position) => `templates.${position}`;

/* The stored application status at each stage an applicant or reviewer reads. Appointed reads
 * as pending_activation until the appointment's onboarding completes (activated_at), then
 * active; interest is recorded before an application exists. */
export const APPLICATION_STATUSES = ["draft", "submitted", "under_review", "recommended", "approved",
  "declined", "returned", "withdrawn", "appointed"];
export const OPEN_STATUSES = ["draft", "submitted", "under_review", "recommended", "approved", "returned"];

export function stageOf(application, appointment = null) {
  if (!application) return "interest";
  if (application.status !== "appointed") return application.status;
  return appointment && appointment.activated_at ? "active" : "pending_activation";
}

/* A stage as the person reading it should see it: the words of the template version the
 * application answered (or the current template, before an application exists). */
export function stagePresentation(def, application, appointment = null) {
  return templateStage(def, stageOf(application, appointment));
}

/* ---------- templates: read, publish, duplicate ---------- */

/* The template in force for a position: its definition, the scope's published version number
 * (the version an application started now pins), and whether this position has a published
 * template of its own yet — until it does, its definition is the built-in default. */
function templateFromHead(position, h) {
  const own = !!(h.data && h.data.templates && h.data.templates[position]);
  return { def: effectiveLeadershipTemplate(position, h.data || {}), version: h.version, published: own };
}

export async function currentTemplate(db, position) {
  return templateFromHead(position, await content.head(db, TEMPLATE_SCOPE));
}

/* Every position's current template from the one head read: the scope's head is shared by
 * all positions, so a screen that needs all of them (Today) pays for it once. */
export async function currentTemplates(db) {
  const h = await content.head(db, TEMPLATE_SCOPE);
  return new Map(LEADERSHIP_POSITIONS.map((position) => [position, templateFromHead(position, h)]));
}

/* The template at one published version — the version an application pinned. Version 0 is the
 * built-in default. A version that never existed reads as null. */
export async function templateAt(db, position, version) {
  if (!version) return { def: effectiveLeadershipTemplate(position, {}), version: 0, published: false };
  let data;
  try { data = await content.versionData(db, TEMPLATE_SCOPE, version); }
  catch (e) { if (e && e.code === "not_found") return null; throw e; }
  const own = !!(data && data.templates && data.templates[position]);
  return { def: effectiveLeadershipTemplate(position, data), version, published: own };
}

/* Publish a template: the one write path. The definition is checked first; a publish is a new
 * immutable version of the whole scope carrying both positions, exactly as the content editor
 * publishes (saveDraft then publishKeys inside the same transaction), with the other position's
 * current value untouched. Returns { version } — the version every application started after
 * this moment pins. */
export async function publishTemplate(db, actorId, actorName, position, def, note = "Leadership template published") {
  const problems = validateLeadershipTemplate(position, def);
  if (problems.length) throw new SpillError("content.invalid", problems[0].detail, { extra: { problems } });
  const key = templateKey(position);
  const pub = await content.head(db, TEMPLATE_SCOPE);
  const base = content.digest(content.effectiveValue(TEMPLATE_SCOPE, pub.data || {}, key) ?? null);
  const saved = await content.saveDraft(db, TEMPLATE_SCOPE, { [key]: { value: def, base } },
    { actorId, actorName: actorName || "", allOrNothing: true });
  if (saved.conflicts && saved.conflicts.length) {
    throw new SpillError("version.conflict", "the template changed while you were editing; reload and publish again", { status: 409 });
  }
  const out = await content.publishKeys(db, TEMPLATE_SCOPE, [key], { actorId, note });
  await audit(db, { actorId, action: "advancement.template_published", targetType: "content", targetId: TEMPLATE_SCOPE,
    details: { position, version: out.version, cycle: def.cycle || "" } });
  return { version: out.version };
}

/* A new cycle starts by duplicating the published template: the same definition under the new
 * cycle's label, published as a new immutable version. The old version is untouched — the
 * applications that answered it still read it back exactly. */
export async function duplicateTemplate(db, actorId, actorName, position, cycle) {
  const { def } = await currentTemplate(db, position);
  const next = JSON.parse(JSON.stringify(def));
  next.cycle = String(cycle || "").trim();
  const out = await publishTemplate(db, actorId, actorName, position, next, "Leadership template duplicated for a new cycle");
  await audit(db, { actorId, action: "advancement.template_duplicated", targetType: "content", targetId: TEMPLATE_SCOPE,
    details: { position, version: out.version, cycle: next.cycle } });
  return out;
}

/* ---------- the lifecycle settings: open or closed, the window, eligibility ---------- */

/* The defaults (the owner's ruling, 21 November 2026): a position starts closed until an admin
 * opens it; Coordinator interest asks for an Active Student Supporter in good standing with
 * readiness complete; Associate Director asks for a Coordinator (the confirmed_coordinator
 * condition, which reads holding a coordinator role — see eligibilityFacts); there is no
 * prior-service minimum anywhere. Every condition is a setting an admin can change. */
export const LIFECYCLE_DEFAULTS = {
  coordinator: {
    enabled: false,
    window: { mode: "rolling" },
    eligibility: { active_supporter: true, good_standing: true, readiness_complete: true, confirmed_coordinator: false },
  },
  associate_director: {
    enabled: false,
    window: { mode: "rolling" },
    eligibility: { active_supporter: false, good_standing: true, readiness_complete: false, confirmed_coordinator: true },
  },
};

/* One position's lifecycle from its three setting values, stored or not. */
function lifecycleFrom(position, { enabled, window, eligibility }) {
  const base = LIFECYCLE_DEFAULTS[position];
  return {
    enabled: enabled === null || enabled === undefined ? base.enabled : !!enabled,
    window: window && typeof window === "object" ? window : base.window,
    eligibility: { ...base.eligibility, ...(eligibility && typeof eligibility === "object" ? eligibility : {}) },
  };
}

export async function lifecycle(db, position) {
  const [enabled, window, eligibility] = await Promise.all([
    getSetting(db, `advancement.${position}.enabled`),
    getSetting(db, `advancement.${position}.window`),
    getSetting(db, `advancement.${position}.eligibility`),
  ]);
  return lifecycleFrom(position, { enabled, window, eligibility });
}

/* Every position's lifecycle from one settings read (Today builds all of them at once). */
export async function lifecycles(db) {
  const keys = LEADERSHIP_POSITIONS.flatMap((position) => [
    `advancement.${position}.enabled`, `advancement.${position}.window`, `advancement.${position}.eligibility`]);
  const values = await getSettings(db, keys);
  return new Map(LEADERSHIP_POSITIONS.map((position) => [position, lifecycleFrom(position, {
    enabled: values[`advancement.${position}.enabled`],
    window: values[`advancement.${position}.window`],
    eligibility: values[`advancement.${position}.eligibility`],
  })]));
}

/* Is the position taking interest or applications right now: enabled, and inside its window
 * when it has one. Dates are calendar days in the program's own timezone. */
export function windowOpen(lc, now = new Date()) {
  if (!lc || !lc.enabled) return false;
  const w = lc.window || { mode: "rolling" };
  if (w.mode !== "window") return true;
  const today = localDay(now, PROGRAM_TZ);
  if (w.opens && today < w.opens) return false;
  if (w.closes && today > w.closes) return false;
  return true;
}

/* ---------- eligibility ---------- */

/* The facts eligibility reads. active: the buildPrincipal liveSupporter test — an Active
 * supporter record and an Active year in the current program year. good standing: not
 * suspended in SPILL, not disabled centrally, not removed, and active on the intranet.
 * readiness: nothing missing from the readiness list. coordinator: holding one of the four
 * coordinator roles the way the rest of SPILL counts it — the role's label on the person's
 * intranet record while the account stands open (roles.mjs › rolesFromLabels, the test
 * buildPrincipal and holdsRoleSql read). It deliberately does NOT read the
 * role_confirmations ledger: that ledger gates a role's confidential permissions only,
 * and for a role with none (Membership, Operations and Technical Coordinators under the
 * standard sets) its row is never put to anyone and stands pending for as long as the
 * person serves — reading it here greyed out the Associate Director card for sitting
 * Coordinators (the owner's report, 4 December 2026). holds: the same reading for the
 * role each position appoints to, so a person is never offered interest in a role they
 * already hold. */
export async function eligibilityFacts(db, personId) {
  const coordinatorTest = COORDINATOR_ROLE_KEYS.map((r) => holdsRoleSql("p.intranet_roles", r)).join(" OR ");
  const { rows: [row] } = await db.query(
    `SELECT (EXISTS (SELECT 1 FROM supporter_years sy JOIN program_years py ON py.label = sy.program_year
                      WHERE sy.person_id = p.id AND py.is_current AND sy.annual_status = 'Active')
             AND EXISTS (SELECT 1 FROM supporters s
                          WHERE s.person_id = p.id AND s.record_status = 'Active')) AS active_supporter,
            (p.suspended_at IS NULL AND p.central_disabled_at IS NULL
              AND NOT p.removed_from_spill AND p.intranet_active) AS good_standing,
            (p.intranet_active AND NOT p.removed_from_spill AND (${coordinatorTest})) AS coordinator,
            (p.intranet_active AND NOT p.removed_from_spill AND ${holdsRoleSql("p.intranet_roles", "associate_director")}) AS associate_director
       FROM people p WHERE p.id = $1`, [personId]);
  if (!row) return null;
  const readiness = await readinessFor(db, personId);
  return {
    active_supporter: !!row.active_supporter,
    good_standing: !!row.good_standing,
    readiness_complete: readiness.missing.length === 0,
    confirmed_coordinator: !!row.coordinator,
    holds: { coordinator: !!row.coordinator, associate_director: !!row.associate_director },
  };
}

const CONDITION_LABELS = {
  active_supporter: "an Active Student Supporter",
  good_standing: "in good standing",
  readiness_complete: "readiness complete",
  confirmed_coordinator: "a confirmed Coordinator",
};

/* Which of the position's switched-on conditions this person meets, and which they miss.
 * A condition the settings switch off is not asked for at all. */
export async function eligibilityFor(db, personId, position) {
  const lc = await lifecycle(db, position);
  const facts = await eligibilityFacts(db, personId);
  if (!facts) return { eligible: false, conditions: [], missing: ["no record"], facts: null };
  const conditions = Object.keys(CONDITION_LABELS)
    .filter((k) => lc.eligibility[k])
    .map((k) => ({ key: k, label: CONDITION_LABELS[k], met: !!facts[k] }));
  const missing = conditions.filter((c) => !c.met).map((c) => c.label);
  return { eligible: missing.length === 0, conditions, missing, facts };
}

/* ---------- interest ---------- */

/* Express interest: one live row per person per position. Re-expressing after an earlier
 * interest ended starts a new row — the history stays. */
export async function expressInterest(db, actorId, personId, position) {
  const { def } = await currentTemplate(db, position);
  const { rows: [row] } = await db.query(
    `INSERT INTO leadership_interest (person_id, position, cycle)
     VALUES ($1,$2,$3) ON CONFLICT (person_id, position) WHERE ended_at IS NULL DO NOTHING
     RETURNING *`, [personId, position, def.cycle || ""]);
  if (row) {
    await audit(db, { actorId, action: "advancement.interest_expressed", targetType: "person", targetId: personId,
      details: { position, cycle: def.cycle || "" } });
    return row;
  }
  const { rows: [existing] } = await db.query(
    `SELECT * FROM leadership_interest WHERE person_id=$1 AND position=$2 AND ended_at IS NULL`, [personId, position]);
  return existing || null;
}

/* Turn interest off: the row ends, it is never deleted. A started application draft is a
 * separate row and is not touched here — the applicant stream owns what happens to it. */
export async function endInterest(db, actorId, personId, position) {
  const { rows: [row] } = await db.query(
    `UPDATE leadership_interest SET ended_at = NOW(), ended_by = $3
      WHERE person_id=$1 AND position=$2 AND ended_at IS NULL RETURNING *`,
    [personId, position, actorId || null]);
  if (row) await audit(db, { actorId, action: "advancement.interest_ended", targetType: "person", targetId: personId, details: { position } });
  return row || null;
}

export async function activeInterest(db, personId, position) {
  const { rows: [row] } = await db.query(
    `SELECT * FROM leadership_interest WHERE person_id=$1 AND position=$2 AND ended_at IS NULL`,
    [personId, position]);
  return row || null;
}

/* Every position's live interest for one person, in one read (Today). The first row per
 * position wins, as activeInterest's single-row read does. */
export async function activeInterests(db, personId) {
  const { rows } = await db.query(
    `SELECT * FROM leadership_interest WHERE person_id=$1 AND ended_at IS NULL`, [personId]);
  const out = new Map();
  for (const row of rows) if (!out.has(row.position)) out.set(row.position, row);
  return out;
}

/* ---------- applications ---------- */

/* Start an application: a draft pinned to the template version in force at this moment. The
 * one-open-application rule is the table's partial unique index; a person with an open
 * application gets that one back (the applicant stream checks first). */
export async function startApplication(db, actorId, personId, position) {
  const { def, version } = await currentTemplate(db, position);
  const { rows: [row] } = await db.query(
    `INSERT INTO leadership_applications (person_id, position, cycle, template_version)
     VALUES ($1,$2,$3,$4) RETURNING *`, [personId, position, def.cycle || "", version]);
  await recordEvent(db, row.id, "created", actorId, { templateVersion: version, cycle: def.cycle || "" });
  await audit(db, { actorId, action: "advancement.application_started", targetType: "person", targetId: personId,
    details: { position, application: row.id, templateVersion: version } });
  return row;
}

export async function applicationById(db, id) {
  const { rows: [row] } = await db.query(`SELECT * FROM leadership_applications WHERE id=$1`, [id]);
  return row || null;
}

export async function openApplication(db, personId, position) {
  const { rows: [row] } = await db.query(
    `SELECT * FROM leadership_applications WHERE person_id=$1 AND position=$2
       AND status = ANY($3) ORDER BY created_at DESC LIMIT 1`,
    [personId, position, OPEN_STATUSES]);
  return row || null;
}

/* Every position's open application for one person, in one read (Today): the latest per
 * position, as openApplication reads it one position at a time. */
export async function openApplications(db, personId) {
  const { rows } = await db.query(
    `SELECT * FROM leadership_applications WHERE person_id=$1 AND status = ANY($2)
      ORDER BY created_at DESC`, [personId, OPEN_STATUSES]);
  const out = new Map();
  for (const row of rows) if (!out.has(row.position)) out.set(row.position, row);
  return out;
}

/* Append to an application's history. Details never hold answers. */
export async function recordEvent(db, applicationId, kind, actorId, details = {}) {
  await db.query(
    `INSERT INTO leadership_application_events (application_id, kind, actor_id, details)
     VALUES ($1,$2,$3,$4)`, [applicationId, kind, actorId || null, JSON.stringify(details || {})]);
}

/* ---------- appointments and the Connect sync ---------- */

/* Queue an appointment update for Connect: one outbox row carrying the person's Connect sub —
 * the only key the sync ever uses — and the payload the Connect action applies. The sync
 * stream sends it, reads Connect's echo back, and marks the row and the appointment from the
 * result; a failure leaves the row failed with its next attempt time, safe to retry. */
export async function queueAppointmentSync(db, appointment, payload) {
  const { rows: [person] } = await db.query(
    `SELECT intranet_subject FROM people WHERE id=$1`, [appointment.person_id]);
  const { rows: [row] } = await db.query(
    `INSERT INTO leadership_sync_queue (appointment_id, person_id, subject, payload)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [appointment.id, appointment.person_id, person ? (person.intranet_subject || "") : "", JSON.stringify(payload || {})]);
  return row;
}

/* ---------- the applicant's side (stream 2): interest, drafts, uploads, sending, withdrawing ---------- */

/* The most recent application, whatever state it is in — what the tracking view reads when no
 * application is open. */
export async function latestApplication(db, personId, position) {
  const { rows: [row] } = await db.query(
    `SELECT * FROM leadership_applications WHERE person_id=$1 AND position=$2
      ORDER BY created_at DESC LIMIT 1`, [personId, position]);
  return row || null;
}

/* The template definition an application answers to: the version it pinned when it started.
 * Versions are immutable, so this is the definition the applicant was shown; a version that
 * somehow does not read back falls back to the current template rather than stranding them. */
export async function pinnedDef(db, application) {
  const at = await templateAt(db, application.position, application.template_version);
  if (at) return at.def;
  return (await currentTemplate(db, application.position)).def;
}

/* The pinned definitions for a set of applications at once (Today): one read per distinct
 * pinned version rather than one per application, and the current templates read once,
 * only for an application whose pinned version no longer reads back. Each application's
 * definition is exactly what pinnedDef reads for it alone. */
export async function pinnedDefs(db, applications) {
  const out = new Map();
  const versions = [...new Set(applications.map((a) => a.template_version).filter((v) => v))];
  const dataByVersion = new Map();
  await Promise.all(versions.map(async (version) => {
    try { dataByVersion.set(version, { found: true, data: await content.versionData(db, TEMPLATE_SCOPE, version) }); }
    catch (e) { if (e && e.code === "not_found") dataByVersion.set(version, { found: false }); else throw e; }
  }));
  let current = null;
  for (const app of applications) {
    if (!app.template_version) { out.set(app.id, effectiveLeadershipTemplate(app.position, {})); continue; }
    const entry = dataByVersion.get(app.template_version);
    if (entry && entry.found) { out.set(app.id, effectiveLeadershipTemplate(app.position, entry.data)); continue; }
    if (!current) current = await currentTemplates(db);
    out.set(app.id, current.get(app.position).def);
  }
  return out;
}

/* The person's name and address as their account holds them — the application is prefilled
 * from the account, so no question asks for them again (a template question may not bind to
 * a record: any bind/profile mark on one is a stray, dropped with a warning when the
 * template publishes (leadership-templates.mjs › cleanLeadershipTemplate)). */
export async function personIdentity(db, personId) {
  const { rows: [p] } = await db.query(
    `SELECT name, preferred_name, email, account_kind FROM people WHERE id=$1`, [personId]);
  return p ? { name: p.preferred_name || p.name || "", email: p.email || "", isTest: p.account_kind === "fixture" } : { name: "", email: "", isTest: false };
}

/* The people who currently hold a leadership role, by display name — the same reading
 * eligibilityFacts uses for its holds fact: the role's label on the person's intranet
 * record while the account stands open, and not removed. Display only: the Associate
 * Director card names them (the owner, 6 December 2026); nothing about eligibility,
 * interest, or applications reads this list. */
export async function roleHolders(db, role) {
  const { rows } = await db.query(
    `SELECT name, preferred_name FROM people p
      WHERE p.intranet_active AND NOT p.removed_from_spill AND ${holdsRoleSql("p.intranet_roles", role)}
      ORDER BY name`, []);
  return rows.map(displayName).filter(Boolean);
}

/* One position as the person themselves reads it — Your Account's Leadership Opportunities
 * section and the application page both draw from this: whether the position is open, whether
 * the person is eligible (and what is missing, in plain words), their live interest, their
 * application (the open one, else the latest) with the stage words of the version it pinned,
 * and the files on it. Internal review notes are never part of this view. */
export async function positionView(db, personId, position) {
  const lc = await lifecycle(db, position);
  const current = await currentTemplate(db, position);
  const eligibility = await eligibilityFor(db, personId, position);
  const interest = await activeInterest(db, personId, position);
  const application = (await openApplication(db, personId, position))
    || (await latestApplication(db, personId, position));
  let appointment = null;
  if (application && application.appointment_id) {
    const { rows: [a] } = await db.query(
      `SELECT id, activated_at, effective_date FROM leadership_appointments WHERE id=$1`,
      [application.appointment_id]);
    appointment = a || null;
  }
  const stageDef = application ? await pinnedDef(db, application) : current.def;
  const heldRoles = (eligibility.facts && eligibility.facts.holds) || {};
  const holdsThisRole = !!heldRoles[position];
  /* Holding a role above this position's (an Associate Director over the Coordinator
   * position), without holding this one: a display fact only — the card offers no
   * interest control for the lower role either and shows the person's standing
   * instead of an eligibility line. Eligibility itself is unchanged: holding the
   * higher role does not satisfy this position's conditions (an Associate Director
   * alone is not a Coordinator — see eligibilityFacts). */
  const holdsAbove = !holdsThisRole && LEADERSHIP_POSITIONS.some(
    (p, i) => i > LEADERSHIP_POSITIONS.indexOf(position) && !!heldRoles[p]);
  /* The people currently holding the Associate Director role, named on that
   * position's card (the owner, 6 December 2026): there is usually one, and it
   * can be more. The Coordinator view carries an empty list — its card names
   * nobody, the role being held by many. */
  const holders = position === "associate_director" ? await roleHolders(db, "associate_director") : [];
  return {
    position,
    /* Already holding the role this position appoints to: the card offers no interest
     * control for it, and the interest action refuses it (actions/advancement.mjs). */
    holdsRole: holdsThisRole,
    holdsAbove,
    holders,
    open: windowOpen(lc),
    window: lc.window,
    eligibility: { eligible: eligibility.eligible, missing: eligibility.missing, conditions: eligibility.conditions },
    interest: interest ? { id: interest.id, expressedAt: interest.expressed_at, cycle: interest.cycle } : null,
    template: { title: current.def.title, description: current.def.description, cycle: current.def.cycle || "" },
    application: application ? {
      id: application.id, status: application.status, cycle: application.cycle,
      templateVersion: application.template_version, createdAt: application.created_at,
      updatedAt: application.updated_at, submittedAt: application.submitted_at,
    } : null,
    stage: stagePresentation(stageDef, application, appointment),
    /* The appointment itself, when there is one (stream 5): its id is how the actions
     * layer hangs the appointee's own onboarding checklist off this view. */
    appointment: appointment ? {
      id: appointment.id, activatedAt: appointment.activated_at, effectiveDate: appointment.effective_date,
    } : null,
    files: application ? await applicationFiles(db, application.id) : [],
  };
}

/* ---------- uploads (the form_files pattern, on the application itself) ---------- */

export async function applicationFiles(db, applicationId) {
  const { rows } = await db.query(
    `SELECT id, question_id, name, mime, size FROM leadership_application_files
      WHERE application_id = $1 ORDER BY created_at`, [applicationId]);
  return rows.map((f) => ({ id: f.id, name: f.name, mime: f.mime, size: f.size, question: f.question_id }));
}

/* The files validateAnswers may attach: this application's own uploads, by id. */
async function filesCtx(db, applicationId) {
  const files = await applicationFiles(db, applicationId);
  return Object.fromEntries(files.map((f) => [f.id, { mime: f.mime, question: f.question }]));
}

/* One application's uploads are capped the way one form owner's are (forms.mjs): the files
 * stay with the application for good, so an application that could be refilled forever would
 * keep 3 MB a file in the one shared database. */
export const APPLICATION_MAX_FILES = 20;
export const APPLICATION_FILE_BYTES = 50 * 1024 * 1024;

/* The file's display name, cleaned the way forms.mjs cleans an upload's. */
const cleanFileName = (s) => String(s || "").split(/[\\/]/).pop().replace(/[\u0000-\u001F\u007F"<>]/g, "").trim().slice(0, 120) || "file";

/* Save one upload on a draft application: the question must take a file in the form the
 * pinned template defines, and the file is checked by its own bytes, not its name. */
export async function saveApplicationUpload(db, application, { questionId, name, dataBase64 }) {
  const formDef = applicantFormDef(await pinnedDef(db, application));
  const q = allQuestions(formDef).find((x) => x.id === questionId && x.type === "file");
  if (!q) throw new SpillError("form.file", "that question takes no file");
  const raw = String(dataBase64 || "");
  if (!raw || raw.length > Math.ceil(FILE_MAX_BYTES / 3) * 4 + 8) throw new SpillError("form.file_too_large", "file too large");
  const buf = Buffer.from(raw, "base64");
  if (!buf.length || buf.length > FILE_MAX_BYTES) throw new SpillError("form.file_too_large", "file too large");
  const mime = sniffFile(buf);
  if (!mime || !(FILE_ACCEPT[q.accept] || []).includes(mime)) throw new SpillError("form.file_type", "that kind of file isn't accepted here");
  const { rows: [held] } = await db.query(
    `SELECT COUNT(*)::int AS n, COALESCE(SUM(size), 0)::bigint AS bytes FROM leadership_application_files
      WHERE application_id = $1`, [application.id]);
  if (held.n >= APPLICATION_MAX_FILES || Number(held.bytes) + buf.length > APPLICATION_FILE_BYTES) {
    throw new SpillError("advancement.too_many_files", "this application holds as many files as it can keep");
  }
  const { rows: [row] } = await db.query(
    `INSERT INTO leadership_application_files (application_id, person_id, question_id, name, mime, size, sha256, bytes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [application.id, application.person_id, q.id, cleanFileName(name), mime, buf.length,
      crypto.createHash("sha256").update(buf).digest("hex"), buf]);
  return { id: row.id, name: cleanFileName(name), mime, size: buf.length };
}

/* ---------- drafts, sending, withdrawing ---------- */

const EDITABLE_STATUSES = ["draft", "returned"];

/* A draft save checks the answers the way a send does, except that an unanswered question is
 * not yet a problem — so what is stored is always clean, and a half-written answer that could
 * never be sent is refused now rather than at the end. */
function relaxedDef(formDef) {
  return { ...formDef, sections: (formDef.sections || []).map((s) => ({ ...s,
    questions: (s.questions || []).map((q) => ({ ...q, required: false })) })) };
}

export async function saveDraftAnswers(db, actorId, application, raw) {
  if (!EDITABLE_STATUSES.includes(application.status)) {
    throw new SpillError("advancement.locked", "this application has been sent and can't be changed");
  }
  const formDef = applicantFormDef(await pinnedDef(db, application));
  const { answers, errors } = validateAnswers(relaxedDef(formDef), raw, { files: await filesCtx(db, application.id) });
  if (errors.length) throw new SpillError("form.invalid", "some answers need attention", { extra: { errors } });
  const { rows: [row] } = await db.query(
    `UPDATE leadership_applications SET answers = $2, updated_at = NOW()
      WHERE id = $1 AND status = ANY($3) RETURNING *`,
    [application.id, JSON.stringify(answers), EDITABLE_STATUSES]);
  if (!row) throw new SpillError("advancement.locked", "this application has been sent and can't be changed");
  return row;
}

/* Send: the full check against the pinned template's form, then the status moves in the same
 * statement that guards it — a second send finds the application already sent and is refused,
 * so a repeated Send can never send twice. A returned application sends again the same way. */
export async function submitApplication(db, actorId, application, raw) {
  if (!EDITABLE_STATUSES.includes(application.status)) {
    throw new SpillError("advancement.locked", "this application has been sent and can't be changed");
  }
  const formDef = applicantFormDef(await pinnedDef(db, application));
  const { answers, errors } = validateAnswers(formDef, raw, { files: await filesCtx(db, application.id) });
  if (errors.length) throw new SpillError("form.invalid", "some answers need attention", { extra: { errors } });
  const resubmitted = application.status === "returned";
  const { rows: [row] } = await db.query(
    `UPDATE leadership_applications SET answers = $2, status = 'submitted', submitted_at = NOW(), updated_at = NOW()
      WHERE id = $1 AND status = ANY($3) RETURNING *`,
    [application.id, JSON.stringify(answers), EDITABLE_STATUSES]);
  if (!row) throw new SpillError("advancement.locked", "this application has been sent and can't be changed");
  await recordEvent(db, row.id, resubmitted ? "resubmitted" : "submitted", actorId, {});
  await audit(db, { actorId, action: resubmitted ? "advancement.application_resubmitted" : "advancement.application_submitted",
    targetType: "person", targetId: application.person_id,
    details: { position: application.position, application: row.id } });
  return row;
}

/* The states a sent application can still be withdrawn from. An approved application is with
 * the appointment workflow (stream 3 and later), not the applicant's to withdraw here. */
export const WITHDRAWABLE_STATUSES = ["submitted", "under_review", "recommended", "returned"];

/* Withdraw a sent application: a recorded act, never a deletion — the application, its answers
 * and its history stay, marked withdrawn. The interest that fed it ends with it, so the Today
 * task goes; expressing interest again starts a fresh application. */
export async function withdrawApplication(db, actorId, application) {
  if (!WITHDRAWABLE_STATUSES.includes(application.status)) {
    throw new SpillError("advancement.cant_withdraw", "this application can't be withdrawn now");
  }
  const { rows: [row] } = await db.query(
    `UPDATE leadership_applications SET status = 'withdrawn', updated_at = NOW()
      WHERE id = $1 AND status = ANY($2) RETURNING *`,
    [application.id, WITHDRAWABLE_STATUSES]);
  if (!row) throw new SpillError("advancement.cant_withdraw", "this application can't be withdrawn now");
  await recordEvent(db, row.id, "withdrawn", actorId, {});
  await audit(db, { actorId, action: "advancement.application_withdrawn",
    targetType: "person", targetId: application.person_id,
    details: { position: application.position, application: row.id } });
  await endInterest(db, actorId, application.person_id, application.position);
  return row;
}

/* ---------- the reviewers' side (stream 3): lists, the full record, stage moves, notes,
 * comparison, and confirming an appointment ---------- */

/* The statuses a reviewer ever sees. A draft is the applicant's own unfinished work — it is
 * never listed, never opened, never compared here. */
export const REVIEW_STATUSES = ["submitted", "under_review", "recommended", "approved",
  "declined", "returned", "withdrawn", "appointed"];

/* The stage moves a reviewer may make, and from where. The line runs Submitted → Under
 * Review → Recommended → Approved; Declined and Returned step off it. Declining asks for
 * the reason (Board Policy XXII: the reason for a denial is recorded) — the reason rides
 * the stage event as an internal note; the applicant sees only their template's declined
 * words, never the note. Appointment is not a move here: it is the confirmation below. */
export const REVIEW_MOVES = {
  under_review: { from: ["submitted"] },
  recommended: { from: ["under_review"] },
  approved: { from: ["recommended"] },
  declined: { from: ["submitted", "under_review", "recommended"], note: true },
  returned: { from: ["under_review", "recommended"] },
};

const displayName = (row) => (row && (row.preferred_name || row.name)) || "";

/* The stage words for many applications at once: one read per pinned template version. */
async function stageLabels(db, applications) {
  const defs = new Map();
  const out = new Map();
  for (const app of applications) {
    const k = `${app.position}:${app.template_version}`;
    if (!defs.has(k)) {
      const at = await templateAt(db, app.position, app.template_version);
      defs.set(k, at ? at.def : (await currentTemplate(db, app.position)).def);
    }
    out.set(app.id, defs.get(k));
  }
  return out;
}

async function appointmentsByApplication(db, applications) {
  const ids = applications.map((a) => a.id);
  if (!ids.length) return new Map();
  const { rows } = await db.query(
    `SELECT * FROM leadership_appointments WHERE application_id = ANY($1)`, [ids]);
  return new Map(rows.map((r) => [r.application_id, r]));
}

/* One application as a reviewer reads it in a list: who, which position and cycle, where it
 * stands (the stage words of the version it pinned — the same words the applicant sees),
 * what it asks for (a Coordinator application's areas, whole), and when it moved last. */
function reviewRow(app, person, def, appointment) {
  const stage = stagePresentation(def, app, appointment);
  return {
    id: app.id, personId: app.person_id,
    person: { name: displayName(person), email: person.email || "", isTest: person.account_kind === "fixture" },
    position: app.position, cycle: app.cycle || "", status: app.status,
    stage: stage.key, stageLabel: stage.label,
    area: Array.isArray(app.answers && app.answers.area) ? app.answers.area : null,
    submittedAt: app.submitted_at, createdAt: app.created_at, updatedAt: app.updated_at,
    templateVersion: app.template_version,
  };
}

/* The review list for one position, filtered by cycle and status. Drafts never appear. */
export async function reviewList(db, { position, cycle = "", status = "" } = {}) {
  const clauses = ["a.position = $1", "a.status <> 'draft'"];
  const args = [position];
  if (cycle) { args.push(cycle); clauses.push(`a.cycle = $${args.length}`); }
  if (status && REVIEW_STATUSES.includes(status)) { args.push(status); clauses.push(`a.status = $${args.length}`); }
  const { rows } = await db.query(
    `SELECT a.*, p.name, p.preferred_name, p.email, p.account_kind FROM leadership_applications a
       JOIN people p ON p.id = a.person_id
      WHERE ${clauses.join(" AND ")}
      ORDER BY a.submitted_at DESC NULLS LAST, a.created_at DESC`, args);
  const defs = await stageLabels(db, rows);
  const appointments = await appointmentsByApplication(db, rows);
  const { rows: cycleRows } = await db.query(
    `SELECT DISTINCT cycle FROM leadership_applications
      WHERE position = $1 AND status <> 'draft' AND cycle <> '' ORDER BY cycle`, [position]);
  return {
    applications: rows.map((r) => reviewRow(r, r, defs.get(r.id), appointments.get(r.id) || null)),
    cycles: cycleRows.map((r) => r.cycle),
  };
}

/* The person's record as a reviewer reads it beside an application: who they are and the
 * roles and title the intranet gives them, their supporter record and current year, their
 * readiness (training) state, the roles SPILL has confirmed them in, their approved
 * practice, whether this position's eligibility conditions hold for them, and their whole
 * leadership history. Nothing here is SPILL content — these are personnel facts. */
export async function personRecord(db, personId, position) {
  const { rows: [p] } = await db.query(
    `SELECT name, preferred_name, email, account_kind, intranet_roles, intranet_title, intranet_active,
            suspended_at, central_disabled_at, removed_from_spill,
            (intranet_subject IS NOT NULL AND intranet_subject <> '') AS linked
       FROM people WHERE id = $1`, [personId]);
  if (!p) return null;
  const { rows: [supporter] } = await db.query(
    `SELECT ssid, record_status, permanent_status, activated_at FROM supporters WHERE person_id = $1`, [personId]);
  const { rows: [year] } = await db.query(
    `SELECT sy.program_year, sy.annual_status, sy.availability, sy.participation
       FROM supporter_years sy JOIN program_years py ON py.label = sy.program_year
      WHERE sy.person_id = $1 AND py.is_current`, [personId]);
  const readiness = await readinessFor(db, personId);
  const { rows: confirmations } = await db.query(
    `SELECT role, status, decided_at FROM role_confirmations WHERE person_id = $1 ORDER BY role`, [personId]);
  const { rows: [practice] } = await db.query(
    `SELECT COUNT(*)::int AS approved, MAX(approved_at) AS latest FROM practice_attempts
      WHERE person_id = $1 AND status = 'approved'`, [personId]);
  const eligibility = await eligibilityFor(db, personId, position);
  const { rows: interests } = await db.query(
    `SELECT position, cycle, expressed_at, ended_at FROM leadership_interest
      WHERE person_id = $1 ORDER BY expressed_at DESC`, [personId]);
  const { rows: past } = await db.query(
    `SELECT * FROM leadership_applications WHERE person_id = $1 ORDER BY created_at DESC`, [personId]);
  const pastAppointments = await appointmentsByApplication(db, past);
  const pastDefs = await stageLabels(db, past);
  return {
    name: displayName(p), email: p.email || "", isTest: p.account_kind === "fixture",
    title: p.intranet_title || "",
    roles: Array.isArray(p.intranet_roles) ? p.intranet_roles : [],
    linked: !!p.linked,
    standing: {
      intranetActive: !!p.intranet_active,
      suspended: !!p.suspended_at, centrallyDisabled: !!p.central_disabled_at,
      removed: !!p.removed_from_spill,
      goodStanding: eligibility.facts ? eligibility.facts.good_standing : false,
    },
    supporter: supporter ? {
      ssid: supporter.ssid, recordStatus: supporter.record_status,
      permanentStatus: supporter.permanent_status, activatedAt: supporter.activated_at,
    } : null,
    year: year ? {
      label: year.program_year, annualStatus: year.annual_status,
      availability: year.availability, participation: year.participation,
    } : null,
    readiness: {
      year: readiness.year, annualStatus: readiness.annualStatus,
      requirements: Object.entries(readiness.requirements || {})
        .map(([kind, r]) => ({ kind, required: !!r.required, done: !!r.done, at: r.at || null })),
      missing: readiness.missing || [],
    },
    confirmations: confirmations.map((c) => ({
      role: c.role, label: LABEL_FOR_ROLE[c.role] || c.role, status: c.status, decidedAt: c.decided_at,
    })),
    practice: { approved: practice ? practice.approved : 0, latest: practice ? practice.latest : null },
    eligibility: { eligible: eligibility.eligible, conditions: eligibility.conditions, missing: eligibility.missing },
    history: {
      interest: interests.map((i) => ({
        position: i.position, cycle: i.cycle || "", expressedAt: i.expressed_at, endedAt: i.ended_at,
      })),
      applications: past.map((a) => ({
        id: a.id, position: a.position, cycle: a.cycle || "", status: a.status,
        stage: stageOf(a, pastAppointments.get(a.id) || null),
        stageLabel: stagePresentation(pastDefs.get(a.id), a, pastAppointments.get(a.id) || null).label,
        submittedAt: a.submitted_at, createdAt: a.created_at,
      })),
    },
  };
}

/* One application in full, for the reviewer: the application and its answers, the form of
 * the version it pinned (so every answer reads under its own question), its files, its whole
 * event timeline with the actors named, the person's record, and — once confirmed — the
 * appointment and its sync state. A draft, and an application that does not exist, both
 * read as null: an unsent application is the applicant's own. */
export async function reviewDetail(db, applicationId) {
  const app = await applicationById(db, applicationId);
  if (!app || app.status === "draft") return null;
  const def = await pinnedDef(db, app);
  const { rows: [appointment] } = await db.query(
    `SELECT * FROM leadership_appointments WHERE application_id = $1`, [app.id]);
  const { rows: events } = await db.query(
    `SELECT e.id, e.at, e.kind, e.details, p.name, p.preferred_name
       FROM leadership_application_events e LEFT JOIN people p ON p.id = e.actor_id
      WHERE e.application_id = $1 ORDER BY e.at, e.id`, [app.id]);
  const stage = stagePresentation(def, app, appointment || null);
  const decidedBy = app.decided_by ? await personIdentity(db, app.decided_by) : null;
  return {
    application: {
      id: app.id, personId: app.person_id, position: app.position, cycle: app.cycle || "",
      status: app.status, stage: stage.key, stageLabel: stage.label, stageMessage: stage.message,
      answers: app.answers || {}, templateVersion: app.template_version,
      submittedAt: app.submitted_at, createdAt: app.created_at, updatedAt: app.updated_at,
      decidedBy: decidedBy ? decidedBy.name : null, decidedAt: app.decided_at,
      appointmentId: app.appointment_id || null,
    },
    form: { def: applicantFormDef(def) },
    files: await applicationFiles(db, app.id),
    events: events.map((e) => ({
      id: e.id, at: e.at, kind: e.kind, actor: e.actor_id ? displayName(e) : null, details: e.details || {},
    })),
    person: await personRecord(db, app.person_id, app.position),
    /* The roles the confirmation dialog may offer for this application: for a Coordinator,
     * the labels of the areas it asked for; for the Associate Director, the one label. */
    confirmRoles: app.position === "associate_director"
      ? [LABEL_FOR_ROLE.associate_director] : coordinatorLabelsFor(app.answers || {}),
    appointment: appointment ? {
      id: appointment.id, position: appointment.position,
      authorityBody: appointment.authority_body || "", authorityDate: appointment.authority_date,
      authorityRef: appointment.authority_ref || "", effectiveDate: appointment.effective_date,
      confirmedBy: appointment.confirmed_by ? (await personIdentity(db, appointment.confirmed_by)).name : null,
      confirmedAt: appointment.confirmed_at, activatedAt: appointment.activated_at,
    } : null,
    sync: appointment ? await syncStateFor(db, appointment.id) : null,
  };
}

/* Move an application along the review line. The move is checked against the map first,
 * then made in the one statement that guards the status it leaves — an application the
 * applicant withdrew while the reviewer was reading refuses as stale rather than moving.
 * The stage event and the audit row are the record; who and when ride both. */
export async function moveApplication(db, actorId, application, to, note = "") {
  /* No one reviews their own application: the reviewer and the applicant are never the
   * same person (the rule ops.roles.decide states for role confirmations, applied to
   * every decision on this line — audit S02 HIGH-1). */
  if (application.person_id === actorId) {
    throw new SpillError("perm.denied", "you cannot review your own application", { status: 403 });
  }
  const move = REVIEW_MOVES[to];
  const clean = String(note || "").trim().slice(0, 2000);
  /* Withdrawn under the reviewer is a stale screen, not a wrong move: the applicant ended
   * the review after the page was read. */
  if (application.status === "withdrawn") {
    throw new SpillError("advancement.stale", "this application changed while you were looking at it — reload to see where it stands");
  }
  if (!move || !move.from.includes(application.status)) {
    throw new SpillError("advancement.bad_transition",
      `an application at ${application.status.replace(/_/g, " ")} can't move to ${String(to || "").replace(/_/g, " ")}`);
  }
  if (move.note && !clean) {
    throw new SpillError("advancement.note_needed", "record the reason before declining — the reason is kept with the decision");
  }
  const decided = ["approved", "declined"].includes(to);
  const { rows: [row] } = await db.query(
    `UPDATE leadership_applications
        SET status = $2, updated_at = NOW(),
            decided_by = CASE WHEN $4 THEN $3 ELSE decided_by END,
            decided_at = CASE WHEN $4 THEN NOW() ELSE decided_at END
      WHERE id = $1 AND status = ANY($5) RETURNING *`,
    [application.id, to, actorId, decided, move.from]);
  if (!row) throw new SpillError("advancement.stale", "this application changed while you were looking at it — reload to see where it stands");
  await recordEvent(db, row.id, "stage", actorId, { from: application.status, to, ...(clean ? { note: clean } : {}) });
  await audit(db, { actorId, action: "advancement.review_moved", targetType: "person", targetId: application.person_id,
    details: { position: application.position, application: row.id, from: application.status, to } });
  return row;
}

/* A reviewer's internal note on an application: an event on its timeline and an audit row.
 * Notes live only here — no applicant-facing payload reads the events table. */
export async function addReviewNote(db, actorId, application, note) {
  const clean = String(note || "").trim().slice(0, 2000);
  if (!clean) throw new SpillError("request.invalid", "write the note first");
  await recordEvent(db, application.id, "note", actorId, { note: clean });
  await audit(db, { actorId, action: "advancement.review_note", targetType: "person", targetId: application.person_id,
    details: { position: application.position, application: application.id } });
  return { ok: true };
}

/* Side-by-side comparison: two to four applications for one position, their answers aligned
 * on the questions of the versions they pinned (the union, in the order first met). The
 * answers travel raw beside the question that was asked — the screen renders them with the
 * forms engine's own answer text. There is no score, rank or ordering here beyond the order
 * the reviewer picked the applications in: comparison is a reading aid, not a judgement. */
export async function compareApplications(db, ids) {
  const applications = [];
  for (const id of ids) {
    const app = await applicationById(db, id);
    if (!app || app.status === "draft") return null;
    applications.push(app);
  }
  if (new Set(applications.map((a) => a.position)).size !== 1) {
    throw new SpillError("request.invalid", "compare applications for one position at a time");
  }
  const appointments = await appointmentsByApplication(db, applications);
  const questions = [];
  const seen = new Set();
  const shaped = [];
  for (const app of applications) {
    const def = await pinnedDef(db, app);
    const formDef = applicantFormDef(def);
    for (const q of allQuestions(formDef)) {
      if (seen.has(q.id)) continue;
      seen.add(q.id);
      questions.push({ id: q.id, label: q.label, type: q.type, options: q.options || null });
    }
    const person = await personIdentity(db, app.person_id);
    const stage = stagePresentation(def, app, appointments.get(app.id) || null);
    shaped.push({
      id: app.id, person: { name: person.name, email: person.email, isTest: !!person.isTest },
      position: app.position, cycle: app.cycle || "", status: app.status,
      stage: stage.key, stageLabel: stage.label,
      submittedAt: app.submitted_at, answers: app.answers || {},
      files: await applicationFiles(db, app.id),
    });
  }
  return { position: applications[0].position, questions, applications: shaped };
}

/* The SPILL labels a Coordinator appointment can carry, by the words the template's area
 * question uses: "Membership Coordinator" on the form is the label "SPILL Membership
 * Coordinator" the intranet holds. An area answer that names no known role appoints
 * nothing; if none of the answers name one (a template that words the question its own
 * way), every Coordinator label is on the table and the confirmer chooses. */
const COORDINATOR_ROLE_KEYS = ["membership_coordinator", "operations_coordinator", "response_coordinator", "technical_coordinator"];
export function coordinatorLabelsFor(answers) {
  const byShortName = Object.fromEntries(COORDINATOR_ROLE_KEYS.map((k) =>
    [LABEL_FOR_ROLE[k].replace(/^SPILL /, ""), LABEL_FOR_ROLE[k]]));
  const picked = (Array.isArray(answers && answers.area) ? answers.area : [])
    .map((a) => byShortName[String(a || "").trim()]).filter(Boolean);
  return picked.length ? [...new Set(picked)] : COORDINATOR_ROLE_KEYS.map((k) => LABEL_FOR_ROLE[k]);
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const realDay = (s) => DATE_ONLY.test(s) && !Number.isNaN(Date.parse(s))
  && new Date(Date.parse(s)).toISOString().slice(0, 10) === s;

/* Confirm Appointment & Promote (the owner's ruling, 21 November 2026: a SPILL admin's
 * confirmation alone runs it; the appointing authority's record is kept when one exists).
 * The application must stand approved, and the record the confirmer read must not have
 * moved since (the expected-revision check, on the Connect hiring pattern). The writes:
 * the appointment row, the application marked appointed and naming it, the stage event,
 * the audit row, and the Connect outbox row — the payload shaped exactly as Connect's
 * spillAppointmentUpdate takes it, keyed by the person's Connect subject alone. The role
 * itself is not SPILL's to grant: it lands when Connect's feed returns the label and the
 * role_confirmations gate confirms the person in it — appointed is not authorised, and
 * the stage reads pending_activation until stream 6's onboarding completes it. */
export async function confirmAppointment(db, actor, application, { roles, effectiveDate, authority = {}, expectedUpdatedAt = null } = {}) {
  /* No one confirms their own appointment (the ops.roles.decide rule — audit S02 HIGH-1). */
  if (application.person_id === actor.id) {
    throw new SpillError("perm.denied", "you cannot confirm your own appointment", { status: 403 });
  }
  if (application.status !== "approved") {
    throw new SpillError("advancement.bad_transition", "only an approved application can be confirmed as an appointment");
  }
  if (expectedUpdatedAt && new Date(application.updated_at).getTime() !== new Date(expectedUpdatedAt).getTime()) {
    throw new SpillError("advancement.stale", "this application changed while you were looking at it — reload before confirming");
  }
  const allowed = application.position === "associate_director"
    ? [LABEL_FOR_ROLE.associate_director] : coordinatorLabelsFor(application.answers);
  const picked = [...new Set((Array.isArray(roles) ? roles : []).map((r) => String(r || "").trim()).filter(Boolean))];
  if (!picked.length) throw new SpillError("advancement.no_role", "choose the role this appointment carries");
  if (picked.some((r) => !allowed.includes(r))) {
    throw new SpillError("advancement.no_role", "this appointment can only carry the roles the application asked for");
  }
  const day = String(effectiveDate || "").trim();
  if (!realDay(day)) throw new SpillError("advancement.bad_date", "the appointment's effective date must be a real calendar date");
  const auth = {
    body: String(authority.body || "").trim().slice(0, 200),
    date: String(authority.date || "").trim(),
    ref: String(authority.ref || "").trim().slice(0, 200),
  };
  if (auth.date && !realDay(auth.date)) throw new SpillError("advancement.bad_date", "the decision's date must be a real calendar date");
  const { rows: [person] } = await db.query(
    `SELECT intranet_subject FROM people WHERE id = $1`, [application.person_id]);
  const subject = person ? String(person.intranet_subject || "").trim() : "";
  if (!subject) {
    throw new SpillError("advancement.no_subject",
      "this person has no Connect record linked, so the appointment can't be sent to Connect — link their record first");
  }
  const id = crypto.randomUUID();
  const { rows: [appointment] } = await db.query(
    `INSERT INTO leadership_appointments
       (id, application_id, person_id, position, authority_body, authority_date, authority_ref,
        effective_date, confirmed_by, connect_ref)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [id, application.id, application.person_id, application.position,
     auth.body, auth.date || null, auth.ref, day, actor.id, id]);
  const { rows: [row] } = await db.query(
    `UPDATE leadership_applications SET status = 'appointed', appointment_id = $2, updated_at = NOW()
      WHERE id = $1 AND status = 'approved' RETURNING *`, [application.id, id]);
  if (!row) throw new SpillError("advancement.stale", "this application changed while you were looking at it — reload before confirming");
  const positionText = picked.join(", ");
  const authorityText = [auth.body, auth.date, auth.ref].filter(Boolean).join(" — ");
  const payload = { updates: [{
    ref: id, sub: subject, title: positionText, area: "spill",
    roles: { add: picked, remove: [] },
    appointment: { status: "appointed", effectiveDate: day, position: positionText, authority: authorityText },
    at: new Date().toISOString(),
  }] };
  const queue = await queueAppointmentSync(db, appointment, payload);
  await recordEvent(db, application.id, "appointed", actor.id,
    { appointment: id, roles: picked, effectiveDate: day });
  await audit(db, { actorId: actor.id, action: "advancement.appointment_confirmed",
    targetType: "person", targetId: application.person_id,
    details: { position: application.position, application: application.id, appointment: id, roles: picked } });
  return { appointment, queue };
}

/* The sync state an admin reads for an appointment: the appointment's own block plus its
 * latest outbox row. "Fully synchronized" is only ever sync_status confirmed, which only the
 * sync stream sets, from Connect's own confirmation. */
export async function syncStateFor(db, appointmentId) {
  const { rows: [appointment] } = await db.query(
    `SELECT sync_status, sync_attempts, sync_last_error, sync_confirmed_at, connect_ref
       FROM leadership_appointments WHERE id=$1`, [appointmentId]);
  if (!appointment) return null;
  const { rows: [latest] } = await db.query(
    `SELECT status, attempts, last_error, next_attempt_at, confirmed_at, created_at
       FROM leadership_sync_queue WHERE appointment_id=$1 ORDER BY created_at DESC LIMIT 1`, [appointmentId]);
  return { ...appointment, queue: latest || null };
}
