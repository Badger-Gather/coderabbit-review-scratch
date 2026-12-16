# QUEUE — full items
**Badger Supports Intranet · home.badgersupports.org**
**Rebuilt 11 August 2026 from fourteen planning documents, the repo and the git history.**
Replaces the QUEUE.md cut 2 August 2026.

---

## How to read this file

There is no index file any more — `RUN.md` was deleted in August 2026. The index is this file's own
headings: `grep -n '^## ' QUEUE.md` prints one row per item, in file order. This file carries the
**item**. Open the one item you are building. **Never read this file whole**; that is the split of
2 August that took session-start reading from 127 KB to 45.8 KB, and it still holds.

Every item has the same five parts:

| Part | What it is |
|---|---|
| **Why** | What is wrong or missing now, in one or two sentences |
| **Build** | What to make. Numbered, so a brief can quote a number |
| **Accept** | How a session proves it. Each line is checkable by a command or by looking |
| **Files** | The literal `files:` list for the brief. An implementer that needs one not on the list stops |
| **Lane** | SMALL · CAREFUL · CONTENT — defined in the table directly below |


### The three lanes

**Recovered 7 September 2026 from `8.11 Build Session/OVERNIGHT.md` at commit `fb6be3e`, verbatim.**
That file is in no working tree — this table used to cite it as "`OVERNIGHT.md` §4" and the citation
had been dangling. The definitions live here now, where they are read.

| Lane | What it is | Ceremony |
|---|---|---|
| **SMALL** | A wrong result is visible the moment you look | Batch three to six into **one brief, one dispatch, one probe**. One line per item in the report. No calibration break for something that cannot regress in silence |
| **CAREFUL** | Touches a check, a guard, the editor's own chrome, the database, or authored text | Full loop, mutation-tested guard by guard, reviewer challenge, nothing optional |
| **CONTENT** | Someone else's words | Transcription fidelity. Mechanical extraction, never retyping. Declare every change you do make |

His correction, 9 August 2026: *"the small things should not be taking forever."* A one-line CSS fix
earned a brief, a probe and three calibration breaks once. Do not repeat it.

**Sizes are working hours in a container, not calendar time.** They assume one implementer with
the file set already open. A half-day is about four hours.

**Every item below carries `overnight: yes` unless it says otherwise.** `overnight: no` means it
needs a taste ruling, spends money, or reaches members, and it waits for Nicholas.

---

# PRIORITY 1 · CONFORMANCE — make the page match the prototype

**Thirty numbered items, twenty-nine of them buildable.** They are the measured difference between
the prototype he approved and what nine overnight items actually built. The measurements are in
`out/night/CONFORMANCE-V6.md`; **the numbering here is that file's numbering**, so one item can be
read in both files at once. **The order below is that file's §2 — visible impact, not item number.**

**The authority is `EVENTS-DECISIONS-V6-20260811.md`.** Where it is silent,
`EVENTS-DECISIONS-20260811.md` governs. Where that is silent, the prototype governs.

---

### What is already built, and what this list does to it

Nine events items landed overnight on 11 August and **nothing was pushed**: EV-0, EV-1, EV-2, EV-3,
EV-4, EV-5, EV-6, EV-8, EV-9. **EV-7, the photograph card, is built and blocked from `main`** by
DEF-6 and DEF-11. Five were never built — EV-10 … EV-14 — and they follow this list.

The nine were built from `EVENTS-DECISIONS-20260811.md` plus a written extraction of the prototype,
**never from the prototype itself**. That is why the page does not match, and it is not a defect in
any of the nine. Where an item below changes what one of them built it carries a **Supersedes**
line saying which and why. **Nothing that landed is being reverted.**

---

### Rulings that bind every item below — do not re-derive them at 3 a.m.

**1 · The prototype is the source of truth.** Build by rendering `out/night/v6-UPLOADED.html` and
measuring it — **not** by reading a summary of it, and that includes not reading
`out/night/MAP-PROTOTYPE.md` as a substitute.

**2 · FIVE places where the prototype does NOT win** (`EVENTS-DECISIONS-V6-20260811.md` §1, and
its Addendum C for `1e`):

| # | The prototype does | The site does instead | Where it bites |
|---|---|---|---|
| 1a | three touch targets under 44px | **44px minimum — grow the box, never the ink** | CONF-6 · CONF-8 · CONF-22 |
| 1b | `opacity:.88` on the date block, failing AA on three of seven colours | a route measuring **≥4.5:1 on all seven**, reported per colour | already true in the build — keep it |
| 1c | three explanatory sentences under controls | **no helper text** | CONF-19 · CONF-21 · CONF-23 |
| 1d | two identifiable real people as JPEGs | **nothing from the prototype's image set enters `repo/`** | every item |
| **1e** | **every highlight red, on all seven teams** | **the highlight's shape and weight come from the prototype; its colour follows the team** | CONF-4 |

**3 · The filter row is exactly four chips and no others** — `All Events`, `Sign-Ups Open`,
`Past Events` in the row; `Not Interested` pinned at the foot, separated. **Decision 8's
seven-filter list is superseded.** CONF-10 and CONF-11. The filtering *code* for the three removed
chips stays in place so any of them can come back in minutes; only the chips go.

**4 · Programs sees both Craft Nights and Workshops as theirs.** Colour still follows the **event
type** — orange for a Craft Night, blue for a Workshop — so nothing Programs owns falls through to
grey. The seven colours are unchanged.

**5 · The type floor is sitewide and has THREE tiers** (Addendum A — the single-floor version was
unbuildable and is withdrawn):

| Class | Floor |
|---|---|
| Body copy, labels, buttons — anything read as a sentence | **14px** |
| Dense grid furniture — month-grid blocks, count pills | **12.5px** |
| **The date block's weekday and month lines, and nothing else on the site** | **11px** |

The date block is a calendar glyph, not prose — a three-letter weekday over a 34px day number, the
way every calendar draws it. **Its compensating control is contrast, already measured at 4.75–6.60:1
across all seven colours.** So `CONFORMANCE-V6.md` §3.7 was right to close those lines, and no item
below touches them. Everything else on the events page that is under 14px and is not grid furniture
**is in scope for SITE-4**, not for this list.

**6 · The role pills that are not `Helpers Needed` get one `Roles needed` row inside the pop-up's
`Details` section** (Addendum B). Not a block of its own, not on the card. **This unblocks CONF-21.**

**7 · `CONF-23` and `EV-10` are one pop-up shell, built once** (Addendum E). See CONF-23's Watch.

---

### Three numbers in `CONFORMANCE-V6.md` that were wrong — all three now ruled

**Read this before quoting any figure out of that file. Do not re-derive it.**

**a · The hours. `33.5 h` is the planning figure, ruled.** `CONFORMANCE-V6.md` §2's lane table says
29 items / **38 h**; its own per-item hours and its own rank table both sum to **33.5 h**. Its lane
counts are wrong in the same table. **The ruled figures are: 30 items, 29 buildable, 33.5 h, lanes
CAREFUL 7 · SMALL 16 · CONTENT 6.** `EVENTS-DECISIONS-V6-20260811.md` §8's 38 h headline is
superseded by its own Addendum E.

**b · The type floor. Resolved by Addendum A** — three tiers, not one, set out in rider 5 above. The
date block's 11px weekday and 11.5px month are a **named exception with contrast as the compensating
control**, so `CONFORMANCE-V6.md` §4.10's "Not a change item" and §3.7's "matching and closed" both
stand. **No item in this list applies a type floor.** The rest of the sitewide sweep is **SITE-4**.

**c · The role pills. Resolved by Addendum B** — one **`Roles needed`** row inside the pop-up's
`Details` section. **CONF-21 is unblocked.** If it reads badly as one row it becomes a block later;
nothing is lost either way.

---

### The order — `CONFORMANCE-V6.md` §2, by visible impact

**A session that runs out of time should stop after rank 5** and will already look like the
prototype. Say where you stopped.

| Rank | Item(s) | Size | Lane | What it fixes |
|---|---|---|---|---|
| 1 | **CONF-1** | 3 h | CAREFUL | 524px card → 222px. Three cards above the fold instead of one. **This is the complaint** |
| 2 | **CONF-10** (+ CONF-28, a no-op) | 1.5 h | SMALL | Seven chips → three. Gives back 165px at 390 before the first event |
| 3 | **CONF-13** | 2.5 h | CAREFUL | Month drop-downs in the list — one of the three he named by hand |
| 4 | **CONF-12** | 1 h | SMALL | The red split button becomes a soft pill on a cream track |
| 5 | **CONF-17** | 1.5 h | CAREFUL | Hide the weekends — recovers 29% of the month's width |
| 6 | **CONF-21** | 4 h | CAREFUL | The Details pop-up. Where CONF-1's content has to land |
| 7 | **CONF-6 · 7 · 8 · 9** | 2.75 h | SMALL | The action row, as one pass |
| 8 | **CONF-16** | 1.5 h | CAREFUL | The month bar — today a month with no events cannot be reached |
| 9 | **CONF-23** | 6 h | CAREFUL | Editing becomes a pop-up. Largest item; only a director sees it |
| 10 | **CONF-11** | 1 h | CAREFUL | `Not Interested` pinned at the foot |
| 11 | **CONF-2 · 3 · 5** | 1 h | SMALL | Card density trim — 31px per card |
| 12 | **CONF-20** | 1 h | SMALL | Layer chips read as a legend, not as checkboxes |
| 13 | **CONF-4** | 1 h | SMALL | The highlight becomes a filled badge |
| 14 | **CONF-18** | 1 h | CONTENT | The month legend — seven colours currently explained by nothing |
| 15 | **CONF-15** | 0.75 h | SMALL | The Next Three rail |
| 16 | **CONF-22** | 1 h | SMALL | The day pop-out |
| 17 | **CONF-24 · 25 · 26 · 27** | 1.5 h | CONTENT | Copy. Read, not seen. Do them together |
| 18 | **CONF-14** | 0.5 h | SMALL | Past events as a drop-down — free after CONF-13 |
| 19 | **CONF-30** | 0.5 h | SMALL | The admin strip — a decision, not a build |
| 20 | **CONF-19 · 29** | 0.5 h | CONTENT | Ruled out, or near-invisible |

**Measured total: 33.5 h over 29 buildable items** — CAREFUL 7 / 19.5 h · SMALL 16 / 11.25 h ·
CONTENT 6 / 2.75 h. CONF-28 is a no-op carrying 0 h.

---

## CONF-1 · The card sheds the four blocks the prototype does not put on it
**Size 3 h · Lane CAREFUL · overnight: yes · CONFORMANCE-V6 item 1 · rank 1**
**Supersedes EV-4**, which built the card with a role-pill row, a Responsibilities list, a who-for
line and a bordered contact panel. The prototype has none of the four on the card. EV-4's date
block, pencil, sliders and single action row all stand.

### Why
Every card is a stack of nine things and measures **524px** where the prototype's is **191px**. A
member at 1280 sees **one card and part of a second**; on the prototype three whole cards and the
top of a fourth are above the fold. This is the complaint that started the conformance pass.

### Build
1. Remove four blocks from `eventCard()` and their CSS: the **Roles / Help Wanted pill row**, the
   **Responsibilities list** (with its `1 more` disclosure), the **who-for line**, and the bordered
   **contact panel** drawn by `evContactCard()`.
2. Render all four inside the Details pop-up (**CONF-21**) under the prototype's own three labels —
   `Responsibilities`, `Recommended For`, `Event Primary Contact` — **plus one `Roles needed` row**
   for the role pills that are not `Helpers Needed` (Addendum B). `Helpers Needed` is a highlight
   and goes nowhere near the pop-up — see CONF-4.
3. **The `1 more` disclosure goes.** It is build-only and the pop-up has room for the whole list.
4. The who-for line loses its ✓ icon; the pop-up labels it instead.
5. The contact panel keeps the build's link to `#/person/` **and** gains the prototype's `Email`
   link.
6. **Do not split this item.** Half of it is a card that has lost its contact panel and kept its
   duties list, which is worse than either end.

### Accept
- `getBoundingClientRect().height` on a member's card at 1280 reads **222px or less**, against 524
  before. Record the number.
- `document.querySelectorAll('.ev-card .ev-tags, .ev-card .ev-duties, .ev-card .ev-whofor, .ev-card .ev-ask').length === 0`.
- Open the Details pop-up on the same event: all four contents are present, under the three labels.
- Screenshot at 1280 as a member: **three whole cards and part of a fourth** are above the fold.
- Screenshot at 390: no horizontal page scroll.
- The director's `N hid this` count still renders — `CONFORMANCE-V6.md` §5 note 2 records it as
  present in code but not drawn from the preview seed. Seed a hidden event and look.

### Files
`repo/assets/js/app.js` — `eventCard()`, `evContactCard()` ·
`repo/assets/css/intranet.css` — `.ev-tags`, `.ev-duties`, `.ev-whofor`, `.ev-ask`

### Watch
**Hard dependency: the pop-up must exist first.** CONF-21 builds the Details dialog; **EV-10's
pop-up carries the `Details` section** the four blocks land in, and EV-10 is where the one shared
pop-up shell is written (Addendum E). Build the shell and CONF-21 before removing anything from the
card, or the information is simply gone from the page.

---

## CONF-10 · Seven chips become three, and the row goes quiet
**Size 1.5 h · Lane SMALL · overnight: yes · CONFORMANCE-V6 item 10 · rank 2**
**Supersedes EV-9's filter row and decision 8's seven-filter list**, both explicitly, by ruling §2.

### Why
Seven chips make 1072px of buttons at 1280 and **four rows / 206px of vertical space at 390**,
before a member reaches a single event. The prototype's row is 41px tall at both widths.

### Build
1. The row is exactly **`All Events` · `Sign-Ups Open` · `Past Events`**, in that order.
2. Delete the `nosignup`, `next14` and `helpers` entries from the chip list and their branches from
   `evChipsHtml()`.
3. **Leave the filtering predicate's code for all three in place** — ruling §2 says any of them can
   return in minutes. Only the chips go.
4. `Not Interested` leaves this row entirely; **CONF-11** pins it at the foot.

### Conflict carried from §4.1 — the ruling beats the prototype here
The prototype puts **both** `Past Events` and `Not Interested` at the foot under a rule. **The
ruling moves `Past Events` into the row and leaves only `Not Interested` at the foot, and the
ruling wins.** Past Events is a way of looking at the list; Not Interested is a personal shelf.
Build the ruling's shape. Do not restore the prototype's grouping.

### Accept
- `document.querySelectorAll('#ev-filters [role=tab], #ev-filters .ev-chip').length === 3` and the
  three labels read `All Events`, `Sign-Ups Open`, `Past Events`.
- Measure the row at **390**: one row, **41px or less** tall, against 206px before.
- `grep -n "nosignup\|next14\|helpers" repo/assets/js/app.js` still returns the predicate branches —
  the code is kept.
- Press each of the three chips: the list changes and no chip throws in the console.

### Files
`repo/assets/js/app.js` — the chip list, `evChipsHtml()`, the filter predicate

---

## CONF-28 · Two ruled strings saying one fact — a no-op guard
**Size 0 h · Lane CONTENT · overnight: yes · CONFORMANCE-V6 item 28 · not ranked in §2**
Placed here rather than with the copy block because **CONF-10 is what closes it.**

### Why
The chip says `No Sign-Up Needed`; the card's status says `No Sign-Up Required`. Both are in the
build. The prototype uses `No Sign-Up Required` on the card and has no chip for it at all. After
CONF-10 the chip is gone and the clash goes with it. Carried from `out/night/REPORT-G.md` #7.

### Build
Nothing. **This item exists so nobody re-adds the chip.**

### Accept
- After CONF-10, `grep -rn "No Sign-Up Needed" repo/` returns nothing outside a comment.
- The card's status string is still `No Sign-Up Required`.

### Files
None.

---

## CONF-13 · Month drop-downs in the list — one of the three he named by hand
**Size 2.5 h · Lane CAREFUL · overnight: yes · CONFORMANCE-V6 item 13 · rank 3**
**Supersedes EV-3 in the List view only.** EV-3 built the `<details>` accordion and it works — but
only in **Month** view, wrapping the grid. In List view the build still uses plain `<h2>` headings.
EV-3's month grid stands.

### Why
The list groups under plain headings — `This Week`, then `Aug 2026` — with no ground, no border, no
count, no emoji and nothing to open or close. The prototype's whole list skeleton is one
drop-down per calendar month.

### Build
1. In `evListHtml()`, group by `YYYY-MM` in date order and wrap each group in one
   `<details class="mon">`. **`open` on the first only.**
2. Each `<summary>` holds, left to right: the **month emoji** (`aria-hidden`), the **month and full
   year** (`August 2026`, not `Aug 2026`), a **count pill**, and a **`▶` caret pushed right**.
3. Prototype metrics to match: summary `display:flex; gap:12px; font-family:Baloo 2;
   font-size:22px; padding:14px 18px; background:#EAE0D0; border:1px solid #E6DDD0;
   border-radius:11px`. Count pill `.cnt` — 13.5px/800 muted, white ground, `1px solid #E6DDD0`,
   `border-radius:999px`, `padding:3px 12px`, pluralised `1 event` / `3 events`. `.inner` is
   `padding:14px 0 20px`. Caret rotates 90° over `.18s` when open.
4. The emoji are one per calendar month and **already exist in `app.js` as `EV_MEMO`** for the
   Month view — reuse the array, do not write a second one. Jan 🌨️ Feb 💌 Mar 🍀 Apr 🌷 May 🌸
   Jun ☀️ Jul 🌻 Aug 🎒 Sep 🍂 Oct 🎃 Nov 🦃 Dec ❄️.
5. **`This Week` goes.** It is the only reason the first drop-down is not August.
6. Needs a new `.ev-lmth` CSS block. `.ev-mth-h` cannot be reused unchanged — CONF-16 keeps it for
   the grid.

### Conflict carried from §4.11 — reduced motion
The prototype ships six transitions and **no** `prefers-reduced-motion` guard; the build has 17.
**The build wins.** The caret's 90° rotation is the one new animation this whole list adds and it
**must go behind the existing guard**.

### Accept
- In List view: `document.querySelectorAll('#ev-list details.mon').length` equals the number of
  calendar months with events, and exactly one carries `open`.
- The first summary reads `🎒 August 2026 [3 events] ▶`; the rest are closed. Read the four
  summaries and check the pluralisation on a one-event month.
- `grep -n "EV_MEMO" repo/assets/js/app.js` shows one array, used by both views.
- `grep -rn "This Week" repo/assets/js/app.js` returns nothing in the list path.
- With `prefers-reduced-motion: reduce` emulated, open a drop-down: the caret does not rotate.
- `getComputedStyle` on a summary: `background` is `#EAE0D0`, `border-radius` is `11px`.

### Files
`repo/assets/js/app.js` — `evListHtml()`, `EV_MEMO` ·
`repo/assets/css/intranet.css` — a new `.ev-lmth` block

---

## CONF-12 · The view switch becomes a pill on a cream track
**Size 1 h · Lane SMALL · overnight: yes · CONFORMANCE-V6 item 12 · rank 4**
**Supersedes EV-9's view switch.**

### Why
`.ev-seg` is two squared buttons with no track, and the pressed one is **filled solid red with
white ink**. It reads as a destructive toggle. It is the second thing the eye lands on.

### Build
1. Port the prototype's `.seg`: a **`999px` pill on a `#EAE0D0` ground**, `padding:5px`, `gap:3px`.
2. The pressed button is a **white pill carrying the card shadow**, with charcoal ink.
3. The unpressed button is **transparent with muted ink** — no white ground, no line border.
4. Buttons are `91.7 × 44`, `padding:10px 24px`, 15px/700.

### Accept
- `getComputedStyle` on the track: `border-radius` `999px`, `background` `#EAE0D0`, `padding` `5px`.
- The pressed button computes a white background and a non-red colour; the unpressed one computes
  a transparent background.
- Screenshot beside the prototype at 1280. They are the same shape.
- Keyboard: arrow or tab reaches both buttons and `aria-pressed` still flips.

### Files
`repo/assets/css/intranet.css` — `.ev-seg`

---

## CONF-17 · Hide the weekends and let five columns fill the month
**Size 1.5 h · Lane CAREFUL · overnight: yes · CONFORMANCE-V6 item 17 · rank 5**
**Supersedes EV-3's seven-column grid.**

### Why
Seven columns spend **29% of the grid's width on two empty cream columns**, which squeezes every
block to 122px and wraps a three-word event name onto **three lines**. The prototype drops the
weekend columns whenever nothing falls on one, and its cell is 218.4px against the build's 144px.

### Build
1. Compute `hasWeekend` over the drawn month's items. When false, drop Saturday and Sunday **from
   the header and from every row**, and let five columns widen to fill.
2. At five columns the header reads **full weekday names** — `Monday Tuesday Wednesday Thursday
   Friday`, 15px/700 muted.
3. `Show Weekends` forces them back at any time.
4. Skip empty leading and trailing weeks entirely.
5. **No change to `.ev-blk` is needed.** The wrapped block names fix themselves once the cell is
   218px.

### Accept
- On a month with no weekend item: `document.querySelectorAll('.ev-grid thead th').length === 5`,
  the labels are the five full weekday names, and a cell measures **≥218px** wide.
- Press `Show Weekends`: seven columns return and the labels still read correctly.
- On a month that **does** have a weekend item: seven columns without pressing anything.
- Screenshot at 1280: no block name wraps past two lines.
- At 390 the grid still scrolls sideways inside its wrapper and the page does not.

### Files
`repo/assets/js/app.js` — `evGridHtml()`, called from `evMonthHtml()` ·
`repo/assets/css/intranet.css` — the grid header

---

## CONF-21 · The Details pop-up — and the build stops navigating away
**Size 4 h · Lane CAREFUL · overnight: yes · CONFORMANCE-V6 item 21 · rank 6**
**Supersedes EV-9's `#/events/<id>` navigation as the card's Details target.** The route itself is
**kept** as a deep link — it is what makes `Copy Link` worth having.

### Why
The event name links to a **separate full page**, and clicking a month block does the same. There
is no way back except the browser's back button, and the list's scroll position is lost. The
prototype opens a dialog.

### Build
1. A `<dialog id="dlg-ev">` — **660px**, `border-radius:16px`, `padding:0`, backdrop
   `rgba(57,55,55,.46)`, shadow `0 3px 8px rgba(57,55,55,.10), 0 18px 44px rgba(57,55,55,.11)`.
2. Contents, in order: a **99px head** with the event name at 26px/700, a muted 15.5px
   `Type · Team · Place` under it, and a 38px `✕` at the right · **the date at 25px in the
   ownership colour** (`Thursday 27 August`), then 17px/700 `10 AM to 12 PM` with a muted
   `· Central Time Zone` · the description at 16.5px · `Responsibilities` — a `.rolelab`,
   12.5px/800 uppercase muted, over a `<ul>` at 16px · `Recommended For` — the same label over a
   16px line · `Event Primary Contact` — the same label over a 42px initials avatar, the name at
   16px/700, `Role · email` at 14px muted, and an `Email` link at 14px/700 in red · a **69px
   footer**: `📅` · `Close` · `Sign Up`.
