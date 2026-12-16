# Events — the v6 conformance rulings
**Badger Supports Intranet · home.badgersupports.org**
**Recorded 11 August 2026, after he looked at the overnight build beside the prototype.**

---

## How to use this file

**This file wins.** It is newer and more specific than `EVENTS-DECISIONS-20260811.md`, than `QUEUE.md`,
than `RUN.md`, and than anything built overnight on 11 August. Where it is silent, the 11 August
decisions file governs. Where that is silent, the prototype governs — see ruling 1.

---

## 1 · The prototype is the source of truth

**His words: *"The eventsoverhaul.html is the source of truth, look at how it was laid out there."***

`events-overhaul-v6.html` — byte-identical to the copy he uploaded, md5 `2dbd8852…` — **outranks any
written extraction of it, including `out/night/MAP-PROTOTYPE.md`, and outranks a reading of the
decisions file.** The overnight build was made from the decisions file plus an extraction, never from
the prototype itself, and that is why it does not match.

**Build by rendering the prototype and measuring it. Not by reading a summary of it.**

### The four exceptions where the prototype does NOT win

The prototype is a design mock and carries defects the site may not ship. These override it, and each
needs an alternative that achieves the same look legitimately — not a shrug:

| # | The prototype does | The site does instead |
|---|---|---|
| 1a | Three touch targets under 44px | **44px minimum.** Grow the box, never the ink |
| 1b | `opacity:.88` on the date block, failing AA on three of the seven colours | A route that measures **≥4.5:1 on all seven**, reported per colour |
| 1c | Three explanatory sentences under controls | **No helper text.** Cut two; tie the third to its button |
| 1d | Two identifiable real people as JPEGs | **Nothing from the prototype's image set enters `repo/`** |

---

## 2 · The filter row

**Exactly four, and no others.** Decision 8's seven-filter list is **superseded**.

| Position | Chip |
|---|---|
| 1 | `All Events` |
| 2 | `Sign-Ups Open` |
| 3 | `Past Events` |
| bottom, separated | `Not Interested` |

**Removed entirely: `No Sign-Up Needed` · `Next 14 Days` · `Helpers Still Needed`.** Leave the
filtering code in place so any of them can return in minutes; remove the chips.

**`Not Interested` is pinned at the bottom of the page**, not in the row. It is a way back, not a way
to browse.

---

## 3 · The card, and where its contents went

**Cards match the prototype's density.** Measured: the built card is **524px** where the prototype is
**191px** — a member sees one card where he should see three. That is the complaint.

**Off the card, into the pop-up under a `Details` section — his ruling:**

- the role pills
- the Responsibilities / duties list
- the who-for line
- the contact panel

**His wording: *"they should be dropped from the card but kept on the event page, they now live in the
pop up under 'Details'."***

### `Helpers Needed` is a highlight, not a pill

**His correction: *"The Helpers Needed is supposed to be a highlight feature, look on HTML."***

It is **not** a role pill and **not** a Details row. It uses the highlight system from decision 24 —
steady, medium, with a word, up to three at once. **Look at how the prototype renders it and match
that**, rather than inventing a "Help Wanted" block. The earlier proposal of a fourth pop-up block is
**withdrawn.**

---

## 4 · Months are drop-downs

**One of the three things he named by hand.** The built list groups under plain headings — `This Week`,
`Aug 2026`. The prototype has, per month: a **cream bar** carrying an **emoji**, the **full month
name**, a **count pill** and a **caret**. The **first is open**; the rest are closed.

Emoji live here. They stay out of the admin rail.

**The month grid must also be navigable** — the build has no previous, next or Today, so a month with
no events cannot be reached at all.

---

## 5 · Weekly Meetings

**A section on the Events page.** Not its own destination, not admin-only.

**Scope — his ruling: *"Weekly meetings are scoped to the Directorate, with the member's own weekly
meeting shown first."*** This is the sitewide **Yours first** pattern (11 Aug pattern 67), not the
whole-team default that was proposed. The month layer shows a person's own directorate's meeting
first, then the rest.

