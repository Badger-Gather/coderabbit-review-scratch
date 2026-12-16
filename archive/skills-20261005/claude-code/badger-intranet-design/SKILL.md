---
name: badger-intranet-design
description: "The Badger Supports intranet's visual and interaction system — colour by ownership, the date-block card, the round pencil, edit-in-a-pop-up, quick sliders, the sparkle wizard, one-row forms, the paper surfaces and dotted edges, the corner bookmark, the page watermark, motion and the duration tokens a tier-2 gate enforces, stylesheet specificity and scoping, and the standing no-helper-text rule. Use whenever any screen on home.badgersupports.org is built, redesigned, debugged for layout or spacing, or shown to the owner for a ruling — and whenever a CSS rule, transition, overlay, dialog or shared page element on that site is written or changed; load alongside badger-intranet-framework (architecture) and bss-intranet-copy (wording). Settled 2026-08-11, extended by the sign-in round, the 2026-08-20 motion round and the September 2026 apple-design port."
---

# Badger Supports Intranet — Design System

Internal skill for Nicholas. Settled across six previews on 11 August 2026, 70 rulings.
Full record: `EVENTS-DECISIONS-20260811.md` in the transfer package.
**Extended the same day by the sign-in round** — twenty more rulings, recorded in
`docs/signin-rebuild/DECISIONS.md`. The sections marked *(sign-in round)* are the additions;
nothing above them changed.

**This is transcription, not taste.** Every rule below was paid for by a correction.

## Which skill controls

| Question | Skill |
|---|---|
| How does it look and behave? | **this skill** |
| How is it built, what is the architecture? | `badger-intranet-framework` |
| What does it say? | `bss-intranet-copy` |

Where this skill and `bss-intranet-copy` both touch a string, **copy wins on the words and this
skill wins on whether the string exists at all.**

## Rule 0 — no helper text

His words, 2026-08-11: *"I really hate helper text."*

**A sentence under a control earns its place or it goes.** Never add explanatory prose beneath a
field, a switch, a button or a card. If the label does not carry the meaning, fix the label.

- Write the control, delete the sentence under it, and check whether anything was lost.
- If you believe a sentence is load-bearing, **show it to him and ask** before it ships.
- This applies to every existing page too: the queue carries a standing sweep item — admin panel,
  training, resources, roster first.
- Exceptions, and only these: an **error**, a **legal or policy sentence**, and a **wizard step's
  question**. Those are the content, not commentary on it.

**A sentence he has struck can come back OUTSIDE the frame** *(sign-in round)*. On 11 Aug he cut
the helper line under the sign-in email field, then wrote a different sentence himself and told
me to *"move this to be outside the frame."* Under a control it was commentary; below the card,
addressed to the whole screen, it is orientation. Rule 0 is about **position**, not about whether
a sentence may exist at all — so when something reads as needed, the move to make is out of the
control's gravity, not into a smaller font.

## Colour is ownership

Six hues and a fallback. Never introduce a seventh.

| Colour | Hex | Tint | Owns |
|---|---|---|---|
| Green | `#2C6E4E` | `#E7F2EC` | Wellness & Support — training, Peer Support Groups, the W&S team |
| Blue | `#1F5E86` | `#E8F1F8` | Workshops |
| Orange | `#A85207` | `#FBEEE1` | Craft Nights |
| Dark yellow | `#8A6100` | `#FAF1DC` | Engagement |
| Purple | `#6E4194` | `#F1EAF8` | Business |
| Red | `#a40000` | `#FBECEC` | Executive |
| Grey | `#57524F` | `#EFEDEA` | Everything else |

**Resolution order:** the item's type decides the colour → failing that, **the primary contact's
directorate** decides it → failing both, grey. A new kind of thing is never colourless and nobody
has to remember to set one.

