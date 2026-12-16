# Lane V2 — text that stops short of its container, and the dead space beside it

**Base commit `fe73aab`** ("Base: integration tip 1b527e4 (54 commits on 4b25af8)"), branch
`lane-v2`, tree `/home/claude/v2`. Two commits on top of it. Nothing pushed, nothing deployed.

Everything below is a rendered measurement taken in headless Chromium against the folded
preview. No number here was read off a stylesheet.

---

## 1 · What was measured, before anything was changed

`out/v2/probe-width.mjs` walked **every one of the 66 addresses in `gates/routes.json`, at
1280, 1024, 768 and 390, signed in twice** — once as the demo super (`director@wisc.edu`) and
once as a demo member (`volunteer@wisc.edu`). 528 address/width/account measurements, **0
errors**. For every text-bearing element it recorded the rendered border-box width, the
parent's **content-box** width, the gap between them, the longest line actually drawn, the
computed `max-width`, whether the element shares its row with anything, and the characters
that fit. Raw JSON: **`out/v2/width-measurements.json`** (21.4 MB); ranked derivative
`out/v2/width-measurements-ranked.json`; the analysis that produced the tables below is
`out/v2/analyse.mjs`, its output saved at `out/v2/ranked.txt` and `out/v2/ranked-table.txt`.

**The member account is `volunteer@wisc.edu`, not `demo@wisc.edu`.** `demo@wisc.edu` is seeded
`mustChange: true` and is forced through a password change before it can reach a page, so it
cannot walk a route list. `volunteer@wisc.edu` is the other seeded member and reaches every
address.

### How the threshold was chosen

The brief suggested "a gap over about 120px on a container wider than 700px". The walk says
the exact number does not matter, because the distribution has a real valley in it. Of the
2,588 blocks that wrap their own text, sit alone on their line, and live in a container wider
than 700px:

| gap | blocks |
|---|---:|
| 0–49px | 684 |
| 50–99px | 18 |
| 100–149px | 7 |
| 150–199px | 5 |
| 200–249px | 50 |
| 250–299px | 286 |
| 300–349px | 645 |
| 350–399px | 282 |
| 400–449px | 597 |
| 450–549px | 14 |

**Thirty observations out of 2,588 fall between 50px and 200px.** Either the container is
already at the reading measure (the 0–49 pile) or the text stops 200–520px short of it. Any
cut in that valley gives the same answer; 120px is the one used below.

### The count, before any change

**1,881 blocks over the threshold, on 26 addresses.** 940 of them at 1280px, 937 at 1024px,
4 at 768px, none at 390px. 957 seen by the super, 924 by the member — this is not an admin
defect, it is what a member reads.

---

## 2 · The ranked table, by screen

Each row is the width at which that address is worst, the number of blocks affected there
**per account**, the widest single gap, and the container and text box that produced it.

