/* Readiness: dated onboarding evidence → per-year requirements → practice stage.
 *
 * Evidence arrives as events from the workbooks (forms, Training Check-In) and from SPILL itself
 * (practice approval). Each event is applied once (unique source id). An event counts toward the
 * program year whose start is at or before it happened, so last year's form never satisfies this
 * year's renewal. Nothing here activates anyone: activation is Membership's recorded decision.
 * A roster upload records SPILL's own events for a supporter it grandfathers (one who already has an
 * SSID): every requirement met, practice included, marked { grandfathered: true } (roster.mjs).
 */

import { getSetting, currentYear } from "../settings.mjs";
import { personByEmail } from "../people.mjs";
import { syncTouch } from "../outbox.mjs";

export const KINDS = ["application", "training_attendance", "agreement", "rrr", "topic_form", "resource_form", "onboarding_form", "practice_approved"];
export const REQUIREMENT_KINDS = ["training", "rrr", "agreement", "topic_form", "resource_form", "onboarding_form", "practice"];
export const KIND_FOR_REQ = { training: "training_attendance", rrr: "rrr", agreement: "agreement", topic_form: "topic_form",
  resource_form: "resource_form", onboarding_form: "onboarding_form", practice: "practice_approved" };

export const topicKey = (label) => String(label || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

/* A topic key with the word "and" set aside, for comparing the two vocabularies the comfort
 * answers travel in: the workbook's labels ("Grief and Loss" → grief-and-loss, the keys
 * applyTopicForm writes and matching reads) and the form's own labels ("Grief & Loss" →
 * grief-loss). The workbook filer already compares headings this way (its looseHeading);
 * this is the same folding in key space. Read-side only — topicKey itself, and every key
 * written or matched on, is unchanged. */
export const foldedTopicKey = (key) => String(key || "").split("-").filter((t) => t !== "and").join("-");

/* The level a cell names, read loosely (casing and extra words aside). A cell that names none
 * of the three levels is not an answer: null, and applyTopicForm files no row for it, so the
 * topic reads as not answered rather than as a "Not Comfortable" the person never gave — the
 * same reading the workbook form filer (applicants.mjs) and the form-answers upload
 * (form-upload.mjs) already give these cells. The event itself is kept whole either way, so
 * the raw wording stays on record and the answer can be re-applied if the wording is later
 * understood. */
function canonicalComfort(v) {
  const t = String(v || "").toLowerCase();
  if (t.includes("very comfortable")) return "Very Comfortable";
  if (t.includes("somewhat comfortable")) return "Somewhat Comfortable";
  if (t.includes("not comfortable")) return "Not Comfortable";
  return null;
}

export async function ingestEvents(db, events, { source = "workbook" } = {}) {
  const results = [];
  for (const ev of events || []) {
    const sid = String(ev.sourceEventId || "").slice(0, 300);
    const kind = String(ev.kind || "");
    const email = String(ev.email || "").trim().toLowerCase();
    const at = new Date(ev.occurredAt);
    if (!sid || !KINDS.includes(kind) || kind === "practice_approved" || !/^[^\s@]+@[^\s@]+$/.test(email) || Number.isNaN(at.getTime())) {
      results.push({ sourceEventId: sid, status: "rejected", reason: "invalid event" });
      continue;
    }
    const person = await personByEmail(db, email);
    // One tick, once. The workbook can send the same Training Check-In twice under two times a few seconds apart (the
    // tick itself, then the sheet scan reading a "Checked In At" stamped a moment later: two rows for every check-in in
    // Training on Record, 21 October 2026). A tick for the same address within ten minutes of one already held, with
    // nothing taken back in between, is that same tick. Taking it back and ticking it again still counts.
    const r = await db.query(
      `INSERT INTO readiness_events (source_event_id, person_id, email, kind, value, occurred_at, detail, source, applied_at)
       SELECT $1::text, $2::uuid, $3::text, $4::text, $5::boolean, $6::timestamptz, $7::jsonb, $8::text, CASE WHEN $2::uuid IS NULL THEN NULL ELSE NOW() END
        WHERE NOT ($9::boolean AND EXISTS (
          SELECT 1 FROM readiness_events d
           WHERE d.kind = $4 AND d.source = 'workbook' AND lower(d.email) = $3 AND d.value = $5
             AND d.occurred_at BETWEEN $6::timestamptz - interval '10 minutes' AND $6::timestamptz + interval '10 minutes'
             AND NOT EXISTS (SELECT 1 FROM readiness_events o WHERE o.kind = $4 AND lower(o.email) = $3 AND o.value <> $5
                              AND o.occurred_at BETWEEN LEAST(d.occurred_at, $6::timestamptz) AND GREATEST(d.occurred_at, $6::timestamptz))))
       ON CONFLICT (source_event_id) DO NOTHING RETURNING id`,
      [sid, person ? person.id : null, email, kind, ev.value !== false, at, JSON.stringify(ev.detail || {}), source,
        source === "workbook" && kind === "training_attendance"]);
    if (!r.rows.length) { results.push({ sourceEventId: sid, status: "duplicate" }); continue; }
    if (!person) { results.push({ sourceEventId: sid, status: "held_unlinked" }); continue; }
    if (kind === "topic_form") await applyTopicForm(db, person.id, sid, at, ev.detail || {});
    await syncTouch(db, "supporter_report", person.id);
    await syncTouch(db, "membership_report", person.id);
    results.push({ sourceEventId: sid, status: "applied" });
  }
  return results;
}

async function applyTopicForm(db, personId, sid, at, detail) {
  const scores = (await getSetting(db, "topics.comfort_scores", null)) || { "Very Comfortable": 2, "Somewhat Comfortable": 1, "Not Comfortable": 0 };
  for (const [label, answer] of Object.entries(detail.topics || {})) {
    const key = topicKey(label);
    if (!key) continue;
    await db.query(`INSERT INTO topics (key, label) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING`, [key, String(label).slice(0, 120)]);
    const response = canonicalComfort(answer);
    if (response === null) continue;
    await db.query(
      `INSERT INTO topic_comfort (person_id, topic_key, score, response, effective_at, source_event_id) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (person_id, topic_key) DO UPDATE SET score = EXCLUDED.score, response = EXCLUDED.response,
         effective_at = EXCLUDED.effective_at, source_event_id = EXCLUDED.source_event_id
       WHERE topic_comfort.effective_at <= EXCLUDED.effective_at`,
      [personId, key, Number(scores[response] ?? 0), response, at, sid]);
  }
}

/* Re-apply linked events (after held events are linked to a newly synced person). */
export async function applyPersonEvents(db, personId) {
  const rows = (await db.query(`SELECT * FROM readiness_events WHERE person_id = $1 AND kind = 'topic_form' ORDER BY occurred_at`, [personId])).rows;
  for (const ev of rows) await applyTopicForm(db, personId, ev.source_event_id, ev.occurred_at, ev.detail || {});
  await db.query(`UPDATE readiness_events SET applied_at = COALESCE(applied_at, NOW()) WHERE person_id = $1`, [personId]);
}

async function yearWindow(db, label) {
  const y = (await db.query(`SELECT label, starts_at FROM program_years WHERE label = $1`, [label])).rows[0];
  if (!y) return null;
  const next = (await db.query(`SELECT starts_at FROM program_years WHERE starts_at > $1 ORDER BY starts_at LIMIT 1`, [y.starts_at])).rows[0];
  return { label: y.label, start: y.starts_at, end: next ? next.starts_at : null };
}

/* Evidence and requirements for one person and program year (default: current). */
export async function readinessFor(db, personId, yearLabel = null) {
  const label = yearLabel || (await currentYear(db)).label;
  const win = await yearWindow(db, label);
  const supporter = (await db.query(`SELECT * FROM supporters WHERE person_id = $1`, [personId])).rows[0] || null;
  const yr = (await db.query(`SELECT * FROM supporter_years WHERE person_id = $1 AND program_year = $2`, [personId, label])).rows[0] || null;
  const returning = !!supporter && new Date(supporter.activated_at) < new Date(win.start);
  const reqs = (await getSetting(db, returning ? "membership.returning_requirements" : "membership.new_requirements", {})) || {};
  const events = (await db.query(
    `SELECT DISTINCT ON (kind) kind, value, occurred_at FROM readiness_events
      WHERE person_id = $1 AND occurred_at >= $2 AND ($3::timestamptz IS NULL OR occurred_at < $3)
      ORDER BY kind, occurred_at DESC`, [personId, win.start, win.end])).rows;
  const practice = (await db.query(
    `SELECT approved_at FROM practice_attempts WHERE person_id = $1 AND status = 'approved' AND approved_at >= $2 AND ($3::timestamptz IS NULL OR approved_at < $3)
      ORDER BY approved_at DESC LIMIT 1`, [personId, win.start, win.end])).rows[0];
  return readinessFrom({ label, win, supporter, yr, reqs, latest: Object.fromEntries(events.map((e) => [e.kind, e])), practice: practice || null });
}

/* What readinessFor() makes of the rows it read; stagesFor() reads the same rows for many people at once. */
function readinessFrom({ label, win, supporter, yr, reqs: settingReqs, latest, practice }) {
  const returning = !!supporter && new Date(supporter.activated_at) < new Date(win.start);
  const reqs = (yr && yr.requirements && Object.keys(yr.requirements).length) ? yr.requirements : settingReqs;
  const out = {};
  for (const req of REQUIREMENT_KINDS) {
    const required = reqs[req] !== false && reqs[req] !== undefined ? !!reqs[req] : false;
    let done = false, at = null;
    if (req === "practice") {
      // An approved practice SPILL, or an approval SPILL recorded itself (a supporter a roster grandfathered).
      const e = latest.practice_approved;
      const recorded = !!(e && e.value);
      done = !!practice || recorded;
      at = practice ? practice.approved_at : recorded ? e.occurred_at : null;
    } else { const e = latest[KIND_FOR_REQ[req]]; done = !!(e && e.value); at = e && e.value ? e.occurred_at : null; }
    out[req] = { required, done, at };
  }
  const missing = REQUIREMENT_KINDS.filter((r) => out[r].required && !out[r].done);
  const missingBeforePractice = missing.filter((r) => r !== "practice");
  return {
    year: label, participation: returning ? "Returning" : "New", requirements: out, missing,
    readyForPractice: missingBeforePractice.length === 0,
    readyForActivation: missing.length === 0,
    annualStatus: yr ? yr.annual_status : (returning ? "Renewal Required" : "Onboarding"),
    availability: yr ? yr.availability : "Unavailable",
    activatedAt: yr ? yr.activated_at : null,
    ssid: supporter ? supporter.ssid : null,
  };
}

/* Which requirements already have evidence this program year, for many people at once: person id →
 * Set of requirement names (REQUIREMENT_KINDS), read the way readinessFor() reads them. */
export async function requirementsDone(db, personIds, label) {
  const out = new Map(personIds.map((id) => [id, new Set()]));
  const win = personIds.length ? await yearWindow(db, label) : null;
  if (!win) return out;
  const reqFor = Object.fromEntries(Object.entries(KIND_FOR_REQ).map(([req, kind]) => [kind, req]));
  const events = (await db.query(
    `SELECT DISTINCT ON (person_id, kind) person_id, kind, value FROM readiness_events
      WHERE person_id = ANY($1) AND occurred_at >= $2 AND ($3::timestamptz IS NULL OR occurred_at < $3)
      ORDER BY person_id, kind, occurred_at DESC`, [personIds, win.start, win.end])).rows;
  for (const e of events) if (e.value && reqFor[e.kind]) out.get(e.person_id).add(reqFor[e.kind]);
  const practiced = (await db.query(
    `SELECT DISTINCT person_id FROM practice_attempts WHERE person_id = ANY($1) AND status = 'approved'
        AND approved_at >= $2 AND ($3::timestamptz IS NULL OR approved_at < $3)`, [personIds, win.start, win.end])).rows;
  for (const p of practiced) out.get(p.person_id).add("practice");
  return out;
}

/* Whether one filed Resource Experience response carries any answer at all. Every way a
 * response is written stores its answers under the question ids of the definition in force
 * when it was written — a portal submission is rebuilt from the definition by validateAnswers,
 * the workbook and spreadsheet imports map cells onto it, a staff correction touches only its
 * keys — and the one exception proves the rule: the workbook import also files a response for
 * every workbook row it is sent, whether or not any cell matched a question, and the cells
 * that matched nothing are kept under `workbook:<heading>` spillover keys. So a response whose
 * keys are all spillover — or which has no keys — holds no answer, and counts as not filed
 * everywhere matching reads form state (the Mira case, 3 December 2026: her Resource
 * Experience read as filed on a response with no readable answers). A response answered on
 * an older definition of the form keeps counting: its question ids are not in today's
 * definition, but they were answers when they were filed. */
export function resourceResponseHasAnswers(answers) {
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) return false;
  return Object.keys(answers).some((k) => !k.startsWith("workbook:"));
}