Red for Executive sits beside the red primary button by his explicit choice. Watch it. **The
Executive red is `#a40000` — a shade darker than the `#B60000` primary — ruled 28 Aug 2026 ("keep the
darker red that paints today").** `tokens.css` carries it as `--own-exec`; the comment beside it that
says Executive is `#B60000` is stale, and this table used to agree with the comment rather than the
token. Read the token, never the comment.

**Signed-out chrome has no owner** *(sign-in round)*. The sign-in page, the public legal page and
the notice gate belong to nobody, so they use brand red and the neutrals only. Do not resolve an
ownership hue on a screen where there is no session to own anything.

**The ownership hues and the surface neutrals are different families.** A new neutral — a dotted
rule, a paper tint — is not a seventh hue and does not spend the ceiling. It must, however, be
derived from `--line` / `--cream` rather than typed fresh: `#CDBBA2` (the strong dotted rule) is
the hairline darkened, and that is the only reason it is allowed to exist.

## Surfaces and edges *(sign-in round)*

His words, 2026-08-11: *"I love the dotted line look, we should use that elsewhere too."* The
intranet's ground is paper. There are now four ways to say so, and they do not stack — **one
surface treatment per element.**

| Treatment | What it is | Where it belongs |
|---|---|---|
| **Paper grain** | two radial-dot gradients, 7px and 11px | the page behind everything. Already sitewide. |
| **Dotted rule** | `--dot-line: 2px dotted var(--line)` | a border that should read as soft — a callout box, a rule above a footer, the edge of a quiet panel |
| **Strong dotted rule** | `--dot-line-strong: 3px dotted #CDBBA2` | a real division between two halves of one object |
| **Perforation** | a 16px strip punched with circles of the *background* colour — `radial-gradient(circle at 50% 8px, var(--cream) 6px, transparent 6.5px) repeat-y`, `background-size:16px 18px` | the seam between two panes of one card, where "these were torn apart" is the idea |
| **Ruled paper** | `repeating-linear-gradient(to bottom, transparent 0 27px, rgba(57,55,55,.075) 27px 28px)` | a cream panel that is meant to read as a page someone writes on |

**A perforation is coloured by what is behind it, not by what it divides.** It punches holes of
the page colour through the card. That means it is only correct while the surface behind the card
is `--cream` — put a perforated card on any other ground and the punch colour moves with it, or
the effect inverts and looks like a defect. Say so wherever one is used.

**Below the stacking breakpoint a perforation becomes a strong dotted rule.** A vertical
perforation on a phone is a horizontal one, and punching it in the wrong axis is worse than not
having it.

## The card

- **Date block on the left.** Weekday, day number, month, then the time under a rule. Fixed
  position on every card so a column of cards scans as a column of dates.
- **Compact is the default.** 94px date column · 34px day number · 19px title · 14.5px body.
  Comfortable (126/46/24/16) stays available as a setting, never as the default.
- **Status and every action on one row.** The status pill first, then the primary button.
- **One emphasised button per card.** On an event that is Sign Up. Secondary actions are outline;
  tertiary are ghost.
- **Add to Calendar is a small icon button in the left corner** of the action row, never a
  full-width or emphasised control.
- **Watermark:** the campus landmark PNGs in `repo/assets/img/*-red.png`, one per team.
  **Ruled 2026-08-11: Medium (10% opacity), Small (100px tall), Grey** — `filter:grayscale(1)`,
  inset 26px from the right, cropped by the card. Choosable per item from all eleven landmarks
  plus a **?** for random; random is the default. These are the org's own drawings — **no UW brand
  asset ever enters `repo/`** (CLAUDE.md rule 5), and "the UW icons" in conversation means these.
  Default mapping: carillon W&S · Science Hall Workshops · Memorial Union Craft Nights · Red Gym
  Engagement · Capitol Business · Bascom Executive · Observatory everything else. Lady Forward,
  Music Hall, the Arch and the animals are held in reserve.
- **A card with a photograph** puts the image in a 210px column between the date block and the
  body, and **drops the watermark** — the two never share a card. Below 760px the photo column is
  dropped outright rather than shrunk.
- **A slot that carries its own written brief has two fields, not one.** When a picture lands that
  the brief would not have asked for and he has ruled it in after seeing what is in it, rewrite the
  brief in the same edit to record what is there and who chose it. An unrevised brief is a standing
  instruction to the next editor to undo his decision, invisible to everyone but the person who
  eventually acts on it. Evidence: `references/cases.md` §7.

## Two watermarks, and they are not the same thing *(sign-in round)*

The rule above governs the **item watermark** — a small grey landmark identifying whose card this
is. It stands. The sign-in round settled a second, different use, and mixing them is the mistake
to avoid.

| | Item watermark | Page watermark |
|---|---|---|
| Answers | *whose card is this* | *where am I* |
| Size | 100px tall | **360px** |
| Colour | grey, `filter:grayscale(1)` | **red — no filter** |
| Opacity | 10% | **10%** |
| Position | inset 26px from the right, cropped by the card | **centred on the BOTTOM edge of its column, cropped by it** — his correction: *"more anchored on the bottom"* |
| Which landmark | the team's, or chosen per item | **a different one at random every visit** |
| Named | never | **yes** — Caveat 1.05rem, muted, bottom right |

**One page watermark per screen, and only on a screen with no owner.** A page that already
carries ownership colour does not also get a landmark behind it; that is two systems answering
the same question at once.

**It reacts to focus, not to attention.** The page watermark brightens from 10% to about 19%
while any field in its column has focus, and settles back — a response to an action the person
took, never to something merely being *shown*. Rule 9 in `badger-intranet-framework` governs what
gets written down; the same instinct governs what the interface is allowed to notice.

**Contrast survives it.** At 10% red over white the field borders still measure above 9:1. Any new
placement gets measured, not assumed.

## The corner bookmark *(sign-in round)*

His ask, 2026-08-11: *"I want there to be a bookmark icon to be on the top right hand corner."*

- A ribbon at the **top right of the card**, 56px wide, `--red` face, pointed tail,
  `top:-6px` so it overhangs the edge and reads as applied rather than drawn.
- It carries **`bss-hand-cream.png`** at 30px — the cream hand with the red heart.
- **It waves once on arrival.** 1.5s, 0.45s delay, no loop, off under reduced motion. The
  angles are in `@keyframes wave` and they are the org's wave everywhere — see **Motion** below.
- **It is decoration and it must stay decoration.** No browser lets a page add itself to
  bookmarks, so a click handler here would promise something that cannot happen. If a bookmark
  shape is ever wanted as a real control, it has to name the real action instead.
- **It is not status chrome.** It says nothing about state, so rule 8 in
  `badger-intranet-framework` is untouched. A ribbon that started carrying a word would break it.

## The brand assets *(sign-in round)*

Five canonical files, ruled 2026-08-11, living in `brand/` in the transfer package until the
sitewide swap is scheduled. **Pick by the ground, not by habit.**

| Ground | File |
|---|---|
| cream or white | `bss-lockup-red.png`, or `bss-hand-red.png` for the mark alone |
| **brand red** | `bss-lockup-white.png` · **`bss-hand-cream.png`** — the heart stays brand red |
| charcoal, or a photograph | `bss-hand-white.png` — **solid white, no heart at all** |

**Padding is a chosen value, not whatever the export left.** Every file is trimmed to its content
and re-padded **10% of the content height top and bottom, 3% either side** — his instruction:
*"There should be more space in the logo at the top and the bottom, it shouldn't be too tight."*
The sources carried 20–23% accidental whitespace, which is why the mark looked adrift in a card:
half the gap under a logo is usually inside the PNG. **Measure the alpha bounding box before
blaming the CSS.**

**On the sign-in page the lockup is CENTRED.** His explicit instruction, and it holds anywhere the
lockup is the largest thing on the screen.

**Never describe a brand file from `BRAND-ASSETS.md` — count the pixels.** **Only
`bss-hand-cream.png` and `bss-hand-red.png` carry a heart**; a white mark that needs one has to be
composited (the pixel counts: `references/cases.md` §12).

**The lockup is flat, and that is a constraint on motion.** Hand, wordmark and tagline are one
layer, so nothing in it moves alone. The split is already done, in the transfer package's
`Intranet Welcome Email/email-picture-kit.zip`: `bss-wordmark-white.png` (hand erased),
`bss-hand-wave.png` (the hand alone at lockup size), `bss-lockup-white-redheart.png` and
`bss-hand-white-redheart.png`. They recombine without a seam because the hand sits at **x 18,
y 32, 214 × 276 inside the 700 × 415 lockup**. **Reuse those four; never re-cut the lockup.**

## Time of day *(sign-in round)*

Two clock-driven behaviours, both settled 2026-08-11, both reading nothing but the hour.

- **The greeting** — `Good Morning.` before 12, `Good Afternoon.` before 17, `Good Evening.`
  after. Caveat 600, `--red-dark`. **Both words capitalised**, his correction, even though it is a
  complete sentence — this is a named exception to the sentence-case habit and
  `bss-intranet-copy` should carry the same line.
- **Evening tint** — after 19:00 and before 06:00 the page cream deepens `#F2EBE1` → `#EDE1D2`.

**The clock is allowed; the person's history is not.** Time of day is a fact about the world.
"Last time you were here" is a fact about them, and this site does not keep those.

## Type floor *(sign-in round)*

**No text below 14px on any screen.** `--fs-3` computes to **13.4px** and `--fs-2` to 12.5px, so
the token names alone will walk you under the floor. Body copy is **`--fs-4`, 14.4px**. The
sign-in help panel had been running at `--fs-2` — 12.5px on the most security-critical screen on
the site — which is what the floor exists to catch.

## Motion *(sign-in round, extended 2026-08-20; apple-design port ruled 8–12 September 2026)*

Settled motions: the bookmark's single wave · the page watermark's focus brighten · the card's 3px lift on
hover or focus-within. **Nothing loops on resting content; a loading indicator may loop while it is
loading.** A looping animation on a screen someone is trying to type into is a defect — and the prohibition
is a claim about the tree, so grep its own keyword (`infinite`, a banned property) against the stylesheets
whenever this section is read, and either correct the tree or scope the rule.

Every ruling in full — durations, easing, the reduced-motion contract, and the apple-design port's
decisions: `references/motion.md`.

## Admin screens — one layout system *(AD4OCT-7, ruled 4 Oct 2026)*

His brief: *"inconsistent spacing, gaps, misaligned fields, repeated menu bars, unclear grouping."*
Every Admin screen is built from one set of shared classes (`ADMIN LAYOUT — ONE SYSTEM` in
`intranet.css`). The full rules, the class table and the per-screen check are in
`references/admin-layout.md`. Read it before touching any admin pane.

- **One title (the header's) and one level of local navigation (the side cards).** A pane never
  draws a second title, a tab bar or a second menu. Its parts get section headings.
- **Two gaps only**: `--s2` between related controls, `--s5` and a hairline between unrelated groups.
- **Actions**: one bar at the top of the card, primary first. Row actions sit at the row's right
  edge. Destructive actions go last in danger ink (`.adm-danger`), never in red fill.
- **Fields**: a 168px label column, and a control as wide as its value (`.adm-w-num/short/med/long`).
  A control inside a list row carries a visible label.
- **Lists are `lead · main · acts` rows** whose text wraps inside main. Tables only for comparing
  rows, inside `.table-scroll`. Rare tools go in a closed `details.adm-fold`.
- **Below 768px** labels go above fields and row actions go under the row's text. Nothing scrolls
  sideways at 390 or 320.
- **Two menu entries may never carry the same `nav` label** — `gates/rules.mjs` RULE 5 checks it
  (`editlog` and `changelog` both read "Changes" until 7 Sep 2026).

## Stylesheets

The rules that decide whether a correct-looking rule does what it says. Every case behind them —
the figures, the files, the screens — is in `references/cases.md` §1–§5.

- **Two columns of repeating items share one row step, declared once and read by both.** A left
  column stepping 84px (76 + 8) beside a right stepping 96px (84 + 12) is two internally correct
  columns and a diagonal: the defect lives in neither of them, and a number typed into two places
  agrees on the day it is written and drifts the first time one side is adjusted. Prove it by
  reading the top edge of every same-index pair and requiring the difference to be zero — a
  screenshot at one width can look level and staircase at another.
- **A rule written against an element name (`svg`, `img`, `table`, `button`) is a decision about
  every instance on the site, including the ones its author was not thinking about.** When
  something inline behaves like a block, read the element-name rules before the component's own,
  **extend the class rule that already exists** (`h1 .ic, h2 .ic`) rather than adding a new one,
  and when the same complaint arrives three times about three screens, **enumerate every element
  the rule reaches** instead of waiting for a fourth.
- **Before writing or debugging a modifier, grep the sheet for a second declaration of its base**
  — `grep -n '^\.btn{\|^\.btn {' file.css` — **and where one exists write the modifier at (0,2,0)**
  (`.btn.btn-icon`) so it cannot depend on line order.
- **Check which properties an overriding rule actually claims.** A shared selector prefix is not
  ownership of the box: `.mk-line .lb` wins on four typographic properties and leaves position,
  inset, z-index, background and display to the lightbox.
- **A page stylesheet scopes every selector to its page root, and any class shorter than four
  characters is a defect regardless of scope.**
- **Then verify by reading `getComputedStyle` off the rendered element, never the rule.** An inert
  declaration — `align-self:flex-start` with no flex parent, `--acc`/`--acc-tint` where the
  component reads `--tint`/`--acc-ink` — is indistinguishable from a working one in the source. And
  `base.css:117`'s `p { max-width: var(--maxw-read) }` means a centred block built from paragraphs
  is centring an empty box around left-aligned text until those children get `max-width: none`, so
  **measure the text element, never the container**.
- **A spotlight dims by covering, never by raising.** Four fixed panels around the lit rectangle,
  `pointer-events:none`, leave it visible because nothing is painted over it — true in any stacking
  context, needing no z-index and no ancestor changes. Lifting cannot work when the lit element
  sits inside `#view` (`position:relative;z-index:1`) or under the sticky header at 40. **Before
  writing any z-index into an overlay, list every ancestor's computed `position`, `z-index`,
  `transform`, `filter`, `opacity` and `isolation` on the running page.**
- **A `nowrap` anywhere inside a grid or flex child is a claim about that child's minimum width.**
  Grid and flex children default to `min-width:auto`, so one `white-space:nowrap` chip set the
  min-content width of its cell and grew every card to 454px inside a 358px stage while the
  container query had collapsed the grid correctly — right layout, wrong look. Give every card and
  its body `min-width:0`, keep nowrap on the short status pill only, and before believing a
  container query at 320/390 enumerate every element whose `getBoundingClientRect().right` exceeds
  `document.documentElement.clientWidth`; a screenshot at 1280 cannot see it
  (`references/cases.md` §11).

## Editing

- **The round pencil, top right.** 30px circle, 44px target, 1px `--line` border, white fill.
  Directors only. Visible on touch, never hover-only. Accessible name includes the item:
  `aria-label="Edit Pumpkin Painting"`.
- **It opens a pop-up.** Native `<dialog>.showModal()`. Escape closes, the background is inert,
  focus returns to the pencil. Never an inline panel that pushes the page.
- **It scales out of the pencil, not out of the middle of the screen** *(apple-design port)*.
  `transform-origin` sits on the pencil and the pop-up leaves by the path it arrived on, so the
  pencil and the panel read as one object.
- **Inside a dialog, nothing may insert or remove content above the footer in response to focus
  leaving a field.** The footer moves under a pointer already travelling to it and the click lands
  on nothing — a person meets this once as "I pressed Next and nothing happened", and a harness
  reports the click as successful because it was. Three ways out, in order: delete the message and
  let the refusal on Next carry it; reserve the space so the height never changes; put it below the
  footer, the same move the sign-in round already settled for a struck sentence.
- **Any overlay opened inside a dialog — a dropdown, a picker, a confirm — binds Escape on every
  element it owns, in the capture phase, and calls `stopPropagation`.** `components.dialog()`
  listens for `cancel` on the `<dialog>`, so an unclaimed Escape closes the wizard and loses every
  field in it. **The innermost open thing is what Escape means.**
- **One row per field.** Label column 168px fixed; every control on one line to the right;
  `flex-wrap:nowrap` with horizontal scroll rather than stacking. Widen the dialog before you wrap
  a row.
- **A find-a-setting box** above any form with more than about ten fields. Typing dims every row
  that does not match.
- **Quick sliders on the card** for the one or two switches changed most often, so the form is not
  opened for a two-second change.
- **Hidden, never deleted.** The word is **Hide**, never Withdraw or Delete. Everything hidden goes
  to a recoverable list carrying who hid it and when.
- **The pencil and the bookmark both want the top right corner** *(sign-in round)*. On a screen
  that has both, the bookmark overhangs the card edge and the pencil sits inside it — but check
  the pair at 390px before shipping, because that is where they collide.

## The wizard

- **A ✨ sparkle** with a `#C6BCE6` ring and a `rgba(110,65,148,.10)` halo, **in the bottom
  toolbar**. Never in the header, never the default route, never the only route.
- **Every screen with a long edit form gets one.** Event, bulk add, settings, start of year, roster
  import, area cards, training assignment, Peer Support Groups.
- **One question per step**, a progress bar, Back, and "Use the full form" which keeps what was
  entered.
- **It carries every field the full form has.** Nobody is ever forced back to the form to finish.
- **It refuses to advance** when something is wrong, and says why on that step.

## Errors

Pattern: **failed action → the recovery step.** Nothing else.

- *"Unable to Continue. End time must be after start time."*
- *"Unable to Continue. A sign-up address must begin with https://."*
- *"Unable to Save. Describe the photo so it works with a screen reader."*

The same sentences appear in the wizard and in the full form. The wizard blocks Next; the form
blocks Save and marks the field. Build the checks once.

**Error is one of four kinds of feedback, and it is the only one this site has** *(apple-design
port)*. The others are **status** while something is happening, **completion** when it finishes
and **warning** before a problem — and validating inline beats validating on submit. The tokens
exist already: `--status-info`, `--status-ok`, `--status-warn-ink`, `--status-danger-ink`. None of
them breaks Rule 0: every one is a response to an action, not prose under a control at rest.

## Lists

- **Two filter chips at most at the top.** Everything else that is a destination rather than a
  filter — past items, hidden items — goes in a row at the **bottom**, under a rule.
- **Group by month in `<details>`,** first open, an emoji before the name and a count after it.
  The emoji is decorative and screen readers skip it.
- **A "next three" rail** above the list where the page answers "what is coming".
- **Yours first.** Where a list spans teams, the signed-in person's directorate comes first under
  its own name. No "Yours" chip and no sentence explaining it.
- **An edge resists, it does not stop dead** *(apple-design port)*. Past the top of a long list,
  rubber-band with progressive resistance and spring home, and replace the hard divider under a
  sticky header with a short fade — drawn only where floating chrome actually overlaps content.

## Calendars

- One filter group, headed **Filter**, whose chips are **layers** you switch on and off — not one
  choice.
- Cells roomy, a deliberate blank strip under the last item, three items then **"+N more"** opening
  the day.
- **Weekends hide themselves** when nothing falls on one.
- Repeating items are marked with **↻ before the name** — not a dotted border, not colour alone.
  It survives being printed.

## The look, as ruled 27 August 2026 — the visual-refresh round

Four rulings from a read-only exploration (deliverables in `Intranet Visual Refresh 20260827/`; the
port is not yet done, so the live site still shows the previous look). Do not re-open without new
instruction from him.

1. **Base look: Clean.** Paper `#FAF7F2`, cream-deep `#F0EAE0`, shelf `#FCFAF6`, line `#E8E0D4`, radii
   10/8/6, shadows .05/.05 + .08/.09, track-caps .11em, find bar 12px. **No More Sugar — titles keep
   Baloo 2**; no poster underline; the resource-button demotion not taken. Whole delta from today:
   13 tokens + 3 rules, which is the port-difficulty evidence.
2. **Craft Nights stays orange** — re-confirmed against the posters' purple with the evidence in front
   of him.
3. **The page-colour wash is IN** — one rule over the five `body[data-page]` pages, a 30% tint→cream
   gradient to 430px, fixed. Washed grounds measured: ink ≥10.55, muted ≥6.35, link red ≥6.27.
4. **Paper is the Clean off-white.**

**Not taken, so nobody re-proposes them:** More Sugar titles · the underline · calmer repeated card
buttons · owned-card tints · torn edge · sticker shadow · highlight pill. Each stays a one-token or
one-rule change if HE re-opens it.

**To show him a whole look, repaint the REAL site: fold the preview, inject a token-override layer
and a toolbar before `</body>`, and count the override lines — that count is the port-difficulty
evidence.** Recipe and the specificity trap it hit: `references/cases.md` §10. **Run
`simulated-owner-review` BEFORE the first file goes out** — this round sent, reviewed, then re-sent six.

**Until the token fold lands, "the token says X" is a claim about ONE of two files** — `tokens.css`
and `intranet.css` both declare `:root`, 64 names live in both, and `--border` means different things
in each. Counts in `references/cases.md` §9.

## Showing him a screen *(sign-in round)*

How the twenty rulings above were actually got, in four rounds and about an hour. The two cases
that set the grounding and enumeration rules are in `references/cases.md` §6 and §8.

- **Open the screen you are replacing before you design anything to replace it: screenshot it at
  1280 and 390 and paste its `outerHTML` into the spec, above every back-end question.** Grounding
  a design in the data model is not grounding it in the screen. **Every selector the design depends
  on is resolved against the running DOM and its measured rectangle recorded**, never read out of a
  stylesheet. When a preview must inline a production stylesheet, **inline the whole file in
  production order** — a selector-matched subset is a fork whose first casualty is the `:root`
  block nobody selected for.
- **Before drawing any option for a shared element, enumerate it mechanically and report the
  count** — grep every class that renders it and count the call sites — and read the table that
  fills it for **every state it has**, rather than the screen you were shown. "Delete the second
  bar" silently deletes the only route between the pages inside an area.
- **A preview of a component mounts that component's real code** — `BSI.shell.create()`, the real
  `components.button()` — **and expresses each option as a delta on it**, printed under the
  drawing. Where a component manages its own DOM the delta is CSS (`display:none`, `order`), never
  a moved or deleted node, because `fit()` re-inserts every `<li>` it built on the next re-measure.
- **Assert the rendered result after the delta in code**, not by looking at one frame, and **give
  every layout claim the width it stops being true at, measured** — "one line, stacks below 560px"
  was one line down to 816px with the label he ruled for, and 768 is a width this project checks.
- **Build the options against the real tokens in one standalone HTML file**, with a toolbar that
  switches between them and between widths. He rules faster on a thing he can click than on a
  description of it. **Where two options differ only while you are touching them, give the page a
  button that performs the gesture for you and draws the motion** — a side-by-side pair at rest
  showed him nothing, twice.
- **Embed the fonts, and measure whether they loaded — do not assume either way.**
  `fonts.googleapis.com` has been unreachable from the cloud sandbox (27 Aug 2026) and reachable
  from it (3 Sep 2026), and `document.fonts.check()` answers about the CSS match rather than the
  network, so it returns `true` while everything renders in a fallback face. `npm i @fontsource/...`
  and inline the latin woff2. Verify with `[...document.fonts].map(f => f.status)`.
- **Remove the controls for things he has decided.** He asked for this by name: *"get rid of the
  sliders and bars from things I've decided."* A settled choice left adjustable invites re-opening
  it, and the toolbar stops showing what is actually still open.
- **Offer the next batch of ideas, not a finished answer.** Three rounds of six each; he kept six,
  then one, then three. The hit rate looks poor and is not — the rejections are what defined the
  page, and they are recorded so nobody proposes them again.
- **When a new instruction contradicts a ruling of his, quote the ruling and ask.** His 3 Aug rule
  put all the sign-in reassurance in a closed panel; every option on 11 Aug opened it. Asking got
  a better answer than either — one line out, the rest still collapsed.

## Pre-flight

Before delivering any intranet screen: no helper text survives that he has not seen · every form
row is one row · colour resolves through type → contact's directorate → grey · the pencil is top
right and the editor is a pop-up · anything removable is Hide, not delete · a long form carries the
sparkle · every error reads failed-action-then-recovery · no UW brand asset anywhere in `repo/`.

*(sign-in round, added 2026-08-11)* — **no text under 14px** · one surface treatment per element,
and any perforation names the background colour it depends on · a page watermark only on a screen
with no owner, bottom-anchored and named · the right brand file for the ground it sits on ·
every animation checked in its reduced-motion state · **the screen checked at 320px, not just at
phone width** · anything that looks like a control but is decoration carries no click handler.

*(added 2026-09-13)* — **every `nav` label across `ADMIN_PANES` is unique**, and any prohibition this file states was grepped against the tree it governs in the same read.

*(admin layout, added 2026-10-04)* — an admin screen uses the shared `.adm-*` layout classes and no inline layout style · one title and one navigation set · before and after screenshots at 1280 and 390, looked at · no horizontal scroll and no clipped text, measured.

*(motion round, added 2026-08-20)* — **any new motion reuses a settled one or names the one it
could not use** · a claim about what is inside a brand file is measured, not quoted from
`BRAND-ASSETS.md` · anything animating the hand uses the four split files rather than re-cutting
the lockup.

*(stylesheet round)* — every layout claim carries **the width it stops being true at, measured** ·
every rule that matters is verified with `getComputedStyle` **off the rendered element, never the
rule**, and off the text element rather than its container · no modifier written without grepping
for a second declaration of its base · no z-index written into an overlay without listing every
ancestor's computed stacking properties on the running page · nothing above a dialog's footer
inserts or removes on blur · every overlay inside a dialog claims Escape in the capture phase.

*(apple-design port, added 2026-09-12)* — **every duration in a `transition:` is a token**, and
`gates/motion_tokens.mjs` says so at tier 2 · a duration is chosen by **role**, never by the
nearest number · a pressed state responds on `pointerdown`, and is colour or opacity rather than
transform under reduced motion · a spring is stated as damping ratio and response · any
translucent surface answers `prefers-reduced-transparency` and `prefers-contrast` in the same
change · **a prohibition is written so it can be grepped, and grepped against the tree before it
is believed.**