Everything in `EVENTS-DECISIONS-20260811.md` §8 still holds: colour-coded by team · two or three
**Primary Contacts** · an **Open Agendas** link · sections headed by the directorate name, **no
"Yours" chip and no explanatory sentence** · **`No Primary Contact Set`** where none is recorded ·
other teams in full under **"Everyone else"** · **repeating items stored once with a rule.**

**It is its own record type, not an event with a flag.** The reasoning is in
`out/night/SPEC-WEEKLY-MEETINGS.md` and is accepted: a weekly meeting has no date, six of the seven
list chips are meaningless on it, `contact` is one string where three are needed, and four card
features would each need a "not this one" branch. It shares `evtime.mjs`, `evOwner()`, the edit pop-up
and the Hide mapping — **a second copy of any of those is the defect this repository has already paid
for four times.**

**The agenda links do not go in `repo/`.** Six Drive folder ids name every team's working folder and a
folder id cannot be rotated. They live on the record in the database; `repo/` ships the field and an
empty string. `gates/portready.mjs` already rejected this exact argument once for the workbook id.

**The inferred contacts must never present as confirmed.** They came from the Agenda Tracker, and
Campus Relations has no chair recorded at all. The interface distinguishes inferred from confirmed,
and correcting one is easy.

---

## 6 · Programs

**A Programs director sees both Craft Nights and Workshops as theirs.** One directorate, two event
types. **Colour still follows the event type** — orange for a Craft Night, blue for a Workshop — so
nothing owned by Programs falls through to grey by accident. The seven colours are unchanged.

---

## 7 · The type floor — **SITEWIDE**

**14px minimum, with one named exception.** Body copy, labels and buttons never go below 14px
anywhere on the site. **Dense grid furniture may go to 12.5px** — month-grid blocks and count pills,
where the text is short and repeated.

**Nothing below 12.5px, anywhere.** This settles a question that has been open since the sign-in round
and closes it for every page, not just that one.

---

## 8 · Order of work — his ruling

**Conformance, then Weekly Meetings, then Peer Support Groups**, in that order, in one session.
Measured: conformance is **29 items / 38 hours**, weekly meetings **6 hours**, Peer Support Groups
about **16 hours**. That is more than one night. **Stop in the right place and say where** rather than
rushing the end — items 1, 10, 12, 13 and 17 of the conformance list are 9.5 hours and carry most of
the look.

---

## 9 · Still open, and named as open

- **How many accounts carry tier `super` on the live site.** The mechanism is proven; the count is
  not, and only he can read it off the Permissions pane.
- **Whether the events file widens from super-only to every director.** It was moved but deliberately
  not widened.
- **`No Sign-Up Needed` (the chip) and `No Sign-Up Required` (the status)** say one fact in two ways.
  The chip is now removed, so this may already be moot — confirm before writing either string again.
- **Does the Weekly Meetings section also show under Month**, where the layer already draws the same
  meetings?

---

# Addendum — resolutions, recorded 11 August 2026

The session that rewrote the queue found **eight contradictions** in the documents above and in the
conformance list. It was right to name them rather than build around them. Each is resolved below.
**These resolutions have the same authority as the rulings above.**

## A · The type floor, corrected

Ruling §7 as first written was **unbuildable**: it set a 12.5px minimum, while the conformance list
records the date block's weekday and month lines at **11px and 11.5px** and closes them as matching.

**Corrected, and this is the whole rule:**

| Class | Floor |
|---|---|
| Body copy, labels, buttons, anything a person reads as a sentence | **14px** |
| Dense grid furniture — month-grid blocks, count pills | **12.5px** |
| **The date block's weekday and month lines**, named exceptions | **11px** |
| Anything else | **14px** |

The date block is a calendar glyph, not prose — a three-letter weekday above a 34px day number, the
way every calendar draws it. **Its contrast is the compensating control and it is already measured
at 4.75–6.60:1 across all seven colours**, comfortably above the 4.5:1 floor. Nothing else on the
site may use the 11px exception.

