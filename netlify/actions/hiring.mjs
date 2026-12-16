/* Hiring lifecycle actions never grant a roster role or treat review notes as decisions. */
import { sql, asMaintenance } from "../lib/db.mjs";
import { kvGet, shownName, isSuperTier } from "../lib/store.mjs";
import { readCookie } from "../lib/auth.mjs";
import { beatOf, withBeat } from "../lib/quiet.mjs";
import { readEvents, readEventOne } from "../lib/evstore.mjs";
import { evInstant } from "../lib/evtime.mjs";
import { mailIsAddress } from "../lib/mailtpl.mjs";
import { isEmailOwner } from "./opens.mjs";
import { invSenderOk, canSeeInvite } from "./invites.mjs";
import { applicationForInvite, readableForms, canReadHiringForm } from "./publicsite.mjs";
import { parseCsv, readCsvCell } from "../lib/csv.mjs";
import { randomBytes } from "node:crypto";
import { trainingRoutes } from "./training.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { CYCLE_ID_RE } from "../lib/hiring.mjs";
import { currentOnboardingForm, onboardingFiledComplete } from "../lib/onboarding.mjs";
import {
  HIRING_APPLICATION_FORMS, HIRING_MAIL_KINDS, HIRING_COOKIE, HIRING_TOKEN_RE, HIRING_SESSION_SECONDS, VOLUNTEER_LEVELS,
  HIRING_PROGRESS_PATH, hiringHash, hiringToken, hiringId, hiringSettings, cleanHiringSettings,
  trainingEvent, renderHiringMail, hiringPreviewKey, hiringCookie, RECEIPT_VERSION_PREFIX, receiptWordsSha,
  HIRING_STAGE_ORDER, hiringStage,
} from "../lib/hiring-lifecycle.mjs";

const ok = extra => ({ ok: true, ...extra });
const no = error => ({ ok: false, error });
/* This module's sentences are server text (netlify/lib/srvtext.mjs): a wording saved in the overrides
   document wins over the built-in as written, placeholders or not. Wired by the editability fix of
   3 December 2026 — until then this module's fmt ignored its key, so its sentences stood in the copy
   sheet with no editing path behind them. Unprimed, fmtSrv answers with the built-in — the same
   words the key-ignoring fmt here always produced. */
const fmt = fmtSrv;
const MSG = {
  missing: () => fmt("srv:hiring:missing", "Unable to Open. That application is not available."),
  super: () => fmt("srv:auth:this-is-a-super-admin", "This is a super admin job."),
  settings: () => fmt("srv:hiring:settings", "Unable to Save. Check the hiring email and training settings."),
  stale: () => fmt("srv:hiring:stale", "Unable to Save. This application or its settings changed. Reload and review it again."),
  preview: () => fmt("srv:hiring:preview", "Review the current email preview and confirm the action before continuing."),
  invites: () => fmt("srv:hiring:invite-permission", "Unable to Reject. You do not have permission to cancel every connected invitation."),
  event: () => fmt("srv:hiring:event", "Choose an existing published training event."),
  files: name => fmt("srv:hiring:files-missing", "Unable to Save. {name} has not arrived yet.", { name }),
  recipient: () => fmt("srv:hiring:recipient", "Unable to Save. The applicant has no usable email address."),
  access: () => fmt("srv:hiring:access", "This application link is not available. Request a new link from the application status page."),
  noteBad: () => fmt("srv:hiring:note-bad", "Unable to Save. Write the note first, in 2,000 characters or fewer."),
  importBad: () => fmt("srv:hiring:import-bad", "Unable to Import. That file does not look like the hiring spreadsheet export."),
  importCycle: () => fmt("srv:hiring:import-cycle", "Choose the application cycle these applications belong to."),
  request: () => fmt("srv:hiring:request", "If those details match an eligible application, a new private link will be emailed to its applicant."),
};
const REF = /^[A-Za-z0-9_-]{8,64}$/;
const iso = value => value ? new Date(value).toISOString() : null;
const decisionKind = decision => decision === "accepted" ? "hir_accept" : decision === "volunteer" ? "hir_volunteer" : "hir_reject";
const superOnly = session => isSuperTier(session?.t);
async function settingsFor(cycle) {
  return hiringSettings((await sql`SELECT * FROM hiring_lifecycle_settings WHERE cycle_id=${cycle || ""}`)[0]);
}
async function load(ref) {
  if (!REF.test(String(ref || ""))) return null;
  const app = (await sql`SELECT s.*,COALESCE(c.label,'') AS cycle_label FROM public_form_submissions s LEFT JOIN hiring_cycles c ON c.id=s.cycle_id WHERE s.ref=${ref}`)[0];
  return app && HIRING_APPLICATION_FORMS.includes(app.form) ? app : null;
}
async function stateFor(ref) {
  return (await sql`SELECT * FROM hiring_application_state WHERE ref=${ref}`)[0] || { ref, revision: 0, decision: "pending", decision_revision: 0 };
}
async function permitted(session, ref) {
  if (!session || !REF.test(String(ref || ""))) return null;
  const got = await applicationForInvite(session, ref);
  return got.error ? null : load(ref);
}
async function completeFiles(app) {
  const got = new Set((await sql`SELECT file_id FROM public_form_files WHERE ref=${app.ref}`).map(r => r.file_id));
  return (app.files || []).every(f => got.has(f.fileId));
}
/* The declared files that have not arrived, named — a refusal that blames the settings for a
   file still in transit sends the reviewer to the wrong screen (add-flows audit, 16 Nov 2026). */
async function missingFiles(app) {
  const got = new Set((await sql`SELECT file_id FROM public_form_files WHERE ref=${app.ref}`).map(r => r.file_id));
  return (app.files || []).filter(f => !got.has(f.fileId));
}
async function recommendationReceived(ref) {
  const rows = await sql`SELECT s.ref,s.files FROM public_form_letter_links l JOIN public_form_submissions s ON s.ref=l.letter_ref WHERE l.application_ref=${ref}`;
  for (const row of rows) if ((row.files || []).length && await completeFiles(row)) return true;
  return false;
}
async function validEvent(id) {
  const event = id ? await readEventOne(id) : null;
  return event && (event.status || "published") === "published" && event.name && event.date ? trainingEvent(event) : null;
}
async function trainingFor(app, state, settings) {
  const id = state.training_event_id ?? settings.trainingEventId;
  if (!id) return [];
  const event = trainingEvent(await readEventOne(id));
  const attendance = (await sql`SELECT completed,confirmed_at FROM hiring_training_attendance WHERE ref=${app.ref} AND event_id=${id}`)[0];
  return [{ ...(event || { eventId: id, name: "", date: "", start: "", end: "", where: "", status: "unavailable", revision: "" }), state: attendance?.completed ? "completed" : "required", completedAt: attendance?.completed ? iso(attendance.confirmed_at) : null }];
}
/* A bound, active Connect account: the only recipients whose training emails carry the event link
   (EMAIL-TEMPLATES Phase 2) — they can open it; everyone else uses the application status page. */
async function accountReadyFor(state) {
  return !!state?.account_username && (await sql`SELECT 1 FROM people WHERE username=${state.account_username} AND active=TRUE`).length > 0;
}
async function senderStatus(settings) {
  const actorReady = !!settings.actor && await isEmailOwner(settings.actor);
  const transport = withBeat(await kvGet("mail_transport", {}), "lastCheckAt", await beatOf("mail"));
  const checked = Date.parse(transport.lastCheckAt || "");
  const senderReady = !!process.env.MAIL_TRANSPORT_KEY && invSenderOk(transport) && Number.isFinite(checked) && Date.now() - checked < 24 * 60 * 60 * 1000;
  return { actorReady, senderReady, canAutoSend: settings.enabled && actorReady && senderReady,
    problem: !settings.enabled ? "disabled" : !actorReady ? "actor" : !senderReady ? "sender" : null };
}
export const hiringSenderOk = invSenderOk;
/* RECEIPT WORDS VERSIONS. One kv row per version of a cycle's receipt words, under `ver:` so a backup never carries
   one and a restore never takes a number back. A row is inserted once and never updated; a new number is taken only
   when the words differ from the newest version, so reverting to earlier words takes a new number too. Every queued
   receipt names the version and hash of the words it was rendered from, which outlives the body cleared on delivery. */
const receiptVersionKey = (cycle, n) => `${RECEIPT_VERSION_PREFIX}${cycle}:${String(n).padStart(6, "0")}`;
export async function receiptVersions(cycle, limit = 100) {
  if (!CYCLE_ID_RE.test(String(cycle || ""))) return [];
  return (await sql`SELECT value FROM kv WHERE key LIKE ${RECEIPT_VERSION_PREFIX + cycle + ":%"} ORDER BY key DESC LIMIT ${limit}`).map(r => r.value);
}
export async function receiptVersionFor(cycle, settings, by) {
  if (!CYCLE_ID_RE.test(String(cycle || ""))) return null;
  const sha256 = receiptWordsSha(settings);
  for (let attempt = 0; attempt < 5; attempt++) {
    const last = (await receiptVersions(cycle, 1))[0];
    if (last && last.sha256 === sha256) return { version: last.version, sha256 };
    const version = (last?.version || 0) + 1;
    const record = { version, sha256, subject: String(settings.receiptSubject), body: String(settings.receiptBody), savedBy: String(by || ""), at: new Date().toISOString() };
    const wrote = await sql`INSERT INTO kv (key, value, updated_at) VALUES (${receiptVersionKey(cycle, version)}, ${JSON.stringify(record)}::jsonb, NOW())
      ON CONFLICT (key) DO NOTHING RETURNING key`;
    if (wrote.length) return { version, sha256 };
  }
  throw new Error("receipt version: could not settle after five attempts");
}
/* CYCLE VERSIONS (Stage 5 of the hiring plan, 23 November 2026; migration 070). A cycle's
   published version is its cleaned settings plus the definitions of the forms it opened
   with, kept as a row that is written once and never changed — the receipt-words
   discipline one level up. A version settles when the settings are saved and lazily at
   a cycle's first receipt; an application pins the version in force when its receipt is
   queued, and its emails are rendered from the pinned version's words from then on.
   The forms' definitions are each form's question list as the newest submission of
   that form in the cycle carries it: submissions are self-describing, and Connect
   holds no other copy of a form's definition. */
