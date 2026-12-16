# Loading states — what exists, what is missing, and the plan

Read-only audit of the intranet build, 19 August 2026. Nothing was changed.
Everything below was measured from the source in `repo/`, not quoted from a state document.

---

## 1. In one paragraph

The shimmer framework is real, it is well built, and it is finished. What is not finished is
its **reach**. It covers two situations: a whole page waiting on its own content file, and
seven named regions that were converted one at a time. Every other place on the site that
waits for the server was never converted — so it either prints the word **"Loading…"** in grey
(34 places) or shows **nothing at all** (12 places). The Admin area holds more than half of it.
This is not a broken framework. It is a framework that was applied to Home, Shoutouts and
Training and then stopped.

---

## 2. What is built

**The page-level shimmer.** When you open a page whose content file has not been downloaded
yet, the whole page is replaced by a grey outline of itself after four tenths of a second, held
for at least three tenths once the answer lands, and given up on after twelve seconds with a
real message and a Try again. It is aria-hidden, it carries one screen-reader line naming the
page, it stops animating when the person has asked for reduced motion, and it never paints over
content that is already there. Nine outline shapes exist: Home, the resource finder, a training
track, the skills guide, the changelog, an admin panel, a plain block of lines, a one-line
strip, and a generic fallback.

**The region-level shimmer.** A single helper reserves one box on an already-painted page and
fills it with grey bars if the answer has not arrived in four tenths of a second. Same clocks,
same rules.

**The evidence.** A seven-case probe drives the real built site over a throttled connection and
checks the arming, the guards, the give-up, the shape table and reduced motion.

**Where the region shimmer is actually used — seven places, all on three screens:**

| Screen | Region |
|---|---|
| Home | the training strip under the hero |
| Home | the events card |
| Home | the announcements card |
| Home | the sticky notes |
| Shoutouts | the wall |
| My Training | the ring and path |
| Past Training | a closed year's records |

---

## 3. The gap, and why it is exactly here

The page-level shimmer only arms when the page is waiting on a **content file**. Pages that
paint immediately and *then* ask the server for people, rosters, records, logs or versions never
reach it. Those pages need the region-level shimmer, and almost none of them got it.

That is the whole finding. Two layers, one applied.

---

## 4. Places that print the word "Loading…" — 34

### Member-facing — 15

| Screen | The box that says it |
|---|---|
| Wellness & Support area | Peer Support Group times |
| Wellness & Support area | Who to ask |
| Business Development area | Who to ask |
| Engagement area | Who to ask |
| Programs area | Who to ask |
| Executive area | Who to ask |
| Any other area page | Who to ask |
| Area pages | the photo wall |
| Area pages | Coming up |
| Announcements | the full list |
| A person's page | the whole profile |
| People directory | the list of everyone |
| Document to sign | the inline notice |
| Document to sign | the signing box |
| Events | earlier imported versions |

### Admin — 19

People · Training (the assignment list) · Training records (the matrix) · one person's training ·
one person's page · Year setup · Links (where a link is used) · Backup (versions) ·
Backup (rate) · Resources (versions) · Resources (exports) · Resource version preview message ·
Contacts · Edit log · Notice (the box) · Notice (the editor) · Notice (the sheet) ·
Notice (versions) · Sign-in log.

*(The one screen-reader line inside the page-level shimmer also contains the word. That one is
correct and stays.)*

---

## 5. Places that show nothing at all — 12

**Arrive empty when the page opens — 5.** These are the ones a person actually meets.

- Area pages: the directorate's own cards
- Executive area: the leadership block
- People directory: the "who to ask" contacts fold
- A person's page: their training section
- Admin training records: the four number tiles

**Fill after you press something — 7.** Lower priority, same one-line fix.

- Backup: version preview
- Admin one person: the confirm box
- Admin one person: the training plan
- Resources: version preview
- Resources: export preview
- Document to sign: the action row
- Notice: the inline form

---

## 6. What the work actually is

Per box it is small and repetitive: delete the grey "Loading…" paragraph (or leave the box
empty), and add one line arming the shimmer on that box. The helper only arms on an **empty**
box, so the paragraph is not merely ugly — it is what stops the shimmer working. That is
recorded in the source already, from the Training page conversion.

Four things make the total large, and they are the reason this is a phased job and not one pass:

1. **Height.** A one-line "Loading…" and a three-bar shimmer are different heights, so the page
   moves when the answer lands. Home's shapes were each measured against the real page before
   being accepted. Every new region needs the same treatment or the site trades one flaw for a
   worse one.
2. **Shapes.** Three of the four shapes needed do not exist yet: a grid of small people cards, a
   long list of admin rows, and a single card. Today everything would fall back to three plain
   bars.
3. **Editable words.** Each "Loading…" is an editable string with its own key. Removing them
   removes those keys, and any live edit saved against one becomes an orphan. That needs a
   check against the live site before deletion, not after.
4. **Nothing stops the next one.** No check in the suite fails when a new "Loading…" is written.
   Every one of the 34 was added after the framework existed.

---

## 7. The order — settled by Nicholas, 19 August 2026

