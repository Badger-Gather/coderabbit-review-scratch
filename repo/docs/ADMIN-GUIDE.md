# Admin guide (for directors — no code involved)

Everything here happens in the Admin page of the intranet.

*Last checked against the build: 3 August 2026.*

**This section reflects the switcher/search/regroup half and the scroll-kill half of a
three-part change (Q35), plus a same-day fix round (ADMIN-FIX-1, 3 August 2026) that closed a
phone-width gap those two halves left open — the third part, polish and this page's own
close-out, still lands separately as Q35-3.** Switcher/search/regroup: the group rail, the
always-there search box, the System → Maintenance rename with the moves below. Scroll-kill: on
a normal desktop screen (1280×800), Add a person, Post an announcement, and Add an event all
complete with zero scrolling, checked signed in as a director and as a super admin. For Add a
person specifically, that now covers BOTH controls the job actually needs — "Check it" is on
screen the moment the page opens, required field included, and after Check it draws its
old-beside-new change list, Apply (the control that actually finishes the job — Check it only
previews) stays on screen too, no further scrolling either step. Three things made all of that
possible: the optional parts of each form collapse into the same fold already used elsewhere in
Admin (open it if you need one of those fields; nothing is missing, just tucked away), the strip
at the top of every Admin screen — the search box, the section rail, the "< Admin" link, the
page title and who-sees-this note — got narrower top to bottom, and (ADMIN-FIX-1) the change
list Check it draws now docks Apply with it rather than pushing it out of view. Nothing about
what those controls do changed, only how much room they take before your work starts. On a
narrow screen (a phone, roughly 390px wide), ADMIN-FIX-1 closed most of this gap but not all of
it: the same top-of-screen strip now compacts on a phone too — one full-width search row plus
one horizontally-scrollable row of the five section chips, rather than the fuller stacked
version this page used to describe — so on every Admin pane, both tiers, real content (the
first card or control) now starts above the fold at 390×844, typically well inside the top 500
of those 844 pixels; Start of the year is the one pane that does not, since its own opening
paragraph and progress count are genuine content sitting before its first card, not chrome.
That fixed the "nothing but chrome" problem; it did not make the three forms themselves shorter
on a phone, and completing one there can still take real scrolling: Add a person now needs none
(0px, both tiers — the phone-width chrome fix alone was enough), Post an announcement needs
about 184px, Add an event needs about 512px (both measured the same way as before, and both
well down from the pre-fix figures of 585px and 914px, because a shorter chrome above the form
leaves more of the phone's own 844px for the form itself). Keyboard reachability of the rail,
the search, and the folds is also still open — untested so far, proven or not by the long test
suite when it next runs. This page will say so again once Q35-3 lands.

## Getting around Admin

Two controls sit at the top of every Admin screen now, not just the landing.

- **The search box** filters as you type and jumps straight to a page — a permission, a
  pane, anything Admin has. It matches on the name you would already recognise from a tile or
  the row above a pane, nothing more, and it remembers nothing: closing the page or opening it
  again starts blank every time.
- **The section rail** names the same five sections the landing opens into, and shows which
  one you are in while you are inside any one page — so you no longer have to back out to the
  landing to see what else is there. On a narrow screen the rail becomes a plain list above the
  page instead of a row; **Admin**, at the top of every page, is still the way back to the
  landing itself.

## How Admin is laid out

Admin opens as **five sections that fork**, not one grid of tiles. Open the one you need:

| Section | What is inside |
|---|---|
| **People** | The roster — click a name to open their full page · Add a person · Permissions · Import a CSV |
| **Training** | The training plan · Add a training (a member's own requirements are on their page — see People) |
| **Events** | Publishing and managing events · Event types and roles |
| **Content** | Announcements · Links · Resources · Who to reach out to · a sign to the area pages · a sign to the training text |
| **Maintenance** | Sign-in activity · Tidy the roster · Files and Restore Points · Start of the year · Changes made · Changes and versions |

**People** opens by default; the rest stay closed until you open them. A red number on a
closed section means something inside it is outstanding — no number means nothing is.

Some cards are **super-admin only**: Permissions, Import a CSV, Who to reach out to, Tidy the
roster, Files and Restore Points, Start of the year, and the Event types and Roles section
inside Events. If you are a directorate admin you will not see them, and typing their address
takes you back to the Admin page rather than showing an empty screen.

**Maintenance was called System until 3 August 2026.** Sign-in activity and Tidy the roster
moved here from People in the same change — plain nouns for the five sections, and the settings
that reach across every directorate filed together rather than split across two names for the
same idea. Anyone who opens People looking for either sees a note saying where it went, until
they dismiss it.

## Accounts

**One front door.** People → the roster is where you start. Click any name — here, on
Permissions, or in the training matrix under Training — and it opens that person's own page:
their details, their account, their permission and their training, together. The pencil beside
a field on that page edits it in place; that page is where you change almost anything about
somebody already on the roster.

- **Add a member:** People → Add a person. It is for somebody new — type their address and
  their details, and Check it shows exactly what will be added before anything is written.
  Type an address that is already on the roster and the form does not let you edit them from
  here: it tells you and links straight to their own page instead.
- **Reset a password:** from the roster table (Reset password → Reset) or from the person's
  own page — both do the same thing. Copy the temporary code and hand it over privately; it
  works once, and they pick their own password at sign-in.
- **Pause / reactivate:** same choice of two places. Pausing stops sign-in only; nothing is
  deleted.

## Permissions (super admins)

People → Permissions. Three tiers: **member**, **director**, **super**. A director sees the
admin panel and can publish; a super also gets the settings that affect everyone — the event
types and Roles, the links registry, importing people, and this page.

Two things worth knowing before you change one:

- **It takes effect now, including for anyone already signed in.** A permission change
  reaches an open browser as well as the next sign-in, so there is nothing to ask them to do.
  The same is true of the Permission column on a roster upload.
- **You cannot remove the last super admin.** The page refuses and says so. Promote someone
  else first, then demote yourself if that is what you meant.

## Announcements

Content → Announcements. Post with a title, formatted text (bold, italic, headings, lists,
links), and an optional image. The three newest show on Home; members find the rest under
View all. Remove takes one click.

You can also tick **Tell everyone about it now** while adding a training, which posts the
announcement from where you already are. That is the same mechanism, not a second one — the
announcement lands in the same list and is removed the same way.

## Events

Events → Events. Fill the form and press Publish; the event appears on the Events tab straight
away and puts a count on everyone's tab until they open it.

- **What each field is for.** Name, type, date and times, location and the sign-up link are
  required — the link has to start with `https://` and is usually a When2Meet or a Google
  Sheet. *What the shift involves* is one line per job. *Who it suits* is the line that decides
  whether a first-timer signs up ("No facilitation training needed. A first shift is fine."),
  so it is worth writing. *Roles* say what help you are short of.
- **Marking one full.** Press Mark full and the card greys and says "Sign-ups full" where the
  button was. This is manual on purpose: sign-up happens in When2Meet, so the site never learns
  how many people signed up. Press Reopen to undo it.
- **A repeat.** Duplicate copies everything including the photo; change the date and publish.
- **A mistake.** Take down removes it from both the Upcoming and Past lists and keeps it in
  this table. It is two clicks — press once, then Confirm.
- **Photos.** One per event, cropped here, and you have to describe it so it works with a
  screen reader. Event photos are deleted 30 days after the event; the note under the table
  says when the sweep last ran.
- Past events stay on the site indefinitely, grouped by academic year. They are the record of
  what we ran.

## Event types and Roles (super admins)

Admin → Events, at the bottom. Two lists: **Event types** (what kind of thing it is) and
**Roles** (what help it needs). Renaming a label is safe — events point at the id underneath.
Removing one that is in use is refused and tells you how many events use it; untick **Shown**
instead and it stops appearing on new events while old ones keep their label.

**Colour belongs to Event types and not to Roles.** Each type can take one of six colours, and
the list you pick from is fixed rather than a colour box, because every one of the six has been
measured to stay readable on every background an event card sits on. Roles have no colour on
purpose: colour means one thing on this site at a time, and on an event card it means the type.
The type is always written out in words beside its colour, so nothing is lost to anyone who
does not see the colour. "No colour" is a normal choice.

## Adding an event from the Events tab

There is an **Add an event** row at the top of Events when you are signed in as a director,
next to shortcuts to the events settings and the admin dashboard. It goes to the same form as
Admin → Events; it is there because the moment you notice something is missing is usually the
moment you are looking at the list. Members never see the row — and if a member types the
address anyway, the server refuses them, so the row is a convenience and not the lock.

## Your team's own page

Every directorate has an area page — Engagement, Programs, Wellness & Support, Business &
Operations, Executive — and each one can carry **cards** above the list of what lives there.
A card is a title, a line about what it is, and optionally a link.

You edit them **on the page itself**. Open your area and press **Edit this page**, under the
heading. Admin has a card pointing here rather than a second copy of the controls, because the
moment you notice something is missing is usually the moment you are looking at it.

- **You edit your own directorate's page.** A super admin edits any of them. This is checked on
  the server, so it holds whether or not the button is on screen.
- **Sections are optional.** With none, every card sits on one page. With one, still one page —
  a row of tabs with a single tab in it is not a choice. Add a second and a row appears, with
  any card you left outside a section sitting above it.
- **A colour band is decoration.** Four soft colours, or none, and none is the normal answer.
  The card's title is what says what it is, so nothing is lost to someone who does not see the
  colour.
- **A link has to start with `https://`**, or with `#` for somewhere inside this site. Anything
  else is refused and the card is named.
- Twelve cards and six sections per page. If you are pressing against that, the page is
  probably doing the job of a module.

## Editing the wording on a page

**There is no "Site text" card.** An earlier version of this guide described one; it does not
exist and had not for some time.

Wording is edited **on the page it appears on**. Sign in as a super admin and press **Edit
page** (bottom right of any page): every piece of text the build wrote lights up, you change it
in place, and Save publishes it for everyone. Reset on an item puts the built-in wording back.

If a save comes back saying an edit was too long to keep, that is the whole 9 KB the site has
for saved wording talking. Shortening the section and saving again is all it needs — nothing
else you changed is lost.

## The compliance training and the Skills Guide

Same **Edit page** button, on the section you are reading. There is no separate pane for it, and
Admin → Content → Training text is a sign pointing here rather than a place to work.

The training is different from the rest of the site in one way worth knowing. The words are the
Director of Business Development's, transcribed from her draft, so a section you change is
**marked "Revised by the organisation"**, and her original stays underneath where anyone can
open it. The line at the top of the training counts the revisions itself — *"3 of 64 sections
have since been revised"* — so nobody has to remember to update it. Reset a section and the
marker goes with it.

When she sends a new draft, the whole training is re-transcribed from it. That is her editing
her own material rather than the organisation revising it, so it does not add markers and does
not count.

## The quick checks

The last step of every compliance module is a quick check, and **Edit these questions** at the
bottom of it opens the editor. You can change the question, any option, either explanation and
the "where it is covered" line; mark a different option as the correct one; add or remove
options between two and six; and add, remove or reorder whole questions.

**Preview as a member** shows exactly what they will see, and answering in it records nothing.
Nothing reaches members until you press save, so there is no harm in opening it to look.

Two things it will not let past, and both are the same protection: a question needs one correct
answer marked, and no option can be left blank. If you remove the option that was marked
correct, the mark clears rather than sliding onto its neighbour — you pick the new one, because
only you know which it is.

Above four options the editor mentions that three tends to work as well as four or five and gets
people through faster. It is a note, not a rule; it saves either way, and members never see it.

## Sign-in activity

**Maintenance → Sign-in activity.** What this screen is for: spotting a sign-in that was not
really them. It lists the last hundred attempts — the member, when, where from, and what
happened.

It works like **Maintenance → Changes made**, on purpose. Search a member's address, narrow to
Passed or Failed, and page through with Newer and Older; the line above the table says which
rows you are looking at and how many there are in total.

**The result column says why, not just that it went wrong.** Wrong password, Unknown address,
Account paused, Locked out, Blocked abroad (CA). A wrong password from somebody who signs in
every day is usually a wrong password; five Unknown address rows in a minute is somebody
guessing.

**Where they came from** is worked out by the site's own host as the request arrives — nothing
is asked of the member's browser, so there is nothing for them to block or get wrong. Attempts
recorded before 3 August 2026 have no location and read **Unknown**; that is genuinely all
anybody knows about them, and it is left saying so rather than filled in with a guess.

**Sign-ins from outside the United States are refused** and are listed here with the country.

**Network addresses.** A super admin — nobody else, ever — can press **Show network addresses**
and re-enter their own password to see the address behind each row. Three things worth knowing:

- It is your password, typed into the page, and a wrong one counts towards the same limit that
  locks an account after five wrong sign-ins. Getting it wrong repeatedly locks you out of your
  own account, exactly as it would at sign-in.
- The addresses are shown and never saved. Leave the screen and they are gone; open it again
  and you type your password again.
- Some rows have no address to show — coming back on a remembered device does not record one —
  and those say **No address recorded** rather than sitting blank.

## Agreeing to the privacy notice and terms

The first thing anybody sees after signing in is the privacy notice and terms, with a box to
tick and an **I agree** button. Nothing else on the site opens until they tick it — not by
clicking around it, not by pressing Back, not by pasting an address in. The site refuses each
request, so hiding the screen would not help anyone through it.

The site keeps one line per agreement: who, which document, which version, a fingerprint of the
exact words they were shown, the time, the network address, the browser, and how they agreed.
**Those lines are never edited and never deleted** — the database itself refuses. When the
notice is revised the person is asked again and a **new** line is written; the old one stays,
so "what did they agree to in 2026" is still answerable in 2028.

**The honest limit, and please read it before relying on one of these lines: the record proves
an account holding a valid session ticked a box. It does not prove identity beyond the password
that opened that session.**

One consequence of that is worth stating plainly, because it is a deliberate choice rather than
an oversight. **Agreeing comes first — before the "choose your own password" screen.** So a
member signing in for the very first time can agree while still using the starting password
from the roster upload, which is a password a director set and a director could know. The
alternative — make them choose a password first, then agree — was considered and turned down,
on the grounds that somebody should agree to the terms before doing anything at all on the
site. What the line proves, for a first sign-in, is that whoever held that account's password at
that moment agreed.

Nobody is exempt by rank. A director and a super admin see the same screen and are refused the
same way until they agree.

### What they actually see

*Changed 4 August 2026 on Nicholas's instruction. The notice used to be printed on the screen in
a panel that scrolled; it is now one click away instead.*

Three things in one bordered block, in this order: a link reading **Read the privacy notice and
terms**, a tick box reading **I agree to the privacy notice and terms**, and the **I agree**
button.

The link opens the whole notice **on the same screen**, over the top of it. It is not a new page
and not a new tab, so nobody is sent back to sign in, nobody has to find their way back to the
screen, and **a box they had already ticked is still ticked when they close it.** Escape closes
it, so does clicking away from it, and so does its own Close button.

**There is no requirement to read to the bottom, or to open it at all** — the tick box is the
only thing that enables the button. A control that waits for a scroll event measures a scrollbar
rather than a person, and it is unusable to anyone reading with a keyboard or a screen reader.
What makes the record hold up is that the terms were plainly available right next to the control
that accepted them, which is what the link being inside the same block is for.

**Nothing is ticked when the screen opens, and the button does nothing until the box is ticked.**
That is what the stored line means when it says the method was a tick box and a button.

The header, the menu, the search and the admin link are not on the screen. There is nothing to
click that leads into the site, so nobody has to discover that clicking would not have worked.

### If somebody asks about it

**Questions go to admin@badgersupports.org**, and that is the only address on the screen. It is
also the address inside the notice itself.

The screen offers **Sign out**, so nobody is trapped on it while they think about it. It is
waiting for them next time.

*There is no "decline" section on the screen any more. It used to name two addresses and say the
account would be closed; Nicholas removed the whole block on 4 August 2026. If somebody tells you
they do not want to agree, that is a conversation, not a button — they can sign out, and you can
take it from there.*

### After they agree

They land where they would have landed anyway: the account page if they are still on a starting
password — and the "choose your own password" prompt opens straight afterwards — or Home. If you
open **#/notice** later, it is an ordinary page showing the notice and the version and date you
agreed to, with nothing to tick.

### Who has agreed, and who has not

**Content → Privacy notice and terms.** The top of the screen is one sentence with the real
numbers in it: *"39 of 41 people have accepted version 1.0."* Under it, in plain roster order, are
the people who have not agreed yet.

It counts **people who are active on the roster**, and it says so on the screen. Somebody who has
left is not counted and is not on the list — otherwise the number could never reach the top and
would stop being worth reading. They are still in the spreadsheet, marked, so nothing is hidden.

There is no ranking, no bar and no colour on that list. It is a list of people to nudge, not a
league table, and nobody is late.

Opening this screen records nothing about you. The only thing the site keeps is the act of
agreeing, which it already kept.

### The spreadsheet

**Download the Spreadsheet** gives you `badger-supports-notice-acceptances.csv`, which opens in
Excel or Sheets. **Everybody on the roster is in it, including people who have left** — a consent
record that quietly dropped somebody would read as a claim they never agreed.

Eight columns:

| Column | What it is |
|---|---|
| `username` | their email address |
| `name` | their name as the roster spells it |
| `active` | `yes` or `no` — `no` means they have left |
| `tier` | `member`, `director` or `super` |
| `accepted` | `yes` only if they have agreed to the version that is **current** |
| `versionAccepted` | which version they agreed to, blank if they never have |
| `acceptedAt` | when, blank if they never have |
| `textSha256` | the fingerprint of the exact words they were shown |

That last column is what makes a row evidence rather than a claim. Paste it into the version
history and you get back the document that person agreed to, word for word.

### Reading a version from years ago

**Every Version of the Wording**, on the same screen. Every version ever published is kept in
full — the text, not a summary — and the list shows which one is current. Open a row and the whole
notice unfolds in it, laid out exactly as members read it.

Nothing here can be edited or removed. The database refuses it. That is the point: a record of who
agreed to what is only worth having if the words can still be produced.

### Changing the wording

**Change the Wording**, in the middle of the same screen. The notice appears as a list of its own
parts — Retention, Security, Acceptable Use and so on. Open the part you want and edit the heading
and the words. **B**, *I*, **List** and **Link** are there for formatting; pasting from Word or
Docs is cleaned up on the way in.

Then choose one of two things, and there is deliberately nothing chosen for you:

- **Ask everyone to agree again** — a material change. New wording people should read before they
  carry on. The version number moves up, everybody active is asked at their next click, and the
  screen tells you the real number of people before you commit to it.
- **Do not ask anyone to agree again** — a correction. A typo, a broken link, a clearer sentence
  that says the same thing. The new words go out straight away, the version number stays where it
  is, and nobody sees the agree screen.

If you save without choosing, the site asks you which one it is rather than guessing. Guessing
either way would be wrong: one ships a real change nobody is told about, the other asks the whole
organisation to agree again because of a comma.

Asking everyone again takes a second, deliberate press, and **Go Back** is beside it.

**You are asked to agree again too, straight after saving a material change.** Nobody is exempt by
rank, so the moment you save you land on the agree screen yourself. That is the change working,
not a fault. Agree, and you are back where you were.

A few smaller things worth knowing:

- Saving the same words twice changes nothing and says so — no new version is minted.
- The notice takes text, links and lists. If you paste something it cannot keep — a picture, a
  video, a table pasted out of a document — it tells you what it dropped rather than losing it
  quietly.
- **The version number is never typed.** The site moves it, so it can never repeat, skip or go
  backwards, and a deploy carrying older wording cannot replace what people have already agreed to.

### One sentence still to be added, by a person

The notice does not yet say, in its own words, that carrying on using the site is **not** the same
as agreeing to it. The site already behaves that way — there is no way past the screen, and the
only thing that records agreement is the tick box and the button — but the document should say so
too.

Paste this into **Terms of use → Changes**, at the end:

> Continued use of this website is not acceptance of this notice: acceptance is recorded only when
> a user ticks the acceptance box and selects I agree.

Save it as **Ask everyone to agree again**. It says something new about what does and does not
count as agreement, which is exactly the kind of thing somebody should read before carrying on —
and it makes this the first real use of the switch, done by a person rather than by a script.

## What has been changed

**Maintenance → Changes made.** What this screen is for: working out who changed what, so it
can be undone. Same search, same filters and the same pager as Sign-in activity. It records
changes only — never what anybody read — and never shows a password, a key or an uploaded file.

## Resources

**Content → Resources.** The list on the Resources page: campus services, Madison agencies,
the food pantries and the national crisis lines. Ninety-two of them, so it is folded — open a
row to change its wording, its address, its hours, or what it is tagged with. Tick **pin it
above the filter** to put something in the crisis strip at the top, which no filter removes.

**The whole table, as a file.** Download the CSV, open it in a spreadsheet, upload it back.
Two things worth knowing before you do:

- **Keep the `id` column.** It is what matches a row in your file to the resource it edits.
  Change an id and you have added a new resource and removed the old one.
- **Nothing is written until you have seen what would change.** The upload shows you what it
  would add, change and remove first, with the fields named, and you press Apply or Cancel. A
  file it cannot read is refused with the row number and what is wrong with it, and nothing is
  half-applied.

The list you save wins over the one shipped with the site, so a change here never needs a
redeploy. It came from Wellness & Support's resource workbook, and anything you add or retag
should go back to them so the two do not drift apart.

## People and who to reach out to

The People page colour-codes each member by area and shows their level. **Who to reach out to**
(Content, super admins) maps common requests — media, payroll, workshops, partnerships — to
whoever holds the matching role. The mapping lives in `modules/contacts.json`.

## Training

Training → Training plan sets what is required, for whom, and by when. Add a training takes a
name, a link and who needs it. Every name in the matrix below the plan links to that member's
own page — that is where you add or excuse a requirement for one person individually, the same
page their details and account live on.

Progress runs per academic year and **clears on 1 July**. The previous year is archived, not
deleted — a member can still see what they completed.

## Named people in the training

The compliance training does not have anybody's name typed into it. Where a sentence needs to
name a person, it carries a **contact id** — written as `{c12}` — and the site resolves it to
whoever holds that post right now. Change who holds the post and every sentence follows.

You edit the list at **Content → Who to reach out to**. Each row shows the id a training
sentence points at. Three things are worth knowing:

- **The id never changes.** A sentence points at the number, so renumbering the list would
  break sentences somewhere else in the site. You cannot edit an id, and that is deliberate.
- **"The role, in words"** is what a sentence says when nobody holds the post — "the Director
  of Business Development". Every July there is a week where that is the only true answer.
- **"Not on the roster"** is for UW or UHS staff, who have no roster row to match against.
  Tick it and give their name directly. The work-injury supervisor and the UHS Advisor are
  both set up this way.

## Pictures the training still needs

Some training sections have an empty picture slot with a note saying what the picture has to
show. **You only see these while you are editing a page** — members see nothing at all until a
real picture is there, so an unfilled slot never looks like a broken site.

The note is a brief for whoever takes the photo. It is never published. When the picture lands,
you write a short caption, and that is what members read.

**One honest limit, and it matters.** Uploading straight into the site is what makes these
self-serve, and it removes the full-resolution screening the old hand-off gave us. Workday and
spreadsheet screenshots are exactly where a real name leaks. Every brief says what to blank or
crop — follow it, and have somebody look at every uploaded picture once before go-live.

## Rules of thumb

- The workbook stays Restricted; it holds Wiscard numbers.
- Nothing here sends email. An announcement can be deleted; a message cannot be recalled.
- Anything the panel cannot do (renaming areas, new modules) goes through the site's
  maintainer — see ADDING-MODULES.md.
