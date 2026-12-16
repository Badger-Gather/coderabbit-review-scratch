# Profile: Badger Supports intranet copy

The reviewed voice of `home.badgersupports.org`, built from Nicholas Sinn's answered preference
questions, his corrections, and one completed 2,882-row review. **Framework version 2.1.0, 2026-08-11.**

**This is transcription, not taste.** The wording decisions below were paid for. Do not substitute a
better-sounding phrase for a recorded one.

## Contents

- Identity, surface and version
- The copy owner and the authority order
- Which skill controls, on which surface
- Rule 0 — no helper text (ruled by Nicholas, 2026-08-11)
- Error text — the approved shapes
- Terminology settled 2026-08-11
- Terminology — one name per function
- Banned constructions
- Capitalisation rulings
- The escaping sweep — the call-site grep
- The derivation exception list
- Change-log row descriptions
- The organisational boundary
- Every string is editable — standing ruling, 2026-08-10
- Approved wording — Nicholas's direct answers
- Rule bank — Badger Supports UI Copy Voice Framework v1.0.0
- Contrastive examples — the decision boundary
- Round trip — this organisation's values
- Ruling log — dated cases and measured figures

## Identity, surface and version

- **Organisation:** Badger Supports. A student-run, non-clinical peer-support RSO at UW–Madison.
- **Surface this profile governs:** `home.badgersupports.org` — the intranet, every string.
- **Framework version:** 2.1.0, 2026-08-11. Rule bank version 1.0.0, as of 2026-08-10, status active.
- **Internal skill for Nicholas.** On load, check `skill-observations/log.md` for OPEN observations
  tagged to this skill.
- **Established verdict words** for assessment feedback: **"Correct."** / **"Incorrect."** then the
  principle or next action.

## The copy owner and the authority order

**Copy owner: Nicholas Sinn.** The engine's ladder, with him named:

1. Nicholas's latest explicit correction on the same issue.
2. His direct answer to a preference question — the approved-wording bank below holds them, and
   **exact approved wording controls over any general style preference when the same fact pattern
   appears.**
3. An active binding rule — the rule bank below.
4. A rewrite he explicitly accepted.
5. The nearest completed rewrite from the latest full batch.
6. A repeated pattern across accepted edits.
7. The voice, tone and component rules in the engine.
8. Current external UX-writing / accessibility / plain-language guidance.

More recent and more specific controls. External guidance never overrides an established Badger
Supports preference unless the established wording is false, unsafe, inaccessible or functionally
misleading. Judge authority by content and formal status — never by filename, tab, author label or
modification date.

**BSS-AUTH-001 is binding:** the latest explicit correction from Nicholas controls over earlier rules
and examples for the same issue.

## Which skill controls, on which surface

| Surface | Controlling skill |
|---|---|
| `home.badgersupports.org` — the intranet, every string | **`intranet-copy` + this profile** |
| `badgersupports.org`, `supportbadgers.org` — public and member-facing marketing | `org-voice` (+ `profiles/badger.md`) |
| Board memos, reports, governance documents | `house-style-conformance` |
| The intranet's architecture, build loop, components, renderer, `ed()` / `edb()` | `badger-intranet-framework` |
| Guided step-by-step flows on the intranet | `bss-intranet-wizards` |
| Standing this intranet up for another organisation | `intranet-fork` |

`guiding-hand-copy` contributes its tone battery (`scripts/audit_tone.py`) as a *check* on intranet
training and job-aid copy. It is not the wording authority here. `de-ai-writing` may run, but with the
register pinned.

## Rule 0 — no helper text (ruled by Nicholas, 2026-08-11)

His words: *"I really hate helper text."* Recorded after he removed about thirty explanatory sentences by name in
one session, three separate times.

**A sentence under a control earns its place or it goes.** Never write explanatory prose beneath a field, a switch,
a button or a card. If the label does not carry the meaning, fix the label.

- Write the control, delete the sentence under it, and check whether anything was actually lost.
- If you believe a sentence is load-bearing, **show it to him and ask** before it ships. Do not add it and hope.
- This is retroactive: the queue carries a standing sweep of the existing pages — admin panel, training, resources,
  roster first.
- **Exceptions, and only these:** an error, a legal/policy/safety sentence, and a wizard step's own question. Those
  are the content, not commentary on it.

Examples he struck, verbatim: *"A photo cannot be saved without a description. Event photos are automatically
deleted 30 days after each event."* · *"Withdrawn keeps the event and its history but takes it off the page."* ·
*"Typing a room that is not on the list offers to save it, so the list grows on its own without anybody maintaining
it."* · *"Leave off for one team's own business."* Each of these states something true; none of them was needed
where it stood.

## Error text — the approved shapes

One shape, both routes. A wizard blocks the next step; a form blocks the save and marks the field. **Same sentence
either way** — build the check once and print it twice.

- *"Unable to Continue. End time must be after start time."*
- *"Unable to Continue. A sign-up address must begin with https://. Recommended links are When2Meet, Google Forms,
  or Google Sheets."*
- *"Unable to Save. Describe the photo so it works with a screen reader."*

Never a bare instruction (*"Add a name before going on."*), never a diagnosis of the person, never an apology.
**Where this skill owns the error sentence, do not use native `required` or `pattern` on the field** — the
browser blocks submit and prints its own words ("Please fill out this field"), the handler that prints the
approved sentence never runs, and a gate that only checks the dialog opens and closes passes with the error text
empty (3 Sep 2026). Validate in code and assert the sentence in the gate.
Where the approved-wording bank already holds a sentence for the same fact pattern, that sentence's operative
clause survives verbatim and only the lead changes to match the action.

## Terminology settled 2026-08-11

| Use | Not |
|---|---|
| Hide / Hidden | Withdraw / Withdrawn |
| No Primary Contact Set | Set this — the tracker records no regular chair |
| Scheduling Conflict | Two things already run at that time |
| Wellness & Support Contact | Assigned Wellness & Support Director |
| Event Primary Contact | Ask |
| Sign-Ups Open · Sign-Ups Full · No Sign-Up Required | any countdown, any places-left number |
| Bulk Add Wizard · Event Wizard · Settings Wizard · Start of Year Wizard | "step me through it" |

**Pre-flight: nothing says Withdraw.** Every superseded term in the "Not" column above is absent from
delivered copy, and the check is run rather than assumed.

## Terminology — one name per function

| Use | Not |
|---|---|
| Suspend / Suspend Account | Pause / Pause this account |
| Reactivate Account | Turn account back on |
| Version History | Every version, and how to go back |
| Restore Version | Put it back / Restore it |
| Review Changes | This is what would change |
| Apply Changes | Apply it |
| No Changes Detected | Nothing would change |
| No Changes Applied | Nothing was changed |
| Unable to Save Changes | That did not save |
| Unable to Complete This Action | That did not work |
| Sign Out | Log out |
| Permissions / Additional Permissions | Extra access / Extra permissions |
| My Account | Your account page |
| Edit Page | Edit this page |
| Student Director | Student leader (where the assigned role matters) |
| Director of Business Development | Business director |
| Training Record | Their training |
| Resource Information | Resource details may change |
| Central Time Zone | All times are Central |

## Banned constructions

"you can" · "where you left off" · "at any time" · "don't worry" · "this does not affect your" · "just" ·
"simply" · "make sure" · filler "remember" · "that did not work" · "that did not save" · "read it, then…" ·
"where it goes".

The rule bank's **Avoided phrases** list below carries the same set plus "Read it, then sign it once",
"All of them" and "Where it goes". Both lists are binding; where they differ, the union applies.

## Capitalisation rulings

- **"Central Time Zone"** — never "All times are Central", never "All Times in Central", never an
  exclamation point.
- Follow the established local pattern even where another style guide would differ.
- Title capitalisation for short headings, buttons and established status labels; sentence case for
  complete body and help sentences.
