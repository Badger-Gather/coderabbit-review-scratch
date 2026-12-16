---
name: intranet-design
description: "The visual and interaction system for an intranet of this shape — how one screen looks and behaves, for whichever organisation's profile is loaded. Covers colour by ownership, the date-block card, the person card, item and page watermarks, paper surfaces and dotted edges, the corner bookmark, the round pencil and edit-in-a-pop-up, quick sliders, the wizard, one-row forms, errors, lists, calendars, the type floor, motion and its duration tokens, stylesheet specificity, custom-property inheritance, and the standing no-helper-text rule. Use whenever a screen on such an intranet is built, redesigned, debugged for layout, spacing or colour, or shown to its owner for a ruling, and whenever a CSS rule, transition, overlay, dialog or shared page element on it is written or changed. Not the architecture, the modules or the build loop, and not standing the system up for a different organisation — those have their own skills, named in the profile. Every value lives in profiles/; load exactly one."
---

# Intranet Design System (engine)

How a screen on an intranet of this shape looks and behaves. **This file is the method; every value
is in a profile.** Load exactly one profile from `profiles/` before writing a rule — it carries the
palette, the assets, the token names, the file paths, the owner's own words and the dated rulings.

**This is transcription, not taste.** Every rule below was paid for by a correction on a running
site. The profile records which correction, and on what date.

## First: which organisation?

Identify the surface, load exactly one profile, never mix two. A value from one organisation's
profile is a defect on another's.

- **`profiles/<org>.md`** — that organisation's colours, assets, tokens, paths, screens, the owner's
  rulings with their dates, and the sibling skills that own its architecture, its wording and its fork.
- **`profiles/<org>-cases.md`** — the case narratives behind those rulings: the figures, the files,
  the commits. Read one when a rule here looks like overhead, or when writing the check that enforces it.
- **`profiles/_template.md`** — the shape a new organisation fills in, and what is lost at each
  heading left blank.

**No value belongs in this file.** Where a rule needs a hex, a filename, a token name or an owner's
ruling, it names the profile field instead. If you are typing a colour here, it belongs in the profile.

## Which skill controls

How does it look and behave? **this skill**. How is it built — architecture, modules, gates, the
build loop, deploys? **the organisation's framework skill**. What does it say? **the organisation's
copy skill** — and where this skill and that one both touch a string, **copy wins on the words and
this skill wins on whether the string exists at all.** Standing the whole system up for a different
organisation is the **fork skill**. The profile names all three.

## Rule 0 — no helper text

**A sentence under a control earns its place or it goes.** Never add explanatory prose beneath a
field, a switch, a button or a card; if the label does not carry the meaning, fix the label. Write
the control, delete the sentence, check whether anything was lost — and where you believe one is
load-bearing, **show it to the owner and ask** before it ships. Exceptions, and only these: an
**error**, a **legal or policy sentence**, a **wizard step's question**. Those are content, not
commentary. The profile carries the owner's own words for this rule and the standing sweep of screens
it has still to reach.

**A sentence the owner has struck can come back OUTSIDE the frame.** Under a control it is
commentary; below the card, addressed to the screen, it is orientation. Rule 0 is about **position** —
the move is out of the control's gravity, never into a smaller font.

## Colour is ownership

**A closed set of hues and a fallback**, each owning one class of thing. The count is fixed by the
profile, which carries the table — hue, ink, tint, and what it owns. **Never introduce one more.**

**Resolution order:** the item's type decides the colour → failing that, **the primary contact's
team** decides it → failing both, the fallback neutral. A new kind of thing is never colourless and
nobody has to remember to set one.

**Before adding a value to a colour family, check that every existing member means the same KIND of
thing at the same weight.** A name that means a panel in one family and a wash in the rest is a trap
that fires wherever code reads the family generically — one such mismatch produced two separate
visual complaints in a single message, a marker stripe too dark to read and a photo ring that did not
match everyone else's transparency, because both read the family token generically. **When two visual
complaints arrive in one message, look for the single token before designing two fixes.** Where a
family genuinely needs a value the others do not have, give that value its own name *and* supply the
shared name too, so generic reads still land. The profile records any family that breaks the shared
naming and what to use in its place.

