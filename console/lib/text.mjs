/* The console's text (multi-campus Phase 5, editable-text addendum,
 * 20 November 2026; Nicholas: "I need all of the text to be editable as
 * well"). Every word a person reads in the console — headings, labels,
 * buttons, explanatory lines, empty states, confirmations, and the API's
 * error messages — is a line here. The defaults below are the wording the
 * console shipped with; a named platform admin can change any line from
 * the console's own Text section, and the change is stored in console_text
 * (migration 008) under that admin's name, audited like every console act.
 * This follows the instance content registry's pattern: defaults in code,
 * overrides in the database, reset by removing the override.
 *
 * Placeholders ({name} and the like) are information only: saving a line
 * is never refused because a placeholder is missing, and a placeholder
 * with no value at render time is left standing in the text rather than
 * erroring. Data is not text and never passes through here: names, dates,
 * domains, keys and instance-produced details are rendered as themselves.
 *
 * Resolution is a snapshot: the app refreshes it from the database at the
 * start of every request, so the synchronous wording helpers (the
 * password rules, the config reader) read the same lines the request
 * will show. */

import { audit } from "./audit.mjs";
import { ConsoleError } from "./auth.mjs";
import { PACK_VERSIONS, CURRENT_PACK_VERSION } from "./pack.mjs";

const packDefaults = {};
for (const item of PACK_VERSIONS[CURRENT_PACK_VERSION]) packDefaults[`packitem.${item.id}`] = item.label;