- Full sentences take punctuation. Ordinary buttons and short action labels take no terminal period.
- Preserve exact official names and quoted control names.
- Preserve en dashes, curly quotes and multiplication signs. Never propagate mojibake.
- Nicholas's note on the sign-out string: *"be sure to pays special attention to my capitalization"*.

## The escaping sweep — the call-site grep

**An escaping change is swept in two halves, and the second half is a grep, not a render diff.** The
stored values are one half; the **literal defaults at the call sites** are the other. Run

```
grep -nE '(ed|edb|edt)\("[^"]*", *"[^"]*&(amp|lt|gt|quot|#39);'
```

across `app.js` and every page file whenever an escaping rule changes. A render diff proves nothing
changed and cannot prove that what changed was already wrong: all 31 routes rendered identically before
and after, while `edb("app:signin:foot-legal", "Privacy, Terms &amp; Accessibility")` read as a visible
entity to every member until he looked at the page. The renderer-side rule belongs to
**badger-intranet-framework**, which owns `ed()` / `edb()`; the grep belongs here.

The full editable-string helper family: `ed` · `edt` · `edb` · `edf` · `edfb` · `edbh` · `edth`.

## The derivation exception list

**Where a display name is DERIVED from a code name, the derivation is the default and the map above
is the exception list — and the exception list has to be FINISHED.** A fallback that reads acceptably
is the one nobody notices is unfinished. Measured 7 Sep 2026 on the change log: eighteen writing
actions had no `LABEL` entry, so `labelFor()` fell through to a de-camelling of the function name and
the live log read *"Accept notice"*, *"Save weekly meeting"*, *"Hide event"*, *"Snapshot site"*,
*"Rollback events"*, *"Tidy roster"* — true, terse, and written in the code's vocabulary rather than
the screen's. Nicholas: *"have the log messages also be more user friendly, and more system like."*

## Change-log row descriptions

**Derive a row's description from what the request CARRIED, at the one place the row is written —
never by asking every handler to describe itself.** Thirty-three handlers each remembering to pass a
summary do not cover the action somebody adds next year; one rule at the write site does. Derive from
**field names, never values**, which is what makes it safe to run over a body the writer is otherwise
careful not to store: *"Changed name, role level, directorate and 2 more"*.

## The organisational boundary

Badger Supports provides **non-clinical peer support**. Not therapy, diagnosis, treatment, clinical
case management, medical advice, legal advice or emergency services. Never make a student employee or
director sound like a clinician, investigator, attorney, emergency responder or University authority
unless the source explicitly assigns that role.

BSS-PEER-001 is binding: preserve that Badger Supports provides non-clinical peer support and does not
provide therapy, diagnosis, treatment, clinical case management, or emergency services.

The engine's protected class reads, on this surface: **Crisis, referral, peer-support boundaries —
every contact, route, limitation, qualification and the non-clinical boundary survives.** The semantic
gates in pre-flight read **the non-clinical / privacy / safety / crisis / referral boundaries — all
preserved.**

**Confirmation shape, as recorded:** *"Suspend Account? - {name} will lose access."* — the placeholder
form; the approved-wording bank's entry 10 gives the shipped sentence, *"Suspend Account? - This user
will lose access."* Preserve whichever the source row carries.

## Every string is editable — standing ruling, 2026-08-10

**Every word a person reads on the intranet is editable in place** — including the legal notice, Terms,
the AI policy, compliance training and the phishing module. Computed values (counts, progress figures,
positions, timestamps) stay computed and are not overridable, because an override on a derived number
goes silently wrong the next time the underlying number changes.

Two consequences for anyone writing new copy here:

- A new string ships with an edit key. A string a director cannot reach is a string that goes stale.
- **Editability is reachability.** Copy that only appears in a collapsed section, a dialog, an error
  state or a toast is invisible to somebody editing the page, so the editor carries a hidden-text
  finder and a count. Any new interface state that can hold words must be reachable from it.

## Approved wording — Nicholas's direct answers

Transcribed verbatim from his answer file, 2026-08-10. **Exact approved wording controls
over any general style preference when the same fact pattern appears.** Do not paraphrase an
entry, and do not carry one into an unrelated context.

Where an answer is an instruction rather than a string (41, 54, and the note after 8), it is a
standing rule and is reproduced as written.

#### Sign-out note: Which wording should appear on the account page?

> Sign Out. Your progress is saved. (note be sure to pays special attention to my capitalization)

#### Account controls: Which explanation should administrators see?

> Suspend This Account. (Change from pause to Suspend)

#### 4. Training requirement: Which text should explain how a required module is completed?

> Required: Answer every question correctly to complete the module. You can retry any question.

#### 5. Account search: Which message should appear when no account matches the email address?

> Invalid username/email and password

#### 6. Event button: Which label should appear on the button for creating an event?

> Add Event

#### 7. Shoutouts empty state: Which text should appear when no shoutouts have been posted?

> No shoutouts yet.

#### 8. Training length: Which opening should replace the current advice-heavy explanation? Examples and required exceptions would remain below it.

> Listen first. Help the participant explore their options before offering a suggestion. Let them decide what works best for them.
> "Central Time Zone", no exclamation point, get rid of "All Times in Central", after we do 25 questions, redo the CSV and then ask me questions again to verify

#### 9. Import instructions: Which structure should administrators see?

> To import account updates: 1. Download and complete the template. 2. Upload the new file. 3. Review the detected changes and select or confirm the rows to update. 4. Select "Apply" to confirm changes.

#### 10. Account suspension: Assume the account belongs to Alex. Which confirmation should appear?

> Suspend Account? - This user will lose access.

#### 11. Temporary password: Which explanation should appear after a password reset?

> Temporary Password. Valid for one sign-in only.

#### 12. Save results: Which messages should appear after saving permissions?

> Success: Permissions Saved. Failure: Permissions Not Saved. Try Again.

#### 13. Restore error: Which message should appear when a restore cannot be completed?

> Unable to Restore. No changes were made. Try Again.

#### 14. Training retry: Which message should appear after an incorrect quick-check answer?

> Incorrect. Review the explanation and try again.

#### 15. Timesheet correction: Which text should replace the current reminder about honest mistakes?

> Contact the Director of Business Development if you find a timesheet error after the deadline or payment. They will help coordinate the correction with ASM.

#### 16. Account reactivation: Which confirmation should appear before restoring access?

> Reactivate Account? - This user will regain access.

#### 17. Media request training: Which instructions should team members see?

> Received a Media Request? Forward it to the Executive Director, Managing Director, or directors@badgersupports.org. Only authorized representatives may respond on behalf of Badger Supports.

#### 18. Change log: Which wording should explain a removed training requirement?

> Removed the “Facilitation Basics” requirement because no training module was available.  For a change log, I would establish a consistent rule: describe what changed first, then briefly explain anything the user needs to know. Avoid implementation details unless they affect the user.  Change Log Writing Instructions  Use this general structure:  [What changed]. [Why or what that means, if necessary].  * Start with a past-tense action: Added, Updated, Removed, Fixed, Improved, Renamed, Replaced, or Moved. * Name the feature, requirement, or page directly. * Keep each entry to one or two short sentences. * Explain why only when the reason helps the reader understand the change. * Mention administrator actions only when someone may need to take follow-up action. * Avoid phrases such as “we have,” “we decided to,” or technical implementation details. * Use quotation marks for exact names of modules, requirements, buttons, or features. * Do not capitalize words such as removed or requirement unless they are part of an official name.

#### 19. Individual training record: Which heading should appear on a person’s account page?

> Training Record

#### 20. Missing page: Which message should appear when a page cannot be found?

> Page Not Found. Return Home.

#### 21. Organizational email: Which instructions should introduce the email requirements?

> Badger Supports Email. Send from your @wisc.edu address or directors@badgersupports.org. Do not use a personal email address. Copy directors@badgersupports.org on organizational messages.

#### 22. Event photo retention: Which notice should administrators see?

> Event photos are deleted 30 days after the event ends.