| # | Address | Worst at | Blocks | Widest gap | Container | Text box | Chars/line | Gap as % of container |
|---:|---|---|---:|---:|---:|---:|---:|---:|
| 1 | `#/module/legal` | 1280px | 119 | **442px** | 1072px | 630px | 62 | 41% |
| 2 | `#/module/legal/a11y` | 1280px | 119 | **442px** | 1072px | 630px | 62 | 41% |
| 3 | `#/notice` | 1280px | 118 | **392px** | 1022px | 630px | 62 | 38% |
| 4 | `#/module/design-system` | 1280px | 34 | **442px** | 1072px | 630px | 62 | 41% |
| 5 | `#/module/initiatives` | 1280px | 20 | **521px** | 1072px | 552px | 62 | 49% |
| 6 | `#/module/help` | 1280px | 19 | 413px | 1004px | 591px | 62 | 41% |
| 7 | `#/module/compliance` | 1280px | 9 | 431px | 1022px | 591px | 62 | 42% |
| 8 | `#/events` | 1280px | 6 | 319px | 914px | 595px | 62 | 35% |
| 9 | `#/events/evseed1` | 1280px | 6 | 319px | 914px | 595px | 62 | 35% |
| 10 | `#/module/compliance/communications` | 1280px | 3 | 497px | 1022px | 525px | 63 | 49% |
| 11 | `#/module/ai-policy` | 1280px | 3 | 442px | 1072px | 630px | 62 | 41% |
| 12 | `#/announcements` | 1280px | 2 | 471px | 1022px | 552px | 62 | 46% |
| 13 | `#/module/changelog` | 1280px | 2 | 431px | 1022px | 591px | 62 | 42% |
| 14 | `#/module/jobaids` | 1280px | 1 | 521px | 1072px | 552px | 62 | 49% |
| 15 | `#/area/spill` | 1280px | 1 | 513px | 1024px | 511px | **46** | 50% |
| 16 | `#/module/compliance/payroll` | 1280px | 1 | 497px | 1022px | 525px | 63 | 49% |
| 17 | `#/module/report` | 1280px | 1 | 470px | 1072px | 603px | 42 | 44% |
| 18 | `#/module/spill-ai-policy` | 1280px | 1 | 442px | 1072px | 630px | 62 | 41% |
| 19 | `#/area/business` | 1280px | 1 | 335px | 1024px | 689px | 62 | 33% |
| 20 | `#/area/engagement` | 1280px | 1 | 335px | 1024px | 689px | 62 | 33% |
| 21 | `#/area/executive` | 1280px | 1 | 335px | 1024px | 689px | 62 | 33% |
| 22 | `#/area/programs` | 1280px | 1 | 335px | 1024px | 689px | 62 | 33% |
| 23 | `#/area/wellness` | 1280px | 1 | 335px | 1024px | 689px | 62 | 33% |
| 24 | `#/admin/editlog` | 1280px | 1 | 184px | 735px | 552px | 62 | 25% |
| 25 | `#/admin/notice` | 1280px | 1 | 144px | 735px | 591px | 62 | 20% |
| 26 | `#/admin/people` | 1280px | 1 | 144px | 735px | 591px | 62 | 20% |

**The screenshot he sent is row 1, and it is the worst screen on the site.** Section 16 of the
Terms measures: paragraph 590.65px inside a card interior of 1004px — **413px of empty column,
41% of the card**, on every one of the document's paragraphs.

### It is one mechanism, not a scattering

Every single block in that table is capped by a `ch` value — the reading measure — resolved at
that element's own font size:

| Computed cap | Blocks | Addresses | What it is |
|---|---:|---:|---|
| 591px | 1,640 | 12 | `--maxw-read` (62ch) at the 14.4px sentence floor |
| 630px | 116 | 7 | 62ch at `--fs-lead` |
| 595px | 48 | 2 | 62ch on the event card's description |
| 689px | 20 | 5 | 62ch on the area-page hero paragraph |
| 552 / 525 / 657 / 676 / 602 / 511px | 57 | 9 | 62ch (46ch on `#/area/spill`) at other sizes |

**There is no stale hard-coded pixel width behind any of it.** `out/v2/tmp/hardpx.mjs` read
every rule in the two rendered stylesheets, kept the 333 that declare a literal-px
`width`/`min-width`/`max-width`, and checked which ones actually bind on a rendered element
inside `#view` at 390 and 1280. 179 bind. Every one is an icon, a checkbox, an avatar, a
screen-reader span, a date block, a progress meter or a design-system specimen. **Not one
literal-px rule sets the width of a text block on any address.**

---

## 3 · The same shape in the other direction

`out/v2/tmp/spill.mjs` walked all 66 addresses at all four widths asking the opposite
question: which boxes are **wider** than the space their parent gives them, with nothing
between them and the page able to scroll to the rest. 40 shapes. All but one are deliberate,
and each was opened and read before being called deliberate:

- `.ev-evmain .nm` / `.sub` on `#/admin/events` — up to 196px cut off. `text-overflow:
  ellipsis; white-space: nowrap`: a one-line row that says it is truncated.
- `label.sr-only > span` (six addresses) — the accessible-name pattern, 1px by design.
- `.home-ban` on Home — 1120px inside a 1072px parent, 24px past each side. That is exactly
  one `--gutter`: a deliberate full-bleed banner. Same for `.dp-lead .img-slot` on the area
  pages.
- `.dir-link` on Home — `padding:3px 6px; margin:0 -6px`, the hover pill bleeding so the text
  stays aligned.
- `.rf-mapstrip svg > g` on `#/resources` — a 3280px map inside a deliberate 78px-tall
  `overflow:hidden` strip.
