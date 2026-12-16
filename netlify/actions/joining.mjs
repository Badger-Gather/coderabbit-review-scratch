/* joining.mjs — ONBOARDING (3 December 2026). Everyone who has joined and is
 * not fully set up yet, in one list, on the pattern of Badger SPILL's
 * Onboarding: stage folds, each person with their stage, the days since their
 * last action, their account state, and the one next step.
 *
 * The list is derived, never stored — the stage rule is
 * netlify/lib/joining.mjs, and the evidence is the records Connect already
 * keeps:
 *   - the hiring path: public_form_submissions + hiring_application_state +
 *     account_invites, read the way adminHiringPipeline reads them, so an
 *     accepted applicant stands here from the decision until their account
 *     clears every stage of the one rule below;
 *   - invitations made any other way: the open rows of account_invites whose
 *     address has no account yet;
 *   - everyone with an account: people, signins, sessions, acceptances and
 *     the account's own must_change flag — the same flag the sign-in flow
 *     enforces — then the steps the real process runs next, each on its own
 *     evidence: this year's onboarding form filing (onboarding_responses),
 *     this year's RRR completion (rrr_completions), the hiring session's
 *     attendance for an applicant, and Connect's own assigned training
 *     (assignedTrainingDone).
 *
 * Every account is judged by the one stage rule, bound applicants included:
 * an applicant the hiring bar calls onboarded can still owe the form, RRR or
 * Connect training, because that bar never asked about them for everyone.
 *
 * THIS FILE ONLY READS — its own statements are SELECTs. (Two helpers it
 * calls keep their own housekeeping, as they do for every caller: the
 * notice store seeds the shipped version on an empty store, and the
 * training plan seeds its built-ins; both write inside asMaintenance and
 * neither was introduced here.) Each row names the next step as a call to
 * an action that already exists — adminInviteCreate, adminInviteAct,
 * adminAssignHiringTraining — and the client makes that call; no send
 * path is built here.
 *
 * Scoping follows the surfaces the evidence comes from: hiring rows by the
 * forms read permission (readableForms, as the Pipeline), invitation rows
 * by canSeeInvite (as Pending Invites), people rows by the admin tier
 * itself (as People). Super-tier accounts (super and webadmin) are not
 * listed: they run the portal, and no invitation can make one. */

import { sql } from "../lib/db.mjs";
import { isSuperTier, WEB_ADMIN_TIER } from "../lib/store.mjs";
import { readEvents } from "../lib/evstore.mjs";
import { mailIsAddress } from "../lib/mailtpl.mjs";
import { HIRING_APPLICATION_FORMS, hiringStage, trainingEvent } from "../lib/hiring-lifecycle.mjs";
import { JOINING_STAGES, joiningStage } from "../lib/joining.mjs";
import { invCanInvite } from "../lib/invitecore.mjs";
import { currentNoticeVersion, latestAcceptances } from "../lib/notice.mjs";
import { currentOnboardingForm } from "../lib/onboarding.mjs";
import { rrrDoneMap } from "../lib/rrr.mjs";
import { exemptionUsernamesForLabel } from "../lib/exemptions.mjs";
import { readableForms } from "./publicsite.mjs";
import { canSeeInvite } from "./invites.mjs";
import { assignedTrainingDone } from "./training.mjs";

const ok = extra => ({ ok: true, ...extra });
const iso = v => (v ? new Date(v).toISOString() : "");
const latest = (...vals) => vals.filter(Boolean)
  .reduce((best, v) => (!best || new Date(v) > new Date(best) ? v : best), null);

