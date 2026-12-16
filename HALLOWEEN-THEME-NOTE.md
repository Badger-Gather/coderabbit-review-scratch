# Halloween — a seasonal layer for the Badger Supports Intranet

**Preview only. Nothing is deployed, nothing is merged, the flag is `default`, and no date
check exists anywhere in the code.**

Built against `main` at `7debf082c7d2f5f74497fe8f729350390b7b1595`, 6 September 2026.
45 assertions pass against the real folded site in a real browser at four widths; the
transcript is `VERIFICATION.txt`. Every one of the seven arriving figures changes pixels on
every route it fires on — `leaves 4/4, ghost 4/4, bat 4/4, tail 4/4, candy 4/4, eyes 4/4,
spider 4/4` — and a separate assertion fails if any of them was skipped rather than measured.

**The art was drawn four times, and the fourth is the one to look at.** Each round was
rejected for a specific, correct reason, and each reason is now a rule written into `art.js`
beside the shape it governs:

| Round | The judgement | What it became |
|---|---|---|
| 1 | *"the cobwebs are facing the wrong direction … the pumpkins look deformed, they are floating in places that don't make sense"* | Five-spoke webs with even rings are a radar chart. Now 16 radials at unequal angles and 9 log-spaced rings. Nothing floats: every piece is corner-anchored, hanging from a real line, or standing on a contact shadow. |
| 2 | *"like a 12 year old drew them … a bunch of overlapping circles doesn't really make sense … really hard to tell what the shapes are"* | Elements roughly doubled — the corner web went 46px → 190px. The pumpkin stopped being five visible ellipses and became one closed contour. |
| 3 | *"give them more texture, the hand on card also doesn't make sense … take inspiration from Snoopy and the great pumpkin patch"* | **The whole set is now drawn to** ***It's the Great Pumpkin, Charlie Brown*** **(1966).** The skeleton hand was replaced with autumn leaves. |
| 4 | *"the pumpkin looks like a football … I want normal ghosts, with just 2 eye holes"*, then *"slightly round out the corners on the pumpkin's eyes … more adorable and endearing"* | The gourd is a **superellipse**, not a lobed blob. Ghosts have two eye holes and nothing else. Every carved edge is rounded by 3.2px. |

**The Peanuts craft rules, taken from the 1966 special and written into `art.js`:** Schulz drew
with an Esterbrook Radio 914 flexible nib, so every filled shape carries an ink outline, and
strokes are **sparse and single — never hatching**. Colour is flat cel paint with at most **one
hard-edged flat shadow** and no gradients on any object; only the ambient background blends.
The 1966 line is a confident line, not the tremor of the later strips.

---

## The design direction, in one sentence

**Lantern light on paper.**

This site's ground is already paper — a grain texture, dotted rules, perforations, one
hairline colour. Halloween is not a repaint of that. It is what the same page looks like by
candlelight, late in October. Everything follows from that one idea and nothing is a costume
put on the interface.

What that means concretely:

| | |
|---|---|
| **Light, not colour** | A warm glow rises off the bottom of the window and the top corners settle cool. That is the whole first impression. The interface is not orange and it is not black. |
| **The six ownership hues are untouched** | A Craft Nights card is the same orange in October that it is in March. Not one seasonal value is a seventh hue — every one is a surface neutral derived from `--line` / `--cream` / `--charcoal`, or a *light* derived from an existing hue by raising its lightness at a fixed hue angle. The arithmetic is written beside each token. |
| **Webs are the site's own edge vocabulary, bent** | This site already draws dotted rules and perforations. A web is a dotted line that has been pulled and left, so webs go where edges and lines already are: the page's own corners, a dialog's corner, a section rule. |
| **Standing decoration lives behind the page; arrivals play in front of it** | Cards on this site are opaque and sit above the back host, so a web or a lantern peeks out from behind and can never cover anything. The seven surprises play in the FRONT host instead, at full size, because behind the page a figure shows only as much of itself as the 12–44px gap around a card allows — measured, and the ghost's eyes are 44px down its drawing. Being in front carries an obligation, and it is enforced: see the guard in §9. |
| **The org's own wave is reused** | The ghost waves with `@keyframes wave` from `components.css:865` — the corner bookmark's angles, its 1500 ms, its pivot. Nothing invents a second wave. |