- `.dp-note` on `#/area/engagement` — 3–4px, the sticky notes' `--tilt` rotation.

**No page scrolls sideways at any width, and that is not the reassurance it sounds like.**
`documentElement.scrollWidth` equalled the viewport on all 528 measurements — because
`intranet.css` sets `html,body{overflow-x:clip}`. The site cannot produce a horizontal
scrollbar; it produces silent clipping instead. That is why the one real finding below could
sit there unnoticed.

**Text spilling outside its own box:** 4 shapes site-wide, all of them the `#/admin/events`
ellipsis rows above. Nothing else.

---

## 4 · What I fixed, and why each was unambiguous

### `0008595` — the one wide table that was not in a scroller

`#/admin/import` → Column Requirements. Every other `<table class="admin">` in `app.js` is
wrapped in `<div class="table-scroll">`; this one sat bare inside `.hdr-key`.

| | 390px | 768px | 1024px | 1280px |
|---|---|---|---|---|
| before | box 296px, table **490px**, 194px past the edge, scrollable ancestor **NONE**, last cell right edge at 538px (148px outside the screen), reachable: **no scroller at all** | fits (639px) | fits (606px) | fits (702px) |
| after | box `.table-scroll` 296px, table 490px, scroller **`.table-scroll`**, reachable: **yes — scrolled fully into view** | unchanged | unchanged | unchanged |

The whole "Also accepted as" column was thrown away on a phone with nothing to reach it by.
Unambiguous because the site already has exactly one idiom for a wide table and eight tables
use it; this was the ninth, and it was the only one that lost content.

**Mutation test:** with the change stashed and the preview refolded, 390px goes back to
`scroller: NONE` and `"no scroller at all"`; unstashed and refolded, the scroller and the
reachable last column come back. Probe: `out/v2/tmp/import_table.mjs`.

### `04c516d` — four comments beside width rules that named a value or a line the code does not have

A member sees nothing change. Each was verified against the file and, where it states a
number, against the render:

| Comment | Said | Is |
|---|---|---|
| `intranet.css:7358` | the SPILL intro is "52ch" | the rule under it is `46ch`; **measured 511.02px at 1280 = exactly 46ch**, right edge 535px into a 1072px frame, inside the scrim's dark end at 557px. 52ch would be 577.69px, ending at 601px — past it. The code was right. |
| `intranet.css:1094` | `base.css:117` puts the reading measure on every `<p>` | `base.css:117` is `input, button, textarea, select { font: inherit }`; the rule is `base.css:138` |
| `intranet.css:2319` | `components.css:1740`'s 340px input cap | 1740 is a comment above `.ev-toolbar`; the cap is `components.css:2128` |
| `intranet.css:2350` | `.card-dated`'s 84/94 widths at `components.css:657-658` | 657-658 is prose about opacity; the widths are `components.css:700-701`. **Measured:** `.home-ev .date-block` renders 84px at 390 and 94px at 1280, as claimed |

`README.md`: "Where a document and the code disagree, the code is the fact. Fix the document in
the same session you find it wrong."

**Nothing else was fixed, and that is a finding.** Every other block in the ranked table is the
reading measure doing exactly what `tokens.css` says it does. Applying A or B anywhere before
he has seen the preview would be the error the brief names.

---

## 5 · What is left for his ruling

**`out/v2/WIDTH-PREVIEW.html`** — one file, no server, opens anywhere.

Two real screens, each rendered three times, each labelled, with four measured numbers printed
under every render: characters per line, the text column, the card interior, and the empty
band beside the text as pixels and as a percentage of the card. A width switcher does 320 /
390 / 768 / 1024 / 1280, and a toggle shades the dead column so it can be seen rather than
described.

At 1280 the file reports, measured live in the page:

| | Today | Option A | Option B |
|---|---|---|---|
| **Terms §16** | 591px text in a 1004px card, **413px empty (41%)**, 69 chars/line | 591px in 591px, **0px empty**, 69 chars/line | 1004px in 1004px, 0px empty, **117 chars/line** |
| **Initiatives** | 591px text in a 1022px card, **431px empty (42%)**, 80 chars/line | 591px in a 676px card, 85px empty (13%), 80 chars/line | 1022px in 1022px, 0px empty, **135 chars/line** |