## B · The role pills that are not `Helpers Needed`

`Helpers Needed` is a **highlight** and is settled. The remaining pills have no home, which blocked
a conformance item.

**Ruling: one `Roles needed` row inside the pop-up's `Details` section**, listing the open roles.
Not a block of its own, not on the card. This is the reversible call — if it reads badly as one row
it becomes a block later, and nothing is lost either way.

## C · A fifth exception where the prototype does not win

Matching how the prototype renders `Helpers Needed` literally would make **every highlight red on
every team**, which contradicts colour-is-ownership.

| # | The prototype does | The site does instead |
|---|---|---|
| **1e** | Every highlight red, on all seven teams | **The highlight's shape and weight come from the prototype; its colour follows the team.** |

## D · Weekly Meetings and `Whole Team Only`

Scoping every weekly meeting to its directorate means that under the month's `Whole Team Only`
opening view, **the Weekly Meetings layer would draw nothing** — a control that looks broken.

**Ruling: `Whole Team Only` governs events, not the Weekly Meetings layer.** Turning that layer on
shows **your own directorate's meeting first, then everyone else's**, regardless of the scope
setting. This is what he described and it is the only reading in which the layer works.

## E · Counted twice, and counted wrong

- **`CONF-23` and `EV-10` are the same pop-up shell.** Build it once, in EV-10, and let the
  conformance item depend on it. 11 hours booked for 8 hours of work.
- **The conformance list's own header says 38 hours; its per-item hours sum to 33.5.** 33.5 is the
  measured figure and the one to plan against. Its lane counts were also wrong — CAREFUL 7, not 8;
  CONTENT 6, not 5.
- **There are 30 items, not 29.** One is a no-op.

## F · Owed, with no owner — say so rather than absorbing it

- **The `Deadlines` month layer belongs to nobody.** It is one of four layers, it has no records, no
  spec and no queue item. It is not being built by accident; it needs a ruling on what a deadline
  even is on this site.
- **`queue_integrity`'s self-test crashes.** The gate itself works — deleting a real criterion takes
  it 204 → 205 and names the line — but its `--calibrate` mode raises `StopIteration` against a line
  shape the queue no longer contains. A gate whose calibration cannot run is a gate nobody can
  trust on the day it matters.

## G · Both failing checks stay failing, deliberately

`queue_integrity: 204 lost` and `sdd_brief: 28 drifted` were **investigated and left red on
purpose.** Re-baselining `queue_integrity` would regenerate its reference from today's files, after
which **it could never fail again**; the alternative, 204 blanket exemptions, grants amnesty to 204
unaudited requirements — the exact loss the gate exists to catch. `sdd_brief`'s 28 drifts sit across
15 briefs that all have reports beside them, and rewriting a brief to match its outcome falsifies
what the implementer was actually told.

**Measured: the queue rewrite did not move either number.** `QUEUE.md` contributes zero of the lines
`queue_integrity` counts — all 109 live in `DEFECTS.md` and `QUEUE-DONE`. 204 before, 204 after.

**A gate that cannot fail is worse than a gate that is red.**

---

# Addendum — recorded 10 October 2026

## H · No decorative colour bars — it outranks every older ruling that needs one

**His words, 10 October 2026: *"My current request to remove decorative colored bars supersedes older project design
rulings to the extent they require those bars. Record that narrow design change so future work does not restore
them."***

**A decorative colour bar** is a band of team, rank or brand colour along one or two edges of a card, row, tile or
panel — a thicker or coloured left or top border, an inset edge shadow, a strip — that marks nothing the element's
other parts do not already say. **None is drawn, on any screen.** The removal is NO-COLOUR-BARS in `QUEUE.md`.

**Narrow, as he worded it.** It takes away the bar and nothing the bar stood for:

- **Colour still means ownership.** It is carried by the marks already ruled for it: an event card's filled date
  block, the kicker, a person's name and photo ring, the pills and the highlight. Never by a new hue, never by a
  block of colour.
- **Marks that work are not decoration, and stay:** a warning or error edge on a status message, the mark on the
  signed-in person's own row, focus rings, selected states and the dotted rules.
