/* Signed-in actions for everyone: who am I, supporter assignments, practice, resources. A supporter
 * sees only the SCREENED text of their own live assignments, and nothing once a SPILL is flagged. */

import { SpillError } from "../lib/errors.mjs";
import { config } from "../lib/config.mjs";
import { endStaffSession } from "../lib/sessions.mjs";
import { clearCookie, readCookie, hintCookie, portalHintCookie, EDITOR_HINT, PORTAL_HINT, STAFF_COOKIE } from "../lib/http.mjs";
import { sendingMode } from "../lib/mail/queue.mjs";
import { setupApplies, instanceOpen } from "../lib/setup.mjs";
import { alertsFor } from "../lib/domain/alerts.mjs";
import { unlessMissing } from "../lib/db.mjs";
import { testingOn } from "../lib/testing-flag.mjs";
import { audit, caseViewed } from "../lib/audit.mjs";
import { ALL_CAPABILITIES, confirmationRoles, mayConfirm, mayAddNotes, NOTES_ADD_CAP } from "../lib/roles.mjs";
import { capsByRoleNow } from "../lib/permissions.mjs";
import { recordPageRefusal } from "../lib/access.mjs";
import { readinessFor, stageFor } from "../lib/domain/readiness.mjs";
import { myTraining } from "../lib/domain/applicants.mjs";
import * as asg from "../lib/domain/assignments.mjs";
import * as resp from "../lib/domain/responses.mjs";
import * as practice from "../lib/domain/practice.mjs";
import * as questions from "../lib/domain/questions.mjs";
import * as concerns from "../lib/domain/concerns.mjs";
import * as membership from "../lib/domain/membership.mjs";
import * as away from "../lib/domain/away.mjs";
import * as pauses from "../lib/domain/pauses.mjs";
import { search, freshness, revisionData } from "../lib/domain/resources.mjs";
import * as aiPolicy from "../lib/domain/ai-policy.mjs";
import { directory } from "../lib/domain/directory.mjs";
import { photosFor, photoVersionOf, uploadOwnPhoto, uploadStatus } from "../lib/domain/photos.mjs";
import { announcementsFor, audienceOf, pastAnnouncements } from "../lib/announcements.mjs";
import { portalContent, portalEmailContent } from "../lib/content.mjs";
import { tutorialScenes } from "../lib/tutorial-scenes.mjs";

// Who must agree to the Badger SPILL AI Policy: every Student Supporter, trainees included.
// Keyed on the role itself since 24 November 2026: it used to ride on practice.own, which is
// Admin-only now, and a trainee's agreement must not depend on a practice permission.
const mustAgree = (principal) => !principal.master && principal.roles.includes("supporter");

// Statuses in which the supporter may read the screened SPILL; listed statuses additionally include
// closed outcomes so a supporter can see what happened to an offer, without its text.
const TEXT_VISIBLE = ["offered", "accepted", "submitted", "revision_requested", "approved_response", "included"];
const VISIBLE = [...TEXT_VISIBLE, "not_usable", "returned", "declined"];

async function myAssignment(db, principal, id) {
  const a = (await db.query(
    `SELECT a.*, c.spill_id, c.status AS case_status, c.is_test FROM assignments a JOIN cases c ON c.id = a.case_id WHERE a.id = $1`, [id])).rows[0];
  if (!a || a.person_id !== principal.personId) throw new SpillError("assignment.not_found", "not found", { status: 404 });
  return a;
}

// The Connect account an Admin account is linked to, if any.
const connectOf = async (db, p) => (await db.query(`SELECT connect_subject FROM master_accounts WHERE account = $1`, [p.master_user])).rows.map((r) => r.connect_subject).find(Boolean) || null;