- **A** is one declaration: `.card.legal-doc, .card.init-card { max-width: fit-content }`. No
  magic number — the card shrinks to the widest thing it holds, and that is a paragraph
  already capped at the reading measure, so the measure stays the single source of the width.
  Line length is unchanged, exactly.
- **B** is one declaration: `p, .t-lead { max-width: none }`. Lines go to 117–135 characters,
  which is 1.6–1.8× the top of the 45–75 band, on the longest documents on the site.
- **A leaves 85px on the Initiatives card** because that card's widest child is its lede, set
  in larger type, and 62 characters of larger type is a wider column. Worth seeing before
  ruling; the preview says so on the page.
- **At 390 and 320 all three are identical.** The card is narrower than the reading measure
  there, so neither cap binds. This is a laptop-and-desktop defect only.

Both options are classified **Direct** in the preview's grounding block: one CSS declaration
each, no action, no stored data, no JS, no migration.

`python3 tools/preview_check.py out/v2/WIDTH-PREVIEW.html` → **no P0s**; 2 P1 "hardcoded
colour", both in the harness's own `--v2-*` declaration block, which lives in the outer
document where `tokens.css` does not exist and is never ported. The reason is written into the
file above the block.

---

## 6 · unverified

- **The live site was not measured.** Everything is the folded preview in headless Chromium.
  The typefaces are the repo's own embedded `.woff2` files (`fonts.css`), which is what
  production serves, so the pixel values should transfer — but I did not open
  `home.badgersupports.org` to confirm it.
- **Demo content only.** The gaps are proportions of a container and would hold for any text,
  but a specific real section could wrap differently from a seeded one.
- **Two accounts.** Super and member. No advisor or other tier was walked, and no
  edit-mode-armed state was measured: every number above is the read-only page.
- **The two options were rendered in an iframe harness, not applied to the app.** Neither has
  been exercised against edit mode, dialogs, the notice-signing panel or print. Applying
  either is a separate piece of work with its own measurement.
- **The import table's scroller was proved by setting `scrollLeft` programmatically**, not by
  a finger on a real device. Momentum scrolling and the scrollbar's visibility on iOS are
  unproven.
- **No gate anywhere in `gates/` asserts a width.** Nothing in the rig would have caught this
  defect and nothing will catch a regression of it. That is stated as a fact about the rig,
  not as work I did.
- Reduced motion has no case here: nothing in the preview animates.

---

## 7 · Decisions I made for you, and how to reverse each

1. **Threshold: a gap over 120px in a container wider than 700px.** Chosen because the
   distribution has a 30-observation valley between 50 and 200px, so any cut there gives the
   same answer. *Reverse:* `MINGAP=200 MINPW=600 node out/v2/analyse.mjs`.
2. **A block only counts if its own text actually wraps and it does not share its line.** A
   heading shorter than its box is not dead space, and a `Range` inside a flex box returns one
   rect per flex line, so an icon-plus-label button reads as "two lines" and is not one.
   *Reverse:* the two filters are four lines at the top of `out/v2/analyse.mjs`.
3. **Fixed the import table in the renderer (`.table-scroll`) rather than in CSS
   (`.hdr-key{overflow-x:auto}`).** Both render the same; the renderer keeps one idiom for
   wide tables instead of creating a second, per `CLAUDE.md` rule 3. *Reverse:*
   `git revert 0008595`.
4. **Corrected the four comments rather than the values they misstate.** In every case a
   rendered measurement says the code is right and the sentence is wrong. *Reverse:*
   `git revert 04c516d`.
5. **Used `volunteer@wisc.edu` as the demo member.** `demo@wisc.edu` cannot walk a route list.
   *Reverse:* the `ACCOUNTS` array at the top of `out/v2/probe-width.mjs`.
6. **Option A is `max-width: fit-content`, not a new token.** It needs no number and cannot
   drift from the reading measure. *Reverse:* it exists only inside the preview file; nothing
   is applied to the site.
7. **"Characters per line" is measured by the average glyph advance of that paragraph's own
   text, not by `ch`.** `ch` is 62 *zero* glyphs, which are wider than ordinary letters, so
   `62ch` carries about 69 characters of caps-heavy legal prose and about 80 of lowercase body
   prose. Both numbers are printed in the preview and stated in it.