#### 23. Incomplete contact rows: Which error should appear?

> Unable to Save. Complete the description and identification fields for {n} rows, then try again.

#### 24. Additional permissions: Which explanation should appear on an account?

> Additional Permissions - Grant permissions when a user needs access beyond what is provided by their role.

#### 25. Help card heading: Which capitalization and wording should appear?

> Where Do I Log My Hours?

#### 26. Event link warning: Which message should appear for an unrecognized link?

> Recommended links are When2Meet, Google Forms, or Google Sheets.

#### 27. Upcoming events empty state: Which text should appear when nothing is scheduled?

> No Upcoming Events.

#### 28. Announcement error: Which message should appear when an announcement cannot be posted?

> Unable to Post Announcement. Try Again.

#### 29. Version history: Which explanation should appear above saved resource versions?

> Changes are saved automatically. View or restore previous versions.

#### 30. Participant privacy: Which wording should appear in compliance training?

> Participant Privacy. Team members must not photograph or record peer-support groups, share participant stories or identifying information without authorization or consent, or collect unnecessary information. Confidentiality may be limited by safety or University reporting requirements.

#### 31. Version restoration: Which confirmation should appear before restoring a previous version?

> Restore Version {n}? - This version will replace the current version.

#### 32. Reporting page: Which introduction should help team members choose a reporting option?

> Report a Concern or Mistake. Choose the option that best matches what you need to report.

#### 33. Training scenarios: Which wording should introduce a timesheet example?

> Jordan finds an incorrect time entry after the payroll deadline. What should Jordan do?

#### 34. Payroll deadline: Which instructions should appear in timekeeping training?

> Submitting Hours. Submit hours after each work session and no later than 4:00 PM on the final Friday of each pay period. Submit later hours by Sunday night.

#### 35. Program approval: Which boundary should appear in programming training?

> Confirm approval before committing Badger Supports to a program, partnership, payment, or purchase.

#### 36. Reporting guidance: Which introduction should appear before the list of reportable issues?

> Report mistakes and concerns promptly.

#### 37. Phishing introduction: Which text should replace the current long opening?

> Complete this training to learn how to recognize and report phishing emails involving Badger Supports.

#### 38. Message review: Which guidance should establish the main process?

> Unexpected Request? Verify it through a contact method you already trust before taking action.

#### 39. Phishing reports: Which instructions should appear in the training?

> Report Suspicious Messages. Report the message to UW–Madison, then notify directors@badgersupports.org if it involves Badger Supports.

#### 40. Links and files: Which guidance should cover links, attachments, and QR codes?

> Before opening an unexpected link, attachment, or QR code, verify the request through a contact method you already trust.

#### 41. MFA request: Which instructions should appear when someone receives an unexpected sign-in request?

> You aren't suppose to create new text, just change current ones. I prefer option 3

#### 42. Exposed password: Which instructions should appear if someone entered their password on a suspicious page?

> Entered Your NetID Password? Change it immediately and contact the DoIT Help Desk. Notify directors@badgersupports.org if the message involved Badger Supports.

#### 43. Admin page introduction: Which replacement should appear?

> Manage Accounts & Intranet Information

#### 44. Resource information: Which notice should appear?

> Last Reviewed: August 2026. Confirm current details on the official website.

#### 45. Training feedback: Which explanation should follow an incorrect response?

> Incorrect. This response generalizes the participant’s experience and predicts an outcome that cannot be known.

#### 49. Training page: Which Help text should appear?

> View required training, completion status, and due dates for the current academic year.

#### 50. Area page: Which message should appear when no content is available?

> Training or Resources Not Yet Available

#### 51. Shared link: Which description should replace the implementation-focused note?

> Shared Link - Used on the Initiatives and Resources pages.

#### 52. Compliance training format: Which text should explain how training is divided?

> Compliance Training includes 19 modules: 8 completed here and 11 presented during Fall Training.

#### 53. Resource and crisis guidance: Which Help text should appear?

> Resources. Search by need, name, or service. For crisis support, call or text 988 or call UHS at 608-265-5600, option 9.

#### 54. AI policy administration: Which text should replace the current rhetorical wording?

> No change, keep this current text: Badger Supports recognizes the potential of artificial intelligence (AI) and large language models to improve workflow efficiency, particularly for student leaders managing academic and organizational responsibilities. While AI can be a helpful tool for brainstorming, organizing, or accelerating work, it presents distinct risks when used in ways that compromise the authenticity, warmth, and student-centered tone of the organization.  Badger Supports is rooted in human connection, community care, and the lived experiences of students. AI-generated materials, especially when misused, can appear impersonal or misleading. To maintain the integrity of our voice, and to avoid confusion or misrepresentation of our work, the following guidelines govern the appropriate use of AI. This content was created by someone else.

#### 55. Announcements page: Which introduction should replace “Read what the directors have posted, newest first”?

> Director Announcements

#### 56. Area assignments: Which message should appear when no team members are assigned?

> No Team Members Assigned.

#### 57. Timesheet feedback: Which explanation should follow “Attended Craft Night”?

> Use a specific action word, program name, and 2–3 tasks to describe the work performed.

#### 58. Reporting card: Which explanation should replace the current text?

> Use the feedback form for concerns about people, the work environment or safety. Contact the Director of Business Development for payroll or inventory issues.

#### 59. People page: Which introduction should appear?

> Meet your peers that power Badger Supports. View our current team and update your profile under My Account.

#### 60. Sign-in addresses: Which explanation should appear on an account?

> Add multiple email addresses to one account. Each address uses the same password and training record.

#### 61. Password requirement: Which helper text should appear below the new-password field?

> New passwords must be at least 8 characters.

#### 62. Resources card: Which text should replace “Where to point someone who needs more than peer support”?

> Find resources for needs beyond peer support.

#### 63. Account merging: Which explanation should administrators see?

> Merge Accounts. Combine duplicate accounts without overwriting existing information.

#### 64. Account merging: Which confirmation should appear before duplicate accounts are combined?

> Merge {other} into this account? - The duplicate account will be removed.

#### 65. Help page: Which introduction should appear above the common questions?

> Common Questions. Contact the directors if your question is not listed.

#### 66. Roster import: Which explanation should cover additional columns and blank cells?

> Unrecognized columns are ignored. Blank cells do not replace existing roster information.

#### 67. Logging hours: Which Help text should appear below “Where Do I Log My Hours?”

> Enter your hours in Workday and the Accountability Tracker after each work session. Review Compliance Training for instructions and corrections.

#### 68. Starting password: Which message should appear on My Account?

> Create a New Password. Replace your starting password before continuing.

#### 69. Shoutouts card: Which description should appear on the Home page?

> Recognize a team member.

#### 70. Self-reported training: Which explanation should appear?

> Self-Reported Completion. Confirm when you’ve completed this requirement.

#### 71. Profile photo: Which visibility notice should appear?

> Profile Photo. Visible on the People page.

#### 72. Contact directory: Which introduction should appear?

> Find who handles common Badger Supports questions and requests.

#### 73. Roster information: Which helper text should appear on My Account?

> Contact a director to update your roster information.

#### 74. Event time: Which error should appear when the end time is before the start time?

> Unable to Save. End time must be after start time.

#### 75. Sign-in addresses: Which permission notice should administrators see?

> Only a Super Admin can change sign-in addresses.

#### 76. Temporary password: Which helper text should administrators see?

> Temporary Password - Shown once and valid for one sign-in.

#### 77. My Account overview: Which description should appear in Help?

> Manage your photo and password under My Account. Contact a director to update roster information.

#### 78. Honest mistakes: Which reassurance should appear in reporting training?

> Reporting an honest mistake is the right first step.

#### 79. Reporting Help: Which heading should replace “Where do I raise a concern”?

> Where Do I Raise a Concern?

#### 80. Requirement notification: Which confirmation should replace “Added, and everyone has been told”?

> Requirement Added. Team Members Notified.