async function cycleFormsSnapshot(cycle) {
  const forms = [];
  for (const form of HIRING_APPLICATION_FORMS) {
    const row = (await sql`SELECT form_title,form_version,columns FROM public_form_submissions WHERE cycle_id=${cycle} AND form=${form} ORDER BY received_at DESC,ref DESC LIMIT 1`)[0];
    forms.push({ form, formTitle: row?.form_title || "", formVersion: row?.form_version ?? null, columns: row?.columns || [] });
  }
  return forms;
}
export async function cycleVersionFor(cycle, settings, by) {
  if (!CYCLE_ID_RE.test(String(cycle || ""))) return null;
  const clean = cleanHiringSettings(settings);
  if (!clean) return null;
  const words = await receiptVersionFor(cycle, clean, by);
  const forms = await cycleFormsSnapshot(cycle);
  /* The hash names the settings alone: the forms are the record as they stood when
     the version settled, and an application's own arrival must not settle a new
     version underneath it. */
  const hash = hiringHash(JSON.stringify(clean));
  for (let attempt = 0; attempt < 5; attempt++) {
    const last = (await sql`SELECT version,hash,receipt_version AS "receiptVersion",receipt_sha256 AS "receiptSha256" FROM hiring_cycle_versions WHERE cycle_id=${cycle} ORDER BY version DESC LIMIT 1`)[0];
    if (last && last.hash === hash) return { version: last.version, hash, receiptVersion: last.receiptVersion, receiptSha256: last.receiptSha256, settings: clean };
    const version = (last?.version || 0) + 1;
    const wrote = await sql`INSERT INTO hiring_cycle_versions(cycle_id,version,settings,forms,receipt_version,receipt_sha256,hash,created_by)
      VALUES(${cycle},${version},${JSON.stringify(clean)}::jsonb,${JSON.stringify(forms)}::jsonb,${words ? words.version : null},${words ? words.sha256 : ""},${hash},${String(by || "")})
      ON CONFLICT (cycle_id,version) DO NOTHING RETURNING version`;
    if (wrote.length) return { version, hash, receiptVersion: words ? words.version : null, receiptSha256: words ? words.sha256 : "", settings: clean };
  }
  throw new Error("cycle version: could not settle after five attempts");
}
async function cycleVersionsList(cycle) {
  if (!CYCLE_ID_RE.test(String(cycle || ""))) return [];
  const rows = await sql`SELECT version,hash,receipt_version AS "receiptVersion",created_by AS "createdBy",created_at AS "createdAt",jsonb_array_length(forms) AS "forms" FROM hiring_cycle_versions WHERE cycle_id=${cycle} ORDER BY version DESC LIMIT 100`;
  return rows.map(r => ({ ...r, createdAt: iso(r.createdAt) }));
}
/* The words an application is written to under: its pinned cycle version's settings,
   where it has a pin, and the cycle's current settings where it has none — an
   application received before migration 070, or one whose receipt has not been
   queued yet. Whether anything may send at all is always the current settings'
   business (senderStatus), never the pin's. */
async function pinnedSettings(app, state) {
  const pin = state?.cycle_version;
  if (!pin || !app?.cycle_id) return null;
  const row = (await sql`SELECT settings FROM hiring_cycle_versions WHERE cycle_id=${app.cycle_id} AND version=${pin}`)[0];
  return row ? hiringSettings({ version: pin, settings: row.settings, enabled_since: null }) : null;
}
/* THE LEGACY NOTE CARRIES OVER (23 November 2026): the forms list's single overwritable note
   becomes the first entry of the application's note list, authored by the forms list and dated
   by the answer's last change. The partial unique index (migration 068) keeps the carry-over
   to one note however often a read runs; after it, the list is the only note store the hiring
   screens read or write. */
async function ensureLegacyNote(app) {
  if (!String(app.note || "").trim()) return;
  const stamp = app.updated_at ? new Date(app.updated_at).toISOString() : new Date().toISOString();
  await sql`INSERT INTO hiring_application_notes(id,ref,body,author_username,author_name,origin,created_at,updated_at)
    VALUES(${hiringId()},${app.ref},${String(app.note)},'',${"Forms list"},'legacy',${stamp},${stamp})
    ON CONFLICT (ref) WHERE origin='legacy' DO NOTHING`;
}
async function lifecycle(app) {
  await ensureLegacyNote(app);
  const notesCount = (await sql`SELECT count(*)::int AS n FROM hiring_application_notes WHERE ref=${app.ref}`)[0].n;
  const state = await stateFor(app.ref), settings = await settingsFor(app.cycle_id);
  const mail = (await sql`SELECT state,error,meta FROM mail_outbox WHERE dedupe_key=${`hir:${app.ref}:receipt`}`)[0];
  const ready = await completeFiles(app), sender = await senderStatus(settings);
  const old = !settings.enabledSince || new Date(app.received_at) < new Date(settings.enabledSince);
  /* `assigned` says whether the session is this applicant's own assignment or the cycle's
     default showing through — the review pane labels the default as one (audit item 16). */
  const training = (await trainingFor(app, state, settings)).map(t => ({ ...t, assigned: !!state.training_event_id }));
  const accountReady = await accountReadyFor(state);
  /* The onboarding form beside the rest of the lifecycle (the onboarding port,
     23 November 2026): whether this cycle requires it, and whether the bound
     account's filing for the form's year is complete. */
  const onbForm = await currentOnboardingForm();
  const onboarding = { required: !!settings.onboardingRequired, year: onbForm.year,
    complete: state.account_username ? await onboardingFiledComplete(state.account_username, onbForm.year) : false };
  const finish = state.finishing_invite_id ? (await sql`SELECT id AS "inviteId",state,username,completed_at AS "completedAt" FROM account_invites WHERE id=${state.finishing_invite_id}`)[0] : null;
  const messages = await sql`SELECT id,kind,state,send_after AS "sendAfter",error AS problem FROM mail_outbox WHERE ref_hiring=${app.ref} ORDER BY created_at DESC,id LIMIT 30`;
  return { ref: app.ref, revision: state.revision, decision: state.decision, cycleVersion: state.cycle_version || null, awardLevel: state.award_level || "", notesCount, missingInformation: app.context?.missingInformation === true, ready,
    receipt: { state: mail?.state || "held", problem: mail?.error || (!ready ? "files" : old ? "historical" : sender.problem), ...receiptWords(mail) },
    progress: { expiresAt: iso(state.token_expires_at), revoked: !!state.token_revoked_at },
    trainingConfigured: training.length === 1 && (training[0].status === "published" || training[0].state === "completed"), training, recommendationReceived: await recommendationReceived(app.ref), accountReady, boundUsername: state.account_username || "", onboarding, finishRecovery: finish || null, mail: messages };
}
function receiptWords(mail) {
  const meta = mail?.meta || {};
  return { version: Number.isInteger(meta.receiptVersion) ? meta.receiptVersion : null, sha256: typeof meta.receiptSha256 === "string" ? meta.receiptSha256 : null,
    websiteTemplate: typeof meta.websiteTemplate === "string" ? meta.websiteTemplate : null };
}
async function runChange(operation, data, actor) {
  return (await sql`WITH changed AS MATERIALIZED (SELECT hiring_lifecycle_change(${operation},${JSON.stringify(data)}::jsonb,${actor}) AS result),
    audit AS (INSERT INTO hiring_lifecycle_history(ref,cycle_id,kind,actor,detail)
      SELECT ${data.ref},${data.cycleId || ""},${operation},${actor},result->'detail' FROM changed
      WHERE (result->>'ok')::boolean AND NOT COALESCE((result->>'already')::boolean,FALSE) AND ${operation} NOT IN ('receipt','access','transition') RETURNING id)
    SELECT result FROM changed`)[0].result;
}
function changeData(app, settings, extra) { return { ref: app.ref, cycleId: app.cycle_id || "", settingsVersion: settings.version, ...extra }; }
function mailData(kind, app, settings, rendered, { actor, approved, dedupe, meta = {}, sendAfter = null }) {
  return { id: hiringId(), kind, actor, to: String(app.answers?.email || "").trim().toLowerCase(), state: approved ? "approved" : "pending", ...rendered, dedupe, meta, sendAfter };
}
function progressLink(token) { return `https://home.badgersupports.org${HIRING_PROGRESS_PATH}#t=${token}`; }
async function queueAccess(app, operation) {
  const settings = await settingsFor(app.cycle_id), sender = await senderStatus(settings);
  if (!sender.canAutoSend || !mailIsAddress(app.answers?.email || "")) return { ok: true, queued: 0, state: "held", problem: sender.problem || "address" };
  const token = hiringToken();
  /* A receipt settles the cycle's published version from the settings in force and
     pins the application to it; an application already pinned — and every access
     link after the receipt — renders from the pinned version's words. */
  const state0 = await stateFor(app.ref);
  let renderSettings = (await pinnedSettings(app, state0)) || settings, settled = null, words = null;
  if (operation === "receipt" && !state0.cycle_version) {
    settled = await cycleVersionFor(app.cycle_id, settings, (await sql`SELECT updated_by FROM hiring_lifecycle_settings WHERE cycle_id=${app.cycle_id}`)[0]?.updated_by);
    if (settled) { renderSettings = settled.settings; words = { version: settled.receiptVersion, sha256: settled.receiptSha256 }; }
  }
  /* THE RECEIPT'S RECOMMENDATION PARAGRAPH (EMAIL-TEMPLATES item 11): drawn only when the cycle requires
     a recommendation, the configured submission address is set, the intake deadline is today or ahead
     (Central), and no completed letter is linked to this application. */
  if (operation === "receipt" && !settled && state0.cycle_version) {
    const vrow = (await sql`SELECT receipt_version AS "receiptVersion",receipt_sha256 AS "receiptSha256" FROM hiring_cycle_versions WHERE cycle_id=${app.cycle_id} AND version=${state0.cycle_version}`)[0];
    if (vrow) words = { version: vrow.receiptVersion, sha256: vrow.receiptSha256 };
  }
  let recommendation = null;
  if (operation === "receipt") {
    const todayCt = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
    const show = !!renderSettings.recommendationRequired && !!renderSettings.recommendationUrl &&
      !!renderSettings.recommendationDeadline && renderSettings.recommendationDeadline >= todayCt &&
      !(await recommendationReceived(app.ref));
    recommendation = { show, deadline: renderSettings.recommendationDeadline, url: renderSettings.recommendationUrl };
  }
  const rendered = renderHiringMail(operation === "receipt" ? "hir_receipt" : "hir_access", renderSettings, app, { link: progressLink(token), recommendation });
  const dedupe = operation === "receipt" ? `hir:${app.ref}:receipt` : `hir:${app.ref}:access:${Math.floor(Date.now() / 600000)}`;
  const result = await runChange(operation, changeData(app, settings, { tokenHash: hiringHash(token), tokenExpiresAt: new Date(Date.now() + renderSettings.tokenDays * 86400000).toISOString(), mail: mailData(operation === "receipt" ? "hir_receipt" : "hir_access", app, renderSettings, rendered, { actor: settings.actor, approved: true, dedupe, meta: words ? { receiptVersion: words.version, receiptSha256: words.sha256 } : {} }) }), settings.actor);
  if (operation === "receipt" && result.ok && settled) await sql`UPDATE hiring_application_state SET cycle_version=${settled.version} WHERE ref=${app.ref} AND cycle_version IS NULL`;
  return { ...result, state: result.ok ? "approved" : "held", problem: result.problem || null };
}
export async function ensureHiringReceipt(ref) {
  const app = await load(ref);
  if (!app) return { ok: true, queued: 0, state: "not-applicable" };
  return queueAccess(app, "receipt");
}
async function settingView(cycle) {
  const settings = await settingsFor(cycle);
  const people = await sql`SELECT username,name FROM people WHERE tier IN ('super', 'webadmin') AND active=TRUE ORDER BY username`;
  const actors = [];
  for (const p of people) if (await isEmailOwner(p.username)) actors.push({ username: p.username, name: shownName(p.name || "") });
  return { cycleId: cycle, settings, receiptVersions: await receiptVersions(cycle), cycleVersions: await cycleVersionsList(cycle), actors, events: (await readEvents()).filter(e => (e.status || "published") === "published").map(e => { const v = trainingEvent(e); return { id: v.eventId, ...v }; }), canManage: true, sender: await senderStatus(settings) };
}
async function preview(app, decision, eventId = null, session = null, awardLevel = "") {
  const state = await stateFor(app.ref), settings = await settingsFor(app.cycle_id), sender = await senderStatus(settings);
  const event = eventId !== null ? await validEvent(eventId) : (await trainingFor(app, state, settings))[0] || null;
  const mail = renderHiringMail(eventId !== null ? "hir_training" : decisionKind(decision), (await pinnedSettings(app, state)) || settings, app, { event, account: await accountReadyFor(state), level: awardLevel });
  const outstanding = decision === "rejected" && eventId === null ? await sql`SELECT id,username,state,tier,created_by,links,expires_at::text AS expires FROM account_invites WHERE source_ref=${app.ref} AND state IN ('sent','held') ORDER BY id` : [];
  if (outstanding.some(invite => !session || !canSeeInvite(session, invite))) return { denied: true };
  const snapshot = outstanding.map(i => ({ id: i.id, state: i.state, links: i.links, expiresAt: i.expires, tier: i.tier, createdBy: i.created_by }));
  const inviteEffects = outstanding.map(({ id,username,state }) => ({ id,username,state }));
  return { to: String(app.answers?.email || "").trim().toLowerCase(), ...mail, decision, awardLevel: decision === "volunteer" ? awardLevel : "", revision: state.revision,
    previewKey: hiringPreviewKey(app, state, settings, decision, mail, eventId || "", snapshot), inviteSnapshot: snapshot, inviteEffects,
    canAutoSend: sender.canAutoSend, problem: sender.problem };
}
/* The reminder's dedupe names the applicant, the decision revision, the event's material schedule
   revision and the lead time — the same at every call site (decision, assignment, event change,
   settings reconcile), so a lead-time or schedule change produces exactly one new reminder and the
   reconciliation below can name the one row that may stay. An assignment made after the reminder
   window queues no reminder at all: the assignment email still goes. */