8. **The second preview screen is `#/module/initiatives`** — rank 5, and the highest-ranked
   address that is not another rendering of the same legal document. *Reverse:* the `SCREENS`
   list in `out/v2/tmp/build_preview.py`.
9. **Neither A nor B has been applied anywhere.** That is the brief's instruction and it is
   also the only honest state until he has looked at the file.

---

## 8 · Found, not fixed

1. **The fork itself: 1,881 blocks on 26 addresses.** Not a defect to fix unilaterally — it is
   the decision the preview exists for.
2. **`.section-head { max-width: 640px }` (`intranet.css:2197`)** — the only literal-px cap in
   the build that lands on a text block. 14 solo instances on 3 addresses, up to **432px
   unused** on Home at 1280. It sits under a comment that is entirely about the rule's margin
   and says nothing about the width, and 640px is suspiciously near `62ch` at 16px (656px).
   Left alone because changing it changes how every section heading block looks — that is
   option B applied to headings, which is his call, not a repair.
3. **`#/admin/events` gives the event name less room at 1024 than at 768.** Measured: the name
   column is 142–230px at 1024, 175–263px at 768, 297–326px at 1280, so between 768 and 1024
   a *wider* screen loses *more* of the subtitle (up to 196px, ellipsised). The truncation is
   deliberate; the column allocation across the four-column grid is worth his eye.
4. **Six form controls still sit at the 340px `--maxw-field` cap alone in a row 735–1072px
   wide:** `#dir-q` (`#/module/people`), `#op-tier` (`#/admin/person/…`), `#sh-who`
   (`#/module/shoutouts`), `#anot-docsel` (`#/admin/notice`), `#rsx-q`
   (`#/admin/resources`), and one bare input on `#/admin/events`. All are search boxes or
   `<select>`s, which is the case `tokens.css:286` explicitly keeps the cap for — a full-width
   `<select>` is worse, not better. Named here because they are the same family as the ruling
   of 26 August and somebody should decide once whether a *search* box counts.
5. **`#/area/spill`'s intro is 46ch while its five sibling area pages are 62ch** — a 24%
   narrower column on one of six pages that are otherwise identical. Deliberate, documented,
   and now correctly documented; still an inconsistency a reader can see.
6. **`html,body{overflow-x:clip}` turns every horizontal overflow into silent loss.** There
   can never be a scrollbar to warn anyone. That is what let finding 4.1 sit unnoticed, and it
   means any future overflow will also be invisible rather than annoying.
7. **No width assertion exists anywhere in `gates/`.** A gate that fails when a text block sits
   in a container more than *n* px wider than itself would have caught this class on the day it
   appeared. `out/v2/probe-width.mjs` is most of one already.
8. **`MAP.md` in the tree is stale** — it says 1016 tracked files, 71 routes, 12 migrations;
   the tree has 448, 66 and 13. Regenerated locally with `python3 tools/make_map.py --html`
   for the check and deliberately left uncommitted, per the brief.

---

## 9 · Evidence, by file

| File | What it is |
|---|---|
| `out/v2/probe-width.mjs` | the site-wide walk: 66 addresses × 4 widths × 2 accounts |
| `out/v2/width-measurements.json` | its raw output, 528 measurements, 0 errors |
| `out/v2/analyse.mjs`, `ranked.txt`, `ranked-table.txt` | the ranking and the histogram |
| `out/v2/tmp/hardpx.mjs`, `hardpx.log` | which literal-px width rules actually bind, and on what |
| `out/v2/tmp/spill.mjs`, `spill.log` | boxes wider than their parent with nothing able to scroll |
| `out/v2/tmp/fields.mjs`, `fields.log` | fields still at the 340px cap alone in a wide row |
| `out/v2/tmp/import_table.mjs` | the reproduction, the fix and the mutation test for commit 1 |
| `out/v2/tmp/spillmeasure.mjs` | the 46ch and 84/94 measurements behind commit 2 |
| `out/v2/tmp/capture.mjs`, `captured.json` | the markup, captured mechanically, never retyped |
| `out/v2/tmp/build_preview.py` | builds `WIDTH-PREVIEW.html` from the real sheets and that markup |
| `out/v2/WIDTH-PREVIEW.html` | the thing to look at |
| `out/v2/patches/` | `git format-patch fe73aab..HEAD` |