**Where a brand hue sits beside a functional one** — an owner hue next to the primary button — watch
the pair, and **read the token, never the comment beside it.** A comment goes stale silently, and a
documentation table that agrees with a stale comment is two wrong sources agreeing.

**Signed-out chrome has no owner.** A sign-in page, a public legal page, a notice gate: nothing there
belongs to anybody, so they use the brand colour and the neutrals only. Do not resolve an ownership
hue on a screen where there is no session to own anything.

**The ownership hues and the surface neutrals are different families.** A new neutral — a dotted
rule, a paper tint — does not spend the hue ceiling, but must be DERIVED from the existing hairline
or ground token rather than typed fresh. A neutral exists because it is a stated transform of one
that already does.

## Surfaces and edges

The ground is paper. There are four ways to say so and **they do not stack — one surface treatment
per element.**

| Treatment | What it is | Where it belongs |
|---|---|---|
| **Paper grain** | two radial-dot gradients at two small radii, sitewide | the page behind everything |
| **Dotted rule** | 2px dotted, the hairline colour | a border that should read as soft — a callout box, a rule above a footer, the edge of a quiet panel |
| **Strong dotted rule** | 3px dotted, the hairline *darkened* | a real division between two halves of one object |
| **Perforation** | a 16px strip punched with circles of the *background* colour: `radial-gradient(circle at 50% 8px, PAGE-GROUND 6px, transparent 6.5px) repeat-y`, `background-size:16px 18px` | the seam between two panes of one card, where "these were torn apart" is the idea |
| **Ruled paper** | `repeating-linear-gradient(to bottom, transparent 0 27px, INK-AT-7.5% 27px 28px)` | a panel meant to read as a page someone writes on |

**A perforation is coloured by what is BEHIND it, not by what it divides** — it punches holes of the
page colour through the card, so it is correct only while the ground is the page ground. On any other
ground the punch colour moves with it or the effect inverts and reads as a defect; say so wherever one
is used. **Below the stacking breakpoint it becomes a strong dotted rule**, because a vertical
perforation on a phone is a horizontal one, and punching the wrong axis is worse than not having it.

## The card

- **Date block on the left** — weekday, day number, month, time under a rule — in the same place on
  every card, so a column of cards scans as a column of dates. **Compact is the default**: 94px
  column · 34px day number · 19px title · 14.5px body. Comfortable (126/46/24/16) is a setting.
- **Status and every action on one row**, status pill first. **One emphasised button per card**;
  secondary outline, tertiary ghost. **A utility action such as Add to Calendar is a small icon
  button in the left corner** of that row, never full-width or emphasised.
- **Item watermark:** one landmark drawing per team, behind the card. Ruled size and weight are in
  the profile — with the default being a small, grey, low-opacity mark inset from the right and
  cropped by the card, choosable per item from the set, with a random option as the default. The
  profile carries the set, the team mapping, which are held in reserve, and the standing rule about
  which drawings may exist in the repository at all.
- **A card with a photograph** puts it in a fixed column between the date block and the body and
  **drops the watermark** — never both. Below the photo breakpoint the photo column is dropped, not
  shrunk.
- **A PERSON card carries two facts in two channels, and neither is a block of colour.** A filled
  pastel date block over a coloured rank bar is the look an owner will recognise as overused
  elsewhere. The **team** — read from the STORED assignment, never from a team name parsed out of a
  printed title — colours the name heavy and draws a 1px hue hairline inside a 4px ring of its pale
  tint on the photo. The **rank** keeps the word, sat on a marker stripe of that same pale tint. No
  bar, no filled block, and the word is never dropped: colour alone carries nothing (WCAG 1.4.1). A
  card with no team takes the hue of the GROUP BAND it sits in, read off the band's own tone
  function via the class on the card — never off the band heading, which a sibling grid cannot
  inherit from.