export const staffActions = {
  // People › Directory (lib/domain/directory.mjs): everyone with SPILL access, their pronouns, roles and Connect address.
  "people.directory": {
    auth: "staff", perm: "directory.read", write: false,
    async run({ db }) { return { people: await directory(db) }; },
  },
  // Connect profile photos for the portal's avatars (lib/domain/photos.mjs): your own, and, with the directory, anyone it lists.
  "people.photos": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal, body }) { return { photos: await photosFor(db, principal, body.ids) }; },
  },
  // Your own profile photo, uploaded on Account (the owner, 17 October 2026): shown at once, and given to Connect by the
  // Connect sync (lib/domain/photos.mjs › uploadOwnPhoto, pushUploads). Only ever your own.
  "me.photo.set": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, body }) { return await uploadOwnPhoto(db, principal.personId, body.dataUrl); },
  },
  me: {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal, session, req, setCookie }) {
      const p = (await db.query(`SELECT * FROM people WHERE id = $1`, [principal.personId])).rows[0];
      // The public pages show the pencil to a content editor, and to a coordinator or the
      // Associate Director for Notes alone (roles.mjs › mayAddNotes); they ask again before they do.
      if (principal.has("content.edit") || mayAddNotes(principal)) setCookie(hintCookie(true));
      else if (readCookie(req, EDITOR_HINT)) setCookie(hintCookie(false));
      if (!readCookie(req, PORTAL_HINT)) setCookie(portalHintCookie(true));
      // The notes signal (roles.mjs › NOTES_ADD_CAP) rides with the caps so the client can offer
      // the editor's Notes mode to exactly the people mayAddNotes covers. It is never in
      // principal.caps, and no action accepts it as a perm.
      const caps = [...principal.caps];
      if (mayAddNotes(principal)) caps.push(NOTES_ADD_CAP);
      caps.sort();
      const out = {
        person: { id: p.id, name: p.name, preferredName: p.preferred_name, email: principal.master ? "" : p.email, pronouns: p.pronouns, ssid: principal.ssid,
          photo: await photoVersionOf(db, p.id), photoUpload: await uploadStatus(db, p.id),
          // Whether a photo uploaded here has a Connect profile to go to (photos.mjs › uploadOwnPhoto).
          photoCanUpload: p.account_kind === "master" ? !!(await connectOf(db, p)) : p.account_kind === "intranet" && !!p.intranet_subject && p.intranet_active && !p.removed_from_spill },
        roles: principal.roles, pendingRoles: principal.pending, caps, liveSupporter: principal.liveSupporter,
        // The extras never stop a sign-in: a table a migration didn't make yet is no alerts or announcements (db.mjs).
        mail: await sendingMode(db), alerts: await unlessMissing(db, () => alertsFor(db, principal), [], "alerts"), dev: config().isDevelopment, intranetOrigin: config().intranet.origin,
        master: !!principal.master, admin: !!principal.admin,
        setup: { applies: setupApplies(), complete: await unlessMissing(db, () => instanceOpen(db), true, "setup"), canRun: !!principal.master || principal.has("roles.confirm") || principal.has("settings.program") }, fictional: p.account_kind === "fixture", testing: await testingOn(db), testingAllowed: config().testingAllowed,
        announcements: await unlessMissing(db, () => announcementsFor(db, "portal", audienceOf(principal)), [], "announcements"),
      };
      // Seeing the portal as a fictional person (testing mode): the master admin who can switch back.
      // An Admin's Connect sign-in: the linked account's address, and whether this session came through it.
      if (principal.master) {
        const m = (await db.query(`SELECT a.connect_label, a.connect_linked_at FROM master_accounts a JOIN people p ON p.master_user = a.account
                                    WHERE p.id = $1 AND a.connect_subject IS NOT NULL`, [p.id])).rows[0];
        out.connect = { linked: !!m, label: m ? m.connect_label : "", linkedAt: m ? m.connect_linked_at : null, viaConnect: !!(session && session.via_connect_subject) };
      }
      if (session && session.acting_for) out.actingFor = (await db.query(`SELECT name FROM people WHERE id = $1`, [session.acting_for])).rows[0]?.name || "";
      // Viewing as this person (actions/viewas.mjs): the banner names them and the Admin who is viewing.
      if (session && session.view_as) out.viewAs = { name: p.name, adminName: session.view_as.admin_name || "" };
      // Everyone with a SPILL role goes through onboarding, coordinators too: their own journey and readiness.
      if (!principal.master && (principal.roles.length || principal.has("practice.own"))) {
        const st = await stageFor(db, p.id);
        out.stage = st.stage;
        out.readiness = st.readiness;
        const tr = st.readiness && st.readiness.requirements && st.readiness.requirements.training;
        if (tr && tr.required && !tr.done) out.training = await myTraining(db, p.id);
      }
      if (mustAgree(principal)) out.aiPolicy = await aiPolicy.agreement(db, p.id);
      if (principal.has("availability.own")) out.away = await unlessMissing(db, () => away.awayOf(db, p.id), [], "away dates");
      if (principal.has("availability.own")) out.pause = await unlessMissing(db, () => pauses.pauseState(db, p.id), null, "offer pauses");
      // The three task counts ride in one answer (second speed audit, 2 December 2026,
      // finding 4): the assignment counts as before, and the two practice counts as FILTER
      // counts over the one practice scan beside them. The rest of this answer's reads stay
      // in their order on purpose: the action runs on one transaction connection, and the
      // optional reads (db.mjs › unlessMissing) hold savepoints that only nest in sequence.
      const counts = (await db.query(
        `SELECT a.offers, a.accepted, a.revisions, pr.practice, pr.practice_open
           FROM (SELECT COUNT(*) FILTER (WHERE a.status = 'offered')::int AS offers, COUNT(*) FILTER (WHERE a.status = 'accepted')::int AS accepted,
                        COUNT(*) FILTER (WHERE a.status = 'revision_requested')::int AS revisions FROM assignments a JOIN cases c ON c.id = a.case_id
                  WHERE a.person_id = $1 AND c.status = 'cleared') a,
                (SELECT COUNT(*) FILTER (WHERE status IN ('offered','accepted','revision_requested'))::int AS practice,
                        COUNT(*)::int AS practice_open FROM practice_attempts
                  WHERE person_id = $1 AND status IN ('queued','offered','accepted','submitted','revision_requested')) pr`, [p.id])).rows[0];
      out.tasks = { offers: counts.offers, accepted: counts.accepted, revisions: counts.revisions, practice: counts.practice };
      // Practice is a one-time step: the portal shows it only while one is in progress.
      out.practiceOpen = counts.practice_open > 0;
      // The welcome pop-up (the owner, 24 November 2026): it shows on sign-in until the person
      // ticks "Don't show this again" and closes it — that moment is on their row (migration 074).
      out.welcomeDismissed = !!p.welcome_dismissed_at;
      // The drawn focus box (the owner, 30 November 2026): off unless the person turned it on
      // in Your Account — the choice is on their row (migration 081), so it follows them.
      out.focusOutline = !!p.focus_outline;
      if (principal.has("case.queue")) {
        out.coord = (await db.query(`SELECT status, COUNT(*)::int AS n FROM cases GROUP BY status`)).rows;
        out.coord.push({ status: "inbound_exceptions", n: (await db.query(`SELECT COUNT(*)::int AS n FROM inbound_messages WHERE status = 'exception'`)).rows[0].n });
        out.coord.push({ status: "triage_open", n: (await db.query(`SELECT COUNT(*)::int AS n FROM triage_items WHERE status <> 'resolved' AND NOT restricted`)).rows[0].n });
        out.coord.push({ status: "practice_review", n: (await db.query(`SELECT COUNT(*)::int AS n FROM practice_attempts WHERE status = 'submitted'`)).rows[0].n });
      }
      if (principal.has("applicants.read")) {
        out.applicants = (await db.query(
          `SELECT COUNT(*) FILTER (WHERE a.status = 'applied')::int AS review, COUNT(*) FILTER (WHERE a.created_at > NOW() - INTERVAL '7 days')::int AS "newWeek"
             FROM applicants a JOIN program_years y ON y.label = a.program_year AND y.is_current WHERE NOT a.is_test OR $1`, [out.testing])).rows[0];
      }
      if (principal.has("leadership.read")) out.lead = (await db.query(`SELECT COUNT(*)::int AS n FROM leadership_reviews WHERE closed_at IS NULL`)).rows[0];
      if (principal.has("roles.confirm")) {
        // Only what this person can decide: roles SPILL confirms that they may confirm, never their own.
        const mine = confirmationRoles(await capsByRoleNow(db)).filter((r) => mayConfirm(principal, r));
        out.pendingConfirmations = (await db.query(`SELECT COUNT(*)::int AS n FROM role_confirmations WHERE status = 'pending' AND role = ANY($1) AND person_id <> $2`,
          [mine, principal.personId])).rows[0].n;
      }
      return out;
    },
  },

  // The welcome pop-up's "Don't show this again" (the owner, 24 November 2026): written once, on
  // the person's own row; `me` reads it back as welcomeDismissed, and the pop-up stops showing.
  "me.welcome.dismiss": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal }) {
      await db.query(`UPDATE people SET welcome_dismissed_at = NOW() WHERE id = $1 AND welcome_dismissed_at IS NULL`, [principal.personId]);
      return { ok: true };
    },
  },

  // …and its undo, behind Your Account's "Show the welcome message again" (the owner, 24 November
  // 2026): the dismissal is cleared, so the pop-up is the person's again — shown at once by the
  // page, and on later sign-ins until they dismiss it again the same way.
  "me.welcome.restore": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal }) {
      await db.query(`UPDATE people SET welcome_dismissed_at = NULL WHERE id = $1`, [principal.personId]);
      return { ok: true };
    },
  },

  // The Focus Outline choice (the owner, 30 November 2026): Your Account's switch writes it on
  // the person's own row; `me` reads it back as focusOutline, and the portal draws its 3px focus
  // box only while it is on. Off is the default (migration 081) and what a person who never
  // touches the switch gets.
  "me.focusOutline.set": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, body }) {
      const on = !!(body && body.on);
      await db.query(`UPDATE people SET focus_outline = $2 WHERE id = $1`, [principal.personId, on]);
      return { focusOutline: on };
    },
  },

  // The portal's internal words (the split, 15 November 2026): the published files carry public
  // copy only, so the words only a signed-in person sees arrive here — the published site
  // version resolved whole, internal keys only, with the operations map the shell draws from.
  // The portal asks once, as it signs in (portal/app.js).
  "portal.content": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, body }) { return await portalContent(db, body && typeof body.knownVersion === "string" ? body.knownVersion : null); },
  },

  // The email template definitions, on their own call (26 November 2026): nothing at boot
  // needs them, so the mail and editor screens ask for them when they first open, under
  // their own stamp — an email publish no longer sends every signed-in person the whole
  // site wording set again, nor a wording publish the templates.
  "portal.emailContent": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, body }) { return await portalEmailContent(db, body && typeof body.knownVersion === "string" ? body.knownVersion : null); },
  },

  // The tutorials' recorded scenes (the split, 15 November 2026): fictional practice data, but
  // the recording also carries the portal's answer shapes, so it is served to signed-in users
  // here rather than as a public file. The source-path manifest is stripped in lib/tutorial-scenes.mjs.
  "tutorial.scenes": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ body }) { return tutorialScenes(body || {}); },
  },

  "auth.signout": {
    auth: "staff", perm: "portal.access",
    async run({ db, req, setCookie }) {
      await endStaffSession(db, readCookie(req, STAFF_COOKIE));
      setCookie(clearCookie(STAFF_COOKIE));
      setCookie(hintCookie(false));
      setCookie(portalHintCookie(false));
      return {};
    },
  },

  /* A portal page this person's roles don't include, turned away in the browser before it asked for
   * anything (app.js). Counted with the router's own refusals for Roles & Permissions › Refused recently,
   * only when the server agrees they hold none of what the page needs. The page comes as app.js writes
   * it: lowercase words, with `:id` for anything else. It writes a row, so it takes the write limit. */
  "portal.refused": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, body }) {
      const page = String(body.page || "");
      const needs = Array.isArray(body.needs) ? [...new Set(body.needs.map(String))] : [];
      if (page.length > 61 || !/^(\/([a-z-]+|:id))+$/.test(page) || !needs.length || needs.length > 24 || needs.some((c) => !ALL_CAPABILITIES.includes(c))) {
        throw new SpillError("request.invalid", "a page and the permissions it needs");
      }
      if (needs.some((c) => principal.has(c))) return { counted: false };
      return { counted: await recordPageRefusal(db, { personId: principal.personId, page, needs }) };
    },
  },

  /* ---------------- supporter: live assignments ---------------- */

  /* A cancelled assignment whose offer was never sent (approved, then cancelled before the send
   * went out, or the send failed first) was never the member's assignment at all: it stays in the
   * case's internal history, where coordinators see it, and is not listed here — open or past.
   * Each row also carries `past` from the lifecycle's own OPEN set (lib/domain/assignments.mjs):
   * a status outside OPEN is finished for the member and folds into Past Assignments. An expired,
   * withdrawn or dispatch-failed assignment was the member's and is finished, so it is listed, in
   * Past — those statuses used to be left out of the read entirely, and the assignment vanished.
   * A held (flagged) assignment is not finished, only paused for leadership review, so it stays
   * with the open list even though it sits outside OPEN. */
  "supporter.assignments": {
    auth: "staff", perm: "assignment.own", write: false,
    async run({ db, principal }) {
      const rows = (await db.query(
        `SELECT a.id, a.assignment_id, a.status, a.decision_due_at, a.response_due_at, a.response_hours, a.offer_sent_at, a.accepted_at,
                c.spill_id, c.status AS case_status, c.is_test
           FROM assignments a JOIN cases c ON c.id = a.case_id
          WHERE a.person_id = $1 AND a.status = ANY($2) AND NOT (a.status = 'cancelled' AND a.offer_sent_at IS NULL)
          ORDER BY a.updated_at DESC LIMIT 100`, [principal.personId, [...VISIBLE, "held_flagged", "cancelled", "expired", "withdrawn_proposal", "dispatch_failed"]])).rows;
      return { assignments: rows.map((r) => { const status = ["flagged", "closed_flagged"].includes(r.case_status) ? "held_flagged" : r.status;
        return { ...r, status, past: status !== "held_flagged" && !asg.OPEN.includes(status) }; }) };
    },
  },

  "supporter.assignment": {
    auth: "staff", perm: "assignment.own", write: false,
    async run({ db, principal, session, body }) {
      const a = await myAssignment(db, principal, body.id);
      // Cancelled before its offer was ever sent: not the member's assignment at all (see supporter.assignments).
      if (a.status === "cancelled" && !a.offer_sent_at) throw new SpillError("assignment.not_found", "not found", { status: 404 });
      const flagged = ["flagged", "closed_flagged"].includes(a.case_status) || a.status === "held_flagged";
      // Once the final response has gone out, the SPILL is finished: its screened text is no longer
      // the supporter's to read. An offer the send closed is presented as the cancellation it is;
      // a supporter whose work was part of the SPILL keeps their own submitted responses below.
      const finished = ["sent", "closed"].includes(a.case_status);
      const out = { assignment: { id: a.id, assignmentId: a.assignment_id, spillId: a.spill_id, isTest: !!a.is_test, status: flagged ? "held_flagged" : a.status,
        decisionDueAt: a.decision_due_at, responseDueAt: a.response_due_at, responseHours: a.response_hours, windowKind: a.window_kind,
        offerSentAt: a.offer_sent_at, acceptedAt: a.accepted_at, deadlineChanges: (a.deadline_changes || []).map((d) => ({ which: d.which, to: d.to, reason: d.reason, at: d.at })) } };
      if (flagged || !TEXT_VISIBLE.includes(a.status)) return out;   // no SPILL text once flagged, before the offer is sent, or after it closes
      if (finished) {
        if (["offered", "accepted", "revision_requested"].includes(a.status)) { out.assignment.status = "cancelled"; return out; }
        out.versions = (await db.query(`SELECT id, version, body, source, submitted_at, late, review_status, review_note FROM responses WHERE assignment_id = $1 ORDER BY version`, [a.id])).rows
          .map((r) => ({ ...r, review_note: r.review_status === "revision_requested" ? r.review_note : "" }));
        return out;
      }
      out.message = (await db.query(`SELECT body FROM case_messages WHERE case_id = $1 AND kind = 'screened' ORDER BY version DESC LIMIT 1`, [a.case_id])).rows[0]?.body || "";
      out.draft = (await db.query(`SELECT body, revision, updated_at FROM response_drafts WHERE assignment_id = $1`, [a.id])).rows[0] || null;
      out.versions = (await db.query(`SELECT id, version, body, source, submitted_at, late, review_status, review_note FROM responses WHERE assignment_id = $1 ORDER BY version`, [a.id])).rows
        .map((r) => ({ ...r, review_note: r.review_status === "revision_requested" ? r.review_note : "" }));
      const rec = (await db.query(`SELECT items, version FROM recommendation_sets WHERE assignment_id = $1 ORDER BY version DESC LIMIT 1`, [a.id])).rows[0];
      out.recommendations = rec ? await Promise.all(rec.items.map(async (i) => ({ ...i, resource: await revisionData(db, i.resourceId, i.revision) }))) : [];
      out.resources = await freshness(db).then((f) => ({ status: f.status, usable: f.usable }));
      // Their questions about this SPILL and the answers (lib/domain/questions.mjs), and whether they can ask another now.
      out.questions = await unlessMissing(db, () => questions.forAssignment(db, a.id), [], "case_questions");
      out.askingOff = !(await questions.askingOn(db));
      out.canAsk = !out.askingOff && a.case_status === "cleared" && questions.LIVE.includes(a.status);
      await caseViewed(db, a.case_id, { principal, session, via: "supporter" });
      return out;
    },
  },
  "supporter.question.ask": { auth: "staff", perm: "assignment.own", async run({ db, principal, body }) { return await questions.ask(db, principal, { assignmentId: body.id, question: body.question }); } },
  "supporter.question.withdraw": { auth: "staff", perm: "assignment.own", async run({ db, principal, body }) { return await questions.withdraw(db, principal, { questionId: body.questionId }); } },

  /* Confidential concerns (lib/domain/concerns.mjs): any signed-in portal user may file one —
   * Student Supporters and Coordinators alike, since a concern can be about a Coordinator.
   * Filing is all this door does: reading and handling sit under concern.read / concern.act in
   * coordinator.mjs, and nothing about a filing is ever returned to the filer here. */
  "concern.file": { auth: "staff", perm: "portal.access", async run({ db, principal, body }) { return await concerns.file(db, principal, { about: body.about, description: body.description, followUp: body.followUp, anonymous: body.anonymous }); } },

  // Announcements › Now and Past (portal/announcements.js): only what was shown in the portal to someone like you.
  "announcements.mine": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal }) { return await pastAnnouncements(db, audienceOf(principal)); },
  },

  "policy.ai": { auth: "staff", perm: "portal.access", write: false, async run({ db, principal }) { return { required: mustAgree(principal), ...(await aiPolicy.agreement(db, principal.personId)), check: await aiPolicy.checkFor(db, principal.personId) }; } },
  /* The understanding check (the owner, 12 November 2026): graded on the server; a pass is what
   * policy.aiAgree asks for before it records a new agreement. */
  "policy.aiCheck": { auth: "staff", perm: "portal.access", async run({ db, principal, body }) { return await aiPolicy.submitCheck(db, principal, body.answers); } },
  "policy.aiAgree": { auth: "staff", perm: "portal.access", async run({ db, principal, body }) { return await aiPolicy.agree(db, principal, { version: body.version, agreed: body.agreed }); } },
  "supporter.accept": { auth: "staff", perm: "assignment.own", async run({ db, principal, body }) { const r = await asg.accept(db, principal, { assignmentId: body.id }); return { status: r.assignment.status, responseDueAt: r.assignment.response_due_at, alreadyAccepted: !!r.alreadyAccepted }; } },
  "supporter.decline": { auth: "staff", perm: "assignment.own", async run({ db, principal, body }) { await asg.decline(db, principal, { assignmentId: body.id, pauseUntil: body.pauseUntil || null }); return {}; } },
  "supporter.return": { auth: "staff", perm: "assignment.own", async run({ db, principal, body }) { await asg.returnAssignment(db, principal, { assignmentId: body.id }); return {}; } },
  "supporter.saveDraft": { auth: "staff", perm: "assignment.own", async run({ db, principal, body }) { return { draft: await resp.saveDraft(db, principal, { assignmentId: body.id, body: body.body, revision: body.revision }) }; } },
  "supporter.submit": {
    auth: "staff", perm: "assignment.own",
    async run({ db, principal, body }) {
      const r = await resp.submitResponse(db, { assignmentId: body.id, actorId: principal.personId, body: body.body, source: "portal" });
      return { version: r.version, late: r.late };
    },
  },
  "supporter.recommend": { auth: "staff", perm: "assignment.own", async run({ db, principal, body }) { const r = await resp.recommend(db, principal, { assignmentId: body.id, items: body.items }); return { version: r.version }; } },
  "supporter.availability": { auth: "staff", perm: "availability.own", async run({ db, principal, body }) { return { availability: await membership.setAvailability(db, principal, { available: !!body.available }) }; } },
  // Your own away dates: matching and reminders by hand leave you out on those days (domain/away.mjs).
  "supporter.away.add": { auth: "staff", perm: "availability.own", async run({ db, principal, body }) { return { away: await away.addAway(db, principal, { startsOn: body.startsOn, endsOn: body.endsOn }) }; } },
  "supporter.away.remove": { auth: "staff", perm: "availability.own", async run({ db, principal, body }) { return { away: await away.removeAway(db, principal, { id: body.id }) }; } },

  /* ---------------- practice (trainees and supporters) ---------------- */

  "practice.mine": {
    auth: "staff", perm: "practice.own", write: false,
    async run({ db, principal }) {
      return { attempts: (await db.query(
        `SELECT a.id, a.practice_id, a.status, a.decision_due_at, a.response_due_at, a.response_hours, a.created_at, v.title
           FROM practice_attempts a JOIN practice_scenario_versions v ON v.id = a.scenario_version_id
          WHERE a.person_id = $1 ORDER BY a.created_at DESC`, [principal.personId])).rows };
    },
  },
  "practice.get": {
    auth: "staff", perm: "practice.own", write: false,
    async run({ db, principal, body }) {
      const a = (await db.query(
        `SELECT a.*, v.title, v.body AS scenario, v.intro, r.name AS reviewer_name FROM practice_attempts a
           JOIN practice_scenario_versions v ON v.id = a.scenario_version_id LEFT JOIN people r ON r.id = a.reviewer_id WHERE a.id = $1`, [body.id])).rows[0];
      if (!a || a.person_id !== principal.personId) throw new SpillError("practice.not_yours", "not found", { status: 404 });
      const shown = a.status !== "queued";
      /* The recommendations saved before, as a live assignment's are (supporter.assignment above): coming
       * back to update them starts from the set that was saved, not from an empty one. */
      const rec = (await db.query(`SELECT items, version FROM recommendation_sets WHERE practice_attempt_id = $1 ORDER BY version DESC LIMIT 1`, [a.id])).rows[0];
      return {
        attempt: { id: a.id, practiceId: a.practice_id, status: a.status, title: a.title, reviewerName: a.reviewer_name, decisionDueAt: a.decision_due_at,
          responseDueAt: a.response_due_at, responseHours: a.response_hours, acceptedAt: a.accepted_at, approvedAt: a.approved_at },
        scenario: shown ? a.scenario : "", intro: shown ? a.intro : "",
        draft: (await db.query(`SELECT body, revision, updated_at FROM practice_drafts WHERE attempt_id = $1`, [a.id])).rows[0] || null,
        versions: (await db.query(`SELECT id, version, body, source, submitted_at FROM practice_responses WHERE attempt_id = $1 ORDER BY version`, [a.id])).rows,
        feedback: (await db.query(`SELECT decision, feedback, approved_at FROM practice_feedback WHERE attempt_id = $1 AND status = 'approved_sent' ORDER BY approved_at`, [a.id])).rows,
        recommendations: rec ? await Promise.all(rec.items.map(async (i) => ({ ...i, resource: await revisionData(db, i.resourceId, i.revision) }))) : [],
        resources: await freshness(db).then((f) => ({ status: f.status, usable: f.usable })),
      };
    },
  },
  "practice.accept": { auth: "staff", perm: "practice.own", async run({ db, principal, body }) { const r = await practice.accept(db, principal, { attemptId: body.id }); return { status: r.attempt.status, responseDueAt: r.attempt.response_due_at }; } },
  "practice.decline": { auth: "staff", perm: "practice.own", async run({ db, principal, body }) { await practice.decline(db, principal, { attemptId: body.id }); return {}; } },
  "practice.saveDraft": { auth: "staff", perm: "practice.own", async run({ db, principal, body }) { return { draft: await practice.saveDraft(db, principal, { attemptId: body.id, body: body.body, revision: body.revision }) }; } },
  "practice.submit": { auth: "staff", perm: "practice.own", async run({ db, principal, body }) { const r = await practice.submit(db, { attemptId: body.id, actorId: principal.personId, body: body.body }); return { version: r.version }; } },
  "practice.recommend": { auth: "staff", perm: "practice.own", async run({ db, principal, body }) { const r = await practice.recommendPractice(db, principal, { attemptId: body.id, items: body.items }); return { version: r.version }; } },

  /* ---------------- resources ---------------- */

  "resources.search": {
    auth: "staff", perm: "resources.browse", write: false,
    async run({ db, body }) { return await search(db, { q: body.q, category: body.category, page: body.page, pageSize: body.pageSize, approvedOnly: body.approvedOnly === true }); },
  },

  "readiness.mine": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal }) { return { readiness: await readinessFor(db, principal.personId) }; },
  },
};
