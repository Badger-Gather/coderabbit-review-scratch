/* MEMBERSHIP — activation, availability and the program year.
 *
 * Activation is Membership's recorded decision. It requires every required piece of current-year
 * evidence (practice approval included) and issues the permanent SSID once, atomically. Only an
 * actual activation triggers the "registered Student Supporter" email. A readiness display, a form
 * checkbox or a practice approval never activates anyone.
 */

import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { newSsid } from "../ids.mjs";
import { enqueue, hooks } from "../mail/queue.mjs";
import { syncTouch } from "../outbox.mjs";
import { getSetting, currentYear } from "../settings.mjs";
import { invalidateSharedState } from "../shared-state.mjs";
import { readinessFor, stagesFor, stageFor, KIND_FOR_REQ, REQUIREMENT_KINDS } from "./readiness.mjs";
import { recordEvidence, personOwner, formsContent } from "./forms.mjs";
import { knownSessions } from "./applicants.mjs";
import { sessionText, effectiveForm, allQuestions, COMFORT_OPTIONS } from "../../../site/shared/forms.mjs";
import { suspensionOf } from "./suspension.mjs";
import { firstName } from "./assignments.mjs";
import { pauseState, setOwnAvailability, openPause } from "./pauses.mjs";
import { strikeState } from "./strikes.mjs";
import { OPEN_STATUSES } from "./cases.mjs";
import { holdsAnyRoleSql } from "../roles.mjs";
import { siteOrigin } from "../testing-flag.mjs";
import { personLastActions } from "../last-action.mjs";
import { queueFormSummaries } from "./form-summary.mjs";

/* This year's application by each person, when they have one (applicants.mjs links it once Connect makes their account or
 * they first sign in). That application's page is their one onboarding page (the owner, 11 October 2026: "it should just
 * be one page to onboard them, look through their forms, and that same page to click the activate button"). */
export async function applicationOf(db, personIds) {
  if (!personIds.length) return new Map();
  const year = (await currentYear(db)).label;
  const rows = (await db.query(
    `SELECT DISTINCT ON (person_id) person_id, id FROM applicants
      WHERE person_id = ANY($1) AND program_year = $2 AND NOT is_test AND status <> 'withdrawn'
      ORDER BY person_id, created_at DESC`, [personIds, year])).rows;
  return new Map(rows.map((r) => [r.person_id, r.id]));
}

/* One person's membership record: their onboarding stage and evidence, years, practice, suspension and application.
 * The practice attempts ride along only for a viewer who holds practice itself ({ practice } — the member
 * actions pass the caller's practice.review): since the owner closed Practice SPILL to the Admin tier
 * (24 November 2026), a person's attempts are practice, and Membership reads the record without them. */
export async function memberView(db, personId, { practice = false } = {}) {
  const p = (await db.query(`SELECT p.id, p.name, p.preferred_name, p.email, p.intranet_active, p.intranet_roles, p.suspended_at IS NOT NULL AS suspended,
    (p.account_kind = 'intranet' AND p.intranet_subject IS NULL) AS waiting, s.ssid, s.activated_at FROM people p LEFT JOIN supporters s ON s.person_id = p.id WHERE p.id = $1`, [personId])).rows[0];
  if (!p) return null;
  const st = await stageFor(db, p.id);
  const years = (await db.query(`SELECT program_year, participation, annual_status, availability, activated_at FROM supporter_years WHERE person_id = $1 ORDER BY program_year`, [p.id])).rows;
  const events = (await db.query(`SELECT kind, value, occurred_at, source FROM readiness_events WHERE person_id = $1 ORDER BY occurred_at DESC LIMIT 100`, [p.id])).rows;
  const attempts = practice ? (await db.query(`SELECT practice_id, status, created_at, approved_at FROM practice_attempts WHERE person_id = $1 ORDER BY created_at DESC`, [p.id])).rows : null;
  return { person: { ...p, isTest: p.account_kind === "fixture" }, stage: st.stage, readiness: st.readiness, years, events, attempts,
    pause: await pauseState(db, p.id),
    strikes: await strikeState(db, p.id),
    suspension: await suspensionOf(db, p.id), applicantId: (await applicationOf(db, [p.id])).get(p.id) || null };
}

