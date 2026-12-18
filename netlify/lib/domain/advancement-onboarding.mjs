/* LEADERSHIP APPLICATIONS — ONBOARDING AND ACTIVATION (stream 5, 22 November 2026).
 *
 * What happens to an appointment after stream 3 confirms it and stream 4's sync has
 * Connect holding it. Three acts, all of them idempotent, all of them audited:
 *
 *   NOTIFY — the appointee is told of the appointment (mail kind advancement_appointed),
 *     once, however many times the pass runs: the mail queue's dedupe key and the
 *     appointment's appointed_notified_at marker both say it has been done.
 *
 *   ASSIGN — once the Connect sync reads confirmed, the position's onboarding/training
 *     requirements are assigned to the appointee (leadership_onboarding_requirements,
 *     migration 057): one row per requirement per appointment, so a retried pass or a
 *     re-sent sync assigns nothing twice. The supporter readiness kinds are a fixed
 *     supporter set, so leadership requirements are their own rows, on the readiness
 *     pattern — assigned once, completion recorded with who and when, the state read
 *     from the rows. An advancement reviewer marks each one complete on the review
 *     screen (advancement.onboarding.complete); the rows are what the role's
 *     confirmation is decided against.
 *
 *   ACTIVATE — an appointment activates when its role has actually landed and been
 *     confirmed in SPILL: every label the appointment carries stands in the person's
 *     intranet_roles (the Connect feed put it there), and the role_confirmations row
 *     for every one of those roles reads confirmed. Only then is activated_at set —
 *     the act that moves the appointee's tracking stage from Pending Activation to
 *     Active (advancement.mjs › stageOf) — and the appointee is told (mail kind
 *     advancement_activated). An appointment alone grants nothing: until the label
 *     lands the person holds none of the new role, and until the confirmation the
 *     role's confidential capabilities stay withheld (roles.mjs › buildPrincipal) —
 *     appointed is not authorised, and neither is paid employment nor, by itself,
 *     access to a confidential SPILL.
 *
 * The pass runs as a worker task (domain/worker.mjs › advancement), on the
 * scheduler's cadence with the other tasks that queue mail — deliberately not in
 * the five-minute intranet sync, which queues no mail. Stream 4's sync state is
 * read here and never written: a failed sync blocks nothing in this pass except
 * the assignment, which waits for the confirmation only stream 4 can give. */

import { audit } from "../audit.mjs";
import { SpillError } from "../errors.mjs";
import { enqueue } from "../mail/queue.mjs";
import { siteOrigin } from "../testing-flag.mjs";
import { LABEL_FOR_ROLE, rolesFromLabels } from "../roles.mjs";
import { firstName } from "./assignments.mjs";
import { recordEvent, coordinatorLabelsFor } from "./advancement.mjs";
import { formatDay } from "../../../site/shared/time.mjs";

/* The onboarding/training requirements an appointment assigns, per position. The words
 * are the position's own; the keys are stable, because a requirement's rows outlive any
 * wording change. Policy XXV's terms: the relevant training, and supervised practice in
 * the role, before independent work in it. */
export const ONBOARDING_REQUIREMENTS = {
  coordinator: [
    { key: "role_training", label: "Training for the Coordinator role" },
    { key: "supervised_practice", label: "Supervised practice as a Coordinator" },
  ],
  associate_director: [
    { key: "role_training", label: "Training for the Associate Director role" },
    { key: "supervised_practice", label: "Supervised practice as Associate Director" },
  ],
};

const labelKey = (l) => String(l || "").trim().toLowerCase();
const KEY_BY_LABEL = Object.fromEntries(Object.entries(LABEL_FOR_ROLE).map(([k, v]) => [labelKey(v), k]));

/* The labels an appointment carries: what stream 3 sent to Connect, read back from the
 * outbox payload (the latest row — a retry keeps the same roles). If no payload can be
 * read, the application's own answers name them, the way the confirmation derived them. */
