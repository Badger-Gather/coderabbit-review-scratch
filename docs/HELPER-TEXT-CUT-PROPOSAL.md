# Helper-text cuts — proposal (START-HERE Q4)

Ruled 30 October 2026: every row approved, to be applied in the next code batch (START-HERE N2). Applied the same day:
see *Applied* at the end.
Rebuilt on 30 October 2026 from the copy registry (`site/shared/copy/*`); the 25 October proposal was lost with its
cloud container.

## How the rows were chosen

All 318 keys outside the public pages, policies and emails whose name marks them as help (`.help`, `.intro`, `.body`, `.explain`, `.fieldHelp` and the like)
were listed by length, and the registry was searched for the same words under two keys. A row is here when its text
restates what the screen already shows, explains a one-time task on every visit, or repeats another key. Safety,
crisis, privacy, consent, confidentiality and validation text is never cut: those are listed at the end as kept on
purpose. Screens are named from each key's prefix; whether a text is already folded under **More help** on its screen
was not checked (unverified). Published text wins over the shipped default, so a cut made here also needs the live
text cleared where it was edited (Website & Email › All Text).

## Decisions for the owner

| Decision | Options (recommended first) |
|---|---|
| The rows below | **(Recommended) Apply them as proposed, in one batch.** · **Apply the Merge rows only.** One copy of each fact, no wording lost. · **Leave as is.** |

## Rows

| # | Key | Screen | Now (start) | Proposal | Why |
|---|---|---|---|---|---|
| 1 | `ops.perm.help` | Operations › Roles & Permissions | "SPILL has six roles, each starting with the standard set…" (553 characters) | Shorten to its first two sentences | The wizard names each lock beside the permission (`ops.perm.lock.*`), so the rules are repeated |
| 2 | `ops.roles.help` | Operations › Roles | "A role with confidential permissions … gives those only once an Associate Director…" | Keep; cut the same rule from row 1 | Says the confirmation rule where confirming happens |
| 3 | `ops.test.help` | Operations › Test Accounts | "Three Student Supporter accounts for live testing…" (498) | Shorten to one sentence; the rest to `docs/CONFIGURATION-CHECKLIST.md` | Set-up done once (owner, 30 Oct: set-up all done) |
| 4 | `testing.intro` | Testing mode | "Testing mode lets you try every part of Badger SPILL…" (422) | Shorten to its first two sentences | Its last sentence names buttons the page already shows |
| 5 | `testing.copies.help` | Testing mode › Copies | "To see the emails arrive in a real inbox…" (315) | Shorten to the first two sentences | The rest describes the transport's internals |
| 6 | `ops.wiz.questions.explain` | Operations › Settings wizard | "A Student Supporter working on a SPILL can ask…" (372) | Shorten to what the switch does, and keep "Neither email carries the question or the answer" | The flow itself is the questions tutorial's job |
| 7 | `portal.held.intro` | Mail › Held Mail | "Emails someone chose to hold instead of sending…" (324) | Cut the last sentence (the morning email) | That email is the sender's business, not this screen's |
| 8 | `member.activate.help` | Membership › a person | "Membership decides whether to activate…" (302) | Shorten to "Activation issues the supporter ID and sends the Registered Student Supporter email." | The readiness checklist on the same page lists the requirements |
| 9 | `editor.find.help` | Website & Email › Search All Text | "Find words anywhere…" (293) | Keep the first two sentences | Saving and publishing are the editor's usual buttons |
| 10 | `editor.find.replace.help` | Search All Text › Replace | "Replace changes the words in every text that matches…" | Keep the sentence about placeholders only | It is the safety part: it says what Replace never breaks |
| 11 | `member.alumni.help` | People › Alumni | "Everyone the public Alumni page lists…" (281) | Shorten to the first two sentences | Upload and Hide are the page's own buttons |
| 12 | `ops.wiz.reminders.explain` | Operations › Settings wizard | "Supporters get one reminder before the deadline…" (278) | Keep the second sentence only | The first restates the reminder settings above it |
| 13 | `applicants.import.help` | Applicants › Imported Applications | "Bring in applications from the old Google Form…" (270) | Shorten to the first and last sentences | The Google Forms stay open (owner, 30 Oct), so this is used again; the middle sentence restates the page |
| 14 | `member.forms.file.help` | Membership › Upload form answers | "In the Administration workbook, open the form's tab…" (360) | Fold under **More help** | How to export a CSV is needed once |
| 15 | `member.alumni.file.help` | People › Alumni › Upload | "A CSV file, or cells pasted from a spreadsheet…" (217) | Fold under **More help** | Same: a one-time file format |
| 16 | `member.roster.fieldHelp.status`, `.stage`, `.availability` | Membership › Roster upload | The old tracker's values, one per field | Fold the three into one **Old tracker values** note | Three helper lines under fields; the owner's rule on the sister site is no helper text under fields |
| 17 | `ops.drive.help` | Operations › Drive | "Workbook Sync copies each upload … SPILL_DRIVE_FOLDER_ID…" (200) | Cut the variable name; keep "The portal keeps its own copy. Test uploads are never copied." | A setting name belongs in the configuration checklist |
| 18 | `ops.find.help` | Operations › Find a Permission Problem | "Someone can't do something they should…" (194) | Cut | The page's three parts are already named for these three checks (unverified) |
| 19 | `editor.history.permanent.help` | Website & Email › History | "Copies everything published … Paste it to Claude…" (233) | Fold under **More help** | A rare maintenance task |
| 20 | `portal.tour.today.body` | Show Me Around, Today | "Review tasks requiring your attention…" (265) | Shorten to its first sentence | The stop points at the tabs it names |
| 21 | `help.editHint` | Help & Tutorials | "To change a tutorial's words…" (179) | Show only to someone who can edit text | Others can't do it |
| 22 | `portal.work.waiting.*` and `portal.journey.waiting.*` | Today and a person's journey | "Waiting on a Response Coordinator", "Waiting on the Membership Coordinator" | Merge: one key each | Same words twice; one copy of every fact (repo rule 6) |
| 23 | `member.roster.problem.*` and `member.forms.problem.*` (4 pairs), `member.roster.confirm.missing` and `member.forms.confirm.missing`, `member.roster.file.missing` and `member.forms.file.missing` | Roster upload and form-answer upload | e.g. "Not a valid email address." | Merge each pair into one shared key | Validation text kept word for word, held once |
| 24 | `errors.form.email` and `errors.email.invalid` | Forms and sign-in | "Enter a complete email address, like netid@wisc.edu." | Merge | Same message twice |