/* ---------- corrections and overrides on a membership record ----------
 * The owner, 17 November 2026: "I need an option to amend cases like Josie where she attended a training
 * informally, so there needs to be an override." An application's page carries Correct or Override
 * (applicants.mjs › editApplicant); someone whose onboarding lives only on their membership record — no
 * application this year — had nothing: no control could set a requirement by hand, so activation stayed
 * out of reach however much Membership knew they had done. The same override, then, on the record itself:
 * training attendance at a session SPILL knows (past ones too, or none named), and every activation
 * requirement set Done or Not done by hand — the two the applicant dialog cannot reach included: a
 * practice SPILL, recorded as SPILL's own approval the way a roster grandfather records one, and their
 * Connect account, which is the state activation itself checks (people.intranet_active, in activate
 * below). What is set here is evidence of the same kinds the applicant override records, so the readiness
 * activation reads is the readiness this sets; nothing here is a side flag. Each change is kept with who
 * made it and when (the audit row). It emails no one.
 *
 * Two of the requirements carry content, and a Done with nothing underneath it would leave that
 * content empty: Coverage & Comfort's answers are what matching reads, and Resource Experience is
 * the record of what a supporter knows. The owner, later on 17 November 2026, ruled the defaults an
 * override Done stands behind: Coverage & Comfort — every topic on the form at the middle of the
 * form's own comfort scale ("Default every topic to the middle comfort level"), written below;
 * Resource Experience — "the core resources covered in training", a set nothing in SPILL's own
 * material names (training here is the session, the Canvas course and these forms; the resource
 * catalogue is Connect's export and marks no core set), so no default is written for it rather
 * than invent one. A person's own answers, on either form, are never overwritten or topped up. */
const MEMBER_OVERRIDE_REQS = [...REQUIREMENT_KINDS, "connect"];

/* The Coverage & Comfort defaults an override Done writes (the ruling in the note above): every
 * topic on the form as it stands, at the middle of the form's own scale — COMFORT_OPTIONS' middle,
 * "Somewhat Comfortable" (score 1 of 0–2 in topics.comfort_scores). The answers ride the evidence
 * event's detail.topics, the path a real submission's answers take (forms.mjs › submitForm), so
 * readiness' applyTopicForm files them as the person's topic comfort exactly as it files a form's.
 * Only when the person holds no comfort answers of their own: any topic_comfort row an override
 * did not write (its source event is not an override's) is a real answer, and a real answer is
 * never overwritten or topped up. Null when there is nothing to write. */
async function overrideTopicDefaults(db, personId) {
  const own = (await db.query(
    `SELECT 1 FROM topic_comfort WHERE person_id = $1 AND source_event_id NOT LIKE '%:override:%:topic_form:%' LIMIT 1`, [personId])).rows[0];
  if (own) return null;
  const { data } = await formsContent(db);
  const def = effectiveForm("topic_form", data);
  const middle = COMFORT_OPTIONS[Math.floor(COMFORT_OPTIONS.length / 2)];
  const topics = {};
  for (const q of allQuestions(def).filter((x) => x.type === "matrix"))
    for (const r of q.rows || []) topics[r.label] = middle;
  return Object.keys(topics).length ? topics : null;
}

