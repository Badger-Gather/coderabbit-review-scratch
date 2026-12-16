# Stylesheets — why a correct-looking rule does not work

Read when a rule in SKILL.md looks like overhead, or when writing the check that enforces it. Every
case is headed by the principle it proves. The organisation's own figures, files and commits are in
`profiles/<org>-cases.md`.

## Contents

1. [Two columns of repeating items share one row step](#1--two-columns-of-repeating-items-share-one-row-step)
2. [A global element reset is a sitewide layout decision](#2--a-global-element-reset-is-a-sitewide-layout-decision)
3. [A rule that is present is not a rule that works](#3--a-rule-that-is-present-is-not-a-rule-that-works)
4. [A spotlight dims by covering, never by raising](#4--a-spotlight-dims-by-covering-never-by-raising)
5. [Two rules for anything opened inside a dialog](#5--two-rules-for-anything-opened-inside-a-dialog)
6. [A nowrap chip inside a grid card is a minimum-width claim](#6--a-nowrap-chip-inside-a-grid-card-is-a-minimum-width-claim)
7. [Never derive a class, an id or a key from an editable string](#7--never-derive-a-class-an-id-or-a-key-from-an-editable-string)

## 1 · Two columns of repeating items share one row step

**Principle: declare the row step once and let both columns read it.**

A left column stepping **84px** (76 + 8) beside a right column stepping **96px** (84 + 12) is two
internally correct columns and a diagonal. The defect lives in neither of them, which is why reading
either column's CSS finds nothing wrong, and a number typed into two places agrees on the day it is
written and drifts the first time one side is adjusted.

The proof is mechanical: read the top edge of every same-index pair and require the difference to be
zero. A screenshot at one width can look level and staircase at another, so a single capture is not
evidence.

The card rule already fixes rhythm *within* one column — a fixed date-block position so a column of
cards scans as a column of dates — and says nothing about a rhythm that has to agree across a boundary.

## 2 · A global element reset is a sitewide layout decision

**Principle: a rule written against an element name is a decision about every instance on the site,
including the ones its author was not thinking about.**

A base sheet carrying `img, svg, video, canvas { display: block; max-width: 100% }` is right for a
photograph and wrong for an icon inside a sentence. One such reset put **39 headings, 2 fold-open
summaries and 27 unreported admin icons** onto their own line at every width. Buttons escaped only
because the button class is a flex row.

Three consequences:

- When something inline behaves like a block, **read the element-name rules before the component's own**.
- **Extend the class rule that already exists** (`h1 .ic, h2 .ic`) rather than adding a new one,
  because class specificity beats the element reset regardless of sheet order.
- When the same complaint arrives three times about three screens, **enumerate every element the rule
  reaches** instead of waiting for a fourth. The 39 headings and 2 summaries were found by enumeration
  and had gone unreported because the symptom reads as a per-screen spacing quirk.

An earlier attempt at this defect prescribed "an explicit inline-block with a vertical-align nudge";
that is the wrong shape, and extending the existing class rule is the right one.

## 3 · A rule that is present is not a rule that works

**Principle: specificity, source order, scope and computed style each break a correct-looking rule
independently.**

- **A second declaration of the base.** A button class declared **twice** in one components sheet with
  its icon modifier between them shipped **every icon button on the site at 8px of content and a 4px
  pencil**. Grep for the second declaration (`grep -n '^\.btn{\|^\.btn {' file.css`) before writing or
  debugging a modifier, and where one exists write the modifier at **(0,2,0)** (`.btn.btn-icon`) so it
  cannot depend on line order.
- **An overriding rule claims only the properties it names.** A rule sharing a selector prefix can win
  on four typographic properties and leave position, inset, z-index, background and display to the
  component it sits inside. A shared prefix is not ownership of the box.
- **Scope.** A page stylesheet scopes every selector to its page root, and any class shorter than four
  characters is a defect regardless of scope.
- **Inert declarations are invisible in source.** `align-self:flex-start` with no flex parent, and an
  accent pair written where the component reads a different pair, both read as working rules. Only
  `getComputedStyle` off the rendered element tells you.
- **A base `p { max-width: ... }`.** A centred block built from paragraphs is centring an empty box
  around left-aligned text until those children get `max-width: none`. **Measure the text element,
  never the container.**
- **A custom property crosses only DOWNWARD.** A property declared on a heading is invisible to
  `heading + .grid`, which inherits from the grid's PARENT. Treat any `var(--x, PLAUSIBLE)` fallback
  as a defect waiting to hide: where the fallback would look fine, the miss is invisible.

A design system that has never mentioned specificity, source order, scoping or computed style has only
visual verification instincts — a narrow width and a reduced-motion check — and none of them catches
any of the above.

## 4 · A spotlight dims by covering, never by raising

**Principle: four fixed panels around the lit rectangle, `pointer-events:none`.**

Nothing is painted over the lit element, so it stays visible in **any** stacking context — no z-index,
no ancestor changes.

Lifting instead cannot work. The lit element sits inside a positioned view wrapper or under a sticky
header, and raising the ancestor lifts everything inside it: the whole page leaves the dim, and a card
underneath starts swallowing clicks on the overlay's own Next button.

**Before writing any z-index into an overlay, list every ancestor's computed `position`, `z-index`,
`transform`, `filter`, `opacity` and `isolation` on the running page.** A design system whose only
overlay mechanics are "Escape closes, the background is inert" has no occurrence of z-index or
stacking context at all.

## 5 · Two rules for anything opened inside a dialog

**Principle: the footer must not move, and the innermost open thing is what Escape means.**

- **Nothing may insert or remove content above the footer in response to focus leaving a field.** The
  footer moves under a pointer already travelling to it and the click lands on nothing. A person meets
  this once as *"I pressed Next and nothing happened"*, and a harness reports the click as successful —
  because it was. Three ways out, in order: delete the message and let the refusal on Next carry it;
  reserve the space so the height never changes; put it below the footer.
- **Escape belongs to the innermost open thing.** A dialog component listening for `cancel` on the
  `<dialog>` means an unclaimed Escape closes the wizard and loses every field in it. Any overlay
  opened inside a dialog — a dropdown, a picker, a confirm — binds Escape on every element it owns,
  **in the capture phase**, and calls `stopPropagation`.

The rule that creates this trap is the editing section's own "Escape closes, the background is inert."

## 6 · A nowrap chip inside a grid card is a minimum-width claim

Options in a card preview overflowed at 390px while the container query had correctly collapsed the
grid to one column. `.pill{white-space:nowrap}` on a status or dependency chip set the min-content
width of its grid cell; grid and flex children default to `min-width:auto`, so the card grew to
**454px inside a 358px stage** and the page scrolled sideways. Two rules fixed it: `min-width:0` on
the card and its body, and nowrap only on the short status pill. The measured list of overflowing
elements (`getBoundingClientRect().right > document.documentElement.clientWidth`) found it in one
pass; a screenshot at 1280 could not.

## 7 · Never derive a class, an id or a key from an editable string

Group tabs that take their CSS class, their anchor id and their stored key from a slug of the printed
label are three bets on a string an editor can change. On a site with a copy layer every label is
editable — so renaming a group changed the class, the rule stopped matching, and the tab fell to its
fallback colour with nothing reporting it. The fallback is what hides it: a `var(--x, PLAUSIBLE)`
that looks fine is a silent miss.

Write the key down beside the label. When you fix one of these, **keep the OLD derived value as the
new key**, so no rule, anchor or stored override breaks in the same edit.
