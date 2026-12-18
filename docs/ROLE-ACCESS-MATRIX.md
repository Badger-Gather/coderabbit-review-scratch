# Role and access matrix

Generated from `netlify/lib/roles.mjs` and the action table on 2026-10-09 (regenerate by reading those —
they are the only definition). SPILL has **six roles** (the owner's rulings of 9 October 2026). Each starts
with the permissions below; a master admin can then give any staff role any permission or take one away (below),
which is a setting, not part of this table. Nothing is added to the SPILL Student Supporter role: Student Supporters
keep to their own work (the owner, 30 October 2026; DECISIONS › *Student Supporters keep to their own work*). The router refuses to start if an action names a capability
that is not listed there.

## Who decides what

| Fact | Owner | Where it is changed |
|---|---|---|
| Who a person is, their address, aliases, name, pronouns, whether the account is active | **Intranet** | Intranet roster / account pages. A roster uploaded to SPILL (below) never decides this |
| Which of the six SPILL **roles** a person holds | **Intranet** (`spillRole`, multi-valued, one label per role) | Intranet person page (super admin) |
| What each role **can do** inside SPILL (capabilities below) | **SPILL** | `netlify/lib/roles.mjs` (code review) — the standard set |
| What a role can do **beyond** the standard set (a capability added or taken away) | **SPILL** — a master admin | Portal › Operations › Roles & Permissions (setting `roles.permissions`, rules in `netlify/lib/permissions.mjs`) |
| Whether a role's **confidential** permissions are in effect for a person | **SPILL** — confirmed by a confirmed Associate Director (every role), or a master admin as the fail-safe | Portal › Operations › Roles & Permissions › Role confirmations |
| Activation, permanent SSID, annual status, availability, onboarding evidence, practice | **SPILL** | Portal (Membership, Practice); evidence from the workbooks; Student Supporters in bulk from a roster upload (Membership › Upload a roster) |
| Case content, identities, approvals, deliveries | **SPILL** | Portal only — workbooks are reports |

**Master admin accounts** are the exception to "the intranet decides who someone is": up to two
accounts, named in `SPILL_MASTER_ADMINS` (a password at `/portal/a`), with every staff role's standard
capabilities plus `testing.manage`, `master.password` (changing their own password),
`roles.permissions` (changing what each role can do) and `testing.accounts` (the three test accounts,
below). They exist so the owner can run and test SPILL
without the intranet. They are never matched to SPILLs, hold no supporter record, and can confirm anyone
in any role. In testing mode a master admin can *see the portal as* a fictional person (that person's
capabilities only, with a way back); this never works for a real account.

**SPILL Admin** (the owner, 11 October 2026: "I also need to be able to have 2 SPILL Admins") is a seventh
intranet label, not a role. A person holding it signs in with Connect and, once a master admin (an Admin who
signs in with the password) has confirmed them under Role confirmations, has a master admin's standing — every
capability above except `master.password`, which only changes the password account's own password. Until then
the account signs in and sees that it waits. At most two holders are confirmed at a time (`ADMIN_LIMIT`,
`admin.limit`); an Associate Director cannot confirm one. Losing the label on the intranet ends it at the next
sync (`test/signins-admins-test-accounts.test.mjs`).

**Test accounts** (the owner, 11 October 2026: "Supporters but able to respond to real spills, I will need to
do live testing. These accounts can be disabled in operations"). `spill-test1`–`3@badgersupports.org` are
Student Supporters that SPILL keeps itself (`netlify/lib/test-accounts.mjs`, `account_kind` `test`), not
intranet accounts. A master admin sets each one's password and switches it on or off in Operations › Test
Accounts (`testing.accounts`); only an scrypt hash is kept. A switched-on account signs in at `/portal/a`,
is activated (`TEST-n`), Active and Available this year, and holds exactly a live Student Supporter's
capabilities. Matching lists it after every real Student Supporter, marked as a test account, and never
ticks it in advance, so it only gets a real SPILL when a coordinator chooses it. It is never in the
directory, Membership, a roster or form upload, the workbook or Connect. Switching it off ends its sessions
and takes it out of matching; a SPILL it already holds stays until a coordinator withdraws it.

Organisation rank (intranet tier, directorate, "director", "super") is never read by SPILL, so a
general intranet administrator gets no SPILL access from rank alone. An intranet super admin *can*
give anyone a role, including themselves — which is why a role's confidential permissions do nothing
until a confirmed Associate Director (or a master admin) confirms them in SPILL.

## The six roles

| Intranet `spillRole` label | SPILL role | Starts with | Confirmed in SPILL |
|---|---|---|---|
| Associate Director of Badger SPILL | `associate_director` (AD) | leadership review, identity purge, membership, the website, the technical side — every coordinator area but live SPILLs, which stay with the Response Coordinators; confirming people in every role | **yes** for leadership review, identity purge and confirming roles; the rest applies at once |
| SPILL Membership Coordinator | `membership_coordinator` (MC) | membership and applications | no |
| SPILL Operations Coordinator | `operations_coordinator` (OC) | the technical side | no |
| SPILL Response Coordinator | `response_coordinator` (RC) | live SPILLs, triage, practice review, resources; reading Roles & Permissions | **yes** for SPILLs, identities and triage; practice, resources, settings and reading Roles & Permissions apply at once. Confirms nobody |
| SPILL Technical Coordinator | `technical_coordinator` (TC) | the website and its forms (the intranet's contacts list names this role for "The SPILL Website or its Forms"), and the technical side | no |
| SPILL Student Supporter | `supporter` (SS) | their own practice and forms, the resource list | no — live SPILLs also need a SPILL activation (SSID) and an Active current year; until then a Student Supporter can do exactly what a trainee could |

Matching is trimmed and case-insensitive. **Nothing else gives anything.** Trainee, Membership
Coordinator, Leadership Reviewer, Identity Mapping Purge, SPILL Content Editor and SPILL Technical
Administrator were SPILL's permission types, never roles, and the intranet no longer holds or sends them.
The intranet reads its own older labels as the six before sending them: Student Supporter → SPILL Student
Supporter; Response Coordinator → SPILL Response Coordinator; the general Coordinator → no SPILL role until
a super admin ticks one of the six on the person's page (never a role worked out from a title: a director
may edit a title, and only a super admin may give a SPILL role). A new applicant account
(`spillApplicantAccount`) is a SPILL Student Supporter — a trainee until activated.

A role is **confirmed in SPILL** when it has a confidential permission (`case.*`, `inbound.resolve`,
`leadership.*`, `purge.*`, `roles.confirm`): by default the AD and the RC, and any role a master admin
gives one. The intranet syncs who holds each role; for each person, those permissions wait until a
confirmed Associate Director confirms them under Role confirmations, whatever the role, with a master
admin as the fail-safe (the owner's ruling, 9 October 2026). A Response Coordinator confirms nobody, and
nobody confirms their own role. Confirming roles (`roles.confirm`) is fixed to the Associate Director: a
master admin can't move it. The rest of the role applies at once. The first Associate Director is
confirmed by a master admin; on a fresh instance the first master account is activated with a
one-time code (the route that replaced the retired bootstrap secret, 28 November 2026). Losing the role on the intranet revokes the confirmation at the next sync. Migration `012_six_roles` carried each
Leadership Reviewer confirmation over to Associate Director.

## Capabilities by role

`✓†` = confidential: waits for that person's confirmation in the role. `✓*` = only while activated with
an Active current program year. Anyone with a practice attempt also gets `practice.own`,
`resources.browse` and `forms.own` for their own attempts.

| Capability | AD | MC | OC | RC | TC | SS |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| `applicants.manage` | ✓ | ✓ |   |   |   |   |
| `applicants.read` | ✓ | ✓ |   |   |   |   |
| `assignment.own` |   |   |   |   |   | ✓* |
| `availability.own` |   |   |   |   |   | ✓* |
| `case.claim` |   |   |   | ✓† |   |   |
| `case.dispatch` |   |   |   | ✓† |   |   |
| `case.flag` |   |   |   | ✓† |   |   |
| `case.identity` |   |   |   | ✓† |   |   |
| `case.match` |   |   |   | ✓† |   |   |
| `case.package` |   |   |   | ✓† |   |   |
| `case.queue` |   |   |   | ✓† |   |   |
| `case.read` |   |   |   | ✓† |   |   |
| `case.review` |   |   |   | ✓† |   |   |
| `case.screen` |   |   |   | ✓† |   |   |
| `case.send` |   |   |   | ✓† |   |   |
| `case.triage` |   |   |   | ✓† |   |   |
| `content.edit` | ✓ |   |   |   | ✓ |   |
| `content.publish` | ✓ |   |   |   | ✓ |   |
| `content.test_send` | ✓ |   |   |   | ✓ |   |
| `directory.read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `forms.own` |   |   |   |   |   | ✓ |
| `inbound.resolve` |   |   |   | ✓† |   |   |
| `leadership.act` | ✓† |   |   |   |   |   |
| `leadership.read` | ✓† |   |   |   |   |   |
| `leadership.reveal` | ✓† |   |   |   |   |   |
| `membership.activate` | ✓ | ✓ |   |   |   |   |
| `membership.read` | ✓ | ✓ |   |   |   |   |
| `membership.roster` | ✓ | ✓ |   |   |   |   |
| `membership.suspend` | ✓ | ✓ |   |   |   |   |
| `membership.year` | ✓ | ✓ |   |   |   |   |
| `ops.audit` | ✓ |   | ✓ |   | ✓ |   |
| `ops.ban` | ✓ |   | ✓ |   | ✓ |   |
| `ops.health` | ✓ |   | ✓ |   | ✓ |   |
| `ops.queue` | ✓ |   | ✓ |   | ✓ |   |
| `ops.signins` | ✓ |   | ✓ |   | ✓ |   |
| `ops.sync` | ✓ |   | ✓ |   | ✓ |   |
| `portal.access` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `practice.library` | ✓ |   |   | ✓ | ✓ |   |
| `practice.own` |   |   |   |   |   | ✓ |
| `practice.review` |   |   |   | ✓ |   |   |
| `practice.send` | ✓ | ✓ |   | ✓ |   |   |
| `purge.execute` | ✓† |   |   |   |   |   |
| `purge.preview` | ✓† |   |   |   |   |   |
| `resources.browse` |   |   |   | ✓ |   | ✓ |
| `resources.map` |   |   |   | ✓ |   |   |
| `roles.confirm` | ✓† |   |   | ✓† |   |   |
| `roles.view` | ✓ |   | ✓ |   | ✓ |   |
| `settings.deadlines` | ✓ |   | ✓ |   | ✓ |   |
| `settings.intake` | ✓ |   | ✓ | ✓ | ✓ |   |
| `settings.leadership` | ✓ |   | ✓ |   | ✓ |   |
| `settings.mail` | ✓ |   | ✓ |   | ✓ |   |
| `settings.membership` | ✓ | ✓ | ✓ |   | ✓ |   |
| `settings.program` | ✓ |   | ✓ | ✓ | ✓ |   |
| `settings.workflow` | ✓ |   | ✓ | ✓ | ✓ |   |

`directory.read` is People › Directory: every active intranet account holding a SPILL role, with the Connect photo,
name and pronouns the intranet holds, its roles and its Connect address — nothing SPILL keeps about them (status,
practice, assignments). Fictional people appear only in testing mode; test accounts never. Connect photos
(`people.photos`, under `portal.access`) are your own and, with `directory.read`, those of the people it lists. Anyone whose access comes
through Connect may upload their own photo on Account (`me.photo.set`, under `portal.access`): only their own, never
someone else's; it goes to their Connect profile with the next sync.

`ops.signins` is Operations › Sign-ins: each portal sign-in attempt (Connect, the Admin password, a test account)
with the network address it came from, kept 180 days, and each person's last sign-in. `ops.ban` bans an address
or a range (no wider than /16, or /32 for IPv6) from signing in to the portal, using it and opening an
applicant's onboarding page; the public SPILL form stays open (campus networks share addresses), and nobody can
ban the address they are using. Both are audited; lifting a ban keeps its row.

`applicants.manage` also corrects anything about an applicant (Applicants › an applicant › Correct or override):
name, pronouns, phone, address (until the account is connected), status, attendance, session and each
requirement, with a reason, audited. It corrects an answer on the application itself too; the answer first sent
is kept and shown beside the correction. That correction is the ⚙ at the top right of the applicant's page; the
same page reads the application's answers first, with *Application 1 of N waiting* and Previous / Next between
those waiting for a decision.

Reminders and held mail (More › Mail › Reminders and Held Mail in the header; 11 October 2026, one Mail tool since 20 October 2026) take either capability:
`applicants.manage` for applicants, `membership.year` for Student Supporters' requirement reminders. Reminders also
take `practice.send` for practice SPILLs waiting on a decision or a response, and `case.dispatch` for SPILLs offered
to a Student Supporter or accepted and not answered (16 October 2026); each person sees and sends only the types their
capabilities cover. A reminder goes by hand at most once a day for each person and type, and never within
`reminders.gap_hours` of one like it about the same thing; the server reads again who needs one when it sends. Held
mail is seen by Operations (`ops.queue`: all of it), by Membership (`applicants.manage` or `membership.year`:
mail to applicants and requirement reminders, whoever held it) and by whoever held it. Releasing keeps each
email's own time and every pre-send check; discarding cancels it. Both are audited.

The mail queue (`ops.queue`, 11 October 2026): `ops.mail.sendNow` and `ops.mail.cancel` take one `id` or a list of
`ids` (Send All and Cancel All, at most 500; a final response is never cancelled here), and every queue action answers
with the rows it changed so the screen redraws those alone. `ops.mail.view` draws one email as it arrives, private
links as placeholders; an email about a SPILL (or a testing-mode copy of any email) opens only for someone who also
holds `case.read`, so Operations still sees no SPILL's content. Without an `id` or `status`, `ops.queue` answers with the queue's three folds (20 October
2026): every email still waiting or needing a decision, the latest 150 sent and the latest 150 cancelled, with each one's total.

`membership.suspend` (11 October 2026) suspends a Student Supporter's account and lifts it (`member.suspend` with a
reason, `member.restore`; `lib/domain/suspension.mjs`). Only someone whose one SPILL role is Student Supporter, never
oneself; a coordinator's account is a director's decision on Connect. Suspension ends every session and SPILL access at
once, lets go of their open work for a Response Coordinator to replace, and the next Connect sync (within 30 minutes by day) asks Connect to
suspend the account too (contract §13). Audited both ways; the reason stays on SPILL.

`membership.roster` adds Student Supporters from a spreadsheet (People › Membership › Upload a roster):
it records their SSID and this year's status, never overwrites a status SPILL already holds, emails
nobody, and grants no access — access still comes from the intranet account and its role. Rows marked
Active skip SPILL's evidence checks, so the uploader confirms and gives a reason (audited). Anyone with an
SSID who is Active or Inactive this year is grandfathered: every requirement this year is recorded as met.
The same capability records the old Google Forms' responses (Membership › Upload form answers) for people
SPILL already holds, each as the workbook's evidence push would, with the same confirmation and reason.

`membership.roster` also keeps Membership › Alumni: it uploads earlier cohorts (a name, a role and an
academic year each; audited with a reason), hides anyone from the public Alumni page, and is the only
capability that sees the alumni who signed up there to stay connected. The page's form (`alumni.signup`) is
public behind the human check and rate limits; it returns the same answer whether the address is new.

## Changing what a role can do

A master admin can give any role any capability, or take one away, in Portal › Operations › Roles &
Permissions, one role at a time, with a reason. The change is the versioned setting `roles.permissions`
(`{ role: { add: [], remove: [] } }`, history in `settings_history`), read on every request, so it
applies from the holders' next click. `netlify/lib/permissions.mjs` filters it when it is saved **and**
when it is applied, so a value written straight into the database can't do what the screen refuses:

- A confidential capability can go to any staff role, but through any role it waits for each holder's
  confirmation in that role (the role becomes one SPILL confirms, and its holders are listed under Role
  confirmations at once). It never goes to Student Supporters: flagged SPILLs never return to them.
- Any other capability can go to any role, Student Supporters included.
- Never moved: `portal.access` (everyone), `practice.own` and `forms.own` (their own), `assignment.own`
  and `availability.own` (follow activation), `roles.confirm` (who confirms whom), and the master-only
  capabilities.
- Master admins are never affected.
- A change saved before 9 October 2026 to a permission type that is no longer a role no longer applies.

Holders of `roles.view` or `roles.confirm` can read the table; only a master admin can change it
(`test/permissions.test.mjs`, `test/roles.test.mjs`).

Alerts and pickers that once named a role follow these changes: they reach whoever holds the permission
now, as every request decides it (`access.mjs › holdersOf`) — leadership alerts (`leadership.read`),
assignable reviewers (`leadership.act`), current coordinators (`case.claim`), coordinator notices
(`case.match`) and practice reviewers (`practice.review`). The morning applications summary goes to the
SPILL Membership Coordinators.

*Find a permission problem* (`netlify/lib/access.mjs`; `ops.permissions.find`, `.person`, `.who`,
`.refusals`) is read-only for the same holders. It explains a person from the same `buildPrincipal`
every request uses — `test/permissions-investigate.test.mjs` checks the two agree for every fictional
person and every capability — and lists what was refused: `perm.denied` from the router, which now
names the missing capabilities (`needs`), and portal pages turned away in the browser (`portal.refused`,
counted only when the server agrees the person holds none of what the page needs, and at most 40
different pages a person a day, since the page name is the one thing the server can't check).

## What each role can see — the confidentiality boundary

The standard sets; † once confirmed in the role.

| Data | AD | MC | OC | RC | TC | SS |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Screened SPILL text for **their own** live assignment (not once flagged) | | | | | | ✓ |
| Practice scenario for their own attempt | | | | | | ✓ |
| Original SPILL text, all live cases | | | | ✓† | | |
| Submitter address (on request, every view recorded) | flagged cases only, via **Show submitter email** † | | | ✓† | | |
| Flagged SPILL and its leadership review | ✓† | | | ✓† (read) | | |
| Onboarding evidence, practice status (never text), activation | ✓ | ✓ | | | | |
| Case list for purge preview (IDs, status, dates — no content) | ✓† | | | | | |
| Integration health, mail queue metadata (no addresses, no bodies), audit log | ✓ | | ✓ | | ✓ | |
| Website / email templates with fictional sample data | ✓ | | | | ✓ | |

Every row is enforced on the server (`test/access.test.mjs` proves the refusals). Hiding a menu item
is presentation only.

## Today, Updates and search

The three places (Today, SPILLs, People) and the More menu only arrange screens a role could already
open; they grant nothing. Today is built on the server from the capabilities above, one source per
capability (`netlify/lib/domain/work.mjs`): `case.queue` → SPILLs at each step; `case.triage` and
`leadership.read` → replies and exceptions; `leadership.read` → flagged SPILLs (on top, urgent);
`practice.review`, `practice.send`, `membership.activate` and `applicants.read` → people at each
onboarding step; `roles.confirm` → roles to confirm; `ops.health` → integrations, mail and uploads that
need attention; `content.edit` → unpublished drafts and testimonials; `assignment.own`, `practice.own`
and `forms.own` → the person's own assignments, practice and forms. A Student Supporter never sees a
flagged SPILL there or anywhere else.

| Action | Capability | What it allows |
|---|---|---|
| `work.today` | `portal.access` | the list above, for the signed-in person only |
| `work.claim`, `work.release` | `portal.access`, and the task must be on the person's own list | put one's name on a task that has no owner of its own (an application, attendance, an activation); SPILLs still use `coord.claim`, leadership reviews `lead.assign` |
| `notify.summary`, `notify.list`, `notify.read`, `notify.dismiss` | `portal.access` | the person's own updates; reading or dismissing one changes nothing else. `notify.summary` also carries a short mark for each list the person's capabilities already open (`lib/live-marks.mjs`), never what is in it |
| `portal.search` | `portal.access`, then per result: `case.read` (SPILL IDs), `leadership.read` (flagged SPILL IDs only), `assignment.own` (own assignments), `applicants.read` / `membership.read` (names and applicant IDs) | references, names and a status — never SPILL text, replies, addresses or phone numbers |

`test/today.test.mjs` proves the boundaries: a new SPILL reaches coordinators' Today with its reference
and nothing of what it says; a flagged SPILL reaches leadership first and never supporters; search
returns only what the person may open.

## Actions per capability

Actions that email someone (`coord.junk`, `coord.reopen`, `coord.approveDispatch`, `coord.remind`, `coord.cancelAssignment`, `coord.changeDeadline`, `coord.review.revise`, `coord.package.send`, `applicants.emailImported`, `applicants.decide`, `applicants.attendance`, `applicants.session`, `applicants.resend` and `reminders.send`) also answer `{ preview: true }` with the same capability:
the action runs, its emails are rendered and everything is rolled back. Any other action refuses
`preview`.

Of those, `applicants.emailImported`, `applicants.decide`, `applicants.attendance`, `applicants.session`, `applicants.resend` and `reminders.send` also answer `{ hold: true }`: what they queue waits as **held** on Portal › Held Mail until someone releases or discards it (`held.*`, below). Any other action refuses `hold`.

- `applicants.manage`: applicants.decide, applicants.attendance, applicants.session, applicants.connect, applicants.resend, applicants.withdraw, applicants.edit, applicants.response.edit, applicants.import.preview, applicants.import, applicants.emailImported, reminders.list, reminders.summary, reminders.send, held.list, held.view, held.release, held.discard
- `applicants.read`: applicants.overview, applicants.list, applicants.detail, applicants.emails, applicants.response, applicants.file, applicants.forms, applicants.csv, applicants.training, applicants.imported
- `assignment.own`: supporter.assignments, supporter.assignment, supporter.accept, supporter.decline, supporter.return, supporter.saveDraft, supporter.submit, supporter.recommend
- `availability.own`: supporter.availability
- `case.claim`: coord.claim, coord.coordinators
- `case.dispatch`: coord.approveDispatch, coord.cancelAssignment, coord.changeDeadline, coord.remind, reminders.list, reminders.summary, reminders.send
- `case.flag`: coord.flag
- `case.identity`: coord.identity
- `case.match`: coord.recommend, coord.propose, coord.withdraw
- `case.package`: coord.package.compose, coord.package.preview, coord.package.approve
- `case.queue`: coord.queue
- `case.read`: coord.case, coord.topics
- `case.review`: coord.review.approve, coord.review.revise, coord.review.notUsable, coord.review.edit
- `case.screen`: coord.screen, coord.clear, coord.topic.add, coord.junk, coord.junkPlan, coord.reopen, coord.unjunk
- `case.send`: coord.package.send, coord.package.abandon, coord.close
- `case.triage`: coord.triage, coord.triage.resolve
- `content.edit`: editor.state, editor.saveDraft, editor.discard, editor.validate, editor.compare, editor.previewEmail, editor.upload, editor.assets, testing.notes, testing.noteStatus, feedback.summary, feedback.submissions, feedback.add, feedback.decide
- `content.publish`: editor.publish, editor.rollback
- `content.test_send`: editor.testSend, editor.testRecipients
- `directory.read`: people.directory
- `forms.own`: myforms.list, myforms.form, myforms.upload, myforms.submit
- `inbound.resolve`: coord.inbound.resolve
- `leadership.act`: lead.assign, lead.consult, lead.socOpened, lead.soc, lead.close
- `leadership.read`: lead.list, lead.case, lead.reviewers, feedback.summary
- `leadership.reveal`: lead.reveal
- `master.password`: auth.master.password, auth.master.connect.unlink
- `membership.activate`: member.activate, member.pending, member.confirmPending
- `membership.read`: member.pipeline, member.person, member.year
- `membership.suspend`: member.suspend, member.restore
- `membership.roster`: member.roster.preview, member.roster.import, member.forms.preview, member.forms.import, member.alumni, member.alumni.preview, member.alumni.import, member.alumni.hide
- `membership.year`: member.startYear, reminders.list, reminders.summary, reminders.send, held.list, held.view, held.release, held.discard
- `ops.audit`: ops.audit
- `ops.ban`: ops.ban.add, ops.ban.lift
- `ops.health`: ops.health
- `ops.queue`: ops.queue, ops.mail.retry, ops.mail.cancel, ops.mail.reconcile, ops.mail.sendNow, ops.mail.release, ops.mail.view, held.list, held.view, held.release, held.discard
- `ops.signins`: ops.signins
- `ops.sync`: ops.drive.retry, ops.sync.run
- `portal.access`: me, people.photos, me.photo.set, auth.signout, portal.refused, readiness.mine, testing.return, testing.note, work.today, work.claim, work.release, notify.summary, notify.list, notify.read, notify.readAll, notify.dismiss, portal.search, policy.ai, policy.aiAgree
- `practice.library`: library.list, library.publish, library.setActive
- `practice.own`: practice.mine, practice.get, practice.accept, practice.decline, practice.saveDraft, practice.submit, practice.recommend
- `practice.review`: practice.reviewQueue, practice.attempt, practice.feedback.draft, practice.feedback.preview, practice.feedback.approve
- `practice.send`: practice.options, practice.preview, practice.send, practice.pending, practice.confirmPending, practice.resend, practice.reassign, reminders.list, reminders.summary, reminders.send
- `purge.execute`: purge.execute
- `purge.preview`: purge.preview, purge.ledger
- `resources.browse`: resources.search
- `resources.map`: coord.topicMap, coord.topicMap.save
- `roles.confirm`: ops.roles, ops.roles.decide, ops.permissions, ops.permissions.find, ops.permissions.person, ops.permissions.who, ops.permissions.refusals
- `roles.permissions`: ops.permissions, ops.permissions.save, ops.permissions.find, ops.permissions.person, ops.permissions.who, ops.permissions.refusals
- `roles.view`: ops.roles, ops.permissions, ops.permissions.find, ops.permissions.person, ops.permissions.who, ops.permissions.refusals
- `settings.deadlines`: ops.settings, ops.setting.save, ops.settings.apply, ops.policy.create
- `settings.intake`: ops.settings, ops.setting.save, ops.settings.apply, ops.announcements, ops.announcements.save
- `settings.leadership`: ops.settings, ops.setting.save, ops.settings.apply
- `settings.mail`: ops.settings, ops.setting.save, ops.settings.apply
- `settings.membership`: ops.settings, ops.setting.save, ops.settings.apply
- `settings.program`: ops.settings, ops.setting.save, ops.settings.apply
- `settings.workflow`: coord.testCase, ops.settings, ops.setting.save, ops.settings.apply
- `testing.accounts`: ops.testAccounts, ops.testAccounts.password, ops.testAccounts.switch
- `testing.manage`: testing.status, testing.set, testing.load, testing.actAs, testing.mailbox, testing.mail, testing.notes, testing.noteStatus, testing.reset, testing.copies

## Recruitment (N10–N11; local build)

Membership Coordinators and Associate Directors have `recruitment.manage`: independently toggle question/signup and
group requests, read and mark requests handled, read subscriber status and save custom message drafts. Associate
Directors have `recruitment.approve`: review automatic templates/rules once and preview/approve custom bulk messages.
The existing Admin override mechanism can delegate staff permissions; Student Supporters receive none of these tools.
No signup/request grants an account, training completion, activation or confidential access.