export const TEXT_DEFAULTS = {
  /* The page frame and sign-in (console/site/index.html). */
  "brand.title": "Centre Console — SPILL",
  "brand.name": "SPILL",
  "brand.suffix": "Centre Console",
  "brand.signOut": "Sign Out",
  "signin.heading": "Sign In",
  "signin.email": "Email",
  "signin.password": "Password",
  "signin.submit": "Sign In",
  "password.heading": "Change Your Password",
  "password.note": "Your starting password works once. Set your own — at least 15 characters — to continue.",
  "password.current": "Current Password",
  "password.next": "New Password",
  "password.submit": "Set Password",

  /* Navigation and shared client wording. */
  "nav.instances": "Instances",
  "nav.shares": "Share Approvals",
  "nav.disables": "Disable an Account",
  "nav.releases": "Releases",
  "nav.backups": "Backups",
  "nav.pack": "Onboarding Pack",
  "nav.audit": "Audit",
  "nav.admins": "Admins",
  "nav.text": "Text",
  "nav.tutorials": "Tutorials",
  "common.refused": "the console refused that",

  /* Passkeys (21 November 2026): enrolment, the verified acts, and the
   * in-place proofs. The sign-in page's passkey door is signin.passkey. */
  "signin.passkey": "Sign In with a Passkey",
  "passkey.heading": "Your Passkeys",
  "passkey.intro": "A passkey is how you verify a consequential act — a status read, a share distribution, a disable, a reinstatement, a release check: the console asks for it at the moment of the act, and signs with the centre's key only when the proof verifies. Your password still signs you in, and a passkey is also a second door in.",
  "passkey.colLabel": "Passkey",
  "passkey.colCreated": "Enrolled",
  "passkey.colLastUsed": "Last Used",
  "passkey.none": "No passkey enrolled yet. Until you enrol one, the acts that need verification wait — everything else in the console works.",
  "passkey.add": "Add a Passkey",
  "passkey.remove": "Remove",
  "passkey.removeConfirm": "Remove this passkey? It will no longer verify your acts or sign you in.",
  "passkey.defaultLabel": "Passkey {n}",
  "passkey.enrolled": "Passkey enrolled.",
  "passkey.waiting": "Waiting for your passkey — use your authenticator to finish, or cancel.",
  "passkey.cancel": "Cancel",
  "passkey.enrolHeading": "Enrol a passkey to do this",
  "passkey.enrolBody": "This act is verified with a passkey, and your account has none yet. Enrol one now — it takes a moment — and the act goes ahead.",
  "passkey.enrolNow": "Enrol a Passkey",
  "passkey.notNow": "Not Now",
  "passkey.reproofHeading": "Prove It Is You",
  "passkey.reproofBody": "Adding or removing a passkey needs a fresh proof. Prove it here, in place, and the change goes through on this session.",
  "passkey.reproofPasswordLabel": "Your Password",
  "passkey.reproofSubmit": "Prove with Password",
  "passkey.reproofPasskey": "Prove with a Passkey",
  "passkey.failed": "that passkey ceremony did not finish — try again, or use your password",
  "passkey.badRequest": "that request is not complete — go back and start again",
  "passkey.already": "that passkey is already enrolled for your account",
  "passkey.notYours": "that passkey is not enrolled for your account",
  "passkey.signInAgain": "adding or removing a passkey needs a fresh proof that it is you — prove it in the pop-up, and the change goes through on this session",
  "passkey.enrolPaused": "too many passkey changes were refused just now — wait a few minutes and try again",
  "passkey.noneEnrolled": "no passkey is enrolled for your account yet — enrol one first, in Admins",
  "passkey.verificationRequired": "this act needs your passkey — verify it is you to go ahead",
  "centre.keyMissing": "the centre's signing key is not set on this console (CONSOLE_CENTRE_KEY) — signed acts cannot run until the operator sets it",

  /* Audit. */
  "audit.heading": "Audit",
  "audit.intro": "Every console sign-in, view and act, newest first.",
  "audit.colWhen": "When",
  "audit.colAdmin": "Admin",
  "audit.colAction": "Action",
  "audit.colTarget": "Target",
  "audit.colDetails": "Details",
  "audit.empty": "Nothing recorded yet.",

  /* Admins. */
  "admins.heading": "Admins",
  "admins.intro": "The named Support Badgers, Inc. platform admins. Revoking an admin ends their sessions at once and the name can no longer sign in. New admins are created by the operator (ops/console-admin.mjs) — never here.",
  "admins.colName": "Name",
  "admins.colEmail": "Email",
  "admins.colStatus": "Status",
  "admins.status.active": "active",
  "admins.status.revoked": "revoked",
  "admins.revoke": "Revoke",
  "admins.revokeConfirm": "Revoke {name}? Their sessions end at once.",

  /* Instances. */
  "instances.heading": "Instances",
  "instances.colProgram": "Program",
  "instances.colDomain": "Domain",
  "instances.colKind": "Kind",
  "instances.colHealth": "Health",
  "instances.healthReadOnly": "read-only",
  "instances.healthOk": "healthy",
  "instances.healthBad": "not healthy",
  "instances.healthNone": "no read yet",
  "instances.releaseLine": "release {tag}",
  "instances.readLine": "read {when}",
  "instances.readStatus": "Read Status",
  "instances.empty": "No instances registered yet.",
  "instances.registerHeading": "Register an Instance",
  "instances.configLabel": "Campus Config (the Phase 1 campus JSON)",
  "instances.baseUrlLabel": "Base URL",
  "instances.baseUrlPlaceholder": "https://spill.example.edu",
  "instances.kindLabel": "Kind",
  "instances.kindNetlify": "Netlify",
  "instances.kindLocal": "Local",
  "instances.registerSubmit": "Register",

  /* Share approvals. */
  "shares.heading": "Share Approvals",
  "shares.status.pending": "pending",
  "shares.status.approved": "approved",
  "shares.status.declined": "declined",
  "shares.status.retired": "retired",
  "shares.submittedLine": "submitted {when}",
  "shares.approve": "Approve and Distribute",
  "shares.decline": "Decline",
  "shares.nonePending": "No proposals waiting.",
  "shares.decidedHeading": "Decided",
  "shares.colCampus": "Campus",
  "shares.colResources": "Resources",
  "shares.colState": "State",
  "shares.colDecidedBy": "Decided By",
  "shares.retire": "Retire Everywhere",
  "shares.retireConfirm": "Retire this share on every campus?",
  "shares.recordHeading": "Record a Proposal",
  "shares.fromLabel": "From Instance",
  "shares.packageLabel": "Share Package (the campus's submission, pasted whole)",
  "shares.recordSubmit": "Record Proposal",

  /* Disable an account. */
  "disables.heading": "Disable an Account",
  "disables.intro": "The centre can disable an account at once only for safety or abuse. Everywhere else, the campus acts first. A disable the centre issued can be reinstated here; a campus cannot lift it.",
  "disables.issueHeading": "Issue a Disable",
  "disables.instanceLabel": "Instance",
  "disables.emailLabel": "Account Email",
  "disables.reasonLabel": "Reason",
  "disables.reasonSafety": "Safety",
  "disables.reasonAbuse": "Abuse",
  "disables.submit": "Disable at Once",
  "disables.applied": "The instance applied the disable.",
  "disables.refused": "The instance refused: {refusal}. The refusal is recorded below.",
  "disables.listHeading": "Issued Disables",
  "disables.colAccount": "Account",
  "disables.colReason": "Reason",
  "disables.colIssuedBy": "Issued By",
  "disables.colWhen": "When",
  "disables.colOutcome": "Outcome",
  "disables.reasonWord.safety": "safety",
  "disables.reasonWord.abuse": "abuse",
  "disables.outcome.sent": "sent",
  "disables.outcome.applied": "applied",
  "disables.outcome.refused": "refused",
  "disables.outcome.reinstated": "reinstated",
  "disables.outcome.reinstate_refused": "reinstate_refused",
  "disables.empty": "None issued.",
  "disables.reinstate": "Reinstate",

  /* Releases. */
  "releases.heading": "Releases",
  "releases.intro": "A release is cut here after UW has it live. Offering records the offer; the instance's owner applies it; the next status read is the verification. UW is never offered a release — it is where releases come from.",
  "releases.colInstance": "Instance",
  "releases.colState": "State",
  "releases.colOfferedBy": "Offered By",
  "releases.colDetail": "Detail",
  "releases.status.offered": "offered",
  "releases.status.verified": "verified",
  "releases.checkStatus": "Check Status",
  "releases.notOffered": "Not offered anywhere yet.",
  "releases.offerTo": "Offer to",
  "releases.offerSubmit": "Offer {tag}",
  "releases.onHoldSuffix": " (on hold)",
  "releases.cutHeading": "Cut a Release",
  "releases.tagLabel": "Tag",
  "releases.tagPlaceholder": "1.4.0",
  "releases.notesLabel": "Notes",
  "releases.cutSubmit": "Cut Release",
  "releases.holdsHeading": "Holds",
  "releases.instanceLabel": "Instance",
  "releases.reasonLabel": "Reason",
  "releases.setHold": "Set Hold",
  "releases.liftHold": "Lift Hold",
  "releases.onHold": "{name} on hold",
  "releases.holdMeta": "{reason} — set by {by}, {when}",

  /* Backups. */
  "backups.heading": "Backups",
  "backups.intro": "Each instance's own tooling takes its backups. The centre holds the record — when the last one ran, where it sits, and whether a verification or a restore drill passed — so a campus whose backups quietly stopped shows here first.",
  "backups.colInstance": "Instance",
  "backups.colWhen": "When",
  "backups.colWhere": "Where",
  "backups.colRecordedBy": "Recorded By",
  "backups.colVerification": "Verification",
  "backups.verified": "verified",
  "backups.failed": "failed",
  "backups.verify": "Verify",
  "backups.empty": "No backups recorded yet.",
  "backups.drillsHeading": "Restore Drills",
  "backups.colOutcome": "Outcome",
  "backups.colDetail": "Detail",
  "backups.passed": "passed",
  "backups.recordHeading": "Record a Backup",
  "backups.instanceLabel": "Instance",
  "backups.locationLabel": "Location",
  "backups.locationPlaceholder": "path or URL of the backup",
  "backups.sizeLabel": "Size (bytes)",
  "backups.shaLabel": "SHA-256",
  "backups.recordSubmit": "Record Backup",
  "backups.drillPassedSubmit": "Record a Passed Drill",
  "backups.drillFailedSubmit": "Record a Failed Drill",

  /* Onboarding pack (the step labels themselves are packitem.* below). */
  "pack.heading": "Onboarding Pack",
  "pack.intro": "Bringing a campus up is a list, not a memory. The licence and fee items attest that counsel's documents are in place; their text lives outside the console.",
  "pack.instanceLabel": "Instance",
  "pack.outsidePill": "document outside the console",
  "pack.versionLine": "Pack version {version}",
  "pack.complete": "complete",
  "pack.colDone": "Done",
  "pack.colStep": "Step",
  "pack.colCheckedBy": "Checked By",
  ...packDefaults,

  /* The Text editor's own wording — lines in this same store. */
  "editor.heading": "Text",
  "editor.intro": "Every word the console shows is written here. Edit a line and save: the change is recorded under your name and shows the next time that part of the console is drawn. Reset returns a line to its default wording.",
  "editor.defaultBadge": "default",
  "editor.editedBadge": "edited",
  "editor.defaultLine": "Default: {text}",
  "editor.placeholders": "Placeholders you can use: {list}",
  "editor.save": "Save",
  "editor.reset": "Reset to Default",
  "editor.saved": "Saved.",

  /* The API's own answers (console/lib/app.mjs). */
  "errors.notFound": "not found",
  "errors.tooLarge": "request too large",
  "errors.badJson": "request body is not JSON",
  "errors.unknownAction": "unknown action",
  "errors.signedOut": "sign in first",
  "errors.passwordChangeRequired": "change your starting password first",
  "errors.internal": "the console hit an error; the operator can read its log",
  "errors.textUnknown": "no such text line",
  "errors.textTooLong": "that text is too long — keep it under 4000 characters",

  /* Sign-in, passwords and admins (console/lib/auth.mjs). */
  "auth.adminIncomplete": "an admin needs a name and an email",
  "auth.locked": "too many failed sign-ins — wait fifteen minutes and try again",
  "auth.failed": "that email and password do not match an active console admin",
  "auth.currentMismatch": "the current password does not match",
  "auth.passwordReused": "the new password must differ from the current one",
  "auth.revokeSelf": "an admin cannot revoke themselves; another admin or the operator must do it",
  "auth.adminUnknown": "no such console admin",
  "password.tooShort": "a password needs at least 15 characters",
  "password.tooLong": "a password may be at most 128 characters",
  "password.blocklisted": "that password is on the list of passwords that may not be used",
  "password.containsEmail": "a password may not contain your email name",
  "password.containsName": "a password may not contain your name",

  /* The registry (console/lib/registry.mjs). */
  "registry.configInvalid": "that is not a campus config",
  "registry.configMissingField": "the config does not carry its {field}",
  "registry.instanceUnknown": "no such instance in the registry",
  "registry.readOnly": "UW–Madison is the centre's home instance: its record is read-only here and the console sends it no instructions",

  /* Field-required answers across the workstream actions. */
  "validation.instanceRequired": "choose the instance",
  "validation.instanceRequiredShare": "choose the instance this proposal came from",
  "validation.packageRequired": "paste the share package the campus submitted",
  "validation.shareRequired": "choose the share request",
  "validation.decisionRequired": "say whether the share is approved",
  "validation.releaseTagRequired": "name the release tag",
  "validation.holdRequired": "say whether the hold is set or lifted",
  "validation.backupLocationRequired": "say where the backup sits",
  "validation.backupRequired": "choose the backup",
  "validation.drillOutcomeRequired": "say whether the restore drill passed",

  /* Shares (console/lib/shares.mjs). */
  "sharesrv.packageNotJson": "that is not a share package (it does not read as JSON)",
  "sharesrv.packageWrongKind": "that is not a spill-resource-share package",
  "sharesrv.packageNoId": "a resource in the package carries no id",
  "sharesrv.idConflict": "resource {id} is offered with different content by {originA} and {originB} — settle which one is shared before distributing",
  "sharesrv.unknown": "no such share request",
  "sharesrv.alreadyDecided": "that request has already been decided",
  "sharesrv.notApproved": "only an approved share can be retired",

  /* Disables (console/lib/disable-actions.mjs). */
  "disablesrv.emailRequired": "the account's email address is required",
  "disablesrv.reasonOnly": "a central disable may be issued only for safety or abuse — no other reason exists",
  "disablesrv.unknown": "no such disable in the console's record",
  "disablesrv.alreadyReinstated": "that disable has already been reinstated",

  /* Releases and backups (console/lib/releases.mjs, backups.mjs). */
  "releasesrv.tagShape": "a release tag looks like 1.4.0 or v1.4.0",
  "releasesrv.unknown": "no such release — cut it first",
  "releasesrv.instanceHeld": "{program} is on hold — lift the hold before offering it a release",
  "backupsrv.unknown": "no such backup record",
  "packsrv.itemUnknown": "no such item in this pack version",

  /* Detail lines the console composes into its own records, shown as-is. */
  "detail.noBaseUrl": "{program} has no base URL in the registry — the console cannot reach it",
  "detail.badReply": "{program} answered without a readable reply",
  "detail.unreachableTimeout": "{program} did not answer (timed out)",
  "detail.unreachableFailed": "{program} did not answer (connection failed)",
  "detail.statusRefused": "the instance refused the status read ({code})",
  "detail.statusRefusedShort": "refused: {code}",
  "detail.checksFailing": "one or more of the instance's own checks are failing",
  "detail.notAnswering": "not answering ({code})",
  "detail.releaseReported": "the instance's status read reports this release",
  "detail.releaseOtherTag": "the instance reports {reported}, not this tag",
  "detail.backupHashMatch": "the console hashed the file at its recorded location; size and hash match",
  "detail.backupHashMismatch": "the file at its recorded location does not match the recorded size/hash",
  "detail.backupHashOnlyMatch": "the console hashed the file at its recorded location; the hash matches (no size was recorded)",
  "detail.backupSizeOnlyMatch": "the file at its recorded location matches the recorded size (no hash was recorded)",
  "detail.backupMissing": "the file recorded for this backup is not at its recorded location on this machine",
  "detail.backupNothingRecorded": "nothing was recorded to check this file against — no size and no hash stand on the record",
  "detail.backupAttested": "attested by the recording admin — the backup lives outside this machine and was checked where it sits",

  /* Tutorials (the console's Help & Tutorials, after the instance portal's:
   * a list of walkthroughs, one per job, each an ordered set of stops. A
   * stop's words are tut.<id>.<stop>.heading / .body; the list shows
   * tut.<id>.title / .summary. The stops themselves — which section each
   * is shown on, and their order — are the TUTORIALS data in
   * console/site/console.js, the way the portal keeps its stops in
   * tutorials.js and their words in its registry. */
  "tutorials.heading": "Tutorials",
  "tutorials.intro": "A walkthrough for each job in this console. Start one and it takes you to the section it is about and walks you through it, one step at a time. A tutorial only shows you where things are — it changes nothing.",
  "tutorials.steps": "{n} steps",
  "tutorials.start": "Start",
  "tutorials.position": "Step {n} of {total}",
  "tutorials.back": "Back",
  "tutorials.next": "Next",
  "tutorials.done": "Done",
  "tutorials.end": "End Tutorial",

  "tut.signin.title": "Signing In and Your Passkey",
  "tut.signin.summary": "How you sign in, how to enrol your passkey, and how an act is verified.",
  "tut.signin.name.heading": "You sign in under your own name",
  "tut.signin.name.body": "The console has no shared accounts. You sign in with your own email and password, and every sign-in, view and act is written to the Audit under your name. A starting password works once: the console makes you set your own — at least 15 characters — before anything else opens.",
  "tut.signin.passkey.heading": "Your passkey",
  "tut.signin.passkey.body": "The operator gave you a credential file holding your starting password — that is all it holds; there are no signing keys any more. After you set your own password, enrol a passkey in Admins, under Your Passkeys. Enrolling asks for a fresh proof that it is you, in place: your passkey if you have one, or your password.",
  "tut.signin.verify.heading": "Verifying an act",
  "tut.signin.verify.body": "The acts the centre signs — reading an instance's status, approving a share, issuing or reinstating a disable, checking a release — ask for your passkey at the moment you press them. Verify, and the console signs the instruction with the centre's key, naming you as the admin who authorised it. Cancel the prompt, and nothing is signed and nothing happens.",
  "tut.signin.doors.heading": "Two doors in",
  "tut.signin.doors.body": "Your password always signs you in, and an enrolled passkey is a second door: Sign In with a Passkey, under the sign-in form. If you have not enrolled yet, the verified acts wait for enrolment while the rest of the console — registering instances, editing text, the pack, viewing — works as usual.",

  "tut.register.title": "Registering an Instance",
  "tut.register.summary": "Adding a campus to the console's registry from its campus config.",
  "tut.register.open.heading": "Open Instances",
  "tut.register.open.body": "The table at the top of Instances is the registry: every campus the centre knows about, with its program name, domain, time zone, kind and health. A campus is not in the centre's care until it is registered here.",
  "tut.register.form.heading": "Paste the campus config",
  "tut.register.form.body": "Below the table is the Register an Instance form. Paste the campus's config — its campus JSON — into the Campus Config box, whole. The console reads the program name, domain and time zone from it; a config it cannot read is refused, with the reason shown.",
  "tut.register.baseurl.heading": "Base URL and kind",
  "tut.register.baseurl.body": "Add the instance's Base URL — the address its status door answers at — and its Kind: Netlify for a Netlify-hosted campus, Local for one run locally. Then press Register. The campus appears in the table with no health read yet.",
  "tut.register.readonly.heading": "UW's record is read-only",
  "tut.register.readonly.body": "UW–Madison's own SPILL stands in the registry as read-only: it is where releases come from, so the console never sends it instructions and never offers it a release. The other campuses' records are the working ones.",

  "tut.health.title": "Reading Instance Health",
  "tut.health.summary": "What the Health column means, and how to take a fresh reading.",
  "tut.health.column.heading": "The Health column",
  "tut.health.column.body": "Each instance's Health column shows its last status read: healthy, not healthy, or no read yet. Under the word is the detail the instance itself reported, and when the read was taken.",
  "tut.health.evidence.heading": "Health is evidence, not a guess",
  "tut.health.evidence.body": "The console shows what the instance answered, never an assumption. An instance that stops answering shows as not answering — it is never carried as healthy on an old read.",
  "tut.health.refresh.heading": "Take a fresh reading",
  "tut.health.refresh.body": "Press Read Status on an instance's row to read it now, and verify with your passkey when the console asks: the read is signed with the centre's key, so the instance knows it is the centre asking. The new reading replaces the old one, with its time.",

  "tut.shares.title": "Approving a Shared Resource",
  "tut.shares.summary": "Deciding a campus's proposal to share its resources with every campus.",
  "tut.shares.pending.heading": "Proposals waiting",
  "tut.shares.pending.body": "A campus's proposal stands at the top of Share Approvals, naming the resources it offers and when it was submitted. Nothing is shared until the centre approves it here — a campus shares to all campuses only with central approval.",
  "tut.shares.approve.heading": "Approve and distribute",
  "tut.shares.approve.body": "Press Approve and Distribute to share the named resources with every campus, and verify with your passkey when the console asks: the distribution is signed with the centre's key, and each campus checks the signature before it takes the resources in.",
  "tut.shares.decline.heading": "Returning a proposal",
  "tut.shares.decline.body": "Press Decline to return a proposal unshared. No reason is recorded — the console does not ask for one. The campus keeps its resources locally and can propose again.",
  "tut.shares.retire.heading": "Retiring a share everywhere",
  "tut.shares.retire.body": "An approved share can be retired from the Decided table: Retire Everywhere takes the resources back from every campus at once. A campus can also hide a shared resource on its own instance only — that is the campus's act, done there, and it changes nothing for the others.",

  "tut.disables.title": "Disabling an Account",
  "tut.disables.summary": "The centre's one direct power over a campus account — safety or abuse only — and how to reverse it.",
  "tut.disables.when.heading": "Safety or abuse only",
  "tut.disables.when.body": "The centre can disable an account at once only for safety or abuse. For anything else, the campus acts first and the centre does not step in. The reason you pick is one of those two words, and the disable lands on the person's campus account.",
  "tut.disables.issue.heading": "Issue the disable",
  "tut.disables.issue.body": "Fill in Issue a Disable: the instance, the account's email, and the reason — Safety or Abuse. Press Disable at Once and verify with your passkey. The instruction is signed with the centre's key, naming you, and sent to the instance to apply.",
  "tut.disables.outcome.heading": "Read the outcome",
  "tut.disables.outcome.body": "The instance's answer shows under the form: applied, or refused with the refusal named. Either way, the attempt stands in Issued Disables below, under your name — a refusal is a record, not an error to retry around.",
  "tut.disables.reinstate.heading": "Reinstating",
  "tut.disables.reinstate.body": "A disable the centre issued can be lifted only by the centre; the campus cannot lift it. Find it in Issued Disables and press Reinstate, and verify with your passkey. That is signed and recorded under your name too.",

  "tut.releases.title": "Cutting and Offering a Release",
  "tut.releases.summary": "Recording a new SPILL release and offering it to a campus.",
  "tut.releases.cut.heading": "Cut the release after UW runs it",
  "tut.releases.cut.body": "A release is cut here only after UW has it live — campuses run what UW has already proven. At the bottom of Releases, enter the release's tag and any notes, and press Cut Release.",
  "tut.releases.offer.heading": "Offering records the offer",
  "tut.releases.offer.body": "Each release lists the campuses and their state. Pick a campus in the release's offer form and press Offer. Offering records the offer only — the instance's owner applies the release on their side.",
  "tut.releases.verify.heading": "The next status read verifies",
  "tut.releases.verify.body": "After a campus applies a release, press Check Status on its row and verify with your passkey when the console asks. The instance's own answer is the verification: the row shows verified when the instance reports it is running the release.",
  "tut.releases.holds.heading": "Holds",
  "tut.releases.holds.body": "A campus can be put on hold from the form at the bottom of Releases, with the reason recorded. A held campus is marked in the offer lists and is offered nothing until the hold is lifted here.",

  "tut.backups.title": "Verifying a Backup",
  "tut.backups.summary": "Recording a campus backup and proving it restores.",
  "tut.backups.record.heading": "Record the backup",
  "tut.backups.record.body": "When a campus takes a backup, record it here: the instance, where the backup is held, its size, and its checksum if you have it. The record is what verification works from, so record it when the backup is taken, not later.",
  "tut.backups.verify.heading": "Verify it",
  "tut.backups.verify.body": "Press Verify on a recorded backup. Where the console can reach the file, it hashes it and checks the size and hash against the record; a backup held elsewhere is attested by the admin who checked it where it sits. A backup never checked is not yet one you can rely on.",
  "tut.backups.failure.heading": "A failure is named",
  "tut.backups.failure.body": "A failed verification shows as failed, with the detail, and stays on the record — it is never quietly passed over. When a campus runs a restore drill, record its outcome with the drill buttons beside the record form; the drills stand in their own table.",

  "tut.pack.title": "Working the Onboarding Pack",
  "tut.pack.summary": "The checked list that takes a new campus from agreement to go-live.",
  "tut.pack.open.heading": "One list per campus",
  "tut.pack.open.body": "Pick the campus at the top of Onboarding Pack. The pack is the list of steps that takes that campus from first agreement to go-live, in order. Work it for one campus at a time.",
  "tut.pack.check.heading": "Checking a step",
  "tut.pack.check.body": "Tick a step when it is done. The console records who checked it and when, under the name signed in. Unticking is recorded the same way — the list is a record, not a scratch pad.",
  "tut.pack.outside.heading": "Two steps are not the console's",
  "tut.pack.outside.body": "The licence agreement and the fee schedule carry a marker: they are held outside the console, because they are counsel's documents. The pack tracks that they are in place; it does not hold their text.",
  "tut.pack.golive.heading": "Go-live is a named sign-off",
  "tut.pack.golive.body": "The last step is a go-live signed off by a named platform admin, and the pack shows Complete when every step is checked. Nothing in the pack opens a campus: the campus opens itself, from its own setup wizard, when its own checks are green.",

  "tut.admins.title": "Managing Platform Admins",
  "tut.admins.summary": "Who holds central access, and how it ends.",
  "tut.admins.list.heading": "The named admins",
  "tut.admins.list.body": "The Admins list is every platform admin: name, email and status. Central access is held by named people only — there are no shared accounts, and there is no sign-up. Your own passkeys stand in the Your Passkeys panel on the same section.",
  "tut.admins.create.heading": "New admins are made by the operator",
  "tut.admins.create.body": "A new admin is created with the operator tool on the centre's laptop, which writes their credential file — never in this console. The file is handed to the person directly: it holds their starting password, and nothing else. The admin enrols their own passkey after signing in.",
  "tut.admins.revoke.heading": "Revoking an admin",
  "tut.admins.revoke.body": "Press Revoke beside an admin to end their access: their sessions end at once, and the name can no longer sign in. You cannot revoke yourself. The revocation stands in the Audit, under your name.",

  "tut.text.title": "Editing the Console's Text",
  "tut.text.summary": "Every word in this console is a line you can change.",
  "tut.text.lines.heading": "Every word is a line",
  "tut.text.lines.body": "Every heading, label, button and message in this console — these tutorials' words included — is a line in the Text section, grouped by the part of the console it belongs to. Each line shows its current wording with the shipped default under it, and a badge says whether it has been edited.",
  "tut.text.edit.heading": "Editing a line",
  "tut.text.edit.body": "Change the words in a line's box and press Save. The new wording is live at once, everywhere the line is used, and the edit is recorded in the Audit under your name. There is no draft state and no publish step: saving is publishing.",
  "tut.text.placeholders.heading": "Placeholders are information only",
  "tut.text.placeholders.body": "Some lines list placeholders — like {name} — that the console fills in when it shows the line. They are listed so you know they exist. A save is never refused because a placeholder is missing, so you may take one out if the line reads better without it.",
  "tut.text.reset.heading": "Resetting a line",
  "tut.text.reset.body": "An edited line offers Reset. Reset removes your edit, and the shipped default stands again. The reset is recorded in the Audit like the edit was.",
};

