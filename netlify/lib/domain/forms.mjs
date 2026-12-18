/* ONBOARDING FORMS ON SPILL — answers, uploads and the evidence they count as.
 *
 * Who fills a form in is an OWNER: an applicant (through their private onboarding link) or a signed-in
 * trainee or supporter (Portal › My forms). Once an applicant has a Connect account their responses
 * carry both, so the same history shows in either place.
 *
 *   answers    checked against the published definition (site/shared/forms.mjs validateAnswers) —
 *              the browser's check is a courtesy, this one decides. A form can be filled in again;
 *              the newest response counts and the older ones stay.
 *   uploads    sent one at a time before the form, checked by their own bytes (not the name or the
 *              browser's type), held unsubmitted for a day, then attached to the response that uses
 *              them. Membership sees them in the portal; once submitted, Workbook Sync also files a
 *              copy in the Badger Supports Google Drive (driveWaiting / driveCopied below).
 *   evidence   a submitted form records the readiness events it satisfies (readiness.mjs), exactly as
 *              a row from the old Google Form did, so either source counts. A TEST owner's evidence
 *              is never linked to a real person (testing mode), and is removed when testing ends.
 */

import crypto from "node:crypto";
import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { randomCode } from "../crypto.mjs";
import { head, versionData } from "../content.mjs";
import { currentYear } from "../settings.mjs";
import { testingOn } from "../testing-flag.mjs";
import { syncTouch } from "../outbox.mjs";
import { csvCell } from "../../../site/shared/roster-file.mjs";
import { ingestEvents, REQUIREMENT_KINDS, topicKey, foldedTopicKey } from "./readiness.mjs";
import { redoForForm, REDO_FORM_KEYS } from "./form-redo.mjs";
import { afterCommit } from "../after-commit.mjs";
import { tx } from "../db.mjs";
import { FORM_SPECS, FORM_KEYS, ONBOARDING_FORM_KEYS, FILE_ACCEPT, FILE_MAX_BYTES, PROFILE_FIELDS, PROFILE_MAX, effectiveForm, allQuestions, validateAnswers,
  kindsFor, topicAnswers, answerColumns, cellText, answerText, sessionText, EMAIL_RE } from "../../../site/shared/forms.mjs";

/* The published forms: { version, data }. Version 1 is empty, so the built-in definitions apply. */
export async function formsContent(db) {
  const h = await head(db, "forms");
  return { version: Number(h.version) || 0, data: h.data || {} };
}

export async function formAt(db, key, version) {
  let data = {};
  try { data = version ? await versionData(db, "forms", version) : {}; } catch { data = {}; }
  return effectiveForm(key, data);
}

/* What a file is, from its first bytes. */
export function sniffFile(buf) {
  if (!buf || buf.length < 8) return null;
  if (buf[0] === 0x89 && buf.toString("ascii", 1, 4) === "PNG") return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.toString("ascii", 0, 6) === "GIF87a" || buf.toString("ascii", 0, 6) === "GIF89a") return "image/gif";
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (buf.toString("ascii", 0, 5) === "%PDF-") return "application/pdf";
  return null;
}

