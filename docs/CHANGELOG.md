# Changelog

All notable changes to the Badger SPILL website (badgerspill.org) are recorded here, newest
first, in Keep a Changelog form. An entry sits under a date only when a production deploy or
release record proves it shipped; publication is not activation — a deploy can publish a
feature whose switch stays off. Work that is built and checked but not yet published sits
under Unreleased. Open work is not history and stays in START-HERE.

From 28 November 2026 the site also carries a version number (the versioning convention,
adopted that day): the first number rises only for a change that makes people do something
differently, the middle for substantial new work, the last for fixes and maintenance. The
version lives in package.json, is tagged in git on the commit that ships, and heads the
changelog entry for its publish. PUBLISHES.md records each publish — date, version, commit,
Netlify deploy, migration level — and every build stamps the version into the site, where
Operations › Health shows it beside the database's own migration level.

## [Unreleased]

Built and checked in the repository; not yet published.

### Added

- The Choose Supporters list now shows a Supporter's recent sensitive load: a Supporter who accepted a SPILL on a sensitive topic (the cases.sensitive_topics list; the five sensitive topics where no list is stored) in the last 30 days carries a heart mark with the count beside their name, and pressing it shows the count and the most recent date. A Supporter with no sensitive SPILL in the window shows nothing. The mark is display only — it never holds an offer, never skips a Supporter, and records nothing new; it reads assignments already on file, counts and dates only.


- Supporter check-ins after sensitive SPILLs (migration 087): when a SPILL whose primary or secondary topic is on the sensitive-topics list closes — by the final send, by a Coordinator closing it by hand, or by a leadership review closing it — the Coordinator who held it is prompted on Today and on the SPILL's page to check in with each Supporter who accepted it. The list is a setting (cases.sensitive_topics, under Settings › Workflow), seeded with suicide, self-harm, violence, abuse and sexual assault. Recording a check-in stores who recorded it and when, and nothing else.
- Confidential concerns (migration 086): any Student Supporter or Coordinator can file a concern about an assignment, a response, or program practices from the portal's More menu, on the Appendix G.6 form — what the concern is about, a description, and the follow-up field (Y, N, or the anonymous option). Concerns go to leadership only: no Coordinator role can read them, the two concern permissions are fixed to the Associate Director's set so a permission change cannot widen them, no email is sent, and nothing is written to the audit log. An anonymous filing stores no name, and the database refuses an anonymous row that carries one. Leadership reads concerns from Leadership Review and marks each handled, which records who and when on the concern itself.
- A version number for the site, under the convention recorded at the head of this changelog: package.json carries it, the commit that ships is tagged with it (v1.0.0 names the live state of 28 November 2026), and each publish is recorded in PUBLISHES.md — date, version, commit, Netlify deploy, migration level.
- The build stamps every build with its version, commit, build time, deploy context and highest migration. Operations › Health shows the stamp, with the database's own applied migration level beside the build's, so a publish whose migrations have not run shows as only partly applied. The Version History page names the current version at its head.

