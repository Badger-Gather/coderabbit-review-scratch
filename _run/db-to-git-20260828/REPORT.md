# Database → git, 28 August 2026

**What this is.** The live site keeps two kinds of words: the ones in the files (published by a
push) and the ones saved on the live site itself, which sit on top of the files and win. This
report calls the second kind *saved edits*. Every saved edit was read out of the live database on
28 August and compared with the files at commit `653d2d7`. This folder holds the two scripts that
act on the result, and this file says what they do and why.

**In one line: 42 word and link edits move into the files, 95 saved edits leave the database, two
whole lists leave with them, and nothing a person typed is lost — every removed value is in the
site's own change history and in a backup the cleanup writes first.**

---

## 1. What the database holds

The database has 188 small rows of site data plus the people tables. The rows that carry words:

- **The saved-edits bundle** — 91 wording edits, 2 link edits, 3 hidden blocks, 3 style edits.
- **The People / Need Finder list** — 8 rows, last saved 19 August.
- **The links list** — 70 addresses, saved 24 August.
- **Two quizzes** (Eligibility, Communications), saved 21 August.
- **The training plan** — due dates, assignments and notes for five requirements.
- **23 picture links** (Google Drive addresses for the page pictures), **38 member photos**,
  3 shout-outs, the wall notes, event types and tags, the weekly meetings, 10 restore points, the
  peer-support leads on the Wellness page, and the two privacy-notice pointers.

The change history (1,602 rows) dates every one of them, so each edit below has a date and a name.

## 2. What moves into the files — 42 edits, by page

**Help page (5).** The hours paragraph ("All Badger Supports Staff must log their hours in two
places…"), the button under it ("Open Payroll", now pointing at payroll.badgersupports.org instead
of the compliance training), the training heading ("What Training Do I Need to Complete?") and its
paragraph. All yours, 3 August.

**Canva Skills Guide (1).** The access note: "Need Canva Access? Contact a member of the Business
Development Team." Yours, 19 August.

**Home page (2).** The Executive card blurb ends "…media requests, and more." (4 August). The quick
link to the concerns page reads "Concerns" instead of "Reporting Options" (14 August).

**Compliance training (5).** Disability Accommodations: "First:" in front of the first step
(21 August). Work-Related Injuries: "our professional staff supervisor" (21 August) — the name still
comes from the contact list, see §4. The Name Tags picture loses its caption (22 August). The
Eligibility quiz's first question is reworded (21 August). The Documentation quiz's third question
gets Lucy's replacement choice, "Your personal Microsoft Office account" (21 August).

**Quick Reference (1).** "Can I Bill This Time?" now carries "Information to know before you bill
for time." above the title (8 August).

**Resource Finder (3, in two places).** The review note becomes "Contact admin@badgersupports.org
for updates or changes."; the "Checked 28 July…" line and the "The spreadsheet supplied 192
resources…" line go (1 August). These three live in the file *and* in the script that generates the
file, so both are changed — otherwise the next rebuild of the resource list would put the old lines
back.

**People / Need Finder list (7).** Your 19 August list: Purchasing, Partnerships, Website and
Technology and Other Questions removed; Peer Support answered by the "Director of Education"; the
advisor row reads "Board Advisor" and matches both titles (your 17 August ruling). Per your ruling
today the three SPILL rows and the work-injury contact stay in the file — the live site has never
shown them, because the database copy replaced the whole list.

**Links list (3).** Two labels ("Request a Workshop", "Workshops Request") and the Password / Access
Sheet's owner (Executive). Yours, 24 August. The five SPILL addresses added to the file on 24 August
become visible on the live site for the first time, for the same reason as the contact rows.

**Training defaults (3).** The three requirement notes, so the demo and the live site say the same
thing. The live site reads its own plan row, which the cleanup sets to the same words (§4).

**Directorate pages (2 edits, one word).** "Director Team" replaces "Who to Ask" on all six pages
(your ruling today; the edit was on Business and Programs, 19 August). The Executive page's leaders
heading reads "Your Executive Team" (17 August).

**People page (1).** The first group is "Executive & Directors" (3 August). The saved edit had baked
the count "10" into the heading; the file keeps the count live.

**Admin (2).** The contacts pane is "People Finder" (19 August); the add-person pane is "Add an
Account" (1 August).

**Events page (2).** The intro: "Find upcoming events, how to help, and where to sign up!"
(10 August). The past-events button: "Previous Events: 1 event" — the saved edit had baked the
number "1" into it, so from 3 September, when a second event has passed, the live site would still
say 1. The file keeps counting.

**Resource Finder date line (1).** "Last Updated August 1st, 2026" without the full stop
(27 August).

**Picture links (1 file).** `picture-overrides.json`, the tracked record of the Drive addresses, held
13 rows from 17 August; it now holds the 23 rows the database has. The pictures themselves keep
working exactly as before — the database still serves them, the file is the record.

## 3. What leaves the database

**The saved-edits bundle: 90 of 91 wording edits, both link edits, all three style edits.**

- **28 moved** into the files (§2).
- **13 already equal to the files** — the hero title and text, the footer's first line, "Concerns",
  the links note, "Reporting a Concern", the compliance title, "Self-reported.", the sign-out note,
  "Nothing is scheduled right now.", the Advisors group, the Brand & Style Guide label, and the
  person-pane note (the same words with different capitals). They were doing nothing.