function reminderMail(app, settings, state, event, actor, approved, account = false) {
  if (!event || !settings.reminderHours || event.status !== "published") return null;
  const start = Date.parse(evInstant(event.date, event.start));
  const due = start - settings.reminderHours * 3600000;
  if (!Number.isFinite(due) || due <= Date.now()) return null;
  return mailData("hir_training_remind", app, settings, renderHiringMail("hir_training_remind", settings, app, { event, account }), { actor, approved,
    dedupe: `hir:${app.ref}:reminder:${state.decision_revision}:${event.revision}:${settings.reminderHours}`, sendAfter: new Date(due).toISOString(),
    meta: { decisionRevision: state.decision_revision, eventId: event.eventId, eventRevision: event.revision } });
}
/* MISSED-SESSION REMINDERS (Stage 3 of the hiring plan, 23 November 2026): an accepted
   applicant whose training session has started without them is reminded once at each of
   these day marks after the session's start, while the step stays unfinished. The dedupe
   names the applicant, the session's material revision and the mark, so each mark is
   queued at most once per session as scheduled; a rescheduled session is a new revision
   and earns its own marks. Only the latest due mark queues — a sweep that was down does
   not send the earlier ones late. currentMail pulls a queued row unsent when the step
   finishes, the session changes, or the session moves ahead. */
const MISSED_REMINDER_DAYS = [1, 4];
async function queueMissedReminder(ref) {
  const app = await load(ref); if (!app) return;
  const state = await stateFor(ref); if (state.decision !== "accepted") return;
  const settings = await settingsFor(app.cycle_id), sender = await senderStatus(settings);
  if (!sender.canAutoSend || !mailIsAddress(app.answers?.email || "")) return;
  const event = (await trainingFor(app, state, settings))[0];
  if (!event || event.status !== "published" || event.state === "completed") return;
  const start = Date.parse(evInstant(event.date, event.start));
  if (!Number.isFinite(start) || start > Date.now()) return;
  const days = (Date.now() - start) / 86400000;
  const due = MISSED_REMINDER_DAYS.filter(n => days >= n).pop();
  if (!due) return;
  const dedupe = `hir:${ref}:missed:${event.revision}:${due}`;
  if ((await sql`SELECT 1 FROM mail_outbox WHERE dedupe_key=${dedupe}`).length) return;
  const mail = mailData("hir_missed_remind", app, settings, renderHiringMail("hir_missed_remind", settings, app, { event, account: await accountReadyFor(state) }),
    { actor: settings.actor, approved: true, dedupe, meta: { decisionRevision: state.decision_revision, eventId: event.eventId, eventRevision: event.revision, missed: due } });
  await runChange("event", changeData(app, settings, { eventId: event.eventId, mails: [mail] }), settings.actor);
}
const log = (ref, action) => ({ target: `public_form:${ref}`, summary: action, next: { hiringChange: true } });
async function currentMail(row, app, state, settings) {
  const meta = row.meta || {};
  let stale = !!meta.cycleId && meta.cycleId !== app.cycle_id;
  if (["hir_accept", "hir_reject"].includes(row.kind)) stale ||= state.decision !== meta.decision || state.decision_revision !== meta.decisionRevision;
  if (row.kind === "hir_volunteer") stale ||= state.decision !== "volunteer" || state.decision_revision !== meta.decisionRevision || (meta.awardLevel || "") !== (state.award_level || "");
  if (["hir_training", "hir_training_remind"].includes(row.kind) && !meta.autoInvite) stale ||= state.decision_revision !== meta.decisionRevision;
  if (["hir_accept", "hir_training", "hir_training_remind"].includes(row.kind) && meta.eventId) {
    const event = (await trainingFor(app, state, settings))[0];
    /* An auto-invitation (Stage 5's review mode) is queued before any decision: it is
       current while the application is undecided or accepted, and a rejection pulls
       it unsent. Every other training email still names its decision revision. A
       volunteer award stands on the accepted path (the hiring import set, 23 November
       2026), so its training emails stay current while the award stands. */
    stale ||= !event || (meta.autoInvite ? state.decision === "rejected" : !["accepted", "volunteer"].includes(state.decision)) || event.eventId !== meta.eventId || event.revision !== meta.eventRevision || event.status !== "published";
    if (["hir_training", "hir_training_remind"].includes(row.kind)) {
      stale ||= event?.state === "completed";
      /* A training email never leaves for a session whose start is invalid or already past
         (EMAIL-TEMPLATES Phase 2 send checks). */
      const start = event ? Date.parse(evInstant(event.date, event.start)) : NaN;
      stale ||= !Number.isFinite(start) || start <= Date.now();
    }
  }
  if (row.kind === "hir_missed_remind") {
    /* A missed-session reminder is current only while its step is unfinished: the decision
       stands, the session is still the one in effect as scheduled, attendance is not
       recorded, and its start is now behind us — a session moved ahead pulls it unsent. */
    const event = (await trainingFor(app, state, settings))[0];
    const start = event ? Date.parse(evInstant(event.date, event.start)) : NaN;
    stale ||= state.decision !== "accepted" || state.decision_revision !== meta.decisionRevision
      || !event || event.eventId !== meta.eventId || event.revision !== meta.eventRevision
      || event.status !== "published" || event.state === "completed"
      || !Number.isFinite(start) || start > Date.now();
  }
  if (["hir_receipt", "hir_access"].includes(row.kind)) stale ||= !!state.token_revoked_at || !state.token_expires_at || new Date(state.token_expires_at) <= new Date();
  return !stale;
}
async function mailFor(session, id) {
  const row = typeof id === "string" && /^m-[a-f0-9]{12}$/.test(id) ? (await sql`SELECT * FROM mail_outbox WHERE id=${id} AND kind=ANY(${HIRING_MAIL_KINDS})`)[0] : null;
  const app = row ? await permitted(session, row.ref_hiring) : null;
  return app ? { row, app } : null;
}
function mailKey(row) { return hiringHash(JSON.stringify({ id: row.id, state: row.state, lease: row.lease, tries: row.tries, subject: row.subject, html: row.html, body: row.body, to: row.to_addr, meta: row.meta })); }

/* The applicant's own stage, from the same evidence the pipeline reads (Stage 1's SELECT
   shape, one applicant at a time): the stage is derived, never stored, so the status page
   and the pipeline can never disagree. */
async function stageFor(app) {
  const row = (await sql`
    SELECT s.status, COALESCE(st.decision, 'pending') AS decision,
           COALESCE(st.account_username, '') AS "accountUsername",
           st.training_event_id AS "ownEvent",
           EXISTS(SELECT 1 FROM account_invites i WHERE i.source_ref = s.ref AND i.state IN ('sent', 'held')) AS "openInvite",
           EXISTS(SELECT 1 FROM hiring_training_attendance a WHERE a.ref = s.ref AND a.completed
                    AND a.event_id = COALESCE(st.training_event_id, cfg.settings->>'trainingEventId')) AS "trainingCompleted"
      FROM public_form_submissions s
      LEFT JOIN hiring_application_state st ON st.ref = s.ref
      LEFT JOIN hiring_lifecycle_settings cfg ON cfg.cycle_id = s.cycle_id
     WHERE s.ref = ${app.ref}`)[0];
  /* The onboarding form's evidence (the onboarding port, 23 November 2026): read only
     when the cycle requires the form and an account is bound — the two facts that can
     make it matter — from the form in force and the filing that stands for its year. */
  const settings = await settingsFor(app.cycle_id);
  let onboardingComplete = false;
  if (row.accountUsername && settings.onboardingRequired) {
    const form = await currentOnboardingForm();
    onboardingComplete = await onboardingFiledComplete(row.accountUsername, form.year);
  }
  return hiringStage({ decision: row.decision, submissionStatus: row.status, accountUsername: row.accountUsername,
    openInvite: row.openInvite, ownTraining: !!row.ownEvent, trainingCompleted: row.trainingCompleted,
    onboardingRequired: !!settings.onboardingRequired, onboardingComplete });
}
async function progressPayload(app) {
  const life = await lifecycle(app);
  const training = life.decision === "accepted" || life.decision === "volunteer" ? life.training.map(({ eventId,name,date,start,end,where,state,completedAt,status }) => status === "published"
    ? { eventId,name,date,start,end,where,state,completedAt,status,timeZone:"America/Chicago" }
    : { eventId,name:"",date:"",start:"",end:"",where:"",state,completedAt,status:"unavailable",timeZone:"America/Chicago" }) : [];
  return { ref: app.ref, cycleLabel: app.cycle_label || "Unassigned", formTitle: app.form_title, submittedAt: iso(app.received_at), decision: life.decision, awardLevel: life.awardLevel, ready: life.ready,
    stage: await stageFor(app),
    checklist: { filesComplete: life.ready, recommendationReceived: life.recommendationReceived, trainingConfigured: life.trainingConfigured, trainingComplete: life.trainingConfigured && life.training.every(t => t.state === "completed"), onboardingRequired: life.onboarding.required, onboardingComplete: life.onboarding.complete }, training, accountReady: life.accountReady };
}
async function applicantSession(req) {
  const token = readCookie(req.headers, HIRING_COOKIE);
  if (!HIRING_TOKEN_RE.test(token)) return null;
  return (await sql`SELECT ref FROM hiring_applicant_sessions WHERE hash=${hiringHash(token)} AND revoked_at IS NULL AND expires_at>NOW()`)[0] || null;
}