- **That treatment is scoped to PEOPLE.** An EVENT card keeps the filled accent-tint date block and
  the accent edge. When a treatment is withdrawn from one surface, say which surface, because
  "restore it" arrives later and the two edits must not collide. Restore by WITHDRAWING the override
  rules, so the base component's own values apply again rather than a second copy of the hue table.
- **A mark is sized against the thing it marks.** A badge ruled "larger" while it sat alone above
  the title became 20px against a 19px name once moved onto the title's line — louder than the thing
  it marks. **Re-check any size ruled in isolation the moment the element moves.**
- **A slot that carries its own written brief has two fields, not one.** When a picture lands that
  the brief would not have asked for and the owner has ruled it in after seeing what is in it,
  rewrite the brief in the same edit to record what is there and who chose it. An unrevised brief is
  a standing instruction to the next editor to undo the owner's decision, invisible to everyone but
  the person who eventually acts on it.

## Two watermarks, and they are not the same thing

The rule above governs the **item watermark** — a small grey mark identifying whose card this is. It
stands. A **page watermark** is a second, different use, and mixing them is the mistake to avoid.

| | Item watermark | Page watermark |
|---|---|---|
| Answers | *whose card is this* | *where am I* |
| Size | small, ~100px tall | **large, ~360px** |
| Colour | grey, desaturated | **brand colour, unfiltered** |
| Opacity | 10% | **10%** |
| Position | inset from the right, cropped by the card | **centred on the BOTTOM edge of its column, cropped by it** |
| Which mark | the team's, or chosen per item | **a different one at random every visit** |
| Named on screen | never | **yes** — small, muted, bottom right |

**One page watermark per screen, and only on a screen with no owner** — a page already carrying
ownership colour does not also get a landmark behind it. **It reacts to focus, not to attention**: it
brightens roughly 10% → 19% while a field in its column has focus and settles back, a response to an
action rather than to something merely *shown*. **Contrast survives it** — at 10% over white the
field borders still measure above 9:1, and any new placement is measured, not assumed.

## The corner bookmark

A ribbon at the **top right of the card**, 56px wide, brand face, pointed tail, `top:-6px` so it
overhangs the edge and reads as applied rather than drawn, carrying the brand mark at 30px. **It
waves once on arrival** — no loop, off under reduced motion, reusing the organisation's one wave
(see `references/motion.md`).

**It is decoration and must stay decoration.** No browser lets a page bookmark itself, so a click
handler would promise what cannot happen; a bookmark shape wanted as a real control has to name the
real action. **It is not status chrome** either — it says nothing about state, so the framework's
status rules are untouched, and a ribbon that started carrying a word would break them.

## The brand assets

**Pick by the ground, not by habit.** The profile lists every canonical file and the ground each one
belongs on — light ground, brand ground, dark or photographic ground — and which variants carry the
full mark and which are solid.

**Padding is a chosen value, not whatever the export left.** Trim every file to its content and
re-pad it to the ratio the profile states. Exports routinely carry a fifth of their height in
accidental whitespace, which is why a mark looks adrift in a card: **half the gap under a logo is
usually inside the PNG. Measure the alpha bounding box before blaming the CSS.**

**Where the lockup is the largest thing on the screen it is CENTRED.**

**Never describe a brand file from the brand document — count the pixels.** A brand document has
claimed a mark was knocked out when every one of its opaque pixels measured solid, which is why a
lockup on a brand-coloured field read as a bare shape. A mark that needs a detail it does not have
has to be composited.

**A flat lockup is a constraint on motion** — mark, wordmark and tagline are one layer, so nothing in
it moves alone. Where a split set already exists, **reuse it; never re-cut the lockup.** The profile
names the split files and the exact offset and size at which they recombine.

## Time of day

Two clock-driven behaviours, both reading nothing but the hour.