**A — groundwork.** The three missing shapes (a grid of small people cards, a long list of admin
rows, a single card), a height reservation for each new region, and one worked example converted
end to end with a before/after height measurement.

**B — the six area pages.** Nine "Loading…" boxes and two empty ones: Who to ask on all six
pages, the Peer Support Group times, the photo wall, Coming up, the directorate's own cards and
the leadership block. **His choice: this goes first.** These are the pages most people open.

**C — the rest of the member-facing side.** People directory, a person's page, Announcements,
the two document-signing boxes. Five boxes and two empty ones.

**D — Admin, in three batches.** People and Training first, then Resources and Backup, then
Notice, Contacts, Links, Edit log and the Sign-in log. Nineteen boxes and six empty ones. His
ruling of 15 August already settled what these look like: grey placeholder bars.

**The seven press-a-button boxes are IN, at the same treatment** — his ruling, 19 August 2026.
A preview, a confirm and an export that answer slowly should show the bars rather than look like
the button did nothing. It is the same single line; the bars never paint on a fast answer.

### Two things ruled OUT, so no later session re-proposes them

- **No guard.** Nothing will be added that refuses a new "Loading…". His ruling, 19 August 2026,
  asked with the retirement option on the table and declined. The thirty-four get fixed by hand
  and a thirty-fifth is accepted as possible.
- **Events is left out for now.** It is the one hand-wired page, its markup is built a different
  way, and its single box is a director-only version list. Revisit after the shared pages are
  done.

## 8. What this audit did not check

- Whether any of these boxes has a live word-edit saved against it. That needs the running site.
- Whether the site's own long test suite still passes. It was not run.
- Whether any of the 12 empty boxes is empty on purpose because its answer is always instant.
  Five were judged to arrive empty on page load by reading the code around them, not by
  watching the screen.

---

## 9. Built on 19 August 2026 — groundwork and all six directorate pages

**Groundwork (A) is done.** The placeholder helper now takes a count, so a box that already knows
how many things are coming stands at the right height instead of guessing. Six new placeholder
shapes exist: the rail's Who to Ask, a grid of tiles, a wall of pinned notes, a short diary list,
a long administrative list and a single card. Two new drawings were needed — a tile and a note —
and **both were wrong the first time in the same way**: drawn as plain grey blocks, six tiles and
eight notes each read on screen as one pale slab, a broken page rather than a page loading. Both
are now drawn as the white cards they really are, with grey bars inside.

**All six directorate pages (B) are done.** Nine boxes converted. The word "Loading…" is gone from
every area page, and the editable word behind it now has no users left anywhere.

| Page | Box | Real | Placeholder | Movement |
|---|---|---|---|---|
| Wellness & Support | group tiles | 389px | 390px | 1px |
| Wellness & Support | Who to Ask | 111.7px | 133px | 21.3px |
| Business Development | Who to Ask | 451.8px | 427px | 24.8px |
| Engagement | Who to Ask | 260.4px | 280px | 19.6px |
| Engagement | Wall of Support | 476px | 432px | 44px |
| Programs | Who to Ask | 283.5px | 280px | 3.5px |
| Programs | Coming Up | 75.2px | 82px | 6.8px |
| Executive | Who to Ask | 417.1px | 427px | 9.9px |
| Any other area page | Who to Ask | in a closed fold | — | none |

Measured at three window widths. On a phone the biggest movement is 44px on a page 2,700px long.

**Two boxes were deliberately left alone, and both for the same kind of reason.**

- *The directorate's own cards.* They resolve to nothing at all for a member of an area with no
  cards — Wellness is exactly that area — so a placeholder there would be bars for four tenths of
  a second followed by nothing. That box is empty because there is nothing in it.
- *The Executive leadership block.* Its whole section, heading included, is created when the
  roster lands rather than filled in place, so there is nothing on the page to put a placeholder
  inside. Fixing it means shipping the heading with the page and filling only the four cards
  underneath — a change to what that page draws, not a placeholder change, and a separate call.

**One defect found and fixed on the way.** The name chosen for the note placeholder already
existed in the newer component stylesheet, which is applied after the page stylesheet and
therefore wins. The notes drew at the component library's height whatever the page asked for, and
the placeholder stood 348px past the real wall on a phone. It only showed up because the height
was measured rather than assumed. The name was changed; a note about grepping the other
stylesheet before adding any placeholder name is now in the file.

**Checks.** The full fast suite passed and ends "worth a deploy". Every gate was also run against
a clean copy of the same package and compared line by line — no new findings anywhere.

**One thing to do before this ever goes live:** the editable word "Loading…" on the area pages
now has no users in the code, so any edit saved against it on the live site becomes an orphan.
That needs a look at the live site's saved edits before a push, not after.

**Not recorded in the project history.** Your call — the folder is on the events branch with seven
unrelated changed files. The work is written to disk and left unstaged.

