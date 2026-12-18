# Communications matrix

Every email SPILL can send, who receives it, what releases it, and what stops it. All of them go
through one queue (`netlify/lib/mail/queue.mjs`) with a unique dedupe key, so a retry, a double press
or two coordinators acting at once can never produce a second copy. Nothing leaves while the mail
mode is **paused**, or while `SPILL_SENDING_ENABLED` is off; in **test** mode only template tests and
fictional test SPILLs are released. Templates are editable (Portal › Website & email); recipients,
release rules and deadlines are not part of a template.

Every email carries its own **email ID** (`OM-` and ten characters) on the last line, under the
footer: the same ID the portal shows beside it (an applicant's or a SPILL's *Emails*, the Mail
Queue), so anyone can quote it and it can be found again (More › Mail › Mail Queue › *Find an email by its ID*). The
label in front of it ("Email ID") is editable under *Every email* in the email editor; the ID is not.

Before a coordinator does anything that emails someone (invite, decline, attendance, moving a session,
a new link, offers, a revision request, a deadline change, a cancellation, the final response), a
pop-up shows each email exactly as it will arrive, who it goes to and when, with Send and Cancel. The
server runs the action, renders what it would send and rolls everything back; nothing is saved until
Send (`netlify/lib/mail/preview.mjs`). Membership's pop-ups (invite, attendance, a changed session, a new link,
the imported applicants' emails, reminders) also offer **Hold**: the emails are queued as **held** and wait on
More › Mail › Held Mail, marked *Held*, until someone looks at them and presses Release (each keeps its own time and
every pre-send check) or Discard (`netlify/lib/domain/held-mail.mjs`).

More › Mail › Reminders lists everyone who needs a reminder in three processes, with when each was last reminded:
**Applications** (choose a session, training, missed training), **Onboarding** (forms, Connect, a practice SPILL
waiting on a decision or a response, this year's steps) and **SPILL Responses** (a SPILL offered and not decided, or
accepted and not answered). Each process has one **Send N Reminders** button that sends everyone in it who needs one;
Applicants, People and SPILLs carry the same button at the top, and an applicant's or Student Supporter's page has
its own in the journey's *Next* box, glowing while one is due. One, a ticked few or a whole type can still be sent. Someone is left out, with the reason,
while a reminder like it is already booked (an automatic one, whenever it goes), one went within `reminders.gap_hours` (12;
Settings › Reminders), or the SPILL was offered less than two hours ago. The queue stands down a second reminder of
the same kind to the same person about the same SPILL inside that gap however it was made, automatic or by hand
(`netlify/lib/mail/reminder-gap.mjs`); 0 switches that off. By hand a type goes to a person at most once a day; the
server reads again who needs it when it sends.

"Suppressed" means the message was not sent because the situation no longer called for it; it is
recorded separately from a failure. Every message to a person is also suppressed when that person's
intranet account is inactive or no longer in SPILL — except the two account-end emails
(`account_removed`, `account_graduated`), which exist to reach the person whose account has just
ended; they stand down only if the account has its standing back before they go. Test messages go
only to designated test recipients at `@wisc.edu` or `@badgersupports.org`.