3. Open it from the card's `Details` button (CONF-7), from the rail's `Details` button, and from a
   month block.
4. **`Copy Link` moves into this footer** rather than being deleted (§5.1) — nothing else on the
   page gives a person a link to one event.
5. Keep the build's link to `#/person/` on the contact and add the prototype's `Email` link.

### Conflicts carried from §4
- **§4.8 — focus returns.** The prototype opens Details, Escape closes it, and
  `document.activeElement` is `<body>`. That fails decision 27. **The build returns focus to the
  control that opened the dialog.** The prototype does not win here.
- **§4.6.2 — the sentence under the control.** The prototype ends with
  *"Sign Up opens a Google Form in a new tab."* **Keep the fact, drop the loose sentence** — attach
  it to the Sign Up button as its accessible description. It is the only warning that the button
  leaves the site, and a warning tied to its control is not helper text.

### Accept
- Press `Details` on a card: a `<dialog>` opens, the page behind does not scroll, Tab is trapped
  inside it.
- Press Escape: it closes and `document.activeElement` is the `Details` button that opened it.
  Repeat from the rail button and from a month block.
- The date line's computed `color` equals the event's ownership hex, and the type size is 25px.
- The three `.rolelab` labels read `Responsibilities`, `Recommended For`, `Event Primary Contact`.
- `document.querySelectorAll('#dlg-ev p.help, #dlg-ev .helper').length === 0`, and the Sign Up
  button's `aria-describedby` resolves to text naming the Google Form and the new tab.
- The `#/events/<id>` route still loads directly when pasted into the address bar.
- Scroll halfway down the list, open and close the pop-up: the scroll position is unchanged.

### Files
`repo/assets/js/app.js` — a new renderer beside `eventCard()`; the month-block and rail handlers ·
`repo/assets/css/intranet.css` — a new `.ev-dlg` block

### The role pills — RULED, and this item is no longer blocked
**Addendum B: one `Roles needed` row inside this pop-up's `Details` section**, listing the open
roles. Not a block of its own, not a fourth `.rolelab` heading, not on the card. `CONFORMANCE-V6.md`
§4.5's proposed `Help Wanted` block is withdrawn and so is the "needs a ruling before item 21 is
built" note attached to it.

**It is the reversible call on purpose** — if one row reads badly it becomes a block later and
nothing is lost. Build the row.

Separately: **`Helpers Needed` is not a role pill and does not belong here.** It is a **highlight**
— see CONF-4.

---

## CONF-6 · Add to Calendar collapses to a 44px icon button
**Size 0.75 h · Lane SMALL · overnight: yes · CONFORMANCE-V6 item 6 · rank 7, one pass with 7 · 8 · 9**
**Supersedes EV-4's action row.**

### Why
`Add to Calendar` is **186.2 × 44** with an icon and a full label, and it is the widest thing in the
row. The prototype's is **44 × 34** holding a calendar glyph, `aria-label="Add to Calendar"`, at the
left of the row.

### Build
1. Collapse it to a square icon button at the **left** of the row.
2. Keep `aria-label="Add to Calendar"`. The visible label goes.

### Conflicts carried from §4
- **§4.2 — keep the height at 44.** The prototype's 34px fails the touch target. **Grow the box,
  never the ink**: a 44 × 44 button whose visible glyph is 20px reads as the prototype's button.
- **§4.3 — do not ship the emoji.** `📅` renders as a different picture on every platform, cannot
  be recoloured and cannot inherit the muted ink the rest of the row uses. **Use the existing
  `i-calendar` sprite at 20px inside the 44px button.** The month-name emoji in CONF-13 is a
  different case and stays: decorative, `aria-hidden`, and asked for by name.

### Accept
- `getBoundingClientRect()` on the button reads **44 × 44**.
- It is the **first** child of the action row.
- Its accessible name is `Add to Calendar` and it contains no emoji character —
  `grep -n "📅" repo/assets/js/app.js` returns nothing in the action-row path.
- Pressing it still produces the same calendar file as before.

### Files
`repo/assets/js/app.js` — the action-row paint in `eventCard()` ·
`repo/assets/css/intranet.css` — `.ev-cal`

---

## CONF-7 · Add the Details button; move Copy Link into the pop-up
**Size 1 h · Lane SMALL · overnight: yes · CONFORMANCE-V6 item 7 · rank 7**
**Supersedes EV-4's action row.** The pop-up it opens is CONF-21.

### Why
The prototype's row is `📅 · [status] · Sign Up · Details · Not Interested`. The build's is
`Add to Calendar · [status] · [Sign Up] · Copy Link · Not Interested`. **There is no Details
button, and Copy Link does not exist in the prototype at all.**

### Build
1. Add `Details` — `.btn.sec`, **97 × 42** — in Copy Link's slot, wired to CONF-21's dialog.
2. **Move Copy Link into the Details pop-up's footer** (§5.1). Do not delete it: nothing else on
   the page gives a person a link to one event.
3. Final order: calendar icon · status · Sign Up · Details · Not Interested.

### Accept
- The action row's children read in that order, left to right, at 1280.
- `document.querySelectorAll('.ev-actions [data-copylink]').length === 0` and the same control is
  present inside `#dlg-ev`'s footer.
- Press `Details`: CONF-21's dialog opens for that event and not another.
- Copy Link from the pop-up still puts a working `#/events/<id>` on the clipboard.

### Files
`repo/assets/js/app.js` — the action-row paint in `eventCard()`

---

## CONF-8 · Not Interested becomes a plain grey word
**Size 0.5 h · Lane SMALL · overnight: yes · CONFORMANCE-V6 item 8 · rank 7**
**Supersedes EV-4's action row.**

### Why
It is **173.2 × 44** with an icon, a 14.4px label and a 2px transparent border — the same visual
weight as `Add to Calendar` and `Copy Link`. The prototype's is **131 × 29.6**, 13px, no icon, no
border, no ground. It reads as a plain grey word at the end of the row.

### Build
1. Drop the icon and the border, take the type to **13.5px**, and let it look like text.
2. Ground stays transparent.

### Conflict carried from §4.2 — 44 beats the prototype's 29.6
**Keep a 44px hit area by padding, not by growing the ink.** `padding:7px 11px` inside a
`min-height:44px` inline-flex reads as the prototype's 30px word. The eye measures the ink; the
finger measures the box.

### Accept
- Computed `font-size` is **13.5px**; `border-width` is `0`; there is no `<svg>` inside it.
- `getBoundingClientRect().height` is **≥44**.
- Screenshot beside the prototype: it is the quietest thing in the row.

### Files
`repo/assets/css/intranet.css` — `.ev-nope`

---

## CONF-9 · Sign Up stops over-shouting
**Size 0.5 h · Lane SMALL · overnight: yes · CONFORMANCE-V6 item 9 · rank 7**
**Supersedes EV-4's action row.**

### Why
It is **139.8 × 46** with a 2px border, 16px/600 type and an external-link glyph. The prototype's is
**103.5 × 42**, 1px border, 15px/700, words only. It is the one emphasised control on the card
(decision 5) and at 140px against a 104px prototype it currently shouts over everything.

### Build
1. Match the prototype: `103.5 × 42`, `border:1px`, 15px/700.
2. Drop the `i-external` glyph. The warning that it leaves the site is carried by CONF-21's
   accessible description on the pop-up's Sign Up button.

### Accept
- `getBoundingClientRect()` reads about **104 × 42**; computed `border-width` is `1px`,
  `font-weight` `700`, `font-size` `15px`.
- No `<svg>` inside the button.
- It is still visibly the emphasised control in the row.

### Files
`repo/assets/css/intranet.css` — `.ev-signup`, `.ev-actions .btn-small`

---

## CONF-16 · The month bar — previous, next, and Today
**Size 1.5 h · Lane CAREFUL · overnight: yes · CONFORMANCE-V6 item 16 · rank 8**
**Supersedes nothing built — this is missing, not wrong.** EV-3 built the grid and the accordion
header and no navigation.

### Why
The only month control is the accordion header. To reach September you close August and open the
next `<details>` — and **a month with no events has no header at all, so it cannot be reached.**

### Build
1. Add `.ev-calbar` above the grid — `display:flex; align-items:center; gap:12px; margin:22px 0 14px`.
2. It holds `‹ August` (a small secondary button), an `<h3>` at **23px** reading `September 2026`,
   `October ›` (a small secondary button), and `Today` (a small ghost button) pushed right by
   `margin-left:auto`.
3. **The prototype hard-codes `‹ August` and `October ›` and does not follow the month being
   viewed. Build the labels from the month. Do not copy the strings.**
4. Keep the accordion. The bar and the accordion do different jobs — but **only one of them is the
   way you move between months**, and today neither is. Make the bar that one.

### Accept
- Open the month view, press `October ›` three times: the heading reads `January 2027` and the
  previous/next labels read `‹ December` and `February ›`.
- Navigate to a month with **no events**: the grid draws, empty, and the heading names it.
- Press `Today` from any month: the heading returns to the current month.
- Screenshot at 390: the bar does not overflow and `Today` is still reachable.

### Files
`repo/assets/js/app.js` — `evMonthHtml()` ·
`repo/assets/css/intranet.css` — a new `.ev-calbar` block

---

## CONF-23 · Editing becomes a pop-up
**Size 6 h · Lane CAREFUL · overnight: yes · CONFORMANCE-V6 item 23 · rank 9**
**Supersedes nothing built.** The inline edit panel on the events page is what EV-4 left behind.
**RULED (Addendum E): the pop-up shell is written ONCE, inside EV-10, and this item depends on it.**
See the Watch. Do not build two shells and do not book the hours twice.

### Why
The pencil expands a card **944 × 1694 inline on the events page**, pushing the list down. Fields
are stacked label-above-control in a 2–3 column grid. There is **no find-a-setting box**, **no ✨
sparkle**, the footer is `Save Changes · Cancel`, and above the form sits a sentence. Decisions 27,
28, 29, 30, 32 and 33 all land here and **none of them is built on this page.**

### Build
1. A `<dialog id="dlg-edit">` — **940px**, `border-radius:16px`, headed `Edit Event ✕`.
2. A **find-a-setting** box, `876 × 44`, placeholder *"Find a setting — time, photo, contact,
   repeats…"*, which **dims** every non-matching row and counts the hits. It never removes a row.
3. **Twenty field rows**, each `display:grid; grid-template-columns:168px 704px; gap:16px;
   padding:12px 0` — **label left at a fixed width, control on one line.** No stacking.
4. Footer: `Save Changes · Duplicate This Event · Hide · Cancel · ✨`, and a muted
   `Last edited by …` line.
5. Escape closes, the background is inert, **focus returns to the pencil** (§4.8).

### Conflict carried from §4.6.3 — delete the sentence
*"This page uses the Events form. Saved changes publish immediately."* is **build-only,
unapproved, and describes plumbing.** Delete it. Rule 6 governs.

### Accept
- Press the pencil: a `<dialog>` opens over the page; the list behind does not move and does not
  scroll.
- Escape closes it and `document.activeElement` is that pencil.
- Tab is trapped inside the dialog.
- Type `sign` in find-a-setting: the sign-up rows stay lit, the rest dim,
  `document.querySelectorAll('#dlg-edit .frow').length` is unchanged, and a hit count is shown.
- `document.querySelectorAll('#dlg-edit .frow').length === 20`, and `getComputedStyle` on one reads
  `grid-template-columns: 168px 704px`.
- The footer holds all five controls, and `Last edited by` renders a name or nothing — never
  `undefined`.
- `grep` the rendered page for *"This page uses the Events form"* — no match.
- A member sees no pencil: `document.querySelectorAll('[data-evedit]').length === 0`.

### Files
`repo/assets/js/app.js` — the `data-evedit` handler and the form renderer ·
`repo/assets/css/intranet.css` — `.f-row`

### Watch — one shell, 8 h, and the double count is gone
CONF-23 and **EV-10** describe the same surface: the dialog, the one-row-per-field grid, the
find-a-setting box and the footer. The old booking was 6 h + 5 h = **11 h for 8 h of work**.

**Ruled (Addendum E) and now booked once:**

| Row | Hours | What it buys |
|---|---|---|
| **CONF-23** | **6 h** | the shell itself and every prototype metric on it — 940px dialog, the 168px label column, twenty rows, find-a-setting, the five-control footer |
| **EV-10** | **2 h** | what only EV-10 owns on top of that shell — Withdraw→Hide, the hidden-events list, the repeats builder, and the `Details` section CONF-1 depends on |

**Physically the shell is written inside EV-10's build** and CONF-23's metrics are its acceptance.
**Build them in one sitting.** 6 + 2 = 8 h. Do not re-add the 11.

---

## CONF-11 · Not Interested is pinned at the foot of the page
**Size 1 h · Lane CAREFUL · overnight: yes · CONFORMANCE-V6 item 11 · rank 10**
**Supersedes EV-9's chip row placement.** Ruling §2's second half.

### Why
`Not Interested` is the seventh chip in the top row with a live count. It is **a way back, not a way
to browse**, and the prototype puts it below the list under a rule.

### Build
1. Render a foot group **after** `#ev-list`, matching the prototype's `#listfoot`: `margin:26px 0 0`,
   `padding-top:18px`, `border-top:1px solid #E6DDD0`, `aria-label="Older and hidden"`.
2. It holds `Not Interested` **only** — `Past Events` stays in the top row by ruling §2 (§4.1).
3. **Keep the live count on the chip.**

### Accept
- `document.querySelector('#listfoot')` exists and is a following sibling of `#ev-list`.
- It contains exactly one chip and its label is `Not Interested` with a count.
- `document.querySelectorAll('#ev-filters .ev-chip').length === 3` still holds after CONF-10.
- Hide an event, then press the foot chip: it appears in the list and the count moves by one.
- `getComputedStyle` on the foot group: `border-top-width` `1px`, `padding-top` `18px`.

### Files
`repo/assets/js/app.js` — `evChipsHtml()` and the list paint in `evPaint()`

---

## CONF-2 · A 10px gap between every card row adds 31px
**Size 0.25 h · Lane SMALL · overnight: yes · CONFORMANCE-V6 item 2 · rank 11, bundle with 3 and 5**
**Supersedes EV-4's card body spacing.**

### Why
`.ev-body` is a flex column with `gap:var(--s2)` — 10px between all six children. The prototype's
`.body` has no flex gap at all; each child carries its own margin.

### Build
1. `gap:0` on `.ev-body`.
2. Restore per-element margins to the prototype's.

### Accept
- With CONF-1 already landed, the member card measures **182px** at `gap:0` against **222px** at
  `gap:10px`. The prototype is 191px. Record all three.
- `getComputedStyle('.ev-body').gap` is `0px` or `normal`.
- No two card rows touch — read the screenshot, do not assume.

### Files
`repo/assets/css/intranet.css` — `.ev-body`

---

## CONF-3 · The place line stops competing with the name
**Size 0.5 h · Lane SMALL · overnight: yes · CONFORMANCE-V6 item 3 · rank 11**
**Supersedes EV-4's card.**

### Why
The place line is **16px charcoal `#393737` with an 18×18 map-pin**. The prototype's is **14px
muted `#57524F` with no icon**, sitting under the name as a quiet second line.