- **Older rulings stand in everything else they say.** Where one asks for a bar, that part alone is superseded:

| Older ruling | What it asked for | Now |
|---|---|---|
| The v6 prototype (ruling 1) | a 5px accent edge down every event card | exception **1f** below |
| `docs/PEOPLE-PORT-PLAN-20260915.md` §8.1, row 1, 15 Sept 2026 | "bring back the color on the events tab", met by withdrawing two overrides so `components.css`'s 5px accent edge applied again | the colour he asked back stays, in the date block; the edge goes |
| `badger-intranet-design`, The card: "An EVENT card keeps the filled `--acc-tint` date block and the 5px accent edge" | the edge | the date block stays; the line is corrected at the next skill sync (Observation 491) |

| # | The prototype does | The site does instead |
|---|---|---|
| **1f** | A 5px accent edge down the left of every event card | **No edge. The date block carries the team's colour.** |

**A bar moved is still a bar.** A ledge, outline or shadow in a team's colour under or beside a card is a coloured bar
in a new place; ledges and outlines are charcoal (Observation 492).

**Restoring a bar needs a ruling of his given after this one.** An older ruling, a prototype, a plan or a skill line
that shows one is not that ruling.

### What stays, by name — Batch 40, measured 10 October 2026

115 rules drew a bar on 9 October. What is left is below. `gates/rules.mjs` RULE 9 reads every stylesheet for a bar
in a colour and reports any rule its `KEPT_MARKS` does not name, each entry carrying its reason, and it reports a kept
mark that nothing draws any more.

| Kept | Where | Why it is not decoration |
|---|---|---|
| A warning or an error | status messages, the directorate editor's error, an urgent resource, a row of the achievements table that lists its problems | it marks a state the reader acts on |
| Where you are | the board you are on, your own row, a pressed filter, the guide's current page, the settings row a filter matched | a selected state |
| Three title stamps | the Leaderboard's mark, the one the games share, and the stamp on every pop-up's heading (addendum I) | the 2px under a solid mark is its depth, and a mark is not a card |
| One drawing | the bracket on the Organizational Design | a line in a diagram |
| **The rule under a tab** | the tab headings, a directorate page's sections, People's groups | kept — his answer, 10 October 2026: *"Keep tab and line"* |

**A neutral line is not a colour bar.** A rule in ink, charcoal or the hairline greys passes, judged by its colour
rather than its name: its sRGB channels sit within 0.17 of each other (`#CDBBA2`, the hairline darkened, is 0.169).
The same message asked to see Badger SPILL's thick ink lines, so a thick neutral line is a design choice, not a
regression.

**The org chart's colour moved to the photograph.** An org card loses its top cap, and its photo takes the person
card's ring, a 1px line in the directorate's hue inside a 4px ring of its pale tint, so the chart, its details panel
and People show a person's directorate the same way.

**What the check cannot see:** a bar painted as a `::before` background. On 10 October four narrow pseudo-element
strips exist and none is an edge: the current-page underline, a ribbon tail and two step connectors.

### The bold lines — his settings, 10 October 2026 (Batch 43)

The same message asked to see Badger SPILL's thick ink lines and the way it draws the shadow. He was shown the whole
site with the lines on, with a panel to set each value, and sent his settings from it: ***"Bold lines · Cards: 1px
charcoal line, 1px ledge, 2px ledge when lifted, 7px corners, soft shadow on · Cards inside cards: thin · Card hover:
line turns colour · Buttons: 1px line, 1px ledge, sink 1px when pressed, 7px corners, filled buttons charcoal line ·
Status pills: 2px charcoal line · Filter chips: 1px charcoal line, no ledge"***. They replace the first mix he sent
(2px lines, a 3px card ledge, a 2px button ledge, 10px card corners), which the preview was built at.

