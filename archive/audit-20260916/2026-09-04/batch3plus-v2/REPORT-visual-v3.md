# Lane V3 — the whole site, looked at

**What this is.** Every address in `gates/routes.json`, plus every admin pane the build dispatches
and every training module the registry names, walked at 390 / 768 / 1024 / 1280 as the demo super
and as the demo member, photographed, measured, and then **looked at**. Findings are ranked by how
many members meet them and how obviously wrong they look. Nothing under `repo/`, `netlify/`,
`gates/` or `ops/` was changed; the only writes are in `out/v3/`.

---

## What I walked

| | |
|---|---|
| Addresses | **81** — the 66 in `gates/routes.json`, plus `#/signin`, the four `external` modules the registry names (`workshop-guide`, `workshop-request`, `workshops-view`, `craft-nights`), the two hidden training tracks (`competencies`, `phishing`), the six compliance sections not already listed (`overview`, `eligibility`, `programming`, `documentation`, `space`, `reporting`), `#/module/resources`, and `#/module/workshops` |
| Widths | **4** — 390, 768, 1024, 1280 |
| Principals | **2** — `director@wisc.edu` (super) and `volunteer@wisc.edu` (member) |
| Renders | **648** (81 × 4 × 2), every one full-page screenshotted and measured in the same pass |
| Extra captures | 20 signed-out screens (sign-in, sign-in with a wrong password, `#/notice`, `#/home`, `#/module/legal` at all four widths) and 24 hero captures with the type hidden, for the contrast measurement |
| Screenshots kept | **694**, 499 MB, under `out/v3/shots/` |

Evidence: `out/v3/shots/<principal>/<width>/<slug>.png`, `out/v3/shots/signedout/`,
`out/v3/shots/hero/`. Measurements: `out/v3/data/results.json` (per render), `probe2–probe9.json`.
Harness: `out/v3/walk.mjs` + `out/v3/measure.js`; contact sheets `out/v3/sheets390/`,
`out/v3/sheetsW/`, crops `out/v3/tiles/`.

**Addresses that do not exist.** `#/module/workshops` paints Page Not Found at all four widths for
both principals. It is not in `gates/routes.json` — I invented it from the registry's
`workshops-view` id and it is not an address. Nothing else 404s: all 66 manifest addresses paint.

**What came back clean, and is worth saying.** Zero console errors and zero page errors across all
648 renders. Zero horizontal page scroll: `documentElement.scrollWidth` equals the viewport at every
address and every width, including 390. Real keyboard focus rings on all 40 tab stops I walked at
each of the four widths (`Tab`-driven, so `:focus-visible` applies) — no control reached the
keyboard without a ring, and no element carries a positive `tabindex`. `--sticky-h` tracks the real
sticky height exactly (112px at 390/768, 109px at 1024/1280, measured against the rendered header +
sub-nav), so `html{scroll-padding-top}` lands anchors and focus below the header rather than under it.

**The other two lanes.** Icons on their own line and icon spacing (`repo/assets/js/app.js` icon
call sites; visible on `#/account`'s "Change Password", "Intranet Walkthrough" and "Sign Out"
headings, where the glyph is flush against the word) is **V1's**. Text stopping short of its
container is **V2's**. I have not counted either below.

---

## The findings, ranked

### 1 — The area pages' count badges escape their tiles and stack in empty space
**`#/area/business`, `#/area/engagement` · 390 / 768 / 1024 / 1280 · member and super**
CSS path `main#view.dp-area > … > div.dp-mods > a.dp-mod > span.card-badge`.
Measured: on `#/area/business` at 1280 the three badges are at x=1163, x=1164, x=1164, all at y=162,
with `offsetParent = MAIN#view` and `parentElement A.dp-mod` computed `position: static`. As a member
they read 2 / 1 / 1; as a super, 4 / 1 / 1. They are stacked exactly on top of one another, so one
badge is visible and the rest are underneath it.
**What a member sees:** a red circle with a number in it floating in the page background above the
directorate photo, attached to nothing, on two of the six area pages, at every width.
**File that would have to change:** `repo/assets/css/intranet.css:718` — `.area-card,.res{position:relative}`
is the hand-kept list of things a `.card-badge` may be positioned against, and `.dp-area .dp-mod`
(declared at `repo/assets/css/intranet.css:6485`) is not in it. The badge itself is
`repo/assets/css/intranet.css:711–717`; the tile is emitted at `repo/assets/js/app.js:16943–16947`.

