# Cases — what each design rule cost

Read when a rule in SKILL.md looks like overhead, or when writing the check that enforces it. Every
case is headed by the principle it proves; the figures, files and commit-level detail live here so
SKILL.md can stay a set of rulings.

## Contents

1. [Two columns of repeating items share one row step](#1--two-columns-of-repeating-items-share-one-row-step)
2. [A global element reset is a sitewide layout decision](#2--a-global-element-reset-is-a-sitewide-layout-decision)
3. [A rule that is present is not a rule that works](#3--a-rule-that-is-present-is-not-a-rule-that-works)
4. [A spotlight dims by covering, never by raising](#4--a-spotlight-dims-by-covering-never-by-raising)
5. [Two rules for anything opened inside a dialog](#5--two-rules-for-anything-opened-inside-a-dialog)
6. [Ground the design in the running screen, not in the source](#6--ground-the-design-in-the-running-screen-not-in-the-source)
7. [A slot's brief is a second field, and an unrevised one is a scheduled reversal](#7--a-slots-brief-is-a-second-field-and-an-unrevised-one-is-a-scheduled-reversal)
8. [What a preview of shared chrome must do before it is drawn](#8--what-a-preview-of-shared-chrome-must-do-before-it-is-drawn)
9. [Two token worlds — counted 27 August 2026 on a 06:32 snapshot, by script](#9--two-token-worlds--counted-27-august-2026-on-a-0632-snapshot-by-script)
10. [Repainting the real site to show him a look (27 August 2026)](#10--repainting-the-real-site-to-show-him-a-look-27-august-2026)
11. [A nowrap chip inside a grid card is a minimum-width claim](#11--a-nowrap-chip-inside-a-grid-card-is-a-minimum-width-claim)
12. [A brand file is described by counting its pixels, never by its notes](#12--a-brand-file-is-described-by-counting-its-pixels-never-by-its-notes)

## 1 · Two columns of repeating items share one row step

**Principle: declare the row step once and let both columns read it.**

A left column stepping **84px** (76 + 8) beside a right column stepping **96px** (84 + 12) is two
internally correct columns and a diagonal. The defect lives in neither of them, which is why reading
either column's CSS finds nothing wrong, and a number typed into two places agrees on the day it is
written and drifts the first time one side is adjusted.

The proof is mechanical: read the top edge of every same-index pair and require the difference to be
zero. A screenshot at one width can look level and staircase at another, so a single capture is not
evidence.

The skill already fixes rhythm *within* one column — "fixed position on every card so a column of
cards scans as a column of dates" — and said nothing about a rhythm that has to agree across a
boundary.

## 2 · A global element reset is a sitewide layout decision

**Principle: a rule written against an element name is a decision about every instance on the site,
including the ones its author was not thinking about.**

`base.css` carries `img, svg, video, canvas { display: block; max-width: 100% }` — right for a
photograph, wrong for an icon inside a sentence. It put **39 headings, 2 fold-open summaries and 27
unreported admin icons** onto their own line at every width. Buttons escaped only because `.btn` is
a flex row.

Three consequences:

- When something inline behaves like a block, **read the element-name rules before the component's
  own**.
- **Extend the class rule that already exists** (`h1 .ic, h2 .ic`) rather than adding a new one,
  because class specificity beats the element reset regardless of sheet order.
- When the same complaint arrives three times about three screens, **enumerate every element the
  rule reaches** instead of waiting for a fourth. The 39 headings and 2 summaries were found by
  enumeration and had gone unreported because the symptom reads as a per-screen spacing quirk.

An earlier attempt at this defect prescribed "an explicit inline-block with a vertical-align nudge";
that is the wrong shape, and extending the existing class rule is the right one.

## 3 · A rule that is present is not a rule that works

**Principle: specificity, source order, scope and computed style each break a correct-looking rule
independently.**

- **A second declaration of the base.** `.btn` is declared **twice** in `components.css` with
  `.btn-icon` between them, which shipped **every icon button on the site at 8px of content and a
  4px pencil**. Grep for the second declaration (`grep -n '^\.btn{\|^\.btn {' file.css`) before
  writing or debugging a modifier, and where one exists write the modifier at **(0,2,0)**
  (`.btn.btn-icon`) so it cannot depend on line order.
- **An overriding rule claims only the properties it names.** `.mk-line .lb` wins on four
  typographic properties and leaves position, inset, z-index, background and display to the
  lightbox. A shared selector prefix is not ownership of the box.
- **Scope.** A page stylesheet scopes every selector to its page root, and any class shorter than
  four characters is a defect regardless of scope.
- **Inert declarations are invisible in source.** `align-self:flex-start` with no flex parent, and
  `--acc` / `--acc-tint` written where the component reads `--tint` / `--acc-ink`, both read as
  working rules. Only `getComputedStyle` off the rendered element tells you.
- **`base.css:117` — `p { max-width: var(--maxw-read) }`.** A centred block built from paragraphs is
  centring an empty box around left-aligned text until those children get `max-width: none`.
  **Measure the text element, never the container.**

Nothing in the design skill mentioned specificity, source order, scoping, computed style or
`--maxw-read` before this; the pre-flight's only verification instincts were visual (320px, reduced
motion).

## 4 · A spotlight dims by covering, never by raising

**Principle: four fixed panels around the lit rectangle, `pointer-events:none`.**

Nothing is painted over the lit element, so it stays visible in **any** stacking context — no
z-index, no ancestor changes.

Lifting instead cannot work here. The lit element sits inside `#view`
(`position:relative;z-index:1`) or under the sticky header at 40, and raising the ancestor lifts
everything inside it: the whole page leaves the dim, and a card underneath starts swallowing clicks
on the overlay's own Next button.

**Before writing any z-index into an overlay, list every ancestor's computed `position`, `z-index`,
`transform`, `filter`, `opacity` and `isolation` on the running page.** The skill's only overlay
mechanics before this were "Escape closes, the background is inert" — and no occurrence of z-index
or stacking context at all.

## 5 · Two rules for anything opened inside a dialog

**Principle: the footer must not move, and the innermost open thing is what Escape means.**

- **Nothing may insert or remove content above the footer in response to focus leaving a field.**
  The footer moves under a pointer already travelling to it and the click lands on nothing. A person
  meets this once as *"I pressed Next and nothing happened"*, and a harness reports the click as
  successful — because it was. Three ways out, in order: delete the message and let the refusal on
  Next carry it; reserve the space so the height never changes; put it below the footer, which is
  the move the sign-in round already settled for a struck sentence.
- **Escape belongs to the innermost open thing.** `components.dialog()` listens for `cancel` on the
  `<dialog>`, so an unclaimed Escape closes the wizard and loses every field in it. Any overlay
  opened inside a dialog — a dropdown, a picker, a confirm — binds Escape on every element it owns,
  **in the capture phase**, and calls `stopPropagation`.

The rule that creates this trap is § Editing's own "Escape closes, the background is inert."

## 6 · Ground the design in the running screen, not in the source

**Principle: open the screen you are replacing before you design anything to replace it.**

Eight correctly answered questions about actions, shapes, tiers, ids, edit keys and routes still
produced an Admin pane carrying **none** of the live one's left rail, crumb row, five-column plan
table or Training Records card. The rebuild cost what the build had. Grounding a design in the data
model is not grounding it in the screen.

So: **screenshot the live screen at 1280 and 390 and paste its `outerHTML` into the spec, above
every back-end question.**

**Every selector the design depends on is resolved against the running DOM and its measured
rectangle recorded**, never read out of a stylesheet — `.adm-rail` was still defined in
`intranet.css` **nine days after `#/admin` stopped rendering it**, and the walkthrough dropped that
stop silently.

And when a preview must inline a production stylesheet, **inline the whole file in production
order**: a selector-matched subset is a fork whose first casualty is the `:root` block nobody
selected for.

This lesson is Badger-specific — `fold_preview.py`, the demo director named in `gates/portready.mjs`,
`location.hash`, removing `.popup-ov`, `npm i acorn acorn-walk` — which is why it lives here and not
in the generic folding skill.

## 7 · A slot's brief is a second field, and an unrevised one is a scheduled reversal

**Principle: a slot that carries its own written brief has two fields, not one.**

When a picture lands that the brief would not have asked for, and he has ruled it in **after seeing
what is in it**, rewrite the brief in the same edit to record what is there and who chose it.

An unrevised brief is a standing instruction to the next editor to undo his decision — invisible to
everyone but the person who eventually acts on it. Nothing else in the design system governs
editor-facing briefs attached to content; the nearest rule, "Hidden, never deleted", is about
records.

## 8 · What a preview of shared chrome must do before it is drawn

**Principle: enumerate mechanically, mount the real component, express options as deltas, and assert
the result.**

- **Enumerate and report the count.** Grep every class that renders the shared element and count the
  call sites: **four components draw the top of a page**, and `.find-top` has **zero** — deleting it
  is part of the proposal, not a discovery made later.
- **Read the table that fills it for every state it has**, not the screen you were shown. `SUB_NAV`
  carries **four rows**, the header **three**, the fit ladder **three rungs**. "Delete the second
  bar" silently deletes the only route between the pages inside an area.
- **Mount the component's real code** — `BSI.shell.create()`, the real `components.button()` — and
  express each option as a **delta** on it, printed under the drawing. A hand-rebuilt chrome is not
  a preview of the chrome. Where a component manages its own DOM, the delta is CSS (`display:none`,
  `order`), never a moved or deleted node, because `fit()` re-inserts every `<li>` it built on the
  next re-measure.
- **Assert the rendered result after the delta in code**, not by looking at one frame.
- **Give every layout claim the width it stops being true at, measured.** "One line, stacks below
  560px" was one line down to **816px** with the label he ruled for — and **768** is a width this
  project checks.

A related half belongs elsewhere: a preview opened anywhere other than inside the package is
**built, not linked**, which is `self-contained-preview`'s rule and lives there.

## 9 · Two token worlds — counted 27 August 2026 on a 06:32 snapshot, by script

`tokens.css` holds 193 `:root` properties in one documented `:root`. `intranet.css` still holds 167 across
SIX `:root` blocks, 103 of them sole-authority (`rsT-*`, `state-*`, `tier-*`, `tex-*`, `rf-*`, old semantic
names). 64 names live in both files; `--border` is a shorthand in the new file and a colour in the old, and
load order is the only thing keeping that from painting. 210 raw hexes across 535 sites · 67 radius values
(57 literal pills) · 159 font sizes · 100 shadows (39 tokenized) · 72 media queries against the declared 4
breakpoints. `.card` base declared 3× (`components.css:86`, `intranet.css:544` and `:2485`); `.btn` base 2×
BOTH in `components.css` (161 and 1791 — the Events "PrimaryAction" port re-declared it). ~200 raw
`class="btn` sites against 9 `components.button()` calls; 23 raw `class="empty"` against 0
`components.emptyState()`. `skills-guide.css`: 422 id selectors, 33 `!important`, its own `--display` token.
Heads render Baloo 2 700 (fonts embedded: Montserrat 400/600/700/800, Baloo 600/700, Caveat 600).

**What it costs:** any "the token says X" claim is true of one file until the 103+535 fold on the port plan
lands. The visual-refresh preview repainted the real site with 13 tokens + 3 rules only because the August
token file propagates — the same override applied to the old `:root` blocks would not have.

## 10 · Repainting the real site to show him a look (27 August 2026)

Fold the preview in a container copy, then inject a token-override layer plus a toolbar before `</body>`.
The toolbar's buttons repaint the REAL site because the August token file propagates through every component;
"Today" is the empty override. A green toolbar button fills the demo sign-in, then the toolbar auto-collapses
so it stops covering content (the review caught it covering the header). The artifact variant strips the outer
`html/head/body` shell — the Artifact tool adds its own — and leads with `<title>`. A 27 KB More Sugar ttf
converts to a 15 KB woff2 with fonttools for data-URI embedding (moot after ruling 1, kept for the method).

**Trap:** `#bsi-tb .foot button` (1,1,1) beat `#bsi-tb .demo` (1,1,0) and painted the demo button
white-on-white — matched specificity inside injected chrome. Give injected controls one more class than
anything they sit beside, and screenshot the toolbar itself.

**What the review caught, and why it runs first next time:** twelve real items — an empty demo button, the
toolbar covering content, More Sugar rendering below the 20px floor in the preview, a number drift of 125
against 200 between two files. All twelve were found AFTER six files had gone out.

## 11 · A nowrap chip inside a grid card is a minimum-width claim

**3 September 2026, the tracker-rebuild preview (seven options).** Options A and B overflowed at 390px while
the container query had correctly collapsed the grid to one column. `.pill{white-space:nowrap}` on a
status/dependency chip set the min-content width of its grid cell; grid and flex children default to
`min-width:auto`, so the card grew to 454px inside a 358px stage and the page scrolled sideways. Two rules fixed
it: `min-width:0` on the card and its body, and nowrap only on the short status pill. The measured list of
overflowing elements (`getBoundingClientRect().right > document.documentElement.clientWidth`) found it in one
pass; a screenshot at 1280 could not. Same preview, same session: fonts from `fonts.googleapis.com` loaded in the
sandbox (`document.fonts` reported Baloo 2, Montserrat, Caveat), which is why the Showing-him-a-screen rule now
says measure rather than assume.


## 12 · A brand file is described by counting its pixels, never by its notes

**20 August 2026.** `BRAND-ASSETS.md` says `bss-hand-white.png` has the heart knocked out. Measured: 58,152 opaque
pixels, every one white, against `bss-hand-cream.png`'s 46,758 cream and 11,153 red; the hand inside
`bss-lockup-white.png` is 68,387 all-white pixels, which is why the lockup on a red field read as a bare hand and he
asked for the heart back. Only `bss-hand-cream.png` and `bss-hand-red.png` carry a heart.
