/* mailkinds.mjs — EVERY KIND OF EMAIL CONNECT SENDS, AND THE RULE EACH ONE LIVES UNDER, STATED ONCE.
 * MAIL-KIND-REGISTRY, 13 November 2026 (audit proposal C-3, approved by Nicholas the same morning).
 *
 * WHY. The "no email leaves without a press" doctrine of migration 026 was written for the welcome
 * and the announcement, and the families that joined the outbox afterwards each grew their own
 * approval rule in their own file — the volunteer switch, the invitation sending rule, the hiring
 * cycle's sender setup, three settings switches — recorded nowhere together. The kind lists were
 * kept by hand in several places and had already diverged: the Mail Center's list omitted all six
 * project kinds, so project mail could not be filtered or previewed there, and the Email pane's
 * counts and list carried the review-queue and project rows its own press refuses. This file is
 * the one statement. The sender (netlify/actions/mail.mjs), the Email pane, the Email Log, the
 * Mail Center and Email Opens all read it; the families' own constants (VOL_KINDS, INV_KINDS,
 * HIRING_MAIL_KINDS, PROJ_KINDS) and the outbox constraint (last set in full by migration 053) are held to it by
 * ops/suite_mailregistry.mjs, which fails when any of them disagrees.
 *
 * NO RULE CHANGES HERE. Each entry records the rule its kind already lives under, read from the
 * family's queueing and claim code on the day this was written; a family whose rule is to change
 * changes its own code and this entry in the same edit. The queued bulk-mail hold (migration 051,
 * on its own branch) is the next reader: it should ask this registry for a kind's mode — the
 * press and held kinds already wait for a person; the automatic kinds are the ones a hold can
 * capture — rather than keep a kind list of its own.
 *
 * WHAT AN ENTRY SAYS. family: the prefix family, or "email"/"test"/"kb" for the kinds with no
 * prefix family. mode: "press" (queued waiting; a named press in the owning pane lets it go),
 * "held" (queued waiting under the family's own review), or "automatic" (approved as queued;
 * it goes when its gate lets it). gate: the condition that must hold for the sender to take it.
 * templates: where its words live. pane: the screen that owns reviewing it. opens: whether an
 * open of it is counted — a counting picture is added at claim only to a row carrying a send,
 * and only the press sets one, so opens are counted for the welcome and the announcement alone
 * (Email Opens is reporting-only; it never changes what sends). inLog: whether the Email Log
 * shows it. wordsHeld: whether the Mail Center shows its facts but not its words. note: the
 * condition on the two families whose mode depends on a setting.
 *
 * ONE COPY, TWO PLACES. Everything between MAILKINDS:START and MAILKINDS:END is also in
 * repo/assets/js/app.js, character for character once that copy's two-space indent is taken off —
 * the MAILTPL rule (netlify/lib/mailtpl.mjs), for the same reason: the Mock answers with it.
 * ops/suite_mailregistry.mjs fails if the two copies differ by a byte. So the block is written
 * the way app.js is — var, function, no arrow, no spread — and imports nothing.
 */

/* MAILKINDS:START */
/* THE KINDS, in the outbox constraint's own order (migration 050, then each later kind in the
   order its migration added it — hir_transition and hir_volunteer last, migration 071, after onb_missing, migration 069). Every kind the sender can be
   handed has an entry below; ops/suite_mailregistry.mjs holds this list to the constraint, to
   each family's own constant, and to the claim dispatch in netlify/actions/mail.mjs. */
var MAIL_KIND_LIST = ["welcome", "announce", "test",
  "vol_confirm", "vol_change", "vol_cancel", "vol_remind", "vol_message",
  "inv_invite", "inv_remind",
  "hir_receipt", "hir_accept", "hir_reject", "hir_access", "hir_training", "hir_training_remind",
  "rpt_alert", "rem_goal", "rem_profile", "kb_alert",
  "proj_assign", "proj_due", "proj_overdue", "proj_review", "proj_request", "proj_decision", "passkey_note",
  "ev_cancel", "prob_alert", "pol_alert", "pub_notify", "ev_roster", "hir_missed_remind", "onb_missing", "hir_transition", "hir_volunteer", "rec_copy", "rec_notice", "exit_survey"];