export async function appointedLabels(db, appointment) {
  const { rows: [q] } = await db.query(
    `SELECT payload FROM leadership_sync_queue WHERE appointment_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [appointment.id]);
  const add = q && q.payload && Array.isArray(q.payload.updates) && q.payload.updates[0]
    && q.payload.updates[0].roles && q.payload.updates[0].roles.add;
  if (Array.isArray(add) && add.length) return [...new Set(add.map((x) => String(x)))];
  const { rows: [app] } = await db.query(
    `SELECT position, answers FROM leadership_applications WHERE id = $1`, [appointment.application_id]);
  if (!app) return [];
  return app.position === "associate_director"
    ? [LABEL_FOR_ROLE.associate_director] : coordinatorLabelsFor(app.answers || {});
}

/* Where an appointment stands toward activation: the labels it carries, which of them
 * have landed (the role stands in the person's intranet roles), and which of the landed
 * ones SPILL has not confirmed the person in yet. Ready when every label has landed and
 * every role stands confirmed — and only then. */
export async function activationState(db, appointment) {
  const labels = await appointedLabels(db, appointment);
  const { rows: [person] } = await db.query(
    `SELECT intranet_roles FROM people WHERE id = $1`, [appointment.person_id]);
  const held = new Set(rolesFromLabels(person ? person.intranet_roles : []));
  const { rows: confs } = await db.query(
    `SELECT role, status FROM role_confirmations WHERE person_id = $1`, [appointment.person_id]);
  const confByRole = Object.fromEntries(confs.map((c) => [c.role, c.status]));
  const notLanded = [], notConfirmed = [];
  for (const label of labels) {
    const key = KEY_BY_LABEL[labelKey(label)];
    if (!key || !held.has(key)) { notLanded.push(label); continue; }
    if (confByRole[key] !== "confirmed") notConfirmed.push(label);
  }
  return { labels, notLanded, notConfirmed, ready: labels.length > 0 && !notLanded.length && !notConfirmed.length };
}

/* Assign the position's requirements to the appointee: one row each, and a row that
 * already stands is left exactly as it is — its completion, if any, is never reset by
 * assigning again. Returns how many rows this call made. */
export async function assignOnboarding(db, appointment) {
  const defs = ONBOARDING_REQUIREMENTS[appointment.position] || [];
  let made = 0;
  for (const d of defs) {
    const r = await db.query(
      `INSERT INTO leadership_onboarding_requirements (appointment_id, person_id, requirement, label)
       VALUES ($1, $2, $3, $4) ON CONFLICT (appointment_id, requirement) DO NOTHING RETURNING id`,
      [appointment.id, appointment.person_id, d.key, d.label]);
    made += r.rows.length;
  }
  return made;
}

/* An appointment's onboarding as a reader meets it: the requirements with their state,
 * what is still missing, and where activation stands. */
export async function onboardingFor(db, appointmentId) {
  const { rows: [appt] } = await db.query(
    `SELECT * FROM leadership_appointments WHERE id = $1`, [appointmentId]);
  if (!appt) return null;
  const { rows } = await db.query(
    `SELECT r.requirement, r.label, r.assigned_at, r.completed_at, p.name, p.preferred_name
       FROM leadership_onboarding_requirements r LEFT JOIN people p ON p.id = r.completed_by
      WHERE r.appointment_id = $1 ORDER BY r.assigned_at, r.requirement`, [appointmentId]);
  const requirements = rows.map((r) => ({
    key: r.requirement, label: r.label, assignedAt: r.assigned_at,
    completedAt: r.completed_at, completedBy: r.completed_at ? (r.preferred_name || r.name || null) : null,
  }));
  const state = await activationState(db, appt);
  return {
    assignedAt: appt.onboarding_assigned_at || null,
    requirements,
    missing: requirements.filter((r) => !r.completedAt).map((r) => r.label),
    complete: requirements.length > 0 && requirements.every((r) => r.completedAt),
    activation: {
      ready: state.ready, notLanded: state.notLanded, notConfirmed: state.notConfirmed,
      activatedAt: appt.activated_at || null,
    },
  };
}

/* Mark one assigned requirement complete, at a reviewer's press: recorded with who and
 * when, and audited. One already complete is left as it stands — the press changes
 * nothing and says so by returning the row untouched. */
export async function completeOnboardingRequirement(db, actorId, appointmentId, requirement) {
  const { rows: [row] } = await db.query(
    `SELECT * FROM leadership_onboarding_requirements WHERE appointment_id = $1 AND requirement = $2`,
    [appointmentId, String(requirement || "")]);
  if (!row) throw new SpillError("not_found", "onboarding requirement not found", { status: 404 });
  /* No one completes their own onboarding: the person who marks a requirement complete
   * is never the appointee the requirement belongs to (the ops.roles.decide rule —
   * audit S02 HIGH-1). */
  if (row.person_id === actorId) {
    throw new SpillError("perm.denied", "you cannot complete your own onboarding requirement", { status: 403 });
  }
  if (row.completed_at) return row;
  const { rows: [done] } = await db.query(
    `UPDATE leadership_onboarding_requirements SET completed_at = NOW(), completed_by = $2
      WHERE id = $1 AND completed_at IS NULL RETURNING *`, [row.id, actorId]);
  if (!done) return row;
  const { rows: [appt] } = await db.query(
    `SELECT application_id FROM leadership_appointments WHERE id = $1`, [appointmentId]);
  if (appt) await recordEvent(db, appt.application_id, "onboarding", actorId, { requirement: row.requirement, label: row.label });
  await audit(db, { actorId, action: "advancement.onboarding_completed",
    targetType: "person", targetId: row.person_id,
    details: { appointment: appointmentId, requirement: row.requirement } });
  return done;
}

/* One of the two appointment emails. The dedupe key is the appointment and the moment,
 * so the queue itself refuses a second copy however the pass is run. */
async function queueAppointmentMail(db, appointment, kind, labels) {
  const { rows: [person] } = await db.query(
    `SELECT name, preferred_name FROM people WHERE id = $1`, [appointment.person_id]);
  const ymd = appointment.effective_date instanceof Date
    ? appointment.effective_date.toISOString().slice(0, 10)
    : String(appointment.effective_date || "").slice(0, 10);
  return enqueue(db, {
    kind: kind === "appointed" ? "advancement_appointed" : "advancement_activated",
    dedupeKey: `${kind === "appointed" ? "advancement_appointed" : "advancement_activated"}:${appointment.id}`,
    recipient: { kind: "person", ref: appointment.person_id },
    vars: {
      first_name: firstName(person || {}),
      position_title: labels.join(", "),
      ...(kind === "appointed" ? { effective_date: ymd ? formatDay(ymd) : "" } : {}),
      portal_link: `${await siteOrigin(db)}/portal/`,
    },
  });
}

/* One pass over every appointment: tell the appointee, assign the onboarding once
 * Connect holds the appointment, and activate the ones whose role has landed and been
 * confirmed. Returns what the pass did, for the worker's health line. */
export async function advanceAppointments(db, { now = new Date() } = {}) {
  const out = { notified: 0, assigned: 0, activated: 0 };
  const { rows: appointments } = await db.query(
    `SELECT * FROM leadership_appointments ORDER BY created_at`);
  for (const appt of appointments) {
    const labels = await appointedLabels(db, appt);

    /* The appointment itself is news: the appointee is told once. */
    if (!appt.appointed_notified_at) {
      const q = await queueAppointmentMail(db, appt, "appointed", labels);
      await db.query(
        `UPDATE leadership_appointments SET appointed_notified_at = NOW(), updated_at = NOW() WHERE id = $1`,
        [appt.id]);
      if (q.created) {
        await audit(db, { actorKind: "system", action: "advancement.notified_appointed",
          targetType: "person", targetId: appt.person_id, details: { appointment: appt.id } });
        out.notified++;
      }
    }

    /* Onboarding is assigned once Connect holds the appointment — the sync's own
     * confirmation, never the send. */
    if (appt.sync_status === "confirmed" && !appt.onboarding_assigned_at) {
      const made = await assignOnboarding(db, appt);
      await db.query(
        `UPDATE leadership_appointments SET onboarding_assigned_at = NOW(), updated_at = NOW() WHERE id = $1`,
        [appt.id]);
      await recordEvent(db, appt.application_id, "onboarding_assigned", null, { requirements: made });
      await audit(db, { actorKind: "system", action: "advancement.onboarding_assigned",
        targetType: "person", targetId: appt.person_id,
        details: { appointment: appt.id, requirements: made } });
      out.assigned++;
    }

    /* Activation: the role landed, and SPILL has confirmed the person in it. */
    if (!appt.activated_at) {
      const state = await activationState(db, appt);
      if (state.ready) {
        const { rows: [row] } = await db.query(
          `UPDATE leadership_appointments SET activated_at = $2, updated_at = NOW()
            WHERE id = $1 AND activated_at IS NULL RETURNING *`, [appt.id, now]);
        if (row) {
          await recordEvent(db, appt.application_id, "activated", null, { roles: state.labels });
          await audit(db, { actorKind: "system", action: "advancement.activated",
            targetType: "person", targetId: appt.person_id,
            details: { appointment: appt.id, roles: state.labels } });
          const q = await queueAppointmentMail(db, row, "activated", state.labels);
          await db.query(
            `UPDATE leadership_appointments SET activated_notified_at = NOW() WHERE id = $1`, [appt.id]);
          if (q.created) {
            await audit(db, { actorKind: "system", action: "advancement.notified_activated",
              targetType: "person", targetId: appt.person_id, details: { appointment: appt.id } });
          }
          out.activated++;
        }
      }
    }
  }
  return out;
}