- Two monthly workload caps for matching (migration 085): matching.max_assignments_per_month (seeded 1 — the draft policies' about one assignment per month) and matching.max_sensitive_per_month (seeded 0, no limit — the drafts name no number) sit beside matching.max_open_assignments under Operations › Settings › How offers go out, and in the settings list. Both count the assignments a supporter accepted in the current calendar month; a supporter at a cap is offered no more until the month turns. A sensitive assignment is one whose primary or secondary topic is on the cases.sensitive_topics list, seeded with suicide, self-harm, violence, abuse and sexual assault.
- A check keeps the three records in step: the suite fails when package.json, the changelog's newest entry and PUBLISHES.md disagree about the current version.

## [1.1.0] - 2026-11-29

Assembly 11, published 29 November 2026 (commit `32debcc`, Netlify deploy `6b0cc10e`,
migrations to 079): 23 branches joined — the one-time-code Admin door, the Connect
agreement feed amendment, and the accumulated fixes of 28 November 2026.

### Added

- Admin sign-in and recovery by one-time code (migration 079): each code is generated
  fresh, stored only as a SHA-256 hash in the new `master_codes` table, and works once.
  An operator can mint a code against the production database with `ops/master-code.mjs`,
  good for 24 hours. The master password and the bootstrap secret are retired — nothing
  reads them after this publish.

### Changed

- Development Mode's switch-off word is now END; the old words are refused.
- Flagging a SPILL no longer asks for a reason; a note stays optional.
- Icon animations play only on a click, and a click plays only the single icon nearest it.
- Sixteen permissions carry short names, and the help pages name buttons as the buttons read.
- Wording that had been saved only on the live site is baked into the code.

### Fixed

- Screen-reader text no longer runs together where styling alone separated the words,
  and a check now guards it.
- The Connect agreement feed refuses a superseded in-place wording (migration 078)
  instead of filing it as current.

## [1.0.0] - 2026-11-28

The first version under the convention. Published 28 November 2026 in two publishes: the
test-marking set (commit `f62ac4c`, Netlify deploy `6b0b3529`, migrations to 076) and
Assembly 10 (commit `0dbba9f`, Netlify deploy `6b0b7e10`, migrations to 077). The tag
v1.0.0 names commit `0dbba9f` — the live state this version declares.

### Added

- Five guided setup wizards in Operations › Settings — Decline Pause, Leadership Applications, Break Mode, Daily Email and Alumni Sign-Ups — each walking an admin through one change with today's values as the starting point (migration 077).
- The Write Your SPILL form can be embedded on other websites: a framed embed, with a plain linked button beside it, offered from Get Involved here and on Badger Supports' website. The embed's confirmation carries one added line pointing to badgerspill.org for how SPILL works and campus resources.
- Test marking completed: every screen that can show fictional material in Development Mode now marks it — testimonials, ratings, leadership review, search, the Directory, membership, practice and the public Alumni page — and fictional alumni stay off the public Alumni page (migration 076).

### Changed

- The Settings Wizards page is grouped by the situation an admin is in, instead of one long list.
- Today's sort button switches only between First Received and By Category, and changes colour when pressed.
- The Overdue marker says how late a SPILL is — "3 days late", or hours under a day, counted from when it first became late — instead of a count of supporters past a deadline.

### Fixed

- The Safety Exit stays clickable with any pop-up open: it moves inside whichever pop-up is on top, so pressing it leaves at once.
- Tutorials: the highlight follows the steps bar again, Tutorial and Expand are one settings gear with a menu, and the workflow tutorial card is one line, its extra sentence removed.

## 2026-11-27

Published 27 November 2026: the sign-in pop-up fix (commit `c90d9ff`) and Assembly 9
(commit `2f5a2dd`, Netlify deploy `6b09dba2`). Migrations stayed at 075.

### Changed

- The portal tutorials were re-recorded against the current site and audited clean (27 tutorials), the away-dates tutorial among them; the payload check now measures one tutorial directly against its size ceiling instead of as a share of the whole recording.

### Fixed

- The portal's own sign-in address shows the homepage sign-in pop-up again. A change in Assembly 8's speed set had left it showing a plain page instead.

## 2026-11-26

Published 26 November 2026 in two assemblies: Assembly 7 (commit `6b94997`, Netlify deploy
`6b07e736`, migrations to 074) and Assembly 8 (commit `404aa0a`, Netlify deploy `6b08bf7e`,
migration 075). Assembly 7 carried 33 sets; Assembly 8 was the speed set.

### Added

- A backup sign-in through Badger Supports Connect, for when the usual door is unavailable: Assembly 7 carried its client ID, and the publish switched it on.

### Changed

- Dates across the portal are short: "today, Nov 25 · 9:12 PM".
- Today's sort is a toggle button, not a dropdown.
- Development Mode starts collapsed.
- The crisis banner was removed.
- Assembly 8 made the portal load in smaller pieces: Today's list is fetched in batches, screens draw from leaner payloads, and one connection pool serves the portal. The screens, words and behaviour are unchanged. Migration 075 added indexes for outbound mail and the audit log.

## 2026-11-15

Published 15 November 2026 in the day's two publish sets (set 2, commit `86e5df5`,
live-verified; set 3, published that evening). These entries sat under Unreleased until
28 November 2026, when the versioning backfill moved them under the date they shipped —
this file's own rule, applied late.

### Added