export async function editMemberRequirements(db, actor, personId, changes = {}, { now = new Date() } = {}) {
  const c = changes && typeof changes === "object" ? changes : {};
  const person = (await db.query(`SELECT * FROM people WHERE id = $1`, [personId])).rows[0];
  if (!person) throw new SpillError("not_found", "person not found", { status: 404 });
  const reqs = c.requirements && typeof c.requirements === "object" ? c.requirements : {};
  for (const k of Object.keys(reqs)) if (!MEMBER_OVERRIDE_REQS.includes(k) || typeof reqs[k] !== "boolean") throw new SpillError("request.invalid", "requirement");
  // The practice requirement is the one override that is itself a practice decision, and practice is the
  // Admin tier's alone (the owner, 24 November 2026): Membership can still set every other requirement
  // by hand, but marking practice done or not done takes someone who holds practice.review.
  if (Object.hasOwn(reqs, "practice") && !(actor && typeof actor.has === "function" && actor.has("practice.review")))
    throw new SpillError("perm.denied", "setting the practice requirement by hand is the Admin tier's", { status: 403 });
  if (c.attendance !== undefined && !["attended", "no_show"].includes(c.attendance)) throw new SpillError("request.invalid", "attendance");
  let session = null;
  if (c.sessionId) {
    session = (await knownSessions(db)).find((x) => x.id === String(c.sessionId)) || null;
    if (!session) throw new SpillError("form.session", "SPILL doesn't know that session");
  }
  const owner = await personOwner(db, personId);
  const stamp = now.getTime();
  const fields = [];
  const evs = [];
  // Attendance is training evidence, as when Membership marks it on an application (editApplicant).
  if (c.attendance !== undefined) {
    evs.push({ sourceEventId: `override:${personId}:training:${stamp}`, kind: "training_attendance", value: c.attendance === "attended",
      email: person.email, occurredAt: now.toISOString(), detail: { session: session ? sessionText(session) : "", override: true } });
    fields.push("attendance");
  }
  for (const [k, v] of Object.entries(reqs)) {
    if (k === "connect") continue;
    if (k === "training" && c.attendance !== undefined) continue;
    if (k === "practice") {
      // SPILL's own recorded approval, written the roster grandfather's way (roster.mjs): the workbook
      // intake (ingestEvents) takes no practice_approved in, so the row is inserted directly. A real
      // approved practice attempt still counts alongside it (readiness.mjs reads both).
      await db.query(
        `INSERT INTO readiness_events (source_event_id, person_id, email, kind, value, occurred_at, detail, source, applied_at)
         VALUES ($1, $2, $3, 'practice_approved', $4, $5, $6, 'spill', NOW())`,
        [`${owner.isTest ? "spill:test:" : "spill:"}override:${personId}:practice:${stamp}`, personId, String(person.email).toLowerCase(), v, now, JSON.stringify({ override: true })]);
    } else if (k === "topic_form" && v) {
      const topics = await overrideTopicDefaults(db, personId);
      evs.push({ sourceEventId: `override:${personId}:${k}:${stamp}`, kind: KIND_FOR_REQ[k], value: v,
        email: person.email, occurredAt: now.toISOString(), detail: { override: true, ...(topics ? { topics } : {}) } });
    } else {
      evs.push({ sourceEventId: `override:${personId}:${k}:${stamp}`, kind: KIND_FOR_REQ[k], value: v,
        email: person.email, occurredAt: now.toISOString(), detail: { override: true } });
    }
    fields.push(`requirement.${k}`);
  }
  if (evs.length) await recordEvidence(db, owner, evs);
  // Taking Coverage & Comfort back takes its override-written defaults with it, so the record
  // returns to empty: the rows an override's own events fed (their source event is an override's)
  // go; a person's own answers, filed under any other source event, stay whatever this says.
  if (reqs.topic_form === false)
    await db.query(`DELETE FROM topic_comfort WHERE person_id = $1 AND source_event_id LIKE '%:override:%:topic_form:%'`, [personId]);
  // Their Connect account is the state activation itself checks: setting it by hand asserts the account
  // is in order, or is not. A later Connect sync mirrors Connect's own state again, as it does today.
  if (reqs.connect !== undefined && reqs.connect !== !!person.intranet_active) {
    await db.query(`UPDATE people SET intranet_active = $2, updated_at = NOW() WHERE id = $1`, [personId, reqs.connect]);
    fields.push("requirement.connect");
  }
  if (!fields.length) return { changed: [] };
  await audit(db, { actorId: actor.personId, action: "member.edit", targetType: "person", targetId: personId, details: { fields } });
  await syncTouch(db, "supporter_report", personId);
  await syncTouch(db, "membership_report", personId);
  // The Connect requirement writes people.intranet_active, which the Directory lists by
  // (shared-state.mjs): empty the note when it changed.
  if (fields.includes("requirement.connect")) await invalidateSharedState();
  return { changed: fields };
}