**Three tiers, in the order somebody meets them.** *Arriving:* the page is warmer and the
corners settle cool; a moon sits in the right-hand gutter. *Looking:* a large cobweb in the
page's top-left corner, a bat hanging from it into the left gutter, a lit lantern standing on the
footer's rule, a strand off a section rule. *Staying:* a web in the corner of a dialog when you
open one, and — every so often, and not often — something comes out from behind a card and goes
back again. Somebody who never notices the third tier still gets a coherent season.

---

## 1 · Where the Halloween theme lives

```
repo/assets/themes/halloween/
  tokens.css   every seasonal value, derived, scoped to :root[data-season="halloween"]
  theme.css    placement. Every selector starts .sn-  — zero site selectors
  motion.css   keyframes, all inside the motion gate, transform and opacity only
  art.js       original inline SVG, and the construction rules it obeys. Nothing is fetched
  config.js    what is placed, where, and how often. Data, not machinery
```

Nothing Halloween-specific exists anywhere else in the tree. There is no `if halloween` in any
application file.

## 2 · Where the original-theme reference lives

`repo/assets/themes/original/` — and it is **not a copy of the app**. A duplicated `repo/`
answers "what did it look like" for about a fortnight and then becomes a second, wrong answer
somebody eventually edits. Git already holds the original perfectly.

What is there instead is the thing git cannot give you: **a check that the baseline has not
moved.** `BASELINE.json` is a SHA-256 of the twelve files that decide how this site looks,
taken at the pinned commit. Run it:

```bash
node repo/assets/themes/original/verify-baseline.mjs repo
```

All match → no seasonal work has leaked into the baseline. Something differs → either a
deliberate design change (re-stamp with `--write` **in the same commit**) or a season that has
started editing the site instead of layering over it, which is the failure it exists to catch.

## 3 · Where the default theme lives

`repo/assets/themes/default/` — **empty, on purpose,** with a README explaining why. "Default"
does not mean *a theme called default*; it means **no seasonal layer at all**. Its registry
entry is `dir: null`, so there is no directory to load from. The moment normal is expressed as
a theme rather than as the absence of one, "back to normal" stops meaning "nothing runs" and
starts meaning "a different thing runs" — which is every seasonal-residue bug there has ever
been.

## 4 · Shared seasonal infrastructure

`repo/assets/themes/season.js` (1,130 lines) and `season.css` (197). **None of it is
Halloween's.** It is everything that would otherwise be written nine times:

- the **registry** of all ten slots, and the resolver
- the **single flag** and its three inputs, in a fixed order
- the **three decoration hosts** and their stacking contract
- the **placement engine**, with deterministic per-element placement and a text-collision guard
- `space()` — how much clear page there is beside a thing
- the **surprise scheduler**: quiet period, cooldown, probability, per-page cap, concurrency, no-repeat
- two kinds of surprise: an **arrival** (mounts a figure) and a **flash** (lights something already there)
- the **pause control** and the **member's off switch**
- complete **teardown**
- a **self-test** that checks, at mount, the four facts about the site's stacking that all of this depends on

Seven further seasons are registered as declared slots with a README each, so the next person
finds a shape to fill in rather than an empty repo and an excuse to write a second engine.

## 5 · The centralised selector

**One value, in `repo/assets/js/config.js`:**

```js
ACTIVE_THEME: "default",
```

Accepted values are the keys of the registry: `default` and `halloween` are built;
`thanksgiving`, `christmas`, `new-years`, `valentines`, `st-patricks`, `easter` and
`last-day-of-classes` are declared and fall back to `default` with a console warning.

Three inputs decide what mounts, in this order: a preview override (which only the preview
builder ever sets) · **the member's own answer, which outranks the organisation's** · this
value.

## 6 · Exactly how Halloween would be enabled

Two things, and only two:

```bash
git apply _xfer/halloween-20260905/season-wiring.patch     # once, ever
```

then change one line in `repo/assets/js/config.js`:

```js
ACTIVE_THEME: "halloween",
```