- Two waiting alerts: SPILL now warns when a SPILL has waited unscreened for `alerts.screening_days` days (2 to start with), and when one flagged for leadership review has waited `alerts.flagged_days` days (7) — the two queues where a SPILL waits on a person, which no alert timed before. The warning is the red line at the top of the portal and, while it lasts, an email once a day, to everyone who can open Operations › Health and to the Response Coordinators; it says only how many are waiting and how long the oldest has waited, never anything about a SPILL. Screening the queue, or a leadership disposition, ends it, and an email still waiting to go then stands down. Either setting at 0 switches its warning off; both sit beside the existing alert setting in Operations › Settings.
- The confidentiality document as a click-to-agree gate, like the AI Policy (CAIQ decision 28, 15 November 2026): every Student Supporter reads the confidentiality document — what SPILL protects, who can see what, and what is never protected — in the portal and agrees to it before accepting a SPILL or a practice SPILL, or sending a response; a banner at the top of every portal page asks until they have, and the home checklist carries it beside the AI Policy. The agreement is recorded with who agreed, when, and to which version, in the AI Policy's own record; when the document changes, the version moves and everyone is asked again. The document is SPILL's alone, so unlike the AI Policy nothing is sent to Badger Supports Connect, and there is no understanding check. The document itself gains one line in Other protections — lock your screen whenever you step away, and take care who can see it in shared spaces (CAIQ decision 26, 15 November 2026) — which takes it to version 1.1, so the first agreement anyone makes is to the document with the line in it.
- The AI Policy understanding check: before a Student Supporter can agree to the Badger SPILL AI Policy on SPILL, they answer three questions about it — no AI to draft, no AI for ideas, no AI for editing — and every answer has to be right. A try that falls short changes nothing and can be retaken at once; agreeing stays closed, with a note saying the check comes first, until a pass is recorded. The questions are a setting an Admin edits in Operations › Settings — each question's type (multiple choice or check all that apply), its answers and which are correct, and how many answers it has. An edit reaches the next person who takes the check; it never takes back a pass or an agreement already recorded.
- Email confirm pop-up: an "Edit Template" option for whoever may edit email templates, which opens that email's template in the editor and returns to a fresh preview of the email — the edited wording when the edit was published, the original when it was not. The same pop-up offers "Write a One-Off Instead": unique wording for one send, previewed before it goes, which never changes the shared template; a one-off can be saved under a name and picked as a starting point for a later send of the same email, and one-off sends are recorded as one-offs in the mail queue's history.
- An Explore page at `/explore/`: the published resource catalog grouped by its own topics, each topic answering in place and ending at the full Resources list, behind a three-state switch in Operations › Settings › Program (`site.explore_page`, default Hidden — live at its address, in no navigation, Resources unchanged; On puts Explore in the top bar in Resources' place; Off serves an unavailable notice instead). It shipped in the Hidden state.
- The Explore page redesigned as a menu: it opens on round topic bubbles — the catalog topics SPILL's own Coverage & Comfort topics and resource-experience areas cover first, the rest behind a More Topics bubble — with one focused panel beside them holding the chosen topic's first supports, three at a time. Search answers in the same panel; some panels link out, at the point of need, to Badger Supports' own Explore tools (Academic Support Navigator, Discover Classes by Interest, Find Your People, Navigating Housing, Bus Routes from Home), named as that site's tools; and every panel ends with Write Your SPILL and the full Resources list. The grouped long-scroll layout it replaces never published.
- The Explore page refined into one calm path (owner, 12 November 2026): it opens on a single start screen — three optional questions first, Browse by Topic and Browse All Resources as quieter ways in — then shows one stage at a time in one centred column: the questions one per screen (each skippable, the answers kept only in the page), a list of best matches that says why each support is there, the bubble menu stacked over its panel instead of beside it, or the whole catalog grouped by topic. The switch, the address and the catalog are unchanged.
- The Explore page wording plained and its whole list unhidden (owner, 12 November 2026, later): the start heading is now "Find Resources on Campus", the questions read "Choose a Topic" and "Select topics", and the write-a-SPILL step is headed "Write It Out Instead". The full catalog — grouped by topic, with the Resources page's search and filters over it — now sits at the foot of the Explore page itself, reached by scrolling; the Browse All ways in scroll down to it instead of opening it as a stage.
- The Explore page's foot list folds its filters (owner, 12 November 2026, later still): the search and the topic buttons stay out front, and Connect's filter groups start folded behind the same folded line the Resources page uses — one tap opens them, another folds them away. A filter pressed in there keeps applying while folded, and the folded line carries the Filtered badge. The Resources page is unchanged.
- The Explore page's foot list gets one card for its search and filters (owner, 12 November 2026, layout round two): the search stretches the whole width of the card; the topics fold away inside it behind their own line — one tap pulls them up, another puts them away, and a picked topic keeps applying while folded; and the filter groups' fold sits inside the same card under the topics, labelled just "Filter". The Resources page is unchanged.
- Admin view-as: an Admin can open a member's portal exactly as that member sees it, from the person's card in the Directory or their name in the sign-in log. The view is read-only — the server refuses every change in it, including signing out — and carries a banner naming the member, with a one-click return to the Admin's own account, which is never signed out or replaced. Every start and stop is written to the audit log with the Admin, the account and the time, and nothing the viewed account contains.
- Portal: an email link copies the address and opens a small pop-up — "Email address copied", the address, Copy again, or Open in mail app — instead of opening a mail program uninvited. Where copying is not possible, the pop-up says so and offers the address in a field to copy by hand. The public pages are unchanged.
- A Safety Exit button on every page, public and portal: a fixed pill at the bottom right that leaves at once for a calmer website (the national weather service by default), replacing the page in the browser's Back button; pressing the Shift key three times does the same. Its destination is the “Safety Exit destination” setting in Operations › Settings. The Privacy Policy says plainly what the button can and cannot hide.
- Editor image fields accept a pasted Drive or Badger Supports link, as well as an upload.
- Editability completion: every message the server can show a person is now held in the site’s editable copy. Claiming a task that someone else just took, or that is no longer open, previously fell back to a generic “something went wrong” sentence; it now shows its own editable words. The Status and Apply pages’ search descriptions are editable fields too, and the fallback text printed in each page before its words load now matches the editable originals exactly.
- The AI Policy SPILL displays now follows the revisions Badger Supports Connect publishes; until Connect publishes them, SPILL keeps showing its own stored text.
- A Version History page, linked from the footer of every page, displaying this changelog.
- A Shared Resource Library panel beside the response editor in the portal: the entries Badger Supports Connect has approved for SPILL from the shared library, each with its source, publisher and review state, searchable with Show More. An entry's official link enters the draft only when the supporter presses Insert Link, and searching the panel sends nothing about the SPILL anywhere.
- Master admin sign-in: after two failed attempts against an account, every later attempt must first pass the same verification check (Cloudflare Turnstile) the public forms already use, with a fresh check for each attempt; a successful sign-in clears the count, and a refused check never counts as a failed password. The sign-in stays a single password - the check is a gate on repeated guessing, not a second factor - and the existing attempt limits are unchanged. The portal's content security policy now allows the check's Cloudflare sources, as the public pages' policy already does.

### Changed

- A settled email no longer keeps a SPILL's words in the mail queue (security audit S-7, 12 November 2026): the stored copy of the SPILL text and reply bodies a message is rendered from is now dropped at the same moment as the sealed private links — when the message is sent, suppressed or cancelled. A message that can still be sent from (waiting, held, being sent, uncertain, or failed awaiting an operator's retry) keeps them, as it must to be sent.
- The Confidentiality note now says plainly what every email carries (security audit S-2, 12 November 2026): one transparent picture so opens can be counted in aggregate — by template and day, never by whom — replacing a sentence that said there were no open-tracking pixels, which the owner's decision of 16 October 2026 had already reversed.
- The Safety Exit's corner becomes a stack of three (owner, 12 November 2026, later still): the portal's floating help ? leaves its seat beside the pill and sits on top of the stack at the right edge — above the editing pencil where there is one, and directly above the pill where there is not — each tool right-aligned with the pill and the same 10px gap between them. The portal footer's padding and the phone keyboard's scroll clearance grow to clear the taller stack, and the ?'s list gives back the stack's height so it stays on screen. Nothing else about the ?, the pencil or the exit changes.
- The Safety Exit again (owner, 12 November 2026, later): its words are no longer bold, it sits a little higher above the bottom of the page, and the editing pencil stacks directly above it in the corner, right-aligned, instead of sitting beside it. It now leaves for Google instead of the national weather service, and it leaves the way UHS’s quick exit does: Google opens in a new tab at once, this tab is replaced by Google too, and the site tries to close this tab — so the Back button cannot bring a reader back here. Pressing Shift three times leaves the same way. The destination is still the “Safety Exit destination” setting (migration 044 moved the stored value to Google only where it still held the old default), and the Privacy Policy matches.
- The Safety Exit is smaller and sits in the bottom right corner instead of the top right (owner, 12 November 2026). The floating help and editing tools step left to clear it, it rides above the portal's phone tab bar, and it waits in the bottom left while the editing bar is open. The Privacy Policy now says the button is at the bottom right.
- Portal: the email pop-up's two actions are now icon buttons side by side — copy again (two sheets) and open in mail app (envelope) — each still named on hover and to a screen reader.
- Portal: the email pop-up now closes by itself six seconds after it opens if it is left alone. Hovering over it, keyboard focus on one of its buttons, or switching to another tab pauses the count where it stands; a press inside it stops the count for good, so it then closes only by its ×, by Escape, or by scrolling away — which closes it whatever the count says.
- Every dropdown's arrow is now drawn by the site itself, its edge a fixed 14px clear of the control's right edge on every select at once, and a dropdown's words can no longer run under its arrow. (A first attempt only reserved padding room, which cannot move a browser-drawn arrow; the drawn arrow replaces it.)
- State badges are colour-coded the same way everywhere: green when a thing is on, online or ready, orange when it is paused, off or waiting — in Operations health and settings, applications open or closed, practice scenarios active or inactive, announcements showing or not, and test accounts. The word on the badge still says the state; the colour backs it up. A boolean setting now also carries its On or Off word, coloured, beside its checkbox.
- Operations › Settings: each setting now takes its own row instead of flowing two or three to a row beside unrelated settings, so headings line up and each control sits under its own heading.
- The email editor's words — the subject, footer, plain-text version and every section's text — now stretch across the whole page instead of the wide half of a split; the checks, variables and test send sit in a row beneath.
- Every fixed logo — footer, announcement, status, apply, join, response, the portal shell and sign-in, and the announcement pop-up — is now its own editable image field.
- Every editor label, help text, screen name, icon name, theme name and email template name is now an editable field, with a search-first "Field Names and Help" screen in the editor.
- My Assignments: open assignments list as they always have. When none are open, the page says so plainly — "No open SPILL assignments" — instead of showing an empty table, and finished assignments (declined, returned, not usable, held, and cancellations sent after an offer went out) fold into a Past Assignments card that starts closed and opens to the same table.
- A cancelled assignment whose offer was never sent no longer appears in the member's My Assignments, in their search results, or at its assignment page. It was never the member's assignment — it is a proposal that was approved and then cancelled before the offer went out (or whose send failed) — and it remains in the case's history, where coordinators see it.
- A cancelled assignment's page is a centered notice — its status, the SPILL it belongs to, and a line saying there is nothing to do — instead of a lone status pill on an empty page.
- No footer links to Version History any more: the portal's footer dropped the link first, and the public pages' footers (home, apply, join, response, status, info) followed by the same ruling. The Version History page itself is unchanged.
- "No open SPILL assignments" is now said the way an empty list of SPILLs is said — the large logo, with the words in the title font — instead of a plain line of text.
- A cancelled assignment's page is drawn the same way: the large logo, the status as the heading, and the line saying there is nothing to do under it.