export async function pipeline(db) {
  const people = (await db.query(
    `SELECT p.id, p.name, p.preferred_name, p.email, p.intranet_active, p.intranet_roles, p.account_kind, p.intranet_subject IS NOT NULL AS linked, s.ssid,
            p.suspended_at IS NOT NULL AS suspended
       FROM people p LEFT JOIN supporters s ON s.person_id = p.id
      WHERE NOT p.removed_from_spill AND p.account_kind IS DISTINCT FROM 'test' AND (s.person_id IS NOT NULL OR EXISTS (SELECT 1 FROM readiness_events e WHERE e.person_id = p.id)
            OR EXISTS (SELECT 1 FROM practice_attempts a WHERE a.person_id = p.id)
            OR EXISTS (SELECT 1 FROM supporter_years y WHERE y.person_id = p.id)
            OR (p.account_kind IS DISTINCT FROM 'master' AND ${holdsAnyRoleSql("p.intranet_roles")}))   -- every SPILL role onboards
      ORDER BY p.name`)).rows;
  // Every stage in one batch of queries (readiness.mjs › stagesFor), not a round of queries a person.
  const stages = await stagesFor(db, people.map((p) => p.id));
  const apps = await applicationOf(db, people.map((p) => p.id));
  const last = await personLastActions(db, people.map((p) => p.id));
  const pauses = (await db.query(
    `SELECT person_id, coordinator_clear FROM supporter_pauses WHERE cleared_at IS NULL AND person_id = ANY($1::uuid[])`,
    [people.map((p) => p.id)])).rows;
  const pausedBy = new Map(pauses.map((r) => [r.person_id, r.coordinator_clear]));
  const out = [];
  for (const p of people) {
    const st = stages.get(p.id);
    // Added from a roster and not yet sent by the intranet: SPILL keeps their record, the intranet gives access.
    const waiting = p.account_kind === "intranet" && !p.linked;
    out.push({ personId: p.id, name: p.preferred_name || p.name, email: p.email, ssid: p.ssid, intranetActive: p.intranet_active, waiting, isTest: p.account_kind === "fixture",
      stage: st.stage, readiness: st.readiness, applicantId: apps.get(p.id) || null, suspended: p.suspended, lastActionAt: last.get(p.id) || null,
      paused: pausedBy.has(p.id), pauseCoordinatorClear: pausedBy.get(p.id) === true });
  }
  return out;
}

export async function activate(db, actor, { personId, commandId = null }) {
  if (commandId) {
    const prior = (await db.query(`SELECT result FROM command_results WHERE command_id = $1`, [commandId])).rows[0];
    if (prior) return { ...prior.result, status: "duplicate" };
  }
  const person = (await db.query(`SELECT * FROM people WHERE id = $1 FOR UPDATE`, [personId])).rows[0];
  if (!person || !person.intranet_active || person.removed_from_spill) throw new SpillError("membership.evidence_incomplete", "intranet account not active");
  const year = await currentYear(db);
  const rd = await readinessFor(db, personId, year.label);
  if (rd.annualStatus === "Active") throw new SpillError("membership.already_active", "already active");
  if (!rd.readyForActivation) throw new SpillError("membership.evidence_incomplete", "evidence incomplete", { extra: { missing: rd.missing } });
  let sup = (await db.query(`SELECT * FROM supporters WHERE person_id = $1 FOR UPDATE`, [personId])).rows[0];
  if (!sup) {
    const ssid = await newSsid(db);
    sup = (await db.query(`INSERT INTO supporters (person_id, ssid, activated_at, activated_by) VALUES ($1,$2,NOW(),$3) RETURNING *`, [personId, ssid, actor.personId])).rows[0];
  }
  const reqKey = rd.participation === "Returning" ? "membership.returning_requirements" : "membership.new_requirements";
  const reqs = (await getSetting(db, reqKey, {})) || {};
  // Available by default (the owner, 21 November 2026): activation turns the year's offers on — the
  // renewal row a year start wrote used to keep whatever it was created with, which was 'Unavailable',
  // so a renewed supporter was Active and still could not be offered a SPILL until someone found the
  // switch. The one exception is a standing pause: an open supporter_pauses row is the record that the
  // offers were turned off on purpose (by the supporter, the automatic decline pause, or a
  // coordinator), and activation never silently undoes it — clearing the pause turns offers back on.
  const paused = !!(await openPause(db, personId));
  await db.query(
    `INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, requirements, activated_at, activated_by)
     VALUES ($1,$2,$3,'Active', CASE WHEN $6 THEN 'Unavailable' ELSE 'Available' END, $4, NOW(), $5)
     ON CONFLICT (person_id, program_year) DO UPDATE SET annual_status = 'Active',
       availability = CASE WHEN $6 THEN supporter_years.availability ELSE 'Available' END,
       activated_at = NOW(), activated_by = $5, updated_at = NOW()`,
    [personId, year.label, rd.participation, JSON.stringify(reqs), actor.personId, paused]);
  await enqueue(db, { kind: "activation_confirmation", dedupeKey: `activation_confirmation:${personId}:${year.label}`,
    recipient: { kind: "person", ref: personId }, createdBy: actor.personId,
    vars: { first_name: firstName(person), ssid: sup.ssid, program_year: year.label, portal_link: `${(await siteOrigin(db))}/portal/` } });
  const result = { status: "executed", ssid: sup.ssid, year: year.label };
  if (commandId) await db.query(`INSERT INTO command_results (command_id, kind, actor_id, result) VALUES ($1,'membership.activate',$2,$3)`, [commandId, actor.personId, JSON.stringify(result)]);
  await audit(db, { actorId: actor.personId, action: "membership.activate", targetType: "person", targetId: personId, details: { ssid: sup.ssid, year: year.label } });
  await syncTouch(db, "supporter_report", personId);
  await syncTouch(db, "membership_report", personId);
  return result;
}