The patch is 57 lines and touches two files: it adds **one `<script defer>` tag** to
`index.html` and **one key** to `config.js`. Everything else is the new `repo/assets/themes/`
tree, which is additive and inert while the flag is `default`.

There is no second place to change, no page to edit, no route to duplicate, no build flag.

## 7 · Exactly how it returns to default

```js
ACTIVE_THEME: "default",
```

`season.js` reads that and returns before loading a single seasonal byte — no stylesheet, no
art, no host, no attribute, no listener. Verified: after five on/off cycles there is no host,
no `sn-` class anywhere in the document, no attribute on `<html>`, no injected `<link>` or
`<script>`, no event listener, no observer and no control. Node count per mount is identical
every time, so nothing accumulates.

To remove the seasonal system entirely: revert the patch and delete `repo/assets/themes/`.
Nothing else in `repo/` refers to either.

## 8 · What contains this preview

**No branch was created, and that was your ruling.** This repo's own rules say git writes
through the laptop bridge are unsafe — an earlier session left a lock the bridge could not
delete — and pushing is yours to run in person.

So: the theme is **new files only**, in `repo/assets/themes/` and `season-tools/`, and the
three lines of shared-file wiring ship as a patch you apply. **Your tracked files are
byte-identical to HEAD.** `git status` will show only untracked additions.

When you want the branch:

```bash
cd "BSS Intranet Transfer v23"
git checkout -b theme/halloween-preview
git apply _xfer/halloween-20260905/season-wiring.patch
git add repo/assets/themes season-tools _xfer/halloween-20260905
git commit -m "Seasonal theme layer, and Halloween in it (preview; flag stays default)"
```

`season-tools/` is a new top-level folder that is **not** in the deploy-trigger list, so it
costs no build. `repo/assets/themes/` is inside `assets`, which `ops/build_public.mjs` already
copies wholesale — so it publishes with no build change at all.

## 9 · The Halloween interactions

**Standing decoration** (present whenever the season is on, and still after motion is off):

| | Where | Note |
|---|---|---|
| Corner web, 190px | hub exactly ON the top-left vertex of `#view`, opening into the page | 16 radials at unequal angles; 9 rings log-spaced by `(j/RINGS)^1.35`, so they crowd at the rim the way a real orb web does; each ring sags **4.5%** toward the hub. Broken segments, radials stopping short of the rim, one hanging thread. Drawn as a wide faint pass under a narrow sharp one. Hidden below 760px |
| A hanging bat | in the left gutter, on a thread that finishes under the corner web | so it reads as hanging FROM the web rather than as a second thing nearby. Hidden below 1100px, where there is no gutter |
| Lantern, 118px | standing in the page gutter on the footer's own dotted top rule, on its own contact shadow | the gourd is a **superellipse** — `|x/rx|^n + |y/ry|^n = 1`, n = 2.3, width:height 1.18, lobe modulation only 1.4% because more than that puts cusps at the horizontal extremes and a cusped oval reads as a football. Ribs are drawn **on** the gourd, never in the silhouette. A seeded PRNG and Catmull-Rom smoothing make every pumpkin a different gourd. The carved eyes and mouth have every corner rounded by 3.2px. One flat cel shadow, built from the gourd's own contour so it lies inside by construction — no `clipPath`, no `id` anywhere in the SVG |
| Lantern | beside an empty state | a different face, so two on a screen are not one sticker twice |
| Web | the top-left corner of a dialog | the one corner on this site with padding to spare — a small thing to find on opening something |
| Strand | hanging off a section rule | the site already draws that line; this is one left too long |
| Moon | edge-anchored in the right gutter, cropped by the window | below the sticky chrome, which is where it is actually visible |
| Warm light and cool corners | the ambient layer | the single most load-bearing effect: it is what makes the site read as evening |
| Two fog bands | low, slow, 42 s a pass | **the only looping motion in the theme** |

**Why the lantern stands where it does.** The footer is full-bleed and its right end carries
the wordmark and the copyright line; the clash guard cannot protect them, because images are
deliberately left unprotected so a decoration may overlap a photograph. So the lantern is
anchored to `.site-footer` and translated `10px, -58px` into the page gutter — placed by hand,
against a measurement, with the reason written beside the transform.