/* The account an applicant's cookie session is bound to, once the account is ready —
   the onboarding form's applicant door (netlify/actions/onboarding.mjs) files against
   that account and no other. Null until the account exists. */
export async function applicantBoundUsername(req) {
  const session = await applicantSession(req);
  if (!session) return null;
  const app = await load(session.ref);
  if (!app) return null;
  const state = await stateFor(app.ref);
  return state.account_username || null;
}

/* ---------- application notes, the spreadsheet import and the compare view ---------- */

async function authorNameFor(username) {
  const row = username ? (await sql`SELECT name FROM people WHERE username=${username}`)[0] : null;
  return shownName(row?.name || username || "");
}
function noteView(n, who) {
  return { id: n.id, body: n.body, authorName: n.author_name || "", authorUsername: n.author_username || "", origin: n.origin,
    createdAt: iso(n.created_at), updatedAt: iso(n.updated_at), mine: !!who && n.author_username === who };
}
/* The list reads in the order the notes were written: migration 074 gives every
   note a seq the database hands out on insert. Ordering by created_at put notes
   written in the same instant — the import writes a whole application's notes in
   one pass — at the mercy of the random id, and they came back swapped. */
async function notesFor(ref, who) {
  return (await sql`SELECT * FROM hiring_application_notes WHERE ref=${ref} ORDER BY seq`).map(n => noteView(n, who));
}

/* ---------- the spreadsheet import (23 November 2026) ----------
 * The HIRING: Staff Application tab, downloaded as CSV and dropped on the import screen
 * — no live link to the sheet. Columns A–G are the office's own bookkeeping and never
 * become answers; column H onward are the applicant's answers. The canonical keys are the
 * live form's own (email, name, pronouns, phone, eligibility, psg_count, total_hours,
 * work_study, commitments, directorate_rank); every other answer is kept under a slug of
 * the sheet's own column header, so nothing the applicant wrote is dropped. */

const IMPORT_MAX_CSV = 2000000;
const IMPORT_ADMIN_COLS = 7;
const IMPORT_FORM_TITLE = "Staff Application";
const RANK_WORD_IDS = { "wellness & support": "wellness_support", "operations": "operations", "initiatives": "initiatives",
  "programs": "programs", "engagement": "engagement", "business development": "business_development" };
const slugHeader = h => { const s = String(h || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 64); return s || "column"; };
function canonicalForHeader(raw) {
  const h = String(raw || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (h === "timestamp") return "received_at";
  if (h === "email address") return "email";
  if (h === "eligbility" || h === "eligibility") return "eligibility";
  if (h === "preferred full name") return "name";
  if (h === "pronouns") return "pronouns";
  if (h === "phone number") return "phone";
  if (h.startsWith("how many peer support groups per week")) return "psg_count";
  if (h === "how many hours total?") return "total_hours";
  if (h.startsWith("are you currently eligible for federal work study")) return "work_study";
  if (h === "active / upcoming commitments") return "commitments";
  return "";
}
/* The sheet's timestamps are Central wall time; a plain Date parse would read them in the
   server's own zone. Two passes settle the Central offset, including across a DST change. */
function chicagoOffsetMs(utcMs) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(utcMs));
  const get = k => Number(parts.find(x => x.type === k).value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second")) - utcMs;
}
function parseSheetTimestamp(value) {
  const s = String(value || "").trim();
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AP]M)?)?$/i.exec(s);
  if (!m) { const d = new Date(s); return Number.isFinite(d.getTime()) ? d.toISOString() : null; }
  let h = Number(m[4] || 0); const ampm = (m[7] || "").toUpperCase();
  if (ampm === "PM" && h < 12) h += 12; if (ampm === "AM" && h === 12) h = 0;
  const guess = Date.UTC(Number(m[3]), Number(m[1]) - 1, Number(m[2]), h, Number(m[5] || 0), Number(m[6] || 0));
  const first = guess - chicagoOffsetMs(guess);
  return new Date(first - (chicagoOffsetMs(first) - chicagoOffsetMs(guess))).toISOString();
}
function importPlan(csvText) {
  const rows = parseCsv(csvText);
  if (rows.length < 2 || rows[0].length < IMPORT_ADMIN_COLS + 1) return { error: true };
  const headers = rows[0].map(h => String(h == null ? "" : h));
  const rankCols = [], colDefs = [], seen = {};
  for (let i = IMPORT_ADMIN_COLS; i < headers.length; i++) {
    const label = headers[i].trim();
    if (!label) continue;
    if (/^please rank your preferred/i.test(label)) {
      const m = /\[([^\]]+)\]/.exec(label);
      if (m) { rankCols.push({ index: i, word: m[1].trim(), base: label.replace(/\s*\[[^\]]+\]\s*$/, "") }); continue; }
    }
    const canon = canonicalForHeader(label);
    let id = canon || slugHeader(label);
    if (!canon) { seen[id] = (seen[id] || 0) + 1; if (seen[id] > 1) id = `${id}_${seen[id]}`; }
    colDefs.push({ index: i, id, label });
  }
  if (rankCols.length) colDefs.push({ index: -1, id: "directorate_rank", label: rankCols[0].base });
  if (!colDefs.some(c => c.id === "email")) return { error: true };
  const out = [], refused = [], seenEmails = new Set();
  for (let i = 1; i < rows.length; i++) {
    const get = idx => readCsvCell(rows[i][idx] ?? "");
    const answers = {};
    for (const c of colDefs) { const v = get(c.index); if (c.id !== "received_at" && v !== "") answers[c.id] = v; }
    const email = String(answers.email || "").trim().toLowerCase();
    const name = String(answers.name || "").trim();
    const statusWords = get(5), nsNotes = get(0), selfNotes = get(3), letterWords = get(4);
    const incomplete = /incomplete/i.test(statusWords) || !name || !String(answers.eligibility || "").trim();
    const rec = { sheetRow: i + 1, email, name, receivedAt: parseSheetTimestamp(get(colDefs.find(c => c.id === "received_at")?.index ?? -1)),
      answers, optionIds: {}, columns: colDefs.map(({ id, label }) => ({ id, label })),
      statusWords, nsNotes, selfNotes, letterWords, incomplete };
    const ranks = rankCols.map(c => ({ word: c.word, rank: Number(get(c.index)) })).filter(r => Number.isFinite(r.rank) && r.rank >= 1).sort((a, b) => a.rank - b.rank);
    if (ranks.length) {
      rec.answers.directorate_rank = ranks.map(r => r.word);
      rec.optionIds.directorate_rank = ranks.map(r => RANK_WORD_IDS[r.word.toLowerCase()] || slugHeader(r.word));
    }
    if (!mailIsAddress(email)) { refused.push({ row: i + 1, name, problem: "no usable email address" }); continue; }
    if (seenEmails.has(email)) { rec.duplicate = true; }
    seenEmails.add(email);
    out.push(rec);
  }
  return { rows: out, refused };
}
function importPreviewShape(cycleId, rows, refused) {
  const importable = rows.filter(r => !r.duplicate && !r.alreadyInCycle);
  return { cycleId, total: rows.length + refused.length, importable: importable.length,
    alreadyInCycle: rows.filter(r => r.alreadyInCycle).length, duplicates: rows.filter(r => r.duplicate).length,
    refused, incomplete: rows.filter(r => r.incomplete && !r.duplicate && !r.alreadyInCycle).length,
    rows: rows.map(r => ({ sheetRow: r.sheetRow, email: r.email, name: r.name, receivedAt: r.receivedAt, incomplete: r.incomplete, alreadyInCycle: !!r.alreadyInCycle, duplicate: !!r.duplicate })) };
}
async function importExistingEmails(cycleId) {
  return new Set((await sql`SELECT lower(answers->>'email') AS email FROM public_form_submissions WHERE cycle_id=${cycleId} AND form='staff-application'`).map(r => r.email));
}

/* THE IMPORT'S FRONT GATE, ASKED ONCE. The preview and the apply each ran the same
   seven lines — who may read the form, a real cycle, a sheet of a sane size, a plan
   that parsed — and two copies of a gate are a gate that drifts. This returns
   { cycleId, plan } past the gate or { refusal } at it, the refusal being the reply
   the action itself would have sent. The compare view shares only the first three
   lines and keeps its own. */
async function importGate(body, session) {
  if (!await canReadHiringForm(session)) return { refusal: no(MSG.missing()) };
  const cycleId = String(body.cycleId || "");
  if (!CYCLE_ID_RE.test(cycleId) || !(await sql`SELECT id FROM hiring_cycles WHERE id=${cycleId}`).length) return { refusal: no(MSG.importCycle()) };
  const csvText = String(body.csv || "");
  if (!csvText || csvText.length > IMPORT_MAX_CSV) return { refusal: no(MSG.importBad()) };
  const plan = importPlan(csvText);
  if (plan.error) return { refusal: no(MSG.importBad()) };
  return { cycleId, plan };
}

/* The compare view's stage is the pipeline's hiringStage itself: a volunteer award
   stands on the accepted path, so a comparison over a cycle shows an awarded applicant
   past "decided" rather than back at "applied". hiringStage learned the volunteer
   decision in this assembly, so the local copy the import set carried is gone and the
   compare view calls the one stage rule. */
function compareStage(r) { return hiringStage(r); }