**Still saying "Loading…": 25 boxes.** Nineteen in Admin, five on the member-facing side
(Announcements, a person's page, the two document-signing boxes, the People directory) and one on
Events, which you ruled out for now.

---

## 10. The rest of the member-facing side — done 19 August 2026

**The word "Loading…" is gone from every page a member can reach.** Six more boxes converted:
the People directory list, the contacts fold above it, a person's whole page, their training
section inside it, Announcements, and the box that asks for a signature on a policy.

| Screen | Box | Real | Placeholder | Movement |
|---|---|---|---|---|
| People | the contacts fold | 86px | 82px | 4px |
| People | the list of everyone | 2,292px | 358px | deliberately short — see below |
| A person's page | the whole profile | 1,011px | 620px | deliberately short — see below |
| A person's page | their training | 439px | filled once the profile lands | — |
| Announcements | the list | 186px | 192px | 5.7px |
| A policy to sign | the signature box | 128px | 105px | 23px |

**Two boxes deliberately reserve less space than the real thing, and it is stated rather than
hidden.** The directory is forty-three people and more than two thousand pixels tall; a grey
placeholder that tall is a wall. Nine cards fill what a reader can see and the list grows past
them. A person's page is the same shape of decision — there is nothing below it but the footer,
so growing downward costs nothing.

**A whole placeholder key was retired in the same pass.** Two shapes existed only to say "four
bars" and "ten bars". The count is now passed in at the point of use, which says the same thing
without a name to remember. One idea instead of three: the number is *how many*, and each shape
knows what it is counting.

**Checks.** The full fast suite passes and ends "worth a deploy". Every gate matches a clean copy
of the package exactly — not one line of difference on any of them.

**Still saying "Loading…": 20 boxes.** Nineteen in Admin and one on Events, which you ruled out.

---

## 11. Admin, and the end of it — 19 August 2026

**The word "Loading…" is now gone from the whole site.** Eighteen Admin boxes converted in one
pass, plus the four number tiles on Training records that used to arrive blank. The only place
the word still appears is a status line that says "Loading Version…" after you press a version
button — that is feedback for something you just did, not a box sitting and waiting, so it stays.

**The Executive leadership block now shows its heading straight away.** Your call. "Who Leads
Badger Supports" and its Everyone link ship with the page and four grey cards sit under them
while the names arrive. Both editable words and their order are unchanged, so nothing anyone has
saved moves.

**Admin is wired differently from the member-facing pages, and it is worth knowing why.** Each
Admin pane paints a box and then lets one function fill it from several different exits.
Threading a hand-off through every exit of eighteen functions is eighteen chances to leave one
shimmering for ever. So the Admin boxes watch themselves instead: the moment real content
replaces the placeholder, the waiting state clears. What that costs, stated rather than hidden:
the brief minimum hold that member-facing boxes get cannot apply, so an answer landing just after
the four-tenths mark shows the placeholder briefly rather than holding it. On a page members see
that would not be acceptable; on a director-only pane it buys eighteen fewer places to get wrong.

**A defect found on the way, and it was affecting every placeholder on the site including Home's.**
The newer stylesheet declares a full-area shimmer background under the same name our placeholder
wrapper uses, and it is applied last, so every placeholder has been sitting on a solid cream
rectangle since the framework was built. Where the shape draws white cards over it — the tiles,
the notes, Who to Ask — it was invisible. A plain stack of bars sat on it and read as one solid
slab, which is exactly how the first Admin screenshot looked. Fixed, and the fix does not depend
on which stylesheet loads first.

**Every Admin placeholder is now the same height as the real box or shorter, never taller** —
the long tables deliberately reserve about a screenful rather than their full height. Measured
box by box at a wide window.

**Checks.** The full fast suite passes and ends "worth a deploy". Every gate matches a clean copy
of the package exactly.

---

## 12. Re-verified against the Report a Concern rebuild — 19 August 2026

**Another session rebuilt Reporting a Concern and published it while this work was going on.**
It worked in its own copy of the project, so nothing here was overwritten and nothing was lost —
but the published version moved one step ahead of this folder, and it changed the same three
files this work changed, one of which is generated rather than written by hand.

**The commit line offered before that was found would have recorded this work against the older
version.** It was withdrawn before you ran it.

**What was done instead.** The published version and the version this work started from were both
pulled out and compared against the working copy, three ways. Both files merged with no conflict
at all. The generated file was rebuilt rather than merged, which is the only correct thing to do
with a generated file. Then everything was re-run from scratch:

- The full check suite passes and ends "worth a deploy".
- Every gate matches a clean copy of the published version exactly — not one line of difference.
- Eleven screens driven in a browser: no errors, no placeholder left standing, nothing still
  marked as waiting, and the word "Loading…" on none of them.
- The new Reporting a Concern page asks the server for nothing at all — it reads the roster the
  sign-in already fetched — so it needs no placeholder and has none.

## 13. The last four press-a-button boxes — done

The restore-point preview, the resource version preview, the resource import preview and one
person's training plan now show grey bars while their answer comes back.

**Two of the seven turned out not to need anything, and that is a correction to section 5 of this
document.** The confirm box on a person's page and the paste box on the notice pane are filled
the instant you press, with no request in between. A placeholder there would be a flicker for
nothing.

**That is the whole job.** The word "Loading…" now appears nowhere on the intranet except one
status line after you press a version button, and one box on the Events page you ruled out.