/* The Available switch is pause-aware (pauses.mjs): turning offers off records who set the pause, and turning
 * them back on is refused when a coordinator must clear the pause. */
export async function setAvailability(db, actor, { available }) {
  if (!actor.has("availability.own")) throw new SpillError("perm.denied", "only an active supporter sets availability", { status: 403 });
  const state = await setOwnAvailability(db, actor, { available: !!available });
  return state.availability;
}

/* Start a new program year: append a renewal row for every supporter, keep all history. Blocked
 * while any SPILL is open — the existing conservative gate. A renewal row starts Available by
 * default (the owner, 21 November 2026), like an activation does; the exception is a supporter with
 * a pause standing — their open supporter_pauses row carries into the new year with the row written
 * 'Unavailable', so who set the pause and whether a coordinator must clear it still read correctly
 * against the new year's row, and clearing the pause is what turns their offers back on. */
export async function startYear(db, actor, { label }) {
  if (!/^\d{4}-\d{2}$/.test(String(label || ""))) throw new SpillError("request.invalid", "use the form 2027-28");
  const cur = await currentYear(db);
  if (label <= cur.label) throw new SpillError("request.invalid", "the new year must come after the current one");
  const open = Number((await db.query(`SELECT COUNT(*)::int AS n FROM cases WHERE status = ANY($1) AND NOT is_test`, [OPEN_STATUSES])).rows[0].n);
  if (open) throw new SpillError("membership.year_blocked", "open SPILLs", { extra: { open } });
  await db.query(`UPDATE program_years SET is_current = FALSE WHERE is_current`);
  await db.query(`INSERT INTO program_years (label, starts_at, is_current, started_by) VALUES ($1, NOW(), TRUE, $2)`, [label, actor.personId]);
  const reqs = (await getSetting(db, "membership.returning_requirements", {})) || {};
  const sups = (await db.query(`SELECT person_id FROM supporters WHERE record_status = 'Active'`)).rows;
  const paused = new Set((await db.query(`SELECT person_id FROM supporter_pauses WHERE cleared_at IS NULL`)).rows.map((r) => r.person_id));
  for (const s of sups) {
    await db.query(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, requirements)
                    VALUES ($1,$2,'Returning','Renewal Required',$4,$3) ON CONFLICT DO NOTHING`,
      [s.person_id, label, JSON.stringify(reqs), paused.has(s.person_id) ? "Unavailable" : "Available"]);
    await syncTouch(db, "supporter_report", s.person_id);
    await syncTouch(db, "membership_report", s.person_id);
  }
  await queueFormSummaries(db);
  await audit(db, { actorId: actor.personId, action: "membership.start_year", targetType: "program_year", targetId: label, details: { supporters: sups.length } });
  return { year: label, renewals: sups.length };
}

/* Every Student Supporter active this program year whose account works (the people the Active Supporters tab lists, less
 * the suspended and anyone SPILL couldn't email), and whether they have had the transition email. Fictional people only
 * while testing mode is on. */
async function transitionOpen(db, { testing }) {
  const year = (await currentYear(db)).label;
  const rows = (await db.query(
    `SELECT p.id, p.name, p.preferred_name, p.account_kind,
            EXISTS (SELECT 1 FROM outbound_messages m WHERE m.recipient_kind = 'person' AND m.recipient_ref = p.id::text AND m.kind = 'supporter_transition') AS told
       FROM people p JOIN supporter_years y ON y.person_id = p.id AND y.program_year = $2 AND y.annual_status = 'Active'
      WHERE NOT p.removed_from_spill AND p.intranet_active AND p.suspended_at IS NULL
        AND p.account_kind IN ('intranet','fixture') AND ($1 OR p.account_kind = 'intranet')
      ORDER BY p.name`, [!!testing, year])).rows;
  return { year, rows };
}

export async function transitionSummary(db, { testing = false } = {}) {
  const { rows } = await transitionOpen(db, { testing });
  return { open: rows.length, told: rows.filter((r) => r.told).length };
}

/* The supporters' transition email ("Badger SPILL has moved; sign in with your Connect account"), once per person, to
 * everyone active this year who hasn't had it. Through enqueue like every email, so Sending mode decides whether it goes. */
export async function emailTransition(db, actor, { testing = false } = {}) {
  const { year, rows } = await transitionOpen(db, { testing });
  const portal = `${(await siteOrigin(db))}/portal/`;
  let queued = 0;
  for (const p of rows.filter((r) => !r.told)) {
    const q = await enqueue(db, { kind: "supporter_transition", dedupeKey: `supporter_transition:${p.id}`, recipient: { kind: "person", ref: p.id },
      isTest: p.account_kind === "fixture", createdBy: actor.personId, vars: { first_name: firstName(p), program_year: year, portal_link: portal } });
    if (q && q.created) queued += 1;
  }
  await audit(db, { actorId: actor.personId, action: "membership.email_transition", details: { testing: !!testing, queued } });
  return { queued };
}

/* Stands down once they are no longer active this year or have been suspended. */
hooks.preSend.supporter_transition = async (db, msg) => {
  const p = (await db.query(`SELECT suspended_at FROM people WHERE id = $1`, [msg.recipient_ref])).rows[0];
  if (!p) return { suppress: "person missing" };
  if (p.suspended_at) return { suppress: "suspended" };
  const st = (await stagesFor(db, [msg.recipient_ref])).get(msg.recipient_ref);
  return st && st.readiness.annualStatus === "Active" ? null : { suppress: "no longer active" };
};

/* The same audience, for any sender that addresses this year's active Student Supporters
 * as a group (the portal-changes email below; Mail › Write an Email, lib/mail/custom.mjs). */
export async function activeSupporters(db, { testing = false } = {}) {
  const year = (await currentYear(db)).label;
  const rows = (await db.query(
    `SELECT p.id, p.name, p.preferred_name, p.account_kind
       FROM people p JOIN supporter_years y ON y.person_id = p.id AND y.program_year = $2 AND y.annual_status = 'Active'
      WHERE NOT p.removed_from_spill AND p.intranet_active AND p.suspended_at IS NULL
        AND p.account_kind IN ('intranet','fixture') AND ($1 OR p.account_kind = 'intranet')
      ORDER BY p.name`, [!!testing, year])).rows;
  return { year, rows };
}

/* The portal-changes announcement (the owner, 23 November 2026): one email to this year's
 * active Student Supporters saying the portal has changed — Leadership Opportunities in
 * Your Account, shorter wording, times in Central time. A one-time thing, not bound to the
 * Leadership Applications: once per person, ever, by the dedupe key, and the summary counts
 * who has had it. The wording is the portal_update template, edited in the content editor
 * like any other; the preview pop-up's one-off path can still write unique wording for a
 * send. Through enqueue like every email, so Sending mode decides whether it goes. */
async function portalUpdateOpen(db, { testing }) {
  const year = (await currentYear(db)).label;
  const rows = (await db.query(
    `SELECT p.id, p.name, p.preferred_name, p.account_kind,
            EXISTS (SELECT 1 FROM outbound_messages m WHERE m.recipient_kind = 'person' AND m.recipient_ref = p.id::text AND m.kind = 'portal_update') AS told
       FROM people p JOIN supporter_years y ON y.person_id = p.id AND y.program_year = $2 AND y.annual_status = 'Active'
      WHERE NOT p.removed_from_spill AND p.intranet_active AND p.suspended_at IS NULL
        AND p.account_kind IN ('intranet','fixture') AND ($1 OR p.account_kind = 'intranet')
      ORDER BY p.name`, [!!testing, year])).rows;
  return { year, rows };
}

export async function portalUpdateSummary(db, { testing = false } = {}) {
  const { rows } = await portalUpdateOpen(db, { testing });
  return { open: rows.length, told: rows.filter((r) => r.told).length };
}

export async function emailPortalUpdate(db, actor, { testing = false } = {}) {
  const { year, rows } = await portalUpdateOpen(db, { testing });
  const portal = `${(await siteOrigin(db))}/portal/`;
  let queued = 0;
  for (const p of rows.filter((r) => !r.told)) {
    const q = await enqueue(db, { kind: "portal_update", dedupeKey: `portal_update:${p.id}`, recipient: { kind: "person", ref: p.id },
      isTest: p.account_kind === "fixture", createdBy: actor.personId, vars: { first_name: firstName(p), program_year: year, portal_link: portal } });
    if (q && q.created) queued += 1;
  }
  await audit(db, { actorId: actor.personId, action: "membership.email_portal_update", details: { testing: !!testing, queued } });
  return { queued };
}

/* Stands down once they are no longer active this year or have been suspended. */
hooks.preSend.portal_update = hooks.preSend.supporter_transition;

/* The account-end emails (the owner, 2 December 2026): when a person's Badger SPILL account is
 * removed, or they are marked graduated, the platform writes to them once to say so. The intranet
 * record that ends the account is the trigger: people.mjs › applyIntranetPerson calls these on
 * the transition itself, so a re-sync of the same record sends nothing more. The dedupe key —
 * the person and the moment this ending was recorded on their row — keeps a second, separate
 * ending (a restore, then another removal or graduation) emailable without ever doubling one
 * event. These are the only two kinds the queue delivers to an account that has ended
 * (mail/queue.mjs › resolveRecipient); every other message to that person stands down as
 * before. Through enqueue like every email, so the sending mode decides whether they go — in
 * Development Mode they are captured to the test mailbox like any other kind. */
const endStamp = (person) => (person.updated_at ? new Date(person.updated_at).toISOString() : "x");

export async function emailAccountRemoved(db, person) {
  return enqueue(db, { kind: "account_removed", dedupeKey: `account_removed:${person.id}:${endStamp(person)}`,
    recipient: { kind: "person", ref: person.id }, isTest: person.account_kind === "fixture",
    vars: { first_name: firstName(person) } });
}

export async function emailAccountGraduated(db, person) {
  return enqueue(db, { kind: "account_graduated", dedupeKey: `account_graduated:${person.id}:${endStamp(person)}`,
    recipient: { kind: "person", ref: person.id }, isTest: person.account_kind === "fixture",
    vars: { first_name: firstName(person) } });
}

/* The removal email stands down if the person is no longer removed when it goes: restored, or
 * their account ended another way since (a switch-off, a graduation) — the removal it reports
 * is no longer the standing fact. A person SPILL no longer holds at all keeps the email: the
 * removal stands. */
hooks.preSend.account_removed = async (db, msg) => {
  const p = (await db.query(`SELECT removed_from_spill FROM people WHERE id = $1`, [msg.recipient_ref])).rows[0];
  if (p && !p.removed_from_spill) return { suppress: "no longer removed" };
  return null;
};

/* The graduation email stands down if the graduation mark has been lifted, or the account has
 * its standing back, before it goes: the ending it reports no longer stands. */
hooks.preSend.account_graduated = async (db, msg) => {
  const p = (await db.query(`SELECT intranet_active, removed_from_spill, exit_kind FROM people WHERE id = $1`, [msg.recipient_ref])).rows[0];
  if (p && p.exit_kind !== "graduated") return { suppress: "graduation mark lifted" };
  if (p && p.intranet_active && !p.removed_from_spill) return { suppress: "account active again" };
  return null;
};