#### 81. Font weight: Which instruction should replace “Use weight, rather than a new font, to set the order of a page”?

> Use font weight to establish the page hierarchy.

#### 82. Timekeeping job aid: Which introduction should replace the current casual explanation?

> Timekeeping Requirements. Accurate timekeeping is required to maintain complete payroll and funding records.

#### 83. Competency outcome: Which text should replace “You can end a conversation somewhere, rather than having it stop”?

> Learn how to end a conversation clearly and supportively.

#### 84. Housing initiative: Which heading should replace “The resources the page points at”?

> Explore Housing Resources

#### 85. Contact directory: Which confirmation should replace “Saved. People and the area pages show this now”?

> Changes Saved. People and Area Pages Updated.

#### 86. Quick checks: Which instructions should replace the current casual explanation?

> Complete all questions correctly. Review feedback and retry any incorrect response.

#### 87. Event details: Which heading should replace “What the shift involves”?

> Responsibilities

#### 88. Event details: Which heading should replace “Who it suits”?

> Recommended For

#### 89. Additional permissions: Which explanation should administrators see?

> Roles provide standard access. Additional permissions provide access to specific administrative tasks.

#### 90. Changelog description: Which text should replace the current sentence about editing information beside each value?

> Added inline editing for account information.

#### 91. Roster import: Which instructions should replace the current long explanation?

> Download the template, complete it, and upload the file. Similar column names are matched automatically. Review and select changes before applying them.

#### 92. Training answer: Which realistic response should replace “That’s a dumb idea, you should just go out and make new friends”?

> “Focusing on this will not help. You should go out and make new friends.”

#### 93. Reporting page: Which text should replace the current closing reassurance?

> Badger Supports supports team members and addresses concerns with care, transparency, and follow-through.

#### 94. Forgot password: Which sign-in guidance should appear?

> Contact a Student Director to reset your intranet password; UW–Madison NetID credentials remain unchanged.

#### 95. ASM resource: Which description should replace “changing something on campus rather than just complaining”?

> Working through student government to improve campus policies and services.

#### 96. Shoutout prompt: Which placeholder should replace “What happened, and who made it happen”?

> What would you like to recognize?

#### 97. Event photos: Which retention notice should appear?

> Event photos are automatically deleted 30 days after each event.

#### 98. Restore point: Which confirmation should replace “Putting the site back to restore point {n}”?

> Restore the Intranet to Point {n}?

#### 99. Work injury: Which feedback should follow an incorrect response?

> Incorrect. Report work-related injuries within 24 hours and submit the required form to the listed supervisor.

#### 100. Photo upload: Which HEIC error should appear?

> HEIC Photos Are Not Supported. Export the photo as a JPEG and try again.

#### 101. Search shortcut: Which instruction should appear?

> Press / to search areas, pages, and links.

#### 102. Length limit: Which error should appear when edits are too long?

> Unable to Save {n} Edit(s). Shorten the section and try again.

#### 103. Skills Guide: Which error should replace “That link doesn't go anywhere any more. Here's the whole guide”?

> Unable to Open This Skill. Return to the Skills Guide.

#### 104. Training records: Which explanation should administrators see?

> View assigned, completed, and excused training.

#### 105. Request limits: Which explanation should replace the current technical note?

> Request limits prevent automated overuse without affecting normal administrative activity.

#### 109. Admin panel: Which introduction should replace the current explanation?

> Manage accounts individually or through roster import. Update page wording with Edit Page.

#### 110. Restore points: Which explanation should appear?

> Restore Points. Save all current lists and page content.

#### 111. Training progress: Which explanation should appear?

> Training progress is saved automatically between sessions.

#### 112. Resource verification: Which notice should appear?

> Resource Information. Verify current hours, costs, and eligibility with the provider.

#### 113. Notice publication: Which explanation should appear before publishing version {built}?

> Publish Version {built}? This will replace Version {live} and require all members to agree again.

#### 114. Start of Year checklist: Which Help text should appear?

> Complete the 14-step Start of Year Checklist. Progress resets July 1 and is retained by academic year.

#### 115. Resource descriptions: How should I edit long descriptions adapted from service providers?

> Rewrite them as neutral summaries of services, eligibility, limitations, and next steps.

#### 116. Legal and safety sections: How aggressively should I edit text that states formal boundaries, crisis routes, or limitations?

> Tighten repetition while preserving every boundary, contact, consequence, and qualification.

#### 117. Search metadata: How should I treat pipe-delimited keyword strings that are not displayed as interface text?

> Standardize wording and capitalization while preserving every search concept.

#### 118. Historical changelog entries: How should I edit notes that distinguish recorded facts from reconstructed or inferred changes?

> Tighten the wording while preserving every date, uncertainty qualifier, source basis, and known limitation.

#### 119. Design system guidance: How much technical rationale should remain behind rules for layout, color, accessibility, and component behavior?

> Keep measurements, examples, and technical rationale when they help future maintainers.

#### 120. Provenance notes: How should I treat dates, source names, retrieval details, and transcription status?

> Standardize them into a compact format while preserving every fact.

## Rule bank — Badger Supports UI Copy Voice Framework v1.0.0

Owner Nicholas Sinn · as of 2026-08-10 · status active.

Every rule carries an id, a strength and the evidence that put it there. **binding** rules are not
preferences. A later explicit correction supersedes any of them (BSS-AUTH-001).

#### BSS-AUTH-001 · binding · active

The latest explicit correction from Nicholas controls over earlier rules and examples for the same issue.

- Scope: all
- Evidence: Nicholas decision on later corrections (2026-08-10)

#### BSS-CORE-001 · binding · active

Keep only information needed to understand the feature, complete the task, or understand the consequence.

- Scope: all visible copy
- Exceptions: formal meaning, safety, informed consent, necessary educational context
- Evidence: Standing UI Copy Review Guidance (2026-08-10)

#### BSS-CORE-002 · binding · active

Seek meaningful edits across approximately 70–80% of comparable rows, aiming toward the upper end when defensible; do not use cosmetic synonym swaps to satisfy the range.

- Scope: comparable full inventories, ordinary interface copy
- Exceptions: formal verbatim content, substantive educational material already effective, code-only rows, fixed names and identifiers
- Evidence: Nicholas correction to the preliminary high-Keep pass (2026-08-10)

#### BSS-CORE-003 · binding · active

Write in a professional, concise, instructional, direct, calm, and administratively neutral voice.

- Scope: all visible copy
- Exceptions: welcome, recognition, support-oriented reassurance
- Evidence: Repeated answers and standing guidance (2026-08-10)

#### BSS-TONE-001 · default · active

Allow a warmer tone only when it helps welcome, recognize, reassure, or support the reader; keep it brief and functional.

- Scope: welcome, people, recognition, support-oriented pages
- Exceptions: safety, destructive action, formal requirement
- Evidence: Welcoming-page and people-page answers (2026-08-10)

#### BSS-STRUCT-001 · binding · active

Lead with the action or essential fact and remove introductions that repeat the page, feature, or heading.

- Scope: sentences, help text, instructions
- Exceptions: a condition that must be understood before acting
- Evidence: Standing guidance and accepted edits (2026-08-10)

#### BSS-STRUCT-002 · default · active

Prefer one sentence; use two only when the second fact is necessary for action, consequence, safety, or an informed decision.

- Scope: routine UI copy
- Exceptions: ordered procedures, complex formal content, substantive education
- Evidence: Standing guidance (2026-08-10)

#### BSS-VOICE-001 · binding · active

Remove casual and conversational constructions when a neutral software convention is clearer.

- Scope: all visible copy
- Exceptions: deliberately warm welcome or recognition copy
- Evidence: Repeated corrections including Read it, then sign it once and That did not work (2026-08-10)

#### BSS-VOICE-002 · default · active

Prefer neutral administrative constructions such as is saved, remains unchanged, is retained, requires, replaces, restore, and verify.