/* Which of these people have Resource Experience on file, in matching's sense: a filed
 * response — their own, or one filed under their applicant record, the linkage matching has
 * always used — that carries at least one answer (resourceResponseHasAnswers). A person whose
 * responses are all spillover-only is absent from the set: for matching, that form is not
 * filed. */
export async function resourceFiled(db, personIds) {
  const out = new Set();
  const ids = [...new Set(personIds || [])].filter(Boolean);
  if (!ids.length) return out;
  const rows = (await db.query(
    `SELECT COALESCE(fr.person_id, a.person_id) AS pid, fr.answers
       FROM form_responses fr LEFT JOIN applicants a ON a.id = fr.applicant_id
      WHERE fr.form_key = 'resource_form'
        AND (fr.person_id = ANY($1::uuid[]) OR a.person_id = ANY($1::uuid[]))`, [ids])).rows;
  for (const r of rows) {
    if (r.pid && resourceResponseHasAnswers(r.answers)) out.add(r.pid);
  }
  return out;
}

/* What matching can read for one person, apart from any checklist tick: Coverage & Comfort
 * information is the topic_comfort rows — written only when a Coverage & Comfort form's answers
 * are ingested (a portal submission, or the workbook's rows sent the same way) — and Resource
 * Experience information is a filed form response that carries an answer (resourceFiled: the
 * workbook import files the workbook's own row as a response on the person, and a response
 * whose cells matched no question carries none). A tick alone carries no answers: a roster
 * grandfather row, or a workbook row received as evidence only, leaves both empty. A form
 * under a redo request (form-redo.mjs) reads as missing here until the supporter refills it —
 * the same read assignments.mjs's gate makes inline. */