### Fixed

- Server logs no longer carry raw error text. A database error's message can repeat a submitted value word for word, so an error raised while handling a request could have put part of a SPILL into the function logs. Every server log line on the request path now names the error's class and, for a database error, its code and the table or column involved — enough to tell what failed and where, with none of what anyone wrote.
- Views of a SPILL are now recorded, as the Confidentiality page has always promised. Opening a SPILL — as a Response Coordinator, in a leadership review, or as the Student Supporter reading the screened text of their own assignment — writes who looked, when, and which way in, into the SPILL’s own history, where it shows as “SPILL Viewed”. Nothing that was read is recorded, and no address is ever part of it. A view is not counted as work on the SPILL: it does not change when the SPILL was last acted on, or make other pages redraw.
- Leaving the Write Your SPILL form with anything typed in it asks first — now including an email address typed on its own, which the interruption walk recorded losing along with the message. A link to an information page opens in a new tab, so what you wrote stays where it is; anything else that would leave the page, and a reload, brings up the browser's own question. Nothing written in the form is saved anywhere — the question is the only protection — and a browser test now walks those exact paths so the warning cannot quietly stop working.
- Admin view-as landings: starting a view now opens on Today, the page the member themselves lands on, and Back to My Admin Account returns to the Directory. Both switches first went to a "/dashboard" address, a page the portal has never had, so each opened on the not-found page.
- A practice SPILL's resource recommendations are shown when the trainee comes back to them: the set they saved before is the set the Resources step opens with, as a live assignment's already did. Before, the step opened empty even though the saved set was kept, and saving from there would have replaced it.
- Icon motion is narrower: only icons that signal a state or confirm an action move, once when they first appear and again only when a person hovers or keyboard-focuses that icon itself; clicks no longer set icons moving, and navigation, label and decorative icons stay still.