- **The greeting** — morning before 12, afternoon before 17, evening after. The profile carries the
  wording, the face and any capitalisation exception; a named exception to sentence case must be
  carried identically by the copy skill.
- **Evening tint** — after 19:00 and before 06:00 the page ground deepens one step.

**The clock is allowed; the person's history is not.** Time of day is a fact about the world. "Last
time you were here" is a fact about them, and this site does not keep those.

## Type floor

**No text below 14px on any screen.** Check what the size tokens COMPUTE to, not what they are
called: a scale's lower rungs commonly land under the floor, so the token names alone will walk you
under it. The profile lists each rung's computed pixel size, which one is body, and the screens the
floor has already caught — one of them the most security-critical screen on the site.

## Motion

Settled motions: the bookmark's single wave · the page watermark's focus brighten · the card's 3px
lift on hover or focus-within. **Nothing loops on resting content; a loading indicator may loop while
it is loading.** A looping animation on a screen someone is trying to type into is a defect — and the
prohibition is a claim about the tree, so grep its own keyword (`infinite`, a
banned property) against the stylesheets whenever this section is read, and either correct the tree
or scope the rule.

Durations, easing, springs, the reduced-motion contract, press feedback, glass and tracking:
**`references/motion.md`**. The organisation's own wave asset, duration tokens and enforcement gate:
the profile.

## Navigation labels — one label per destination

**Two menu entries may never carry the same label.** Where the label is read in exactly one place —
a search-the-admin destination list — a collision surfaces only there: two identical rows going to
different screens with nothing to tell them apart. **A note is not a check.** Make it a static rule
over the pane table, with a parsed-row floor, so a changed declaration shape fails loudly instead of
passing on zero rows. The profile names the table, the gate and the collision it caught.

## Stylesheets

The rules that decide whether a correct-looking rule does what it says. Full mechanics, with the
generic proof of each: **`references/stylesheets.md`**. The measured cases, files and figures:
`profiles/<org>-cases.md`.

- **Two columns of repeating items share one row step, declared once and read by both.** 84px (76+8)
  beside 96px (84+12) is two internally correct columns and a diagonal — the defect lives in neither.
  Prove it by reading the top edge of every same-index pair and requiring zero difference; one width
  can look level and staircase at another.
- **A rule written against an element name (`svg`, `img`, `table`, `button`) is a decision about
  every instance on the site, including the ones its author was not thinking about.** When something
  inline behaves like a block, read the element-name rules before the component's own, **extend the
  class rule that already exists**, and when the same complaint arrives three times about three
  screens **enumerate every element the rule reaches** rather than waiting for a fourth.
- **Before writing or debugging a modifier, grep the sheet for a second declaration of its base** —
  `grep -n '^\.btn{\|^\.btn {' file.css` — **and where one exists write the modifier at (0,2,0)**
  (`.btn.btn-icon`) so it cannot depend on line order. A shared selector PREFIX is not ownership of
  the box either: a rule sharing a prefix can win four typographic properties and leave position,
  inset, z-index, background and display to the component it sits inside.
- **A custom property crosses only DOWNWARD.** A property declared on a heading is invisible to
  `heading + .grid`, which inherits from the grid's PARENT — five coloured tabs all sat on one
  neutral rule because the fallback in `var(--GROUP-HUE, var(--NEUTRAL))` fired silently. **Treat any
  `var(--x, PLAUSIBLE)` fallback as a defect waiting to hide**: where the fallback would look fine,
  the miss is invisible. Name the value per case, and prove it resolves.
- **A page stylesheet scopes every selector to its page root, and any class shorter than four
  characters is a defect regardless of scope.**
- **Never derive a CSS class, an anchor id or a stored key from a string an editor can change.**
  Group tabs took all three from a slug of the printed label, and every label on a site with a copy
  layer is editable — so renaming a group changed its class, the rule stopped matching, and the tab
  fell to its fallback colour with nothing reporting it. Write the key down beside the label; when
  you fix one of these, keep the OLD derived value as the new key so no rule, anchor or stored
  override breaks in the same edit.