const cleanName = (s) => String(s || "").split(/[\\/]/).pop().replace(/[\u0000-\u001F\u007F"<>]/g, "").trim().slice(0, 120) || "file";

/* SQL for "this owner's rows" in form_responses / form_files (alias-free). */
function ownerWhere(owner, first = 1) {
  if (owner.kind === "applicant") {
    return { sql: `(applicant_id = $${first} OR ($${first + 1}::uuid IS NOT NULL AND person_id = $${first + 1}))`, params: [owner.applicantId, owner.personId || null] };
  }
  return { sql: `person_id = $${first}`, params: [owner.personId] };
}

export function applicantOwner(a) {
  return { kind: "applicant", applicantId: a.id, personId: a.person_id || null, email: a.email, name: a.name, isTest: !!a.is_test };
}
export async function personOwner(db, personId) {
  const p = (await db.query(`SELECT id, email, name, preferred_name, account_kind FROM people WHERE id = $1`, [personId])).rows[0];
  if (!p) throw new SpillError("not_found", "person not found", { status: 404 });
  const a = (await db.query(`SELECT id FROM applicants WHERE person_id = $1 ORDER BY created_at DESC LIMIT 1`, [personId])).rows[0];
  return { kind: "person", applicantId: a ? a.id : null, personId: p.id, email: p.email, name: p.preferred_name || p.name, isTest: p.account_kind === "fixture" };
}

/* ---------- uploads ---------- */

/* All an owner may send in a year, attached or not (security audit run 1). A refill attaches fresh uploads, which leaves
 * the unsubmitted count below, and nothing removes a real owner's files (the Drive copy keeps them too), so without this
 * a form sent again and again kept up to 3 MB a file for good in the one shared database. 50 MB is sixteen of the
 * largest files, several refills of every form that asks for one. */
export const OWNER_FILE_BYTES = 50 * 1024 * 1024;

export async function saveUpload(db, owner, { formKey, questionId, name, dataBase64 }) {
  const spec = FORM_SPECS[formKey];
  if (!spec || spec.audience !== "applicant") throw new SpillError("form.file", "not an onboarding form");
  const { data } = await formsContent(db);
  const def = effectiveForm(formKey, data);
  const q = allQuestions(def).find((x) => x.id === questionId && x.type === "file");
  if (!q || def.where !== "spill") throw new SpillError("form.file", "that question takes no file");
  const raw = String(dataBase64 || "");
  if (!raw || raw.length > Math.ceil(FILE_MAX_BYTES / 3) * 4 + 8) throw new SpillError("form.file_too_large", "file too large");
  const buf = Buffer.from(raw, "base64");
  if (!buf.length || buf.length > FILE_MAX_BYTES) throw new SpillError("form.file_too_large", "file too large");
  const mime = sniffFile(buf);
  if (!mime || !(FILE_ACCEPT[q.accept] || []).includes(mime)) throw new SpillError("form.file_type", "that kind of file isn’t accepted here");
  const w = ownerWhere(owner, 1);
  const pending = Number((await db.query(`SELECT COUNT(*)::int AS n FROM form_files WHERE response_id IS NULL AND created_at > NOW() - INTERVAL '1 day' AND ${w.sql}`, w.params)).rows[0].n);
  if (pending >= 20) throw new SpillError("rate.limited", "too many unsubmitted files", { status: 429 });
  const kept = Number((await db.query(`SELECT COALESCE(SUM(size), 0)::bigint AS n FROM form_files WHERE created_at > NOW() - INTERVAL '365 days' AND ${w.sql}`, w.params)).rows[0].n);
  if (kept + buf.length > OWNER_FILE_BYTES) throw new SpillError("form.files_full", "this owner keeps a year's worth of files already", { status: 429 });
  const r = await db.query(
    `INSERT INTO form_files (applicant_id, person_id, form_key, question_id, name, mime, size, sha256, bytes, is_test)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [owner.applicantId || null, owner.personId || null, formKey, q.id, cleanName(name), mime, buf.length,
      crypto.createHash("sha256").update(buf).digest("hex"), buf, !!owner.isTest]);
  return { id: r.rows[0].id, name: cleanName(name), mime, size: buf.length };
}

/* Files this owner may attach to a new response to `formKey`: fresh uploads, and the files of their
 * own responses this program year (a refill can keep what was already sent). */
async function attachableFiles(db, owner, formKey, year) {
  const w = ownerWhere(owner, 3);
  const rows = (await db.query(
    `SELECT id, name, mime, size, question_id FROM form_files
      WHERE form_key = $1 AND ${w.sql}
        AND ((response_id IS NULL AND created_at > NOW() - INTERVAL '1 day')
          OR response_id IN (SELECT id FROM form_responses WHERE form_key = $1 AND program_year = $2 AND ${w.sql}))`,
    [formKey, year, ...w.params])).rows;
  return rows;
}

/* ---------- reading ---------- */

export async function latestResponse(db, owner, key) {
  // This program year only, with a tie-break (WF-35): "newest wins" used to range over every
  // year and resolve equal timestamps arbitrarily, so last year's answers could seed this
  // year's Connect profile and prefill with no sign that is where they came from.
  const w = ownerWhere(owner, 2);
  const year = (await currentYear(db)).label;
  return (await db.query(`SELECT * FROM form_responses WHERE form_key = $1 AND ${w.sql} AND program_year = $${w.params.length + 2} ORDER BY submitted_at DESC, id DESC LIMIT 1`,
    [key, ...w.params, year])).rows[0] || null;
}

/* An owner's answers to the questions that start their Connect profile (PROFILE_FIELDS): the newest response
 * to each form, read with the definition it was answered on, a later form's answer winning over an
 * earlier one's. Blank answers are left out. */
export async function profileAnswers(db, owner) {
  const out = {};
  for (const key of FORM_KEYS) {
    const r = await latestResponse(db, owner, key);
    if (!r) continue;
    const def = await formAt(db, key, r.forms_version);
    for (const q of allQuestions(def)) {
      if (!PROFILE_FIELDS.includes(q.profile)) continue;
      const text = answerText(q, (r.answers || {})[q.id]).trim();
      if (text) out[q.profile] = text.slice(0, PROFILE_MAX);
    }
  }
  return out;
}

/* One form as its owner sees it: the definition in force, their newest answers (to start from), the
 * files they can keep, and which uploads are optional for them. */
export async function formForOwner(db, owner, key, { notRequired = [] } = {}) {
  const spec = FORM_SPECS[key];
  if (!spec || spec.audience !== "applicant") throw new SpillError("not_found", "unknown form", { status: 404 });
  const { version, data } = await formsContent(db);
  const def = effectiveForm(key, data);
  const year = (await currentYear(db)).label;
  const last = await latestResponse(db, owner, key);
  const files = (await attachableFiles(db, owner, key, year)).filter((f) => !last || Object.values(last.answers || {}).includes(f.id));
  // Files from an earlier year are never offered again: last year's RRR screenshot isn't this year's.
  const keep = new Set(files.map((f) => f.id));
  const answers = {};
  if (last) {
    for (const q of allQuestions(def)) {
      const v = (last.answers || {})[q.id];
      if (v === undefined) continue;
      if (q.type === "file") { if (keep.has(v)) answers[q.id] = v; }
      else answers[q.id] = v;
    }
  }
  return { key, version, def, answers, lastSubmittedAt: last ? last.submitted_at : null, lastRef: last ? last.response_ref : null,
    files: files.map((f) => ({ id: f.id, name: f.name, mime: f.mime, size: f.size, question: f.question_id })), notRequired };
}

/* Uploads a person need not send this year (a returning supporter's RRR), as `satisfies` kinds. */
export function optionalUploads(requirements) {
  return ["rrr", "agreement"].filter((k) => requirements && requirements[k] && requirements[k].required === false);
}

/* ---------- submitting ---------- */

/* The upload kinds whose evidence waits for a human check of the file itself (WF-19). */
export const FILE_CHECK_KINDS = ["rrr", "agreement"];

/* A refusal names its questions the way the form names them: the check knows
 * the question ids and the codes; the definition in force knows the labels,
 * and the person reading the refusal should not have to translate an id. */
function withLabels(def, errors) {
  const labels = new Map(allQuestions(def).map((q) => [q.id, q.label]));
  return errors.map((e) => (labels.has(e.question) ? { ...e, label: labels.get(e.question) } : e));
}

function withOptional(def, notRequired) {
  if (!notRequired || !notRequired.length) return def;
  return { ...def, sections: (def.sections || []).map((s) => ({ ...s, questions: (s.questions || []).map((q) =>
    (q.satisfies && notRequired.includes(q.satisfies) ? { ...q, required: false } : q)) })) };
}

/* The evidence a response counts as. A test owner's evidence stays held (never linked to a person
 * whose address it happens to share) and is marked so turning testing mode off removes it. */
export async function recordEvidence(db, owner, events) {
  const prefix = owner.isTest ? "spill:test" : "spill";
  const evs = events.map((e) => ({ ...e, sourceEventId: `${prefix}:${e.sourceEventId}` }));
  if (owner.isTest && owner.kind === "applicant") {
    for (const e of evs) {
      await db.query(
        `INSERT INTO readiness_events (source_event_id, person_id, email, kind, value, occurred_at, detail, source)
         VALUES ($1, NULL, $2, $3, $4, $5, $6, 'spill') ON CONFLICT (source_event_id) DO NOTHING`,
        [e.sourceEventId, String(e.email).toLowerCase(), e.kind, e.value !== false, e.occurredAt, JSON.stringify(e.detail || {})]);
    }
    return;
  }
  await ingestEvents(db, evs, { source: "spill" });
}

/* `commandId` (the page's, the same for the same answers): a Send repeated after its answer was lost on the way back
 * is answered with the first one's result instead of saving the answers twice. It is claimed before the answers are
 * checked, inside the action's transaction, so a refused Send leaves it free; a second Send with it waits for the
 * first to finish. An id another owner or another form used is refused. Older pages send none. */
export async function submitForm(db, owner, key, raw, { notRequired = [], now = new Date(), commandId = null } = {}) {
  const spec = FORM_SPECS[key];
  if (!spec || spec.audience !== "applicant") throw new SpillError("not_found", "unknown form", { status: 404 });
  const { version, data } = await formsContent(db);
  const def = effectiveForm(key, data);
  if (def.where !== "spill") throw new SpillError("form.elsewhere", "this form is filled in elsewhere");
  const who = owner.kind === "applicant" ? `a:${owner.applicantId}` : `p:${owner.personId}`;
  if (commandId !== null && commandId !== undefined) {
    if (!/^[A-Za-z0-9-]{8,80}$/.test(String(commandId))) throw new SpillError("request.invalid", "bad command id");
    const claimed = (await db.query(
      `INSERT INTO command_results (command_id, kind, actor_id, result) VALUES ($1, 'form.submit', $2, '{}')
       ON CONFLICT (command_id) DO NOTHING RETURNING command_id`, [commandId, owner.personId || null])).rows[0];
    if (!claimed) {
      const prior = (await db.query(`SELECT kind, result FROM command_results WHERE command_id = $1`, [commandId])).rows[0];
      if (!prior || prior.kind !== "form.submit" || prior.result.owner !== who || prior.result.form !== key) throw new SpillError("request.invalid", "command id already used");
      return { ref: prior.result.ref, kinds: prior.result.kinds || [], done: def.done || "", status: "duplicate" };
    }
  }
  const year = (await currentYear(db)).label;
  const files = await attachableFiles(db, owner, key, year);
  const ctxFiles = Object.fromEntries(files.map((f) => [f.id, { mime: f.mime, question: f.question_id }]));
  const checked = withOptional(def, notRequired);
  const { answers, errors } = validateAnswers(checked, raw, { files: ctxFiles });
  if (errors.length) throw new SpillError("form.invalid", "some answers need attention", { extra: { errors: withLabels(checked, errors) } });

  const ref = `F-${randomCode(10)}`;
  const r = await db.query(
    `INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [ref, key, version, year, owner.applicantId || null, owner.personId || null, String(owner.email).toLowerCase(), JSON.stringify(answers), !!owner.isTest, now]);
  const responseId = r.rows[0].id;
  const usedFiles = allQuestions(def).filter((q) => q.type === "file" && answers[q.id]).map((q) => answers[q.id]);
  if (usedFiles.length) await db.query(`UPDATE form_files SET response_id = $1 WHERE id = ANY($2) AND response_id IS NULL`, [responseId, usedFiles]);

  // The requirement this form is, plus each upload that carries one (the RRR screenshot).
  const kinds = kindsFor(key, def).filter((k) => {
    const q = allQuestions(def).find((x) => x.satisfies === k);
    return !q || !!answers[q.id];
  });
  // A kind this form earns through an uploaded file is held back (WF-19): an uploaded file is
  // not yet evidence that it is what it claims to be. Its event is recorded by markFileChecked
  // below, when a Membership/Operations reviewer has seen the file and marked it checked —
  // until then readiness counts nothing for it. A kind the form earns directly — the Agreement
  // form's own, confirmed in the form itself — is evidence the moment the form is completed:
  // no file rides on it, so there is nothing for a reviewer to check, and holding it back
  // would hold it back forever. (A question carrying a requirement is always a file question —
  // the definition check keeps it so — so "a question carries this kind" is exactly "an upload
  // earns it".)
  const heldBack = (kind) => FILE_CHECK_KINDS.includes(kind)
    && allQuestions(def).some((q) => q.satisfies === kind);
  const events = kinds.filter((kind) => !heldBack(kind)).map((kind) => ({
    sourceEventId: kind === spec.kind ? `form:${ref}` : `form:${ref}:${kind}`, kind, email: owner.email, occurredAt: now.toISOString(),
    detail: { form: key, response: ref, ...(kind === "topic_form" ? { topics: topicAnswers(def, answers) } : {}) },
  }));
  await recordEvidence(db, owner, events);

  // A refiling answers a redo request for this form (form-redo.mjs): the request clears in the
  // same transaction, and matching counts the new answers from here.
  if (owner.personId && REDO_FORM_KEYS.includes(key)) {
    await db.query(`UPDATE form_redo_requests SET cleared_at = NOW() WHERE person_id = $1 AND form_key = $2 AND cleared_at IS NULL`,
      [owner.personId, key]);
  }

  if (owner.applicantId) {
    await db.query(`INSERT INTO applicant_events (applicant_id, kind, actor_id, details) VALUES ($1, 'form_submitted', $2, $3)`,
      [owner.applicantId, owner.kind === "person" ? owner.personId : null, JSON.stringify({ form: key, ref })]);
    await db.query(`UPDATE applicants SET updated_at = NOW() WHERE id = $1`, [owner.applicantId]);
  }
  if (!owner.isTest) {
    await syncTouch(db, `form_${key}`, responseId);
    if (owner.applicantId) await syncTouch(db, "applicant_report", owner.applicantId);
  }
  if (commandId) await db.query(`UPDATE command_results SET result = $2 WHERE command_id = $1`, [commandId, JSON.stringify({ ref, kinds, form: key, owner: who })]);
  // THE CONNECT RE-SEND (the onboarding sync, 23 November 2026): a form finished or corrected after
  // the person's Connect account exists sends its profile answers again — the newer answer replaces
  // the older one there — and an agreement form sends the acceptance to be recorded. Deferred until
  // this request's transaction commits (after-commit.mjs); outside a request nothing is deferred and
  // the sync waits for the next account run, which sends both (domain/applicants.mjs › processConnect).
  // connect-sync.mjs is imported here, not at the top: it reads this module's own profileAnswers.
  if (!owner.isTest) {
    afterCommit(`connect-sync:${key}`, () => tx(async (t) => {
      const { syncConnectProfile, syncConnectAgreement } = await import("./connect-sync.mjs");
      await syncConnectProfile(t, owner);
      if (key === "agreement_form") await syncConnectAgreement(t, owner);
    }));
  }
  return { ref, kinds, done: def.done || "" };
}

/* ---------- what is done ----------
 * An owner's requirements this program year, from the readiness events recorded for them (a SPILL
 * form, the old Google Form or the Training Check-In all count). For someone with a Connect account
 * readinessFor() is the answer; this covers an applicant who has none yet. */

export async function evidenceFor(db, { email, personId = null, isTest = false }) {
  const y = (await db.query(`SELECT starts_at FROM program_years WHERE is_current`)).rows[0];
  const rows = (await db.query(
    `SELECT DISTINCT ON (kind) kind, value, occurred_at FROM readiness_events
      WHERE (lower(email) = lower($1) OR ($2::uuid IS NOT NULL AND person_id = $2)) AND occurred_at >= $3
        AND (source_event_id LIKE 'spill:test:%') = $4
      ORDER BY kind, occurred_at DESC`, [email, personId, y ? y.starts_at : new Date(0), !!isTest])).rows;
  const out = {};
  for (const r of rows) out[r.kind] = { done: !!r.value, at: r.value ? r.occurred_at : null };
  return out;
}

const KIND_FOR_REQ = { training: "training_attendance", rrr: "rrr", agreement: "agreement", topic_form: "topic_form",
  resource_form: "resource_form", onboarding_form: "onboarding_form" };

export async function requirementsFor(db, owner, { newcomer = true } = {}) {
  const reqs = (await db.query(`SELECT value FROM settings WHERE key = $1`, [newcomer ? "membership.new_requirements" : "membership.returning_requirements"])).rows[0];
  const required = (reqs && reqs.value) || {};
  const ev = await evidenceFor(db, { email: owner.email, personId: owner.isTest ? null : owner.personId, isTest: owner.isTest });
  const out = {};
  for (const r of REQUIREMENT_KINDS.filter((k) => k !== "practice")) {
    const e = ev[KIND_FOR_REQ[r]];
    out[r] = { required: !!required[r], done: !!(e && e.done), at: e ? e.at : null };
  }
  return out;
}

/* Every onboarding form, with whether this owner still needs it. */
export async function formsChecklist(db, requirements, published = null) {
  const { data } = published || await formsContent(db);
  return ONBOARDING_FORM_KEYS.map((key) => {
    const def = effectiveForm(key, data);
    const kinds = kindsFor(key, def);
    const required = kinds.some((k) => requirements[k] && requirements[k].required);
    // Done means every kind this year requires is in. A form nothing requires is not done — it is
    // not needed: the old test filtered its kinds out and passed on the empty list, so a form never
    // sent read as Sent and "Not Needed This Year" could never show.
    const reqKinds = kinds.filter((k) => requirements[k] && requirements[k].required);
    const done = reqKinds.length > 0 && reqKinds.every((k) => requirements[k].done);
    const at = requirements[FORM_SPECS[key].kind] ? requirements[FORM_SPECS[key].kind].at : null;
    return { key, title: def.title, where: def.where, link: def.where === "link" ? def.link : "", opens: def.opens, required, done, at };
  });
}

/* ---------- staff ---------- */

/* Whose answers the Form Answers list is showing (the owner, 3 December 2026: the list is for
 * everyone, actives included — it only ever sat under Applicants). A response counts as an
 * Active Supporter's when its person is Active for the year the response belongs to; as an
 * applicant's when the application it hangs off is that same year's; anything else (a member
 * mid-renewal, a roster-only person) shows under Everyone alone. Active wins over applicant:
 * someone activated this year stands as a supporter now, whatever they applied through. */
const WHO_ACTIVE = `EXISTS (SELECT 1 FROM supporter_years sy WHERE sy.person_id = r.person_id AND sy.program_year = r.program_year AND sy.annual_status = 'Active')`;
const WHO_APPLICANT = `EXISTS (SELECT 1 FROM applicants a2 WHERE a2.id = r.applicant_id AND a2.program_year = r.program_year)`;
const WHO_FILTERS = {
  actives: ` AND ${WHO_ACTIVE}`,
  applicants: ` AND NOT ${WHO_ACTIVE} AND ${WHO_APPLICANT}`,
};
const groupOf = (r) => (r.is_active ? "actives" : r.is_applicant ? "applicants" : "other");

/* Responses to one form, newest first, with the columns of the form as it is now. */
export async function responsesFor(db, key, { year = null, limit = 500, includeTest = false, who = "everyone" } = {}) {
  if (!FORM_SPECS[key]) throw new SpillError("not_found", "unknown form", { status: 404 });
  const label = year || (await currentYear(db)).label;
  const whoFilter = WHO_FILTERS[who] || "";
  const rows = (await db.query(
    `SELECT r.id, r.response_ref, r.forms_version, r.email, r.answers, r.submitted_at, r.is_test, r.applicant_id, r.person_id,
            COALESCE(a.name, p.preferred_name, p.name, '') AS name, a.ref AS applicant_ref,
            ${WHO_ACTIVE} AS is_active, ${WHO_APPLICANT} AS is_applicant
       FROM form_responses r LEFT JOIN applicants a ON a.id = r.applicant_id LEFT JOIN people p ON p.id = r.person_id
      WHERE r.form_key = $1 AND r.program_year = $2 AND ($3 OR NOT r.is_test)${whoFilter}
      ORDER BY r.submitted_at DESC LIMIT $4`, [key, label, !!includeTest, Math.min(2000, limit)])).rows;
  for (const r of rows) r.group = groupOf(r);
  // The rows are capped for the page; the total is the count the page states ("sent this program
  // year"), which the capped length used to stand in for once a form passed the cap.
  const total = Number((await db.query(
    `SELECT COUNT(*)::int AS n FROM form_responses r WHERE r.form_key = $1 AND r.program_year = $2 AND ($3 OR NOT r.is_test)${whoFilter}`,
    [key, label, !!includeTest])).rows[0].n);
  const { data } = await formsContent(db);
  // Each row carries the definition it was answered on (WF-34): rendering every row through
  // today's definition made answers to removed or reworded questions silently disappear from
  // the list's export while the single-response view still showed them.
  const byVersion = new Map();
  for (const r of rows) {
    if (!byVersion.has(r.forms_version)) byVersion.set(r.forms_version, await formAt(db, key, r.forms_version));
    r.def = byVersion.get(r.forms_version);
  }
  return { key, year: label, def: effectiveForm(key, data), rows, total };
}

export async function responseById(db, id) {
  const r = (await db.query(
    `SELECT r.*, COALESCE(a.name, p.preferred_name, p.name, '') AS name, a.ref AS applicant_ref,
            ${WHO_ACTIVE} AS is_active, ${WHO_APPLICANT} AS is_applicant
       FROM form_responses r LEFT JOIN applicants a ON a.id = r.applicant_id LEFT JOIN people p ON p.id = r.person_id WHERE r.id = $1`, [id])).rows[0];
  if (!r) throw new SpillError("not_found", "response not found", { status: 404 });
  r.group = groupOf(r);
  const def = await formAt(db, r.form_key, r.forms_version);
  const fileIds = allQuestions(def).filter((q) => q.type === "file" && r.answers[q.id]).map((q) => r.answers[q.id]);
  /* A file sent with this response stays part of its record even when the form no longer asks its
   * question — the signed agreement upload, retired when the Agreement became a form of its own.
   * The response was answered on the definition of its day; its files stay visible on it. */
  const attached = (await db.query(`SELECT id FROM form_files WHERE response_id = $1`, [r.id])).rows.map((x) => x.id);
  for (const fid of attached) if (!fileIds.includes(fid) && Object.values(r.answers || {}).includes(fid)) fileIds.push(fid);
  const files = fileIds.length ? (await db.query(`SELECT id, name, mime, size, drive_url AS "driveUrl", checked_at, checked_by FROM form_files WHERE id = ANY($1)`, [fileIds])).rows : [];
  return { response: r, def, files };
}

/* Headings and labels, compared the way people reword them: case, punctuation and spacing
 * aside; the looser form also sets "&" and "and" aside — the workbook's topics say "Grief
 * and Loss" where the form's rows say "Grief & Loss", and both mean the same row. The same
 * pair the workbook filer and the form upload carry (applicants.mjs, form-upload.mjs). */
const normHeading = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
const looseHeading = (s) => normHeading(s).replace(/ and /g, " ");

/* The option a cell means, when the form's wording for it has drifted a little. */
function displayOption(q, value) {
  const opts = q.options || [];
  return opts.find((o) => o === value)
    || opts.find((o) => o.toLowerCase() === value.toLowerCase())
    || opts.find((o) => normHeading(o) === normHeading(value))
    || null;
}

/* A filed response's answers as the pop-up shows them. The workbook filer keeps any cell
 * no question took under a `workbook:<heading>` key, so the answer is preserved in the
 * stored response but no screen ever shows it: the form reads as sent with nothing under
 * it, while matching counts it as filed (the Mira case, 3 December 2026). Fold those cells
 * back onto the form's questions here — headings matched the filer's way, "&" and "and"
 * aside — filling only what the filed answers leave empty. A cell whose value is none of
 * the question's options shows in its own words rather than not at all. The stored
 * response is never changed; this shapes only what personForms hands the pop-up. */
function displayAnswers(def, answers) {
  if (!def || !answers || typeof answers !== "object" || Array.isArray(answers)) return answers;
  const cells = [];
  for (const [k, v] of Object.entries(answers)) {
    if (!k.startsWith("workbook:")) continue;
    const value = String(v == null ? "" : v).trim();
    if (value) { const heading = k.slice("workbook:".length); cells.push({ heading, norm: normHeading(heading), loose: looseHeading(heading), value, used: false }); }
  }
  if (!cells.length) return answers;
  const findCell = (label) => {
    const want = normHeading(label);
    if (!want) return null;
    const loose = looseHeading(label);
    return cells.find((c) => !c.used && c.norm === want)
      || cells.find((c) => !c.used && want.length >= 8 && c.norm.includes(want))
      || cells.find((c) => !c.used && c.norm.length >= 8 && want.includes(c.norm))
      || cells.find((c) => !c.used && c.loose === loose)
      || cells.find((c) => !c.used && loose.length >= 8 && c.loose.includes(loose))
      || cells.find((c) => !c.used && c.loose.length >= 8 && loose.includes(c.loose))
      || null;
  };
  const out = { ...answers };
  for (const q of allQuestions(def)) {
    if (q.type === "file" || q.type === "session") continue;
    if (q.type === "matrix") {
      const cur = out[q.id] && typeof out[q.id] === "object" && !Array.isArray(out[q.id]) ? out[q.id] : {};
      const ans = { ...cur };
      let added = false;
      for (const r of q.rows || []) {
        if (ans[r.id]) continue;
        const c = findCell(r.label);
        if (!c) continue;
        ans[r.id] = displayOption(q, c.value) || c.value;
        c.used = true; added = true;
      }
      if (added) out[q.id] = ans;
      continue;
    }
    if (out[q.id] !== undefined && out[q.id] !== null && out[q.id] !== "") continue;
    const c = findCell(q.label);
    if (!c) continue;
    if (q.type === "confirm") {
      if (!/^(no|false)$/i.test(c.value)) { out[q.id] = true; c.used = true; }
      continue;
    }
    if (q.type === "choice" || q.type === "select") {
      const v = displayOption(q, c.value);
      if (v !== null) { out[q.id] = v; c.used = true; }
      continue;
    }
    if (q.type === "checkboxes") {
      const picked = c.value.split(/[;\n]+/).map((x) => displayOption(q, x.trim())).filter(Boolean);
      if (picked.length) { out[q.id] = [...new Set(picked)]; c.used = true; }
      continue;
    }
    out[q.id] = c.value;
    c.used = true;
  }
  return out;
}

/* One person's two matching forms (Coverage & Comfort, Resource Experience), newest filed
 * response each, for the View Form link on the Offer to Supporters list. Each entry carries
 * the definition the response was answered on, as responseById returns it; a form with no
 * visible response comes back with response null. Test responses stay hidden unless testing
 * is on, the same rule as the Form Answers view. Coverage & Comfort also counts the answers
 * the workbook sync holds as topic comfort (readiness' applyTopicForm): matching counts them
 * as the form on file, so where no response was filed in the portal the pop-up shows those
 * answers, mapped onto the form's rows by topic, rather than calling the form missing. A
 * filed response's answers pass through displayAnswers, so what the workbook filed under
 * its own headings shows against the form's questions too.
 * Each entry also carries the form's current definition (currentDef): the pop-up lists what
 * the form asks now alongside what the response was answered on, so a question or topic the
 * form has gained since the person filed shows as not answered rather than not existing.
 * form also carries its redo state (form-redo.mjs): the request's who and when while a request
 * to fill the form in again stands, null otherwise — the pop-up marks the answers as the
 * previous ones while it stands. */
export async function personForms(db, personId, { includeTest = false } = {}) {
  const { data } = await formsContent(db);
  const out = [];
  for (const key of ["topic_form", "resource_form"]) {
    const currentDef = effectiveForm(key, data);
    const redo = await redoForForm(db, personId, key);
    const row = (await db.query(
      `SELECT r.id FROM form_responses r
        WHERE r.form_key = $1 AND ($3 OR NOT r.is_test)
          AND (r.person_id = $2 OR r.applicant_id IN (SELECT id FROM applicants WHERE person_id = $2))
        ORDER BY r.submitted_at DESC, r.id DESC LIMIT 1`, [key, personId, !!includeTest])).rows[0];
    if (row) {
      const { response, def, files } = await responseById(db, row.id);
      response.answers = displayAnswers(def, response.answers);
      out.push({ key, response, def, files, currentDef, redo });
      continue;
    }
    if (key === "topic_form") {
      const comfort = (await db.query(`SELECT topic_key, response, effective_at FROM topic_comfort WHERE person_id = $1`, [personId])).rows;
      if (comfort.length) {
        const def = await formAt(db, key, 0);
        const byKey = new Map(comfort.map((c) => [c.topic_key, c]));
        /* The same rows in the workbook's words: comfort written from the workbook is keyed
         * by the workbook's label ("Grief and Loss" → grief-and-loss) while the form's rows
         * key by the form's label ("Grief & Loss" → grief-loss), so a strict lookup finds
         * nothing and the pop-up calls the form missing while matching matches on the very
         * same answers (the Mira case, 3 December 2026). The folded map is consulted only
         * where the strict key misses; matching's own keys are never touched. */
        const byFolded = new Map();
        for (const c of comfort) { const f = foldedTopicKey(c.topic_key); if (!byFolded.has(f)) byFolded.set(f, c); }
        const answers = {};
        for (const q of allQuestions(def)) {
          if (q.type !== "matrix") continue;
          const vals = {};
          for (const r of q.rows || []) { const k = topicKey(r.label); const c = byKey.get(k) || byFolded.get(foldedTopicKey(k)); if (c) vals[r.id] = c.response; }
          if (Object.keys(vals).length) answers[q.id] = vals;
        }
        if (Object.keys(answers).length) {
          const at = comfort.reduce((m, c) => (c.effective_at > m ? c.effective_at : m), comfort[0].effective_at);
          out.push({ key, response: { answers, submitted_at: at }, def, files: [], currentDef, redo });
          continue;
        }
      }
    }
    out.push({ key, response: null, def: null, files: [], currentDef, redo });
  }
  return out;
}

/* Which of these people the View Form pop-up has anything to open for, by personForms' own
 * rules: a visible filed response to either matching form (filed as a supporter or under
 * their applicant record), or Coverage & Comfort held as topic comfort on a topic the form
 * asks about. The Offer list's link follows this set, so the link never opens an empty
 * pop-up. */
export async function formsVisible(db, personIds, { includeTest = false } = {}) {
  const out = new Set();
  if (!personIds.length) return out;
  const rows = (await db.query(
    `SELECT COALESCE(r.person_id, a.person_id) AS pid FROM form_responses r LEFT JOIN applicants a ON a.id = r.applicant_id
      WHERE r.form_key IN ('topic_form', 'resource_form') AND ($2 OR NOT r.is_test)
        AND (r.person_id = ANY($1::uuid[]) OR a.person_id = ANY($1::uuid[]))`, [personIds, !!includeTest])).rows;
  for (const r of rows) if (r.pid) out.add(r.pid);
  const missing = personIds.filter((id) => !out.has(id));
  if (missing.length) {
    const def = await formAt(db, "topic_form", 0);
    const keys = new Set();
    const folded = new Set();
    for (const q of allQuestions(def)) if (q.type === "matrix") for (const r of q.rows || []) { const k = topicKey(r.label); keys.add(k); folded.add(foldedTopicKey(k)); }
    if (keys.size) {
      /* The pop-up's fallback reads workbook-keyed comfort through the folded key (see
       * personForms), so the link follows the same rule: a supporter whose comfort is held
       * in the workbook's words has something to open. */
      const comfort = (await db.query(`SELECT DISTINCT person_id, topic_key FROM topic_comfort WHERE person_id = ANY($1::uuid[])`,
        [missing])).rows;
      for (const r of comfort) if (keys.has(r.topic_key) || folded.has(foldedTopicKey(r.topic_key))) out.add(r.person_id);
    }
  }
  return out;
}

/* Every file sent with this form's responses this program year that a reviewer still has to
 * check (WF-19): an upload carrying a requirement — the RRR screenshot — counts for nothing
 * until it is checked, and until now the only place that showed was inside one response at a
 * time. Form Answers is the home of the checking job, so the list lives here: each unchecked
 * file, whose response it rides on, newest response first. A file is checkable only when its
 * question carries a requirement, judged on the definition the response was answered on (as
 * responseById judges it); other uploads are simply files. */
export async function uncheckedFilesFor(db, key, { year = null, includeTest = false } = {}) {
  if (!FORM_SPECS[key]) throw new SpillError("not_found", "unknown form", { status: 404 });
  const label = year || (await currentYear(db)).label;
  const rows = (await db.query(
    `SELECT f.id, f.name, f.question_id, f.drive_url AS "driveUrl", r.id AS response_id, r.forms_version, r.email, r.submitted_at,
            COALESCE(a.name, p.preferred_name, p.name, '') AS person_name
       FROM form_files f JOIN form_responses r ON r.id = f.response_id
       LEFT JOIN applicants a ON a.id = r.applicant_id LEFT JOIN people p ON p.id = r.person_id
      WHERE f.form_key = $1 AND r.program_year = $2 AND f.checked_at IS NULL AND ($3 OR NOT r.is_test)
      ORDER BY r.submitted_at DESC, f.created_at`, [key, label, !!includeTest])).rows;
  const byVersion = new Map();
  const out = [];
  for (const f of rows) {
    if (!byVersion.has(f.forms_version)) byVersion.set(f.forms_version, await formAt(db, key, f.forms_version));
    const q = allQuestions(byVersion.get(f.forms_version)).find((x) => x.id === f.question_id);
    if (!q || !FILE_CHECK_KINDS.includes(q.satisfies)) continue;
    out.push({ id: f.id, fileName: f.name, driveUrl: f.driveUrl || null, kind: q.satisfies, responseId: f.response_id,
      name: f.person_name, email: f.email, submittedAt: f.submitted_at });
  }
  return out;
}

/* A reviewer has seen this uploaded file and marks it checked (WF-19): the file's requirement
 * (RRR / Agreement) records its evidence now — dated from the submission, sourced to this
 * response — and readiness counts it from here. Other file questions carry no requirement and
 * are simply marked. */
export async function markFileChecked(db, actor, { fileId }) {
  const f = (await db.query(`SELECT * FROM form_files WHERE id = $1 FOR UPDATE`, [fileId])).rows[0];
  if (!f || !f.response_id) throw new SpillError("not_found", "file not found", { status: 404 });
  if (f.checked_at) return { checked: true, already: true };
  const resp = (await db.query(`SELECT * FROM form_responses WHERE id = $1`, [f.response_id])).rows[0];
  if (!resp) throw new SpillError("not_found", "response not found", { status: 404 });
  /* A test response is read-only outside Testing Mode. The Form Answers "Include test accounts"
   * option opens one to be read; checking its file stays refused here, at the write itself. */
  if (resp.is_test && !(await testingOn(db))) throw new SpillError("not_found", "file not found", { status: 404 });
  const def = await formAt(db, resp.form_key, resp.forms_version);
  const q = allQuestions(def).find((x) => x.id === f.question_id);
  const kind = q && FILE_CHECK_KINDS.includes(q.satisfies) ? q.satisfies : null;
  await db.query(`UPDATE form_files SET checked_by = $2, checked_at = NOW() WHERE id = $1`, [f.id, actor.personId]);
  if (kind) {
    const owner = resp.person_id
      ? await personOwner(db, resp.person_id)
      : applicantOwner({ id: resp.applicant_id, person_id: resp.person_id, email: resp.email, name: "", is_test: resp.is_test });
    await recordEvidence(db, owner, [{
      sourceEventId: `form:${resp.response_ref}:${kind}`, kind, email: resp.email,
      occurredAt: new Date(resp.submitted_at).toISOString(),
      detail: { form: resp.form_key, response: resp.response_ref, checkedBy: actor.personId },
    }]);
  }
  await audit(db, { actorId: actor.personId, action: "form.file_checked", targetType: "form_file", targetId: f.id, details: { kind } });
  return { checked: true, kind, applicantId: resp.applicant_id || null };
}

/* A correction to a sent form's answers (the owner, 11 October 2026: "the ability to be able to manually edit or
 * override anything, in case somebody spelled their name wrong on their own application"). Written answers only
 * (short and long); what was first sent stays in original_answers, and who changed it and when is recorded.
 * Emails no one. `changes` is { question id: new text }. */
export async function editResponse(db, actor, id, changes) {
  const r = (await db.query(`SELECT * FROM form_responses WHERE id = $1 FOR UPDATE`, [id])).rows[0];
  if (!r) throw new SpillError("not_found", "response not found", { status: 404 });
  const def = await formAt(db, r.form_key, r.forms_version);
  const qs = new Map(allQuestions(def).map((q) => [q.id, q]));
  const next = { ...r.answers };
  const changed = [];
  const errors = [];
  for (const [qid, raw] of Object.entries(changes && typeof changes === "object" ? changes : {})) {
    const q = qs.get(qid);
    if (!q || !["short", "long"].includes(q.type)) throw new SpillError("request.invalid", "only written answers can be corrected");
    const max = q.max || (q.type === "short" ? 200 : 3000);
    let v = String(raw ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim();
    if (q.type === "short") v = v.replace(/\s+/g, " ");
    if (q.format === "email") v = v.toLowerCase();
    if (v.length > max) { errors.push({ question: qid, code: "form.too_long" }); continue; }
    if (!v && q.required) { errors.push({ question: qid, code: "form.required" }); continue; }
    if (v && q.format === "email" && !EMAIL_RE.test(v)) { errors.push({ question: qid, code: "email.invalid" }); continue; }
    if (String(r.answers[qid] ?? "") === v) continue;
    if (v) next[qid] = v; else delete next[qid];
    changed.push(qid);
  }
  if (errors.length) throw new SpillError("form.invalid", "some answers need attention", { extra: { errors: withLabels(def, errors) } });
  if (!changed.length) return { changed };
  await db.query(`UPDATE form_responses SET original_answers = COALESCE(original_answers, answers), answers = $2, edited_at = NOW(), edited_by = $3 WHERE id = $1`,
    [r.id, JSON.stringify(next), actor.personId]);
  await audit(db, { actorId: actor.personId, action: "form.answers_corrected", targetType: "form_response", targetId: r.response_ref, details: { form: r.form_key, questions: changed } });
  if (r.applicant_id) await db.query(`INSERT INTO applicant_events (applicant_id, kind, actor_id, details) VALUES ($1, 'answers_corrected', $2, $3)`,
    [r.applicant_id, actor.personId, JSON.stringify({ form: r.form_key, questions: changed })]);
  // A corrected name, pronouns or phone on the application is the applicant's own too (applicants.mjs › editApplicant
  // does the same the other way round). The address stays: it is how they sign in.
  if (r.form_key === "application" && r.applicant_id) {
    const set = {};
    for (const bind of ["name", "pronouns", "phone"]) {
      const q = allQuestions(def).find((x) => x.bind === bind);
      if (q && changed.includes(q.id)) set[bind] = next[q.id] || "";
    }
    if (set.name === "") delete set.name;
    const cols = Object.keys(set);
    if (cols.length) {
      const a = (await db.query(`UPDATE applicants SET ${cols.map((k, i) => `${k} = $${i + 2}`).join(", ")}, updated_at = NOW() WHERE id = $1 RETURNING id, is_test`,
        [r.applicant_id, ...cols.map((k) => set[k])])).rows[0];
      if (a && !a.is_test) await syncTouch(db, "applicant_report", a.id);
    }
  }
  if (!r.is_test && FORM_KEYS.includes(r.form_key)) await syncTouch(db, `form_${r.form_key}`, r.id);
  return { changed };
}

export async function fileById(db, id) {
  if (!/^[0-9a-f-]{36}$/.test(String(id || ""))) throw new SpillError("not_found", "file not found", { status: 404 });
  const f = (await db.query(`SELECT id, name, mime, size, bytes, response_id FROM form_files WHERE id = $1 AND response_id IS NOT NULL`, [id])).rows[0];
  if (!f) throw new SpillError("not_found", "file not found", { status: 404 });
  return f;
}

/* ---------------- copies in the Badger Supports Google Drive ----------------
 * Workbook Sync asks for the uploads on submitted forms that are not in Drive yet (files.pending),
 * files each one under program year › form › person, and reports back (files.ack). A few at a time:
 * the bytes travel in the reply, which has to stay under the platform's response limit. Test uploads
 * are never offered; one that has failed DRIVE_TRIES times waits until Operations offers it again. */
export const DRIVE_TRIES = 5;
const DRIVE_REPLY_BYTES = 3.5 * 1024 * 1024;   // raw bytes per reply; base64 makes it about 4.7 MB
const DRIVE_URL = /^https:\/\/(drive|docs)\.google\.com\/[^\s<>"]{1,300}$/;
const driveName = (v, max = 120) => String(v || "").replace(/[\u0000-\u001f\/\\<>:"|?*]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export async function driveWaiting(db, { limit = 5 } = {}) {
  const max = Math.max(1, Math.min(10, Number(limit) || 5));
  const rows = (await db.query(
    `SELECT f.id, f.name, f.mime, f.size, f.sha256, f.bytes, f.question_id, r.form_key, r.forms_version, r.program_year, r.response_ref, r.submitted_at,
            a.ref AS applicant_ref, COALESCE(a.name, p.preferred_name, p.name, '') AS owner_name, s.ssid
       FROM form_files f JOIN form_responses r ON r.id = f.response_id
       LEFT JOIN applicants a ON a.id = COALESCE(f.applicant_id, r.applicant_id)
       LEFT JOIN people p ON p.id = COALESCE(f.person_id, r.person_id)
       LEFT JOIN supporters s ON s.person_id = p.id
      WHERE f.drive_copied_at IS NULL AND NOT f.is_test AND f.drive_attempts < $1
      ORDER BY f.created_at LIMIT $2`, [DRIVE_TRIES, max + 1])).rows;
  const files = [];
  let bytes = 0;
  for (const f of rows.slice(0, max)) {
    if (files.length && bytes + f.size > DRIVE_REPLY_BYTES) break;
    bytes += f.size;
    const def = await formAt(db, f.form_key, f.forms_version);
    const q = allQuestions(def).find((x) => x.id === f.question_id);
    const who = driveName(`${f.owner_name || "Unnamed"} (${f.applicant_ref || f.ssid || f.response_ref})`);
    const dot = f.name.lastIndexOf(".");
    const [base, ext] = dot > 0 ? [f.name.slice(0, dot), f.name.slice(dot)] : [f.name, ""];
    files.push({
      id: f.id, mime: f.mime, size: f.size, sha256: f.sha256, bytes: Buffer.from(f.bytes).toString("base64"),
      folder: [driveName(f.program_year), driveName(def.title || f.form_key), who],
      fileName: `${driveName(base, 100) || "upload"} · ${f.id.slice(0, 8)}${driveName(ext, 10)}`,
      question: driveName(q ? q.label.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") : f.question_id, 200),
      response: f.response_ref, submittedAt: f.submitted_at,
    });
  }
  return { files, more: rows.length > files.length };
}

/* What Workbook Sync did with each: { id, driveFileId, url } or { id, error }. Anything else is ignored. */
export async function driveCopied(db, results) {
  let copied = 0, failed = 0;
  for (const r of (Array.isArray(results) ? results : []).slice(0, 20)) {
    const id = String((r && r.id) || "");
    if (!/^[0-9a-f-]{36}$/.test(id)) continue;
    if (r.driveFileId && /^[A-Za-z0-9_-]{10,200}$/.test(String(r.driveFileId)) && DRIVE_URL.test(String(r.url || ""))) {
      const u = await db.query(`UPDATE form_files SET drive_file_id = $2, drive_url = $3, drive_copied_at = NOW(), drive_error = ''
                                 WHERE id = $1 AND NOT is_test RETURNING id`, [id, String(r.driveFileId), String(r.url)]);
      copied += u.rows.length;
    } else {
      const why = String(r.error || "no Drive file was reported").replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[address]").slice(0, 300);
      const u = await db.query(`UPDATE form_files SET drive_attempts = drive_attempts + 1, drive_error = $2
                                 WHERE id = $1 AND drive_copied_at IS NULL RETURNING id`, [id, why]);
      failed += u.rows.length;
    }
  }
  return { copied, failed };
}

/* For Health: how many wait, and how many have stopped after DRIVE_TRIES failures. */
export async function driveBacklog(db) {
  const r = (await db.query(
    `SELECT COUNT(*) FILTER (WHERE drive_attempts < $1)::int AS waiting, COUNT(*) FILTER (WHERE drive_attempts >= $1)::int AS stuck
       FROM form_files WHERE drive_copied_at IS NULL AND response_id IS NOT NULL AND NOT is_test`, [DRIVE_TRIES])).rows[0];
  return { waiting: r.waiting, stuck: r.stuck };
}

/* Operations › Health › "Try the stuck uploads again". */
export async function driveRetry(db) {
  const r = await db.query(`UPDATE form_files SET drive_attempts = 0 WHERE drive_copied_at IS NULL AND drive_attempts >= $1 AND NOT is_test RETURNING id`, [DRIVE_TRIES]);
  return { retried: r.rows.length };
}

/* Training session id → "name · when · where", from what each applicant chose (the intranet's list
 * moves on; an applicant's row keeps the session as it was). */
export async function sessionNames(db) {
  const rows = (await db.query(`SELECT DISTINCT ON (training_event_id) training_event_id, training_event FROM applicants
                                 WHERE training_event_id IS NOT NULL ORDER BY training_event_id, updated_at DESC`)).rows;
  return Object.fromEntries(rows.map((r) => [r.training_event_id, sessionText(r.training_event)]));
}

/* A spreadsheet-ready table: fixed columns, then one per question (a grid: one per row). */
export function csvOf(header, rows) {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");   // csvCell: never a formula in a spreadsheet
}

export async function formCsv(db, key, { year = null } = {}) {
  const { rows, year: label } = await responsesFor(db, key, { year, limit: 2000 });
  // The column set is the union over the versions the rows were answered on (WF-34), each cell
  // read through its own row's definition: a question an editor later removed keeps its column
  // and its answers here, exactly as the single-response view shows them.
  const colsById = new Map();
  const rowCols = rows.map((r) => {
    const cols = answerColumns(r.def);
    for (const c of cols) if (!colsById.has(c.id)) colsById.set(c.id, c);
    return new Map(cols.map((c) => [c.id, c]));
  });
  const cols = [...colsById.values()];
  const fileIds = rows.flatMap((r, i) => [...rowCols[i].values()].filter((c) => c.q.type === "file" && r.answers[c.q.id]).map((c) => r.answers[c.q.id]));
  const names = fileIds.length ? Object.fromEntries((await db.query(`SELECT id, name FROM form_files WHERE id = ANY($1)`, [fileIds])).rows.map((f) => [f.id, f.name])) : {};
  const sessions = await sessionNames(db);
  const header = ["Response ID", "Submitted At", "Name", "Email", ...cols.map((c) => c.label)];
  const body = rows.map((r, i) => [r.response_ref, new Date(r.submitted_at).toISOString(), r.name, r.email,
    ...cols.map((c) => { const own = rowCols[i].get(c.id); return own ? cellText(own, r.answers, { sessionLabel: (id) => sessions[id] || id, fileLabel: (id) => names[id] || "file" }) : ""; })]);
  return { filename: `${key}-${label}.csv`, csv: csvOf(header, body) };
}

export { answerText };
