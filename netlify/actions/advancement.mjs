/* LEADERSHIP APPLICATIONS — the actions (the owner's build, 21 November 2026).
 *
 * Stream 1: template management and the lifecycle settings (advancement.configure). Publishing
 * a template writes a new immutable version of the leadership_apps content scope at once —
 * there is no draft to save (the owner's ruling, 21 November 2026); duplicating starts a new
 * cycle from the published template. The lifecycle settings (open or closed, the window,
 * eligibility) are saved through their own action because they are screen-marked settings the
 * general save path refuses.
 *
 * Stream 2: the applicant's own actions (advancement.apply — everyone with SPILL standing).
 * The server decides at every step: a position takes interest from someone eligible (interest
 * may be recorded while applications are closed — the owner, 22 November 2026 — but starting
 * an application still waits for the position to open), and only
 * from someone eligible; an application can be read, saved, sent or withdrawn only by the
 * person it belongs to (anyone else's reads as not found); a draft is checked leniently as it
 * is written and in full when it is sent, always against the template version it pinned.
 *
 * Stream 3: the reviewers' side (advancement.read / advancement.review / advancement.confirm —
 * the advancement_admin duty). Separate review lists per position with cycle and status
 * filters, the full application with its files and the person's record, stage moves and
 * internal notes, side-by-side comparison, and Confirm Appointment & Promote, which writes
 * the appointment and queues the Connect sync (the sync itself is stream 4). A draft is
 * never a reviewer's to read: to these actions an unsent application does not exist.
 *
 * Stream 4: the sync's one manual act — sending a failed Connect update again
 * (advancement.sync.retry, advancement.confirm). The worker does the sending itself
 * (lib/domain/advancement-sync.mjs); this action only puts a failed row back in its way.
 *
 * Stream 5: the appointment's onboarding rides along on the reads (the review detail
 * carries the requirements and where activation stands; the applicant's own view
 * carries their checklist), and one reviewer act completes a requirement
 * (advancement.onboarding.complete, advancement.review). Assignment, notification
 * and activation are the worker's (lib/domain/advancement-onboarding.mjs). */

import { SpillError } from "../lib/errors.mjs";
import { mayAddNotes } from "../lib/roles.mjs";
import { setSetting } from "../lib/settings.mjs";
import { hit } from "../lib/ratelimit.mjs";
import { applicantFormDef } from "../../site/shared/leadership-templates.mjs";
import {
  LEADERSHIP_POSITIONS, currentTemplate, publishTemplate, duplicateTemplate, lifecycle,
  windowOpen, eligibilityFor, expressInterest, endInterest, activeInterest, openApplication,
  startApplication, applicationById, positionView, personIdentity, pinnedDef,
  saveApplicationUpload, saveDraftAnswers, submitApplication, withdrawApplication,
  reviewList, reviewDetail, moveApplication, addReviewNote, compareApplications,
  confirmAppointment, syncStateFor, REVIEW_MOVES,
} from "../lib/domain/advancement.mjs";
import { retryAppointmentSync } from "../lib/domain/advancement-sync.mjs";
import { onboardingFor, completeOnboardingRequirement } from "../lib/domain/advancement-onboarding.mjs";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CONDITIONS = ["active_supporter", "good_standing", "readiness_complete", "confirmed_coordinator"];

function positionOf(body) {
  const position = String((body && body.position) || "");
  if (!LEADERSHIP_POSITIONS.includes(position)) throw new SpillError("request.invalid", "unknown position");
  return position;
}

/* The lifecycle payload, checked here before it reaches the setting rules: a window's close
 * is never before its open, dates are real calendar dates, eligibility names only the four
 * conditions and only as yes or no. */
function checkLifecycle(position, lc) {
  const bad = (detail) => new SpillError("request.invalid", detail);
  if (!lc || typeof lc !== "object" || Array.isArray(lc)) throw bad("the settings must be an object");
  if (typeof lc.enabled !== "boolean") throw bad("enabled is yes or no");
  const w = lc.window;
  if (!w || typeof w !== "object" || !["rolling", "window"].includes(w.mode)) throw bad("the window is rolling, or opens and closes on dates");
  if (w.mode === "window") {
    for (const k of ["opens", "closes"]) {
      if (typeof w[k] !== "string" || !DATE.test(w[k]) || Number.isNaN(Date.parse(w[k]))) throw bad(`${k} must be a date`);
    }
    if (w.closes < w.opens) throw bad("the window closes before it opens");
  }
  const el = lc.eligibility;
  if (!el || typeof el !== "object" || Array.isArray(el)) throw bad("eligibility must name the four conditions");
  for (const k of Object.keys(el)) if (!CONDITIONS.includes(k)) throw bad(`unknown eligibility condition ${k}`);
  for (const k of CONDITIONS) if (typeof el[k] !== "boolean") throw bad(`the ${k} condition is yes or no`);
  return {
    enabled: lc.enabled,
    window: w.mode === "window" ? { mode: "window", opens: w.opens, closes: w.closes } : { mode: "rolling" },
    eligibility: Object.fromEntries(CONDITIONS.map((k) => [k, el[k]])),
  };
}