- Scope: routine administration, system status, help text
- Exceptions: active reader instruction is clearer
- Evidence: Standing guidance and accepted account, restore, and version examples (2026-08-10)

#### BSS-VOICE-003 · default · active

Use you for a real reader action; omit you can and other filler; name a role when responsibility or authority matters.

- Scope: reader address
- Evidence: Question answers and standing guidance (2026-08-10)

#### BSS-MECH-001 · binding · active

Use established local title capitalization for headings, buttons, and short interface labels; use sentence case for full-sentence body and help copy.

- Scope: headings, buttons, short UI labels
- Exceptions: official names, literal quoted labels, saved component-specific pattern
- Evidence: Nicholas capitalization note and approved headings (2026-08-10)

#### BSS-MECH-002 · default · active

Use punctuation on complete sentences and omit terminal periods from ordinary buttons and short labels.

- Scope: punctuation
- Exceptions: saved exact status-label pattern
- Evidence: Approved button and sentence examples (2026-08-10)

#### BSS-COMP-001 · binding · active

State what could not be completed, what remained unchanged when material, and the known recovery action; avoid blame and casual failure wording.

- Scope: errors, blocked states
- Evidence: Permissions, restore, announcement, event-time, length-limit, and HEIC answers (2026-08-10)

#### BSS-COMP-002 · binding · active

Name the action as a short question, then state its material consequence once.

- Scope: confirmations, destructive or consequential actions
- Evidence: Suspend, reactivate, restore, merge, and publish answers (2026-08-10)

#### BSS-COMP-003 · default · active

State the completed action, then the resulting status only when it is not already obvious.

- Scope: success states
- Evidence: Requirement, contact-directory, and permission save examples (2026-08-10)

#### BSS-COMP-004 · default · active

State the task, rule, absence, or next step without blame; add a next action only when one exists.

- Scope: help text, empty states
- Evidence: Help and empty-state answers (2026-08-10)

#### BSS-TERM-001 · binding · active

Use one preferred name for each role, page, action, destination, and state across all rows.

- Scope: repeated interface terms
- Exceptions: a longer form is needed for first-use clarity
- Evidence: Repeated terminology corrections (2026-08-10)

#### BSS-FACT-001 · binding · active

Rewrite existing copy; do not invent new facts, messages, instructions, features, deadlines, contacts, authority, promises, or safeguards.

- Scope: all
- Exceptions: a user explicitly supplies the new information
- Evidence: Nicholas answer to the MFA-request question (2026-08-10)

#### BSS-PROT-001 · binding · active

Preserve operative duties, prohibitions, exceptions, deadlines, definitions, authority statements, conditions, consequences, and modal force; edit surrounding interface language only when meaning is unchanged.

- Scope: policy, legal, compliance, payroll, privacy, safety, crisis, employment
- Exceptions: plain typographical correction with no possible semantic effect
- Evidence: Questions 116 and 121 plus transfer correction (2026-08-10)

#### BSS-PROT-002 · binding · active

Preserve names, roles, links, email addresses, phone numbers, routes, filenames, identifiers, placeholders, dates, counts, amounts, quoted labels, and functional tokens unless explicitly corrected.

- Scope: protected tokens
- Evidence: CSV integrity and meaning-preservation instructions (2026-08-10)

#### BSS-TRAIN-001 · binding · active

Rewrite introductions, progress, completion instructions, learning outcomes, prompts, and feedback to be concise and instructional while preserving correct answers and assessment logic.

- Scope: training infrastructure, assessment mechanics
- Exceptions: formal verbatim requirement
- Evidence: Training answers and transfer correction (2026-08-10)

#### BSS-TRAIN-002 · binding · active

Keep distractors realistic and instructionally distinct; do not use absurd, humiliating, sarcastic, or needlessly harsh wording; explain the principle without judging the learner.

- Scope: incorrect answer choices, training feedback
- Evidence: Questions 14, 45, 92, 99, and 122 (2026-08-10)

#### BSS-EDU-001 · default · active

Keep substantive educational material when it is accurate, professional, and pedagogically useful; do not protect surrounding interface infrastructure merely because it appears in the same module.

- Scope: substantive educational content outside interface infrastructure
- Exceptions: professionalism, neutrality, readability, or learner-treatment defect
- Evidence: Nicholas correction on protected content and AI Policy answer (2026-08-10)

#### BSS-PEER-001 · binding · active

Preserve that Badger Supports provides non-clinical peer support and does not provide therapy, diagnosis, treatment, clinical case management, or emergency services.

- Scope: peer support, resources, referrals, crisis
- Evidence: Badger Supports organizational boundary and resource answers (2026-08-10)

#### BSS-RES-001 · binding · active

Rewrite provider material as a neutral summary of services, eligibility, limitations, access or cost facts, and next steps; remove marketing language and unsupported benefits.

- Scope: resource and provider descriptions
- Exceptions: official service name and verified contact details
- Evidence: Question 115 (2026-08-10)

#### BSS-HIST-001 · binding · active

Start with a concise past-tense action, name the feature directly, and explain why only when it helps the reader; preserve dates and uncertainty.

- Scope: changelog
- Evidence: Questions 18, 90, and 118 (2026-08-10)

#### BSS-HIST-002 · binding · active

Preserve search concepts, source names, dates, retrieval details, transcription status, measurements, examples, and useful technical rationale while tightening redundant wording.

- Scope: provenance, search metadata, maintainer guidance
- Exceptions: rationale that merely restates the rule
- Evidence: Questions 117, 119, and 120 (2026-08-10)

#### BSS-HTML-001 · binding · active

Rewrite human-readable text while preserving functional structure, attributes, links, IDs, classes, data attributes, and placeholders exactly.

- Scope: HTML, templated copy
- Exceptions: explicitly authorized nonfunctional markup simplification
- Evidence: Question 123 and transfer prompt (2026-08-10)

#### BSS-CODE-001 · binding · active

Do not rewrite structural code as prose and do not delete functional fragments through a copy CSV without verified schema behavior; stop if the fragment may be visibly leaking or functionally affected.

- Scope: code-only rows, attribute fragments, harvesting artifacts
- Evidence: Sample CSV inspection and framework decision (2026-08-10)

#### BSS-CSV-001 · binding · active

Preserve headers, non-output cells, keys, row order, row count, encoding, quoting, and parseability; modify only designated replacement and decision fields.

- Scope: all CSV batches
- Evidence: CSV transfer requirements (2026-08-10)

#### BSS-CSV-002 · binding · active

Treat Changed today — was and Was (before today) as historical context only; never use them as the authoritative source text.

- Scope: historical CSV columns
- Evidence: Nicholas sample-CSV framework requirement (2026-08-10)

#### BSS-AMB-001 · binding · active

When context is insufficient for a confident edit, pause the batch and give Nicholas two or three plausible options; do not guess or return a partial CSV.

- Scope: ambiguous rows, uncertain schema
- Evidence: Nicholas framework decision dated 2026-08-10 (2026-08-10)

#### BSS-OUT-001 · binding · active

Return only the clean completed CSV with no summary, counts, notes, citations, or second deliverable.

- Scope: completed CSV reviews
- Exceptions: blocking missing file, ambiguity options, technical failure
- Evidence: Nicholas framework decision dated 2026-08-10 (2026-08-10)

#### BSS-VERS-001 · binding · active

Every reusable correction updates a versioned rule and adds a contrastive example; supersede prior records rather than deleting them and re-review all affected rows.

- Scope: later user corrections
- Exceptions: purely row-specific factual correction still adds an example but may not create a general rule
- Evidence: Nicholas framework decision dated 2026-08-10 (2026-08-10)

#### BSS-LOOP-001 · binding · active

Use one initial pass and no more than three improvement passes to maximize meaningful changes; stop at convergence, never cycle a row back to an earlier version, and never revise one row more than twice without user correction.

- Scope: CSV rewrite process
- Exceptions: a later cross-row consistency correction, Nicholas supplies a new correction
- Evidence: Nicholas bounded-loop request dated 2026-08-10 (2026-08-10)