let overrides = new Map();

/* Load the stored overrides into the snapshot. Called by the app at the
 * start of every request, and directly after an edit. A database without
 * the table (a pre-008 test double) reads as no overrides. */
export async function refreshTexts(db) {
  try {
    const r = await db.query(`SELECT key, value FROM console_text`);
    overrides = new Map(r.rows.map((row) => [row.key, row.value]));
  } catch { /* no table yet: defaults stand */ }
  return overrides;
}

/* The line for a key, with {placeholders} filled from params. A placeholder
 * with no value is left standing; a key with no line anywhere reads as its
 * own key, so a missing line is visible rather than silent. */
export function txt(key, params = {}) {
  const raw = overrides.has(key) ? overrides.get(key) : TEXT_DEFAULTS[key];
  if (raw == null) return key;
  return String(raw).replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m));
}

/* Every line's effective value — what the page is served with. */
export function allTexts() {
  const out = { ...TEXT_DEFAULTS };
  for (const [k, v] of overrides) if (k in out) out[k] = v;
  return out;
}

export const hasTextKey = (key) => Object.prototype.hasOwnProperty.call(TEXT_DEFAULTS, key);

const placeholdersOf = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]);

/* The editor's view: every line, its default, its effective value, whether
 * it stands edited, and the placeholders its default names (information
 * only — a save is never refused over placeholders). */