- **2 ruled out today.** The footer link keeps "Privacy, Terms & Accessibility" (your 24 August
  ruling) — the 3 August edit "Privacy and Terms" goes. The Core Programming section's 21 August
  edit had put "Our approved supportive programs include:" *inside* the core-programs list; the
  file's version is the correct one, so the edit goes and the file wins.
- **47 orphaned by rebuilds.** Edits saved against parts of the site that no longer exist in that
  form: twelve admin-pane notes (the admin home stopped printing notes), five footer lines (footer
  redesigned 24 August), three old event-admin buttons, four old training-page lines, the old
  concerns-page buttons and its crisis sentence, "Find us on Instagram!", "Admin Dashboard", the
  old "Intranet" link, and `smoke.key` — the word "edited", written to the live database by a
  smoke test on 31 July. None of these has painted on any page for weeks; deleting them changes
  nothing visible.
- **The one that stays:** the Wellness page's "From the Directors" heading. Its section is hidden by
  your 17 August ruling, so the edit is dormant, not dead.
- **The three style edits are the string "[object Object]"** — see §5; nothing to keep.
- **The 3 hidden blocks stay** (two admin panes and the Executive page's handbook card). Question
  for you at the end.

**Two whole lists are deleted, because the files now carry their edits:** the People / Need
Finder list and the links list. **The two quizzes were already reset from the admin pane on 27 August
at 22:11** (after this audit's read); the cleanup finds that row empty and leaves it. **The training
plan is edited, not deleted:** its three notes are set to the words the page has been showing.

Every deleted value is in the backup the cleanup writes to your home folder first, and in the
site's change history, where the cleanup also records itself.

## 4. What stays in the database, on purpose

Member photos (38), shout-outs, wall notes, restore points, the weekly meetings (they name leads),
the training plan's per-person additions and due dates, the Wellness page's peer-support leads, the
23 picture links (the file is the floor; the live link is the picture), event types and tags, and
the privacy-notice pointers. These are people, dates and decisions the admin screens exist to edit.

**The work-injury contact.** The compliance paragraph looks the supervisor up from the contact
list by a token, so it names whoever the list names. Your 21 August edit typed her name *and her
address* into the paragraph; the contact list's own note says her address is deliberately kept out
of the files. With the contact restored, the paragraph shows her name and role without the address.
If the address should show, the place for it is the contact's link field on the People Finder pane —
which would recreate a database copy of the list, the thing this batch just removed.

## 5. Findings that are not part of the move

**The SPILL rows have never been on the live site.** Three SPILL contact rows and five SPILL
addresses were added to the files on 24 August. The live site replaces each whole list with its
database copy, which predates them. The cleanup fixes both. (Not looked at on the live screen —
read from the code path, which replaces the list wholesale.)

**Two quizzes show the right answer first on every question.** Both quizzes saved on 21 August
(yours and Josie's) came back with the correct choice moved to position one on every question, and
the site shows choices in saved order. Per your ruling only the reworded question moves; the reset
you ran on 27 August at 22:11 already put the mixed order back.

**Every style edit is destroyed on save.** The server turns the style object into text with the
plain "String()" call, so it stores "[object Object]". The three live style rows are exactly that,
and the widths and colours they replaced (a full-width business photo, a white People button) are
gone. Unfixed; one line in the save code.

**A smoke test wrote to the live database.** `smoke.key` = "edited", 31 July, with the site's own
smoke-test script. The audit was later moved to a local copy (25 August), so this should not recur.

**The training notes are two layers deep.** Three requirement notes exist both in the training
plan (edited in the Training pane) and as in-page edits on the training page, with different
words. The page shows the in-page edit; the pane shows the plan. A director editing the pane sees
no change on the page. The cleanup makes them the same words; the two-layer shape remains.

**The privacy notice and the AI-use policy in the files are not what members see.** Both were
reworded in the files after they were minted (title capitals, the note line, two AI sections)
without a version change, and the site only adopts a shipped notice at a new version. Fix: the
"adopt the shipped notice" button on the notice pane, which re-mints at the same version and
re-prompts nobody. Not done here.

**The event types the demo tests are not the event types the site has.** Live: Workshop, Tabling,
Social, Training, Meeting, Outreach, Craft Night, Dogs On Call, Navigating Housing, SPILL. The
defaults in the code: Craft Night, Workshop, Peer support group, Tabling, Hub Hours, Meeting,
Social, Training, Outreach, SPILL — with different internal ids for Craft Night and SPILL. Nothing
keyed on a live type can be proved by the checks. Moving the live list into the defaults is a
separate change (both halves of the code, and the demo events that use the old ids).

**The payroll address is now written out in the help file** rather than looked up from the links
list; the site's drift check notes it, as it already did for the same address in the Quick
Reference. Not blocking. The proper fix is a lookup for help-page buttons, which is code, not words.

**The old "Report a Problem" footer link pointed at a different Google Form** than the current
"Report a Bug" link (your 19 August form). The old one is among the orphaned edits; if that form
still collects anything, it is now unreachable from the site.

## 6. The order, and why the order matters

1. Run `apply.mjs` (plan, then `--apply`), build, regenerate the map, commit the files it lists, push.
2. Wait for the deploy. The live help page will then say "Open Payroll".
3. Run `kv-cleanup.mjs` (plan, then `--apply`). It refuses to run until step 2 has landed, because
   deleting the database copies before the files are live would put the old wording back on the
   site in between.

Each script prints one line per edit and refuses any edit whose source has moved since 28 August;
a refused edit is left alone and named, and the rest still proceed.