## [0.8.0] - 2026-11-06

Published in Netlify deploy `6aee361e` (commit `c11c326`), 6 November 2026, 20:19 UTC. The
deploy turned nothing on: no feature switch, intake, sending or schedule was activated by it.

### Added

- Resources: Show More. The approved resource catalog loads in bounded batches; a further batch is appended only when Show More is pressed, and search and filtering always cover the whole catalog.
- Alumni: a "Stay Connected" sign-up pop-up opens from the Alumni page, with a clear way to dismiss it and keep browsing, and to reopen it.
- Get Involved: a form to ask a question, join the recruitment mailing list, or both; asking a question alone never subscribes anyone. The link is independently switchable and shipped off.
- Get Involved: organizations can request Student Supporter training for their students, behind its own switch, shipped off; a request is not an approved or booked training.
- A History of Badger SPILL page, telling the program's story from 2009 through the 2026 Badger Supports transition.
- A training availability panel beside the listed training, with a button to leave an email for training updates, reusing the recruitment list rather than starting a second one.
- SPILL now supplies a member's own form-completion status to Badger Supports Connect, for Connect to show them under contract §15; form answers and uploads stay in SPILL.

### Changed

- How It Works was redesigned in place: the original text, pastels and icons kept; compact centred cards, step 5 kept separate, and the UHS circles and sentence restored to balance.
- Loading states across the public pages, portal, sign-in, application and private response screens were audited and given designed skeleton or progress treatments in place of bare text.
- Program settings scattered across the site were consolidated into Operations as their one settings home, keeping each setting's values, version and conflict checks, audit history and permission ownership.
- Guided setup wizards were added for the Operations settings, showing current values, prerequisites, differences and any approvals needed before a consequential save.
- The training and recruitment sections were re-presented around the available training and one clear primary action, with More Training Dates visibly quieter.
- Operations screens were audited for usability: sign-in identity consolidation, Admin-only addresses, destination-specific announcements, Associate Director response defaults, deployment help and a single Testing destination.

