# Previews — grounding a design, and showing it to the owner

Read before building anything you intend to put in front of the owner for a ruling. The
organisation's own recipe, script names, demo account and dated figures are in
`profiles/<org>-cases.md`.

## Contents

1. [Ground the design in the running screen, not in the source](#1--ground-the-design-in-the-running-screen-not-in-the-source)
2. [What a preview of shared chrome must do before it is drawn](#2--what-a-preview-of-shared-chrome-must-do-before-it-is-drawn)
3. [Repainting the real site to show a whole look](#3--repainting-the-real-site-to-show-a-whole-look)
4. [A slot's brief is a second field](#4--a-slots-brief-is-a-second-field)
5. [How a round of rulings is actually got](#5--how-a-round-of-rulings-is-actually-got)

## 1 · Ground the design in the running screen, not in the source

**Principle: open the screen you are replacing before you design anything to replace it.**

Eight correctly answered questions about actions, shapes, tiers, ids, edit keys and routes still
produced an admin pane carrying **none** of the live one's left rail, crumb row, five-column plan
table or records card. The rebuild cost what the build had. Grounding a design in the data model is
not grounding it in the screen.

So: **screenshot the live screen at 1280 and 390 and paste its `outerHTML` into the spec, above every
back-end question.**

**Every selector the design depends on is resolved against the running DOM and its measured rectangle
recorded**, never read out of a stylesheet — one rail was still defined in the stylesheet **nine days
after the route stopped rendering it**, and the walkthrough dropped that stop silently.

And when a preview must inline a production stylesheet, **inline the whole file in production order**:
a selector-matched subset is a fork whose first casualty is the `:root` block nobody selected for.

## 2 · What a preview of shared chrome must do before it is drawn

**Principle: enumerate mechanically, mount the real component, express options as deltas, assert the
result.**

- **Enumerate and report the count.** Grep every class that renders the shared element and count the
  call sites: in one case **four components draw the top of a page**, and one of them has **zero**
  call sites — deleting it is part of the proposal, not a discovery made later.
- **Read the table that fills it for every state it has**, not the screen you were shown. A sub-nav
  table with four rows against a header with three and a fit ladder with three rungs is three
  different truths; "delete the second bar" silently deletes the only route between the pages inside
  an area.
- **Mount the component's real code** — the real shell factory, the real button function — and express
  each option as a **delta** on it, printed under the drawing. A hand-rebuilt chrome is not a preview
  of the chrome. Where a component manages its own DOM, the delta is CSS (`display:none`, `order`),
  never a moved or deleted node, because a fitting routine re-inserts every node it built on the next
  re-measure.
- **Assert the rendered result after the delta in code**, not by looking at one frame.
- **Give every layout claim the width it stops being true at, measured.** "One line, stacks below
  560px" was one line down to **816px** with the label the owner ruled for — and the project's own
  checked widths must be in the list.

A related half belongs elsewhere: a preview opened anywhere other than inside the package is **built,
not linked**, which is `self-contained-preview`'s rule and lives there.

## 3 · Repainting the real site to show a whole look

Fold the preview in a container copy, then inject a token-override layer plus a toolbar before
`</body>`. The toolbar's buttons repaint the REAL site wherever the token file propagates through
every component; "Today" is the empty override. A demo-fill button gets the reviewer past sign-in,
and the toolbar auto-collapses so it stops covering content. An artifact variant strips the outer
`html`/`head`/`body` shell — the Artifact tool adds its own — and leads with `<title>`.

**Count the override lines. That count is the port-difficulty evidence**, and it is only small while
the token file propagates: the same override applied to older sheets that declare their own `:root`
would not have painted at all.

**Trap: matched specificity inside injected chrome.** A toolbar rule at (1,1,1) beat a sibling at
(1,1,0) and painted a button white-on-white. **Give injected controls one more class than anything
they sit beside, and screenshot the toolbar itself.**

**Run `simulated-owner-review` before the first file goes out.** One round that ran it afterwards
found twelve real items — an empty demo button, the toolbar covering content, a display face
rendering below its own floor, a number drifting between two files — after six files had already gone.

## 4 · A slot's brief is a second field

**Principle: a slot that carries its own written brief has two fields, not one.**

When a picture lands that the brief would not have asked for, and the owner has ruled it in **after
seeing what is in it**, rewrite the brief in the same edit to record what is there and who chose it.

An unrevised brief is a standing instruction to the next editor to undo the owner's decision —
invisible to everyone but the person who eventually acts on it. Nothing else in a design system
governs editor-facing briefs attached to content; the nearest rule, "Hidden, never deleted", is about
records.

## 5 · How a round of rulings is actually got

Four rounds and about an hour produced twenty rulings on one screen.

- **Build the options against the real tokens in one standalone HTML file**, with a toolbar switching
  between options and between widths. An owner rules faster on a thing they can click.
- **Where two options differ only while you are touching them, give the page a button that performs
  the gesture and draws the motion.** A side-by-side pair at rest has shown nothing, twice.
- **Embed the fonts, and measure whether they loaded.** A webfont CDN has been both unreachable and
  reachable from the same sandbox weeks apart, and `document.fonts.check()` answers about the CSS
  match rather than the network — it returns `true` while everything renders in a fallback face.
  Install the font package, inline the latin woff2, and verify with
  `[...document.fonts].map(f => f.status)`.
- **Remove the controls for things the owner has decided** — a settled choice left adjustable invites
  re-opening it.
- **Offer the next batch of ideas, not a finished answer.** Three rounds of six: six kept, then one,
  then three. The rejections are what defined the page, and they are recorded so nobody re-proposes
  them.
- **When a new instruction contradicts a ruling of the owner's, quote the ruling and ask.** A rule
  putting a reassurance in a closed panel met a later round where every option opened it; asking got
  a better answer than either.
