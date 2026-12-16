# Admin screens — one layout system

Ruled by Nicholas on 4 October 2026 (AD4OCT-7), from his brief: *"inconsistent spacing, gaps,
misaligned fields, repeated menu bars, unclear grouping."* The rules below are what every Admin
screen follows. Each one is a shared class in `repo/assets/css/intranet.css`, in the block headed
`ADMIN LAYOUT — ONE SYSTEM`. A screen uses the classes. It never invents its own spacing, an
inline `style=` for layout, or its own row shape.

## Contents

1. The frame: heading and local navigation
2. Sections and spacing
3. Actions: primary, secondary and destructive
4. Fields: labels and widths
5. Lists of records
6. Tables
7. Folds
8. Phone layout
9. Checking a screen
10. The class table

## 1 · The frame: heading and local navigation

- **One title per screen, and it is the header's.** `adminHead()` draws the pane title in
  `.adm-header`, beside Find in Admin. The pane does not draw a second heading that repeats or
  rephrases it. "Quiz and Reward Features" under "Features" was that defect.
- **One level of local navigation: the side cards.** The section cards are the menu, and the
  crumb above the main column goes back to the section's tool cards. A pane never adds its own
  tab bar, pill menu or second list of destinations. A pane with several parts gives each part a
  section heading (`.adm-sec-h`). It does not give them tabs.
- **One card per job.** A pane is one `.card`, or several only when they are unrelated jobs
  (the roster and the graduation counts on People). A list inside a card has no box of its own.
  A bordered box inside a card is the "repeated container" he named.

## 2 · Sections and spacing

Two gaps, and nothing else between controls:

| Between | Gap | Class or token |
|---|---|---|
| related controls (a label and its field, a field and its unit, two buttons in a bar) | `--s2` | `--adm-gap-pair` |
| unrelated groups (two sections, a bar and the list under it) | `--s5`, with a hairline between sections | `--adm-gap-group`, `.adm-sec + .adm-sec` |

A list row's own padding is `--s3` top and bottom. A section heading sits `--s3` above its
content. No other margins are typed on an admin screen.

## 3 · Actions: primary, secondary and destructive

- **The page's actions sit in one bar at the top of its card** (`.adm-bar`). Primary first
  (`btn-primary`, at most one), then secondary (`btn-secondary`), then quiet (`btn-quiet`).
  A find box joins the same bar (`.adm-find`).
- **A form's Save sits at the end of the form**, left-aligned, primary first: in `.adm-bar` or
  the older `.confirm-actions`, which follows the same rules inside Admin. A list of
  `details.ct-edit` records (Links, Contacts, Resources) keeps Add and Save under the list,
  because Add opens a new record at its end.
- **Never a back button beside the crumb.** "← Back To Events" on #/admin/events redrew the
  members' page inside the admin frame; the crumb and the site navigation are the only ways out.
- **A row's actions sit at the row's right edge, on its last line** (`.adm-item-acts`), compact,
  quiet or secondary. Never a primary button inside a list row.
- **Destructive goes last and looks it.** Delete, Remove, Discard and Suspend wear `.adm-danger`:
  danger ink on a quiet ground, never red fill and never the brand red. In a bar it sits after
  `.adm-bar-end`, at the far end. Hide is reversible, so it is quiet rather than danger, and the
  word stays Hide.
- **Every function stays reachable.** A rebuild that moves a control names where it went.

## 4 · Fields: labels and widths

- **One row per field**: label column `--adm-label-w` (168px), the control to its right
  (`.adm-field`). The label is a real `<label>` or carries the control's accessible name.
- **A control is as wide as its value, not as wide as the card.** Four widths, by what the field
  holds:

| Class | Width | For |
|---|---|---|
| `.adm-w-num` | `--adm-w-num` (6.5rem) | an amount, a count, a percentage |
| `.adm-w-short` | `--adm-w-short` (12rem) | a date, a time, a short choice |
| `.adm-w-med` | `--adm-w-med` (20rem) | a name, a choice from a list, a find box |
| `.adm-w-long` | full width, capped at `--adm-w-long` (36rem) | an address, a sentence |

- **Controls inside a list row carry a visible label** (`.adm-pair` with `.adm-pair-l`). Two
  unlabelled selects side by side is the "unclear grouping" defect, even when each has an
  `aria-label`.
- **Repeating amounts line up in columns.** Amount rows in one group share one grid
  (`.adm-amounts`), so Points sits over Points and Coins over Coins on every row.

## 5 · Lists of records

`.adm-list` holds `.adm-item` rows. Each row is a three-part grid:

```
lead            main                                   acts
[handle][dot]   Name (bold) · count (muted)            [Edit] [Hide]
                facts · facts · facts (muted)
```

A row with labelled controls gives them a grid line of their own (`.adm-item-ctl`, a direct
child of the row), labels in one column and controls in the next, and its actions move to the
END of that line — so a keyboard walks name, controls, actions, the order the eye reads:

```
[handle][dot]   [Name box]  2 events
                Owning Area  [Not set · Craft Nights ▾]
                Colour       [■ No colour · Grey ▾]                [Hide] [Delete]
```