- **Then verify by reading `getComputedStyle` off the rendered element, never the rule.** An inert
  declaration — `align-self:flex-start` with no flex parent, an accent token written where the
  component reads a different one — is indistinguishable from a working one in the source. And a
  base `p { max-width: ... }` means a centred block built from paragraphs centres an empty box
  around left-aligned text until those children get `max-width: none`, so **measure the text
  element, never the container.**
- **A spotlight dims by covering, never by raising.** Four fixed `pointer-events:none` panels around
  the lit rectangle leave it visible because nothing is painted over it — true in any stacking
  context. Lifting cannot work when the lit element sits inside a positioned view wrapper or under a
  sticky header. **Before writing any z-index into an overlay, list every ancestor's computed
  `position`, `z-index`, `transform`, `filter`, `opacity` and `isolation` on the running page.**
- **A `nowrap` anywhere inside a grid or flex child is a claim about that child's minimum width.**
  Those children default to `min-width:auto`, so one nowrap chip set its cell's min-content width and
  grew every card to 454px inside a 358px stage while the container query had collapsed the grid
  correctly. Give every card and its body `min-width:0`, keep nowrap on the short status pill only,
  and before believing a container query at 320/390 enumerate every element whose
  `getBoundingClientRect().right` exceeds `document.documentElement.clientWidth`.

## Editing

- **The round pencil, top right.** 30px circle, 44px target, 1px hairline border, white fill.
  Directors only. Visible on touch, never hover-only. Accessible name includes the item:
  `aria-label="Edit "` plus the item's own name.
- **It opens a pop-up.** Native `<dialog>.showModal()`. Escape closes, the background is inert, focus
  returns to the pencil. Never an inline panel that pushes the page.
- **It scales out of the pencil, not out of the middle of the screen.** `transform-origin` sits on
  the pencil and the pop-up leaves by the path it arrived on, so the pencil and the panel read as one
  object.
- **Inside a dialog, nothing may insert or remove content above the footer on blur.** The footer moves
  under a pointer already travelling to it and the click lands on nothing — met once as "I pressed
  Next and nothing happened", and reported by a harness as a successful click, because it was. Three
  ways out, in order: delete the message and let Next's refusal carry it; reserve the space; put it
  below the footer, which is the move already settled for a struck sentence.
- **Any overlay opened inside a dialog — dropdown, picker, confirm — binds Escape on every element it
  owns, in the capture phase, and calls `stopPropagation`.** The dialog component listens for `cancel`
  on the `<dialog>`, so an unclaimed Escape closes the wizard and loses every field in it. **The
  innermost open thing is what Escape means.**
- **One row per field.** Label column 168px fixed, every control on one line to its right,
  `flex-wrap:nowrap` with horizontal scroll rather than stacking. Widen the dialog before wrapping.
- **A find-a-setting box** above any form over about ten fields; typing dims every row that misses.
- **Quick sliders on the card** for the one or two switches changed most often, so nobody opens a
  form for a two-second change.
- **Hidden, never deleted.** The word is **Hide** — never Withdraw or Delete — and everything hidden
  goes to a recoverable list carrying who hid it and when.
- **The pencil and the bookmark both want the top right.** Where a screen has both, the bookmark
  overhangs the card edge and the pencil sits inside it — check the pair at 390px, which is where
  they collide.
- **A field stored as HTML gets a rich editor, never a textarea.** An event description showed a
  director raw paragraph tags in the box they were asked to type a sentence into. **There is ONE
  editor on the site** — a toolbar over an editable region, acting on the caret, sanitised on the way
  in AND out. Publish it through the host bridge and compose it; a second implementation is a second
  answer to "what does Bold do". A screen with many rich sections shares ONE toolbar because the
  editing command acts on the selection; a form with one rich field puts the toolbar on that field,
  so nobody has to work out which box a floating bar points at.

## The wizard