export async function matchingFormsState(db, personId) {
  const redo = new Set((await db.query(
    `SELECT form_key FROM form_redo_requests WHERE person_id = $1 AND cleared_at IS NULL`, [personId])).rows.map((r) => r.form_key));
  const coverage = (await db.query(`SELECT 1 FROM topic_comfort WHERE person_id = $1 LIMIT 1`, [personId])).rows.length > 0 && !redo.has("topic_form");
  const resource = (await resourceFiled(db, [personId])).has(personId) && !redo.has("resource_form");
  const missing = [];
  if (!coverage) missing.push("topic_form");
  if (!resource) missing.push("resource_form");
  return { coverage, resource, missing };
}

/* The single display stage for onboarding and practice (OVERNIGHT-PROMPT §7). */
export async function stageFor(db, personId) {
  const rd = await readinessFor(db, personId);
  const attempt = (await db.query(
    `SELECT status FROM practice_attempts WHERE person_id = $1 AND program_year = $2 ORDER BY created_at DESC LIMIT 1`, [personId, rd.year])).rows[0];
  return stageFrom(rd, attempt || null);
}

function stageFrom(rd, attempt) {
  if (rd.annualStatus === "Active") return { stage: "active", readiness: rd };
  if (rd.requirements.practice.done) return { stage: "awaiting_activation", readiness: rd };
  if (attempt && !["cancelled", "declined", "dispatch_failed", "expired"].includes(attempt.status)) {
    return { stage: attempt.status === "offered" ? "offered" : attempt.status, readiness: rd };
  }
  if (attempt && attempt.status === "declined") return { stage: "declined", readiness: rd };
  if (rd.readyForPractice) return { stage: "ready", readiness: rd };
  return { stage: "onboarding", readiness: rd };
}