**There is no web on a card, and that is a measured decision rather than an omission.** The
brief asked for one and both corners were tried. A card's heading starts at the top-left
padding, so a 46px web there always grazes the first line; the bottom-left looked emptier and
holds the filter chips, the primary button and the "Additional Details" row. The placement
guard refused every instance of both, correctly — this site's cards are densely filled and have
no corner to spare. Two well-placed webs at the page's own corners say the same thing without
putting a decoration on something somebody is reading.

**Eight surprises** — seven *arrivals*, which mount a figure in front of the page, and one
*flash*, which lights something already on it:

`leaves` three autumn leaves blow out of a card's right edge and away across the gutter ·
`ghost` rises behind the top edge, waves, sinks · `bat` one bat leaves the gap and crosses it ·
`tail` a cat's tail slides out of the side and withdraws, the cat never shown · `candy` a sweet
drops out, bounces once, rolls off · `eyes` two eyes open in the gutter, look, blink, close ·
`spider` comes down a thread, thinks better of it, climbs back · `flare` **the lantern already
in the footer brightens** — the best easter eggs are the ones you were already looking at.

**All seven play in front of the page, at the size they were drawn.** The first version put them
behind it, which is free — this site's cards are opaque and sit above the back host, so "it came
out from behind the card" needed no code at all. It has one cost that only a screenshot found: a
figure behind a card shows exactly as much of itself as the gap around that card allows, and the
gaps here are **12 to 44 pixels**. The ghost's eyes sit 44px down an 109px drawing, so what
played was a blank white dome; the bat is 46px tall and what played was two ear tips. Both
satisfied the pixel check, because pixels changed. In the front host the whole figure is seen,
and the gap stops being the constraint.

**In front of the page means in front of words, and that is guarded — with a shorter list than
the standing decorations use.** A decoration sits there indefinitely, so it may not touch
anything anybody reads: it is measured against every text line-box and every control, and
refused if it grazes one. Holding a 2.4-second arrival to that same rule was measured on 6
September 2026 and refused **six of seven figures on every card of every route** — this site's
cards are dense, and a rule that refuses everywhere has stopped being a rule. So an arrival is
held to the things where two seconds of cover does real harm:

- anything being typed into — `input`, `select`, `textarea`, `[contenteditable]`
- anything the page is trying to tell you — `[role=alert]`, `[role=status]`, `[aria-live]`, `[aria-invalid]`, and this site's error, warning, toast and banner classes

A heading or a link label is briefly crossed and comes back; a validation message you did not see
is a mistake you repeat. On top of that, **nothing fires at all while a dialog is open** — not
even elsewhere on the page — and every host is still `pointer-events: none` and `aria-hidden`, so
nothing here can be clicked, tabbed to or read aloud whichever layer it is in. A refusal costs
nothing: the counters are untouched, so the click that would have fired is not spent.

**The leaves replaced a skeleton hand**, which had been reaching up to take hold of a card.
Drawn honestly it was a row of stacked pill segments that read as beads, and the judgement was
that it did not make sense on a card at all. That was right for a reason beyond the drawing: a
hand *grips* the interface. Leaves blow past it.

Every one is under three seconds, plays once, removes itself, and cannot be clicked, tabbed to,
or read by a screen reader.

## 10 · How often a surprise is allowed to happen

Six rules, all enforced in shared code so no season can get them wrong:

| | |
|---|---|
| Quiet period | **20 s** — nobody is ambushed on the screen they just arrived at |
| Cooldown | **90 s** between any two |
| Probability | **7%** per eligible click |
| Cap | **8** per page-life |
| Concurrency | **1**, always |
| Repeat | the same one never twice running |

**The arithmetic:** somebody who clicks inert card surface twenty times in an hour sees on
average 1.4 *attempts*, of which the cooldown and the quiet period refuse some. The realistic
answer is **one or two an hour, from a repertoire of eight**. Not a rate anybody can reproduce
on demand.

**A surprise can only be triggered by a click that landed on inert card surface.** Anything
that is, or is inside, a control, a link, a form, a dialog or the header is refused *before*
the probability roll. A seasonal animation can never appear next to somebody saving, deleting,
submitting, or reading an error.