| Template (`site/shared/email-templates.mjs`) | Recipient | Released by | Suppressed when | Contains |
|---|---|---|---|---|
| `intake_confirmation` | SPILLer | **Automatic**, only after the SPILL, its encrypted identity mapping and the confirmation are committed in one transaction | identity purged before sending | SPILL ID, received time, what happens next, "if you didn't send this, reply", crisis line. **Never** the SPILL text |
| `assignment_offer` (initial or replacement) | one supporter (individual email, no group list) | **Response Coordinator approves dispatch** for that exact assignment | the case is flagged; the assignment was cancelled; the supporter's intranet account became inactive | assignment ID, decision deadline (12 h from sending; a deadline that would fall in the overnight window moves to the window's end), response window length (24/36/48 h, fixed at dispatch), the **screened** SPILL (setting `offers.include_message_in_email`), portal link, email-reply instructions |
| `assignment_accepted` | supporter | **Automatic** on acceptance | case flagged; assignment cancelled | exact response deadline (starts at acceptance) |
| `decision_reminder` | supporter | **Automatic**, 4 h before the decision deadline (setting `reminders`); a coordinator by hand from the SPILL or More › Mail › Reminders | already decided; deadline changed since queued; case flagged or completed | decision deadline |
| `response_reminder` | supporter | **Automatic**, 6 h before the response deadline; a coordinator by hand from the SPILL or More › Mail › Reminders | response submitted; deadline changed; case flagged or completed | response deadline |
| `revision_request` | supporter | **Response Coordinator's** "Request revision" (with the specific feedback) | response resubmitted; case flagged | feedback |
| `deadline_changed` | supporter | **Response Coordinator** changes a deadline | case flagged | new deadline |
| `assignment_cancelled` | supporter | **Response Coordinator** cancels with "let them know" ticked; the final send also closes every other open assignment on the SPILL and tells each supporter the offer reached | — | assignment ID only |
| `supporter_paused` | supporter | **Automatic** when the supporter's offers pause after the set number of declines in a row (setting `matching.decline_pause_at`) | the supporter is already unavailable; the decline was on a test SPILL | that offers are paused and how they turn back on (their own switch, or a coordinator when the pause is coordinator-clear). **Never** SPILL content; not a disciplinary message |
| `forms_redo` | supporter | **Coordinator** (case.match) asks the supporter to fill in a matching form again — from the Forms pop-up, or the Membership list in bulk — previewed before it goes | a request for that form already stands (nothing more is queued); the account is inactive or removed | the form or forms to fill in again, and the link to My forms. **Never** SPILL content |
| `practice_assignment` | trainee | **Coordinator selects trainees, previews and presses Send** (portal or workbook dialog); never on readiness alone | attempt cancelled before sending | Practice ID, the owner's introduction with generated deadlines, the scenario, portal link, reply instructions, reviewer and contact |
| `practice_accepted` | trainee | **Automatic** on acceptance | attempt cancelled | exact practice response deadline |
| `practice_decision_reminder`, `practice_response_reminder` | trainee | **Automatic** on the reminder schedule; whoever sends practice SPILLs, by hand from More › Mail › Reminders | action already done; deadline changed | deadline |
| `practice_feedback` | trainee | **Reviewing Response Coordinator approves this specific feedback** after previewing it | trainee already resubmitted | feedback |
| `practice_approved` | trainee | **Automatic** after the practice approval is recorded | — | approval; says Membership still has to approve activation. **Does not** say "registered" |
| `activation_confirmation` | new Student Supporter | **Automatic only after Membership records the activation** | — | SSID, program year — "You're a registered Student Supporter!" |
| `account_removed` | the person whose account was removed | **Automatic** when an intranet record removes a person SPILL already holds from SPILL | the account has its standing back before it goes | the removal, and that they can no longer sign in to the portal |
| `account_graduated` | the person marked graduated | **Automatic** when an intranet record marks them graduated as their standing ends | the account is active again before it goes | the graduation, that the account is closed and they can no longer sign in to the portal |
| `final_response` | SPILLer | **Response Coordinator approves this exact package** (content hash) and presses Send; rechecked at dispatch | case flagged; package changed since approval; identity purged (then it fails as "Identity mapping purged") | the three approved responses, the approved resources with notes, private link (expires; setting `recipient.invitation_days`), one-time-support explanation, crisis line |
| `recipient_link` | SPILLer (address on file only) | SPILLer asks from an expired link or the lost-link form (max 3 per SPILL per day) | identity purged | a fresh private link |
| `leadership_alert` | everyone confirmed to read flagged SPILLs (the Associate Directors) | **Automatic** when a SPILL is flagged | — | SPILL ID, flag time, protected portal link. **Never** the SPILL, the reason or any identity |
| `coordinator_notice` | each confirmed Response Coordinator | **Automatic**, at most daily per SPILL | — | SPILL ID and a sentence (e.g. fewer than three responses possible with what is in flight; an offer could not be sent) |
| `strike_threshold_alert` | each confirmed holder of `case.match` (the coordinator audience of the notices) | **Automatic** when a strike brings a supporter's count this program year to the number set in Settings (`matching.strikes_alert_at`), and only while strike recording is on (`matching.strikes_enabled`) | the strike switch off; a strike that does not bring the year's count to the set number (lowering the number afterwards does not alert for strikes already recorded) | the supporter's name, the strike count and a link to the supporter's record. **Never** SPILL content — and it applies nothing: no suspension, pause or restriction follows from it |
| `question_asked` | the SPILL's coordinator, or, while nobody is working on it, everyone who can manage its offers (`case.dispatch`); never the one who asked | **Automatic** when a Student Supporter asks a question from their assignment (Questions for the Coordinators; at most 3 open on one assignment). Not the Flag: the SPILL stays where it is (`netlify/lib/domain/questions.mjs`) | answered or withdrawn before it goes; the SPILL flagged | SPILL ID, assignment ID, link to the SPILL's questions. **Never** the question, which may quote the SPILL |
| `question_answered` | the Student Supporter who asked | **Automatic** when a coordinator answers it (after the preview) | the SPILL flagged; the assignment cancelled | assignment ID, link to the assignment. **Never** the question or the answer. Its own reply token, so a reply is never read as their response: it lands in Replies & exceptions |
| `application_received` | applicant | **Automatic** when an application arrives and review is manual | — | what happens next; private link to `/join/` |
| `application_invited` | applicant | **Automatic** on applying when review is auto, or **Membership** presses Invite with "email them" ticked | no longer invited when it falls due | the training session (name, when, where); private link |
| `training_changed` | applicant | the applicant changes session on `/join/`, or **Membership** moves them with "email them" ticked | no longer invited | the new session; private link |
| `training_reminder` | applicant | **Automatic**, `applications.reminder_hours` (24) before the session | the session changed since it was queued; attendance already recorded; no longer invited | the session; private link |
| `forms_open` | applicant | **Automatic** when Membership marks them as attended | attendance undone | the forms are open; private link |
| `forms_reminder` | applicant | **Automatic**: up to `applications.nudge_max` (3) reminders, `applications.nudge_days` (7) apart, counted from training | every required form is in; attendance undone; no longer invited | private link |
| `training_missed` | applicant | **Membership** marks them as missed training, or **SPILL** does `applications.missed_after_days` (5; 0 = never) after their session ended if they weren’t checked in and no training or form is on record (once per person and session; Came or Reset on their page undoes it and SPILL never marks them again for that session): one now, then up to `applications.nudge_max` reminders `applications.nudge_days` apart | they chose another session on `/join/` or were moved; attendance changed; no longer invited | "we missed you", choose another session; private link |
| `connect_setup` | applicant | **Automatic** once the intranet has made their Badger Supports Connect account, asked for the moment the request commits, with the worker as the fallback (`applications.connect_accounts` "auto": when the forms are done; "manual": Membership's *Make Connect account*) | no longer invited | set a password and sign in; private link to `/join/` |
| `connect_existing` | applicant | **Automatic** instead of `connect_setup` when they already had a Connect account (it is linked, not made) | no longer invited | sign in with the account they have; portal link |
| `connect_reminder` | applicant | **Automatic**: up to `applications.nudge_max`, `applications.nudge_days` apart, after either of the two above | they have signed in to SPILL; no longer invited; the account step no longer applies | private link (or portal link) |
| `application_account_exists` | the existing account's own address (the person SPILL holds, never what was typed into the form) | **Automatic** when someone applies with the address of an active Badger SPILL account; no application is made, and the apply page answers exactly as it always does. At most once a day for each account | the account is switched off or no longer on SPILL | they already have an account; portal link to sign in. Never anything from the form |
| `application_declined` | applicant | **Membership** presses Decline with "email them" ticked | — | no link |
| `applicant_link` | applicant (address on file only) | applying again with the same address, an expired link or the lost-link form (max 3 per applicant per day); **Membership**'s *Send a new link* | withdrawn | a fresh private link |
| `applications_digest` | each Membership Coordinator | **Automatic**, once a day from the morning hour (`mail.morning_hour`, 9 a.m. unless changed), only when applications arrived | — | how many arrived and how many wait for review; portal link. No names |
| `application_transition` | imported applicant (from the old Google Form) | **Membership** by hand: Send Transition Email, at the top of the Applicants list and in Applicants › Imported Applications, once each (shown first, then the word *send* typed, or held) | withdrawn or declined; training and every onboarding form already on record | their application has moved to SPILL; private link to their onboarding page |
| `application_reminder` | applicant | **Membership** by hand: Applicants › Imported Applications, More › Mail › Reminders or the applicant's page (at most once a day each) | no longer waiting to choose a session; withdrawn | private link to choose a session |
| `requirements_reminder` | returning or onboarding Student Supporter | **Membership** by hand: More › Mail › Reminders or the person's page (at most once a day each) | no steps left this year | the steps still to do this program year; portal link |
| `supporter_transition` | each Student Supporter active this program year | **Membership** by hand: Send Transition Email, at the top of Membership › Active Supporters, once each (shown first, then the word *send* typed, or held) | suspended; no longer Active this program year | Badger SPILL has moved to its own website; they sign in with their Badger Supports Connect account; portal link |
| `portal_update` | each Student Supporter active this program year | **Membership** by hand: Send Email, at the top of Membership › Active Supporters, once each (shown first, then the word *send* typed, or held) | suspended; no longer Active this program year | the portal has changed: Leadership Opportunities in Your Account, shorter wording across the portal, times in Central time; portal link |
| `custom_email` | the audience the writer picks in Mail › Write an Email: active Student Supporters, Coordinators and the Associate Director, or applicants still on their way | **By hand** in Mail › Write an Email, by whoever may already write to that audience (shown first, then the word *send* typed, or held); a new email is saved as a template as it is sent | the recipient no longer belongs to the audience: suspended, switched off, no longer Active this year, no longer a coordinator, or an application withdrawn or decided | whatever the writer wrote: subject, heading, body and an optional button; the recipient's first name and the portal and site links can be filled in |
| `held_mail_reminder` | whoever held mail still waiting, and each Membership Coordinator while any of Membership's is | **Automatic**, once a morning from the morning hour (`mail.morning_hour`, 9 a.m. unless changed) while held mail waits (mail held in the last 4 hours waits for the next morning) | nothing held any more | how many emails are held, by kind; portal link. Never a name, an address or what an email says |
| `ops_alert` | everyone who can open Operations › Health, and the Response Coordinators | **Automatic**, when the SPILL form starts refusing SPILLs for a reason on SPILL's side or falls quiet for `alerts.quiet_days` (3; 0 = never), or a wait passes its threshold — unscreened `alerts.screening_days` (1), flagged `alerts.flagged_days` (2), screened-and-unsent `alerts.cleared_days` (2), failed delivery `alerts.delivery_days` (1), unanswered supporter question `alerts.question_days` (1); 0 = never for each — then once a day while it lasts (`netlify/lib/domain/alerts.mjs`). Problems with mail or the scheduler aren't emailed: that email would wait in the same queue, so the portal's red line and `/api/health/alerts` cover them | the problem has cleared by the time it would go | what is wrong and what to check; portal link. Never a name, an address, a network address or what anyone wrote |
| `delivery_alert` | everyone who can open Operations › Health | **By hand**: the coordinator holding a SPILL whose final email could not be delivered presses *Email Operations* on the SPILL; at most once per person for the same failed email per day (`netlify/lib/domain/packages.mjs`) | the SPILL has moved on (sent, closed, or back to composing) by the time it would go | SPILL ID, the failure, who reported it, portal link to the SPILL. Never what the SPILL or the responses say |

Recruitment mail uses independent subscriber records, never staff/applicant/alumni identity. Membership Coordinators
and Associate Directors manage questions, group-training requests, subscribers and custom drafts. Directors approve
the introduction/training templates and fixed rules once; changes invalidate approval until reviewed again. They preview
and approve each custom bulk message. Both public options default off. Group requests queue no email or booking.

| Template | Recipient | Released by | Suppressed when | Contains |
|---|---|---|---|---|
| `recruitment_intro` | opted-in UW-email subscriber | automatic once after signup, with current standing director approval | opted out, automation off, approval changed, wrong testing realm | SPILL introduction and sealed unsubscribe link |
| `recruitment_preferences` | subscriber with explicit follow-up or summary consent | automatic once after signup with current director approval | opted out, no selected mode remains enabled, approval changed or wrong testing realm | selected-preference acknowledgement and sealed unsubscribe link |
| `recruitment_summary` | active subscriber who selected summaries | ordinary worker after a full team-chosen period, with current approval | missing cadence, disabled mode, paused signup, changed approval/training snapshot, opted out or wrong realm | available published training dates and unsubscribe link |
| `recruitment_training` | active subscriber who selected training notices | normal worker once per newly seen training event, with standing approval | opted out, automation off, approval changed, event ended/full/changed | published session details, Get Involved and unsubscribe links |
| `platform_signin` | a platform admin named in the campus config (`platformAdmins`) | **Automatic** when the named admin asks from /platform/; the door answers the same whether or not the address is listed | the config no longer names the address when the message is claimed | the admin's name and a one-time sign-in link (30 minutes, one use). **Never** case content |
| `recruitment_custom` | active subscriber in the approved selected audience, or historical legacy audience | director preview/fingerprint and approval (or Hold) | opted out or wrong testing realm | approved custom subject/message and unsubscribe link |

Turning recruitment off suppresses queued/held automatic recruitment messages and preserves opt-out access. Existing
trainings are baselined on enable; events seen while paused are not backfilled. Custom messages remain separately
reviewed. Sync never queues recruitment mail. Unsubscribe suppresses queued/held custom mail as well as automatic mail.

## Where each email is queued

Every email starts at one `enqueue()` call, each with a dedupe key; the only writer of `outbound_messages` is
`netlify/lib/mail/queue.mjs`, and the only sender is the Mail Transport's `GmailApp.sendEmail`
(`apps-script/mail-transport/Outbound.gs`), which claims queued messages through `/api/service`. No form posts to
Netlify Forms. `test/one-queue.test.mjs` reads the code and fails when a call is added or moved without a row here,
when anything else writes the queue table or sends mail, or when a form is marked for Netlify Forms. A kind in
brackets is chosen at run time by that function (a reminder's type, an applicant email, the test-mail copy).

| File | Function | Kind |
|---|---|---|
| `netlify/actions/admin.mjs` | `run` | `test_send` |
| `netlify/actions/setup.mjs` | `run` | `setup_test` |
| `netlify/lib/domain/recruitment.mjs` | `submit` | (c.contactModes.includes("training")?"recruitment_intro":"recruitment_preferences") |
| `netlify/lib/domain/recruitment.mjs` | `processRecruitment` | `recruitment_training` |
| `netlify/lib/domain/recruitment.mjs` | `processSummary` | `recruitment_summary` |
| `netlify/lib/domain/recruitment.mjs` | `sendCampaign` | `recruitment_custom` |
| `netlify/lib/domain/alerts.mjs` | `alertEmails` | `ops_alert` |
| `netlify/lib/domain/applicants.mjs` | `mailApplicant` | (kind) |
| `netlify/lib/domain/applicants.mjs` | `submitApplication` | `application_account_exists` |
| `netlify/lib/domain/applicants.mjs` | `dailyDigest` | `applications_digest` |
| `netlify/lib/domain/assignments.mjs` | `approveDispatch` | `assignment_offer` |
| `netlify/lib/domain/assignments.mjs` | `accept` | `assignment_accepted` |
| `netlify/lib/domain/assignments.mjs` | `remind` | (kind) |
| `netlify/lib/domain/assignments.mjs` | `cancel` | `assignment_cancelled` |
| `netlify/lib/domain/assignments.mjs` | `closeOpenAssignments` | `assignment_cancelled` |
| `netlify/lib/domain/pauses.mjs` | `maybeAutoPause` | `supporter_paused` |
| `netlify/lib/domain/strikes.mjs` | `maybeRecordStrike` | `strike_threshold_alert` |
| `netlify/lib/domain/assignments.mjs` | `changeDeadline` | `deadline_changed` |
| `netlify/lib/domain/cases.mjs` | `recordIntake` | `intake_confirmation` |
| `netlify/lib/domain/cases.mjs` | `flagCase` | `leadership_alert` |
| `netlify/lib/domain/claim-reminders.mjs` | `claimReminders` | `claim_reminder` |
| `netlify/lib/domain/held-mail.mjs` | `heldMailReminders` | `held_mail_reminder` |
| `netlify/lib/domain/form-redo.mjs` | `requestFormsRedo` | `forms_redo` |
| `netlify/lib/domain/membership.mjs` | `activate` | `activation_confirmation` |
| `netlify/lib/domain/membership.mjs` | `emailTransition` | `supporter_transition` |
| `netlify/lib/domain/membership.mjs` | `emailPortalUpdate` | `portal_update` |
| `netlify/lib/domain/membership.mjs` | `emailAccountRemoved` | `account_removed` |
| `netlify/lib/domain/membership.mjs` | `emailAccountGraduated` | `account_graduated` |
| `netlify/lib/domain/packages.mjs` | `send` | `final_response` |
| `netlify/lib/domain/packages.mjs` | `alertOperations` | `delivery_alert` |
| `netlify/lib/domain/platform.mjs` | `requestPlatformLink` | `platform_signin` |
| `netlify/lib/domain/practice.mjs` | `sendCommand` | `practice_assignment` |
| `netlify/lib/domain/practice.mjs` | `accept` | `practice_accepted` |
| `netlify/lib/domain/practice.mjs` | `approveFeedback` | `practice_feedback` |
| `netlify/lib/domain/practice.mjs` | `approveFeedback` | `practice_approved` |
| `netlify/lib/domain/questions.mjs` | `ask` | `question_asked` |
| `netlify/lib/domain/questions.mjs` | `answer` | `question_answered` |
| `netlify/lib/domain/recipient.mjs` | `sendFreshLink` | `recipient_link` |
| `netlify/lib/domain/reminders.mjs` | `sendOne` | `requirements_reminder` |
| `netlify/lib/domain/reminders.mjs` | `sendOne` | (kind) |
| `netlify/lib/domain/responses.mjs` | `requestRevision` | `revision_request` |
| `netlify/lib/domain/worker.mjs` | `scheduleReminders` | (kind) |
| `netlify/lib/domain/worker.mjs` | `coordinatorNotices` | `coordinator_notice` |
| `netlify/lib/testing.mjs` | `copyForReal` | (COPY_KIND) |
| `netlify/lib/testing.mjs` | `presserCopyForReal` | (PRESSER_COPY_KIND) |
| `netlify/lib/domain/advancement-onboarding.mjs` | `queueAppointmentMail` | (kind === "appointed" ? "advancement_appointed" : "advancement_activated") |
| `netlify/lib/domain/advancement-openings.mjs` | `notifyAdvancementOpenings` | `advancement_open` |
| `netlify/lib/domain/rights.mjs` | `requestLink` | `rights_link` |
| `netlify/lib/domain/rights-jobs.mjs` | `runDeletion` | `rights_notice_deleted` |
| `netlify/lib/domain/rights-jobs.mjs` | `runAccess` | `rights_notice_access_ready` |
| `netlify/lib/domain/rights-jobs.mjs` | `reissueDelivery` | `rights_notice_access_ready` |
| `netlify/lib/domain/rights-jobs.mjs` | `runCorrection` | `rights_address_proof` |
| `netlify/lib/domain/rights-jobs.mjs` | `runCorrection` | `rights_notice_correction` |
| `netlify/lib/domain/rights-jobs.mjs` | `sendNotice` | `rights_notice_custom` |
| `netlify/lib/error-reports.mjs` | `errorDigest` | `error_digest` |
| `netlify/lib/mail/custom.mjs` | `sendCustom` | (CUSTOM_KIND) |

## What never happens automatically

- An offer or a replacement offer is never sent without a coordinator approving that dispatch.
- A final package is never sent with fewer than three approved responses, nor after any change to its
  responses, resources or template versions since approval.
- A reply to the final email is never answered, forwarded or turned into a new supporter round: it
  lands in **Replies & exceptions** for a coordinator.
- No email is sent to UHS, OSAS or any outside service, and no report is filed. Leadership
  consultation and the Student of Concern form are human actions outside SPILL.
- An elapsed decision deadline is not treated as a decline; the coordinator sees it as overdue.
- Reaching practice readiness does not send a practice SPILL.
- An application is never declined automatically. Nobody is marked as attended automatically, except by a
  roster upload: an application still waiting whose person is on this year's roster (any status but
  Withdrawn) is invited **with no email**, and a row with a supporter ID or a post-training stage also records
  training as attended, again with no email. Withdrawing an application (by the applicant or Membership)
  suppresses every email still waiting for that applicant.
- Held mail is never released by itself: only a person's Release sends it.

## Inbound mail

| Arrives | Filed as | Workflow effect |
|---|---|---|
| Supporter reply, authenticated (DMARC, or SPF+DKIM) and correlated, first line `ACCEPT` / `DECLINE` | decision | accept / decline, as in the portal |
| Supporter reply with a response after accepting | response version (source: email) | same history and review queue as a portal submission; quoted text and signatures removed. Refused to the exception queue if the supporter's SPILL access has ended or nothing is left once quotes are removed |
| Response before accepting, extra/late reply, unauthenticated or wrong sender (the address inside `<…>`, never a display name), ambiguous or no correlation | **exception** | none until a coordinator files or dismisses it |
| Any mail about a flagged SPILL | restricted triage | none — never progresses the supporter workflow |
| SPILLer reply after delivery | triage (`recipient_reply`) | none — not forwarded, does not reopen |
| SPILLer reply before delivery (e.g. "I didn't send this") | triage (`intake_dispute`) | none until a coordinator acts |
| Bounce / delay notice from `mailer-daemon@`/`postmaster@`, passing authentication | delivery evidence on the original message | a bounced final response marks the SPILL **Delivery problem** (in its history) |
| Anything that only looks like a bounce (subject alone, or an unauthenticated mailer-daemon) | **exception** | none |
| Out-of-office | ignored | none |

The SPILLer's address in an inbound message is used only to confirm it matches the SPILL (by
recomputing the per-case keyed hash) and is not stored.