## Kept on purpose (not cut)

Safety, privacy, consent, confidentiality or validation, each shown where the decision is made:
`purge.help` (cannot be undone), `member.suspend.help`, `supporter.response.help` (no name or contact details),
`supporter.question.help` and `coord.question.help` (what the emails carry), `supporter.aiPolicy.intro`,
`response.oneTime.body`, `ops.opens.help` ("never by whom"), `ops.signins.help` ("Nothing here is ever about a
SPILLer"), `ops.bans.help`, `ops.wiz.mail.explain` (Live sends real email), `ops.wiz.intake.explain` (break mode),
`editor.feedback.pending.help` (remove identifying details), `editor.feedback.ratings.help`, `coord.testcase.help`,
`coord.send.cancel.body` and `portal.home.away.body` (what pressing does, and who is emailed), `member.transition.intro`
(who gets an email), every `errors.*` message, and every crisis line on the public pages.

## Applying it

A session applies the ruled rows in `site/shared/copy/*`, runs `npm run check` and `npm run editable`, and lists any
row whose live text was edited (published text wins), for the owner to clear in Website & Email.

## Applied (30 October 2026, not published)

Every row as written, with these readings:

- **Row 5** kept "Nobody it was meant for is sent anything": it is the safety part, which this proposal never cuts. The
  transport's internals ("from the account the test Mail Transport runs as") and "Replies to a copy are not filed" went.
- **Row 3**: the rest of `ops.test.help` is now a row of `docs/CONFIGURATION-CHECKLIST.md` › *In the portal*.
- **Row 16**: the three notes fold under one **Old Tracker Values** (`member.roster.oldTracker`) below the column pickers.
- **Row 21** needed no change: `help.js` already shows the hint only with `content.edit`.
- **Row 23**: five roster and form-answer problems were word for word the same (`email_missing`, `email_invalid`,
  `not_fictional`, `ambiguous`, `test_account`), so all five are one key each under `member.upload.*`, with the two
  confirm and file messages (`roster-file.mjs › uploadProblemKey`).
- **Row 24**: the forms now refuse a bad address with `email.invalid`, and `errors.form.email` is gone.

**Edited live:** of these keys, only `help.editHint` has published text (it was emptied), read from badgerspill.org's
published text on 30 October 2026. Nothing for the owner to clear.