export const hiringRoutes = {
  adminHiringSettings: { tier: "super", async run({ body, session }) {
    if (!superOnly(session)) return no(MSG.super());
    if (!CYCLE_ID_RE.test(String(body.cycleId || "")) || !(await sql`SELECT id FROM hiring_cycles WHERE id=${body.cycleId}`).length) return no(MSG.settings());
    return ok(await settingView(body.cycleId));
  } },
  adminSaveHiringSettings: { tier: "super", async run({ body, session }) {
    if (!superOnly(session)) return no(MSG.super());
    const settings = cleanHiringSettings(body.settings);
    if (!settings || !CYCLE_ID_RE.test(String(body.cycleId || "")) || !Number.isInteger(body.expectedVersion) || body.expectedVersion < 0) return no(MSG.settings());
    if ((settings.actor && !await isEmailOwner(settings.actor)) || (settings.enabled && (!settings.actor || !settings.trainingEventId))) return no(MSG.settings());
    if (settings.trainingEventId && !await validEvent(settings.trainingEventId)) return no(MSG.event());
    const saved = (await sql`WITH changed AS MATERIALIZED (SELECT hiring_settings_save(${body.cycleId},${body.expectedVersion},${JSON.stringify(settings)}::jsonb,${session.u}) AS saved),
      audit AS (INSERT INTO hiring_lifecycle_history(cycle_id,kind,actor,detail)
       SELECT ${body.cycleId},'settings',${session.u},jsonb_build_object('version',${body.expectedVersion + 1}::integer) FROM changed WHERE saved RETURNING id)
      SELECT saved FROM changed`)[0].saved;
    if (saved) { await receiptVersionFor(body.cycleId, settings, session.u); await cycleVersionFor(body.cycleId, settings, session.u); await hiringReconcileCycle(body.cycleId); }
    return saved ? ok({ ...await settingView(body.cycleId), _log: { target: body.cycleId, summary: fmt("srv:hiring:settings-saved", "Hiring email and training settings changed"), next: { version: body.expectedVersion + 1 } } }) : no(MSG.stale());
  } },
  adminHiringLifecycle: { tier: "admin", async run({ body, session }) {
    const app = await permitted(session, body.ref); if (!app) return no(MSG.missing());
    return ok({ lifecycle: await lifecycle(app), canDecide: true, canManage: superOnly(session) });
  } },
  /* THE PIPELINE (Stage 1 of the SPILL-to-Connect hiring plan, 23 November 2026). One list of
     every applicant at the stage the evidence puts them (hiringStage in
     netlify/lib/hiring-lifecycle.mjs), with the count at each stage. A read, like the lifecycle
     read above: it decides nothing, sends nothing and writes nothing — the write counter in
     ops/hiring-pipeline.test.mjs holds it to that. Who may read it is the forms read permission,
     the same one the hiring pane's own list obeys: a reader sees the applicants of the forms
     they may read, and a reader of neither application form is answered the way the submissions
     list answers them, with noAccess. Attendance is read for the effective session — the
     applicant's own assignment, or the cycle's session where they have none — the same
     reading trainingFor makes. Each row also carries what SPILL's Applicants rows carry,
     read from the same evidence and nothing else: the applicant's email, their own
     training session (their own assignment only, and only while training is still ahead
     of them — never the cycle's default, and not once attendance is in), and the last
     action on the application: the latest of the application's own timestamps, the
     lifecycle state's, the lifecycle history's, the invitations' and attendance's. There
     is no forms-progress figure: Connect holds no per-applicant count of onboarding forms
     (that is Stage 4's evidence, not built), so the row does not invent one. */
  adminHiringPipeline: { tier: "admin", async run({ body, session }) {
    const only = await readableForms(session);
    const forms = HIRING_APPLICATION_FORMS.filter(f => !only || only.includes(f));
    const counts = Object.fromEntries(HIRING_STAGE_ORDER.map(s => [s, 0]));
    if (!forms.length) return ok({ stages: HIRING_STAGE_ORDER, counts, applicants: [], total: 0, noAccess: true });
    const cycle = typeof body.cycleId === "string" ? body.cycleId : "";
    if (cycle && cycle !== "unassigned" && !CYCLE_ID_RE.test(cycle)) return no(MSG.missing());
    const rows = await sql`
      SELECT s.ref, s.form, s.form_title AS "formTitle", s.status, s.received_at AS "receivedAt",
             s.cycle_id AS "cycleId", COALESCE(c.label, '') AS "cycleLabel",
             s.answers->>'name' AS name, s.answers->>'applicant' AS "applicantName",
             s.answers->>'email' AS email,
             s.updated_at AS "submissionUpdatedAt",
             COALESCE(st.decision, 'pending') AS decision,
             COALESCE(st.account_username, '') AS "accountUsername",
             st.training_event_id AS "ownEvent",
             st.decided_at AS "decidedAt", st.updated_at AS "stateUpdatedAt",
             (SELECT MAX(i.created_at) FROM account_invites i WHERE i.source_ref = s.ref) AS "inviteCreatedAt",
             (SELECT MAX(i.completed_at) FROM account_invites i WHERE i.source_ref = s.ref) AS "inviteCompletedAt",
             (SELECT MAX(a.confirmed_at) FROM hiring_training_attendance a WHERE a.ref = s.ref) AS "attendanceAt",
             (SELECT MAX(h.at) FROM hiring_lifecycle_history h WHERE h.ref = s.ref) AS "historyAt",
             EXISTS(SELECT 1 FROM account_invites i WHERE i.source_ref = s.ref AND i.state IN ('sent', 'held')) AS "openInvite",
             EXISTS(SELECT 1 FROM hiring_training_attendance a WHERE a.ref = s.ref AND a.completed
                      AND a.event_id = COALESCE(st.training_event_id, cfg.settings->>'trainingEventId')) AS "trainingCompleted"
        FROM public_form_submissions s
        LEFT JOIN hiring_cycles c ON c.id = s.cycle_id
        LEFT JOIN hiring_application_state st ON st.ref = s.ref
        LEFT JOIN hiring_lifecycle_settings cfg ON cfg.cycle_id = s.cycle_id
       WHERE s.form = ANY(${forms})
         AND (${cycle}::text = '' OR (${cycle}::text = 'unassigned' AND s.cycle_id IS NULL) OR s.cycle_id = ${cycle})
       ORDER BY s.received_at, s.ref`;
    const order = new Map(HIRING_STAGE_ORDER.map((s, i) => [s, i]));
    const events = new Map((await readEvents()).map(e => { const v = trainingEvent(e); return [v.eventId, v]; }));
    const applicants = rows.map(r => {
      const stage = hiringStage({ decision: r.decision, submissionStatus: r.status, accountUsername: r.accountUsername,
        openInvite: r.openInvite, ownTraining: !!r.ownEvent, trainingCompleted: r.trainingCompleted });
      counts[stage]++;
      /* The row's own session, named only while training is still ahead of them: their own
         assignment (never the cycle's default showing through), not once attendance is in,
         and not on the rejected card — SPILL's Declined card carries no Training column. */
      const own = r.ownEvent ? events.get(r.ownEvent) : null;
      const training = own && !r.trainingCompleted && stage !== "rejected"
        ? { name: own.name, date: own.date, start: own.start } : null;
      /* The last action on the application, from the same evidence the stage rests on:
         the latest of the timestamps the read already pulled. */
      const lastActionAt = iso([r.receivedAt, r.submissionUpdatedAt, r.decidedAt, r.stateUpdatedAt,
        r.inviteCreatedAt, r.inviteCompletedAt, r.attendanceAt, r.historyAt]
        .reduce((best, v) => (v && (!best || new Date(v) > new Date(best)) ? v : best), null));
      return { ref: r.ref, name: r.name || r.applicantName || "", email: String(r.email || "").trim(), form: r.form, formTitle: r.formTitle || r.form,
        cycleId: r.cycleId || "", cycleLabel: r.cycleLabel || "", receivedAt: iso(r.receivedAt), decision: r.decision, stage, lastActionAt, training };
    }).sort((a, b) => order.get(a.stage) - order.get(b.stage)
      || (a.receivedAt < b.receivedAt ? -1 : a.receivedAt > b.receivedAt ? 1 : 0)
      || (a.ref < b.ref ? -1 : 1));
    return ok({ stages: HIRING_STAGE_ORDER, counts, applicants, total: applicants.length });
  } },
  adminHiringMailPreview: { tier: "admin", async run({ body, session }) {
    const found = await mailFor(session, body.id); if (!found) return no(MSG.missing());
    const { row, app } = found, settings = await settingsFor(app.cycle_id), sender = await senderStatus(settings);
    const redact = value => String(value || "").replace(/#t=[A-Za-z0-9_-]{43}/g, "#t=[private link]");
    return ok({ preview: { id: row.id, kind: row.kind, state: row.state, to: row.to_addr, subject: row.subject, html: redact(row.html), text: redact(row.body), previewKey: mailKey(row), canApprove: sender.canAutoSend && await currentMail(row, app, await stateFor(app.ref), settings), problem: sender.problem } });
  } },
  adminHiringMailAct: { tier: "admin", async run({ body, session }) {
    const found = await mailFor(session, body.id); if (!found) return no(MSG.missing());
    const { row, app } = found;
    if (!["approve", "remove"].includes(body.act) || body.confirm !== body.act || body.previewKey !== mailKey(row)) return no(MSG.preview());
    if (!["pending", "approved", "failed"].includes(row.state)) return no(MSG.stale());
    const settings = await settingsFor(app.cycle_id), sender = await senderStatus(settings);
    if (body.act === "approve" && (!sender.canAutoSend || !await currentMail(row, app, await stateFor(app.ref), settings))) return no(MSG.settings());
    const approved = body.act === "approve";
    const rows = await sql`WITH changed AS (UPDATE mail_outbox SET state=${approved ? "approved" : "removed"},
      username=CASE WHEN ${approved} THEN ${settings.actor} ELSE username END,
      approved_by=CASE WHEN ${approved} THEN ${settings.actor} ELSE approved_by END,
      approved_at=CASE WHEN ${approved} THEN NOW() ELSE approved_at END,
      send_after=CASE WHEN ${approved} AND send_after<NOW() THEN NOW() ELSE send_after END,
      closed_at=CASE WHEN ${approved} THEN NULL ELSE NOW() END,error='',
      html=CASE WHEN ${approved} THEN html ELSE '' END,body=CASE WHEN ${approved} THEN body ELSE '' END
      WHERE id=${row.id} AND state=${row.state} AND lease=${row.lease} AND tries=${row.tries} AND html=${row.html} AND body=${row.body} RETURNING id)
      INSERT INTO hiring_lifecycle_history(ref,cycle_id,kind,actor,detail)
       SELECT ${app.ref},${app.cycle_id || ""},${approved ? "mail-approved" : "mail-removed"},${session.u},jsonb_build_object('id',id) FROM changed RETURNING id`;
    return rows.length ? ok({ lifecycle: await lifecycle(await load(app.ref)), _log: log(app.ref, fmt("srv:hiring:mail-reviewed", "Hiring email reviewed")) }) : no(MSG.stale());
  } },
  adminHiringDecisionPreview: { tier: "admin", async run({ body, session }) {
    const app = await permitted(session, body.ref); if (!app) return no(MSG.missing());
    if (!["accepted", "rejected", "volunteer"].includes(body.decision)) return no(MSG.preview());
    if (body.decision === "volunteer" && !VOLUNTEER_LEVELS.includes(body.awardLevel)) return no(MSG.preview());
    const current = await preview(app, body.decision, null, session, body.decision === "volunteer" ? body.awardLevel : "");
    return current.denied ? no(MSG.invites()) : ok({ preview: current });
  } },
  adminSetHiringDecision: { tier: "admin", async run({ body, session }) {
    const app = await permitted(session, body.ref); if (!app) return no(MSG.missing());
    if (!["accepted", "rejected", "volunteer"].includes(body.decision) || body.confirm !== body.decision) return no(MSG.preview());
    if (body.decision === "volunteer" && !VOLUNTEER_LEVELS.includes(body.awardLevel)) return no(MSG.preview());
    const awardLevel = body.decision === "volunteer" ? body.awardLevel : "";
    const p = await preview(app, body.decision, null, session, awardLevel), state = await stateFor(app.ref), settings = await settingsFor(app.cycle_id);
    if (p.denied) return no(MSG.invites());
    if (p.previewKey !== body.previewKey || body.expectedRevision !== state.revision) return no(MSG.stale());
    /* One refusal per cause (add-flows audit item 2): a file still arriving names the file,
       a bad address names the address; the settings message is for settings alone. */
    const missing = await missingFiles(app);
    if (missing.length) return no(MSG.files(missing[0].name || missing[0].label || missing[0].fileId));
    if (!mailIsAddress(p.to)) return no(MSG.recipient());
    const sender = await senderStatus(settings), event = (await trainingFor(app, state, settings))[0] || null;
    const actor = sender.canAutoSend ? settings.actor : session.u;
    const revision = state.revision + 1;
    const mails = [mailData(decisionKind(body.decision), app, settings, p, { actor, approved: sender.canAutoSend, dedupe: `hir:${app.ref}:decision:${revision}`, meta: { decision: body.decision, decisionRevision: revision, awardLevel, eventId: event?.eventId || "", eventRevision: event?.revision || "" } })];
    const reminder = body.decision === "accepted" || body.decision === "volunteer" ? reminderMail(app, (await pinnedSettings(app, state)) || settings, { decision_revision: revision }, event, actor, sender.canAutoSend, await accountReadyFor(state)) : null;
    if (reminder) mails.push(reminder);
    const result = await runChange("decision", changeData(app, settings, { expectedRevision: body.expectedRevision, decision: body.decision, awardLevel, inviteSnapshot: p.inviteSnapshot, mails }), session.u);
    return result.ok ? ok({ lifecycle: await lifecycle(await load(app.ref)), mailState: result.mailState || "unchanged", _log: log(app.ref, fmt("srv:hiring:decision-saved", "Hiring decision confirmed")) }) : no(result.problem === "invite-permission" ? MSG.invites() : MSG.stale());
  } },
  adminHiringTrainingPreview: { tier: "admin", async run({ body, session }) {
    const app = await permitted(session, body.ref); if (!app) return no(MSG.missing());
    if (!await validEvent(body.eventId)) return no(MSG.event());
    return ok({ preview: await preview(app, (await stateFor(app.ref)).decision, body.eventId) });
  } },
  adminAssignHiringTraining: { tier: "admin", async run({ body, session }) {
    const app = await permitted(session, body.ref); if (!app) return no(MSG.missing());
    const event = await validEvent(body.eventId); if (!event) return no(MSG.event());
    const state = await stateFor(app.ref), settings = await settingsFor(app.cycle_id), p = await preview(app, state.decision, body.eventId);
    if (body.expectedRevision !== state.revision || (["accepted", "volunteer"].includes(state.decision) && (body.confirm !== "training" || body.previewKey !== p.previewKey))) return no(MSG.preview());
    const sender = await senderStatus(settings), actor = sender.canAutoSend ? settings.actor : session.u;
    const mails = [];
    if (["accepted", "volunteer"].includes(state.decision) && mailIsAddress(app.answers?.email || "")) {
      mails.push(mailData("hir_training", app, settings, p, { actor, approved: sender.canAutoSend, dedupe: `hir:${app.ref}:training:${state.revision + 1}:${event.revision}`, meta: { decisionRevision: state.decision_revision, eventId: event.eventId, eventRevision: event.revision } }));
      const reminder = reminderMail(app, (await pinnedSettings(app, state)) || settings, state, event, actor, sender.canAutoSend, await accountReadyFor(state)); if (reminder) mails.push(reminder);
    }
    const result = await runChange("training", changeData(app, settings, { expectedRevision: state.revision, eventId: body.eventId, mails }), session.u);
    return result.ok ? ok({ lifecycle: await lifecycle(await load(app.ref)), _log: log(app.ref, fmt("srv:hiring:training-assigned", "Hiring training session assigned")) }) : no(MSG.stale());
  } },
  adminHiringAttendance: { tier: "admin", async run({ body, session }) {
    const app = await permitted(session, body.ref); if (!app) return no(MSG.missing());
    if (typeof body.completed !== "boolean") return no(MSG.stale());
    const settings = await settingsFor(app.cycle_id);
    const result = await runChange("attendance", changeData(app, settings, { expectedRevision: body.expectedRevision, eventId: body.eventId, completed: body.completed }), session.u);
    return result.ok ? ok({ lifecycle: await lifecycle(await load(app.ref)), _log: log(app.ref, fmt("srv:hiring:attendance-confirmed", "Hiring training attendance updated")) }) : no(MSG.stale());
  } },
  adminRevokeHiringAccess: { tier: "super", async run({ body, session }) {
    if (!superOnly(session)) return no(MSG.super());
    const app = await permitted(session, body.ref); if (!app) return no(MSG.missing());
    const settings = await settingsFor(app.cycle_id);
    const result = await runChange("revoke", changeData(app, settings, { expectedRevision: body.expectedRevision }), session.u);
    return result.ok ? ok({ lifecycle: await lifecycle(await load(app.ref)), _log: log(app.ref, fmt("srv:hiring:access-revoked", "Applicant progress access revoked")) }) : no(MSG.stale());
  } },
  adminBindHiringAccount: { tier: "super", async run({ body, session }) {
    if (!superOnly(session)) return no(MSG.super());
    const app = await permitted(session, body.ref); if (!app) return no(MSG.missing());
    if (body.confirm !== "bind-account") return no(MSG.preview());
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const settings = await settingsFor(app.cycle_id);
    const result = await runChange("bind", changeData(app, settings, { username, expectedRevision: body.expectedRevision }), session.u);
    return result.ok ? ok({ lifecycle: await lifecycle(await load(app.ref)), _log: log(app.ref, fmt("srv:hiring:account-bound", "Existing account explicitly connected to an application")) }) : no(MSG.stale());
  } },
  adminRecoverHiringFinish: { tier: "super", async run({ body, session }) {
    if (!superOnly(session)) return no(MSG.super());
    const app = await permitted(session, body.ref); if (!app) return no(MSG.missing());
    if (body.confirm !== "checked-no-active-setup") return no(MSG.preview());
    const settings = await settingsFor(app.cycle_id);
    const result = await runChange("recover", changeData(app, settings, { inviteId: body.inviteId, expectedRevision: body.expectedRevision }), session.u);
    return result.ok ? ok({ lifecycle: await lifecycle(await load(app.ref)), _log: log(app.ref, fmt("srv:hiring:finish-recovered", "Interrupted application account setup reviewed and released")) }) : no(MSG.stale());
  } },

  adminHiringNotes: { tier: "admin", async run({ body, session }) {
    const app = await permitted(session, body.ref); if (!app) return no(MSG.missing());
    await ensureLegacyNote(app);
    return ok({ notes: await notesFor(app.ref, session.u) });
  } },
  adminHiringNoteSave: { tier: "admin", async run({ body, session }) {
    const app = await permitted(session, body.ref); if (!app) return no(MSG.missing());
    const text = String(body.body || "").trim();
    if (!text || text.length > 2000) return no(MSG.noteBad());
    const id = String(body.id || "");
    if (id) {
      const wrote = await sql`UPDATE hiring_application_notes SET body=${text}, updated_at=NOW() WHERE id=${id} AND ref=${app.ref} AND author_username=${session.u} RETURNING id`;
      if (!wrote.length) return no(MSG.stale());
      return ok({ notes: await notesFor(app.ref, session.u), _log: log(app.ref, fmt("srv:hiring:note-saved", "Application note edited")) });
    }
    await ensureLegacyNote(app);
    await sql`INSERT INTO hiring_application_notes(id,ref,body,author_username,author_name,origin,created_at,updated_at)
      VALUES(${hiringId()},${app.ref},${text},${session.u},${await authorNameFor(session.u)},'review',NOW(),NOW())`;
    return ok({ notes: await notesFor(app.ref, session.u), _log: log(app.ref, fmt("srv:hiring:note-added", "Application note added")) });
  } },
  adminHiringNoteDelete: { tier: "admin", async run({ body, session }) {
    const app = await permitted(session, body.ref); if (!app) return no(MSG.missing());
    const wrote = await sql`DELETE FROM hiring_application_notes WHERE id=${String(body.id || "")} AND ref=${app.ref} AND author_username=${session.u} RETURNING id`;
    if (!wrote.length) return no(MSG.stale());
    return ok({ notes: await notesFor(app.ref, session.u), _log: log(app.ref, fmt("srv:hiring:note-deleted", "Application note deleted")) });
  } },
  adminHiringImportPreview: { tier: "admin", async run({ body, session }) {
    const gate = await importGate(body, session);
    if (gate.refusal) return gate.refusal;
    const { cycleId, plan } = gate;
    const existing = await importExistingEmails(cycleId);
    const rows = plan.rows.map(r => ({ ...r, alreadyInCycle: existing.has(r.email) }));
    return ok({ preview: importPreviewShape(cycleId, rows, plan.refused) });
  } },
  adminHiringImportApply: { tier: "admin", async run({ body, session }) {
    const gate = await importGate(body, session);
    if (gate.refusal) return gate.refusal;
    const { cycleId, plan } = gate;
    const sendTransition = body.sendTransition === true;
    const settings = await settingsFor(cycleId), sender = await senderStatus(settings);
    const existing = await importExistingEmails(cycleId);
    let imported = 0, skipped = 0, emailed = 0;
    for (const r of plan.rows) {
      if (r.duplicate || existing.has(r.email)) { skipped++; continue; }
      const ref = "imp-" + randomBytes(9).toString("base64url");
      const received = r.receivedAt || new Date().toISOString();
      const context = { importedFromSpreadsheet: true, missingInformation: r.incomplete };
      const wrote = await sql`INSERT INTO public_form_submissions (ref, form, form_title, form_version, anonymous, columns, answers, option_ids, files, received_at, context, cycle_id, cycle_source)
        VALUES (${ref}, 'staff-application', ${IMPORT_FORM_TITLE}, 1, FALSE, ${JSON.stringify(r.columns)}::jsonb, ${JSON.stringify(r.answers)}::jsonb, ${JSON.stringify(r.optionIds)}::jsonb, '[]'::jsonb, ${received}, ${JSON.stringify(context)}::jsonb, ${cycleId}, 'import') ON CONFLICT (ref) DO NOTHING RETURNING ref`;
      if (!wrote.length) { skipped++; continue; }
      /* The insert trigger (migration 042) files every new application by its intake
         window and overwrites any cycle named on the insert; a deliberate assignment is
         made by update afterwards, as the manual assignment in the lifecycle function
         does. The 'import' source is what keeps the receipt sweep off these rows. */
      await sql`UPDATE public_form_submissions SET cycle_id=${cycleId}, cycle_source='import' WHERE ref=${ref}`;
      existing.add(r.email); imported++;
      const notes = [];
      if (r.statusWords) notes.push(`Status in the sheet: ${r.statusWords}`);
      if (r.incomplete) notes.push("Marked incomplete in the sheet.");
      if (r.letterWords) notes.push(`Letter of recommendation in the sheet: ${r.letterWords}`);
      if (r.nsNotes) notes.push(r.nsNotes);
      if (r.selfNotes) notes.push(r.selfNotes);
      for (const noteText of notes) await sql`INSERT INTO hiring_application_notes(id,ref,body,author_username,author_name,origin,created_at,updated_at)
        VALUES(${hiringId()},${ref},${noteText},'',${"Spreadsheet import"},'import',NOW(),NOW())`;
      if (sendTransition) {
        const appRow = await load(ref);
        const token = hiringToken();
        const rendered = renderHiringMail("hir_transition", settings, appRow, { link: progressLink(token) });
        const mail = mailData("hir_transition", appRow, settings, rendered, { actor: sender.canAutoSend ? settings.actor : session.u, approved: sender.canAutoSend, dedupe: `hir:${ref}:transition`, meta: { transition: true } });
        const result = await runChange("transition", changeData(appRow, settings, { tokenHash: hiringHash(token), tokenExpiresAt: new Date(Date.now() + settings.tokenDays * 86400000).toISOString(), mail }), session.u);
        if (result.ok && !result.already) emailed++;
      }
    }
    return ok({ imported, skipped, refused: plan.refused.length, emailed,
      _log: { target: cycleId, summary: fmt("srv:hiring:import-done", "Applications imported from the hiring spreadsheet"), next: { imported, skipped, refused: plan.refused.length, emailed } } });
  } },
  adminHiringCompare: { tier: "admin", async run({ body, session }) {
    if (!await canReadHiringForm(session)) return no(MSG.missing());
    const cycleId = String(body.cycleId || "");
    if (!CYCLE_ID_RE.test(cycleId) || !(await sql`SELECT id FROM hiring_cycles WHERE id=${cycleId}`).length) return no(MSG.importCycle());
    const settings = await settingsFor(cycleId);
    const rows = await sql`SELECT s.*, st.decision AS st_decision, st.award_level, st.account_username, st.training_event_id
      FROM public_form_submissions s LEFT JOIN hiring_application_state st ON st.ref=s.ref
      WHERE s.cycle_id=${cycleId} AND s.form=ANY(${HIRING_APPLICATION_FORMS}) ORDER BY s.received_at, s.ref`;
    const refs = rows.map(r => r.ref);
    const arrived = new Map(), notes = new Map(), inviteByRef = new Map(), attendance = new Map();
    if (refs.length) {
      for (const r of await sql`SELECT ref, count(*)::int AS n FROM public_form_files WHERE ref=ANY(${refs}) GROUP BY ref`) arrived.set(r.ref, r.n);
      for (const r of await sql`SELECT ref, count(*)::int AS n FROM hiring_application_notes WHERE ref=ANY(${refs}) GROUP BY ref`) notes.set(r.ref, r.n);
      for (const r of await sql`SELECT ref, event_id, completed FROM hiring_training_attendance WHERE ref=ANY(${refs})`) attendance.set(r.ref + "|" + r.event_id, r.completed);
    }
    for (const inv of await sql`SELECT source_ref, state FROM account_invites WHERE source_ref=ANY(${refs}) ORDER BY created_at DESC`) if (!inviteByRef.has(inv.source_ref)) inviteByRef.set(inv.source_ref, inv.state);
    const columns = [], seenCols = new Set(), out = [];
    for (const r of rows) {
      for (const c of (r.columns || [])) if (c.id && !seenCols.has(c.id)) { seenCols.add(c.id); columns.push({ id: c.id, label: c.label || c.id }); }
      const eventId = r.training_event_id || settings.trainingEventId || "";
      const training = eventId ? { eventId, state: attendance.has(r.ref + "|" + eventId) ? (attendance.get(r.ref + "|" + eventId) ? "completed" : "required") : "required" } : null;
      out.push({ ref: r.ref, name: String(r.answers?.name || ""), email: String(r.answers?.email || "").toLowerCase(), receivedAt: iso(r.received_at),
        form: r.form, status: r.status || "new", decision: r.st_decision || "pending", awardLevel: r.award_level || "",
        stage: compareStage({ decision: r.st_decision || "pending", submissionStatus: r.status || "new", accountUsername: r.account_username || "",
          openInvite: inviteByRef.get(r.ref) === "sent" || inviteByRef.get(r.ref) === "held",
          trainingCompleted: training?.state === "completed", ownTraining: !!r.training_event_id }),
        answers: r.answers || {}, files: { declared: (r.files || []).length, arrived: arrived.get(r.ref) || 0 },
        letterReceived: await recommendationReceived(r.ref), training, accountUsername: r.account_username || "",
        inviteState: inviteByRef.get(r.ref) || "", notesCount: notes.get(r.ref) || 0, missingInformation: r.context?.missingInformation === true });
    }
    return ok({ cycleId, columns, rows: out });
  } },
  applicantHiringRequestAccess: {
    tier: "public",
    shape(body) {
      /* The handler answers the same words whether or not the ref and address match; a body
         naming neither is answered here, without the load (burn hunt round 3). */
      return typeof body.ref === "string" && body.ref && typeof body.email === "string" && body.email.includes("@")
        ? null : ok({ message: MSG.request() });
    },
    async run({ body }) {
    await asMaintenance(async () => {
      const app = await load(body.ref);
      if (app && typeof body.email === "string" && body.email.trim().toLowerCase() === String(app.answers?.email || "").trim().toLowerCase()) await queueAccess(app, "access");
    });
    return ok({ message: MSG.request() });
  } },
  applicantHiringRedeem: {
    tier: "public",
    shape(body) {
      return HIRING_TOKEN_RE.test(String(body.token || "")) ? null : no(MSG.access());
    },
    async run({ body, setCookie }) {
    if (!HIRING_TOKEN_RE.test(String(body.token || ""))) return no(MSG.access());
    const value = hiringToken();
    const rows = await asMaintenance(() => sql`WITH consumed AS (
      UPDATE hiring_application_state SET token_used_at=clock_timestamp() WHERE token_hash=${hiringHash(body.token)}
       AND token_used_at IS NULL AND token_revoked_at IS NULL AND token_expires_at>NOW() RETURNING ref)
      INSERT INTO hiring_applicant_sessions(hash,ref,expires_at) SELECT ${hiringHash(value)},ref,NOW()+make_interval(secs=>${HIRING_SESSION_SECONDS}) FROM consumed RETURNING ref`);
    if (!rows.length) return no(MSG.access());
    await asMaintenance(() => sql`DELETE FROM hiring_applicant_sessions WHERE expires_at<NOW()-interval '1 day' OR revoked_at<NOW()-interval '1 day'`);
    setCookie(hiringCookie(value)); return ok({ expiresIn: HIRING_SESSION_SECONDS });
  } },
  applicantHiringProgress: {
    tier: "public",
    shape(body, req) {
      return HIRING_TOKEN_RE.test(String(readCookie(req.headers, HIRING_COOKIE) || ""))
        ? null : no(MSG.access());
    },
    async run({ req }) {
    const session = await applicantSession(req);
    const app = session ? await load(session.ref) : null; if (!app) return no(MSG.access());
    return ok({ application: await progressPayload(app) });
  } },
  applicantHiringEndSession: {
    tier: "public",
    shape(body, req) {
      return HIRING_TOKEN_RE.test(String(readCookie(req.headers, HIRING_COOKIE) || ""))
        ? null : ok({});
    },
    async run({ req, setCookie }) {
    const token = readCookie(req.headers, HIRING_COOKIE);
    if (HIRING_TOKEN_RE.test(token)) await asMaintenance(() => sql`UPDATE hiring_applicant_sessions SET revoked_at=clock_timestamp() WHERE hash=${hiringHash(token)}`);
    setCookie(hiringCookie()); return ok({});
  } },
};

/* REVIEW MODE — AUTO-INVITE (Stage 5 of the hiring plan, 23 November 2026). In a cycle
   whose review mode is auto-invite, a pending application that is complete — every
   declared file arrived, and the recommendation received where the cycle requires
   one — and has no session of its own is assigned the cycle's one training session
   and sent the training invitation and its reminder, as the cycle's email approver,
   approved as queued. The decision is not touched: acceptance and rejection still
   wait for a director's review, and the decision emails render and queue exactly as
   they do in manual mode. The invitation carries meta.autoInvite, which is what
   currentMail reads to keep it current while the application is undecided — and to
   pull it unsent the moment the application is rejected. */
async function autoInvite(ref) {
  const app = await load(ref); if (!app) return;
  const state = await stateFor(ref);
  if (state.decision !== "pending" || state.training_event_id) return;
  const settings = await settingsFor(app.cycle_id);
  if (settings.reviewMode !== "auto-invite" || !settings.trainingEventId) return;
  const sender = await senderStatus(settings);
  if (!sender.canAutoSend || !mailIsAddress(app.answers?.email || "")) return;
  if (!await completeFiles(app)) return;
  if (settings.recommendationRequired && !await recommendationReceived(ref)) return;
  const event = await validEvent(settings.trainingEventId); if (!event) return;
  const account = await accountReadyFor(state);
  const mails = [mailData("hir_training", app, settings, renderHiringMail("hir_training", settings, app, { event, account }),
    { actor: settings.actor, approved: true, dedupe: `hir:${ref}:training:${state.revision + 1}:${event.revision}`, meta: { autoInvite: true, eventId: event.eventId, eventRevision: event.revision } })];
  const reminder = reminderMail(app, settings, state, event, settings.actor, true, account); if (reminder) mails.push(reminder);
  await runChange("training", changeData(app, settings, { expectedRevision: state.revision, eventId: settings.trainingEventId, mails }), settings.actor);
}
/* Only approved sensitive rows enter the existing transport. Revalidation suppresses stale
   decisions and session details; merely visiting an application never creates mail intents. */
export async function hiringClaimable(max) {
  max = Math.max(1, Math.min(100, Number(max) || 10));
  return asMaintenance(async () => {
    const eligible = await sql`SELECT s.ref FROM public_form_submissions s JOIN hiring_lifecycle_settings c ON c.cycle_id=s.cycle_id
      WHERE s.form=ANY(${HIRING_APPLICATION_FORMS}) AND COALESCE(s.cycle_source,'')<>'import' AND (c.settings->>'enabled')::boolean=TRUE AND c.enabled_since IS NOT NULL AND s.received_at>=c.enabled_since
       AND NOT EXISTS(SELECT 1 FROM mail_outbox o WHERE o.dedupe_key='hir:'||s.ref||':receipt')
       AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s.files) f WHERE NOT EXISTS(SELECT 1 FROM public_form_files p WHERE p.ref=s.ref AND p.file_id=f->>'fileId'))
      ORDER BY s.received_at,s.ref LIMIT 30`;
    for (const { ref } of eligible) await ensureHiringReceipt(ref);
    const missedRefs = await sql`SELECT s.ref FROM public_form_submissions s JOIN hiring_application_state a ON a.ref=s.ref
      JOIN hiring_lifecycle_settings c ON c.cycle_id=s.cycle_id
      WHERE s.form=ANY(${HIRING_APPLICATION_FORMS}) AND a.decision='accepted' AND (c.settings->>'enabled')::boolean=TRUE
      ORDER BY s.received_at,s.ref LIMIT 30`;
    for (const { ref } of missedRefs) await queueMissedReminder(ref);
    const inviteRefs = await sql`SELECT s.ref FROM public_form_submissions s JOIN hiring_lifecycle_settings c ON c.cycle_id=s.cycle_id
      LEFT JOIN hiring_application_state a ON a.ref=s.ref
      WHERE s.form=ANY(${HIRING_APPLICATION_FORMS}) AND (c.settings->>'enabled')::boolean=TRUE AND c.settings->>'reviewMode'='auto-invite'
       AND COALESCE(a.decision,'pending')='pending' AND a.training_event_id IS NULL
      ORDER BY s.received_at,s.ref LIMIT 30`;
    for (const { ref } of inviteRefs) await autoInvite(ref);
    const rows = await sql`SELECT * FROM mail_outbox WHERE kind=ANY(${HIRING_MAIL_KINDS}) AND state='approved' AND held_at IS NULL AND send_after<=NOW() ORDER BY send_after,id LIMIT ${Math.max(1, Math.min(100, Number(max) || 10)) * 4}`;
    const ids = [];
    for (const row of rows) {
      const app = await load(row.ref_hiring), state = app ? await stateFor(app.ref) : null, settings = app ? await settingsFor(app.cycle_id) : null;
      if (!app || !state) { await sql`UPDATE mail_outbox SET state='removed',closed_at=NOW(),html='',body='',error='hiring.unavailable' WHERE id=${row.id} AND state='approved'`; continue; }
      const stale = !await currentMail(row, app, state, settings);
      if (stale) { await sql`UPDATE mail_outbox SET state='removed',closed_at=NOW(),html='',body='',error='hiring.changed' WHERE id=${row.id} AND state='approved'`; continue; }
      if (await isEmailOwner(row.username) && settings.enabled && ids.length < max) ids.push(row.id);
    }
    return ids;
  });
}
export async function hiringNextDue() {
  return (await sql`SELECT min(send_after) AS at FROM mail_outbox WHERE kind=ANY(${HIRING_MAIL_KINDS}) AND state='approved'`)[0]?.at || null;
}
export async function hiringEventChanged(eventId) {
  return asMaintenance(async () => {
    const event = trainingEvent(await readEventOne(eventId));
    await sql`UPDATE mail_outbox SET state='removed',closed_at=NOW(),html='',body='',error='training event changed'
      WHERE kind IN ('hir_accept','hir_training','hir_training_remind') AND state IN ('pending','approved','failed')
       AND meta->>'eventId'=${eventId} AND (${event?.status === "published"}::boolean=FALSE OR meta->>'eventRevision'<>${event?.revision || ""})`;
    if (!event || event.status !== "published") return { queued: 0 };
    const refs = await sql`SELECT s.ref FROM public_form_submissions s JOIN hiring_application_state a ON a.ref=s.ref
      LEFT JOIN hiring_lifecycle_settings c ON c.cycle_id=s.cycle_id WHERE a.decision IN ('accepted','volunteer')
       AND COALESCE(a.training_event_id,c.settings->>'trainingEventId')=${eventId}`;
    let queued = 0;
    for (const { ref } of refs) {
      const app = await load(ref), state = await stateFor(ref), settings = await settingsFor(app.cycle_id), sender = await senderStatus(settings);
      if (!sender.canAutoSend || !mailIsAddress(app.answers?.email || "")) continue;
      const attended = (await sql`SELECT completed FROM hiring_training_attendance WHERE ref=${ref} AND event_id=${eventId}`)[0]?.completed;
      const acceptedSent = (await sql`SELECT 1 FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_accept' AND state IN ('sending','sent') AND (meta->>'decisionRevision')::integer=${state.decision_revision}`).length > 0;
      const offeredSent = state.decision === "volunteer" && (await sql`SELECT 1 FROM mail_outbox WHERE ref_hiring=${ref} AND kind='hir_volunteer' AND state IN ('sending','sent') AND (meta->>'decisionRevision')::integer=${state.decision_revision}`).length > 0;
      const account = await accountReadyFor(state);
      const kind = acceptedSent || offeredSent ? "hir_training" : state.decision === "volunteer" ? "hir_volunteer" : "hir_accept";
      const words = (await pinnedSettings(app, state)) || settings;
      const mails = [mailData(kind, app, words, renderHiringMail(kind, words, app, { event, account, level: state.award_level || "" }), { actor: settings.actor, approved: acceptedSent || offeredSent,
        dedupe: `hir:${ref}:event:${state.decision_revision}:${event.revision}:${kind}`, meta: { decision: state.decision, decisionRevision: state.decision_revision, awardLevel: state.award_level || "", eventId, eventRevision: event.revision } })];
      const reminder = !attended ? reminderMail(app, words, state, event, settings.actor, acceptedSent, account) : null;
      /* Reconcile this applicant's queued reminders for the session: the bulk removal above keys on
         the event revision, but a lead-time change moves no revision — the one reminder whose dedupe
         names the current lead time (and schedule revision) may stay; any other is removed before
         the queue below re-adds the current one. Queued rows are never replaced by the insert
         (ON CONFLICT DO NOTHING), so the stale row has to go explicitly. */
      await sql`UPDATE mail_outbox SET state='removed',closed_at=NOW(),html='',body='',error='training reminder changed'
        WHERE kind='hir_training_remind' AND state IN ('pending','approved','failed') AND ref_hiring=${ref}
         AND meta->>'eventId'=${eventId} AND dedupe_key<>${reminder?.dedupe || ""}`;
      if (reminder) mails.push(reminder);
      const result = await runChange("event", changeData(app, settings, { eventId, mails }), settings.actor);
      if (result.ok) queued += result.queued || 0;
    }
    return { queued };
  });
}
/* SETTINGS RECONCILE (EMAIL-TEMPLATES Phase 2). A cycle settings save can move the required
   session or the reminder lead time; neither moves an event revision, so hiringEventChanged alone
   never sees it. For every accepted application in the cycle: queued training and reminder rows
   that no longer name the effective session — or, for a reminder, the dedupe the current lead time
   produces — are removed, and each effective session then goes through hiringEventChanged, which
   re-queues what is missing. Attendance already verified keeps no reminder. Returns the counts. */
export async function hiringReconcileCycle(cycleId) {
  return asMaintenance(async () => {
    const refs = await sql`SELECT s.ref FROM public_form_submissions s JOIN hiring_application_state a ON a.ref=s.ref
      WHERE s.cycle_id=${cycleId} AND a.decision IN ('accepted','volunteer') AND s.form=ANY(${HIRING_APPLICATION_FORMS})`;
    let removed = 0;
    const events = new Set();
    for (const { ref } of refs) {
      const app = await load(ref); if (!app) continue;
      const state = await stateFor(ref), settings = await settingsFor(cycleId);
      const event = (await trainingFor(app, state, settings))[0] || null;
      if (event && event.status === "published") events.add(event.eventId);
      const expected = event && event.state !== "completed" ? reminderMail(app, (await pinnedSettings(app, state)) || settings, state, event, settings.actor, true, await accountReadyFor(state)) : null;
      const rows = await sql`SELECT id,kind,dedupe_key,meta FROM mail_outbox WHERE ref_hiring=${ref}
        AND kind IN ('hir_training','hir_training_remind') AND state IN ('pending','approved','failed')`;
      for (const row of rows) {
        const keep = !!event && event.status === "published" && row.meta?.eventId === event.eventId &&
          (row.kind === "hir_training" || (!!expected && row.dedupe_key === expected.dedupe));
        if (!keep) { await sql`UPDATE mail_outbox SET state='removed',closed_at=NOW(),html='',body='',error='hiring settings changed' WHERE id=${row.id}`; removed++; }
      }
    }
    let queued = 0;
    for (const id of events) queued += (await hiringEventChanged(id)).queued || 0;
    return { removed, queued };
  });
}
export async function hiringInviteCompleted(invite) {
  const id = typeof invite === "string" ? invite : invite?.id;
  if (!id) return false;
  const wrote = await sql`WITH verified AS (SELECT i.source_ref AS ref,p.username FROM account_invites i JOIN people p ON p.username=i.username
    JOIN public_form_submissions s ON s.ref=i.source_ref WHERE i.id=${id} AND i.state='completed' AND s.form=ANY(${HIRING_APPLICATION_FORMS}) AND p.active=TRUE)
    INSERT INTO hiring_application_state(ref,account_username) SELECT ref,username FROM verified
    ON CONFLICT(ref) DO UPDATE SET account_username=EXCLUDED.account_username,updated_at=clock_timestamp() RETURNING ref`;
  return wrote.length > 0;
}
export async function hiringApplicationAccepted(ref) {
  return !!(await load(ref)) && (await stateFor(ref)).decision === "accepted";
}
/* The decision an invitation is created from: an acceptance, or a volunteer award with the
   level the invitation's roleLevel is set from. Null for anything else. */
export async function hiringApplicationDecision(ref) {
  if (!await load(ref)) return null;
  const state = await stateFor(ref);
  if (state.decision === "accepted") return { decision: "accepted", awardLevel: "" };
  if (state.decision === "volunteer") return { decision: "volunteer", awardLevel: state.award_level || "Volunteer" };
  return null;
}
export async function hiringBeginInviteFinish(invite) {
  const id = typeof invite === "string" ? invite : invite?.id;
  if (!id) return { ok: false };
  const reservation = hiringToken();
  const begun = await asMaintenance(() => sql`SELECT hiring_invite_finish_begin(${id},${hiringHash(reservation)}) AS begun`);
  return begun[0].begun ? { ok: true, reservation } : { ok: false };
}
export async function hiringEndInviteFinish(invite, reservation) {
  const id = typeof invite === "string" ? invite : invite?.id;
  if (!id || !reservation) return;
  await asMaintenance(() => sql`UPDATE hiring_application_state SET finishing_invite_id=NULL,finish_reservation_hash=NULL WHERE finishing_invite_id=${id} AND finish_reservation_hash=${hiringHash(reservation)}`);
}
export async function hiringOwnTrainingPlan(ref) {
  const state = await stateFor(ref); if (!state.account_username) return [];
  const result = await trainingRoutes.trainingPlan.run({ body: {}, session: { u: state.account_username, t: "member", a: false } });
  return result.ok ? result.assigned.map(({ id,title,due,done,optional }) => ({ id,title,due,done,optional })) : [];
}