| Part | What the site draws | Tokens, in `tokens.css` |
|---|---|---|
| A card | a 1px charcoal line, a 1px charcoal ledge straight down, today's soft shadow under both, 7px corners | `--card-edge`, `--card-shadow`, `--radius` |
| A card on hover or focus | the line takes the card's own hover colour where it has one; a card that lifts deepens its ledge to 2px | `--card-hover-c` (unset), `--card-shadow-lift` |
| A card inside a card or a pop-up | the thin hairline and no ledge, so nothing is framed twice | the reset after `.card` in `components.css` |
| A button | a 1px charcoal line, a 1px ledge, 7px corners; pressed, it sinks 1px and the ledge gives back 1px, so its foot stays put | `--btn-w`, `--btn-ledge`, `--btn-sink`, `--radius-btn` |
| A filled button | the same charcoal line round its fill | `--btn-fill-c` |
| A small button with its own box — an icon disc, an event card's tools, a wizard's chevrons, the move arrows, a toolbar | the button's line, no ledge | `--btn-w`, `--btn-c` |
| A status pill | a 2px charcoal line; each status keeps its own fill and ink | `--pill-w`, `--pill-c` |
| A filter chip, a wizard's choice | a 1px charcoal line, no ledge and no sink: a chip stays pressed; a toned chip keeps its tone's fill and ink | `--chip-w`, `--chip-c` |

**Each value is declared once.** A change of mind is one edit in `tokens.css`, never a sweep: every card rule reads
the card tokens, and the Design System page lists them with their live values.

**A line is not a bar.** It is charcoal on all four sides, so RULE 9 reads it as a neutral line; a ledge is in the
line's colour (Observation 492); a hover colour is the card's own, on all four sides, while the pointer or focus is on
it. **His two earlier answers in the round stand:** a chip has no ledge, and the tab keeps its line (the table above).