- **A sparkle** with a pale ring and a faint halo, **in the bottom toolbar** — never in the header,
  never the default route, never the only route.
- **Every screen with a long edit form gets one.** The profile lists them.
- **One question per step**, a progress bar, Back, and "Use the full form" keeping what was entered.
  **It carries every field the full form has**, so nobody is sent back to finish. **It refuses to
  advance** when something is wrong and says why on that step.
- **A fold hides a feature from everyone who does not already know it is there.** A "make it stand
  out" control sat closed on the step a director reaches by pressing the pencil, so the highlight was
  two clicks inside something unnamed. Progressive disclosure is for the rare field, not the one the
  owner asks for by name.

## Errors

Pattern: **failed action → the recovery step.** Nothing else. *"Unable to Continue. End time must be
after start time."* · *"Unable to Continue. A sign-up address must begin with https://."* · *"Unable
to Save. Describe the photo so it works with a screen reader."*

The same sentences appear in the wizard and the full form — the wizard blocks Next, the form blocks
Save and marks the field. Build the checks once.

**Error is one of four kinds of feedback and the only one this site has.** The others are **status**
while something happens, **completion** when it finishes and **warning** before a problem; validating
inline beats validating on submit. The tokens for all four exist (the profile names them) and none
breaks Rule 0, because every one is a response to an action rather than prose under a control at rest.

## Lists

- **Two filter chips at most at the top.** Everything that is a destination rather than a filter —
  past items, hidden items — goes in a row at the **bottom**, under a rule.
- **Group by month in `<details>`,** first open, a decorative emoji before the name and a count after
  it. **A "next three" rail** above the list where the page answers "what is coming".
- **Yours first** — the signed-in person's team under its own name, no "Yours" chip, no sentence
  explaining it.
- **A group heading is a tab, and a count beside it is a second true number for a band whose members
  are visible underneath it.** Counts come off the tabs and stay in the filter pop-up, which is where
  somebody asking "how many" is looking.
- **An edge resists, it does not stop dead**: rubber-band with progressive resistance past the top
  and spring home, and replace the hard divider under a sticky header with a short fade, drawn only
  where floating chrome actually overlaps content.

## Calendars

One filter group headed **Filter**, whose chips are **layers** switched on and off, not one choice.
Cells roomy, a deliberate blank strip under the last item, three items then **"+N more"** opening the
day. **Weekends hide themselves** when nothing falls on one. Repeating items take **↻ before the
name** — not a dotted border, not colour alone; it survives being printed.

## Settling a whole look

- **To show a whole look, repaint the REAL site**: fold the preview, inject a token-override layer
  and a toolbar before `</body>`, and **count the override lines — that count is the port-difficulty
  evidence.** Recipe, and the specificity trap it hits: `references/previews.md`.
- **Run `simulated-owner-review` BEFORE the first file goes out.** One round sent, reviewed, then
  re-sent six files because it ran after.
- **Record what was NOT taken**, by name, so nobody re-proposes it. The profile carries both lists —
  what was ruled in and what was ruled out — and the instruction not to re-open a settled look
  without new instruction.
- **Where two stylesheets both declare `:root`, "the token says X" is a claim about ONE of two
  files.** Count the overlap, name which file you read, and say whether load order is the only thing
  keeping the duplicate from painting. Counts are in the cases file.

## Showing the owner a screen

Full method, with the enumeration and grounding rules in detail: **`references/previews.md`**.

- **Open the screen you are replacing before you design anything to replace it**: screenshot it at
  1280 and 390 and paste its `outerHTML` into the spec, above every back-end question. Grounding a
  design in the data model is not grounding it in the screen. Resolve every selector the design
  depends on against the running DOM and record its measured rectangle; never read one out of a
  stylesheet. A preview that inlines a production stylesheet **inlines the whole file in production
  order** — a selector-matched subset forks, and its first casualty is the `:root` nobody selected.
