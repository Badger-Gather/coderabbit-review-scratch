/* joining.mjs — THE ONBOARDING STAGE RULE (3 December 2026).
 *
 * One question, asked of the evidence Connect already keeps: a person has
 * joined — through a hiring cycle, an invitation, a roster import, the People
 * sheet, by hand — and is not yet fully set up. Where do they stand?
 *
 *   accepted  a hiring decision is made (accepted, or a volunteer award) and
 *             no invitation is open and no account is bound: the invitation
 *             has not been sent. (hiringStage's `decided`, named for what is
 *             missing, as this screen names every stage.)
 *   invited   an invitation is open — sent or held — and no account exists yet.
 *   account   the account exists and nobody has signed in with it: no
 *             successful row in signins and no session.
 *   signin    they have signed in, and their newest acceptance of the privacy
 *             notice is not the current version.
 *   notice    the notice is accepted and setup is not finished: the account's
 *             own must_change flag still stands. That flag is the portal's own
 *             mark — setOwnPassword clears it when the person sets their own
 *             password, and a Google sign-in clears it when it retires the
 *             starting password (GOOGLE-RETIRE, 15 November 2026) — so this
 *             stage reads the flag, never an inference from how they signed in.
 *   form      setup is finished and this year's onboarding form is not filed.
 *             The form stage is for everyone, not only hiring applicants
 *             (Nicholas's ruling, 3 December 2026): the evidence is the
 *             person's own complete filing for the current year
 *             (onboardingFiledComplete's fact, read in batch by the read).
 *             Before this ruling a missing filing was folded into the old
 *             training stage, where it read as a training problem.
 *   rrr       the form is filed and RRR — Recognize, Respond, Refer, the
 *             University's Canvas course — is not done for this program year.
 *             The evidence is the rrr_completions record (netlify/lib/rrr.mjs):
 *             the person's filed completion screenshot, or an admin's
 *             spreadsheet upload that matched their email address.
 *   session   RRR is done and the in-person training session was not
 *             attended. The evidence is the hiring cycle's attendance record
 *             (the trainingCompleted fact), which exists only for people who
 *             came through a cycle; for everyone else the read reports this
 *             step satisfied, because Connect holds no attendance record to
 *             judge them by and a stage may only rest on stored evidence.
 *   training  the session is behind them (or does not apply) and Connect's
 *             own assigned training items are not all done:
 *             assignedTrainingDone, as before.
 *   onboarded every step is done. The screen lists nobody at this stage: it
 *             exists so the rule can say "finished" and the read can drop
 *             the row.
 *
 * The order is the order the real process runs: the form is filed before
 * training, so the form stage stands before the training stages (his ruling,
 * 3 December 2026). The old single "setup" stage measured the last three of
 * these under one name; they are separate stages now because they are
 * separate steps, proven by separate evidence.
 *
 * The rule is pure — evidence in, stage out — the way hiringStage is, so the
 * suite (ops/joining.test.mjs) can walk every crossing without a database.
 * The read that gathers the evidence is netlify/actions/joining.mjs. */

export const JOINING_STAGES = ["accepted", "invited", "account", "signin", "notice", "form", "rrr", "session", "training"];
export const JOINING_DONE = "onboarded";

export function joiningStage(e) {
  if (!e.hasAccount) {
    if (e.openInvite) return "invited";
    if (e.decision === "accepted" || e.decision === "volunteer") return "accepted";
    return "invited";
  }
  if (!e.signedIn) return "account";
  if (!e.noticeAccepted) return "signin";
  if (!e.setupFinished) return "notice";
  if (!e.formFiled) return "form";
  if (!e.rrrDone) return "rrr";
  if (!e.sessionAttended) return "session";
  if (!e.connectTrainingDone) return "training";
  return JOINING_DONE;
}