**The cap is per page-life and lives in memory.** A per-session cap would have to be
persisted, and a count of how many decorations somebody has been shown is a record of what
they were shown — CLAUDE.md rule 5 forbids exactly that. It costs a little precision and
stores nothing.

## 11 · Reduced motion, and the pause control

`<html data-season-motion>` is written from **three** inputs — the pause control, the person's
`prefers-reduced-motion` setting, and `forced-colors` — in one expression, used both at mount
and on change. Every keyframe in the theme lives inside `[data-season-motion="on"]`, so the
reduced state is not a second set of rules to keep in step: **it is the absence of the first
set, with the season still fully drawn.**

Measured under reduced motion: the gate is off, **zero** animations running, 6 decorations
still placed, 5 ambient planes still painted, the lantern still lit, the fog at opacity 0
rather than frozen mid-drift, and a surprise does not render at all — a surprise *is* the
motion, and there is no static form of a bat leaving that is worth drawing where no bat was.

**The pause control** is in the footer, and it exists only while a season is mounted. It is
the mechanism WCAG 2.2.2 asks for: a way to stop motion that starts by itself, runs past five
seconds, and sits beside other content — which is true of the fog. It is a real control, so it
is not `aria-hidden`, it names its action, its state is announced through the site's existing
live region, and its box is **exactly the footer link's box** so the footer does not change
height.

Under `forced-colors: active` all three hosts are `display: none` — that mode forces
gradient backgrounds to `none` and `box-shadow` to `none`, so half the layer would survive as
stray rectangles, and half a decoration carrying no information is worse than none. The pause
control survives, because it is a control.

## 12 · What it costs