export async function listTextState(db) {
  await refreshTexts(db);
  const lines = Object.keys(TEXT_DEFAULTS).sort().map((key) => ({
    key,
    value: overrides.has(key) ? overrides.get(key) : TEXT_DEFAULTS[key],
    default: TEXT_DEFAULTS[key],
    edited: overrides.has(key),
    placeholders: [...new Set(placeholdersOf(TEXT_DEFAULTS[key]))],
  }));
  return { lines };
}

export async function setText(db, { key, value, actor }) {
  if (!hasTextKey(key)) throw new ConsoleError("console.text_unknown", txt("errors.textUnknown"), 404);
  const clean = String(value ?? "");
  if (clean.length > 4000) throw new ConsoleError("console.text_too_long", txt("errors.textTooLong"), 400);
  await db.query(
    `INSERT INTO console_text (key, value, updated_by) VALUES ($1, $2, $3)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [key, clean, actor]);
  overrides.set(key, clean);
  await audit(db, { adminName: actor, action: "console.text_edited", target: key, details: {} });
  return { key, value: clean };
}

export async function resetText(db, { key, actor }) {
  if (!hasTextKey(key)) throw new ConsoleError("console.text_unknown", txt("errors.textUnknown"), 404);
  await db.query(`DELETE FROM console_text WHERE key = $1`, [key]);
  overrides.delete(key);
  await audit(db, { adminName: actor, action: "console.text_reset", target: key, details: {} });
  return { key, value: TEXT_DEFAULTS[key] };
}