**Left as they were, by decision**, each a label, a switch or a drawing rather than a card, a button, a status pill or
a filter chip: tags (a resource's cost and topic, a contact's role, an event's needs, a permission tier, a quiz chip),
switches, step dots, counts, the dotted quick links, the legal page's jump links, the you-pill, the spark, the
Resources rail's arrows, the org chart's More, a section's More, a weekly meeting's dashed line in the month, the
boxes of the Organizational Design drawing, the green Weekly Meetings chip, and the Skills Guide's own buttons.

**Open, his:** the Resource Finder's topic chips (`.rs-chip`) carry their pressed state in a ledge and a drop that
forced colours also read. A, leave them as they are; B, a charcoal line with that ledge; C, a charcoal line without it.

## I · Pop-up headings — the stamp, and the ribbon when the site opens it

**His words, 10 October 2026: *"Queue: Okay all of the pop ups, and the campus map on resources have relaly boring
headings and titles, try and enforce a more stylized pop up across the intranet"*; then, from the options page
`Claude outputs/POPUP-HEADINGS-OPTIONS-2026-10-10.html`: *"I actually like this: Mark: stamp · Title: Baloo 2 24px,
owner's colour · Ground: cream · Under the heading: strong dotted · Tab: off · Campus drawing: on, 10% · Nobody owns
it: brand red. However I want to use the stamp and the ribbon, try to mix it up. Show me how that might look, and how
to do so intentionally"*.** His three answers the same day: the ribbon goes by *"Who it comes from"*, the arrival
pop-up's red band should *"Give way"*, and the title is *"22px on phones"*.

| Part | Every pop-up's heading, and the campus map's card on Resources |
|---|---|
| Title | Baloo 2, 700, 24px, and 22px below 560px, where a pop-up is a sheet; the owner's colour, `--red-dark` for nobody's |
| Ground | the cream, `--cream` |
| Under it | the strong dotted rule, `--dot-line-strong` |
| Tab | none |
| Drawing | the owner's campus drawing as the item watermark draws it: 10%, grey, 100px tall; the Observatory for nobody's |
| Mark | one, never both: the ribbon or the stamp |

**Who it comes from decides the mark.** The ribbon says the site opened this for you when you arrived: the privacy
and terms agreement, Create a New Password, the arrival pop-up (a director's pop-up and New Newsletter), the
walkthrough and the weekly invitation. It is the corner bookmark, always brand red with the hand, never an icon or a
word, and it waves once. The stamp says what you opened, or what answers something you just did: every other pop-up,
and the campus map. It is the Leaderboard's title stamp carrying the pop-up's own icon, in its owner's colour or brand
red for nobody's, and it never moves. **The mark belongs to the pop-up, not to the moment:** the walkthrough keeps its
ribbon when Help replays it, and the Privacy Notice opened to read from inside the agreement carries the stamp.

**What it supersedes.** His option B of 3 October 2026 for the arrival pop-up, a band of the red wash with the icon in
a white disc, in that part only: the band and the disc go, and the brand red is the ribbon's. OK at the right edge, and
the dotted rule above the foot row, stand. The weekly invitation's game stamp gives way to the ribbon. The weekly game
itself keeps its stamp when the site opens it on the week's first arrival: it is the game, not the invitation.

**On a phone, a director's Edit button shares the top row with the mark and the close button, and the title takes the
row under them.** Beside them, a title had what was left of a 320px screen, 22px to 98px, and broke inside its words
(measured 10 October 2026). A member, who has no Edit button, keeps one row; a game's heading keeps its own two rows.

**Changing which mark a pop-up carries needs a ruling of his given after this one.** The build is POPUP-STYLE in
`QUEUE.md`.

---

# Addendum — recorded 14 November 2026

## J · Coloured side bars are banned outright — the kept edges of addendum H go too

**His words, 14 November 2026, on the leaderboard's highlighted row: the curved coloured bars "don't fit how
Badger Supports Connect does" — ban them from any future use.**

**What is banned.** A thick coloured bar attached to one edge of a card, row or panel — left, right or top,
straight or with a rounded (curved) end. That is the whole of the ban: it is the one-sided edge that goes, not
the colour, and not the state the edge was marking.

**What this supersedes.** Addendum H (10 October 2026) withdrew decorative bars but kept a named set of
one-sided edges as "marks that work". Those kept edges are withdrawn now, every one, and each surface states
its state the way the rest of the site already does — a full-row tint, a uniform outline or border on all
sides, a pill, or words:

| Kept under H | Where | Now |
|---|---|---|
| The warning / error left edge | status messages (`.msg-error`, `.msg-warn`) | a uniform 2px border in the kind's own colour, all four sides |
| The matched settings row | `.frow-hit` | the warn tint plus a full inset outline |
| An urgent resource | `.res-urgent` | a uniform 2px border in `--red-dark` |
| The directorate editor's error | `.dp-wdlg .dp-ed-err` | a uniform 2px border in the directorate colour |
| Your own row | `.lb-board .lb-row.is-me` | the pink tint, the "You" pill, and the full inset outline the podium already uses (`.lb-pod.is-me`) |
| The guide's current page | `.skills-root .item.on` | the tint, the red words, and a full inset outline |

**What is not a side bar, and stays.** The rule under a tab (kept by his answer of 10 October 2026), the three
title stamps' depth, a pressed filter chip's ledge, the achievements table's problems-row rule, and the
Organizational Design bracket — none of them is an edge accent on a card, row or panel. Status dots, pills and
badges, filled buttons, icon chips, chart colours and full-row tints were never bars and are untouched.
Neutral hairline rails (quotes, notes, section markers in `--line`) are lines, not colour bars.

**The check.** `gates/rules.mjs` RULE 9 no longer names any one-sided edge in `KEPT_MARKS`; a coloured edge
on fewer than four sides is reported wherever it appears. Restoring one needs a ruling of his given after
this one.

**Not in this ruling's scope.** The generated email HTML (`netlify/lib/mailtpl.mjs`, `invitecore.mjs`,
`volcore.mjs` and their twins in `app.js`) draws square-ended 4px accent edges on two email detail boxes and
one email card top. Email is a separate surface with its own declared palette (`MAIL_COLOR`), the edges have
no curved end, and they are not Connect pages; they were left as they are and are named here so the omission
is a record, not an oversight. A word from him settles whether the ban reaches email.