| | |
|---|---|
| DOM | **+57 elements** on Home (page's own: 747). Each web is **1 path per pass**, not 36 — every stroke in a pass shares its width and colour, so they are subpaths of one `d`. Drawn as separate elements the redrawn set cost +168, and collapsing the passes is what paid for a web four times the size |
| Animations at rest | **4** — two fog bands and two lantern candles |
| Frame time with the fog drifting | **p95 16.8 ms, worst 16.8 ms** — one 60 Hz frame |
| Properties animated | **`transform` and `opacity` only**, asserted across every seasonal animation |
| Network, season on | **47 KB gzipped** across 7 files, from 150 KB raw — **29–86% of each file is comment**, which is where the reasoning for every number lives |
| Network, season off | **18 KB gzipped** — `season.js` alone, which returns immediately |

No canvas. No particle system. No library. No `requestAnimationFrame`. No timers except the
one that removes a finished surprise. No `filter: blur()` anywhere — every glow is a
two-stop radial gradient, because blur roughly quadruples in cost each time its radius
doubles and a page can carry three lanterns. `will-change` is deliberately left at `auto`:
a compositor layer per decoration costs memory on exactly the low-end machines this has to be
cheap on, and transform/opacity animations already stay off the paint path. Browsers stop CSS
animation in a background tab on their own, so the fog costs nothing while somebody is reading
their email.

## 13 · External assets and dependencies

**None.** Not one file is fetched, not one library is added, nothing is imported, and no
network request leaves the origin. Every shape is an inline SVG string written for this site;
every colour is a `var(--sn-*)`; every animation is CSS. There is no licence to check and no
attribution to carry, because nothing came from anywhere else.

## 14 · Researched and deliberately not built

| Idea | Why not |
|---|---|
| **Recolouring the interface orange and black** | The design system's hardest rule is six ownership hues and never a seventh. Colour on this site *means* something. A seasonal repaint would make every card lie about who owns it. |
| **A canvas particle system** (drifting leaves, embers) | The best-documented ambient-canvas technique is explicitly "resource-demanding" by its own author. Four gradient planes get the same atmosphere for four composited layers and no per-frame work. |
| **A custom cursor** (a broom, a bat) | A custom cursor can make somebody's own accessibility cursor — enlarged, high-contrast — effectively disappear. |
| **Falling leaves or snow-style particles** | WordPress.com's "Let It Snow" was reported to have triggered a seizure. Full-viewport falling motion is the single most-complained-about seasonal effect on record. |
| **A seasonal notification sound** | Discord shipped one Halloween default-on with no warning and people thought their hardware had broken. This site has no sound and is not getting one for a decoration. |
| **Webs across cards, headings or the nav** | The brief's own rule, and now a machine-enforced one: the placement engine measures every standing decoration against real text line-boxes and controls, and refuses to place one that touches either. |
| **Holding a 2-second arrival to the decoration's placement rule** | Tried, measured, dropped. It refused six of seven figures on every card of every route, because this site's cards are dense. A rule that refuses everywhere has stopped being a rule. Arrivals are held to a shorter list — fields, live regions and errors — and nothing plays while a dialog is open. |
| **A cobweb over the sign-in card** | Signed-out chrome has no owner and no session. A decorated sign-in page is the first thing a prospective member sees. |
| **Anything on a status pill, a form row, a table cell, a dialog or the header** | Those carry state. A member scanning a status pill in October must be looking at what they looked at in March. |
| **Gore, realistic anatomy, jump-scares, cobwebbed error states** | This is a peer-support organisation. The whole repertoire is flat cel shapes with an ink line. |
| **A skeleton hand gripping a card** | Built, then removed. A hand grips the interface, and nothing in this season may touch what somebody is reading. Replaced by leaves, which blow past. |
| **A second corner web at the page's top-right** | Drawn and dropped. One 190px web reads as a deliberate placement; two symmetrical ones read as wallpaper, and the right gutter is where the bat and the moon already are. |
| **Hatching, cross-hatching or gradient shading on any object** | The 1966 Peanuts specials are flat cel paint with at most one hard-edged shadow. Hatching is what made round 2 look, correctly, like a schoolbook doodle. |
| **Automatic date activation** | Explicitly out of scope. Each season's intended window is recorded in `SCHEDULE` as **data**, read by nothing. |
| **CSS `@layer` for the override layer** | The obvious tool and the wrong one here, measured: all 7,873 lines of this site's CSS are unlayered, and an unlayered declaration beats every layered one regardless of order. A seasonal `@layer` would lose to every rule it needs to sit beside. Root-attribute scoping wins honestly *and* is the switch. |
| **`.card::before` / `::after` for card webs** | Both are already spoken for by the paper-texture system, on thirteen selectors. `intranet.css` says so itself. |

## 15 · Before this is switched on

1. **Look at it and rule on the strength.** The preview's toolbar has a Strength slider wired
   to `--sn-intensity`, which every opacity in the theme reads. What ships is `1`. If it wants
   to be quieter, that is a one-token change, not an edit to thirty rules.
2. **The standard fold will log a 404 for `season.js`.** `repo/scripts/fold_preview.py` inlines
   a fixed list of scripts and strips their tags; a tag it does not know about is left pointing
   at a relative path that a single file cannot resolve. Harmless — no season, one console line
   — but it should be taught the file, or the line should be added to its list, before the patch
   lands on `main`. *(The seasonal preview builder handles this itself and is unaffected.)*
3. **Re-run the two checks against whatever `main` is on the day**, not against this snapshot:
   `node repo/assets/themes/original/verify-baseline.mjs repo` and
   `node season-tools/verify.mjs <a freshly built preview>`. The self-test also runs at mount
   and prints to the console if the site's stacking has moved under it.
4. **Decide who is told, and when.** The one documented failure mode of seasonal theming is a
   change nobody was warned about. There is a per-member off switch in My Account and a pause
   control in the footer; a one-line notice when it goes live is what turns a surprise into a
   courtesy.
5. **Two open design questions are in the questions below**, not buried here.

---

## The two controls this adds, measured

The seasonal layer moves **nothing**. Verified at 320, 390, 768 and 1280: with the two
controls removed from the DOM, every one of ~3,000 element rectangles across eight routes is
identical to the season-off page, and the document height is unchanged.

The controls themselves have a size, and here it is:

- **The pause control** joins the footer's existing row and takes the footer link's own box, so
  at 1280 the footer does not change height. Below 600px the footer is a column and it adds
  one line.
- **The settings card** in My Account adds about 165px to that one page. It appears only while
  the organisation has a season configured, and it is the only way back on after somebody
  turns decoration off — which is why it has a lifecycle of its own rather than living inside
  the layer it switches.

Worst text contrast measured over the seasonal ground: **6.19:1** (a footer link). Card text
is untouched by construction — cards are opaque and the decoration is behind them.

## Nine defects the build found, kept here so they are not re-introduced

1. **`space()` was geometry twice and wrong twice.** Distance to the previous sibling assumes a
   vertical stack — half this site's cards are in a grid, so it returned −370px on Resources and
   three of eight surprises were unreachable on five of six routes. Nearest-overlapping-sibling
   fixed the grid and stayed blind across containers: it reported clear space below a card and put
   a figure behind the "Show more" button. It is now a **raycast** — it asks
   `elementFromPoint` what is actually painted there, because the browser already knows.
2. **A surprise can animate perfectly while entirely invisible.** Three did. The node existed,
   the animation ran, it cleaned itself up, and every check passed. Only a screenshot found it.
   The suite now **compares pixels**: freeze every animation, photograph the region, delete the
   figure, photograph it again, and assert the two images differ.
3. **The bat flew up and away over the page** — and everything in that host is *behind* the
   page, so it went behind whatever was above and was invisible for four fifths of its flight.
   It now stays in the band it emerged into.
4. **The flare drew a second lantern behind a card** instead of lighting the one already in the
   footer. Which is how the engine grew a second kind of surprise, and the better kind.
5. **The whole first set of art was wrong, and the placement with it.** Five-spoke webs with
   even rings; a pumpkin that was a circle with ribs drawn on; decorations translated out into
   empty gutters with nothing to hang off. Four rounds later every piece is built to
   construction rules and every piece is corner-anchored, edge-anchored, hanging from a real
   line, or standing on a contact shadow.
6. **The site's own media reset sized a decoration out of existence.** `base.css:110` carries
   `img, svg, video, canvas { display: block; max-width: 100% }` — right for a photograph in a
   column. The leaves surprise is three figures inside one absolutely positioned wrapper whose
   children are also absolutely positioned, so the wrapper shrink-to-fits to **zero**,
   `max-width: 100%` resolves against zero, and the drawings had no width. Correct fills,
   correct rotations, correct positions, correct animation names, non-zero opacity, and nothing
   on screen. The fix is one rule in the **shared** engine — `.sn-host svg { max-width: none }`
   — because the next seven themes inherit the same reset and the same hosts.
7. **A figure can be fully visible and still unrecognisable.** Behind the page, a figure shows
   only as much of itself as the gap around a card allows. A figure is identified by ONE part of
   itself — a ghost by its eyes, a bat by its scalloped trailing edge — and a reveal that stops
   above that part shows a shape nobody can name. Both passed the pixel check, because pixels
   changed. Sizing each figure to the gap was tried first and cost coverage; **moving the arrivals
   in front of the page removed the constraint instead of working around it.** The general finding
   stands either way: *"is it visible" and "is it legible" are different questions, and only a
   person looking at it answers the second.*
8. **A variety rule produced silence.** The scheduler never fires the same surprise twice
   running — a texture rule, and a good one. Making the ghost and the bat pickier about where
   they will appear left one route with a single eligible surprise, which could then never follow
   itself: the scheduler went from eight fires in forty clicks to **zero**, with every limit
   reporting healthy. Eligibility is a truth about the page and is absolute; not repeating is a
   preference, and a preference now yields rather than returning nothing.
9. **A skipped check read as a pass, in the check built to stop exactly that.** The pixel
   comparison in §11 measured each figure's own box and `continue`d when it was under two
   pixels. The leaves wrapper measures 0×0 by construction, so the leaves were never
   photographed — and the id never reached the results object, so it did not appear in the
   printed line either. The suite said *every travelling surprise changes pixels* while
   speaking for six of seven. The region is now the **union of the node and everything inside
   it**, and a separate assertion fails if any figure produced no measurable region on any
   route. A check that can silently not run is not a check.

The design skill's rule — *judge the actual rendered result; a passing test is not the
judgement* — earned its place six times in one build, and twice the passing test was one this
build had written itself.