export const joiningRoutes = {
  adminOnboarding: { tier: "admin", async run({ session }) {
    const rows = [];
    const counts = Object.fromEntries(JOINING_STAGES.map(s => [s, 0]));
    const push = row => { counts[row.stage]++; rows.push(row); };
    const superAdmin = isSuperTier(session.t);
    /* The resend press exists only where adminInviteAct would allow it: the
       invitation is the caller's to see, the caller's tier may invite that
       tier, and a held invitation is a super admin's to resend. Any other
       row falls back to opening the record. */
    const canResend = inv => canSeeInvite(session, inv) && invCanInvite(session.t, inv.tier)
      && (inv.state === "sent" || superAdmin);

    /* Everyone with an account, loaded first: an open invitation for an
       address that already has one is the account's business, not this
       list's. Inactive accounts are not listed — they are not setting up.
       Every account's address is kept separately, active or not: an
       invitation step is only offered where no account stands at all. */
    const people = await sql`
      SELECT username, name, tier, must_change, created_at, updated_at
        FROM people WHERE active AND tier <> 'super' AND tier <> ${WEB_ADMIN_TIER} ORDER BY created_at, username`;
    const usernames = people.map(p => p.username);
    const haveAccount = new Set(usernames);
    const anyAccount = new Set((await sql`SELECT username FROM people`).map(r => r.username));
    const openAddresses = new Set((await sql`
      SELECT DISTINCT username FROM account_invites WHERE state IN ('sent', 'held')`).map(r => r.username));

    /* ---- the hiring path ---- */
    const bound = new Map();        /* username -> { ref, form, ownEvent, cycleEvent, trainingCompleted } */
    const claimedInvites = new Set();
    const only = await readableForms(session);
    const forms = HIRING_APPLICATION_FORMS.filter(f => !only || only.includes(f));
    if (forms.length) {
      const apps = await sql`
        SELECT s.ref, s.form, s.status, s.received_at AS "receivedAt",
               s.answers->>'name' AS name, s.answers->>'applicant' AS "applicantName",
               s.answers->>'email' AS email, s.updated_at AS "submissionUpdatedAt",
               COALESCE(st.decision, 'pending') AS decision,
               COALESCE(st.account_username, '') AS "accountUsername",
               st.training_event_id AS "ownEvent",
               cfg.settings->>'trainingEventId' AS "cycleEvent",
               cfg.settings->>'onboardingRequired' AS "onboardingRequired",
               st.decided_at AS "decidedAt", st.updated_at AS "stateUpdatedAt",
               (SELECT MAX(i.created_at) FROM account_invites i WHERE i.source_ref = s.ref) AS "inviteCreatedAt",
               (SELECT MAX(i.completed_at) FROM account_invites i WHERE i.source_ref = s.ref) AS "inviteCompletedAt",
               (SELECT MAX(a.confirmed_at) FROM hiring_training_attendance a WHERE a.ref = s.ref) AS "attendanceAt",
               EXISTS(SELECT 1 FROM account_invites i WHERE i.source_ref = s.ref AND i.state IN ('sent', 'held')) AS "openInvite",
               EXISTS(SELECT 1 FROM hiring_training_attendance a WHERE a.ref = s.ref AND a.completed
                        AND a.event_id = COALESCE(st.training_event_id, cfg.settings->>'trainingEventId')) AS "trainingCompleted"
          FROM public_form_submissions s
          LEFT JOIN hiring_application_state st ON st.ref = s.ref
          LEFT JOIN hiring_lifecycle_settings cfg ON cfg.cycle_id = s.cycle_id
         WHERE s.form = ANY(${forms})
         ORDER BY s.received_at, s.ref`;
      const accepted = apps.filter(a => a.decision === "accepted" || a.decision === "volunteer");
      const openInvites = accepted.length ? await sql`
        SELECT DISTINCT ON (source_ref) id, source_ref, state, tier, created_by
          FROM account_invites
         WHERE source_ref = ANY(${accepted.map(a => a.ref)}) AND state IN ('sent', 'held')
         ORDER BY source_ref, created_at DESC` : [];
      const invByRef = new Map(openInvites.map(i => [i.source_ref, i]));
      for (const a of accepted) {
        /* The binding counts only while the account it names is there to be
           set up: a binding to an account that has gone, or been switched
           off, leaves the applicant standing where the gap is — no account
           yet — not nowhere. (The Pipeline keeps its own reading of the
           binding; this screen lists people, and there is no person.) */
        const boundAccount = a.accountUsername && haveAccount.has(a.accountUsername) ? a.accountUsername : "";
        /* hiringStage is consulted only for the unbound distinction below —
           invited, or still waiting on the invitation. Its onboarded end is
           not this screen's bar any more: a bound applicant is judged by the
           people loop under the one stage rule, which asks about this year's
           form, RRR and Connect training as well as the session, so the
           form fact is passed as not-filed and the answer for a bound
           applicant is never read. */
        const stage = hiringStage({ decision: a.decision, submissionStatus: a.status, accountUsername: boundAccount,
          openInvite: a.openInvite, ownTraining: !!a.ownEvent, trainingCompleted: a.trainingCompleted,
          onboardingRequired: a.onboardingRequired === "true", onboardingComplete: false });
        const lastActionAt = iso(latest(a.receivedAt, a.submissionUpdatedAt, a.decidedAt, a.stateUpdatedAt,
          a.inviteCreatedAt, a.inviteCompletedAt, a.attendanceAt));
        const name = a.name || a.applicantName || "", email = String(a.email || "").trim();
        if (!boundAccount) {
          if (stage === "invited") {
            const inv = invByRef.get(a.ref);
            if (inv) claimedInvites.add(inv.id);
            push({ kind: "application", stage: "invited", name, email, accountState: "none", lastActionAt,
              href: "#/admin/hiring/" + a.form, ref: a.ref, form: a.form,
              step: inv && canResend(inv) ? { kind: "resend", inviteId: inv.id } : { kind: "open" } });
          } else {
            /* The invitation step is offered only where adminInviteCreate
               would take it: the caller may invite a member, the answers
               carry an address that is one, and no account and no open
               invitation already stands at that address. */
            const canInvite = invCanInvite(session.t, "member") && mailIsAddress(email)
              && !anyAccount.has(email.toLowerCase()) && !openAddresses.has(email.toLowerCase());
            push({ kind: "application", stage: "accepted", name, email, accountState: "none", lastActionAt,
              href: "#/admin/hiring/" + a.form, ref: a.ref, form: a.form,
              step: canInvite ? { kind: "invite" } : { kind: "open" } });
          }
        } else bound.set(boundAccount, { ref: a.ref, form: a.form, ownEvent: a.ownEvent || "", cycleEvent: a.cycleEvent || "",
          trainingCompleted: !!a.trainingCompleted });
      }
    }

    /* ---- invitations made any other way ---- */
    const openRows = await sql`
      SELECT id, username, name, tier, state, created_by, created_at
        FROM account_invites WHERE state IN ('sent', 'held') ORDER BY created_at, id`;
    for (const inv of openRows) {
      if (claimedInvites.has(inv.id) || haveAccount.has(inv.username)) continue;
      if (!canSeeInvite(session, inv)) continue;
      push({ kind: "invitation", stage: "invited", name: inv.name || "", email: inv.username,
        accountState: "none", lastActionAt: iso(inv.created_at), href: "#/admin/invites",
        step: canResend(inv) ? { kind: "resend", inviteId: inv.id } : { kind: "open" } });
    }

    /* ---- everyone with an account ---- */
    const signedIn = new Set(), lastSignin = new Map();
    if (usernames.length) {
      for (const r of await sql`SELECT username, MAX(ts) AS last FROM signins WHERE ok AND username = ANY(${usernames}) GROUP BY username`) {
        signedIn.add(r.username); lastSignin.set(r.username, r.last);
      }
      for (const r of await sql`SELECT DISTINCT username FROM sessions WHERE username = ANY(${usernames})`)
        signedIn.add(r.username);
    }
    const inviteDone = new Map();
    if (usernames.length)
      for (const r of await sql`SELECT username, MAX(completed_at) AS done FROM account_invites WHERE state = 'completed' AND username = ANY(${usernames}) GROUP BY username`)
        inviteDone.set(r.username, r.done);
    const acceptedMap = await latestAcceptances(usernames);
    const currentVersion = await currentNoticeVersion();
    /* This year's form filings and RRR completions, read in batch for the
       whole list. The two stages speak of the same year — the onboarding
       form's own year label — so they turn over together (netlify/lib/
       rrr.mjs carries the reasoning). */
    const formYear = (await currentOnboardingForm()).year;
    const filedSet = new Set(), lastFiling = new Map();
    if (usernames.length)
      for (const r of await sql`SELECT username, BOOL_OR(complete) AS filed, MAX(submitted_at) AS last
            FROM onboarding_responses WHERE year = ${formYear} AND username = ANY(${usernames}) GROUP BY username`) {
        if (r.filed) filedSet.add(r.username);
        lastFiling.set(r.username, r.last);
      }
    const rrrMap = await rrrDoneMap(usernames, formYear);
    /* The year's exemptions, in the same batch shape: the exemption covers RRR, so
       an exempt member satisfies this step — the stage machine has no exempt stage,
       and leaving them held here would read as missing, which an exemption is not. */
    const exemptSet = await exemptionUsernamesForLabel(formYear);
    /* The training sessions named on the rows that wait on one. */
    const eventIds = [...new Set([...bound.values()].flatMap(b => [b.ownEvent, b.cycleEvent]).filter(Boolean))];
    const events = new Map();
    if (eventIds.length)
      for (const e of await readEvents()) { const v = trainingEvent(e); if (eventIds.includes(v.eventId)) events.set(v.eventId, v); }

    for (const p of people) {
      const b = bound.get(p.username);
      const acc = acceptedMap.get(p.username);
      const noticeAccepted = !!acc && String(acc.version || "") === String(currentVersion || "");
      const isIn = signedIn.has(p.username);
      const setupFinished = !p.must_change;
      /* The later steps are asked only once the earlier ones stand, in the
         order the rule asks them: the form filing and the RRR completion are
         set lookups; the session is the bound applicant's attendance record
         (nobody else has one to be judged by, so for them the step reads
         satisfied); Connect's own training is the one read with a cost, so
         it runs only for a person who has cleared everything before it. */
      const ready = isIn && noticeAccepted && setupFinished;
      const formFiled = ready && filedSet.has(p.username);
      const rrrDone = ready && (rrrMap.has(p.username) || exemptSet.has(p.username));
      const sessionAttended = b ? b.trainingCompleted : true;
      let connectTrainingDone = false;
      if (ready && formFiled && rrrDone && sessionAttended)
        connectTrainingDone = await assignedTrainingDone(p.username);
      const stage = joiningStage({ hasAccount: true, signedIn: isIn, noticeAccepted, setupFinished,
        formFiled, rrrDone, sessionAttended, connectTrainingDone });
      if (stage === "onboarded") continue;
      let step = { kind: "open" }, training = null;
      if (stage === "session" && b) {
        const own = b.ownEvent ? events.get(b.ownEvent) : null;
        if (own) training = { name: own.name, date: own.date, start: own.start };
        if (!b.ownEvent && b.cycleEvent) step = { kind: "assign", ref: b.ref, eventId: b.cycleEvent };
      }
      push({ kind: "person", stage, name: p.name || "", email: p.username, accountState: "active",
        lastActionAt: iso(latest(p.created_at, p.updated_at, lastSignin.get(p.username),
          acc ? acc.acceptedAt : null, inviteDone.get(p.username),
          lastFiling.get(p.username), rrrMap.has(p.username) ? rrrMap.get(p.username).at : null)),
        href: "#/admin/person/" + p.username, username: p.username, step, training });
    }

    const order = new Map(JOINING_STAGES.map((s, i) => [s, i]));
    rows.sort((a, b2) => order.get(a.stage) - order.get(b2.stage)
      || (a.lastActionAt < b2.lastActionAt ? -1 : a.lastActionAt > b2.lastActionAt ? 1 : 0)
      || (a.name || a.email).localeCompare(b2.name || b2.email));
    return ok({ stages: JOINING_STAGES, counts, rows, total: rows.length });
  } },
};