### 2 — The resource finder silently drops one or two tags from almost every card
**`#/resources`, `#/resources/c/mental_emotional_health`, `#/resources/s/food`, `#/module/resources` · all four widths · both principals**
CSS path `ul#find-list.rs-d-compact > li.rs-card > div.rs-tags`.
Measured: the box is 30px tall and holds 58px of chips with `overflow:hidden`, on **11 of the 12**
cards in the default list. Every `On Campus` tag and every `Badger Supports` tag falls on the second
row and is invisible — e.g. *Badger Supports Craft Nights* shows `Community & Involvement`, `Free`
and hides `On Campus`, `Badger Supports`; *Housing Hub* shows `Housing`, `Free`, `On Campus` and
hides `Badger Supports`.
**What a member sees:** a card that does not say it is on campus while they are filtering for on
campus, and not one of the seven Badger Supports resources labelled as one — under a card that is
titled "Badger Supports Resources 7". There is no "+2" and no ellipsis; the tags are simply not there.
**File:** `repo/assets/css/intranet.css:7020` — `.rs-d-compact .rs-tags{gap:5px;max-height:30px;overflow:hidden}`.
The block comment above it (`:7005`) says "settle the tags to one row"; the implementation settles
them by cutting them off.

### 3 — White hero type on photographs, measured, and two of the six fail
**`#/area/executive` at 390; `#/area/spill` at 1024 and 1280 · both principals**
Method: the type was hidden, the hero photographed on its own, and white measured against the
background pixels inside each text rect (`out/v3/shots/hero/*_bare.png`, script in this report's run).
"Worst" is the 2nd-percentile brightest background pixel under the text.

| address | width | element | size | worst | needs |
|---|---|---|---|---|---|
| `#/area/executive` | 390 | `h1` "Executive" | 27.1px | **2.54:1** | 3.0 |
| `#/area/executive` | 390 | intro paragraph | 16.8px | **3.80:1** | 4.5 |
| `#/area/spill` | 1280 | `h1` "Badger SPILL" | 36px | **1.82:1** | 3.0 |
| `#/area/spill` | 1280 | intro paragraph | 16.8px | **2.57:1** | 4.5 |
| `#/area/business` | 390/1280 | `h1` | 27.1/36px | 3.10 / 3.38 | 3.0 (tight) |
| `#/area/wellness` | 390 | `h1` + intro | 27.1/16.8px | 3.55 / 5.49 | 3.0 / 4.5 (tight) |

**What a member sees:** on Executive, "Executive" and the first two lines under it sit on pale pink
charms and are hard to read. On SPILL at a laptop width, the sentence *"Anonymous written peer
support for UW–Madison students, answered by a trained peer within 24 hours."* runs straight into
the cartoon cow and across the white "BADGER SPILL" lettering.
**File:** `repo/assets/css/intranet.css:6162` (the shared `.dp-scrim`, `rgba(20,18,18,.10)` at the
top) and `repo/assets/css/intranet.css:7355–7360` (the SPILL-only scrim and `max-width:46ch`). The
comment at `:7346–7352` states this exact collision was fixed and measures white "over 12:1"; the
median is 12.21:1 and the worst case is 2.57:1, so the fix holds for the middle of the sentence and
not for its end.

### 4 — Every Executive team card shows the same photograph
**`#/area/executive` · all four widths · both principals**
`repo/assets/js/app.js:18291` — `photo("exec:"+q.id+":photo", (p && p.photo) || hero, "", name || role)`.
When a post-holder has no photograph the fallback is `hero`, the directorate's own decorative
picture. Measured: all four cards carry the identical base64 image with four different `alt` values
("Executive Director", "Marlowe Brennan", "Billie Duffy", "Sasha Castellanos").
**What a member sees:** on a phone, the same 370px-tall photograph of keychains four times in a
column, once per person — and the same people appear on `#/module/people` as monogram circles, so
two screens describe the same roster two different ways.
**File:** `repo/assets/js/app.js:18291`.

### 5 — "Not Set" is rendered as a person's name
**`#/area/executive` · all four widths · both principals**
`span.dp-person-n` inside `div.dp-person.dp-person-unset` renders the literal string `Not Set` above
the role "Executive Director", with a portrait above it, in the first card of "Your Executive Team".
**What a member sees:** a team member called Not Set.
**File:** `repo/assets/js/app.js:18295`. (The fallback is deliberate and editable — the defect is
that an unfilled post is drawn as a person rather than as an empty post.)

### 6 — Type below the site's own 14px floor, on 67 of the 81 addresses
**All four widths · both principals · 39 distinct offenders, 1,716 measured instances**
`repo/assets/css/tokens.css:298` says `--fs-1` (11.5px) is "LEGACY. Below every floor. Do not use in
new work"; `:300` says the same of `--fs-3` (13.4px). The five widest-spread offenders:

| size | selector | addresses | example |
|---|---|---|---|
| 13.4px | `.res-index li a` (home's resource category links) | 44 | "Mental Health & Wellbeing" |
| 13.4px | `span.card-badge` | 34 | the outstanding-work counts |
| 13.4px | `p.ann-when` / `span.ann-author` | 33 | "Demo Director · 9/4/2026" |
| 13.4px | `.sticky .tel` (the urgent-support phone numbers) | 32 | "608-265-5600" |
| 11.5px | `.rs-card .rs-tag`, `.req-state`, `.acct-k`, `.rk-word` | 4 / 2 / 1 / 2 | "Free", "Not Started", "Pronouns" |

**What a member sees:** the phone number on the crisis-support card, on every page that carries the
card, is smaller than the site says its own body text may be.
**Files:** `repo/assets/css/intranet.css:1237` (`.sticky .tel`), `:454` (`.ann-when`), `:715`
(`.card-badge`), `:1206` (`.res-index li`), `:4768` (`.rs-card .rs-tag`), `:1609` (`.req-state`),
`:1771` (`.acct-k`); the tokens themselves at `repo/assets/css/tokens.css:298` and `:300`.

### 7 — The fixed "Edit" button parks on top of whatever is under it
**Every address · every width · super and director only (a member never sees it)**
`.edit-fab{position:fixed;right:20px;bottom:20px;z-index:60}`. Measured at 390 on `#/home`: the pill
covers the right-hand third of the site search field including its border and its tap target. Across
the walk it also lands on a peer-support card's arrow button (`#/area/wellness`), the "Confirm New
Password" show-password control (`#/account`), an event title (`#/area/spill`, "Student Supporter
check…"), a chip row (`#/module/report`) and the footer's "Privacy, Terms & Accessibility" link
(`#/module/craft-nights`).
**What a director sees:** a black lozenge sitting inside the search box on a phone, with no way to
tell whether a tap there searches or opens the editor.
**File:** `repo/assets/css/intranet.css:687–691`. The page only makes room for it once editing is
already on — `body.el-editing{padding-bottom:96px}` at `:699` (and `:2404`).

### 8 — The sign-in card's landmark drawing runs through the Sign In button
**`#/signin`, signed out · 390 and 1280 · every member meets this screen**
At 1280 the Memorial Union line drawing crosses the "Keep me signed in on this device" row and shows
through above and below the red Sign In button, its columns visible on both sides of it. At 390 in
the wrong-password state the same drawing is crushed into a ~20px band of disconnected marks between
the button and the card's bottom edge, beside the caption "Observatory".
**What a member sees:** a broken-looking scribble under (and behind) the button they are about to press.
**File:** `repo/assets/css/intranet.css:4219–4225` — `.signin-screen .signin-formcol{overflow:hidden}`,
whose own comment says "it is what crops the landmark at the bottom edge"; the watermark's size and
opacity at `repo/assets/css/components.css:788–793`.
Evidence: `out/v3/shots/signedout/signin_1280.png`, `signin_error_390.png`.

### 9 — A stray 1×26px bar hangs on its own line on the Events page
**`#/events`, `#/events/evseed1` · 390 · both principals**
`<span class="ev-tbdiv" aria-hidden="true"></span>`, measured 1×26px, background `rgb(232,224,212)`,
at (18, 426) — between the List/Month toggle and the filter chips, on its own line, because the
toolbar wraps at 390 and the divider wraps with it.
**What a member sees:** a short vertical tick floating in the white space on the busiest page after Home.
**File:** `repo/assets/js/pages/events.js:635` (the span is added unconditionally in list view);
styled at `repo/assets/css/components.css:1755`.

### 10 — The Instagram panel is an empty box for twelve seconds
**`#/area/engagement` and `#/home` · all four widths · both principals**
`div#ig-viewer` measures 359×420 at 390 and holds only an empty `#ig-embed-slot`. Measured with the
panel scrolled into view: still empty at 0s, 2s, 5s and 9s; the "Unable to Load Instagram / Open
Instagram Profile" fallback appears at ~12s, which is `IG_GIVEUP_MS` (`repo/assets/js/app.js:16315`).
**What a member sees:** a heading that says "Instagram", a link that says "Open Instagram →", and a
large empty bordered rectangle between them for twelve seconds.
**Unmeasured:** this was measured in the folded preview, where instagram.com is unreachable. On the
live site a reachable embed fills the box sooner; the twelve-second empty state is what a member on a
slow or blocked network gets, and that path is real either way.
**File:** `repo/assets/js/app.js:16315` (the give-up allowance) and `:15796–15800` (the reserved slot,
which is drawn with nothing in it).

### 11 — Admin ▸ Training ▸ Training Pages draws an empty 56×56 tile in every row
**`#/admin/trainingpages` · all four widths · super only**
Measured: `<span class="trn-tile"></span>` — literally empty — 56×56, background `rgb(250,241,220)`,
one per row, eight rows. The same class is filled with the module's drawing at the other call site
(`repo/assets/js/app.js:29709`, `'<span class="trn-tile">' + (mark ? '<img …>' : "") + "</span>"`),
and `repo/assets/css/training.css:83–85` styles an `img` inside it that this call site never emits.
**What a super sees:** a column of blank coloured squares where every other training screen shows a
picture.
**File:** `repo/assets/js/app.js:29981`.

### 12 — One training step's icon slot is empty while the others hold a book
**`#/module/training`, `#/home`'s training card, and the admin person plan · all widths · both principals**
Measured: of the four requirement rows, three render `<span class="item-check locked"><svg><use href="#i-book"></use></svg></span>`
and the `brand` row ("Brand and Style Basics") renders `<span class="item-check">` with empty inner
HTML, in a 44×44 box that the stylesheet draws as a dashed square.
**What a member sees:** one step in their training list has an empty dotted box where the others have
an icon — it reads as a picture that failed to load.
**File:** `repo/assets/js/app.js:27650–27651` — the fallback chain
`ownIcon ? … : (r.done ? i-check : (hasModule ? i-book : ""))`, whose last branch is the empty string,
and whose comment says so ("an empty box when there is neither").

### 13 — The area pages end with a column of empty space up to 873px tall
**All six area pages · 1024 and 1280 · both principals**
`.dp-cols` is a fixed two-column grid (`746px 326px` at 1280). Measured: `#/area/programs` — main
column 733px, rail 1606px, so 746 × 873px of page is empty; `#/area/engagement` — main 1588px, rail
895px, so 326 × 693px is empty; `#/area/executive` 358px apart, `#/area/wellness` 199px,
`#/area/business` 89px.
**What a member sees:** the page runs out on one side and keeps going on the other, ending in a large
blank block.
**File:** `repo/assets/css/intranet.css:6651`.

### 14 — Home's Announcements card holds ~400px of dead space
**`#/home`, `#/` · 768 / 1024 / 1280 · both principals**
The card is stretched to the height of "Coming Up" beside it and its footnote ("3 Most Recent
Announcements") is bottom-anchored, so with one announcement seeded there is a ~400px empty gap
between the announcement text and the footnote. Measured at 768: text ends at y≈1055, footnote at
y≈1405.
**What a member sees:** a mostly empty card, on the first screen of the site.
**File:** `repo/assets/css/intranet.css:2395` — `#ann-home > p.muted:last-child{margin-top:auto}` — plus
`:2384`, which makes the card a stretched flex column, and `repo/assets/js/app.js:16492`, which emits the note.

### 15 — The notice's scroll panel cuts a line of type through the middle
**`#/notice` · 390 (worst) and all widths · both principals**
`.notice-doc{max-height:min(52vh,40rem);min-height:14rem;overflow-y:auto}` — at 390 that is a 468px
window on a 34,000px document, and the panel's bottom border falls through the middle of a line of
glyphs with no scrollbar, fade or "more below" affordance in the rendered screenshot.
**What a member sees:** the privacy notice's text sliced horizontally in half at the bottom of a box.
This is a scroll region by design, so the complaint is the hard mid-glyph cut and the missing
affordance, not the scrolling.
**File:** `repo/assets/css/intranet.css:3964–3974`.

### 16 — The four link-out module pages are one card and a page of nothing, and all four buttons say the same wrong thing
**`#/module/style-guide`, `#/module/workshop-guide`, `#/module/workshop-request`, `#/module/workshops-view`, `#/module/craft-nights` · all widths · both principals**
Measured: the whole page is 900px tall at 390 (one viewport) with a 328px card at the top and ~370px
of empty page above the footer. Every one of them ends with a red button reading **"Open the guide"** —
including "Request a Workshop" (which opens a form) and "View Craft Nights" (which opens a dates page).
**What a member sees:** a page that looks like it failed to finish loading, with a button that
describes somebody else's destination.
**File:** `repo/assets/js/app.js:19445` — `edt("module:" + m.id + ":cta", "Open the guide")`. The key is
per-module, so a director *can* reword each one; the shipped default is the same sentence for all five,
and nothing on the screen says it is wrong.

### 17 — The search-hint chip row wraps to a single orphan at 768
**Every address · 768 only · both principals (35 measured instances across 32 addresses)**
`div#findhint.findhint` lays out 5 chips on the first line and 1 on the second ("Brand and Style
Guide" alone).
**What a member sees:** a tidy row of five buttons and one stranded beneath it, on every screen.
**File:** `repo/assets/css/intranet.css:2322` — `.findhint{display:flex;flex-wrap:wrap}` with no rule
for the last line; the row needs either a chip width that admits six at 768 or a sixth that is not shown.

### 18 — Tap targets under 24px at 390
**32 addresses · 390 · both principals (43 measured instances)**
`section.area-card .dir-foot > a.area-more` ("Open →") is 63×23px on Home's six directorate cards;
`li.rs-card .rs-foot .rs-tel > a` (the phone number) is 96×22px on the resource cards.
**What a member sees:** a thumb-sized miss on the one control that opens a directorate.
**File:** `repo/assets/css/intranet.css:706` already gives block links a `min-height:24px` — the two
above are not in that selector list.

### 19 — Admin event rows truncate the title and the sub-line at 768 and 1024
**`#/admin/events`, `#/admin/eventweekly` · 768 / 1024 · super**
Measured with `text-overflow: ellipsis`, so nothing is silently lost, but nine of the eleven rows
show a title cut mid-word ("Tuesday peer support gr…", "Student Supporter Traini…", "Student
Supporte…") and the line beneath it cut as well ("Peer support group · Student A…"), while the row's
right-hand third holds a status pill, an Edit button and a "…" menu.
**What a director sees:** a list where they cannot tell two similarly-named events apart.
**File:** `repo/assets/css/components.css:2859` — the `.ev-evrow` grid.

### 20 — The event date band staircases its start and end times
**`#/events`, `#/events/evseed1`, `#/events/past` · all widths · both principals**
The band prints the day and date on the left and the start time on the right, then the end time on a
second line right-aligned under the start time — so a card reads "SUN **6** SEP · 6:30 PM" / "to 7:45
PM" with the second line pushed to the right of the first.
**What a member sees:** the times of an event on two lines that do not line up with each other.

### 21 — A label 5px out of vertical centre from its field
**`#/admin/addperson` · 768 / 1024 / 1280 · super**
`div#ap-req > div.frow > label.k` ("Email*") sits 5px above the vertical centre of the input it labels.
**File:** `repo/assets/css/components.css:389` and `:396` — `.frow > .k` and the two-column `.frow` grid.

### 22 — Two spellings of the same word, adjacent, in one card
**`#/module/compliance` · all widths · both principals**
The card heading is "**Acknowledgement**" and the line under it is "76 sections remaining before
**acknowledgment**."
**Files:** `repo/modules/compliance.json` (`ackTitle: "Acknowledgement"`) and `repo/assets/js/app.js:26151`
(`"{n} {word} remaining before acknowledgment."`). The same file also carries
`ackNote: "Acknowledgment is self-reported…"`, so the two spellings are two lines apart in one card.

### 23 — Two clock formats for the same kind of thing
**`#/events` prints "6:30 PM"; `#/area/spill` prints "Fri · 17:00–18:00" for the same event list**
**What a member sees:** the SPILL page tells the time differently from the Events page.

### 24 — Two label conventions, 100px apart, in one form
**`#/module/shoutouts` · all widths · both principals**
"Who Is This For?" (title case) sits directly above "What would you like to recognize?" (sentence case).

### 25 — `#/events/evseed1`'s event sheet clips its own header band
**`#/events/evseed1` · all four widths · both principals**
`div.ev-sheet-band` holds 372px of content in a 366px box with `overflow:hidden` and no ellipsis. Six
pixels, on the right edge of the coloured band; visible as a hairline cut rather than as lost words.

### 26 — Admin ▸ Training Pages: the on/off control does not say which one is on
**`#/admin/trainingpages` · all four widths · super**
"Shown — members see it listed" and "Hidden — members do not see it listed" are two identically sized
boxes; the selected one differs only by a 2px darker border. At 390 the two boxes stack and read as
two buttons with no state.
**Unmeasured:** I did not compute the border contrast ratio between the two states, only observed
that the fill, size, type and position are identical.

---

## The general rules behind them

Each of these is what the site would have to do differently for a whole family to become impossible,
rather than for one instance to be fixed.

1. **A rule that positions something absolutely must create its own positioning context in the same
   rule.** Finding 1 exists because `.card-badge{position:absolute}` lives in one place and the list
   of hosts it may be positioned against — `.area-card,.res{position:relative}` — lives in another,
   and is maintained by hand. Every new card type that grows a badge has to remember to join a list
   it cannot see. The fix that ends the family: the badge's own rule says
   `:has(> .card-badge){position:relative}`, or the component that emits a badge emits the
   positioning with it. **Then a badge can never be drawn against the page.**

2. **Clipping is never a layout decision on its own; something must say what was clipped.** Findings
   2, 15, 19 and 25 are all `overflow:hidden` (or a `max-height`) used as a layout tool. Where there
   is an ellipsis (19) the member knows; where there is not (2, 15, 25) the content is gone with no
   trace. The rule: `overflow:hidden` on a box that holds *content* (as opposed to decoration) is
   only allowed alongside an affordance — an ellipsis, a "+2", a fade, a scrollbar. A gate can check
   this mechanically: any element whose `scrollWidth`/`scrollHeight` exceeds its client box while
   `overflow` is hidden and `text-overflow` is `clip` is a finding. **That check would have caught
   every one of the four.**

3. **Contrast against a photograph is a measurement, not an assertion.** Finding 3 exists because the
   scrim was reasoned about and its worst case was never photographed. The comment at
   intranet.css:7346 states a measured 12:1 — which is true of the middle of the sentence and false of
   its end. The rule: **where type sits on an image, the check hides the type, photographs the
   background, and measures the brightest pixel inside the text's own rectangle.** That is four lines
   of Playwright plus a percentile, and it turns the site's largest class of "unmeasurable" into a
   number. It is the method used for this report; the capture is `out/v3/probe4.mjs` and the measurement is
   `out/v3/hero_contrast.py`.

4. **A fallback must be the same *kind* of thing as what it replaces.** Finding 4 substitutes a
   decorative photograph for a portrait, so five people become one keychain. Finding 5 substitutes a
   person's name for an empty post, so a post becomes a person. Finding 12 substitutes nothing for an
   icon, so an icon becomes a hole. The rule: **a fallback may be a smaller version of the thing, or an
   explicit absence, but never a different thing wearing its slot.** An unfilled exec post is drawn as
   an unfilled post; a person with no photograph gets initials (which `#/module/people` already does,
   from the same roster).

5. **A floor that is only written down is not a floor.** Finding 6: `tokens.css` names `--fs-1` and
   `--fs-3` legacy and says not to use them in new work, and they are used on 67 of 81 addresses. A
   comment cannot enforce anything. The rule: **the floor is a gate that reads the computed
   `font-size` of every element with its own text on every route at every width and fails on anything
   under 14px, with an exemption file that names each survivor and why.** That is the same shape as
   `gates/route-exemptions.json` and it is the only shape that holds. (The measurement already exists:
   `out/v3/measure.js` produced all 1,716 instances in one pass.)

6. **Anything `position: fixed` owns a piece of the screen and must be given it.** Finding 7: the
   editor FAB reserves 96px of page padding, but only once editing is switched on — that is, only
   after the collision has already been seen. The rule: **a fixed control reserves its footprint from
   the moment it is rendered, not from the moment it is used**, and nothing interactive is laid out in
   the rectangle it occupies. Same rule, same reason as the sticky header's `scroll-padding-top`,
   which this site already gets right and which is why nothing scrolls under the header (see the clean
   list above).

7. **Decoration must be clipped by a box it fits inside, or not clipped at all.** Findings 8 and 25:
   a drawing is placed and then a parent's `overflow:hidden` decides how much of it survives, so the
   result changes with the viewport and nobody chose it. `.lk-band`'s watermark
   (intranet.css:5991) is the counter-example done right — it is deliberately positioned
   `bottom:-14px` so the crop is the design. The rule: **if a graphic's visible extent depends on the
   parent's height, the graphic gets its own box with its own aspect ratio; a crop is a decision, not
   a side effect.**

8. **A separator has no meaning on a line of its own.** Finding 9: a divider is added to a wrapping
   toolbar as though it were an item. The rule: **separators are drawn by the container
   (`gap` + a border on the group, or `:not(:last-child)` borders), never emitted as siblings into a
   wrapping row** — a sibling separator survives the wrap and a container-drawn one cannot.

9. **A reserved space must show something from its first frame.** Findings 10, 11 and 14: a box is
   sized before its content exists (correctly — that is how layout shift is avoided) and then holds
   nothing, for twelve seconds, or for ever. The rule: **the empty state ships with the box, not with
   the failure path.** Whatever will eventually fill the space, the skeleton for it is drawn at the
   same moment the space is reserved — which the site already does elsewhere (`skelWatch`,
   `sk-slot`), so the rule is present and these three call sites are outside it.

10. **Two columns that are not the same length are two pages.** Finding 13: a fixed
    `746px 326px` grid with independently-flowing columns will always end unevenly, and the more
    content one side has the worse it gets. The rule: **either the rail is sticky (so the short column
    stays beside the reader), or the layout is a single flow at every width.** A grid whose columns
    can differ by 873px is not a two-column layout, it is two documents printed side by side.

11. **One label per destination.** Finding 16: five pages share one button word, "Open the guide",
    because the module type is `external` and the renderer has one string for the type. The rule:
    **the label comes from the thing being opened, not from the mechanism that opens it** — the same
    rule that already makes each module's title come from the registry rather than from its type.

12. **Where two screens show one fact, one of them is the copy.** Findings 4, 22, 23 and 24 are all
    the same shape: the roster rendered twice (photos here, initials there), one word spelled two
    ways in one card, one clock formatted two ways on two pages, one form's labels capitalised two
    ways. CLAUDE.md's rule 3 ("one copy of any fact") is written about predicates and message text;
    **it applies to formatting decisions too — a date format, a capitalisation convention, an avatar
    policy are facts about the site and belong in one function each.**

13. **A control's tap target is part of the control.** Finding 18: `intranet.css:706` already gives a
    named list of block links `min-height:24px`, and the two that matter most on a phone are not in
    the list. Same failure mode as rule 1 — a hand-maintained list of selectors that new components
    do not know to join. The rule: **the minimum target belongs to `.btn`, `a[href]` inside a card
    footer, and every element with a `role` — expressed as a floor on the base, with opt-outs, not a
    ceiling assembled from opt-ins.**

---

## What I could not measure, and why

- **The live Instagram embed (finding 10).** Measured only in the folded preview, where
  `instagram.com` is unreachable, so I measured the failure path (12s to the fallback) and not the
  success path. Whether a member on a working network sees the box fill in under a second is
  **unmeasured here**.
- **The exact contrast of the two "Shown / Hidden" states (finding 26).** I confirmed the two boxes
  are identical in fill, size, type and position and differ only by border weight; I did **not**
  compute the border contrast ratio, so how visible the selected state is at a glance is unmeasured.
- **Text on the page's own background gradients.** 132 elements reported as
  `CONTRAST-UNMEASURABLE` because an ancestor carries a `background-image`. Of these, the great
  majority are the body's cream-to-cream `linear-gradient(color(srgb …))` and its dot texture, which
  my style-based walker cannot resolve to a single colour. They are dark text on cream and are
  visually fine, but **the ratios are unmeasured**; the pixel method used for the heroes (rule 3
  above) would settle them and I did not run it on all 132.
- **`.rf-mapstrip > span.rf-strip-lbl` ("Open the Map") on the resource finder.** White-ish text on a
  horizontal gradient over a map image, at all four widths on four addresses. **Unmeasured** — it is
  the one place where the gradient is genuinely part of the design rather than a wash, and it needs
  the pixel method.
- **Hover and active states.** The whole walk is at rest. No hover, no `:active`, no drag. Anything
  that only goes wrong under the pointer is **unmeasured**.
- **Anything behind a click.** The walk navigates by hash. Dialogs that open from a control (the
  quiz overview and payroll quiz, `events:empty`, `resources:filtered`, `resources:empty` — the five
  pseudo-routes `gates/routes.json` lists under `states`), the search overlay, the map overlay, the
  admin wizards past their first pane, and the walkthrough itself are **not in this report**. The one
  exception is `#/events/evseed1`, which opens its sheet from the address.
- **The real server.** Everything here is the folded preview and its Mock. Screens whose content
  comes from the function — a roster imported from a workbook, a real announcement with a picture, a
  training record with data in it — were measured with demo seed content only, so **how they look
  full is unmeasured**.
- **Print.** `intranet.css:1374` has a print stylesheet. Not walked.
- **Reduced motion, forced colours, and zoom.** The context sets `reducedMotion: 'reduce'`; forced
  colours and 200% zoom are **unmeasured**.

---

## Count

**26 findings.** Nine of them (1–9) are things a member or a director meets on a page they use every
week, and the first two are visible at a glance without being told where to look.