### Terminology bank

| Preferred | Avoid | Context |
|---|---|---|
| Suspend | Pause | account access |
| Suspend Account | Pause this account | account control |
| Reactivate Account | Turn account back on | account control |
| Version History | Every version, and how to go back | saved versions |
| Restore Version | Restore it, Put It Back | version restoration |
| Review Changes | This is what would change | imports and previews |
| Apply Changes | Apply it | administration |
| No Changes Detected | Nothing would change | comparison state |
| No Changes Applied | Nothing was changed | result state |
| Unable to Save Changes | That did not save | error |
| Unable to Complete This Action | That did not work | generic error when no specific action name is available |
| Sign Out | Log out | account |
| Permissions | Extra access | authorization |
| Additional Permissions | Extra permissions | authorization |
| My Account | Your account page | navigation |
| Edit Page | Edit this page | page editing control |
| Student Director | student leader | password reset and assigned authority |
| Director of Business Development | business director | payroll and inventory |
| Central Time Zone | All times are Central, All Times in Central | event time notice |
| Training Record | Their training | individual account |
| Resource Information | Resource details may change | resource verification |

### Avoided phrases

- you can
- where you left off
- at any time
- don't worry
- this does not affect your
- just
- simply
- make sure
- remember
- Read it, then sign it once
- That did not work
- That did not save
- All of them
- Where it goes

## Contrastive examples — the decision boundary

Each entry pairs the rejected wording with the approved treatment and names the lesson. Use them to
locate the boundary; **never copy one into an unrelated context.**

#### BSS-EX-001 — events page introduction (body)

- Rejected: Find upcoming events, ways to help, and sign-up opportunities. All times are Central!
- **Approved: Find upcoming events, ways to help, and sign-up opportunities. Central Time Zone.**
- Decision: change · rules BSS-STRUCT-001, BSS-MECH-001, BSS-TERM-001
- Lesson: Keep the introduction concise, use the preferred time-zone label, and omit the exclamation point.

#### BSS-EX-002 — account sign-out note (help text)

- Rejected: Sign Out. All Work & Progress are saved
- **Approved: Sign Out. Your progress is saved.**
- Decision: change · rules BSS-MECH-001, BSS-VOICE-002
- Lesson: Use the established heading capitalization and state the retained status once.

#### BSS-EX-003 — AI policy instruction (helper)

- Rejected: Read it, then sign it once.
- **Approved: Read and sign the AI Policy.**
- Decision: change · rules BSS-VOICE-001, BSS-STRUCT-001
- Lesson: Replace casual sequencing with one direct professional instruction.

#### BSS-EX-004 — account control (button)

- Rejected: Pause this account
- **Approved: Suspend Account**
- Decision: change · rules BSS-TERM-001, BSS-MECH-001
- Lesson: Use conventional account terminology and a short action label.

#### BSS-EX-005 — training completion requirement (instruction)

- Source: Required module completion explanation
- **Approved: Required: Answer every question correctly to complete the module. You can retry any question.**
- Decision: change · rules BSS-TRAIN-001
- Lesson: State the completion rule and retry option directly.

#### BSS-EX-006 — event creation (button)

- Rejected: Create a new event
- **Approved: Add Event**
- Decision: change · rules BSS-MECH-001, BSS-STRUCT-001
- Lesson: Use the shortest established action label.

#### BSS-EX-007 — shoutouts empty state (empty state)

- Rejected: Nothing posted yet.
- **Approved: No shoutouts yet.**
- Decision: change · rules BSS-COMP-004
- Lesson: Name what is absent and avoid a vague state.

#### BSS-EX-008 — peer-support training (body)

- Source: Advice-heavy explanation about deciding for a participant
- **Approved: Listen first. Help the participant explore their options before offering a suggestion. Let them decide what works best for them.**
- Decision: change · rules BSS-TONE-001, BSS-TRAIN-001, BSS-PEER-001
- Lesson: Keep supportive training language direct, practical, and respectful of participant agency.

#### BSS-EX-009 — roster import (procedure)

- Rejected: Download the template, fill it in, and put it back. Column names are matched loosely, so an export from a spreadsheet usually lands without editing. Upload the whole file whenever you like — the check tells you which rows actually changed and shows the old value beside the new one, and you tick the ones you want. Nothing is written until you press Apply.
- **Approved: Download the template, complete it, and upload the file. Similar column names are matched automatically. Review and select changes before applying them.**
- Decision: change · rules BSS-STRUCT-001, BSS-VOICE-001
- Lesson: Preserve the workflow while removing speech-like explanation and implementation detail.

#### BSS-EX-010 — account suspension confirmation (confirmation)

- Rejected: Pause this account? Alex cannot sign in until it is reactivated.
- **Approved: Suspend Account? - This user will lose access.**
- Decision: change · rules BSS-COMP-002, BSS-TERM-001
- Lesson: Use the preferred action term and state the consequence directly.

#### BSS-EX-011 — temporary password (helper)

- Rejected: Shown once. Valid for one sign-in, then they set their own password.
- **Approved: Temporary Password. Valid for one sign-in only.**
- Decision: change · rules BSS-CORE-001, BSS-MECH-001
- Lesson: Name the subject and retain only the material limit.

#### BSS-EX-012 — permission save result (success)

- Rejected: Saved.
- **Approved: Permissions Saved.**
- Decision: change · rules BSS-COMP-003, BSS-MECH-001
- Lesson: Name the completed action in a status message.

#### BSS-EX-013 — permission save error (error)

- Rejected: That did not save.
- **Approved: Permissions Not Saved. Try Again.**
- Decision: change · rules BSS-COMP-001, BSS-VOICE-001
- Lesson: Replace casual failure language with the failed action and recovery.

#### BSS-EX-014 — restore error (error)

- Rejected: That did not restore.
- **Approved: Unable to Restore. No changes were made. Try Again.**
- Decision: change · rules BSS-COMP-001
- Lesson: State the failed action, retained state, and recovery.

#### BSS-EX-015 — quick-check retry (assessment feedback)

- Rejected: Wrong. Try it again.
- **Approved: Incorrect. Review the explanation and try again.**
- Decision: change · rules BSS-TRAIN-002
- Lesson: Use the established verdict and give the learning action.

#### BSS-EX-016 — changelog (entry)

- Rejected: We removed the Facilitation Basics requirement after deciding there was no module available.
- **Approved: Removed the "Facilitation Basics" requirement because no training module was available.**
- Decision: change · rules BSS-HIST-001
- Lesson: Start with a past-tense action and include the reason only because it explains the change.

#### BSS-EX-017 — missing page (error)

- Rejected: Page not found
- **Approved: Page Not Found. Return Home.**
- Decision: change · rules BSS-COMP-001, BSS-MECH-001
- Lesson: Use the saved status capitalization and provide the recovery destination.

#### BSS-EX-018 — event photo retention (retention notice)

- Rejected: Photos go away later.
- **Approved: Event photos are automatically deleted 30 days after each event.**
- Decision: change · rules BSS-VOICE-002, BSS-PROT-002
- Lesson: State what is deleted and the exact retention period.

#### BSS-EX-019 — version history (helper)

- Rejected: Every version, and how to go back
- **Approved: Version History. Every import and edit is saved as a numbered version.**
- Decision: change · rules BSS-TERM-001, BSS-VOICE-002
- Lesson: Use the conventional feature name and state the saved behavior.

#### BSS-EX-020 — restore confirmation (confirmation)

- Rejected: Going back to version {n}
- **Approved: Restore Version {n}? - This version will replace the current version.**
- Decision: change · rules BSS-COMP-002, BSS-PROT-002
- Lesson: Name the action and preserve the placeholder and replacement consequence.

#### BSS-EX-021 — training scenario (question)