/* stageFor() for many people at once (person id → the same answer), for lists such as Applicants: the same
 * rows, read once for everyone instead of once each. */
export async function stagesFor(db, personIds, yearLabel = null) {
  const out = new Map();
  if (!personIds.length) return out;
  const label = yearLabel || (await currentYear(db)).label;
  const win = await yearWindow(db, label);
  const reqsNew = (await getSetting(db, "membership.new_requirements", {})) || {};
  const reqsReturning = (await getSetting(db, "membership.returning_requirements", {})) || {};
  const byPerson = (rows) => new Map(rows.map((r) => [r.person_id, r]));
  const supporters = byPerson((await db.query(`SELECT * FROM supporters WHERE person_id = ANY($1)`, [personIds])).rows);
  const years = byPerson((await db.query(`SELECT * FROM supporter_years WHERE person_id = ANY($1) AND program_year = $2`, [personIds, label])).rows);
  const latest = new Map();
  for (const e of (await db.query(
    `SELECT DISTINCT ON (person_id, kind) person_id, kind, value, occurred_at FROM readiness_events
      WHERE person_id = ANY($1) AND occurred_at >= $2 AND ($3::timestamptz IS NULL OR occurred_at < $3)
      ORDER BY person_id, kind, occurred_at DESC`, [personIds, win.start, win.end])).rows) {
    if (!latest.has(e.person_id)) latest.set(e.person_id, {});
    latest.get(e.person_id)[e.kind] = e;
  }
  const practice = byPerson((await db.query(
    `SELECT DISTINCT ON (person_id) person_id, approved_at FROM practice_attempts
      WHERE person_id = ANY($1) AND status = 'approved' AND approved_at >= $2 AND ($3::timestamptz IS NULL OR approved_at < $3)
      ORDER BY person_id, approved_at DESC`, [personIds, win.start, win.end])).rows);
  const attempts = byPerson((await db.query(
    `SELECT DISTINCT ON (person_id) person_id, status FROM practice_attempts WHERE person_id = ANY($1) AND program_year = $2
      ORDER BY person_id, created_at DESC`, [personIds, label])).rows);
  for (const id of personIds) {
    const supporter = supporters.get(id) || null;
    const returning = !!supporter && new Date(supporter.activated_at) < new Date(win.start);
    const rd = readinessFrom({ label, win, supporter, yr: years.get(id) || null, reqs: returning ? reqsReturning : reqsNew,
      latest: latest.get(id) || {}, practice: practice.get(id) || null });
    out.set(id, stageFrom(rd, attempts.get(id) || null));
  }
  return out;
}