- `.adm-item-lead` holds the drag handle, the tick and the colour dot. It may be absent.
- `.adm-item-main` holds `.adm-item-name`, then `.adm-item-meta` (facts, muted, wrapping),
  then `.adm-item-ctl` (labelled controls). Text wraps inside main and never runs under the
  actions. A clipped link ("Oper" for Open) was the weekly-meetings defect.
- `.adm-item-acts` sits at the row's right edge, **on its last line**, so Tab reaches the actions after
  everything the row says (Weekly Meetings' Edit sat at the top right, above the row's own link).
- A hidden record stays in the list, with `.is-hidden`: muted text, Show Again in place of Hide.
- **An empty list says what is absent** (`.adm-empty`), with no blame and no instruction unless
  a real next step exists.

- **A list with a class is a component, not prose.** The prose indent (`.card > ul`, 24px and
  4px per item) is for unclassed lists; inside an admin card a classed list takes none, and a
  component's own row padding must out-rank `.card > ul > li` (0,1,2).

## 6 · Tables

Use a table only when the reader compares values across rows: roster, records, history.
`.table-scroll` wraps it, so a wide table scrolls inside its card and the page never scrolls
sideways. One heading style for every admin table: `table.admin th` — plain case, the display
face, semibold, on cream (spaced capitals made Training Records 21px wider than its card).
`.adm-table` for a new one: hairline rows, numbers right-aligned (`.num`) in tabular figures.

- **A table of values a reader compares across columns scrolls on a phone; it never stacks.**
  Stacked, its header row disappears and a column of boxes means nothing (Points & Economy
  showed four unlabelled price boxes per item).
- **The scroll box is also the containing block** (`position:relative`). A table of inputs
  carries `.sr-only` labels, which are absolute; with no positioned ancestor inside the scroll
  box they escape it and widen the page.

## 7 · Folds

Rare tools and technical detail go in `details.adm-fold`, closed by default. The summary is a
full-width 44px row with a turning chevron and a bold label. The body is inset `--s3` below it.
A fold never hides the one thing the screen is for.

## 8 · Phone layout

Below `--bp-md` (768px):

- A field's label moves above its control. The control is full width, except `.adm-w-num`.
- A list row becomes two rows. The lead and main stay side by side, and the actions move under
  main, aligned to its left edge.
- The bar wraps. The find box takes the full width.
- A table scrolls inside `.table-scroll`.
- **No horizontal scroll at 390 or at 320.** Measured on every screen as
  `document.body.scrollWidth <= clientWidth` — the site sets `overflow-x:clip` on html and body,
  so `documentElement.scrollWidth` reads clean over a page that is wider than the screen — plus
  no element whose right edge passes the viewport outside a scroll container.
- **The in-between widths are where admin rows break.** The frame is two columns from 860px,
  so between 860 and about 1100 the main column is narrower than at 768. Goal Progress clipped
  every row at 860 and the events list cut its rows off there, with 1280 and 390 both clean.
  Measure 1280, 1024, 860, 768, 390 and 320.

## 9 · Checking a screen

Before calling a screen done, at 1280 and 390 (and the overflow measure at 1024, 860, 768 and 320):

1. Screenshot it, before and after, and look at both.
2. Measure: no horizontal scroll, and no text clipped by its container (`scrollWidth > clientWidth`
   on any element with `overflow:hidden`).
3. Count the screen's titles (one) and its navigation sets (the side cards only).
4. Tab through it. Focus order follows the visual order: bar, then rows top to bottom, each row
   left to right.
5. Every function the screen had before is still on it, or its new place is named.

### Ruled exceptions — leave them as they are

- **Goal Progress**: Add Goals and its settings gear at the top right (his instruction, 3 Oct 2026).
- **Training Items** and **People**: the bottom toolbar carrying the ✨ wizard (the wizard rule).
- **Privacy Notice**: the "Current Document" heading above the cards (his brief: "at all times").
- **A person's page** opens the same frame with People lit, and the person's name, which is data
  and carries no copy key, is the header's h1.

## 10 · The class table

| Class | What it is |
|---|---|
| `.adm-bar`, `.adm-bar-end`, `.adm-find` | the action bar at the top of a card, its far-end group, its find box |
| `.adm-sec`, `.adm-sec-h` | a part of a pane, and its heading |
| `.adm-list`, `.adm-item`, `.adm-item-lead`, `.adm-item-main`, `.adm-item-name`, `.adm-item-meta`, `.adm-item-ctl`, `.adm-item-acts` | a list of records and its row parts |
| `.adm-pair`, `.adm-pair-l` | a labelled control inside a row or a bar |
| `.adm-item-head` | a row's first line: name and its count |
| `.adm-pairs`, `.adm-wide` | an even grid of labelled amounts, and a cell that takes a whole row (a slider) |
| `.adm-grow` | a field in a bar that takes what the bar has left |
| `.adm-field` | one labelled field row in a form |
| `.adm-amounts` | a grid of repeating amount rows that line up in columns |
| `.adm-w-num`, `.adm-w-short`, `.adm-w-med`, `.adm-w-long` | control widths |
| `.adm-table` | a table inside `.table-scroll` |
| `details.adm-fold`, `.adm-fold-body` | a closed fold and its body |
| `.adm-danger` | a destructive button |
| `.adm-empty` | an empty list's line |