- Rejected: You find a wrong time entry after payroll closes. What do you do?
- **Approved: Jordan finds an incorrect time entry after the payroll deadline. What should Jordan do?**
- Decision: change · rules BSS-TRAIN-001
- Lesson: Use a neutral third-person scenario to create useful distance.

#### BSS-EX-022 — phishing training introduction (body)

- Source: Long advice-heavy phishing opening
- **Approved: Complete this training to learn how to recognize and report phishing emails involving Badger Supports.**
- Decision: change · rules BSS-TRAIN-001, BSS-STRUCT-001
- Lesson: State the training task and outcome in one sentence.

#### BSS-EX-023 — phishing verification (instruction)

- Source: Unexpected Request?
- **Approved: Unexpected Request? Verify it through a contact method you already trust before taking action.**
- Decision: change · rules BSS-STRUCT-001, BSS-PROT-001
- Lesson: Pair a concise heading with the required verification step.

#### BSS-EX-024 — admin page introduction (body)

- Rejected: Accounts are held here — added by roster upload, or one person at a time. Any wording on any page is editable with the Edit page button.
- **Approved: Manage accounts individually or through roster import. Update page wording with Edit Page.**
- Decision: change · rules BSS-STRUCT-001, BSS-TERM-001
- Lesson: Lead with the available tasks and use preferred feature terminology.

#### BSS-EX-025 — resource verification (notice)

- Rejected: Resource details can change.
- **Approved: Resource Information. Verify current hours, costs, and eligibility with the provider.**
- Decision: change · rules BSS-RES-001, BSS-MECH-001
- Lesson: Name the subject and specify which details require verification.

#### BSS-EX-026 — assessment feedback (feedback)

- Rejected: That answer is wrong because you are making assumptions.
- **Approved: Incorrect. This response generalizes the participant’s experience and predicts an outcome that cannot be known.**
- Decision: change · rules BSS-TRAIN-002
- Lesson: Evaluate the response, not the learner, and name the reasoning problem precisely.

#### BSS-EX-027 — compliance training format (helper)

- Rejected: The Compliance Training is 19 modules, 8 modules are completed here, 11 will be presented during the Fall Training.
- **Approved: Compliance Training includes 19 modules: 8 completed here and 11 presented during Fall Training.**
- Decision: change · rules BSS-STRUCT-002, BSS-PROT-002
- Lesson: Retain the required counts while tightening grammar and repetition.

#### BSS-EX-028 — substantive AI policy rationale (educational policy content)

- Source: Badger Supports recognizes the potential of artificial intelligence (AI) and large language models to improve workflow efficiency, particularly for student leaders managing academic and organizational responsibilities. While AI can be a helpful tool for brainstorming, organizing, or accelerating work, it presents distinct risks when used in ways that compromise the authenticity, warmth, and student-centered tone of the organization.
- **Approved: Badger Supports recognizes the potential of artificial intelligence (AI) and large language models to improve workflow efficiency, particularly for student leaders managing academic and organizational responsibilities. While AI can be a helpful tool for brainstorming, organizing, or accelerating work, it presents distinct risks when used in ways that compromise the authenticity, warmth, and student-centered tone of the organization.**
- Decision: keep · rules BSS-EDU-001
- Lesson: Substantive authored educational or policy rationale may remain unchanged when it is outside interface infrastructure and already effective.

#### BSS-EX-029 — announcements page (page introduction)

- Rejected: Read what the directors have posted, newest first
- **Approved: Director Announcements**
- Decision: change · rules BSS-STRUCT-001, BSS-MECH-001
- Lesson: Replace a redundant sentence with a short descriptive heading.

#### BSS-EX-030 — area assignments (empty state)

- Rejected: No one is listed for this area yet. Ask a director to assign people here.
- **Approved: No Team Members Assigned.**
- Decision: change · rules BSS-COMP-004, BSS-MECH-001
- Lesson: State the absence without a conversational explanation when no immediate action is required.

#### BSS-EX-031 — people page (introduction)

- Source: People page introduction
- **Approved: Meet your peers that power Badger Supports. View our current team and update your profile under My Account.**
- Decision: change · rules BSS-TONE-001
- Lesson: A people-focused page may use restrained warmth while still providing the practical next step.

#### BSS-EX-032 — additional permissions (helper)

- Rejected: Their role is the base. Almost everyone needs nothing beyond it. A named permission adds one specific job on top, for the cases where a role is the wrong shape — someone who only ever posts events, for instance.
- **Approved: Roles provide standard access. Additional permissions provide access to specific administrative tasks.**
- Decision: change · rules BSS-VOICE-001, BSS-TERM-001
- Lesson: Replace analogy and examples with the administrative distinction.

#### BSS-EX-033 — account merging (confirmation)

- Rejected: Put {other} into this account?
- **Approved: Merge {other} into this account? - The duplicate account will be removed.**
- Decision: change · rules BSS-COMP-002, BSS-PROT-002
- Lesson: Use the conventional action and state the irreversible consequence.

#### BSS-EX-034 — profile photo (visibility notice)

- Rejected: Your picture shows up where people can see it.
- **Approved: Profile Photo. Visible on the People page.**
- Decision: change · rules BSS-VOICE-002, BSS-MECH-001
- Lesson: Name the item and state the exact visibility location neutrally.

#### BSS-EX-035 — font hierarchy (design-system instruction)

- Rejected: Use weight, rather than a new font, to set the order of a page
- **Approved: Use font weight to establish the page hierarchy.**
- Decision: change · rules BSS-HIST-002, BSS-STRUCT-001
- Lesson: State the technical rule with standard terminology and no unnecessary contrast.

#### BSS-EX-036 — competency outcome (learning outcome)

- Rejected: You can end a conversation somewhere, rather than having it stop
- **Approved: Learn how to end a conversation clearly and supportively.**
- Decision: change · rules BSS-TRAIN-001, BSS-VOICE-003
- Lesson: Use a concise action-led learning outcome and remove awkward contrast.

#### BSS-EX-037 — quick-check instructions (training instruction)

- Source: Casual explanation of quick checks
- **Approved: Complete all questions correctly. Review feedback and retry any incorrect response.**
- Decision: change · rules BSS-TRAIN-001
- Lesson: State the completion standard and retry workflow without encouragement filler.

#### BSS-EX-038 — training distractor (incorrect answer option)

- Rejected: That’s a dumb idea, you should just go out and make new friends
- **Approved: "Focusing on this will not help. You should go out and make new friends."**
- Decision: change · rules BSS-TRAIN-002
- Lesson: Preserve the incorrect advice pattern while removing ridicule and exaggerated harshness.

#### BSS-EX-039 — forgot password (help text)

- Rejected: Forgot your password? A student director can reset it. This is only your site password and does not affect your NetID.
- **Approved: Contact a Student Director to reset your intranet password; UW–Madison NetID credentials remain unchanged.**
- Decision: change · rules BSS-VOICE-002, BSS-VOICE-003
- Lesson: Lead with the recovery action and state the unaffected credential neutrally.

#### BSS-EX-040 — photo format error (error)

- Rejected: HEIC did not work.
- **Approved: HEIC Photos Are Not Supported. Export the photo as a JPEG and try again.**
- Decision: change · rules BSS-COMP-001, BSS-MECH-001
- Lesson: State the limitation and the exact recovery action.

#### BSS-EX-041 — length-limit error (error with placeholder)

- Rejected: Edits too long: {n}
- **Approved: Unable to Save {n} Edit(s). Shorten the section and try again.**
- Decision: change · rules BSS-COMP-001, BSS-PROT-002
- Lesson: Preserve the count token and give the corrective action.

#### BSS-EX-042 — publication confirmation (confirmation)

- Rejected: Publish version {built}?
- **Approved: Publish Version {built}? This will replace Version {live} and require all members to agree again.**
- Decision: change · rules BSS-COMP-002, BSS-PROT-002
- Lesson: Preserve both version tokens and state the replacement and renewed-agreement consequences.

#### BSS-EX-043 — Start of Year checklist (help text)

