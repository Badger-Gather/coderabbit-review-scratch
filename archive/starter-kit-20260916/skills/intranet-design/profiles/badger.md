# Profile: Badger Supports — home.badgersupports.org

Internal profile for Nicholas. Settled across six previews on 11 August 2026, 70 rulings
(`EVENTS-DECISIONS-20260811.md`), extended the same day by the sign-in round's twenty
(`docs/signin-rebuild/DECISIONS.md`) — sections marked *(sign-in round)* are those additions.
Extended again by the motion round (2026-08-20), the visual-refresh round (27 August 2026), the
apple-design port (8–12 September 2026) and the people/roster round (15 September 2026).

**This is transcription, not taste.** Every value below was paid for by a correction. Case
narratives, with the figures and files: `profiles/badger-cases.md`.

## Contents

- [Sibling skills](#sibling-skills)
- [Rule 0 — his words and the standing sweep](#rule-0--his-words-and-the-standing-sweep)
- [Colour is ownership — the table](#colour-is-ownership--the-table)
- [Badger SPILL breaks the naming](#badger-spill-breaks-the-naming)
- [Executive red, and the stale comment](#executive-red-and-the-stale-comment)
- [Signed-out chrome](#signed-out-chrome)
- [Neutrals](#neutrals)
- [Surfaces and edges — the declarations](#surfaces-and-edges--the-declarations)
- [The card](#the-card)
- [The item watermark — the landmarks](#the-item-watermark--the-landmarks)
- [The page watermark](#the-page-watermark)
- [The corner bookmark](#the-corner-bookmark)
- [The brand assets](#the-brand-assets)
- [Time of day](#time-of-day)
- [Type floor](#type-floor)
- [Motion](#motion)
- [Admin panes](#admin-panes)
- [Stylesheet specifics](#stylesheet-specifics)
- [Editing](#editing)
- [The wizard](#the-wizard)
- [Errors](#errors)
- [Lists](#lists)
- [The look, as ruled 27 August 2026 — the visual-refresh round](#the-look-as-ruled-27-august-2026--the-visual-refresh-round)
- [Two token worlds](#two-token-worlds)
- [Showing him a screen](#showing-him-a-screen)
- [Pre-flight, by round](#pre-flight-by-round)

## Sibling skills

How does it look and behave? the design engine. How is it built? **`badger-intranet-framework`**.
What does it say? **`bss-intranet-copy`** — and where the two both touch a string, **copy wins on
the words and the design engine wins on whether the string exists at all.** Standing this system up
for another organisation is **`intranet-fork`**. The public web tools are a different surface
entirely: **`web-design-system`**, profile `badgersupports`.

## Rule 0 — his words and the standing sweep

His words, 2026-08-11: *"I really hate helper text."*

The queue carries a standing sweep — **admin panel, training, resources, roster first**.

**A sentence he has struck can come back OUTSIDE the frame** *(sign-in round)*. He cut the helper
line under the sign-in email field, then wrote a different one himself: *"move this to be outside
the frame."*

## Colour is ownership — the table

Seven hues and a fallback. Never introduce an eighth.

| Colour | Hex | Tint | Owns |
|---|---|---|---|
| Green | `#2C6E4E` | `#E7F2EC` | Wellness & Support — training, Peer Support Groups, the W&S team |
| Blue | `#1F5E86` | `#E8F1F8` | Workshops |
| Orange | `#A85207` | `#FBEEE1` | Craft Nights |
| Dark yellow | `#8A6100` | `#FAF1DC` | Engagement |
| Purple | `#6E4194` | `#F1EAF8` | Business |
| Red | `#a40000` | `#FBECEC` | Executive |
| Grey | `#57524F` | `#EFEDEA` | Everything else |
| Blue (SPILL) | `#1E3A50` | **wash `#E7F0F6`** | Badger SPILL — the directorate and the add-on |

**Resolution order:** the item's type → the primary contact's **directorate** → grey.

## Badger SPILL breaks the naming

**Badger SPILL IS a seventh family, and it breaks the naming the other six share.** `--own-spill`
is the ink, `--own-spill-mid` `#4C799C` is the chip white sits on (4.65:1, little room — re-measure
if it moves), `--own-spill-dot` `#97B1C2` is the connector, and **`--own-spill-tint` is `#7AAAC6`, a
MID blue: it is a PANEL, not a wash.** Every other family's `-tint` is a pale wash in the #E7–#FB
range. That one mismatch was behind two separate complaints on 15 Sept — a marker stripe too dark to
read beside the pill, and a photo ring that "doesn't fit the transparency requirements of everyone
else" — because both read `--pdir-tint` generically. **`--own-spill-wash` `#E7F0F6` is the wash**;
use it wherever the other six would use `-tint`.

## Executive red, and the stale comment

Red for Executive sits beside the red primary button by his explicit choice — watch it. **Executive
red is `#a40000`, a shade darker than the `#B60000` primary** (ruled 28 Aug 2026, *"keep the darker
red that paints today"*). `tokens.css` carries it as `--own-exec`; the comment beside it saying
`#B60000` is stale, and the design table used to agree with the comment. **Read the token, never the
comment.**

## Signed-out chrome

*(sign-in round)* The sign-in page, the public legal page and the notice gate belong to nobody, so
they use brand red and the neutrals only.

## Neutrals

Derived from `--line` / `--cream`, never typed fresh. `#CDBBA2` is the hairline darkened, which is
the only reason it exists.

## Surfaces and edges — the declarations

*(sign-in round)* His words, 2026-08-11: *"I love the dotted line look, we should use that elsewhere
too."* The intranet's ground is paper.

| Treatment | Declaration |
|---|---|
| **Paper grain** | two radial-dot gradients, **7px and 11px** — already sitewide |
| **Dotted rule** | `--dot-line: 2px dotted var(--line)` |
| **Strong dotted rule** | `--dot-line-strong: 3px dotted #CDBBA2` |
| **Perforation** | `radial-gradient(circle at 50% 8px, var(--cream) 6px, transparent 6.5px) repeat-y`, `background-size:16px 18px` |
| **Ruled paper** | `repeating-linear-gradient(to bottom, transparent 0 27px, rgba(57,55,55,.075) 27px 28px)` on a cream panel |

A perforation is only correct while the ground is `--cream`.

## The card

- **Compact is the default**: 94px column · 34px day number · 19px title · 14.5px body. Comfortable
  (126/46/24/16) is a setting.
- **One emphasised button per card** — on an event, Sign Up. **Add to Calendar is a small icon
  button in the left corner** of the action row.
- **A card with a photograph** puts it in a **210px** column between the date block and the body and
  drops the watermark. **Below 760px** the photo column is dropped, not shrunk.
- **A PERSON card carries two facts in two channels** — **option H of eight, ruled 15 Sept 2026**. A
  filled pastel date block over a coloured rank bar is what he called *"way too overused in other AI
  sites"*. The directorate comes from **`data-dir`**, the STORED assignment, never a directorate
  parsed out of a printed title; it colours the name heavy and draws a 1px hue hairline inside a 4px
  ring of its pale tint on the photo. The rank keeps the word on a marker stripe of that same pale
  tint. A card with no directorate takes the hue of the GROUP BAND it sits in, read off `rankTone()`
  via its `rk-<tone>` class — never off the band heading, which a sibling grid cannot inherit from.
- **Option H is scoped to PEOPLE.** An EVENT card keeps the filled `--acc-tint` date block and the
  **5px** accent edge — which is what **Coming Up on Home** wears, and what he asked for back the
  same evening.
- **The stand-out badge**: ruled "larger" while it sat alone above the title; moved onto the title's
  line it was **20px against a 19px name**. Re-check any size ruled in isolation once the element moves.
- **A slot that carries its own written brief has two fields.** Evidence: `profiles/badger-cases.md` §7.

## The item watermark — the landmarks

The campus landmark PNGs in `repo/assets/img/*-red.png`, one per team. **Ruled 2026-08-11: Medium
(10% opacity), Small (100px tall), Grey** — `filter:grayscale(1)`, inset **26px** right, cropped by
the card. Choosable per item from **eleven landmarks plus ? for random, which is the default**.

These are the org's own drawings — **no UW brand asset ever enters `repo/`** (CLAUDE.md rule 5), and
"the UW icons" in conversation means these.

Mapping: **carillon** W&S · **Science Hall** Workshops · **Memorial Union** Craft Nights · **Red Gym**
Engagement · **Capitol** Business · **Bascom** Executive · **Observatory** everything else. **Lady
Forward, Music Hall, the Arch and the animals** are held in reserve.

## The page watermark

*(sign-in round)* **360px**, **red with no filter**, **10%** opacity, **centred on the BOTTOM edge of
its column, cropped by it** — his correction: *"more anchored on the bottom"*. **A different landmark
at random every visit.** **Named** — Caveat 1.05rem, muted, bottom right.

One per screen, only on a screen with no owner. It brightens **10% → ~19%** while a field in its
column has focus and settles back — a response to an action rather than to something merely *shown*
(the instinct behind framework rule 9). At 10% red over white the field borders still measure
**above 9:1**.

## The corner bookmark

*(sign-in round)* His ask, 2026-08-11: *"I want there to be a bookmark icon to be on the top right
hand corner."*

56px wide, `--red` face, pointed tail, `top:-6px`, carrying **`bss-hand-cream.png`** at 30px. **It
waves once on arrival** — **1.5s, 0.45s delay, no loop**, off under reduced motion; the angles in
`@keyframes wave` are the org's wave everywhere.

It is decoration: no click handler, and **it is not status chrome** — framework rule 8 is untouched,
and a ribbon that started carrying a word would break it.

## The brand assets

*(sign-in round)* Five canonical files, ruled 2026-08-11, living in **`brand/`** in the transfer
package until the sitewide swap is scheduled. **Pick by the ground, not by habit.**

| Ground | File |
|---|---|
| cream or white | `bss-lockup-red.png`, or `bss-hand-red.png` for the mark alone |
| **brand red** | `bss-lockup-white.png` · **`bss-hand-cream.png`** — the heart stays brand red |
| charcoal, or a photograph | `bss-hand-white.png` — **solid white, no heart at all** |

**Padding is a chosen value.** Every file is trimmed to its content and re-padded **10% of the
content height top and bottom, 3% either side** — his instruction: *"There should be more space in
the logo at the top and the bottom, it shouldn't be too tight."* The sources carried **20–23%**
accidental whitespace.

**On the sign-in page the lockup is CENTRED** — his explicit instruction, holding anywhere the lockup
is the largest thing on the screen.

**Never describe a brand file from `BRAND-ASSETS.md` — count the pixels.** It claims
`bss-hand-white.png` has the heart knocked out; measured 2026-08-20 it is **58,152 opaque pixels,
every one white**, and the hand inside `bss-lockup-white.png` is **68,387 all-white** — which is why
the lockup on a red field read as a bare hand. **Only `bss-hand-cream.png` and `bss-hand-red.png`
carry a heart.** A white mark that needs one has to be composited.

**The lockup is flat.** The split is already done, in `Intranet Welcome Email/email-picture-kit.zip`:
`bss-wordmark-white.png`, `bss-hand-wave.png`, `bss-lockup-white-redheart.png`,
`bss-hand-white-redheart.png`. They recombine seamlessly because the hand sits at **x 18, y 32,
214 × 276 inside the 700 × 415 lockup**. **Reuse those four; never re-cut the lockup.**

## Time of day

*(sign-in round)* Both settled 2026-08-11.

- **The greeting** — `Good Morning.` before 12, `Good Afternoon.` before 17, `Good Evening.` after.
  **Caveat 600, `--red-dark`.** **Both words capitalised**, his correction, even though it is a
  complete sentence — a named exception to the sentence-case habit, and `bss-intranet-copy` carries
  the same line.
- **Evening tint** — after 19:00 and before 06:00 the page cream deepens **`#F2EBE1` → `#EDE1D2`**.

**The clock is allowed; the person's history is not.**

## Type floor

*(sign-in round)* **No text below 14px on any screen.** `--fs-3` computes to **13.4px** and `--fs-2`
to **12.5px**, so the token names alone will walk you under the floor. Body copy is **`--fs-4`,
14.4px**. The sign-in help panel had been running at `--fs-2` — 12.5px on the most security-critical
screen on the site — which is what the floor exists to catch.

## Motion

*(sign-in round, extended 2026-08-20; apple-design port ruled 8–12 September 2026)*

- **The wave tokens**: `--dur-wave: 1500ms`, `--delay-wave: 450ms`; `@keyframes wave` at 0 / -9deg /
  7deg / -5deg / 3deg / 0 across 0·18·38·58·78·100%; `.bm-wave` with `transform-origin: 50% 8%`, which
  is load-bearing — it pivots near the wrist. Full listing: `references/motion.md`.
- **The unscoped "nothing loops" was never true** — `spin`, `shimmer`, `sk-sheen` and
  `evr-hl-breathe` all ship `infinite`. Only the last was a defect: a 2.6s highlight on content at
  rest, inside the slow oscillation band. **Scoped 11 September 2026.**
- **"maybe some waves?"** — asked offhand 2026-08-20 for an e-mail banner. Both e-mail pictures now
  use these exact angles and this exact timing.
- Apple-design port: stages, the ruling on all seventeen sections and every figure are in
  `docs/APPLE-DESIGN-PORT-PLAN-20260908.md`; every rule runs, demonstrated, in
  `docs/APPLE-DESIGN-MOTION-BENCH.html`, which opens from disk. **Only Stage 0 has shipped.**
- `.card-lift` fires on `:hover` and `:focus-within` only, so on a phone the first thing a student
  sees is the page already changing. The reduced-motion reasoning is written above `intranet.css:2011`.
- **`gates/motion_tokens.mjs` (tier 2)** enforces token durations, exempting only the **five**
  reduced-motion kill switches, found by brace depth and matching `reduce` specifically, because
  **four** `prefers-reduced-motion: no-preference` blocks hold live transitions.
- Duration roles: `--dur-1` a hover or colour change · `--dur-2` a state change with movement (a
  rotate, a knob sliding, a dot advancing, a tilt) · `--dur-3` something opening or growing.
- **Glass is on the header and the edit pop-up only**, ruled 8 September; cards, page grounds and the
  dotted edges stay paper. Nothing is translucent in the tree today, correctly.
- Body copy stays at zero tracking and at `--fs-4`.

## Admin panes

**Two menu entries may never carry the same `nav` label.** `nav` is read in exactly one place,
`adminSearchDestinations()`. Measured across **all 23 panes on 7 Sep 2026**: `editlog` and
`changelog` both declared `nav: "Changes"`, the second occurrence of a defect `app.js` had already
described in its own words. **A note is not a check** — it is now **`gates/rules.mjs` RULE 5**,
static over `ADMIN_PANES`, with a parsed-pane floor.

## Stylesheet specifics

Cases and figures: `profiles/badger-cases.md` §1–§5, §11.

- The class rule to extend for the element reset is **`h1 .ic, h2 .ic`**.
- `.btn` is declared twice in `components.css`; write modifiers as `.btn.btn-icon` at (0,2,0).
- `.mk-line .lb` wins four typographic properties and leaves position, inset, z-index, background and
  display to the lightbox.
- `var(--grp-hue, var(--charcoal))` fell back silently and sat five coloured tabs on one charcoal rule.
- **Never derive a class, an anchor id or a stored key from a string a director can edit.** The
  People group tabs took all three from `slug(<the printed label>)`, and every label is editable
  through the copy layer. Keep the OLD derived value as the new key when fixing one.
- Inert declarations met here: `align-self:flex-start` with no flex parent; `--acc`/`--acc-tint`
  written where the component reads `--tint`/`--acc-ink`.
- **`base.css:117`** — `p { max-width: var(--maxw-read) }`.
- The lit element sits inside **`#view`** (`position:relative; z-index:1`) or under the sticky header
  at **40**.
- The nowrap case: `.pill{white-space:nowrap}` grew cards to **454px inside a 358px stage**.

## Editing

- Accessible name includes the item: `aria-label="Edit Pumpkin Painting"`.
- **`components.dialog()`** listens for `cancel` on the `<dialog>`, so an unclaimed Escape closes the
  wizard and loses every field in it.
- **There is ONE editor on this site** — `.rt-toolbar` over a `.rt-editor`, acting on the caret through
  `execCommand`, cleaned by `sanitizeHTML()` on the way in AND out — worn by the **announcement pane,
  the announcement wizard and the privacy notice**. Publish it through the host bridge and compose it.
  The notice screen shares ONE toolbar across **twenty-two sections**.
- The event description showed a director `<p>The weekly group…</p>`, tags and all, in the box they
  were asked to type a sentence into.
- The pencil and the bookmark collide at **390px**.
- The pop-up scales out of the pencil *(apple-design port)*.

## The wizard

- **A ✨ sparkle** with a **`#C6BCE6`** ring and a **`rgba(110,65,148,.10)`** halo, in the bottom toolbar.
- **Every screen with a long edit form gets one**: event, bulk add, settings, start of year, roster
  import, area cards, training assignment, Peer Support Groups.
- The fold case: "Make it stand out" sat closed on the step a director reaches by pressing the pencil.

## Errors

The four feedback tokens: **`--status-info`, `--status-ok`, `--status-warn-ink`,
`--status-danger-ink`** *(apple-design port)*. None breaks Rule 0.

## Lists

**His ruling, 15 Sept 2026:** a group heading is a tab, and a count beside it is a second true number
for a band whose members are visible underneath it — **the counts come off the tabs and stay in the
filter pop-up**, which is where somebody asking "how many volunteers" is looking.

The edge-resistance and sticky-header fade rules are *(apple-design port)*.

## The look, as ruled 27 August 2026 — the visual-refresh round

Four rulings from a read-only exploration (`Intranet Visual Refresh 20260827/`; the port is not done,
so the live site still shows the previous look). **Do not re-open without new instruction.**

1. **Base look: Clean.** Paper `#FAF7F2`, cream-deep `#F0EAE0`, shelf `#FCFAF6`, line `#E8E0D4`,
   radii **10/8/6**, shadows **.05/.05 + .08/.09**, track-caps **.11em**, find bar **12px**. **No More
   Sugar — titles keep Baloo 2**; no poster underline; no resource-button demotion. Whole delta:
   **13 tokens + 3 rules**, which IS the port-difficulty evidence.
2. **Craft Nights stays orange**, re-confirmed against the posters' purple with the evidence shown.
3. **The page-colour wash is IN** — one rule over the five `body[data-page]` pages, a **30%
   tint→cream gradient to 430px, fixed**. Washed grounds: ink **≥10.55**, muted **≥6.35**, link red
   **≥6.27**.
4. **Paper is the Clean off-white.**

**Not taken, so nobody re-proposes them:** More Sugar titles · the underline · calmer repeated card
buttons · owned-card tints · torn edge · sticker shadow · highlight pill.

Recipe for repainting the real site, and the specificity trap it hit: `profiles/badger-cases.md` §10.
**Run `simulated-owner-review` BEFORE the first file goes out** — this round sent, reviewed, then
re-sent six.

## Two token worlds

**Until the token fold lands, "the token says X" is a claim about ONE of two files** — `tokens.css`
and `intranet.css` both declare `:root`, **64 names live in both**, and `--border` means different
things in each. Counts: `profiles/badger-cases.md` §9.

## Showing him a screen

*(sign-in round)* How the twenty rulings were got, in four rounds and about an hour. The two cases
that set the grounding and enumeration rules are `profiles/badger-cases.md` §6 and §8.

- **Fonts:** `fonts.googleapis.com` has been both unreachable (**27 Aug 2026**) and reachable
  (**3 Sep 2026**) from the cloud sandbox. `npm i @fontsource/...`, inline the latin woff2, verify
  with `[...document.fonts].map(f => f.status)`.
- **"Get rid of the sliders and bars from things I've decided."** — his words.
- **Three rounds of six**; he kept six, then one, then three.
- **His 3 Aug rule** put the sign-in reassurance in a closed panel; every option on 11 Aug opened it.
  Asking got a better answer than either.
- **768** is a width this project checks; "stacks below 560px" was one line down to **816px**.

## Pre-flight, by round

Before delivering any intranet screen: no helper text survives that he has not seen · every form row
is one row · colour resolves through type → contact's directorate → grey · the pencil is top right
and the editor is a pop-up · anything removable is Hide, not delete · a long form carries the sparkle ·
every error reads failed-action-then-recovery · **no UW brand asset anywhere in `repo/`**.

*(sign-in round, added 2026-08-11)* — **no text under 14px** · one surface treatment per element, and
any perforation names the background colour it depends on · a page watermark only on a screen with no
owner, bottom-anchored and named · the right brand file for the ground it sits on · every animation
checked in its reduced-motion state · **the screen checked at 320px, not just at phone width** ·
anything that looks like a control but is decoration carries no click handler.

*(added 2026-09-13)* — **every `nav` label across `ADMIN_PANES` is unique**, and any prohibition the
design file states was grepped against the tree it governs in the same read.

*(added 2026-09-15)* — **no class, id or stored key is derived from an editable string** · a colour
read from a family is checked against what that family's other members mean · a person card's hue
comes from the STORED `data-dir`, never from a parsed title · any size ruled in isolation is
re-checked once the element moves · a field stored as HTML is edited in the site's ONE rich editor ·
**a `var(--x, <plausible>)` fallback is proved to resolve, on the rendered element.**

*(motion round, added 2026-08-20)* — **any new motion reuses a settled one or names the one it could
not use** · a claim about what is inside a brand file is measured, not quoted from `BRAND-ASSETS.md` ·
anything animating the hand uses the four split files rather than re-cutting the lockup.

*(stylesheet round)* — every layout claim carries **the width it stops being true at, measured** ·
every rule that matters is verified with `getComputedStyle` **off the rendered element, never the
rule**, and off the text element rather than its container · no modifier written without grepping for
a second declaration of its base · no z-index written into an overlay without listing every ancestor's
computed stacking properties on the running page · nothing above a dialog's footer inserts or removes
on blur · every overlay inside a dialog claims Escape in the capture phase.

*(apple-design port, added 2026-09-12)* — **every duration in a `transition:` is a token**, and
`gates/motion_tokens.mjs` says so at tier 2 · a duration is chosen by **role**, never by the nearest
number · a pressed state responds on `pointerdown`, and is colour or opacity rather than transform
under reduced motion · a spring is stated as damping ratio and response · any translucent surface
answers `prefers-reduced-transparency` and `prefers-contrast` in the same change · **a prohibition is
written so it can be grepped, and grepped against the tree before it is believed.**