export const advancementActions = {
  /* Both templates as the editor works on them: each position's definition in force, its
   * published version (0 = the built-in default), and its lifecycle settings with the setting
   * versions a save must name. */
  "advancement.templates.get": { auth: "staff", perm: "advancement.configure", write: false,
    run: async ({ db }) => {
      const out = { positions: {} };
      for (const position of LEADERSHIP_POSITIONS) {
        const t = await currentTemplate(db, position);
        const lc = await lifecycle(db, position);
        const { rows } = await db.query(
          `SELECT key, version FROM settings WHERE key = ANY($1)`,
          [[`advancement.${position}.enabled`, `advancement.${position}.window`, `advancement.${position}.eligibility`]]);
        const versions = Object.fromEntries(rows.map((r) => [r.key, r.version]));
        out.positions[position] = { def: t.def, version: t.version, published: t.published, lifecycle: lc, versions };
      }
      return out;
    } },

  /* Publish a template: a new immutable version at once. The definition is checked by the
   * domain publish; a problem comes back as the check's own words. */
  "advancement.templates.publish": { auth: "staff", perm: "advancement.configure", write: true,
    run: async ({ db, principal, body }) => {
      const position = positionOf(body);
      const { version } = await publishTemplate(db, principal.personId, principal.name, position, body && body.def);
      return { ok: true, position, version };
    } },

  /* Start a new cycle: the published template again, under the new cycle's label, as a new
   * immutable version. */
  "advancement.templates.duplicate": { auth: "staff", perm: "advancement.configure", write: true,
    run: async ({ db, principal, body }) => {
      const position = positionOf(body);
      const cycle = String((body && body.cycle) || "").trim();
      if (!cycle || cycle.length > 60) throw new SpillError("request.invalid", "name the new cycle (up to 60 characters)");
      const { version } = await duplicateTemplate(db, principal.personId, principal.name, position, cycle);
      return { ok: true, position, version, cycle };
    } },

  /* Save one position's lifecycle settings: enabled, the window, eligibility — each as its
   * own versioned setting, with the versions the editor read, so a second admin's save in
   * between is refused rather than overwritten. */
  "advancement.settings.save": { auth: "staff", perm: "advancement.configure", write: true,
    run: async ({ db, principal, body }) => {
      const position = positionOf(body);
      const lc = checkLifecycle(position, body && body.lifecycle);
      const expected = (body && body.versions) || {};
      const versions = {};
      for (const [part, value] of [["enabled", lc.enabled], ["window", lc.window], ["eligibility", lc.eligibility]]) {
        const key = `advancement.${position}.${part}`;
        versions[key] = await setSetting(db, key, value, { actorId: principal.personId, expectedVersion: expected[key] });
      }
      return { ok: true, position, versions };
    } },

  /* ---------------- the applicant's own actions (stream 2; advancement.apply) ---------------- */

  /* Both positions as this person sees them, for Your Account's Leadership Opportunities
   * section, with the name and address the applications are prefilled from. */
  "advancement.opportunities": { auth: "staff", perm: "advancement.apply", write: false,
    run: async ({ db, principal }) => {
      const positions = [];
      for (const position of LEADERSHIP_POSITIONS) {
        const view = await positionView(db, principal.personId, position);
        if (view.appointment) view.onboarding = await onboardingFor(db, view.appointment.id);
        positions.push(view);
      }
      return { person: await personIdentity(db, principal.personId), positions };
    } },

  /* The application page for one position: the position view, the form the person fills in
   * (the pinned template's, once an application exists; the current template's before), and
   * the answers and files already on it. */
  "advancement.application": { auth: "staff", perm: "advancement.apply", write: false,
    run: async ({ db, principal, body }) => applicationPayload(db, principal, positionOf(body)) },

  /* Turn interest on or off. On is refused from someone
   * the position's eligibility conditions leave out — the missing conditions travel with
   * the refusal so the page can say what is still needed — and from someone who already
   * holds the role the position appoints to: there is no interest to record in a role
   * already held (the owner's report, 4 December 2026). Off ends the record (never deletes
   * it) and leaves any draft untouched; once an application has been sent, interest is no
   * longer the switch — withdrawing the application is. */
  "advancement.interest": { auth: "staff", perm: "advancement.apply", write: true,
    run: async ({ db, principal, body }) => {
      const position = positionOf(body);
      if (body.on === true) {
        /* Interest may be recorded while applications are closed (the owner, 22 November
         * 2026): it is a place in line, not an application — advancement.start still
         * refuses until the position opens, and the opening itself prompts the person
         * (Today, and the advancement_open email from the worker's openings pass). */
        const e = await eligibilityFor(db, principal.personId, position);
        if (e.facts && e.facts.holds && e.facts.holds[position]) {
          throw new SpillError("advancement.already_holds", "you already hold this role");
        }
        if (!e.eligible) throw new SpillError("advancement.not_eligible", "not eligible for this position yet", { extra: { missing: e.missing } });
        await expressInterest(db, principal.personId, principal.personId, position);
      } else if (body.on === false) {
        const app = await openApplication(db, principal.personId, position);
        if (app && !["draft", "returned"].includes(app.status)) {
          throw new SpillError("advancement.interest_sent", "this application has been sent; withdraw it to stop here");
        }
        await endInterest(db, principal.personId, principal.personId, position);
      } else {
        throw new SpillError("request.invalid", "on is yes or no");
      }
      return { ok: true, view: await positionView(db, principal.personId, position) };
    } },

  /* Start an application: the draft is created pinned to the template version in force now.
   * Interest first, the position open, and eligibility checked again here — settings may
   * have changed since the interest was recorded. An open application is returned as it
   * stands rather than duplicated (the table refuses a second one regardless). */
  "advancement.start": { auth: "staff", perm: "advancement.apply", write: true,
    run: async ({ db, principal, body }) => {
      const position = positionOf(body);
      if (!await openApplication(db, principal.personId, position)) {
        if (!await activeInterest(db, principal.personId, position)) {
          throw new SpillError("advancement.not_interested", "record your interest in this position first");
        }
        const lc = await lifecycle(db, position);
        if (!windowOpen(lc)) throw new SpillError("advancement.closed", "applications for this position are not open");
        const e = await eligibilityFor(db, principal.personId, position);
        if (e.facts && e.facts.holds && e.facts.holds[position]) {
          throw new SpillError("advancement.already_holds", "you already hold this role");
        }
        if (!e.eligible) throw new SpillError("advancement.not_eligible", "not eligible for this position yet", { extra: { missing: e.missing } });
        await startApplication(db, principal.personId, principal.personId, position);
      }
      return { ok: true, ...(await applicationPayload(db, principal, position)) };
    } },

  /* Autosave a draft's answers. The check is lenient (an unanswered question is not yet a
   * problem) but real: what is stored is always answers that could be sent. */
  "advancement.save": { auth: "staff", perm: "advancement.apply", write: true,
    run: async ({ db, principal, body }) => {
      const app = await ownApplication(db, principal, body && body.applicationId);
      const row = await saveDraftAnswers(db, principal.personId, app, body && body.answers);
      return { ok: true, savedAt: row.updated_at };
    } },

  /* One upload for a draft: the resume, the cover letter, or a file question the template
   * adds. The domain checks the question and the file's own bytes. */
  "advancement.upload": { auth: "staff", perm: "advancement.apply", upload: true, write: true,
    run: async ({ db, principal, body }) => {
      const app = await ownApplication(db, principal, body && body.applicationId);
      if (!["draft", "returned"].includes(app.status)) {
        throw new SpillError("advancement.locked", "this application has been sent and can't be changed");
      }
      await hit(db, "forms.upload", `p:${principal.personId}`);
      return { file: await saveApplicationUpload(db, app, {
        questionId: String((body && body.question) || ""), name: body && body.name, dataBase64: body && body.dataBase64 }) };
    } },

  /* Send the application: the full check against the version it pinned, then it is sent.
   * The answers travel with the send, as on every SPILL form, so what is validated is
   * exactly what is stored. */
  "advancement.submit": { auth: "staff", perm: "advancement.apply", write: true,
    run: async ({ db, principal, body }) => {
      const app = await ownApplication(db, principal, body && body.applicationId);
      await submitApplication(db, principal.personId, app, body && body.answers);
      return { ok: true, ...(await applicationPayload(db, principal, app.position)) };
    } },

  /* Withdraw a sent application: explicit and confirmed, recorded as an event — the
   * application and its answers stay, marked withdrawn, and the interest behind it ends. */
  "advancement.withdraw": { auth: "staff", perm: "advancement.apply", write: true,
    run: async ({ db, principal, body }) => {
      if (!body || body.confirm !== true) throw new SpillError("request.invalid", "confirm first");
      const app = await ownApplication(db, principal, body.applicationId);
      await withdrawApplication(db, principal.personId, app);
      return { ok: true, ...(await applicationPayload(db, principal, app.position)) };
    } },

  /* ---------------- the reviewers' side (stream 3; advancement_admin) ---------------- */

  /* One position's review list: every sent application for it, filtered by cycle and
   * status, each with the stage words of the version it pinned. */
  "advancement.review.list": { auth: "staff", perm: "advancement.read", write: false,
    run: async ({ db, body }) => {
      const position = positionOf(body);
      return await reviewList(db, {
        position,
        cycle: String((body && body.cycle) || "").slice(0, 60),
        status: String((body && body.status) || ""),
      });
    } },

  /* One application in full: its answers under the questions of the version it pinned, its
   * files, its event timeline, the person's SPILL record, and — once confirmed — the
   * appointment and its Connect sync state. The moves this application can still take
   * travel with it, so the screen offers exactly what the server would accept. */
  "advancement.review.get": { auth: "staff", perm: "advancement.read", write: false,
    run: async ({ db, body }) => {
      const app = await reviewApplication(db, body && body.applicationId);
      const detail = await reviewDetail(db, app.id);
      if (detail.appointment) detail.onboarding = await onboardingFor(db, detail.appointment.id);
      const moves = Object.keys(REVIEW_MOVES).filter((to) => REVIEW_MOVES[to].from.includes(app.status));
      return { ...detail, moves };
    } },

  /* One uploaded file from an application, for the reviewer reading it: the applicants
   * pattern — the bytes travel as base64 and the screen saves them under the file's name. */
  "advancement.review.file": { auth: "staff", perm: "advancement.read", write: false,
    run: async ({ db, body }) => {
      const app = await reviewApplication(db, body && body.applicationId);
      const fileId = String((body && body.fileId) || "");
      if (!/^[0-9a-f-]{36}$/.test(fileId)) throw new SpillError("not_found", "file not found", { status: 404 });
      const { rows: [f] } = await db.query(
        `SELECT id, name, mime, size, bytes FROM leadership_application_files
          WHERE id = $1 AND application_id = $2`, [fileId, app.id]);
      if (!f) throw new SpillError("not_found", "file not found", { status: 404 });
      return { file: { id: f.id, name: f.name, mime: f.mime, size: f.size, dataBase64: Buffer.from(f.bytes).toString("base64") } };
    } },

  /* Move an application along the review line (or off it, to declined or returned). The
   * domain checks the move against the stage map and the status it guards on; a note is
   * required to decline and welcome on any move. */
  "advancement.review.move": { auth: "staff", perm: "advancement.review", write: true,
    run: async ({ db, principal, body }) => {
      const app = await reviewApplication(db, body && body.applicationId);
      const row = await moveApplication(db, principal.personId, app,
        String((body && body.to) || ""), String((body && body.note) || ""));
      return { ok: true, applicationId: row.id, status: row.status, updatedAt: row.updated_at };
    } },

  /* An internal note on an application. It lands on the reviewers' timeline only — no
   * applicant-facing payload ever reads the events table. Adding a note is wider than
   * reviewing (the owner, 23 November 2026): any coordinator, and the Associate Director,
   * may add one (roles.mjs › mayAddNotes), on top of whoever holds advancement.review.
   * Reading the application, moving it and every other review action keep their own
   * permissions, so the router gate here is only portal.access and the note rule is
   * checked in the run. */
  "advancement.review.note": { auth: "staff", perm: "portal.access", write: true,
    run: async ({ db, principal, body }) => {
      if (!principal.has("advancement.review") && !mayAddNotes(principal)) {
        throw new SpillError("perm.denied", "permission denied", { status: 403 });
      }
      const app = await reviewApplication(db, body && body.applicationId);
      await addReviewNote(db, principal.personId, app, String((body && body.note) || ""));
      return { ok: true };
    } },

  /* Compare two to four applications for one position, side by side on the questions they
   * were asked. Reading only — there is no score or ranking to return. */
  "advancement.review.compare": { auth: "staff", perm: "advancement.read", write: false,
    run: async ({ db, body }) => {
      const ids = Array.isArray(body && body.applicationIds) ? body.applicationIds.map((x) => String(x || "")) : [];
      if (ids.length < 2 || ids.length > 4 || ids.some((id) => !/^[0-9a-f-]{36}$/.test(id))) {
        throw new SpillError("request.invalid", "choose two to four applications to compare");
      }
      const out = await compareApplications(db, ids);
      if (!out) throw new SpillError("not_found", "application not found", { status: 404 });
      return out;
    } },

  /* Confirm Appointment & Promote: the approved application becomes an appointment. The
   * screen shows the whole record before this is pressed and sends the revision it read;
   * the domain writes the appointment, marks the application appointed, and queues the
   * Connect update. The reply carries the appointment and its sync state — which reads
   * pending until stream 4's sync hears Connect's own confirmation. */
  "advancement.confirm": { auth: "staff", perm: "advancement.confirm", write: true,
    run: async ({ db, principal, body }) => {
      const app = await reviewApplication(db, body && body.applicationId);
      const { appointment } = await confirmAppointment(db,
        { id: principal.personId, name: principal.name }, app, {
          roles: Array.isArray(body && body.roles) ? body.roles : [],
          effectiveDate: body && body.effectiveDate,
          authority: {
            body: body && body.authorityBody, date: body && body.authorityDate, ref: body && body.authorityRef,
          },
          expectedUpdatedAt: (body && body.expectedUpdatedAt) || null,
        });
      return { ok: true, appointmentId: appointment.id, sync: await syncStateFor(db, appointment.id) };
    } },

  /* Send a failed Connect update again: the appointment's outbox row goes back to
   * pending with a fresh set of attempts, and the sync worker takes it from there.
   * Only a failed update can be sent again (the domain refuses the rest), and the
   * press is audited under the admin who made it. */
  "advancement.sync.retry": { auth: "staff", perm: "advancement.confirm", write: true,
    run: async ({ db, principal, body }) => {
      const app = await reviewApplication(db, body && body.applicationId);
      if (!app.appointment_id) throw new SpillError("not_found", "application not found", { status: 404 });
      await retryAppointmentSync(db, principal.personId, app.appointment_id);
      return { ok: true, appointmentId: app.appointment_id, sync: await syncStateFor(db, app.appointment_id) };
    } },

  /* Mark one of an appointment's onboarding requirements complete (stream 5): the
   * record of the training or supervised practice the role's confirmation is decided
   * against. Only a requirement that stands assigned can be completed, and completing
   * one already complete changes nothing. */
  "advancement.onboarding.complete": { auth: "staff", perm: "advancement.review", write: true,
    run: async ({ db, principal, body }) => {
      const app = await reviewApplication(db, body && body.applicationId);
      if (!app.appointment_id) throw new SpillError("not_found", "application not found", { status: 404 });
      await completeOnboardingRequirement(db, principal.personId, app.appointment_id,
        String((body && body.requirement) || ""));
      return { ok: true, onboarding: await onboardingFor(db, app.appointment_id) };
    } },
};