### Build
1. `.ev-where` to **14px** and `--muted`.
2. Drop `icon("i-pin")` from the paint.
3. **Bundle with CONF-5**, and with the card name's weight: the prototype's name is 19px/**700**
   Baloo, the build's is 19.2px/**600**. Weight only, no size change.

### Accept
- `getComputedStyle('.ev-where')` reads `font-size: 14px` and the muted colour token's hex.
- `document.querySelectorAll('.ev-where svg').length === 0`.
- The card name computes `font-weight: 700`.

### Files
`repo/assets/js/app.js` — `eventCard()` ·
`repo/assets/css/intranet.css` — `.ev-where`

---

## CONF-5 · The kicker dot is a rounded square, not a circle
**Size 0.25 h · Lane SMALL · overnight: yes · CONFORMANCE-V6 item 5 · rank 11**
**Supersedes EV-4's card.** Bundle with CONF-3.

### Why
`.ev-kind-dot` is **9 × 9 with `border-radius:99px`**. The prototype's `.kind i` is **8 × 8 with
`border-radius:3px`**.

### Build
`8px`, radius `3px`. The kicker itself goes inline, not block.

### Accept
- `getComputedStyle` on the dot: `width` `8px`, `height` `8px`, `border-radius` `3px`.
- The kicker sits on one line with its label at 1280 and at 390.

### Files
`repo/assets/css/intranet.css` — `.ev-kind-dot`

---

## CONF-20 · Layer chips read as a legend, not as checkboxes
**Size 1 h · Lane SMALL · overnight: yes · CONFORMANCE-V6 item 20 · rank 12**
**Supersedes EV-3's layer chips.**

### Why
Each layer chip carries a filled or empty **square** glyph, so six chips all read at the same
weight and `Whole Team Only` and `Show Weekends` look identical to `Events` and `Deadlines`. The
prototype makes them a legend.

### Build
1. An **11px colour dot** (`border-radius:3px`) in the layer's own hue, and a trailing tick when on.
2. When off: `opacity:.5` and no tick.
3. A pressed **layer** chip stays **white with a double charcoal outline** — deliberately different
   from a pressed **filter** chip, which inverts to charcoal. That is decision 9 in CSS:
   many-at-once, not one-of.
4. `Show Weekends` is separated by a 10px spacer and carries **no dot**.
5. **Keep `Whole Team Only`** (§5.9). Decision 10 asks for it; the prototype never built the control.
   This is the build being ahead, not adrift.

### Conflict carried from §4.7 — the tick must not enter the accessible name
The prototype uses `.chip.layer::after{content:"✓"}`, which a screen reader announces as
"Events ✓, pressed" — `aria-pressed` already carries the state. **Keep the tick as a picture, put it
in a `<span aria-hidden="true">`, and do not use the pseudo-element.**

### Accept
- Each layer chip's dot computes an 11px box with `border-radius: 3px` in that layer's hue.
- Turn a layer off: computed `opacity` is `0.5` and the tick is gone.
- A pressed layer chip computes a white background; a pressed filter chip computes charcoal.
- The chip's accessible name contains **no tick character** — read it from the accessibility tree,
  not from the DOM text.
- `Show Weekends` has no dot and is separated from the group.

### Files
`repo/assets/css/intranet.css` — `.ev-chip-layer` ·
`repo/assets/js/app.js` — `evChipsHtml()` for the `aria-hidden` span

---

## CONF-4 · The highlight becomes a filled badge
**Size 1 h · Lane SMALL · overnight: yes · CONFORMANCE-V6 item 4 · rank 13**
**Supersedes EV-4's highlight treatment.** Ruling §3 also makes **`Helpers Needed`** a highlight
rather than a role pill — it is not a Details row and it is not a pill.

### Why
`.ev-hl-t` is a **line of coloured text** — 14.4px/800 uppercase in the event's ownership colour, no
ground, no radius, 143 × 19. The prototype's `.hl-tag` is a **filled pill**, white ink, 11.5px/800
uppercase, `border-radius:999px`, 149 × 26, and the card's ring carries a 16px glow.

### Build
1. Make the tag a filled pill at the prototype's metrics: 149 × 26, 11.5px/800 uppercase, white ink,
   `border-radius:999px`.
2. Keep the card's 3px ring and add the prototype's 16px glow.
3. `Helpers Needed` renders through this system — steady, medium, with a word, up to three at once
   (decision 24). **Render it the way the prototype renders it and match that**, rather than
   inventing a "Help Wanted" block.

### Conflict carried from §4.4 — do NOT take the prototype's red
The prototype declares `--glow-rgb` once as `182,0,0` and never overrides it per card, so **the ring
and the pill are red on all seven teams** — its own August list shows a Craft Night wearing an
orange date block inside a red ring. Red is also Executive's colour (decision 19) and the Sign Up
button's. **Keep the build's team-coloured ring and fill the prototype's pill shape with the same
team colour.** He has flagged this collision twice.

### Accept
- On a highlighted Craft Night: the pill's computed `background` is the Craft Nights hex and its
  `color` computes white; `border-radius` is `999px`; the box is about 149 × 26.
- On a highlighted Executive event: the pill is Executive's hex, and it is not the same hex as the
  Sign Up button's if the two differ in the token file — record both.
- Measure the pill's white-on-colour contrast for **all seven** teams and report each number.
- An event with no highlight has no ring and no pill.

### Files
`repo/assets/css/intranet.css` — `.ev-hl`, `.ev-hl-t`, `.ev-card.ev-is-hl`

### This is exception 1e — ruled, not a judgement call
**Addendum C makes it the fifth named place where the prototype does not win.** Matching the
prototype literally would make every highlight red on all seven teams, which contradicts
colour-is-ownership and collides with Executive's red and the Sign Up button's. **The shape and the
weight come from the prototype; the colour follows the team.** Build it. Do not ask again.

---

## CONF-18 · The month legend
**Size 1 h · Lane CONTENT · overnight: yes · CONFORMANCE-V6 item 18 · rank 14**
**Supersedes nothing — this is missing.** EV-8 landed the seven colours; nothing tells a member
what any of them means.

### Why
A member opens the month, sees seven colours, and is told what none of them is.

### Build
1. Render `.legend` under the grid — `display:flex; gap:16px; flex-wrap:wrap; font-size:14.5px;
   color:--muted; margin-top:14px`.
2. **Eight items**, and each swatch is a **22 × 15px rounded rectangle with `inset 4px 0 0` in the
   accent** — a miniature of the **month block**, not of the card.
3. Order, exactly: Wellness & Support · Workshops · Craft Nights · Business · Executive ·
   Engagement · Everything else · `↻ = repeats weekly`.
4. **Take the prototype's order.** It is not the decisions file's order, and it omits nothing.

### Accept
- Eight legend items render, in that order, read left to right off the page.
- Each swatch measures 22 × 15 and its inset stripe computes 4px in that team's hex.
- The seven hexes match `EV_TEAMS` — `grep` the CSS token block and compare, do not eyeball.
- At 390 the legend wraps and does not overflow.

### Files
`repo/assets/js/app.js` — `evMonthHtml()` ·
`repo/assets/css/intranet.css` — a new `.ev-legend` block

---

## CONF-15 · The Next Three rail — three separate fixes
**Size 0.75 h · Lane SMALL · overnight: yes · CONFORMANCE-V6 item 15 · rank 15**
**Supersedes EV-9's rail.**

### Why
The rail abbreviates the weekday (`Thu 13 Aug` against `Thursday 27 Aug`), its `Details` button is
**2px solid red border with red ink**, and its `Sign Up` carries an external-link glyph.

### Build
1. **Full weekday** in the rail's first line, Baloo 2 at 20px, short month.
2. `Details` becomes white ground, charcoal ink, `1px solid #E6DDD0`. The red-outlined secondary is
   the repo's own button system, so **scope this override to `.ev-railgo`** — do not change the
   system.
3. Drop the external-link icon from the rail's `Sign Up`.
4. Everything else in the rail matches and is left alone: the 5px ownership left border, the radius,
   the padding, the 20px display face, the 16.5px/700 name.

### Accept
- The rail's first line reads a full weekday — read it off the page.
- `getComputedStyle` on `.ev-railgo`: `border-width` `1px`, `border-color` `#E6DDD0`, and the colour
  is not the brand red.
- No `<svg>` inside the rail's Sign Up button.
- `grep -n "btn-secondary" repo/assets/css/intranet.css` shows the system rule unchanged.
- The rail is still hidden under `Past Events` and under `Not Interested`.

### Files
`repo/assets/js/app.js` — the rail paint ·
`repo/assets/css/intranet.css` — `.ev-railgo`

---

## CONF-22 · The day pop-out grows to the prototype's size
**Size 1 h · Lane SMALL · overnight: yes · CONFORMANCE-V6 item 22 · rank 16**
**Supersedes EV-3's day pop-out.**

### Why
`.ev-day-box` is **520 × 398**, radius 14, overlay `rgba(57,55,55,.62)`, headed `Wed 19 Aug 2026`
with a `Close` button. The prototype's `#dlg-day` is **660 × 548**, radius 16, backdrop
`rgba(57,55,55,.46)`, headed **`Wednesday 2 September`** with a sub-line **`5 items on this day`**
and a `✕`.

### Build
1. 660px wide, `border-radius:16px`, backdrop `rgba(57,55,55,.46)`.
2. Heading is the **full weekday and no year**; add the count sub-line.
3. `✕` replaces the `Close` button.
4. **Leave `+N more` alone.** `.ev-plus` matches the prototype except that it is 44px tall against
   30px, and **that is the build being right** (§4.2).

### Accept
- `getBoundingClientRect()` on the dialog reads about **660** wide; computed `border-radius` `16px`;
  the backdrop computes `rgba(57, 55, 55, 0.46)`.
- The heading reads e.g. `Wednesday 2 September` with `5 items on this day` under it, and the count
  matches the number of rows drawn.
- Escape closes it and focus returns to the `+N more` that opened it (§4.8).
- `.ev-plus` still measures ≥44px tall.

### Watch
`+N more` and this pop-out **do not appear on either page with default data** — the build needs four
events seeded onto one date before a cell overflows. Seed them; do not conclude it is missing.

### Files
`repo/assets/css/intranet.css` — `.ev-day-box`, `.ev-day-ov`, `.ev-day-h` ·
`repo/assets/js/app.js` — `evOpenDay()`

---

## CONF-24 · The page introduction
**Size 0.25 h · Lane CONTENT · overnight: yes · CONFORMANCE-V6 item 24 · rank 17, one pass with 25 · 26 · 27**
**Supersedes EV-9's page copy.**

### Why
The build says *"What is coming up, what help each one needs, and where to sign up. Times are
Central."* — 640px wide, wrapping to two lines at 16px charcoal. **After CONF-1 the card no longer
shows what help each one needs**, so the sentence promises something the page has stopped doing.

### Build
Take the prototype's: *"Upcoming events and the Badger Supports calendar. Central Time Zone."* —
one line, 17px, muted.

### Accept
- The rendered string matches the prototype's byte for byte.
- It renders on **one line** at 1280 and computes 17px in the muted colour.

### Files
`repo/assets/js/app.js` — the events page header paint

---

## CONF-25 · The heading is 6.8px smaller than the prototype's
**Size 0.25 h · Lane SMALL · overnight: yes · CONFORMANCE-V6 item 25 · rank 17**

### Why
`<h1>` computes **31.2px/600** against the prototype's **38px/700**. That is over the 2px noise
floor and it is the first thing on the page.

### Build
38px/700 — **scoped to the events route.**

### Accept
- `getComputedStyle` on the events `<h1>`: `font-size: 38px`, `font-weight: 700`.
- Open two other pages and confirm their `<h1>` is **unchanged** — record both numbers.

### Files
`repo/assets/css/intranet.css` — `.section-head h1`, scoped to the events route

### Watch
**This is a sitewide token.** Scope it or leave it. Do not move the token for one page.

---

## CONF-26 · Times are upper-case and spaced
**Size 0.5 h · Lane CONTENT · overnight: yes · CONFORMANCE-V6 item 26 · rank 17**

### Why
The build writes `6:30pm` and `to 7:45pm`; the prototype writes `10 AM` and `to 12 PM`. Also
`11am`, `6pm` in the rail and `6:30pm` in the month block. On the card the `em` is the same 11px in
both, so **this is purely the string.**

### Build
1. One formatter, changed once — `evClock()` / `evTime()`. **Do not fix it at each call site.**
2. Applies to the card, the rail, the month block and CONF-21's pop-up.

### Conflict carried from §4.9 — three status strings, not five
The prototype's list shows five: `Sign-Ups Open`, `No Sign-Up Required`, `Sign-Ups Full`,
`Repeats weekly · No sign-up required`, `Not Visible to Members`. **Decision 2 allows three. Keep
the three.** `Not Visible to Members` is a director-only state and belongs on the
`Hidden from members` slider, which already says it. `Repeats weekly` is a fact about the event, not
its sign-up status — it belongs in the kicker or on the month block's `↻`, both of which exist.

### Accept
- `grep -rniE "[0-9](am|pm)" repo/assets/js/app.js` returns nothing outside the formatter.
- Read the card, the rail, the month block and the pop-up: every time reads `10 AM` / `to 12 PM`.
- The rendered list shows **only** the three allowed status strings — read all of them.

### Files
`repo/assets/js/app.js` — `evClock()`, `evTime()`

---

## CONF-27 · Type labels — pick one case and apply it once
**Size 0.5 h · Lane CONTENT · overnight: yes · CONFORMANCE-V6 item 27 · rank 17**

### Why
The build's kicker reads `Peer support group · Wellness & Support` where the prototype reads
`Training · Wellness & Support`; `Tabling · Engagement` against `Craft Night · Craft Nights`. **The
type labels themselves differ in case, event by event**, which is the real defect — not which case
wins.

### Build
1. Decide **one** case and apply it in `evTypeLabel()`.
2. **This is a draft recommendation, not a ruling:** title case matches the prototype and matches
   the seven team names, which are already title case. He has not ruled it. Label it as a draft in
   the step text if you ship it.

### Accept
- Every kicker on the page uses the same case — read all of them, do not sample.
- `grep -n "evTypeLabel" repo/assets/js/app.js` shows one function and one case transform.

### Files
`repo/assets/js/app.js` — `evTypeLabel()`

---

## CONF-14 · Past events become a drop-down too
**Size 0.5 h · Lane SMALL · overnight: yes · CONFORMANCE-V6 item 14 · rank 18 · after CONF-13**
**Supersedes EV-9's past grouping shape.** The grouping itself is right and stays.

### Why
Pressing `Past Events` gives `<h2 class="ev-group">2026–27</h2>` — the right grouping, the wrong
shape.

### Build
1. The same accordion as CONF-13, **without the emoji**, headed `2025–26 [3 events] ▶`.
2. Newest first. Upcoming sorts oldest first; past sorts the other way.
3. En dash in the academic year, as now.
4. **Write the past branch through CONF-13's helper.** If it needs its own, CONF-13 was written
   wrong.

### Accept
- Press `Past Events`: `document.querySelectorAll('#ev-list details.mon').length` is the number of
  academic years with past events, and none of the summaries contains an emoji.
- The first group is the **newest** academic year.
- The en dash survives — `grep` the rendered page for `2025–26` with the dash, not a hyphen.

### Files
`repo/assets/js/app.js` — `evListHtml()`

---

## CONF-30 · The admin strip — a decision, not a build
**Size 0.5 h to remove, 0.25 h to raise · Lane SMALL · overnight: NO — he rules it · CONFORMANCE-V6 item 30 · rank 19**

### Why
Three buttons sit under the filter row — `Add an event` · `Events settings` · `Admin dashboard` —
**40px tall, in nobody's ruling, and nowhere in the prototype.** Everything else on the page is
44px.

### Build
**Ask first.** Then one of two:
1. **Remove it** — the admin routes are still reachable from the admin dashboard.
2. **Keep it and raise it to 44px**, so the page has one target size.

### Accept
- Whichever he picks: `document.querySelectorAll('#ev-adminstrip button')` is either empty, or every
  entry measures ≥44px tall by `getBoundingClientRect()`.
- A member never sees the strip in either case — check the DOM, not the visibility.

### Files
`repo/assets/js/app.js` — the strip paint after `#ev-filters` ·
`repo/assets/css/intranet.css`

---

## CONF-19 · The weekend note — recommended NOT to ship
**Size 0.25 h if ruled in, otherwise 0 h · Lane CONTENT · overnight: NO — he rules it · CONFORMANCE-V6 item 19 · rank 20**

### Why
The prototype puts a sentence under the grid: *"Weekends are hidden. Nothing is scheduled on one
this month. Use **Show Weekends** to bring them back."*

### Conflict carried from §4.6.1 — decision 69 and rule 6
**No helper text unless it was shown to him and approved first.** The five-column header with a
`Show Weekends` chip beside it already says this. **This is the third dispatch to ask about this
sentence.** The standing recommendation is: do not ship it.

### Build
Nothing, unless he rules it in. If he does, one sentence under the grid, matching the prototype.

### Accept
- Default: `document.querySelectorAll('.ev-gridwrap p').length === 0` — no loose sentence under the
  grid.
- If ruled in: the string matches the prototype byte for byte and it disappears when weekends are
  shown.

### Files
`repo/assets/js/app.js` — `evMonthHtml()`

---

## CONF-29 · Three aria-labels are longer than the prototype's
**Size 0.25 h · Lane CONTENT · overnight: yes · CONFORMANCE-V6 item 29 · rank 20 · low value**

### Why
`How to look at events` against `View` · `Show on the calendar` against `Filter the calendar` ·
`Edit Event: Tuesday peer support group` against `Edit W&S Team Training Prep`. **Nothing here is
wrong** — the build's are longer and the third repeats the word "Event".

### Build
Shorten the three to the prototype's, and drop the repeated "Event" from the third.

### Accept
- Read the three accessible names off the accessibility tree and compare to the prototype's.
- The edit control's name still names the event it edits.

### Files
`repo/assets/js/app.js` — the three control paints

---

# PRIORITY 1b · THE EVENTS ITEMS NEVER BUILT — FOUR OF THE FIVE STAY HERE

**EV-10 · EV-11 · EV-13 · EV-14 remain. EV-12 has become WM-1 in Priority 2.** They are unchanged
from the 11 August rewrite except where a V6 ruling touches them, and each change is marked
**V6.**

---

## EV-10 · Editing: the pop-up, one row per field, find-a-setting, Hide
**Size 2 h on top of CONF-23's shell · Lane CAREFUL · overnight: yes · Decisions D27 D28 D29 D30
D31 D32**
**V6 — was 5 h. Corrected by Addendum E**: the shell is CONF-23's 6 h and is not booked twice. This
row is what only EV-10 owns on top of it. **The shell is physically written here.**

### Build
1. **The edit screen is a `<dialog>` opened with `showModal()`.** Escape closes, the background is
   inert, focus returns to the pencil that opened it.
2. **One row per field**: label left in a fixed 168px column, controls on one line, no stacking.
3. **A find-a-setting box above the form** dims every row that does not match.
4. **Withdraw is now Hide** — button, status, file column, settings, every string a person reads.
   **The stored value and the action name do NOT change.** See the ruling below.
5. **Hidden events are recoverable** from a list showing who hid each one and when.
6. **Repeats is a custom builder**: every N weeks · which days · an end date or a count · dates to
   skip.
7. **V6 — the pop-up now carries a `Details` section.** Ruling §3 moves four things off the card
   into the pop-up under `Details`: the role pills, the Responsibilities list, the who-for line and
   the contact panel. **This is a hard dependency for CONF-1**, which deletes them from the card.
   CONF-1 must not land until this section exists. **The role pills go in as one `Roles needed` row**
   (Addendum B) — not a block, not a heading of their own. `Helpers Needed` is **not** one of them —
   it is a highlight (CONF-4).

### Accept
- Escape closes and the pencil has focus.
- Tab is trapped inside the dialog; the page behind does not scroll.
- Type `sign` in find-a-setting: the sign-up rows stay lit, the rest dim, no rows are removed.
- **No string a person reads contains "withdraw"** — check the rendered page, not the source.
- Hide an event, open the hidden list, restore it, and it comes back with its fields intact.
- A rule of "every 2 weeks, Tue and Thu, until 12 Dec, skipping 26 Nov" produces the right dates
  across a Thanksgiving week.
- **V6** — open the pop-up on an event that has roles, duties, a who-for line and a contact: all
  four render under `Details`, and the card shows none of them.

### The ruling on Withdraw → Hide — made 11 August 2026, do not re-open at 3 a.m.
**"Withdraw" is not only a label. It is a stored value and a backend action name.**

| Kind | Where | Change it? |
|---|---|---|
| A string a person reads | `app.js`, 11 places | **Yes.** Every one |
| The stored status `"withdrawn"` | `netlify/actions/events.mjs` · `app.js`'s Mock | **No.** Renaming a stored enum needs a migration and breaks any client still running the old bundle |
| The action `adminWithdrawEvent` | `events.mjs`, and the tiered action list | **No.** It is one of the 62 tiered actions; renaming it breaks every caller for one word nobody sees |
| The CSV column value | the events file | **No**, for the same reason — and an old file must still import |

**So: the display layer maps `withdrawn` → `Hidden`, and nothing underneath moves.** If a later
session wants the stored value renamed too, that is a migration and its own item, not a rename.

### Files
`repo/assets/js/app.js` · `repo/assets/css/intranet.css` · `netlify/actions/events.mjs`

### Watch — V6
**The shell is written here, once, to CONF-23's prototype metrics** (Addendum E). CONF-23 books the
6 h for it; this row books the 2 h of behaviour on top. **8 h together, not 11.** WM-1 and PSG-2
both reuse the same shell — a second copy is the defect this repository has already paid for four
times. See CONF-23's Watch for the split.

---

## EV-11 · Bulk add — four routes, one preview
**Size 5 h · Lane CAREFUL · overnight: yes · Decisions D38 D39 D43**
No V6 ruling touches this item.

### Build
1. **Four routes into one preview**: upload a file · paste rows · repeat an existing event · add
   one event.
2. **Nothing is saved until Apply.** The preview shows add / change / skip per row with a reason.
3. **The one-event route takes a file or a pasted row and can only ever add** — it cannot change or
   remove anything.
4. **Applying saves a restore point first.**

### Accept
- Upload a file, look at the preview, close it: the database is untouched (row count diffed).
- Paste three rows where one is malformed: two show as add, one shows the named error, Apply adds
  two.
- The one-event route offered a file whose rows match existing ids: every row shows as an add with
  a new id, none as a change.
- Apply, then restore: the events table matches its pre-Apply state exactly.

### Files
`netlify/actions/events.mjs` · `netlify/lib/csv.mjs` · `repo/assets/js/app.js`

---

## EV-12 · Weekly meetings — **moved**
**V6 — this item is now `WM-1` in Priority 2, and its size is corrected from 4 h to 6 h.**

The 4 h estimate predated the ruling that weekly meetings are a **section on the Events page** with
their own record type, a recurrence expander, a month layer and an admin tile. Nothing is lost:
every one of D44 … D50 is carried into WM-1. **Do not build from this row.**

---

## EV-13 · The events Settings screen
**Size 3 h · Lane CAREFUL · overnight: yes · Decision D60**
No V6 ruling touches this item. **It is blocked on a count only he can read** — see the Watch.

### Build
Every choice in `EVENTS-DECISIONS-20260811.md` that is a preference rather than a rule, on one
screen: card size · highlight strength · watermark strength, size and greyscale · which month
layers default on · whether weekends hide · the per-team landmark map · the colour map.
**Super admins only.**

### Accept
- A director who is not a super admin cannot reach it, by menu or by URL.
- Changing card size to Comfortable and reloading keeps it.
- Every setting has a named default and a Reset that restores it.
- Resetting the colour map restores the seven colours in EV-8 exactly.

### Files
`repo/assets/js/app.js` · `netlify/functions/api.mjs` · `netlify/actions/events.mjs`

### Watch
The router already gates `tier === "super"`, so the **mechanism** needs nothing built. What is
unproven is **how many live accounts carry `super`** — only he can read that off the Permissions
pane. Ship this against a wrong assumption and either nobody reaches Settings or everybody does.

---

## EV-14 · The six extras
**Size 4 h total · Lane SMALL · overnight: yes**
Fold each into the item that touches the same file rather than making a session of them.

**V6 — three of the six fold targets have landed.** Their live targets are given below.

| Extra | Folds into |
|---|---|
| Scheduling-conflict warning — the words are **`Scheduling Conflict`**, nothing longer | EV-10 |
| A draft with a publish date | EV-10 |
| Saved locations, so a room is picked not typed | EV-10 |
| Search across events | ~~EV-9~~ **landed — fold into CONF-13**, which rewrites the list body |
| Interested / Not Interested chips | ~~EV-4~~ **landed — fold into CONF-11**, which owns the foot group and the count |
| Print the month | ~~EV-3~~ **landed — fold into CONF-16**, which adds the month bar this button belongs on |

**In search, the date circle is one line showing the month.** It rendered on two lines.

### Accept
- Each extra is accepted inside the item it folded into, and that item's Accept names it.
- The conflict warning's rendered string is exactly `Scheduling Conflict` — `grep` the page.
- In search results, the date circle renders on **one** line — look at it.

### Files
As the host item.

---

## OWED-5a · The `Deadlines` month layer belongs to nobody
**Size unknown until it is ruled · Lane CONTENT then CAREFUL · overnight: NO · owner: unassigned**
**Recorded 11 August 2026 by Addendum F. It is not being built by accident — it is unowned, and
this row exists so nobody assumes somebody else has it.**

### Why
The month view has four layers. `Events` has records. `Weekly Meetings` gets them from **WM-1**.
`Peer Support Groups` gets them from **PSG-1** and **PSG-2**. **`Deadlines` has no records, no
spec, no decision and, until now, no queue row** — it toggles on and adds nothing, which reads to a
member as a broken control.

### Build
**Nothing yet. It needs a ruling first, and the ruling is not a design question — it is "what is a
deadline on this site?"** Candidates nobody has chosen between: a training due date · a start-of-year
checklist date · a GSSF or funding submission date · a shift or sign-up cut-off · something authored
by hand per year. **Until that is answered there is nothing to estimate.**

The bounded interim, if he wants the control honest before the ruling: **hide the chip when the
layer has no source**, the way an empty section is hidden elsewhere on the site.

### Accept
- Whichever way it is ruled: turning the layer on either draws records, or the chip is not there.
- `grep -n "EV_LAYERS" repo/assets/js/app.js` — no layer renders a chip with no source behind it.

### Files
`repo/assets/js/app.js` — `EV_LAYERS`, `evMonthItems()`, `evChipsHtml()`

### Watch
`out/night/REPORT-G.md` owed item 5 named three empty layers. Two of them now have owners. **This is
the third and it is the one that would have been absorbed silently.**

---

# PRIORITY 2 · WEEKLY MEETINGS

One item. **Ruled 11 August 2026: Weekly Meetings is a section on the Events page** — not its own
destination, not admin-only. The full argument, the CSS port and the measured prototype references
are in `out/night/SPEC-WEEKLY-MEETINGS.md`, which is accepted. This row is the buildable shape of
it.

---

## WM-1 · Weekly meetings — a section on the Events page
**Size 6 h · Lane CAREFUL · overnight: yes · Decisions D44 D45 D46 D47 D48 D49 D50, and D9 D10 D18
D22 D27–D32 D57 D63 D64 D66 D67 D69 · Spec: `out/night/SPEC-WEEKLY-MEETINGS.md`**
**Replaces EV-12** and its 4 h estimate.

### Why
Ten standing team meetings exist, **nobody outside a team knows when they are or who chairs them**,
and the month view already carries a `Weekly Meetings` layer control with no data behind it. This
puts the ten on the Events page under their directorate's name, with contacts and an agenda folder,
and fills the layer.

### THE SCOPE RULING CHANGED AFTER THE SPEC WAS WRITTEN — read this before the spec
**His ruling: *"Weekly meetings are scoped to the Directorate, with the member's own weekly meeting
shown first."*** This is the sitewide **Yours first** pattern (11 Aug pattern 67).

**It is NOT the whole-team default the spec proposed.** The spec's Open Question 1 offered
(a) default to whole-team · (b) keep the prototype's scoping · (c) ignore Whole Team Only.
**The ruling answers it: scoped to the directorate.** Wherever the spec assumes whole-team, the
spec is stale and this row wins. Three places to fix as you read it:

1. **§1's record** — `scope` defaults to **`"team"`**, not `"whole"`. It is stored for consistency
   with `normaliseScope` and it does **not** drive the month layer — see build item 9 and
   Addendum D.
2. **§3's Programs paragraph is wrong now.** It says a Programs director gets **no first section**
   because `evTeamOfDirectorate()` deliberately does not map Programs. **Ruling §6 maps it:** a
   Programs director sees **both Craft Nights and Workshops as theirs**, so they get a first
   section holding both. Colour still follows the **event type** — orange Craft Night, blue
   Workshop — and the seven colours do not move.
3. **§4's month layer** — the ruling says the layer shows *"a person's own directorate's meeting
   first, then the rest."*

**Do not re-derive the old answer.** It is written down in three places in the spec and it is
superseded here.

### Build
1. **A weekly meeting is its own record type, not an event with a flag.** The argument is spec §1
   and it is accepted: no date, six of seven list chips meaningless, `contact` is one string where
   three are needed, and four shipped card features would each need a "not this one" branch. Stored
   under one kv key, `weeklies`, ids prefixed `wk`.
2. **It shares — a second copy of any of these is the defect this repo has already paid for four
   times:** `netlify/lib/evtime.mjs`, `evOwner()` / `EV_TEAMS`, the edit pop-up shell, the Hide
   mapping, `sanitizeHTML` and `plain`.
3. **Three actions:** `weeklies` (tier `user`), `adminSaveWeekly` (`admin`), `adminHideWeekly`
   (`admin`). **Any director**, not super-admin-only. **There is no delete action and none is to be
   added** — hidden, never deleted.
4. **Recurrence stored once with a rule, expanded by DATE** — a new `netlify/lib/evrepeat.mjs`.
   See The trap.
5. **The section** — a new `<section id="ev-weekly">` appended **after** `#ev-list` and **outside**
   it, painted once by its own `evPaintWeekly()`. Outside, because `#ev-list` is repainted on every
   chip press, and weekly meetings are governed by none of the chips.
6. **Yours first, then Everyone else.** The first heading is **the person's own directorate's
   name**, from `evTeamLabel()`. **No "Yours" chip** — D47 supersedes the prototype's `Yours`
   string and it is dropped. **No explanatory sentence anywhere in the section** (D69).
   `Everyone else` holds every other team's meetings **in full** — never collapsed, never
   truncated — grouped by weekday. Separation is the heading and a 1px rule. No chip, no dimming.
7. A person whose directorate maps to no team gets **no first section and no `Everyone else`
   heading** — one flat day-grouped list. **Programs is no longer an example of this** (ruling §6).
8. **The card** is the prototype's `.wk` — 6px left border in the ownership accent, a slot block
   with the day over the time, the team name, the contacts, the agenda row.
9. **The month layer** — `EV_LAYERS.weekly` already exists and the chip already renders. Push one
   item per expanded occurrence into `evMonthItems()`, guarded by the layer. Weekly blocks are
   **outlined, not tinted**, and never carry the sign-up mark. Click target is `data-evwk`, not
   `data-evgo`.
   **`Whole Team Only` does NOT filter this layer** (Addendum D). It governs events. Turning the
   Weekly Meetings layer on shows **your own directorate's meeting first, then everyone else's,
   regardless of the scope setting** — including while `Whole Team Only` is pressed. Do not run a
   weekly record through `evScopeIsWhole()`. Inside a shared day cell your own directorate's meeting
   sorts above the others; on a grid ordered by date that is the only place "first" can mean
   anything.
10. **The month count string must change.** It renders `{n} events` from `items.length`. With the
    weekly layer on, September counts ~45 occurrences and would say *"68 events"*. Add
    `{n} items` templates, selected when any non-event layer is on. **Write both singular and
    plural branches out in full** — a ternary inside the template call indexes as zero entries.
11. **Colour: add one branch to `evOwner()`. Do not add a table.** The seven hexes live in the CSS
    token block only. A second colour table in JS is the fifth time this repo would pay for one.
12. **Agenda links do not go in `repo/`.** Six Drive folder ids name every team's working folder
    and a folder id cannot be rotated. They live on the record in the database; `repo/` ships the
    field and an empty string. `gates/portready.mjs` already rejected this exact argument once for
    the workbook id. Empty renders **`No Agenda Folder Set`**.
13. **Inferred contacts must never present as confirmed.** They came from the Agenda Tracker and
    **Campus Relations has no chair recorded at all.** One boolean `contactsConfirmed`, one chip
    reading `From agenda tracker`, and **saving the contacts row is confirming**. This is a
    provenance label attached to the data, not a sentence under a control. Contacts are stored as
    **roster references**, capped at three; zero is legal and renders `No Primary Contact Set`.

### Accept
Each line is a command or a look.

- `grep -n "EV_COLS" netlify/actions/events.mjs` — the list is byte-identical to before this item.
- `grep -rn "weeklies" netlify/functions/api.mjs` — three actions registered, at the tiers above.
- `grep -rn "adminDeleteWeekly\|deleteWeekly" netlify/ repo/` — no output.
- `node ops/check.mjs` — the tier report total rises by exactly 3; the verdict line is otherwise
  unchanged.
- A rule of *every week, Monday, 10:30–11:45, 2026-09-02 to 2026-12-11* expands to **15
  occurrences**; every `startUtc` formatted back into `America/Chicago` reads **10:30**, on both
  sides of 1 November 2026. Ground truth is `Intl`, never a second copy of the same arithmetic.
- The same probe re-runs under `TZ=UTC`, `TZ=America/Chicago` and `TZ=Australia/Sydney` and the
  output is byte-identical.
- The server expander and the Mock's twin produce **identical date lists** for all ten seed records
  across a full academic year.
- `grep -n "86400000\|\* 7 \*\|addDays" netlify/lib/evrepeat.mjs` — no millisecond arithmetic on an
  instant anywhere.
- A rule carrying both `until` and `count` is refused, and the message names the recovery step.
- Sign in as a Wellness & Support director: the first heading reads **`Wellness & Support`**, the
  second reads **`Everyone else`**.
- **Sign in as a Programs director: a first section renders, holding both the Craft Nights and the
  Workshops meetings.** This is the ruling §6 check and it replaces the spec's "no first section"
  expectation.
- `grep` the rendered page for `Yours` — no match inside `#ev-weekly`.
- No `<p>` between the section summary and its first `<h2>`.
- Sign in as someone whose directorate maps to no team: no first section, **no `Everyone else`
  heading**, one flat day-grouped list, every meeting present.
- Campus Relations' card reads **`No Primary Contact Set`** and carries no chip.
- Every one of the ten cards shows either contacts or `No Primary Contact Set` — never blank.
- Press **Past Events**: the weekly section is still there, still under its own heading.
- Switch to Month: the weekly section is still there.
- Screenshot at **1280**, **768** and **390**. At 390 the day and the time are on separate lines,
  not `Mon10:30 AM`.
- `getComputedStyle` on the card: `border-left-width` is **6px** in the team's hex.
- Every pencil measures **≥44 × 44** by `getBoundingClientRect()`.
- With `prefers-reduced-motion: reduce`, the caret does not rotate and the pencil does not scale.
- Turn the **Weekly Meetings** layer on: blocks appear on the right weekdays, **outlined rather
  than tinted**, with no sign-up mark on any of them. Turn it off: they all go and the grid is
  otherwise identical — diff two screenshots.
- With the weekly layer on, the month summary reads **`{n} items`**, not `{n} events`.
- **Press `Whole Team Only`, then turn the Weekly Meetings layer on: every meeting still draws**,
  and your own directorate's sorts first inside a shared day cell. `Whole Team Only` filters events
  and nothing else (Addendum D).
- Click a weekly block: the **weekly** pop-up opens, not the event one.
- Sign in as a member: `document.querySelectorAll('[data-evwkedit]').length === 0`.
- As a director, press a pencil: a `<dialog>` opens, Escape closes it, focus is back on that pencil,
  and the page behind never scrolled. Tab is trapped inside.
- Type `agenda` in find-a-setting: the two agenda rows stay lit, the rest dim, no rows are removed.
- `grep` the rendered page for `withdraw`, case-insensitive — no match.
- Hide a meeting: it leaves the section **and** the month layer. Restore it: every field intact.
- On a fresh install all ten cards show the `From agenda tracker` chip except Campus Relations.
  Open one, save the contacts row, close: **the chip is gone from that card and only that card.**
- `grep -rniE "[a-z]+@wisc\.edu" repo/assets/js/app.js | grep -v "director@\|volunteer@\|demo@"` —
  no output.
- `grep -rn "drive.google.com/drive/folders" repo/` — **no output.** Same for
  `All-Team Meeting Agendas` and `Agenda Tracker`.
- `node ops/build_public.mjs && grep -rn "drive.google.com/drive/folders" public/` — no output.
- `node gates/portready.mjs` — no new disclosure finding.
- A human reads the Mock seed and finds **no real person's name**.
- `grep -n "#2C6E4E\|#57524F" repo/assets/js/app.js` returns nothing — the colour table did not
  fork.
- `node gates/verify_v8.mjs`, `gates/spacing.mjs`, `gates/rules.mjs`, `gates/placeholders.mjs` and
  `gates/coverage.mjs` all diffed against the pristine listing.

### Files
```
netlify/lib/evrepeat.mjs          NEW — expandWeekly(), imports evInstant from evtime.mjs
netlify/actions/events.mjs        the three weekly routes, cleanWeekly, readWeeklies/writeWeeklies
netlify/functions/api.mjs         register the three actions in ROUTES
netlify/lib/evtime.mjs            READ ONLY — import from it, do not edit it
netlify/lib/evmark.mjs            READ ONLY — normaliseScope, reused for the weekly record
repo/assets/js/app.js             the section, the card, the pop-up, the month block, the one-line
                                  evOwner branch, the Mock twin + seed, the Mock grants list,
                                  the admin tile
repo/assets/css/intranet.css      the .ev-wk* block, the weekly month block, reduced-motion
ops/_probe_evrepeat.mjs           NEW — the DST and twin-expander probe
gates/coverage-baseline.json      raised only if gates/coverage.mjs says to
```
**Do not touch:** `EV_COLS`, `EV_COLS_M`, `netlify/lib/evtime.mjs`, or the events CSV format.

### The trap — expand by DATE, never by adding a week of milliseconds
Ten meetings across an academic year is roughly **450 occurrences, about 200 of them on the far
side of 1 November**. Get this wrong and every one of those is an hour out — **and the failure is
invisible on the page**, because the card formats the authored `10:30` string and keeps saying
`10:30` while the calendar file somebody downloads says `9:30` and they arrive an hour early to an
empty room.

| Wrong | Right |
|---|---|
| `next = prev.startUtc + 7*86400000` | `date = nextCalendarDate(...)`, then `startUtc = evInstant(date, rec.start)` |
| one offset computed for the rule | one instant resolved **per occurrence**, from that occurrence's own date |
| `new Date(y, m, d)` | `Date.UTC(y, m-1, d)` and `getUTCDay()` |

**It has three heads:** the Mock is a second expander and a rule the server has and the Mock does
not is a rule **no browser check can see** · the month count says "events" and will report 68 for
22 · and adding a colour entry in JS forks the table.

### Dependency
**The pop-up shell must exist first** — the dialog, the one-row-per-field grid, the find-a-setting
box and the Withdraw→Hide display mapping. **That shell is written once, in EV-10, to CONF-23's
metrics** (Addendum E). WM-1 reuses it. If it has not shipped, **add 2 h and build it here to those
same metrics** — and then EV-10 and CONF-23 reuse *this* one rather than writing a second.

### Still open — do not guess, and do not let an implementer decide
1. **Does the section also show under Month?** The month layer already draws the same ten meetings,
   so with the layer on they appear twice on one screen. The spec's default is: visible under both.
   `EVENTS-DECISIONS-V6-20260811.md` §9 leaves this open. **Ship the spec's default and say so.**
2. **What colour is a Programs weekly meeting?** Ruling §6 says colour follows the **event type** —
   but a standing meeting has no event type. The record carries an explicit `team`, so whoever
   authors the Programs meeting picks Craft Nights or Workshops. That is a mechanism, not a ruling.
3. **The contacts are inferred and he has to correct them.** 15 minutes of his time, listed in
   `WAITING-ON-PEOPLE.md`. Ship them, and give him the screen where he fixes them in one sitting.

**Closed by Addendum D — do not re-open.** Scoping every meeting to its directorate would have made
the layer draw nothing under the month's opening view. **`Whole Team Only` governs events only.**
Build item 9 carries it.

---

# PRIORITY 3 · PEER SUPPORT GROUPS

Five items. **The correction of 11 August stands: there is no lead peer facilitator across all
five groups.** Above the group leads sits the W&S team and nobody else. A line in a meeting record
is a fact about that meeting, not an org chart.

---

## PSG-1 · Derive the groups from the roster
**Size 4 h · Lane CAREFUL · overnight: yes · Decision D55**

### Why
The group information exists on the roster already, in `psgSlot` and `peerFacilitator`. Typing it
a second time is how the two copies come to disagree.

### Build
1. A group is a **`psgSlot`** value (`"M 5:00"`, `"W 6:30"` …). Its members are everyone with that
   slot and `peerFacilitator = Yes`.
2. **The lead is deduced**: among the facilitators in a slot, the highest role level. Exactly one
   ⇒ that person. Ties or none ⇒ the field reads **`Set this`** and nothing is guessed.
3. **The Wellness & Support Contact is deduced the same way**: the one W&S team member attached to
   the slot who is not a facilitator. Ambiguous ⇒ `Set this`.
4. A manual override on either field wins over the derivation and says it is an override.

### Accept
- Add a facilitator to the roster with slot `M 5:00`: they appear in that group with no other edit.
- Two people tie on role level: the lead reads `Set this`, and no name is invented.
- Set an override, then change the roster so the derivation would pick someone else: the override
  holds and is marked as one.
- Clear the override: the derivation returns.
- Grep proves group membership is computed, never stored as a second list.

### Files
`repo/assets/js/app.js` · `netlify/actions/` (roster) · `netlify/functions/api.mjs`

---

## PSG-2 · The popup on the Events page
**Size 3 h · Lane CAREFUL · overnight: yes · Decisions D51 D52 D54**

### Build
1. Opens from a Peer Support Group block on the events page.
2. **The lead is a bordered panel of its own**, not a line in a list.
3. Then the **Wellness & Support Contact**, then every facilitator with their contact details.
4. Same dialog mechanics as EV-10 — Escape, inert background, focus returns.

### Accept
- The lead panel is visually distinct at 390px, not just at 1280.
- Every facilitator's email is a working `mailto:` and matches the roster.
- Escape closes; focus returns to the block that opened it.
- A group with no lead shows `Set this` in the panel and does not collapse the layout.

### Files
`repo/assets/js/app.js` · `repo/assets/css/intranet.css`

---

## PSG-3 · The read-only viewer in Wellness & Support
**Size 2 h · Lane SMALL · overnight: yes · Decision D51**

### Build
The same component, in the W&S area, **read-only**. No pencil, no sliders, no admin route from it.

### Accept
- A W&S director sees the viewer and no edit control on it.
- Grep proves it renders the same function as PSG-2 with an editable flag off, not a copy.
- A super admin sees the same read-only viewer here; editing lives in PSG-4 only.

### Files
`repo/assets/js/app.js`

---

## PSG-4 · The admin screen
**Size 3 h · Lane CAREFUL · overnight: yes · Decisions D51 D57**

### Build
1. A tile in the events admin group, per EV-2.
2. Per group: override the lead · override the W&S contact · edit the meeting time and place · hide
   a group · a note field.
3. **One row per field** and the round pencil, per the sitewide patterns.
4. **Hidden, never deleted.**

### Accept
- Hide a group: it disappears from the popup and the viewer, and is restorable from the same screen.
- An override set here shows as an override in PSG-1's derivation.
- Every field is reachable from the find-a-setting box.

### Files
`repo/assets/js/app.js` · `netlify/actions/` · `netlify/migrations/`

---

## PSG-5 · The Peer Support Group Wizard
**Size half a day · Lane SMALL · overnight: yes · Decision D37**

The ✨ sparkle on PSG-4, per the wizard rules in WIZ-1. Steps: pick the group · lead · W&S
contact · time and place · note · review.

### Accept
As WIZ-1's acceptance, applied to this form. Every field PSG-4 has appears in it.

### Files
`repo/assets/js/app.js`

---

# PRIORITY 4 · THE WIZARDS

**Start of Year first — it has a deadline.** Then Settings, then the rest.

---

## WIZ-1 · The wizard component, and the Event Wizard
**Size 1 d · Lane CAREFUL · overnight: yes · Decisions D33 D34 D35 D36**

### Why
The full form is right for someone who knows it and wrong for someone who does not. He asked for a
walk-through as a **second** way in, never the default.

### Build
1. **A ✨ sparkle with a faint purple outline, in the bottom toolbar.** Never the default, never
   the only route, never a long labelled button.
2. **Ten steps for an event.** Every field the full form has appears in the wizard. A field added
   to the form later and not to the wizard is a defect.
3. **It refuses to move on when something is wrong and says why, on that step**, against the field.
4. **The same error messages appear in the full form**, against the same field, and Save is refused
   the same way. One validator, two surfaces.
5. Error wording follows the copy rules: failed action, then the recovery step. `Unable to
   Continue. Write the date as 2026-10-20.`
6. **No helper text.** The step's question is the instruction.

### Accept
- The sparkle is in the bottom toolbar on every screen that has a wizard, and nowhere else.
- Leaving a required field empty and pressing Continue: it does not advance, and the message names
  the field and the fix.
- The same empty field in the full form produces **the identical string** — diff them.
- Ten steps; a field-by-field diff against the full form comes back empty.
- Finishing the wizard and finishing the form produce the same stored row for the same input.
- Keyboard only, start to finish.

### Files
`repo/assets/js/app.js` · `repo/assets/css/intranet.css`

---

## WIZ-2 · Start of Year Wizard
**Size 1 d · Lane CAREFUL · overnight: yes · his instruction, "the start of the year, there should
also be a wizard" · HAS A DEADLINE**

### Why
The academic year turns over and a pile of one-a-year jobs come due at once. This is the one wizard
with a date attached.

### Build
Steps, each skippable and each reporting what it changed:
1. Roll the academic year over; archive last year's events to Past.
2. Roster: who has left, who has joined, who changed role.
3. Peer Support Group slots for the new year.
4. Weekly meeting times and agenda links.
5. Training requirements and due dates.
6. Area cards and announcements that name a year.
7. A review page listing every change before anything is written.

### Accept
- Nothing is written until the review page is confirmed.
- A restore point is saved before the write.
- Skipping a step leaves that area untouched — diff the tables.
- Running it twice does not duplicate anything.
- The review page lists every change, with a count that matches what actually lands.

### Files
`repo/assets/js/app.js` · `netlify/actions/` · `netlify/functions/api.mjs`

---

## WIZ-3 · Bulk Add Wizard
**Size half a day · Lane SMALL · overnight: yes · Decision D34**

Five steps over EV-11's four routes. **It is called the Bulk Add Wizard** — the word wizard is
used, per his instruction.

### Accept
- Five steps; the fourth route (add one event) is reachable from it.
- The preview is EV-11's preview, not a second one — grep proves one implementation.
- Nothing saved until Apply, same as EV-11.

### Files
`repo/assets/js/app.js`

---

## WIZ-4 · Settings Wizard
**Size half a day · Lane SMALL · overnight: yes**

The ✨ on EV-13's Settings screen. Every choice on it, in steps, with the same defaults and the
same Reset.

### Accept
- Every setting EV-13 has appears in the wizard — field-by-field diff empty.
- Reset from inside the wizard restores the same values as Reset on the screen.

### Files
`repo/assets/js/app.js`

---

## ADM-COPY-14AUG · What the 14 August copy batch changed inside Admin — **read before building an admin pane**

**Why.** The admin rebuild is a port of screens that were edited the day before the port starts.
Six panes lost helper paragraphs and one lost a scope line. A port that carries the old wording
forward reintroduces every one of them, and a port that carries the old MARKUP forward
reintroduces two broken sentences that were never valid. This item is the inventory, not a build.

**What is now true, pane by pane** *(live from `41b2218` + the 14 Aug batch; nothing here changed a
route, a tier, a permission, an action name or a data shape)*

| Pane | What came off | What is deliberately still there |
|---|---|---|
| `resources` | the three-sentence CSV paragraph — download-edit-upload, the id-column fragment and the ID sentence | the CSV download, the file picker, the preview and the confirm step. **The ID behaviour is unchanged and is carried by the review, not by prose** |
| `tidy` | *"Review and standardize graduation terms, phone numbers and payroll slots…"* | the **Review Roster Format** button and the whole dry-run screen. The sentence went because the IMPORT now does that work itself — see below |
| `signin` | the refused-attempts counter sentence | the Mark as Read control, and the sign-in list. **`"The 100 most recent sign-ins are retained."` IS STILL THERE AND IS FALSE** — nothing deletes a row; the 100 is a display limit. Fix it in the batch that touches this pane |
| `links` | *"A URL lives here and nowhere else…"* — which was **two strings badly joined**, ending mid-sentence at *"Each row lists the "* | the registry, the ids, and every page that points at one. Architecture untouched |
| `contacts` | *"Each row represents one need…"* — **also a broken join**, reading *"when multiple title, directorate and role level;"* | the matching behaviour, unchanged and untouched |
| `backup` | the second sentence of the files note, which pointed at a moved events file | **Restore Points, ALL OF IT.** Ruled 14 Aug: it works, it is being renamed and given a wizard, and two planned features write a point first |
| every pane head | the super-admin scope line, and its empty `<p>` with it | the director scope lines, both of them, and `isSuper()` itself |

**The two broken strings are the finding worth carrying.** Both were a `'…literal…'` concatenated
with an `edb()` whose text was a *different* sentence, so the visible paragraph ended mid-clause and
the copy index held a key whose words were never on screen in that order. **When porting a pane,
read the rendered sentence, not the source line** — the source looked plausible in both cases.

**And one behaviour did change, in both halves.** The roster import's stored-value tidy was DEAD:
it skipped every key the file carried and then required the key to be in an object that only ever
held the keys the file carried. His 1 August instruction — *"the tidy the roster should be automatic
from the CSV"* — was only half-built. It now reads the STORED profile, so a graduation term, phone
number or payroll slot left untidy by an earlier upload is proposed for correction on the next
import, old beside new, with a tick box. `ops/p9_importtidy.mjs` is the evidence and both halves are
mutation-tested. **A wizard over the roster import must not re-implement this; it already happens.**

**Accept**
- A ported pane carries none of the strings in the middle column. `node ops/_probe_batch14.mjs`
  still passes after the port.
- No ported pane reintroduces a `'literal' + edb(...)` join whose two halves are different sentences.
- Restore Points is present and working in the ported Admin.

---

## WIZ-5 · Roster Import · Area Card · Training Assignment wizards
**Size 2 d total · Lane CAREFUL · overnight: yes · Decision D37**

Three more sparkles, same component, same rules. Build after the area cards land (SITE-1).

### Accept
Per wizard: every field the form has; identical error strings on both surfaces; keyboard only.

### Files
`repo/assets/js/app.js`

---

# PRIORITY 5 · DEFECTS THAT REACH A MEMBER

Confirmed against the code on 11 August 2026, not carried forward from a document.

---

## DEF-A607 · The training row with no button
**Size 1 h · Lane CAREFUL · overnight: yes · CONFIRMED IN THE CODE 11 Aug 2026**

### Why
A training requirement with no module and no link renders its title, its state and its due date,
and then **no buttons at all**. The empty box beside it is in fact a working button, but nothing on
the row says so, so a member reads the row as broken and stops. `grep -c 'hasModule *|| *outLink'`
returns 1 — the gate is still there.

Two lines in `reqRow()` cause it:

```js
(hasModule || outLink ? '<div class="item-acts">' + … : "")   // neither ⇒ no action row at all
(selfTick && r.url && !brief ? '<button …>Confirm as Read</button>' : "")   // gated on a link
```

### Build
1. **Drop `&& r.url` from the Confirm test.** A self-reported requirement is self-reported whether
   or not it carries a link. `selfTick` already says so.
2. **Draw the action row whenever the box is tickable** — change the test from *is there a page or
   a link* to *is there anything a person can do here*.
3. **Give the empty box a solid outline.** A dashed grey square reads as decoration.
4. **Say `Confirm as Done`, not `Confirm as Read`.** There is nothing to read.

### Accept
- Assign yourself a requirement with a title and a due date and nothing in the module or link
  field. The row shows a Confirm button.
- A requirement with a module still shows Start and no Confirm.
- A requirement with a link still shows Open and Confirm.
- Confirming marks it done and the state chip changes without a reload.
- Nothing else on the training page moves — diff the rendered page against `~/bsi-pristine`.

### Files
`repo/assets/js/app.js` (`reqRow()`)

---

## DEF-1 · The router does not refuse an untiered action
**Size 1 h · Lane CAREFUL · overnight: yes · from Q17 · A156 and RUN.md**

An action arriving with a tier the router does not know is not refused. It should be, by default,
with the action named in the log.

### Accept
- A request with `tier: "nonsense"` returns a refusal, not a result.
- A request with no tier at all returns a refusal.
- Every one of the 62 real actions still works — walk them.
- The refusal names the action in the server log and says nothing useful to the caller.

### Files
`netlify/functions/api.mjs`

---

## DEF-2 · Three gate defects found by the audit
**Size 2 h total · Lane CAREFUL · overnight: yes**

| # | What | Evidence |
|---|---|---|
| a | `gates/coverage.mjs` opens fifty over its baseline | re-baseline off 101 |
| b | `cal_spacing` is 2 of 3 while every document claims 3 of 3 | the gate's own stdout |
| c | `cal_editable` reported 5 of 5 and was actually 2 of 5 | the gate's own stdout |

**These are gates that lie, which is worse than gates that fail.** Fix the reporting first, then
the underlying check. **No new gate.**

### Accept
- Each gate's stdout states the real count and the real total.
- Mutation-test each one separately: break one thing, and the gate goes red **under a name that
  says what broke**.
- `node ops/check.mjs` verdict line is honest afterwards even where it is worse.

### Files
`gates/coverage.mjs` · `gates/cal_spacing.mjs` · `gates/cal_editable.mjs`

---

## DO NOT RE-OPEN — seven defects that read OPEN and are closed
**The most important finding of this rebuild, 11 August 2026.**

`DEFECTS.md` is written in five dated strata. **Every later stratum closes an earlier row by adding
a new paragraph or table underneath it — never by editing the row it closes.** So seven rows still
say **OPEN** in their own table while a section further down closes them. The file even diagnoses
the cost itself: of N-2 it says *"The row above was stale for a day and was re-investigated
twice."*

**A queue rewrite that reads that file top-down re-opens seven closed defects.** This one did, on
the first pass, and these four items were written and then withdrawn.

| Row | Reads | Actually |
|---|---|---|
| **N-2** · nobody can see who signed the AI policy | OPEN | **CLOSED 9 Aug** by LEGAL-B. `adminNoticeStatus`/`adminNoticeCsv` are `docId`-scoped; `content.mjs` says so in its own header. Proved empirically — `ai-use` returns `4ffd72fa408f…`, `legal` returns `a432edc6ea41…` |
| **N-11** · the sanitiser drops every attribute | OPEN | **CLOSED 9 Aug**, same dispatch that armed it. `sanitize.mjs` carries `ALLOWED_CLASSES = new Set(["ai-sub"])` through `safeClass()`; the Mock mirrors it. The complete class set across `ai-policy.json` and `legal.json` is exactly `{ai-sub}` — the allowlist is **complete, not merely present** |
| **N-13** · the Mock skips the image size check | OPEN | **CLOSED** by dispatch IMAGES. Verified here: `IMG_MAX_CHARS` appears 11× in `app.js` and is passed as the crop budget. The stale constant was the real half — the server was raised 45,000 → 260,000 and the Mock's copy never was |
| **N-14** · the privacy notice is silent about Instagram and Meta | OPEN | **CLOSED 9 Aug.** Notice v2.0 was adopted — **he pressed `adminAdoptShippedNotice` himself.** §3 "Instagram and Other Third-Party Technology" is live and members have been re-prompted |
| **N-8** · "Read the policy" over an external link | OPEN | **CLOSED by his ruling, 10 Aug — keep it.** It reads correctly on the compliance track, where most of the links are. **Not a defect. A decision. Do not re-raise** |
| **D-A** · the two sign-in paths have drifted | OPEN | **CLOSED.** Stated eleven lines below the row that reports it |
| **N-6** · a real name in `repo/modules/compliance.json` | OPEN | **CLOSED 10 Aug — he ruled: leave both names.** It is an attribution, not training content. **A second real name, `Val Donovan`, sits in the same block.** This is a **knowing, recorded exception to site rule 5** — he has seen it written down. Do not "fix" it |

**The standing rule that follows:** before opening any row in `DEFECTS.md`, **read to the end of
the file** for a later stratum that closes it, then check the code. Two of these seven were
re-investigated twice before anyone noticed.

---

## DEF-6 · Nothing inspects image content — and the photograph card puts photos on a path into `repo/`
**Size 3 h · Lane CAREFUL · overnight: yes · from `DEFECTS.md` N-17 · BLOCKS EV-7 GOING LIVE**

`tools/precommit_check.py` refuses `@wisc.edu` addresses, password-like columns and stray
CSV/XLSX under `repo/`. **It has zero image references.** The publish leak audit scans
`js|css|html|json|txt|md` for content and checks image files against an extension allowlist only.

**So a photograph of a real person committed into `repo/assets/img/` passes both checks silently**
— against site rule 5, in the folder that becomes a public GitHub repo.

Mitigated today by unpacking override images into `repo/assets/img/overrides/` so a human can look
before committing. **EV-7 makes photographs a routine part of an event, so the mitigation stops
being enough.**

### Build
1. The pre-commit check refuses any new file under `repo/assets/img/overrides/` unless it is on an
   explicit reviewed list.
2. A one-screen review pass: every unreviewed image, side by side, approve or reject.
3. **Ship this before EV-7 reaches `main`**, not before EV-7 is built.

### Accept
- Drop an unreviewed image into the overrides folder and commit: the check refuses it and names it.
- Approve it, commit again: it passes.
- An image already in the repo before this shipped is not retroactively blocked, but is listed as
  unreviewed.

### Files
`tools/precommit_check.py` · `ops/` (the review screen)

---

## DEF-7 · The two "already signed in" paths have drifted, for the second time
**Size 1 h · Lane CAREFUL · overnight: yes · from `DEFECTS.md` D-A**

`afterSignedIn()` calls `loadSheetUrl()`; the sign-in form's own submit handler does not. **An
admin who signs in with a password gets no workbook button; the same admin returning on a
remembered device gets one.**

`app.js` already carries a comment above `afterSignInPaint()` saying there used to be two copies of
"what happens once somebody is in" and that they had drifted once. **This is the second time, in
the same pair of functions.** Fix it by having one path, not by adding the missing call.

### Accept
- Sign in fresh with a password: the workbook button is there.
- Sign in on a remembered device: identical screen — diff the rendered DOM.
- Grep proves there is one function that runs after sign-in, not two.

### Files
`repo/assets/js/app.js` — `afterSignedIn()`, `renderSignin()`'s `f-signin` handler

---

## DEF-8 · Seven small named defects
**Size 4 h total · Lane SMALL · overnight: yes · fold into whichever session touches the file**

| # | What | File |
|---|---|---|
| D-B | `overrides` is fetched twice on a restored session — two answers that can differ if a save lands between them | `editor.js` `ready()` · `app.js` `loadOverrides()` |
| N-20 | The offline draft path does not persist `state.imagesRemoved`, so a crash-recovery after an image removal will not replay it | `repo/assets/js/editor.js` |
| N-21 | `tools/sdd_check.py` reports "tier1 not green" for a green run — its regex misses `check.mjs`'s real all-clear sentence. **Fix the checker, never the verdict line** | `tools/sdd_check.py` |
| N-19 | `gates/cal_integrity.mjs` case 4 SKIPs because its break-pattern targets `IMG_MAX_CHARS = 45000`, now 260000. An honest skip, but a calibration that skips is not calibrating | `gates/cal_integrity.mjs` |
| N-7 | `ops/cal_publish.mjs` ENOENT — asset versioning moved shipped JS under `public/assets/v/<hash>/js/` and the runner still looks in the old place | `ops/cal_publish.mjs` |
| N-9 | `ops/_probe_termsrevert.mjs` loads the 7.1 MB folded preview several times over `file://`. It passes, but a short timeout will read as a failure | `ops/_probe_termsrevert.mjs` |
| N-10 | `saveProgress` is built and was never wired up. **The other seven actions `parity.mjs` calls orphans are correctly unreachable and must not be "fixed"** | `netlify/actions/content.mjs` |

---

## DEF-9 · `gates/placeholders.mjs` does not enforce the rule it is named after
**Size 2 h · Lane CAREFUL · overnight: yes · from `DEFECTS.md` N-5**

It compares `{token}` parity across `edf()`/`fmt()`. **No gate anywhere enforces the
no-placeholder rule.** That is why "coming soon" and three "In progress." tiles survived on the
site until somebody found them by reading.

**This is the one place Rule 5 bends** — the gate exists and does the wrong job, so making it do
its job retires nothing and adds nothing.

### Accept
- Add `coming soon` to a tile: the gate goes red and names the tile.
- The token-parity check it does today still runs and still reports separately.
- Run it against the current tree and record what it finds. **If it finds something, that is a
  member-facing defect, not a gate failure.**

### Files
`gates/placeholders.mjs`

---

## DEF-10 · Two named divergences between the preview and the live site
**Size — record only, do not "fix" · Lane CAREFUL · overnight: yes**

**These are deliberate. They are here so a future session does not rediscover them and repair
them into a regression.**

| # | What |
|---|---|
| N-18 | The Mock's `allDefs()` includes every shipped built-in, so `compliance` resolves as assigned to everyone in the preview. The server returns nothing until a director creates a `training_plan` row. **The preview shows more assigned training than the live site does, and always has** |
| N-3 | Three notice probes were **already failing before the run that found them**, on C5-2's base-sha rule. Two implementers measured the pristine tree on the same server and got byte-identical behaviour. **Not caused by any recent run, and never reported as clean** |

**Anyone quoting a browser gate as proof of server behaviour is quoting the Mock.**
The third divergence that used to sit here — the Mock skipping the image size check — **is closed.**

---

## DEF-11 · The pre-commit hook is not installed, and eight files carry @wisc.edu addresses
**Size 2 h · Lane CAREFUL · overnight: yes · from `OUTSTANDING` O67 + O68 · SITE RULE 5**

`tools/precommit_check.py` refuses `@wisc.edu` addresses in `repo/`. **Its git-hook symlink was
never installed**, so it has not run on a single commit — and **eight files under `repo/` carry
`@wisc.edu` addresses today.** `repo/` becomes a public GitHub repo.

**Install the hook first, then fix what it finds** — in that order, so the count is measured by
the tool rather than by a grep somebody has to remember to run.

### Accept
- `.git/hooks/pre-commit` exists and is executable, and a commit adding a `@wisc.edu` address is
  refused.
- The eight files are dealt with, each one either changed or recorded as a knowing exception in
  the same table that holds `Nicholas Sinn` and `Val Donovan`.
- Run it against the whole of `repo/` and record the count. **A number, not "clean."**

### Files
`tools/precommit_check.py` · `.git/hooks/` · the eight files it names

### Watch
**Two real names are already a knowing, recorded exception**: `Nicholas Sinn` and `Val Donovan` in
`repo/modules/compliance.json`, ruled 10 August. Do not let this item quietly reverse his ruling.

---

## DEF-12 · Three hidden stubs still render "In progress." on a deep link
**Size 1 h · Lane SMALL · overnight: yes · this is what DEF-9 exists to catch**

Hidden from the navigation, reachable by URL, and they say "In progress." to whoever lands there.
**Fix these in the same session as DEF-9**, so the gate has something real to prove itself against.

### Files
`repo/assets/js/app.js`

---

## DEF-13 · "Continue" does not exist on any training row
**Size 2 h · Lane CAREFUL · overnight: yes · from `OUTSTANDING` O8 · A607's neighbour**

A part-finished module offers **Start**, which reads as *begin again*. There is no way to tell
from the row that you are halfway through, and no control that says so.

**Build it with DEF-A607** — the same function draws both rows, and doing them separately means
touching `reqRow()` twice.

### Accept
- A module with progress shows **Continue** and the row says where you are.
- A module with no progress still shows **Start**.
- A finished module shows neither.
- The three states screenshot at 1280 and 390.

### Files
`repo/assets/js/app.js` (`reqRow()`)

---

## DEF-14 · The page texture is `position: fixed`, so the paper does not scroll
**Size 30 min · Lane SMALL · overnight: yes**

Q34's texture landed fixed to the viewport, so the recycled flecks slide under the content instead
of belonging to the page. One property.

### Files
`repo/assets/css/intranet.css`

---

## DEF-15 · Saving a 1.0 notice through the admin screen corrupts it
**Size 2 h · Lane CAREFUL · overnight: yes · from handoff 7 · REACHES A LEGAL DOCUMENT**

A notice at version 1.0, saved through the admin screen, comes back corrupted. **The document a
member has already accepted is the document at risk.** Reproduce it on the pristine tree first,
then fix, then prove closed on the same fixture — the discipline that closed N-15.

### Accept
- Save a 1.0 notice, reload, diff against what went in: byte-identical.
- The acceptance record still points at a digest that resolves.
- A notice already at 2.0 is unaffected.

### Files
`netlify/actions/` (the notice save path) · `repo/assets/js/app.js` (the Mock)

---

## DEF-16 · `ovimg:` is missing from `SITE_STORES`
**Size 1 h · Lane CAREFUL · overnight: yes · from handoff 7**

The image bucket is not listed with the other stores, so anything that walks `SITE_STORES` —
backup, export, a whole-site snapshot — **silently omits every uploaded image.** This is the exact
gap `BLK-OPS`'s backup item would inherit. **Fix it before building the snapshot**, or the first
backup will be quietly incomplete.

### Files
`netlify/lib/store.mjs` · wherever `SITE_STORES` is declared

---

# PRIORITY 5b · COMPLIANCE — the ones with an outside obligation

**These are not preferences. Each has somebody outside the organisation behind it.**

## CMP-1 · The ASM logo and disclaimer — REQUIRED, not permitted
**Size 2 h once the wording arrives · Lane CONTENT · overnight: NO — blocked on ASM**
**from A021 · A185 · A186**

The question was asked backwards for weeks. The rule is: *"must be included on every printed or
digital advertisement, publication, or other media in which segregated fees are used."*
**The slot on the site is still empty.**

1. **Fill the slot.** It is required.
2. **Caption it as *the disclaimer as it must appear*, not as an example** (A185). An example
   invites somebody to paraphrase it.
3. Implement the display rules — size, placement, proximity — as ASM states them (A186).

**Blocked**: `asm.wisc.edu/asm-logo-disclaimer/` 404s, and that dead link is the one in every GSSF
justification form. **The wording has to come from ASM in writing.** The second question to ask
them in the same message: does a members-only internal site count as "publication"?

## CMP-2 · The wage-exemption teaching point is missing from training
**Size 2 h · Lane CONTENT · overnight: yes · from A187**
Authored content. Transcription fidelity — mechanical extraction, never retyping.

## CMP-3 · Terms of Use has no ordinals
**Size 1 h · Lane CONTENT · overnight: yes · from O71**
A term nobody can cite by number is a term nobody can point at in a dispute.

## CMP-4 · The accessibility statement is missing three named elements
**Size 2 h · Lane CONTENT · overnight: yes · from O72**

## CMP-5 · The accessibility claim was upgraded to 2.2, which O73 forbids
**Size — a ruling · Lane CONTENT · overnight: NO**
**A public claim of conformance the site has not been measured against.** Either measure it or
lower the claim. Both are fine; the current state is not.

## CMP-6 · The Workday help section is still held
**Size 1 h · Lane CONTENT · overnight: yes · from A014**
*"Questions? Running into issues with Workday?"* — unholding means a re-import via
`transcribe_deck.py`, not retyping.

## CMP-7 · Every uploaded figure gets one review pass before go-live
**Size 2 h · Lane CONTENT · overnight: NO — he looks · from A184**
Never done. **DEF-6 is the mechanism; this is the pass.**

---

# PRIORITY 5c · BEFORE `repo/` GOES PUBLIC

**One battery, run once, before the GitHub repository is made public.** From `AUDIT-CHECKS.md`,
which is live.

## PUB-1 · The pre-public battery
**Size 1 session · Lane CAREFUL · overnight: yes to run, NO to act on what it finds**

| # | Check |
|---|---|
| 1 | **Secret scanning over the built output AND the full git history.** History, not just the tree — a key removed in a later commit is still public |
| 2 | **The PII, roster and trademark battery** — real names, addresses, phone numbers, UW marks, Bucky |
| 3 | **Tier vocabulary leaking into the member bundle** — needs a ruling on how much is acceptable |
| 4 | Security headers, and the gap between the site's headers and the function's responses |
| 5 | CSP hashes computed at fold time — **C9 must land first** |

**This is the item DEF-11 feeds.** DEF-11 installs the hook and clears the eight files; PUB-1 is
the sweep that says whether anything else is there. **Run PUB-1 before he makes the repo public,
and give him the findings rather than acting on them** — two real names in `compliance.json` are
already a knowing exception, and this battery will flag them again.

### Accept
- The report is a list with counts, not a verdict. **"Clean" is not an acceptable output; a number
  is.**
- Git history is scanned to the first commit.
- Every finding names the file and the line, and says whether it is already a recorded exception.

### Files
`ops/` · `tools/precommit_check.py`

---

# PRIORITY 5d · WORDS ON THE LIVE SITE THAT ARE WRONG

**From the UI audit of 8 August. Every one of these is visible to a member today.**
Lane CONTENT throughout. **The two typos and the test artifact are his own wording — show him
before changing anything he wrote.**

| # | What | Size | Overnight |
|---|---|---|---|
| CON-1 | **A test artifact is sitting in live content data** | 30 min | **no — his wording** |
| CON-2 | **Two typos in his own wording, both member-facing** | 15 min | **no — his wording** |
| CON-3 | **Live counts frozen into label text.** Somebody typed a number into a string; it goes wrong silently the next time the real number changes. **This is the "computed values stay computed" rule breaking in practice** | 1 h | yes |
| CON-4 | A hardcoded `Last Updated` date on the Resource Finder — same class as CON-3 | 30 min | yes |
| CON-5 | **Eleven saved strings end in a trailing non-breaking space** | 30 min | **no — his wording** |
| CON-6 | Per-element style saved as `[object Object]` — **the serialiser is the suspect**, not the string | 2 h | yes |
| CON-7 | **The footer funding attribution was replaced.** Check it against the ASM rules — this is CMP-1's territory | ruling | **no** |
| CON-8 | **The footer no longer names accessibility or barriers.** It used to | ruling | **no** |
| CON-9 | 27 stale `Code.gs` cross-references in shipped source. `CLAUDE.md`: any document naming `Code.gs` is stale by definition | 1 h | yes |
| CON-10 | Three `soon` module tiles have no authored content — **the same three DEF-12 makes reachable** | — | **waiting on him** |

### The trap that catches CON-3, CON-6 and every quiz edit
**`netlify/lib/builtin-content.mjs` is GENERATED, and for an unpublished module it is the only
copy of quiz feedback a browser can reach.** Editing `repo/modules/*.json` alone changes nothing a
member sees. **Regenerate it, or the edit looks applied and is not** — the same shape as editing
`preview/` instead of `repo/`.

### Why the tone measurement cannot run yet
`scripts/audit_tone.py` lives only inside the `guiding-hand-copy` skill, is not in the repo, and
**crashes on this tree**: it expects `explain`/`explainWrong` where the repo's schema is
`why`/`whyWrong`, and `skills-guide.json` is mid-migration — **18 items on the new shape, 22 on the
old.** Fix the schema first or drop the before/after requirement. **Do not report a vacuous
measurement as a pass.**

---

# PRIORITY 6 · THE SITEWIDE PATTERNS

**The events page is the pattern's first home. The director area cards are its second.**
His instruction: take the design lessons from events and spread them.

---

## SITE-1 · Director area cards
**Size 1 d · Lane CAREFUL · overnight: yes · Decisions D61–D68**

### Build
Apply, to the area cards, every pattern the events card now carries:
1. **Colour is ownership** — the same seven colours, the same resolution function as EV-8.
2. **The round pencil, top right, 44px, directors only.**
3. **Edit in a pop-up**, not a panel that expands underneath.
4. **One row per field** in that pop-up, 168px label column.
5. **Quick sliders on the card** for the two states that matter most on an area card.
6. **Hidden, never deleted**, with a recover list.
7. **Yours first** — a director's own area sorts to the top.
8. **The ✨ sparkle** in the bottom toolbar of the edit pop-up (WIZ-5).

### Accept
- The colour function is EV-8's; grep proves there is not a second one.
- A member sees no pencil, no sliders.
- Escape closes the pop-up and focus returns to the pencil.
- Hide an area card, restore it, and its fields are intact.
- A W&S director's own area is first in the list; a super admin sees the default order.
- Screenshot at 1280 and 390.

### Files
`repo/assets/js/app.js` · `repo/assets/css/intranet.css`

---

## SITE-2 · The helper-text sweep
**Size half a day · Lane CONTENT · overnight: NO — every removal is shown to him first**
**Decision D69 · his words, 11 Aug: "I really hate helper text"**

### Why
**The rule is now standing across the entire intranet: no helper text unless it was shown to him
and approved first.** Every existing sentence-under-a-control has to earn its place.

### The measured target — 56 blocks, counted 11 August 2026

| Class | Count |
|---|---|
| `.note` | 33 |
| `.src-note` | 8 |
| `.mini` | 4 |
| `.photo-help` | 3 |
| `.scope-note` | 2 |
| `.hint` · `.help-s` · `.notice-help` · `.req-note` · `.self-note` · `.notice-read-hint` | 1 each |

**`.muted` (154) and `.small` (102) are typography, not helper text. They are not in scope.**

### Build
1. Extract all 56 with their surrounding control into one table: page · control · the sentence.
2. Mark each **keep · cut · rewrite**, with a reason of six words or fewer.
3. **Send him the table. Nothing is removed before he answers.**
4. Apply his answers. Start with the admin panel, training, resources and the roster.
5. **The copy rules still apply to whatever survives** — a kept sentence is not exempt.

### Accept
- The table has 56 rows and every row has a verdict.
- After applying: the count of the scoped classes matches what he approved, exactly.
- No `.muted` or `.small` was touched — diff proves it.
- `node ops/check.mjs` placeholders gate is clean.

### Files
`repo/assets/js/app.js` · `repo/assets/css/intranet.css`

---

## SITE-3 · Error wording, one pattern everywhere
**Size 2 h · Lane CONTENT · overnight: yes · Decision D70**

Every error follows: **failed action → what is unchanged → the recovery step.**
`Unable to Save Changes. Nothing was changed. Try Again.`

### Accept
- Every error string in `app.js` matches the pattern or is on a listed exception.
- No banned construction survives: *that did not work · that did not save · make sure · simply ·
  just · don't worry*.
- The wizard and the full form emit **identical strings** for the same failure (WIZ-1).

### Files
`repo/assets/js/app.js`

---

# PRIORITY 7 · THE DESIGN ELEVATION REMAINDER

E0–E5 are **built and live** (proved by code and by git, 11 Aug 2026 — recorded in `RUN.md` §Retired, a file deleted in August 2026; `archive/INDEX.md` says where it went).
E6–E10 are open. They run as a continuous loop, one surface at a time.

---

## Q36 · Placement and states pass — the button ask
**Size 1 session · Lane CAREFUL · overnight: yes**

Every interactive thing gets its five states — rest, hover, focus, active, disabled — and sits
where the eye expects it. **N is bounded by the brief**, never open-ended.

### Accept
- Every state visible in a screenshot grid, at 1280 and 390.
- Focus is visible on every control, keyboard only, no mouse.
- Disabled is never the only signal that something cannot be done.

### Files
`repo/assets/css/intranet.css` · `repo/assets/js/app.js`

---

## Q37 · Home, elevated
**Size large — split it · Lane CAREFUL · overnight: yes**

Quick actions · moments · shoutouts · onboarding. **The countdown is dropped** — it read backwards
on the events card and the same reading applies here (Decision D4).
A072, the pinned strip, folds in here.

### Files
`repo/assets/js/app.js` · `repo/assets/css/intranet.css`

---

## Q38 · Command palette
**Size 1–2 sessions · Lane CAREFUL · overnight: yes · confirmed NOT built, 11 Aug (grep: 0)**

⌘/Ctrl+K and a visible button. **The visible button is not optional** — a palette reachable only by
a shortcut is a palette most of the organisation never finds.

### Files
`repo/assets/js/app.js` · `repo/assets/css/intranet.css`

---

## Q39 · Archetypes applied beyond Home
**Size open-ended · Lane CAREFUL · overnight: yes**

One surface per session, per the design-elevation pacing. **SITE-1 is the first one** and is
already scheduled above; do not build it twice.

---

## Q40 · Org-design chart
**Size 1–2 sessions · Lane CAREFUL · overnight: yes · confirmed NOT built, 11 Aug (grep: 0)**

Structure only, **no names**, editable.

### Accept
- No person's name appears anywhere in it, in the DOM or in the data.
- A director can edit the structure without a developer.
- It prints.

### Files
`repo/assets/js/app.js`

---

# PRIORITY 8 · THE BUILD-OUT

---

## Q15 · Stable IDs and live-edit authority
**Size large — multi-session · Lane CAREFUL · overnight: yes**
Absorbs A080 from the retired Q9.

## Q16 · The content table
**Size 1–2 sessions · Lane CAREFUL · overnight: yes**

## Q17 residue · Prove editability reached attributes and server strings
**Size half a session · Lane CAREFUL · overnight: yes**
Every text a person reads is editable — **including attributes and strings the server emits.**
Unproven, not unbuilt. Verify before building anything.

## Q18 · Navigation and dead destinations
**Size 1–2 sessions · Lane CAREFUL · overnight: yes**

## Q5 · Payroll links
**Size 1–2 sessions · Lane SMALL · overnight: yes**

## Q6 · Pinning, notifications, the payroll reminder
**Size 1–2 sessions · Lane CAREFUL · overnight: yes** — the pinned strip goes to Q37.

## Q29 · Competencies, the rest
**Size large · Lane CONTENT · overnight: yes**
B1 is live. Remaining: `whyWrong` takes an array parallel to `options` (~5 lines, no migration) ·
B2–B4 lessons · the badge half (blocked, see WAITING) · required-vs-optional becomes an admin
setting.

## Q10a residual · The stale stack in `repo/`
**Size 2 edits · Lane SMALL · overnight: yes**
`legal.json` shipped and 12-month retention shipped (`grep -ci legal.json` = 44). What is left is
the old stack still sitting in `repo/`. Two edits, not a session.

## Q20 · MINIFY
**Size small · Lane SMALL · overnight: NO — needs a ruling**
Deferred with a reason. **2,724 KB of assets are inlined into every page load.** Worth putting to
him as its own question, since it trades load time against the readable published source he asked
for.

---

# PRIORITY 8b · THE BLOCKS THAT DO NOT EXIST YET

**Reader-4's finding, 11 August 2026: the four unreconciled 3-August documents carry 77 items, not
the ten that were visible from the index.** These four blocks are the bulk of them. **None of this
is built.** Sizes are honest; each block is several sessions.

## BLK-PAY · The payroll block — nothing of it exists
**Size several sessions · Lane CAREFUL · overnight: yes · O15 · O16–O22 · absorbs Q5 and Q6**

| Part | What |
|---|---|
| O15 | The Friday payroll reminder, before the 4 p.m. cutoff |
| O16–O22 | The whole payroll block — seven items, none started |
| Q5 | Payroll links |

**Ask him what the reminder is allowed to do before building it.** A reminder that reaches people
on a schedule is close enough to "publishing to members" to need his word.

## BLK-NOTIF · Pinning and in-app notifications
**Size several sessions · Lane CAREFUL · overnight: yes · O9/O10 · O12/O13/O14 · absorbs Q6**

Pin anything to Home · a pinned strip above the fold · in-app notifications with six generators ·
**server-side read state.**

**Server-side read state is the part to think about**, because a record of what somebody has read
is a record of what they did, and Rule 8 says no behavioural tracking. **Put the boundary to him
before building it.**

## BLK-ANN · Announcements
**Size 1 session · Lane CAREFUL · overnight: yes · C2 · C4 · C6**

| # | What |
|---|---|
| C2 | **There is no way to view a full announcement.** Only the truncated card exists |
| C4 | **A published announcement cannot be edited.** Publish is currently one-way |
| C6 | No shoutout button on Home |

**C4 is the sharp one** — a typo in something already sent to members cannot be corrected today.

## BLK-FIND · The Resource Finder's remaining half
**Size 2–3 sessions · Lane CAREFUL · overnight: yes**

Q12 shipped. **These are the gaps found afterwards and never closed.**

| # | What |
|---|---|
| O34 | Per-field resource override, keyed by id and field |
| O35 | The re-import clash screen shows counts, not values — so nobody can see what would change |
| O36 | The honest limit is stated on the wrong screen |
| O37 | Who and when on every resource override |
| O38 | `_probe_finder` calibrated against five deliberate breaks |
| O39 | **The finder has never been measured at 320, 375, 1024 or 1440** |
| O40 | The W&S card forwards instead of carrying its query, and 114 lines are dead |
| O42 | Mode-specific empty states |
| O43 | Say on the page that the mode switch hides nothing |
| O44 | **26 on-campus resources have no map pin and the page does not say so** |
| O45 | `_probe_map` has one failing assertion that contradicts measurement |
| O46–O48 | The density pass — extract the rules, measure the worst three, name what moves |
| B1–B5 | The four spacing rungs, `.page-head`, **and a gate that enforces the defect** |

**O44 and O35 reach a member; the rest are craft.** Do those two first.
**B5 is a gate that enforces the defect it was written to catch** — retire or fix it under Rule 5.

## BLK-EDIT · Editability, hiding, and the live-edit path
**Size 2 sessions · Lane CAREFUL · overnight: yes · absorbs Q15 and Q17's residue**

| # | What |
|---|---|
| H1–H4 | Live edits reach the code |
| G1–G3 | **Hide anything — two documents disagree about whether it exists.** Settle it by grepping before building |
| F6 | Most images are still not swappable |
| O52 | Block operations do not work on most rows, and hiding is weaker than recorded |
| O53 | No signposts where admin controls moved to |
| V24 | The 6,000-character text refusal only exists in the Mock |
| V25/V26 | No orphan report, and keys are derived from position |
| O54 | The link-registry migration worklist is `drift.mjs`'s own output |

## BLK-ROUTES · The route lists disagree with each other
**Size 1 session · Lane CAREFUL · overnight: yes**

| # | What |
|---|---|
| O65 | **The five ROUTES lists agree on 8 routes out of 48** |
| V36 | `#/module/wellness-practice` is dead and double-counts Home |
| O64 | **No written action→tier table**, and CLAUDE.md's count is disputed |
| V37 | `parity.mjs`'s untiered check is a tautological false |
| V40 | `editable.mjs` counts unkeyed elements as editable on an unverified assumption |

### The count, settled here
**CLAUDE.md says 62 tiered actions. `OUTSTANDING` measured 81. This session counted 63 action keys
in `api.mjs`.** Three numbers, none of them agreeing. **Write the action→tier table once, from the
code, and make every document quote it** rather than carrying its own number.

## BLK-OPS · Backup, restore, and the things nobody can undo
**Size 1–2 sessions · Lane CAREFUL · overnight: yes**

| # | What |
|---|---|
| O5 | **Backup and restore — a downloadable whole-site snapshot.** There is none |
| O55 | The July-1 reset has never been exercised across a real boundary |
| A507 | Same, from the other document |
| O6 | Q4 and Q7 content vanished without a pointer — find out where it went |
| O75 | The whole-site readiness pass has never run |
| O76 | Skills-guide PNGs to WebP, and self-host the fonts |
| A189 | Nothing enforces that the `STATE` block is updated |
| A190 | The admin guide and changelog still use the retired words |
| A191 | The `@claude` GitHub App is Tier 2 and not built |
| A188 | `parity_check.sh` pins `REF_SHA` — undecided, and the deadline passed |

**O5 first.** Everything else in this queue is easier to attempt when there is a way back.

## BLK-DBGIT · The 28 August follow-ups — his two rulings after the database audit
**Size small · Lane CAREFUL · overnight: yes · from `_run/db-to-git-20260828/REPORT.md`**

### DBGIT-1 · Delete the two hidden admin panes and the handbook card
Built: batch3-20260903 — the two signposts and the handbook card are gone from `ADMIN_PANES` and `EXEC_DOCS`; `#/admin/areapages` and `#/admin/trainingcontent` still redirect to `#/home` and `#/module/compliance`, so no bookmark 404s. Step 3 — clearing the three ids from `blocks.hidden` on the live database — is not done and is not this batch's to do: it is a write to production. The hide is now harmless either way, because the code no longer draws any of the three.
**Why.** "Area Pages" and "Training Content" (admin, content section) and the handbook card on the
Executive page have been hidden through the page editor since 31 July; the hide is three ids in
`kv.overrides.blocks.hidden` that any rebuild of those screens could silently lose. Ruled 28 Aug:
delete them from the site.
**Build.** 1. Remove the `areapages` and `trainingcontent` entries from `ADMIN_PANES` and their
renderers, and every route, manifest row and gate fixture that names them (grep until exhausted:
`areapages`, `trainingcontent`, `#/admin/section/content`). 2. Remove the `doc:handbook` card from
the Executive page's document list. 3. Then clear the three ids from `blocks.hidden` on the live
database (a one-line follow-up to `kv-cleanup.mjs`, same guards).
**Accept.** `gates/routes.json` no longer lists the two panes; `render` walks clean; the Executive
page shows no handbook card with the hide removed; `npm run check` identical to pristine except the
map.
**Files.** `repo/assets/js/app.js`, `gates/routes.json`, `gates/route-exemptions.json`,
`ops/override_keys.mjs` (pane list), `_run/db-to-git-20260828/kv-cleanup.mjs`.
**Lane.** CAREFUL — a pane deletion is the 18 Aug tidy-up's failure shape (a file removed, five
gates dead): prove every import and route still resolves, not only that the deploy is identical.

### DBGIT-2 · Style saves store "[object Object]"
Built: wave0-20260828 35738b5 — the server keeps a style as a map; the Mock always did, which is why no gate saw it. The three rows already stored as the string are served as an empty map from 6da42ba, so a super admin's next click on one of them saves.
**Why.** `adminSaveOverrides` (netlify/actions/content.mjs, the links/icons/styles loop after the
C5 merge) runs `String(raw)` on every value; links and icons are strings, styles are objects, so
every picture size or colour a director sets has been stored as the eight-character string since
7 Aug. Three live rows are that string; the widths and colours they replaced are only in the edit
log. Ruled 28 Aug: its own small fix.
**Build.** 1. In that loop, keep an object value as an object for `styles` (JSON-encode for the
length ceiling, store the object). 2. The Mock's mirror of the same loop, same change. 3. A
calibration that saves `{"width":"100%"}` under a style key and reads it back as an object, and
fails against the pre-fix code.
**Accept.** `ops/p2_smoke.mjs`-style probe: save a style object, `overrides` returns the object;
the calibration fails on the pristine tree and passes on the fixed one; `parity` clean.
**Files.** `netlify/actions/content.mjs`, `repo/assets/js/app.js` (Mock mirror), one calibration
under `gates/`.
**Lane.** SMALL.

---

# THE PHISHING REWRITE AND THE TRAINING SWITCHES — cut 3 September 2026

**The authority is his rewritten sheet, `_xfer/Phishing training text — rewritten.csv`** — 319 of
334 rows rewritten, dry-run 3 Sep: **231 leaves change · 0 refused · 0 unknown keys · every
correct-answer letter identical · both `{{l1}}` link tokens intact**. The companion Word guide
("Avoid Phishing — Badger Supports Training Guide") stays OFF the site — ruled 3 Sep: it is the
print copy; the training is the site's copy. The 28 Aug ruling (the 18 stale cross-references are
fixed inside the redesign) is satisfied by the sheet itself — measured: every related label and
every source note in the rewritten file names a real, current title. His four rulings of 3 Sep
are written into the items. Sheet notes 1–19 are editorial rationale, not build work, except the
two the Accept lines below carry (the acknowledgement claim and the inert links).

## PH-1 · The rewritten phishing training lands in the files
**Size small · Lane CONTENT · overnight: yes — build and commit; the push is PH-3 and it is his**

**Why.** The approved rewrite exists only as a sheet. The site still carries the 14 Aug wording
under the old name ("Spotting a Phishing Email"), as a hidden coming-soon stub.

**Build.**
1. Apply the sheet: `python3 tools/phishing_sheet.py import --repo repo --csv "_xfer/Phishing training text — rewritten.csv" --out <scratch>` — any refusal or unknown-key row STOPS the item — then diff the scratch file against `repo/modules/phishing.json` (only the 231 leaves move) and copy it over the source.
2. `repo/modules/registry.json`, the `phishing` entry only: `title` → `Avoid Phishing`; `desc` → `Apply the sender, content, and tone checks to six practice messages, and learn how to report and respond.`; DELETE `"status": "soon"`; **KEEP `"hidden": true`** — ruled 3 Sep: he unveils it with the PH-2 switch, never with the publish.
3. Refold; `node ops/build_public.mjs`; checksum ALL committed generated files against HEAD (iron rule 1). `builtin-content.mjs` and `builtin-modules.mjs` are the two that should move; `MAP.md` regenerates on HIS machine after `git add`, never in a container.
4. `node ops/check.mjs`; the quiz gate; the copy pre-flight on the changed strings (his sheet is the authority — the semantic gates check the port, not his choices).
5. Commit, with the session trailer lines.

**Accept.**
- The importer prints `231 leaves changed · refused: 0 · rows with no known key … : 0`, and `tools/phishing_sheet.py export` against the NEW file returns his `New text` byte-for-byte on every applied row.
- Answer letters equal the old file position for position — mail B B / B C C / B · quizzes B B B / B C C / C B B — proved by a script that reads both files, never by eye.
- `grep -rn "Spotting a Phishing Email" repo netlify` (node_modules excluded) hits only `repo/modules/changelog.json` history rows.
- Section ids, quiz ids and module ids are byte-identical old→new, so progress records and acknowledgements keep their keys — assert with a diff of the id sets.
- The acknowledgement sentence ("records your completion for director review") matches what `complete` stores and what Training Records shows, driven on `ops/dev.mjs`, not the Mock.
- The two message links render as the inert preview buttons (`mailLinkHTML`), never anchors — sheet notes 11 and 13.

**Files.** `repo/modules/phishing.json` · `repo/modules/registry.json` · `netlify/lib/builtin-content.mjs` · `netlify/lib/builtin-modules.mjs` · `MAP.md` · `_xfer/Phishing training text — rewritten.csv` (read) · `tools/phishing_sheet.py` (read)

## PH-2 · Shown/Hidden switches for every training, in Admin under Training
**Size medium · Lane CAREFUL · overnight: yes**

**Why.** `hidden` is a build-time flag in `registry.json`: unveiling the rewritten training — or
hiding Listening and Leadership — takes a code push today. And the flag misses one listing:
`buildSearchIndex()` never reads `hidden`, so the hidden Listening and Leadership Competencies
track is offered by site search RIGHT NOW — the exact "hidden in one listing, listed in the
other" class the `modulesOf()` comment names.

**Build.**
1. One kv value, `module_visibility`: `{ "<registry id>": "shown" | "hidden" }`. The file's
   `hidden:` flag is the DEFAULT; the kv entry is the FACT — the site's standing floor/override
   pattern. Served in the bootstrap payload beside `overrides`.
2. Write action `adminSetModuleVisibility`, **tier `super` — ruled 3 Sep** ("same rule as
   changing the words on a page"). Ids validated against the closed set of the six gated
   trainings, derived from where it already lives, never a second hand copy. Edit-log label
   ("Training pages") in `netlify/lib/editlog.mjs`; **`module_visibility` joins `SITE_STORES` in
   `netlify/actions/content.mjs` in the same edit** — `ops/p11_sixfeatures.mjs` refuses a key an
   action writes that the snapshot does not cover.
3. Mock parity: same shape, same tier, handler inside an IIFE, below the shared admin gate line —
   position is the permission; the demo store seeds `{}` (a `kvGet` default seeds an EMPTY store
   only).
4. The boot merge: apply `module_visibility` onto `DATA.registry.modules[].hidden` before first
   paint, and make `buildSearchIndex()` skip `m.hidden`; a flip re-runs the index build.
   `modulesOf()` stays the single listing filter; a hidden page stays reachable by its address
   (the standing rule in the `modulesOf` comment survives verbatim).
5. The pane: a third card in the admin training group, beside Training Items and Training
   Records — title "Training Pages" — one row per gated training: ownership colour, title, and a
   two-state **Shown / Hidden** control in the same shape as Training Items' Active/Inactive.
   Hiding a training whose requirement is Active opens the consequence-led confirm ("Hide Avoid
   Phishing? — Members still see its requirement on the Training page."). **Ruled 3 Sep: the
   visibility switch and the requirement's Active/Inactive stay TWO controls; neither ever flips
   the other.** Every new string ships with an edit key (the admin-text region regenerates
   `builtin-admintext.mjs` — the build is part of the slice); no helper text; nothing says
   Withdraw.
6. The new pane id joins `gates/routes.json`'s admin walk in the same edit.

**Accept.**
- On `ops/dev.mjs`: flip phishing hidden→shown → it appears in the Business area list, the
  sub-nav and the search overlay with no deploy; flip back → gone from all three; its address
  still renders. Same round trip once for Listening and Leadership.
- A member session calling the write action is refused (`ops/p7_tiers.mjs`); an admin who is not
  super is refused server-side AND the control communicates it — never a dead button.
- Drop `module_visibility` from `SITE_STORES` deliberately → `p11_sixfeatures` fails naming it;
  restore; suite green again (calibration with both halves).
- Stub the boot merge out deliberately → the item's own round-trip check fails naming the merge,
  not a downstream symptom.
- The edit log carries one row per flip: actor, training id, old and new state.

**Files.** `repo/assets/js/app.js` · `netlify/actions/content.mjs` · `netlify/lib/editlog.mjs` ·
`netlify/lib/builtin-admintext.mjs` · `gates/routes.json` · `ops/p11_sixfeatures.mjs` (read — its
coverage assertion is the check) · `repo/modules/registry.json` (read)

## PH-3 · Publish, and the database stays silent about phishing
**Size small · Lane SMALL · overnight: NO — it reaches members, and the push is his**

**Why.** The site builds from `main` on GitHub; the database can override files, and an override
written between build and push would silently beat the new wording — the class the 21 Aug quiz
saves already demonstrated.

**Build.**
1. Re-run the one-command kv check (the shipped-file-vs-live-override memory carries it):
   phishing text overrides must be 0 and `quizov` must be `{}`. Anything else STOPS the publish
   and goes to Nicholas with the keys named.
2. `git show --stat HEAD` — say which paths trigger the paid build before recommending the push.
3. He pastes: `git push origin HEAD:main`.
4. Deploy record `state: ready` on the pushed `commit_ref`, then a signed-in look at
   `/#/module/phishing` (hidden pages stay reachable by address): the new title, one opened
   message, one answered quiz question, compared against the sheet. The training then stays
   hidden until he flips the PH-2 switch himself.

**Accept.** The deploy record's `commit_ref` equals the pushed commit · the kv check printed
`0` and `{}` · the signed-in look matches the sheet on the rows checked.

**Files.** none edited — a push, a database read, and a look.

---

# PRIORITY 9 · THE RIG — BOUNDED, NEVER A SESSION OF ITS OWN

**CLAUDE.md Rule 2 governs this whole section.** The rig grew a second workstream that improved
testing instead of the website, and that is why the build felt stuck. **No new gate unless it
retires one.** Fold each of these into a session that is already building something.

| # | What | Size |
|---|---|---|
| RIG-1 | `verify_v8` dies at check 37 on the tour overlay — make it finish or retire it | small |
| RIG-2 | `gates/integrity.mjs` crashes above its own `try` — same choice | small |
| RIG-3 | Four calibrations throw and run zero cases | small |
| RIG-4 | Three calibrations pass without proving anything | small |
| RIG-5 | Five gates build a route list the rig cannot read | small |
| RIG-6 | `ux3` cannot finish | small |
| RIG-7 | Nothing updates the `STATE` line at push time — a script in `ops/` | small |
| RIG-8 | Replace hard waits with web-first assertions | one session, after RIG-1 |

**RIG-1 and RIG-2 are the honest ones to do first**, because a gate that never finishes is quoted
in reports as though it had.

---

## OWED-13 · `queue_integrity`'s self-test crashes, so the gate cannot prove it can fail
**Size 30 min · Lane SMALL · overnight: yes · owner: unassigned**
**Recorded 11 August 2026 by Addendum F. It is not being built by accident — it belongs to no lane
owner, and this row exists so it stops being a footnote in a report.**

### Why
`python3 tools/queue_integrity.py --calibrate` raises **`StopIteration`** and runs zero cases. Its
calibration picks a victim line with `next(l for l in QUEUE.md if l.startswith('- "'))`, and
**`QUEUE.md` has contained no such line since the 11 August rewrite** — the five-part item format
does not use quoted-criterion bullets.

**The gate itself still works.** Measured 11 August: removing one real acceptance criterion from
`DEFECTS.md` takes it from **204 lost to 205** and prints the removed line by name. Only the
self-test is broken. **But a gate whose calibration cannot run is a gate nobody can trust on the day
it matters**, and this one is already red for an unrelated reason (Addendum G), so a real removal
would arrive as "205" and be read as noise.

### Build
1. Make the calibration pick its victim from a file that still has one — `DEFECTS.md` holds 57 of
   the 109 surviving counted lines — or from any line the `lines()` counter actually counts.
2. **Do not change what `lines()` counts.** Widening the counter to match the new item format is a
   re-baseline wearing a different hat, and Addendum G rules that out.
3. **Do not touch `ALLOWED_LOST`.** Adding entries to silence the 204 is the amnesty Addendum G
   refuses.

### Accept
- `python3 tools/queue_integrity.py --calibrate` exits without a traceback and prints three lines:
  `drop one bullet -> DETECTED`, `alter one character -> DETECTED`, `unmodified -> ...`.
- `python3 tools/queue_integrity.py` still prints **`204 lost, 0 invented — FAIL`**. **If that
  number moved, the fix touched the measurement and is wrong — revert it.**
- `git diff tools/queue_integrity.py` shows no change inside `lines()` or `ALLOWED_LOST`.

### Files
`tools/queue_integrity.py` — `calibrate()` only

### Watch
**This file is in `tools/`, not `gates/`.** A session whose write permission is scoped to `gates/`
cannot do this item — say so rather than working around it.

---

# PRIORITY 10 · GO-LIVE

`home.badgersupports.org` is **live** — confirmed 2 August 2026 from a signed-out browser.
These are the close-out items, not the launch.

| # | What | Size |
|---|---|---|
| Q11 | Go-live readiness | 1–2 sessions |
| Q19 | Preview and live-site parity | 1 session |
| Q21 | The Netlify bill — the rate limiter's share of a warm boot, and read the live meter | one look |
| Q22 | Close out | 1–2 sessions, plus a long-suite run |
| Q30 residual | Prove Business Development director scoping on the published path | minutes |

---

# PRIORITY 11 · SECURITY — the 4 September penetration test

**Four items, all P2 or P3.** The three P1 findings from that pass are **closed and live** —
verified against the running site on 7 September: a cross-site POST answers `403`, a 2 MB body
answers `413`, and `checkLoginFlood` plus the `if (!ok) return;` housekeeping guard are in the
deployed tree. `BOOTSTRAP_SECRET` was deleted from the Netlify environment on 7 September, closing
SEC-004 from the 28 August register.

**Nicholas cleared PT-1, PT-2 and PT-4 for an overnight run on 7 September 2026.** They carry
`overnight: yes` above and need no further ruling to be picked up. **PT-3 does not go with them** —
its notice edit mints a version every member must agree to, and that timing is his.

**The report is `archive/audit-20260916/2026-09-04/pentest/PENTEST-20260904.md`; the full specification for
each item below, including the evidence and the guidance the decisions rest on, is
`archive/audit-20260916/2026-09-04/pentest/WORK-ITEMS.md`.** Nicholas ruled on all four on 4 September. Open
the specification for the item you are building; these entries are the queue's summary of it, not
a second copy of the reasoning.

---

## PT-1 · The anonymous rate limiter counts everybody as one caller
**Lane CAREFUL · overnight: yes · PENTEST-20260904 · P2 · OWASP A06**

### Why
`netlify/lib/ratelimit.mjs:186` reads `const who = username || "anon"`. Every signed-out caller
shares one bucket against `LIMITS.anonPerMinute: 60`, so sixty requests a minute from one person
stops `resume` and `noticeDoc` for everybody. `login`, `bootstrap` and `forget` are exempt by name,
so signing in survives.

### Build
1. Thread the caller's address into `checkRate`. `clientIp(req)` already exists in
   `netlify/functions/api.mjs`; pass it at both call sites, the CSP-report branch and the main
   dispatch.
2. Key anonymous callers on it — `who = username || ("ip:" + ip)`. `bump(bucket, field)` takes an
   arbitrary field and needs no change.
3. **A request with no address falls back to the single shared `anon` bucket**, not to being
   uncounted. Nicholas's ruling, 4 September.
4. **The ceiling stays 60.** Neither OWASP's Unrestricted Resource Consumption entry nor its
   Denial of Service cheat sheet prescribes a figure; both say to baseline from your own logs. The
   `kv` `rate:` rows are that log and are swept after two days, so the baseline has to be read from
   a live window after this ships.

### Accept
- Two calls carrying different `x-nf-client-connection-ip` values move two different `kv` fields.
- A call with no address shares a field with another address-less call and with nothing else.
- `login` still answers after sixty anonymous requests in one minute.

### Files
`netlify/lib/ratelimit.mjs` · `netlify/functions/api.mjs` (the two `checkRate` call sites)

### Watch
**A lecture hall is one address to this counter.** `netlify/lib/auth.mjs` already records why
`LOCKOUT_IP_FAILURES` could not be five — "everybody on campus wifi shares a handful of addresses",
and the first acceptance run locked itself out of its own site. Same shape here.

---

## PT-2 · Roster names and profile cells are stored with markup intact
**Lane CAREFUL · overnight: yes · PENTEST-20260904 · P3 · OWASP A05**

### Why
`netlify/lib/fields.mjs:300-301` — `readCell()`'s `default:` branch returns the raw trimmed string
for every field that is not a term, phone, slot or SPILL role. `netlify/actions/people.mjs:1267`
stores the name as `String(incoming.name || "").trim()`. The CSV roster import writes through the
same `readCell`. Nothing renders these unescaped today — the 4 September pass scanned the client
and found no sink — so this is defence in depth, not a live hole.

### Build
1. Put `plain()` (`netlify/lib/sanitize.mjs`) on `readCell()`'s `default:` branch and on the name
   in `adminSavePerson`.
2. **Pass a per-field length, or `Infinity`.** `plain()`'s default cap is 400 characters and a cap
   applied where none was expected is a silent truncation of somebody's work.
3. **Rule 3.** The Mock in `repo/assets/js/app.js` restates this rule in three places and
   `ops/p17_storedtext.mjs` and `ops/p18_templatetext.mjs` run every copy over one corpus. A fourth
   copy outside that runner is the defect.

### Accept
- Saving a person named `Katie<img src=x onerror=alert(1)>` stores bytes carrying no angle bracket.
- The same through the CSV roster import.
- `ops/p17_storedtext.mjs` and `ops/p18_templatetext.mjs` still print no findings.
- **Then read the `people` table once and report whether any stored value contains a tag.**

### Files
`netlify/lib/fields.mjs` · `netlify/actions/people.mjs` · `repo/assets/js/app.js` (the Mock's copy)

### Watch
**No migration over `people.profile` is authorised by this item.** Nicholas ruled write-path only,
4 September: report what is stored, rewrite nothing. If the read finds anything, it comes back as
its own decision with the affected rows named. That table holds real member details.

---

## PT-3 · The sign-in country rule and what the notice promises
**Lane CONTENT · overnight: no · PENTEST-20260904 · P2 · OWASP A06**

### Why
`geoGate()` in `netlify/lib/auth.mjs` refuses only when a country is known and is not `US`; a
connection nobody could place is allowed. `repo/modules/legal.json` section 10 says the site
"restricts sign-in to connections identified as being within the United States", which under a
strict reading is a stronger promise than the gate keeps.

**The gate is right and stays.** Current practice treats IP geolocation as a risk signal, not a
boundary control — "a fraud discriminator, not an identity verifier" — because VPNs defeat it and
travel and shared networks produce false positives against it. This backend already separates it
from the authentication decision. **The wording moves, not the code.**

### Build
1. `repo/modules/legal.json` section 10: replace the sentence with one saying the restriction
   applies when the connection's location can be determined, and that a connection the site cannot
   place is not refused on that basis.
2. Section 2 — "uses connection location to support a United States sign-in restriction" — is
   already best-effort in tone. **Check it against the new sentence; do not edit it reflexively.**
3. `netlify/lib/auth.mjs`: the comment claiming the notice "tells members sign-in from outside the
   United States is refused" is wrong about the document. **Comment-only fix — do this one
   regardless of when the wording lands.**

### Accept
- The comment in `auth.mjs` no longer claims something the notice does not say.
- The new section 10 sentence describes what `geoGate()` actually does.
- `geoGate()` itself is unchanged — `git diff` shows no behaviour change in `netlify/lib/auth.mjs`.

### Files
`repo/modules/legal.json` · `netlify/lib/auth.mjs` (comment only)

### Watch
**`overnight: no` because half of it reaches members.** The notice edit goes through
`adminSaveNotice` and mints a version every member must agree to. **The material-change call and
its timing are Nicholas's.** The comment fix is not, and does not wait for it.

---

## PT-4 · Four headers the site does not send
**Lane SMALL · overnight: yes · PENTEST-20260904 · P3 · OWASP A02**

### Why
Confirmed absent from the live site on 4 September and again on 7 September: `Permissions-Policy`,
`Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, and HSTS without `includeSubDomains`.
All four are lines in `netlify.toml`'s global block.

### Build
1. `Permissions-Policy` denying camera, microphone, geolocation, payment, USB and fullscreen.
   **Checked before proposing: those APIs appear zero times across `repo/assets/js/`.**
   **`navigator.clipboard` is used three times — clipboard must not be denied.**
2. `Cross-Origin-Opener-Policy: same-origin`. Both `window.open` calls (`editor.js:864`,
   `editor.js:1056`) already pass `"noopener"` and the 53 `target="_blank"` links carry
   `rel="noopener"`, so this asks for what the code already wants.
3. `Cross-Origin-Resource-Policy: same-origin`. Governs other sites loading this site's files; does
   not affect this site loading Google's images or the Instagram frame the policy allows.
4. `Strict-Transport-Security = "max-age=31536000; includeSubDomains"`. **No `preload`** —
   Nicholas's ruling, 4 September: it is a browser-vendor list, removal takes months, and this site
   changes hands every year.

### Accept
- `curl -sI https://home.badgersupports.org/` returns all four header names with those values.
- The Instagram frame and the Google-hosted images still load on the signed-in pages that use them.

### Files
`netlify.toml` (the `for = "/*"` block) · optionally `gates/security.mjs` for the new guard below

### Watch
**HSTS is not currently in `netlify.toml`** — the live header is Netlify's own default for a domain
with HTTPS forced, so declaring it in the headers block is what overrides it. `includeSubDomains`
on a header sent by `home.badgersupports.org` covers `*.home.badgersupports.org` **only**: it does
not reach `badgersupports.org` on Squarespace, and not `supportbadgers.org`.

**`gates/security.mjs` reads nine facts out of four files and none of them is a header.** A tenth
guard reading `netlify.toml` is what stops these four being deleted quietly.

---

# DOCUMENT DEFECTS — fix in the session that opens the document

These are documents that say something the code contradicts. **CLAUDE.md's standing instruction:
if a document tells you to do the wrong thing, fix it in the same session.** None of these is a
session.

| Document | What is wrong |
|---|---|
| `TRANSFER.md` | Still carries the one-suite-at-a-time rule, which `ops/check.mjs` retired |
| `TRANSFER.md` §9 | Gives the wrong done-green |
| `repo/modules/README.md` | The worked example is wrong |
| `GO-LIVE-CHECKLIST` · `ADMIN-GUIDE` | Still carry dead steps from the Apps Script era |
| Skills Guide | Forty `h1` elements on one page, and a vague fold label |

---

# RETIRED — with the reason

**Nothing below is work. It is here so a future session does not resurrect it.**

## Retired 11 August 2026 — the eleven "BUILT NOT DEPLOYED" rows

**They are deployed.** Proved two ways on 11 August 2026:

1. `git rev-list --left-right --count origin/main...HEAD` returns `0 0`, and `origin/main` and
   `HEAD` are both `430be99`. The working tree carries only two superseded handoff documents and
   one untracked file — **no source file is modified**.
2. The code itself carries the work: `Business Development` ×11 with `Business & Operations` ×0 ·
   Baloo in the stylesheet ×5 · flecks ×22 · `redirectRoute` ×20 · admin search ×14 ·
   `Add a person` ×1 · `legal.json` ×44 · geo lookup in `api.mjs` ×23.

| Row | Now |
|---|---|
| Q30 · Business Development rename | LIVE |
| Q31 · design-system foundation | LIVE |
| Q32 · ampersand fix | LIVE |
| Q33 · editability by design | LIVE |
| Q34 · texture system | LIVE |
| Q35 parts 1+2 · admin workbench | LIVE (Q35-3 polish stays open) |
| SIGNIN-1 · sign-in log with real location | LIVE — geo is server-side in `api.mjs` |
| PEOPLE-1 · one front door for people | LIVE |
| ROUTER-1 · `redirectRoute()` | LIVE |
| ADMIN-FIX-1 · review blocker and majors | LIVE |
| Q20 · what the browser can see | LIVE except MINIFY, which is a ruling |

## Retired earlier, kept for the reason

| Item | Why |
|---|---|
| Q8 · Q18 · Q19 · Q20 · Q22 audit halves | Absorbed by the audit rig, A0 |
| Q9 · colour, tokens, the parity gate | 2 Aug — A077/A078 → Q31, A079 → Q33, A080 → Q15 |
| `START-HERE.md` and the `docs/` master prompts | Replaced by `RUN.md`, 2 Aug |
| The backend replacement master prompt | Done. Apps Script, `/exec` and GitHub Pages are gone |
| Calendar subscription feed | A calendar app cannot sign in, so the address would be a password-free link |
| Recording attendance after an event | Not this round |
| In-house sign-ups | Sign-ups stay on outside forms |
| The events countdown | It read backwards |
| An org-wide lead peer facilitator | **The role does not exist.** Corrected 11 Aug |

## Retired documents — fold and delete

| Document | Why |
|---|---|
| `STARTHERENEXTSESSION_7.md` | Superseded by handoff 8, then by this rebuild |
| `START-HERE-NEXT-SESSION.md` | Same |

**`AUDIT.md` and `AUDIT-CHECKS.md` are NOT retired.** They read like an orphan — `RUN.md`,
`CLAUDE.md` and `BUILD-STATE.md` reference them zero times, which is what A608 records. But
`QUEUE.md`'s own QA entry names `AUDIT.md` as its master prompt and `AUDIT-CHECKS.md` as the A5
spec, **three of its nine phases have landed since 31 July, and one of its edits is verifiable in
shipped source.** It is live and being executed; only its bookkeeping is half-done. **That, and
not the document, is A608.** Its open content is Priority 9 and PUB-1.

## The four 3-August documents — **fold before deleting, and it is now folded**

`OUTSTANDING-20260803.md` · `QUEUE-VERIFIED-20260803.md` · `BUILT-STATE-VERIFIED-20260804.md` ·
`SESSION-SUMMARY-20260803.md`

**These nearly went out with ten items folded in. They carry 77.** A reader pass on 11 August
found the difference; the payroll block, the announcements block, the Resource Finder's remaining
half, the route-list disagreement and backup-and-restore all come from here and exist in no other
document. **They are folded now — Priority 5b and Priority 8b are them.** Delete them after
somebody checks that against the blocks above.

**Four numbering systems over one queue**, which is why the fold was hard and why the count looked
smaller than it was: `OUTSTANDING` uses O1–O77, `QUEUE-VERIFIED` uses V1–V42, `BUILT-STATE` uses
the overnight prompt's phase letters, and under all three sit the Q-numbers and the A-series.
**Many rows are the same work three times** — O33 = V16, O34 = V17 = Phase 6 F5, O8 = Q18's
"Continue" = A607's neighbour. **Dedupe on the work, never on the id.**

**Precedence the documents state themselves:** `QUEUE-VERIFIED` supersedes `OUTSTANDING` §4–§6 —
*"Where the two disagree, this one wins — it read the code."* It closed 30 of `OUTSTANDING`'s rows
the same day, including the destructive-controls block, the token work and the contrast check.

**This closes A608.**

---

# PRIORITY 12 · THE APPLE-DESIGN PORT

**The plan is `docs/APPLE-DESIGN-PORT-PLAN-20260908.md`; the rulings are in `docs/DECISIONS.md`
under 2026-09-10, 2026-09-11 and 2026-09-12. Stage 0 landed 10 September 2026 and was published to
`main` at `ac3b8fa` on 12 September. Build order:
0 → 1 → 2 → 3 · 4 and 7 any time · 5 then 6 · 8 struck.** One item per stage, added as the stage
before it lands.

---

## AD-1 · Stage 1 — feedback begins on the press
**Lane CAREFUL · overnight: no · plan Stage 1**

### Why
`.btn` has no `:active` rule of any kind. `:active` is written 13 times across the sheets, but two
of those are prose inside comment blocks, so 11 are rules — none on `.btn`, none on `.card`, and
only two of them (`.rs-chip`, `.rs-tag`) are a press treatment at all. On a phone the first
feedback a student gets from a control is the page already changing. apple-design §1: respond on
pointer-down, not release.

### Build
1. A pressed state for every control a finger commits on, in `components.css`'s button rules. It
   begins on `pointerdown` and is released on `pointerup`.
2. Releasing outside the element cancels visibly, so a slide-off is a cancel, not a tap (§10).
3. Every duration is a token, by ROLE and never by the nearest number: the colour channel is
   `--dur-1`, the movement channel `--dur-2`. No literal: `gates/motion_tokens.mjs` is the check,
   and it runs in `node ops/audit.mjs`.
4. `gates/press.mjs`, which presses and releases outside the element and asserts the state was
   cancelled, and `gates/cal_press.mjs`, which breaks the press rule and confirms the gate notices.
   Probe for the text the edit adds, and test the probe first.

### Accept
- Pressing a control changes its computed style on `pointerdown`, before release.
- Releasing outside the element leaves it at rest and navigates nowhere.
- The 3px lift, the shadow pair, the 44px target and what a tap does are unchanged.
- `node ops/audit.mjs --id=motion_tokens` still reports 0 findings.
- Under `prefers-reduced-motion: reduce` the pressed state is a COLOUR or OPACITY change carrying NO transform, and it appears with no transition.

### Files
`repo/assets/css/components.css` · `gates/press.mjs` (new) · `gates/cal_press.mjs` (new) ·
`gates/registry.mjs`

### Watch
**A press must not fire on a scroll.** A finger that starts a scroll on a control sends
`pointerdown` too; the cancel-by-sliding-off rule (§10) is what keeps a scrolled-over control from
flashing pressed. Prove it in the check, not by looking.

### Corrected 12 September 2026 — four claims this item made that were wrong
- **The reduced-motion criterion contradicted `badger-intranet-design`, and the skill wins.** It
  read "the pressed state appears with no transition", which permits a transform to appear
  instantly. The skill rules a press under reduced motion a colour or opacity change and never a
  transform, because `intranet.css` above line 2011 records the reasoning: WCAG 2.3.3 covers
  motion triggered by interaction, a cross-fade is outside its scope and a transform is inside it.
- **"Pressing a card" had no referent.** No card on this site is clickable. `card()` builds an
  `<article>` with no href, no click option and no listener; it is never called from outside
  `ui/components.js`; and `.card-lift` reaches exactly one element in the whole tree, the sign-in
  card. The criterion is written against a control.
- **`--dur-1` alone was wrong for a press that moves.** His 10 September ruling maps durations by
  role: a colour change is `--dur-1`, a state change with movement is `--dur-2`. A press is both.
- **A calibration alone had nothing to calibrate.** Every `cal_*.mjs` in this package breaks a
  source file and watches a GATE notice it. With no press gate to break, `cal_press.mjs` would
  have been measuring the site rather than a check, so the gate is written first.

---

## AD-2 · Stage 2 — the spring, and nothing calls it yet
**Lane SMALL · overnight: yes · plan Stage 2**

### Why
apple-design §4, §5, §6 and §9 all need one thing this site does not have: a spring, a velocity
tracker, a momentum projection and a rubber-band function. Stage 3 needs all four at once, and
writing them inside a gesture would bury four testable functions inside an untestable one. This is
the only new dependency in the plan, and it is not a dependency — the whole model is about sixty
lines, and adding a third-party library to a site that has none is a larger decision than the
feature justifies.

### Build
1. `repo/assets/js/motion.js`: a spring parameterised by DAMPING RATIO and RESPONSE, a velocity
   tracker, Apple's momentum projection `(v/1000)·d/(1−d)` with `d = 0.998`, and the rubber-band.
2. A classic script publishing onto `window.BSI`, in the `ui/` convention. Never `type="module"`:
   a browser refuses `import` over `file://` and the artefact he opens is one folded `file://` page.
3. It reads every duration from `tokens.css` at call time rather than carrying a number, because
   `gates/motion_tokens.mjs` cannot see JavaScript and a literal there is enforced by nothing.
4. `ops/p21_motion.mjs`, a source check, asserting a spring at damping 1.0 does not overshoot and
   that projecting 1000 px/s returns 499 px.
5. Nothing calls it. Stage 3 is the first consumer.

### Accept
- A spring at damping ratio 1.0 released from rest never passes its target, at any response.
- `project(1000)` returns 499, and `project(0)` returns 0.
- `rubberBand()` is monotonic, returns 0 at 0, and never exceeds the dimension it is given.
- The tracker reports px/s and survives a stationary finger without dividing by zero.
- `node ops/audit.mjs --id=motion_tokens` still reports 0 findings, and `npm run check` is no worse.
- No site behaviour changes: nothing loads it for its side effects and nothing calls it.

### Files
`repo/assets/js/motion.js` (new) · `repo/index.html` · `repo/scripts/fold_preview.py` ·
`ops/build_public.mjs` · `ops/p20_seedkeys.mjs` · `ops/p21_motion.mjs` (new) ·
`gates/registry.mjs` · `netlify.toml` · `tools/make_map.py`

### Watch
**A new script file joins FIVE lists, and three of them fail silently.** `repo/index.html` loads
it; `repo/scripts/fold_preview.py` must inline it or the folded preview keeps a `<script src>`
pointing at a file that is not beside it; `ops/build_public.mjs`'s `VERSIONED` must carry it or it
ships at an address `netlify.toml`'s immutable rule cannot reach; `ops/p20_seedkeys.mjs`'s `FILES`
must carry it or its duplicate-key scan never reads it — the exact hole `pages/events.js` sat in
for a month. Only the first is loud. Three prose counts go stale in the same edit: `netlify.toml`
says thirteen scripts, `ops/p20_seedkeys.mjs` says thirteen and eleven, and `tools/make_map.py`
prints a five-name load order that is already wrong by eight files.

---

## AD-4 · Stage 4 — tracking by size, and spacing that scales with the reader
**Lane CAREFUL · overnight: no · plan Stage 4**

### Why
apple-design §15. Tracking on this site is one token, `--track-caps`, for uppercase furniture;
everything else is the font's default at every size, so a 36px heading and a 14.4px sentence are
spaced by the same rule. Only two negative letter-spacings exist in 13,000 lines
(`intranet.css:4317` at −.005em on 37.6px, `:5119` at −.01em on 19.52px) and they are on an
inconsistent curve — the larger size is the looser one.

### Build
1. A size-specific tracking set in `tokens.css` beside `--track-caps`: negative on display,
   negative and smaller on headings, an explicit zero on body, a small positive on the grid band.
2. Give it real consumers in the same edit — `base.css`'s h1–h4 and the two literal negatives —
   so the set is not declared and unused.
3. Declare `--lh-snug`. `components.css:2848` and `:2867` already read it and `tokens.css` has
   never defined it, so both elements silently inherit their leading. Split the heading leading so
   a display size is tighter than an h3.
4. Move the spacing scale `--s0`–`--s7` from px to rem so it scales with a student's text-size
   setting. At a 16px root every value is identical, so nothing moves at the default.

### Accept
- Tracking is negative on display sizes, zero on body, and every value is a token.
- `--lh-snug` resolves, and `components.css:2848` and `:2867` get the leading they ask for.
- The spacing scale is in rem and renders identically at a 16px root.
- The type-floor debt does not rise: `gates/type_floor.mjs` records it by band and a new violation is a P0.
- `node ops/audit.mjs --id=motion_tokens` still reports 0 findings, and `npm run check` is no worse.

### Files
`repo/assets/css/tokens.css` · `repo/assets/css/base.css` · `repo/assets/css/intranet.css` ·
`gates/type_floor.mjs` (new) · `gates/cal_type_floor.mjs` (new) · `gates/registry.mjs`

### Watch
**The plan's check cannot be written as the plan states it.** "No computed font-size below 14.4px
on any screen" would go red on the first run against the design system's own sanctioned sizes:
`--fs-grid` is 12.5px and `--fs-dateedge` is 11px, and `tokens.css:305-310` declares all three
floors by role on purpose. A flat check forbids a permitted state, which is `docs/CHECKS.md`'s
second rule. The check has to be scoped by role.

**Do not convert every px token.** `--target-min` and `--target-ink` are physical tap targets and
shrink under 44px in rem for anyone who lowers their text size, breaking WCAG 2.5.5.
`--header-h`, `--header-row` and `--sticky-h` are a measured height `app.js` republishes at
runtime. `--bp-*`, `--focus-w`, `--radius-*` and `--seam-*` are not spacing. Only `--s0`–`--s7`
moves, and `--flow-*`, `--pad-card` and `--gutter` follow it for free.

**`--pad-card` and `--gutter` stop scaling once their vw term dominates** — both are
`clamp(var(--s3), Nvw, var(--s5))`, so on a wide viewport the middle term wins and the padding
answers the viewport rather than the reader. The conversion looks complete in the diff and is not.

**Weight for rank is already shipped.** `components.css:801-803` marks the card's kind line with
`--fw-heavy`, `--track-caps` and uppercase at the grid floor. There is no size-marked kind line to
convert, and the plan's wording describes what landed in August.

### Corrected 12 September 2026 — the floor criterion was false when it was written
The criterion read "no computed font-size falls below the floor its ROLE is entitled to, on any
route at any width". Measured, that is false in **1,124 places**, every one of them pre-existing:
464 elements at 13.44px (`--fs-3`, which `tokens.css:301` itself marks "LEGACY. Below the sentence
floor. Do not use in new work."), 432 at 11px spending the date-edge floor outside `.date-block`,
and 220 at 11.52px (`--fs-1`, "LEGACY. Below every floor"). A gate reporting eleven hundred P0 on
its first run is the hundred-red-lines problem `docs/CHECKS.md` has already paid for once. So the
debt is recorded by band and an INCREASE is the P0. The criterion now says that.

A second correction, to this gate rather than to the item: the first version compared against a
**12.5px** grid floor and reported 496 elements sitting exactly ON it as breaking it. `--fs-2` is
`.78rem`, which computes to **12.48px**; `tokens.css:300` rounds it to "12.5px" in a comment. Read
the token, never the comment.

---

## AD-5 · Stage 5 — the two accessibility settings, before the thing they serve
**Lane CAREFUL · overnight: no · plan Stage 5 · MANDATORY, and it gates Stage 6**

### Why
apple-design §14, adopted as **mandatory** on 8 September because §12's glass was adopted.
`prefers-reduced-transparency` and `prefers-contrast` appear ZERO times in the tree. Stage 6 makes
the header and the edit pop-up translucent; the moment glass lands without these two, the site is
worse for every student who has set either, and nobody would find out. Writing them first makes
that impossible to forget — which is why the stage is ordered before the thing it serves.

### Build
1. Both blocks in `base.css`, between the reduced-motion block and the print block, inside the
   legacy gate, in the house shape the forced-colours block already uses.
2. `prefers-reduced-transparency: reduce` makes every text-bearing translucent plate solid and
   kills `backdrop-filter` outright — including on `.site-header` and `.dlg`, which are not
   translucent yet. Those two rules are inert today and load-bearing the day Stage 6 lands.
3. `prefers-contrast: more` gives the same surfaces a solid ground and a defined border drawn in
   `--charcoal`, and widens the focus ring.
4. Every value is an existing token. No new colour, and no seventh hue.

### Accept
- Both queries exist in `base.css` and each names the defect it closes.
- With `prefers-reduced-transparency: reduce` forced on, no text-bearing surface is translucent
  and no `backdrop-filter` is in effect anywhere.
- With `prefers-contrast: more` forced on, those surfaces carry a `--charcoal` border.
- Nothing changes for a student who has set neither.
- `node ops/audit.mjs --id=motion_tokens` still reports 0 findings, and `npm run check` is no worse.

### Files
`repo/assets/css/base.css` · `gates/prefs.mjs` (new) · `gates/cal_prefs.mjs` (new) ·
`gates/registry.mjs`

### Watch
**`base.css` loses the cascade to `components.css`.** `repo/index.html` loads intranet at 150,
tokens at 171, base at **172** and components at **173**, so a flat class selector written in
base.css is beaten by the same selector in components.css. The reduced-motion block immediately
above uses `!important` on every declaration for exactly this reason, and these two do the same.

**Playwright cannot emulate `prefers-reduced-transparency`.** 1.62.1 exposes `contrast` on a
context and has no `reducedTransparency` anywhere in playwright-core. The check has to reach for
CDP — `newCDPSession` then `Emulation.setEmulatedMedia` with a features array. `prefers-contrast`
is a plain `newContext({ contrast: 'more' })`.

**Do not solidify by setting `opacity: 1`, and do not touch the scrims.** Three families of
opacity here are STRENGTH DIALS rather than translucency — the texture pseudo-layers reading
`--tex-*-op`, the watermarks at `--wm-op`, and the sub-nav fade — and flattening them would repaint
the site for someone who asked for less transparency, not more legibility. The four `::backdrop`s
and the full-screen scrims carry no text and exist to let the page show through; they stay.

**Never write a blanket `border:` in the contrast block.** `.findhint a` wears
`border: var(--dot-line)` and the dotted edge is a signature this design system protects. Set
`border-color` only, so the edge darkens and stays dotted.

---

## AD-6 · Stage 6 — glass on the header and the edit pop-up, and nothing else
**Lane CAREFUL · overnight: no · plan Stage 6 · GATED ON STAGE 5**

### Why
apple-design §12, ruled by Nicholas on 8 September 2026: adopt, **both** surfaces, not the header
alone. It is the only stage in the plan that changes what the site looks like when nobody is
touching it — everything else is invisible at rest — and the plan says so in those words.

### Build
1. Glass tokens in `tokens.css`, derived from `--cream` and `--surface-card` with `color-mix` so
   no colour is typed twice and no seventh hue is spent.
2. `.site-header` and `.dlg` in `components.css`, never `intranet.css`: the opaque ground stays as
   the UNCONDITIONAL rule and `@supports` ADDS the translucency and the blur on top of it.
3. The header's hard bottom rule becomes a short fade — by softening the rule's colour and adding
   a shadow that reaches below it, never by claiming a pseudo-element.
4. Cards, page grounds and the dotted edges stay paper. No other surface is touched.

### Accept
- The header and `.dlg` are translucent and blurred where `backdrop-filter` is supported, and
  fully opaque where it is not — verified by rendering with the feature disabled.
- Content is visibly behind the header while the page scrolls.
- Text on both surfaces still measures at least 4.5:1 against the ground actually rendered
  behind it, not against the token.
- `gates/prefs.mjs` still reports no findings: both preference blocks still solidify both surfaces.
- Cards, page grounds and dotted edges are unchanged, asserted rather than eyeballed.
- `node ops/audit.mjs --id=motion_tokens` reports 0 findings and `npm run check` is no worse.

### Files
`repo/assets/css/tokens.css` · `repo/assets/css/components.css` · `gates/glass.mjs` (new) ·
`gates/cal_glass.mjs` (new) · `gates/registry.mjs`

### Watch
**BOTH HEADER PSEUDO-ELEMENTS ARE ALREADY TAKEN.** `.site-header::before` and `::after` carry the
paper grain and the fleck at `mix-blend-mode: multiply` inside `.site-header{isolation:isolate}`
(`intranet.css:4501-4511`). A divider fade written as `::after` would silently erase the fleck —
exactly the defect `intranet.css:4482-4489` records for the sub-nav, where a texture rule stole the
scroll-fade's two pseudos and nobody noticed for weeks.

**The header's height is a published measurement.** `--header-h` is 67px in the first painted frame
and `.sub-nav` hangs off it with `top: var(--header-h)`. `app.js` republishes it from a measurement
at runtime, so anything that GROWS the header box moves the shelf under it for one frame. A
`box-shadow` and a border-colour change cost no height; a pseudo inside the box would.

**Never reach for `overflow: hidden` to clip a fade.** `components.css` records that `hidden` makes
the header a scroll container and a sticky child inside one stops sticking. It is `overflow-x: clip`
on purpose.

**A dialog sits over a dark `::backdrop`.** `--backdrop` is `rgba(57,55,55,.46)`, so a translucent
pop-up samples a DARKENED page and goes grey. Contrast is measured against what actually renders
behind the text, never against the token — and the pop-up's glass is far more opaque than the
header's for that reason.

**The scroll lock freezes the backdrop.** `body.is-locked` pins the page while a dialog is open, so
a glass header holds whatever blur it had when the pop-up opened. Check the header BEHIND an open
pop-up, not only on a scrolling page.

**`gates/drift.mjs` scans `intranet.css` and not `components.css`,** with a P0 ratchet fixed at 6.
A raw `rgba()` landing in `intranet.css` reddens the suite; the same value in `components.css` is
invisible to it. That asymmetry is a reason to write tokens, not a licence to write literals.

---

## AD-7 · Stage 7 — the fourth feedback kind, and the two that were already there
**Lane SMALL · overnight: yes · plan Stage 7**

### Why
apple-design §16, the four feedback kinds. The plan says "status, completion and warning join the
error that already exists", and three quarters of that is wrong about this tree: `.msg-warn` is
`components.css:2233` with 16 live call sites and `.msg-ok` is `:2238` with 7. Both are complete,
tokenised, tinted boxes with a 4px left rule. **`.msg-info` is the one kind that does not exist**
— zero rules, zero call sites — so status is the whole of what is missing.

### Build
1. `.msg-info`, from `--status-info`, `--status-info-bg` and `--status-info-edge`, which are all
   already in `tokens.css` and all already measured for contrast.
2. Factor the four into ONE box rule plus four colour rules. Today the three that exist are three
   near-identical blocks, so the padding, the radius, the 4px rule and the size are written three
   times — CLAUDE.md rule 3, one copy of any fact.
3. Delete the two DEAD declarations at `components.css:606-607`. `.msg-error` and `.msg-ok` are
   declared there as ink-only and again 1,600 lines later as boxes; the later block wins every
   property both set, so the earlier pair paints nothing anywhere.

### Accept
- `.msg-info` renders as a box in the same shape as the other three, from existing tokens.
- The four kinds share one box rule, and the box's measurements appear once.
- The two dead declarations are gone and nothing changes visually, asserted on the rendered page.
- No new colour and no seventh hue.
- `npm run check` is no worse, and `gates/roundtrip.mjs` still finds `.msg-error` by name.

### Files
`repo/assets/css/components.css`

### Watch
**`gates/roundtrip.mjs:189` selects `#ev-dialog .msg-error` by literal string** and `:418` selects
`.toast, .form-error, #toast, .crop-ov .form-error`. Renaming or restructuring any of those four
makes a Playwright gate read an empty string and report success on a form that is actually
refusing. Class names stay; only the declarations are factored.

**Rule 0 is NOT intact today, and the plan says it is.** `app.js:32770` renders
`<p class="muted" id="ann-img-hint">` carrying two sentences under `#ann-img-url` at rest, and
`app.js:32821` turns that same node into the error. The site's only inline validator is built on a
Rule 0 breach. It is not fixed here: the sentence is arguably load-bearing — it explains the Drive
share flow — and the skill's instruction for a load-bearing sentence is to SHOW IT TO HIM AND ASK
before it ships, not to delete it in a refactor. `bss-intranet-copy` controls the words.

**The reserved-space intent is already dead and this stage does not revive it.**
`intranet.css:251` sets `.form-error{min-height:1.2em}` so an error appearing on blur cannot move
what is under it; `components.css:617` sets `.form-error:empty{display:none}` and, loading later,
wins. That matters because the design system forbids anything above a dialog's footer inserting on
blur — the footer moves under a pointer already travelling to it and the click lands on nothing.
Reserving the line again is a visible change to every dialog form and belongs in its own item.

---

## AD-3 · Stage 3 — the edit pop-up arrives from the pencil and can be thrown away
**Lane CAREFUL · overnight: no · plan Stage 3 · the slider half is STRUCK**

### Why
apple-design §2, §3, §5, §6 and §7. The edit pop-up arrives from nowhere and leaves by
disappearing, so nothing connects the pencil a director pressed to the panel that answered it.
Stage 2's spring, tracker, projection and rubber-band were written for this and nothing has
called them since.

### STRUCK, on his ruling of 12 September 2026 — the quick-slider gestures
The plan asks the quick slider for grab-offset tracking, rubber-banding past both ends and notch
selection from a projected resting point. **No such control exists.** `components.quickSlider()`
builds `<input type="checkbox" role="switch">` and `pages/events.js sw()` builds
`<button aria-pressed>`; both are two-state and between them they carry zero pointer handlers.
`intranet.css:6777` records the draggable `.qs / .qs-track / .qs-knob` being considered and
deliberately not ported. Struck the way Stage 8 was struck, and kept here so the reason survives
and nobody proposes it again. §2, §3, §5 and §6 keep the pop-up as their only adoption site.

### Build
1. `transform-origin` at the pencil: the opener's rect is read BEFORE the page is pinned, turned
   into a percentage of the dialog's own box, and set as a custom property on the `<dialog>`.
2. The pop-up materialises from that origin — scale and opacity together, at `--dur-3`, the token
   whose role is "something opening or growing".
3. Drag-to-dismiss on the header, with grab-offset tracking, and rubber-band resistance upward
   because dismissal is downward and the other direction has nowhere to go.
4. Velocity handoff on release: the **sign** of the velocity decides above 250 px/s, and below it
   the decision is made on the projected resting point rather than on where the finger stopped.
5. Interruptibility: a new press during the spring-back grabs the panel where it is.
6. All of it in `components.dialog()`, which is one factory behind every `C.dialog` call site.

### Accept
- The pop-up's `transform-origin` lands on the control that opened it, within its own box.
- Dragging the header moves the panel 1:1 downward and with resistance upward.
- A fast flick down dismisses; a slow short drag returns; both end with the panel at rest.
- Dismissing runs the same close path as the close button — focus returns to the opener and the
  scroll lock is released.
- Under `prefers-reduced-motion: reduce` the panel still drags, and the release snaps with no
  animation rather than springing.
- `node ops/audit.mjs --id=motion_tokens` reports 0 findings and `npm run check` is no worse.

### Files
`repo/assets/js/ui/components.js` · `repo/assets/css/components.css` · `gates/popup.mjs` (new) ·
`gates/cal_popup.mjs` (new) · `gates/registry.mjs`

### Watch
**Read the opener's rect BEFORE `lockPage`.** It sets `<body>` to `position: fixed` with a
negative `top`, which moves every viewport coordinate on the page by the scroll offset. A rect
read after it is wrong by exactly `scrollY`, and the pop-up would appear to grow from a point
that far off.

**Put the transform on the outer `<dialog>`, never on an inner pane.** `.rs-dlg-in` is
`overflow: hidden` and would clip a scale at its own rounded box.

**The close path is already careful and must not be bypassed.** `afterClose()` untraps focus,
releases the DEPTH-COUNTED scroll lock, returns focus to the opener with `preventScroll`, and
fires `onClose`. A dismissal calls `api.close()` like everything else.

**`app.js`'s own dialogs are out of scope.** `appDialog()` at `:15034` and `openComingUp()` at
`:16937` pin the body inline and do not go through this factory. They are untouched, so the
gesture reaches the factory's call sites only — and that is the larger half.

---

## SK3OCT-1 · His rulings of 3 October 2026 from the skill review — type floor, rule 5, season tools, one allowlist

### Why
Four rulings Nicholas gave on 3 Oct 2026 while the intranet skills were updated. Each is a small edit and each one
is currently false somewhere in the tree.

### Build
1. **Type floor.** `.rk-word` (the rank word on every person card, `repo/assets/css/intranet.css`) reads
   `var(--fs-1)`, 11.5px. Raise it to the 14px floor (`--fs-4`). His ruling: raise it, do not add a second exception.
   The only named exception stays `.ev-date .dow/.mon` (INT-318).
2. **CLAUDE.md rule 5.** It still reads "No behavioural tracking, ever." Add his 16 Sept 2026 carve-out in his
   words: four acts record the member's name — pressing Concerns, pressing Report a Concern, opening a resource,
   searching the finder — and the second sentence still holds: nothing is written because something was shown.
   `netlify/actions/usage.mjs` already carries the boundary; rule 5 points at it.
3. **season-tools.** The five scripts are already tracked (13 Sept narrowing; `git ls-files season-tools`).
   `build_preview.py`, `check_isolation.mjs` and `prairie_sheet.py` still name `repo/assets/themes/`, which does not
   exist. Find where the theme files live now by grep, repoint the three, and run each once (INT-298).
4. **Allowlist.** `tools/precommit_check.py` `ALLOW_PATHS` carries the whole `ops/` folder, which the list's own
   header forbids. Replace it with the named files that need the exemption (INT-335).

### Accept
- On the People page at 390px and 1280px, `getComputedStyle(.rk-word).fontSize` is 14px or more and the card still
  fits; `grep -n 'var(--fs-1)' repo/assets/css/*.css` shows no `.rk-word`.
- `grep -n 'usage.mjs' CLAUDE.md` prints the rule 5 line.
- `grep -rn 'repo/assets/themes' season-tools/` prints nothing, and each of the three scripts runs to its own
  verdict line.
- `grep -n "'ops/'" tools/precommit_check.py` prints nothing, and the pre-commit check still passes on HEAD.

### Files
`repo/assets/css/intranet.css` · `CLAUDE.md` · `season-tools/build_preview.py` · `season-tools/check_isolation.mjs` ·
`season-tools/prairie_sheet.py` · `tools/precommit_check.py`

### Lane
SMALL

---

## SK3OCT-2 · The Events page's own text is not in the editable-text index

### Why
`repo/assets/js/copy-index.js` never scans `repo/assets/js/pages/events.js`, so no `events:*` key can be listed or
edited by a director (INT-307). His 28 Aug 2026 ruling is that nothing should be locked; he confirmed this item
for the queue on 3 Oct 2026.

### Build
1. Make the copy-index generator read `repo/assets/js/pages/events.js`, and every other page file it skips.
2. Assert which source files the generator read, not only its total key count.

### Accept
- The regenerated index lists `events:` keys, decoded, not by a raw grep of the encoded file.
- The Hidden text pane in Admin lists the Events page's strings, and one edit to an Events string survives a reload.
- Every other generated file checksums identical to HEAD except the index.

### Files
`repo/assets/js/copy-index.js` · `repo/scripts/fold_preview.py` · `ops/build_public.mjs` · `tools/make_map.py`

### Lane
CAREFUL

---

## SK3OCT-3 · Three defects the standard linters found on 3 October 2026

### Why
Nicholas queued all three on 3 Oct 2026. Found by stylelint and ESLint run from the container (INT-354–356).

### Build
1. **Dropped heading size.** `repo/assets/css/intranet.css`, the `@media (min-width:760px)` rule for
   `.dp-area .dp-sech-mid h2`, reads `clamp(1.75rem,1.3rem+1.3vw,2.1rem)`. CSS requires spaces around `+` inside
   `clamp`, so the browser drops the declaration. Write `1.3rem + 1.3vw`. This is a visible change: the heading
   grows at 760px and wider. Judge the rendered page before and after; if the larger size is wrong, delete the
   rule instead and say so.
2. **Dead edit-mode guard on the Events page.** `repo/assets/js/pages/events.js`, the rail button click handler,
   checks `typeof editing === "function"`. `editing()` is declared inside the `app.js` wrapper function and is not
   exported, so the guard is always false and a click in edit mode opens the event details instead of being
   ignored. Use the published global, `window.EDIT_LAYER && EDIT_LAYER.editing()`, or whatever `app.js` already
   publishes — grep before choosing. Grep `pages/` for every other `typeof <name> === "function"` guard and check
   each name the same way.
3. **Orphaned comment tail.** `repo/assets/css/components.css`, two lines ending `...Nothing here referenced them. */`
   with no opening `/*`, glued onto a duplicate `.evr-cell .dn` rule. Delete the two comment lines and the
   duplicate rule.

### Accept
- `CSS.supports("font-size","clamp(1.75rem, 1.3rem + 1.3vw, 2.1rem)")` is true and the computed h2 size at 1280px
  differs from 1.75rem; a screenshot at 390px and 1280px was looked at.
- With the editor on, clicking a rail button on the Events page opens nothing; with it off, it opens the details.
- stylelint's `function-calc-no-unspaced-operator` and `no-duplicate-selectors` counts each fall; ESLint's
  `no-undef` count falls.
- `npm run check` stdout read, not its exit code.

### Files
`repo/assets/css/intranet.css` · `repo/assets/css/components.css` · `repo/assets/js/pages/events.js`

### Lane
SMALL

---

## SK3OCT-4 · Browser checks: one saved sign-in, and the role inventory from ariaSnapshot

### Why
Nicholas chose on 3 Oct 2026 to adopt these two Playwright features before considering a move to its test runner.

### Build
1. **Saved sign-in.** Where a check signs in to the Mock, sign in once per role, save `context.storageState()` to a
   file under `_run/` (never committed; add it to `.gitignore`), and start each later context from it.
2. **Role inventory.** Where a check walks the DOM by hand to list controls and their names, compare its output with
   `locator.ariaSnapshot()` on the same page. Replace the walker only where the two agree, and record any difference.

### Accept
- Each changed check reports the same findings, by count and by text, before and after, on the same tree.
- One planted break per changed check still fails it.
- `git status` shows no saved sign-in file.

### Files
`ops/check.mjs` and the `ops/suite_*.mjs` files that sign in or walk the DOM — find them by grep.

### Lane
CAREFUL

---

## SK3OCT-5 · Read-only study: would CSS cascade layers end the selector-order problem

### Why
Nicholas asked for a study only, on 3 Oct 2026. stylelint reported 694 `no-descending-specificity` findings over
14,851 lines of CSS. Cascade layers (`@layer`) set which group of rules wins by declared order instead of by
selector strength.

### Build
Change nothing in `repo/`. Write the study to `_run/layers-study-<date>.md` covering: which stylesheets
would map to which layer; how many of the 694 findings a layer order would settle; which rules depend on winning by
strength today and would break; whether every browser members use supports `@layer` (check Baseline); and what
the change would touch, named by file and rule count.

### Accept
- The study names a recommendation and what would be lost by it, as a question for Nicholas.
- `git status` shows no change under `repo/`.

### Files
None changed. Reads `repo/assets/css/*.css`.

### Lane
SMALL