- Rejected: Complete the 14-step checklist across four sections. Each step links to the appropriate screen. The checklist resets July 1 and retains a record for each academic year.
- **Approved: Complete the 14-step Start of Year Checklist. Progress resets July 1 and is retained by academic year.**
- Decision: change · rules BSS-CORE-001, BSS-PROT-002
- Lesson: Retain material count and reset/retention facts while removing implementation detail.

#### BSS-EX-044 — structured HTML (HTML copy)

- Source: HTML paragraphs, lists, emphasis, and links containing human-readable text
- **Approved: Rewrite human-readable text while preserving links, functional attributes, tokens, facts, and required sequence.**
- Decision: framework rule · rules BSS-HTML-001
- Lesson: Structured content is editable, but functional structure and protected values remain intact.

#### BSS-EX-045 — code-only inventory row (structural markup)

- Rejected: Any prose rewrite or unverified deletion
- **Approved: Leave functional code unchanged and pause if its visible behavior or deletion semantics are unclear.**
- Decision: framework rule · rules BSS-CODE-001, BSS-AMB-001
- Lesson: Do not turn a harvesting artifact into UI prose or risk functional deletion.

## Round trip — this organisation's values

The generic method is `references/round-trip.md`. These are the values it asks the profile for.

### The tools

Both halves live in the intranet transfer package, not in this skill. Run them from the package root:

```bash
python3 tools/export_copy_review.py --help
python3 tools/import_copy_review.py --help
```

`out/` is gitignored on purpose: **the exporter is the artefact, its output is not.**

### Where a key actually lives

Two write-back families, and only two. `server_rows()` returns nothing — `repo/apps-script/Code.gs`
went with the Apps Script backend.

| Key shape | Source | How it is written |
|---|---|---|
| `app:…` | `repo/assets/js/app.js` | the text argument of an `ed` / `edt` / `edb` / `edf` / `edfb` / `edbh` / `edth` call |
| `app:…` (a handful) | `repo/index.html` | the text inside a `data-edit="…"` element |
| everything else | `repo/modules/<stem>.json` | the leaf at the row's JSON path |

**Parse, never match.** `app.js` nests single-quoted HTML inside double-quoted JS, so a regex over it
runs straight across live code — the first attempt undercounted by 3.4×. `repo/scripts/scan_app_strings.mjs`
parses with acorn and reports each call's key, text, wrapper and the **byte span of the text literal**.
Patch by span, in descending order, re-encoding with the literal's own original quote character.

**One key can name several call sites.** Fifteen do. Patch all of them together — patching one makes
`export_copy.dedupe()` report a key clash.

### Protected content the importer must refuse

`legal` and `ai-policy` `sections[]/terms[]/access[]` `h` and `html`; any `phishing` path containing
`.mail.` whose leaf is a lure field; anything `export_copy.collect()` returns in its `provided` list.
Report the count **even when it is zero**.

### Official link labels — the worked case

A pure capitalisation or en-dash normalisation applies. A reorder or a rename — *"UW–Madison: Beware
the phish"* → *"Beware the Phish | UW–Madison"* — does not. That is somebody else's page title and it
goes back to Nicholas.

### The mechanical finish

Refold the preview, run `node ops/check.mjs`, then re-export and diff against the returned CSVs.

### Calibration from the completed 2026-08-10 run

2,882 rows · 1,981 Change · 1 Cut · 900 Keep — about 68.7% overall. That figure is **an audit signal,
not a quota.** Ordinary shared interface files ran near or above 70–80%; protection-heavy files ran
much lower and were right to. Never rewrite official, educational, technical, accessibility or
raw-artifact content to raise a percentage, and never delete a row to raise one.

| File | Rows | Changed |
|---|---:|---:|
| 01 Home, navigation and shell | 142 | 100 |
| 02 Sign-in and account | 82 | 68 |
| 03 Shared across pages | 499 | 409 |
| 04 Admin panel | 212 | 169 |
| 05 Training — compliance | 392 | 140 |
| 06 Training — competencies | 215 | 138 |
| 07 Training — phishing | 257 | 211 |
| 08 Training hub and job aids | 157 | 113 |
| 09 Skills Guide — the guide | 64 | 49 |
| 10 Skills Guide — lessons A–M | 250 | 183 |
| 11 Skills Guide — lessons N–Z | 236 | 187 |
| 12 Help, legal and policies | 161 | 61 |
| 13 Events, people and shoutouts | 88 | 64 |
| 14 Resources, links and raising something | 127 | 89 |

### Two things the sheets do not cover

`collect()` returns about **6,975** build-written strings; the review sheets carried **2,882**. The
remainder — server messages, many toasts, alt text, admin chrome — has never been through a review
pass. Say so rather than implying the corpus is done.

And **225 rows are org-authored** (`provided_reason()` reads each module file's own declaration, never
a filename list). They are excluded from the build-written sheets by construction. A classification
defect worth not repeating: `phishing.json` was once filed as org-written because the tool keyed on
the *presence* of a `source` field rather than reading it — the file's own declaration says "Written
by the intranet" — which would have dropped 266 rows out of the review.

## Ruling log — dated cases and measured figures

| Date | Ruling or measurement |
|---|---|
| 2026-08-10 | Rule bank v1.0.0 adopted, owner Nicholas Sinn, status active. Every rule below carries this evidence date unless stated otherwise. |
| 2026-08-10 | Standing ruling: **every string on the intranet is editable in place**; computed values stay computed. |
| 2026-08-10 | Approved-wording bank transcribed verbatim from his answer file (entries 1–120). |
| 2026-08-10 | Completed review: 2,882 rows · 1,981 Change · 1 Cut · 900 Keep — about 68.7%. An audit signal, not a quota. |
| 2026-08-10 | The 10 Aug review renamed phishing section and module titles ("The quiet one" → "The Conversation Starter", "Two Messages We Actually Got" → "Two Messages We Received"); twelve of fifteen source notes and all six "Related and policies" links still carried the old names. |
| 2026-08-11 | **Rule 0 — no helper text.** *"I really hate helper text."* About thirty explanatory sentences removed by name in one session, three separate times. |
| 2026-08-11 | Terminology settled: Hide not Withdraw; Scheduling Conflict; Wellness & Support Contact; Event Primary Contact; the three sign-up states; the four named wizards. |
| 2026-08-11 | Framework version 2.1.0. |
| 2026-08-28 | The exporter-schema case: this skill once said the exporter wrote 14 CSVs of eight columns into a folder; the documented command crashed with `IsADirectoryError` against a tool whose `--out` is one file of ten columns. The tools are the authority on their own columns. |
| 2026-08-28 | The cross-reference gap: per-row gates passed every renamed-title row while sibling rows still carried the old names. Grep the same module file for the old text on every changed title or heading. |
| 2026-09-03 | Native `required` / `pattern` on a field whose error sentence this skill owns: the browser prints its own words, the approved-sentence handler never runs, and a dialog-open/close gate passes with the error text empty. |
| 2026-09-07 | The derivation exception list: eighteen writing actions had no `LABEL` entry, `labelFor()` de-camelled the function name, and the live change log read *"Accept notice"*, *"Save weekly meeting"*, *"Hide event"*, *"Snapshot site"*, *"Rollback events"*, *"Tidy roster"*. Nicholas: *"have the log messages also be more user friendly, and more system like."* |
| (undated, measured) | Thirty-three handlers cannot each be trusted to describe their own change; derive the row description once at the write site, from field names, never values. |
| (undated, measured) | All 31 routes rendered identically before and after an escaping change, while `edb("app:signin:foot-legal", "Privacy, Terms &amp; Accessibility")` showed a visible entity to every member. |
| (undated, measured) | A regex over `app.js` undercounted the string corpus by 3.4×. Parse with acorn; patch by byte span. |
| (undated, measured) | Fifteen keys name several call sites each; patch all of a key's sites together. |
| (undated, measured) | A stale-source refusal has already fired once in production, on the photo-sweep warning. |