/* THE RULES. Field order is part of the shape: mailKindRule answers a fresh object in this order,
   so both halves' replies read the same byte for byte. */
var MAIL_KIND_RULES = {
  /* THE PRESS (migration 026): queued waiting, and only a super admin on the Email Senders list
     pressing Send in the Email pane lets one go. A test is the same press with itself as the
     review: approved as it is made, addressed to the person who pressed, a day's tests capped. */
  welcome: { family: "email", mode: "press", gate: "mail-pause", templates: "mail-settings", pane: "email", opens: "counted", inLog: true, wordsHeld: false, note: "" },
  announce: { family: "email", mode: "press", gate: "mail-pause", templates: "mail-settings", pane: "email", opens: "counted", inLog: true, wordsHeld: false, note: "" },
  test: { family: "test", mode: "press", gate: "test-cap", templates: "mail-settings", pane: "email", opens: "not-counted", inLog: true, wordsHeld: false, note: "test-copy" },
  /* VOLUNTEER EMAIL: approved as queued — the switch is the approval (volunteer.mjs). The sender
     takes one only while it runs as directors@, and a confirmation or reminder respects the
     member's own reminder choices. */
  vol_confirm: { family: "vol_", mode: "automatic", gate: "vol-gate", templates: "vol-words", pane: "volunteer", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  vol_change: { family: "vol_", mode: "automatic", gate: "vol-gate", templates: "vol-words", pane: "volunteer", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  vol_cancel: { family: "vol_", mode: "automatic", gate: "vol-gate", templates: "vol-words", pane: "volunteer", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  vol_remind: { family: "vol_", mode: "automatic", gate: "vol-gate", templates: "vol-words", pane: "volunteer", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  vol_message: { family: "vol_", mode: "automatic", gate: "vol-gate", templates: "vol-words", pane: "volunteer", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  /* INVITATIONS: the sending rule in Invite Settings decides. "super", the default: queued
     waiting, and a super admin's press in Invites lets them go. "director": approved as queued —
     the director's own Email the Invite is the approval. Either way the sender takes one only
     while it runs as directors@ and the invitation is still open on the same link. */
  inv_invite: { family: "inv_", mode: "held", gate: "inv-gate", templates: "invite-words", pane: "invites", opens: "not-counted", inLog: true, wordsHeld: true, note: "inv-director" },
  inv_remind: { family: "inv_", mode: "held", gate: "inv-gate", templates: "invite-words", pane: "invites", opens: "not-counted", inLog: true, wordsHeld: true, note: "inv-director" },
  /* HIRING: approved as queued while the cycle's sender is set up (the cycle on, its sender an
     Email Sender, sending ready); until then each one waits in Hiring for a press, and a receipt
     or access link is not queued at all. The sender takes one only while it runs as directors@. */
  hir_receipt: { family: "hir_", mode: "automatic", gate: "hir-gate", templates: "hiring-cycle", pane: "hiring", opens: "not-counted", inLog: false, wordsHeld: true, note: "hir-manual" },
  hir_accept: { family: "hir_", mode: "automatic", gate: "hir-gate", templates: "hiring-cycle", pane: "hiring", opens: "not-counted", inLog: false, wordsHeld: true, note: "hir-manual" },
  hir_reject: { family: "hir_", mode: "automatic", gate: "hir-gate", templates: "hiring-cycle", pane: "hiring", opens: "not-counted", inLog: false, wordsHeld: true, note: "hir-manual" },
  hir_access: { family: "hir_", mode: "automatic", gate: "hir-gate", templates: "hiring-cycle", pane: "hiring", opens: "not-counted", inLog: false, wordsHeld: true, note: "hir-manual" },
  hir_training: { family: "hir_", mode: "automatic", gate: "hir-gate", templates: "hiring-cycle", pane: "hiring", opens: "not-counted", inLog: false, wordsHeld: true, note: "hir-manual" },
  hir_training_remind: { family: "hir_", mode: "automatic", gate: "hir-gate", templates: "hiring-cycle", pane: "hiring", opens: "not-counted", inLog: false, wordsHeld: true, note: "hir-manual" },
  hir_missed_remind: { family: "hir_", mode: "automatic", gate: "hir-gate", templates: "hiring-cycle", pane: "hiring", opens: "not-counted", inLog: false, wordsHeld: true, note: "hir-manual" },
  /* REPORT ALERTS: approved as queued while Report Alerts is on for the report's kind; no pane
     of its own — the Mail Center's Activity is where its rows are read. */
  rpt_alert: { family: "rpt_", mode: "automatic", gate: "rpt-switch", templates: "server-text", pane: "activity", opens: "not-counted", inLog: false, wordsHeld: true, note: "" },
  /* EMAIL REMINDERS: approved as queued while Email Reminders is on and the member's own
     choices allow the category; their switches and cadences are set in Email Reminders. */
  rem_goal: { family: "rem_", mode: "automatic", gate: "rem-switch", templates: "server-text", pane: "reminders", opens: "not-counted", inLog: false, wordsHeld: true, note: "" },
  rem_profile: { family: "rem_", mode: "automatic", gate: "rem-switch", templates: "server-text", pane: "reminders", opens: "not-counted", inLog: false, wordsHeld: true, note: "" },
  /* THE REVIEW-QUEUE ALERT: approved as queued while the freshness alerts are on; no pane of
     its own — the Mail Center's Activity is where its rows are read. */
  kb_alert: { family: "kb", mode: "automatic", gate: "kb-switch", templates: "server-text", pane: "activity", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  /* PROJECT MAIL: approved as queued while the board's mail is on, and checked again at claim —
     a row still waiting when the feature, the board or its mail is switched off is removed
     unsent. Its switches are the Project Dashboard's own. */
  proj_assign: { family: "proj_", mode: "automatic", gate: "proj-switch", templates: "server-text", pane: "projects", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  proj_due: { family: "proj_", mode: "automatic", gate: "proj-switch", templates: "server-text", pane: "projects", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  proj_overdue: { family: "proj_", mode: "automatic", gate: "proj-switch", templates: "server-text", pane: "projects", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  proj_review: { family: "proj_", mode: "automatic", gate: "proj-switch", templates: "server-text", pane: "projects", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  proj_request: { family: "proj_", mode: "automatic", gate: "proj-switch", templates: "server-text", pane: "projects", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  proj_decision: { family: "proj_", mode: "automatic", gate: "proj-switch", templates: "server-text", pane: "projects", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  /* PASSKEY NOTES, 13 November 2026: approved as queued, always — the email that tells a member a
     passkey was added to or removed from their account, sent from directors@. There is no switch,
     deliberately: the note is the detection control for a passkey bound silently from a hijacked
     session, and a control the watched session could switch off would not be one. No pane of its
     own — the Mail Center's Activity is where its rows are read. */
  passkey_note: { family: "passkey", mode: "automatic", gate: "sender-account", templates: "server-text", pane: "activity", opens: "not-counted", inLog: true, wordsHeld: true, note: "" },
  /* EVENT CANCELLATION (migration 055): the one email End / Cancel sends — queued, approved,
     when a director cancels an event that has not yet begun, one to each member signed up for
     it, from directors@ like the report alerts; an ended event sends nothing, ever. No switch
     of its own: the cancel press is the approval. No pane of its own — the Mail Center's
     Activity is where its rows are read. */
  ev_cancel: { family: "ev_", mode: "automatic", gate: "ev-none", templates: "server-text", pane: "activity", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  /* PROBLEM ALERTS (migration 060): the one email a burst of problems sends — approved as queued
     while Problem Alerts is on and the burst rule in netlify/actions/problems.mjs has been met,
     from directors@ like the report alerts. Its switch, threshold, window and addresses are set
     in Admin › Problem Reports. No pane of its own — the Mail Center's Activity is where its
     rows are read. */
  prob_alert: { family: "prob", mode: "automatic", gate: "prob-switch", templates: "server-text", pane: "activity", opens: "not-counted", inLog: false, wordsHeld: true, note: "" },
  /* POLICY FRESHNESS FLAGS (migration 062): the one email a freshness flag sends — approved as
     queued when the monthly check (netlify/actions/policies.mjs) finds an external policy's
     source has moved, addressed to the entry's owner, from directors@ like the report alerts.
     No switch of its own: the check is the approval, and the sender takes one only while it
     runs as directors@. No pane of its own — the Mail Center's Activity is where its rows
     are read. */
  pol_alert: { family: "pol", mode: "automatic", gate: "sender-account", templates: "server-text", pane: "activity", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  /* THE ONBOARDING FORM'S MISSING-INFORMATION EMAIL (the onboarding port, 23 November 2026,
     migration 069): approved as queued by a super admin's press in the form's own editor,
     its words drawn on the row at queue time (netlify/lib/onboarding.mjs), the sender
     taking one only while it runs as directors@ and the account is still active. */
  onb_missing: { family: "onb", mode: "automatic", gate: "sender-account", templates: "server-text", pane: "activity", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  /* WEBSITE FORM NOTICES (migration 064): the one email a website form's owning team is sent
     when an answer arrives — the workshop request to Programs first (PUBLIC-SITE-WORKSHOP-NOTIFY,
     ruled 11 November 2026). Queued approved by the public site's own signed call (publicNotify,
     netlify/actions/publicsite.mjs), which names no recipient: Connect addresses the notice to
     the team that owns the form's queue. From directors@ like the report alerts, and the sender
     takes one only while it runs as directors@. The words are held: an answer is a third party's
     own details, read in full in Website Forms, not in the mail log. No switch of its own: the
     form arriving is the approval. No pane of its own — the Mail Center's Activity is where its
     rows are read. */
  pub_notify: { family: "pub", mode: "automatic", gate: "sender-account", templates: "server-text", pane: "activity", opens: "not-counted", inLog: true, wordsHeld: true, note: "" },
  /* EVENT SIGN-UP ROSTERS (migration 067): the pair of emails an event's contact person is
     sent — 24 hours before the event starts and again 1 hour before — each listing who has
     signed up, as the list stands when the email is taken. Approved as queued while the
     roster switch in Admin › Events › Sign-Ups is on and the contact's own account choice
     allows them, from directors@ like the cancellation; a cancelled or ended event sends
     neither. No pane of its own — the Mail Center's Activity is where its rows are read. */
  ev_roster: { family: "ev_", mode: "automatic", gate: "ev-roster-switch", templates: "server-text", pane: "activity", opens: "not-counted", inLog: true, wordsHeld: false, note: "" },
  /* The import's transition email and the volunteer offer (migration 068): both ride the
     hiring family's gate and pane. The transition words are built in (server-text); the
     offer's words are the cycle's, like the acceptance's. */
  hir_transition: { family: "hir_", mode: "automatic", gate: "hir-gate", templates: "server-text", pane: "hiring", opens: "not-counted", inLog: false, wordsHeld: true, note: "hir-manual" },
  hir_volunteer: { family: "hir_", mode: "automatic", gate: "hir-gate", templates: "hiring-cycle", pane: "hiring", opens: "not-counted", inLog: false, wordsHeld: true, note: "hir-manual" },
  /* RECORDS-REQUEST, 5 December 2026: the two records-request kinds (netlify/actions/
     records.mjs, recordsClaimable). rec_copy carries the member's own records to the
     member's own address; rec_notice carries the outcome of their request. Both are
     rendered at queue time from srv: copy keys and approved as queued; the sender takes
     them only while it runs as directors@. Their words are the member's own records or
     the outcome of their own request, so the Mail Center shows the row, never the body:
     wordsHeld, like the exit survey's. */
  rec_copy: { family: "rec_", mode: "automatic", gate: "records-gate", templates: "server-text", pane: "records", opens: "not-counted", inLog: true, wordsHeld: true, note: "" },
  rec_notice: { family: "rec_", mode: "automatic", gate: "records-gate", templates: "server-text", pane: "records", opens: "not-counted", inLog: true, wordsHeld: true, note: "" },
  /* THE EXIT SURVEY EMAIL (migration 074, 29 November 2026): the one email an exit survey
     send makes — queued approved in the same press, because the admin's confirmation prompt
     is the approval, and taken by the sender only while it runs as directors@ and the survey
     is still open (netlify/actions/exitsurvey.mjs, exitClaimable). Its words are the survey's
     own, set in Admin › Exit Surveys; the link it carries is the person's alone, so the words
     are held — the Mail Center shows the row, never the body. */
  exit_survey: { family: "exit_", mode: "automatic", gate: "exit-gate", templates: "exit-words", pane: "exitsurveys", opens: "not-counted", inLog: true, wordsHeld: true, note: "" },
};
/* One kind's rule, as a fresh object in the entry's field order, or null for a kind that is
   not a kind. This is what the Mail Center's replies carry, so the screen that reviews an
   email can say which rule covers it. */
function mailKindRule(kind) {
  var r = MAIL_KIND_RULES[kind];
  if (!r) return null;
  return { family: r.family, mode: r.mode, gate: r.gate, templates: r.templates, pane: r.pane,
           opens: r.opens, inLog: r.inLog, wordsHeld: r.wordsHeld, note: r.note };
}
/* The kinds whose entry carries one value in one field, in the list's order: the Email pane's
   kinds are mailKindsWhere("pane", "email"); the kinds Email Opens counts are
   mailKindsWhere("opens", "counted"). */
function mailKindsWhere(field, value) {
  return MAIL_KIND_LIST.filter(function (k) { return MAIL_KIND_RULES[k][field] === value; });
}
/* The prefix families with more than one kind, in the list's order — the Mail Center's family
   filters. A one-kind family (rpt_alert) is filtered by its kind, not by a family. */
function mailKindFamilies() {
  var counts = {}, out = [];
  MAIL_KIND_LIST.forEach(function (k) { var f = MAIL_KIND_RULES[k].family; counts[f] = (counts[f] || 0) + 1; });
  MAIL_KIND_LIST.forEach(function (k) {
    var f = MAIL_KIND_RULES[k].family;
    if (f.charAt(f.length - 1) === "_" && counts[f] > 1 && out.indexOf(f) === -1) out.push(f);
  });
  return out;
}
/* The kinds the Mail Center's Try Again serves directly (CF-37): automatic kinds outside the
   Email pane whose dedupe keys are stable, so a failed send stays failed until a person queues
   it again. proj_due and proj_overdue are not here — their dedupes are date-keyed, so a later
   sweep queues a fresh row on its own — and prob_alert is not here: the burst rule in
   netlify/actions/problems.mjs manages its own way back. This list lives here, with the rest
   of the kinds, so the sender and the screens name it rather than keeping copies. */
const MAIL_REQUEUE_KINDS = ["pol_alert", "passkey_note", "proj_assign", "proj_review", "proj_decision", "proj_request", "rec_copy", "rec_notice"];
/* MAILKINDS:END */

export {
  MAIL_KIND_LIST, MAIL_KIND_RULES, mailKindRule, mailKindsWhere, mailKindFamilies, MAIL_REQUEUE_KINDS,
};