## 2026-10-31

Published in Netlify deploy `6ae5a891`, 31 October 2026 (everything through commit `c065c89`).

### Added

- The tutorial gained a stop at the Connect step for the unproved-address call-out.

### Fixed

- The sign-in page's Apply button keeps its arrow after the last word when the label wraps.
- Refresh Now reports its result accurately: the purge now uses SITE_ID, which functions can see, instead of a build-only variable, and the audit row keeps the reason when a purge fails.

## 2026-10-30

Published 30 October 2026, with database migrations 032–033.

### Added

- Complete on-page editing: a permitted, valid Save publishes its own words at once, all or nothing; conflicts keep the editor's work, and Save Draft stays private.
- Away dates: a Student Supporter adds their own away ranges under Your Account, offer matching respects them, and a coverage view is built on them.
- Google sign-in through Badger Supports Connect was enabled.
- An applicant whose address is unproved now sees a call-out with a next step at the Connect step.
- A walkthrough tool that records the site's screens for review.

### Changed

- Public answers are cached for at most 30 minutes, with Refresh Now for editors and directors.
- Known routine delivery failures retry by themselves within 30 minutes.
- Helper text across the site was cut to the approved shorter set; only the edit hint was emptied in the live texts.

### Fixed

- The urgent-Today crash.
- After sign-in, people are returned to the page they originally asked for.
- State changes, menus and forms were made consistent, including live refresh and the phone sub-navigation menu.
- Three width faults.
- Contradictory statuses and ownership displays were reconciled; this record-keeping moved to one current file.

### Security

- Six abuse-resistance gaps found in review were closed.
- The API gained a Netlify edge rate rule that refuses floods of requests; SPILL's own limits are unchanged.

## October 2026 — building the site (retrospective development)

The website was built and checked during October 2026, before the dated releases above
(docs/VALIDATION-REPORT-2026-10-07.md records the 7 October build).

### Added

- The site itself: a homepage message box for submitting a SPILL, information pages, a private page for reading the response, and a portal where Student Supporters, coordinators and administrators do the work.
- The workflow behind it: screening, offers with fixed deadlines, exactly three approved responses sent together, a mail queue, reminders, practice SPILLs, and application and onboarding forms.