- **Before drawing any option for a shared element, enumerate it mechanically and report the count**
  — grep every class that renders it, count the call sites — and read the table that fills it for
  **every state it has**, not the screen you were shown. "Delete the second bar" silently deleted the
  only route between the pages inside an area.
- **A preview mounts the component's REAL code and expresses each option as a delta on it**, printed
  under the drawing. Where a component manages its own DOM the delta is CSS (`display:none`, `order`),
  never a moved or deleted node: a fitting routine re-inserts every node it built on the next
  re-measure.
- **Assert the rendered result after the delta in code**, not by looking at one frame, and **give
  every layout claim the width it stops being true at, measured** — "stacks below 560px" was one line
  down to 816px with the label the owner ruled for.
- **Build the options against the real tokens in one standalone HTML file**, with a toolbar switching
  between them and between widths — an owner rules faster on a thing they can click. **Where two
  options differ only while you are touching them, give the page a button that performs the gesture
  and draws the motion**; a side-by-side pair at rest has shown nothing, twice.
- **Embed the fonts, and measure whether they loaded.** A webfont CDN has been both unreachable and
  reachable from the same sandbox weeks apart, and `document.fonts.check()` answers about the CSS
  match rather than the network — it returns `true` while everything renders in a fallback face.
  Install the font package, inline the woff2, verify with `[...document.fonts].map(f => f.status)`.
- **Remove the controls for things the owner has decided.** A settled choice left adjustable invites
  re-opening it.
- **Offer the next batch of ideas, not a finished answer.** Rounds of six: the rejections are what
  define the page, and they are recorded so nobody re-proposes them.
- **When a new instruction contradicts a ruling of the owner's, quote the ruling and ask.** Asking
  has produced a better answer than either side of the contradiction.

## Pre-flight

Before delivering any screen:

- No helper text survives that the owner has not seen · every form row is one row · colour resolves
  through type → contact's team → fallback · the pencil is top right and the editor is a pop-up ·
  anything removable is Hide, not delete · a long form carries the sparkle · every error reads
  failed-action-then-recovery · no asset the profile forbids is anywhere in the repository.
- **No text under 14px** · one surface treatment per element, and any perforation names the
  background colour it depends on · a page watermark only on a screen with no owner, bottom-anchored
  and named · the right brand file for the ground it sits on · every animation checked in its
  reduced-motion state · **the screen checked at 320px, not just at phone width** · anything that
  looks like a control but is decoration carries no click handler.
- **Every navigation label across the pane table is unique**, and any prohibition this file states
  was grepped against the tree it governs in the same read.
- **No class, id or stored key is derived from an editable string** · a colour read from a family is
  checked against what that family's other members mean · a person card's hue comes from the STORED
  team, never from a parsed title · any size ruled in isolation is re-checked once the element moves ·
  a field stored as HTML is edited in the site's ONE rich editor · **a `var(--x, PLAUSIBLE)` fallback
  is proved to resolve, on the rendered element.**
- **Any new motion reuses a settled one or names the one it could not use** · a claim about what is
  inside a brand file is measured, not quoted from the brand document · anything animating the mark
  uses the split files rather than re-cutting the lockup.
- Every layout claim carries **the width it stops being true at, measured** · every rule that matters
  is verified with `getComputedStyle` **off the rendered element, never the rule**, and off the text
  element rather than its container · no modifier written without grepping for a second declaration
  of its base · no z-index written into an overlay without listing every ancestor's computed stacking
  properties on the running page · nothing above a dialog's footer inserts or removes on blur · every
  overlay inside a dialog claims Escape in the capture phase.
- **Every duration in a `transition:` is a token**, and the motion gate says so · a duration is chosen
  by **role**, never by the nearest number · a pressed state responds on `pointerdown`, and is colour
  or opacity rather than transform under reduced motion · a spring is stated as damping ratio and
  response · any translucent surface answers `prefers-reduced-transparency` and `prefers-contrast` in
  the same change · **a prohibition is written so it can be grepped, and grepped against the tree
  before it is believed.**
- The profile's own dated pre-flight list was read and met.