/* An application a reviewer may open: it exists and it has been sent. A draft is the
 * applicant's own unfinished work, so to a reviewer it reads the same as one that does
 * not exist. */
async function reviewApplication(db, id) {
  const s = String(id || "");
  if (!/^[0-9a-f-]{36}$/.test(s)) throw new SpillError("not_found", "application not found", { status: 404 });
  const app = await applicationById(db, s);
  if (!app || app.status === "draft") throw new SpillError("not_found", "application not found", { status: 404 });
  return app;
}

/* An application the signed-in person owns — anyone else's, and one that does not exist,
 * read the same: not found. */
async function ownApplication(db, principal, id) {
  const s = String(id || "");
  if (!/^[0-9a-f-]{36}$/.test(s)) throw new SpillError("not_found", "application not found", { status: 404 });
  const app = await applicationById(db, s);
  if (!app || app.person_id !== principal.personId) throw new SpillError("not_found", "application not found", { status: 404 });
  return app;
}

/* The application page's payload for one position (see advancement.application). */
async function applicationPayload(db, principal, position) {
  const view = await positionView(db, principal.personId, position);
  if (view.appointment) view.onboarding = await onboardingFor(db, view.appointment.id);
  let def, answers = {};
  if (view.application) {
    const app = await applicationById(db, view.application.id);
    def = await pinnedDef(db, app);
    answers = app.answers || {};
  } else {
    def = (await currentTemplate(db, position)).def;
  }
  return { person: await personIdentity(db, principal.personId), view, form: { def: applicantFormDef(def), answers } };
}
