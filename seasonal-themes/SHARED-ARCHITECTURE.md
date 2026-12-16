# Shared seasonal architecture

**What every theme gets for free, what a theme has to supply, and the test that decides which is which.**

Implementation: `repo/assets/themes/season.js` (the engine) and `season.css` (the host and motion
rules). Neither file knows anything about any holiday.

---

## 1 · The test for shared versus theme-specific

> **If a second theme would want it, it is shared. If only this theme could want it, it belongs to the
> theme.**

Applied honestly this is unambiguous most of the time. A figure that comes out from behind a card is
shared — Halloween supplies a ghost, Christmas a gingerbread person, Easter a rabbit, and the arrival
mechanism is one piece of code. A superellipse pumpkin contour is Halloween's.

The failure this prevents is the one worth naming: **eight themes eventually implementing the same
animation eight different ways**, each slightly wrong in its own manner, none fixable in one place.

When a theme needs something the engine does not have, the question is not "can I add it here" but
"would a second theme want this shape of thing." A drifting object is shared; a drifting *leaf* is
Thanksgiving's. A hidden-object hunt is shared; hiding *eggs* is Easter's.

---

## 2 · The switch

One value decides everything:

```js
window.CONFIG.ACTIVE_THEME = "default";   // repo/assets/js/config.js
```

`season.js` reads it once at boot. When it is `"default"` the file returns before it loads anything —
no stylesheet, no art, no host, no attribute, no listener. A visitor to the ordinary site pays for one
`defer`red script that returns immediately and nothing else.

There is no `if (halloween)` anywhere in the application. There is no seasonal logic in any business
path. Grep for the theme slugs outside `repo/assets/themes/` and `seasonal-themes/` and the result
should be empty; that grep is an assertion in `verify.mjs`.

**Two answers, and the member's outranks the organisation's.** `orgTheme()` reads the config;
`resolve()` reads the member's stored preference and returns `"default"` if they have turned decoration
off. A member who does not want a season does not get one, on any device where they said so.

**A registered theme that is not the active one costs nothing.** Registration is data in a table. The
theme's files are fetched only when it is the resolved theme.

---

## 3 · The three hosts

Everything the season draws lives in one of three `div`s appended to `<body>`. Every one is
`aria-hidden="true"`, `pointer-events: none`, and `contain: layout style`. None of them contains a
focusable node, and that is asserted at mount and again in the suite.

| Host | Position | z-index | What goes in it |
|---|---|---|---|
| `#bss-air` | fixed to the viewport | 0 | Weather and light — ambient planes, fog, the moon |
| `#bss-deco` | document, zero height | 0 | Behind the page's content |
| `#bss-fore` | document, zero height | 2 | In front of content, below the sub-nav (35), header (40) and everything from 50 up |

**Why this works with no changes to the site's own CSS.** `body` carries `isolation: isolate`, `#view`
is `position: relative; z-index: 1`, and `.card` is opaque white. A body-level host at `z-index: 0`
therefore paints above the paper ground and *behind* all content. That is the whole basis of "it peeks
out from behind the card," and it cost nothing to obtain.

`#bss-fore` at `z-index: 2` sits above content and below every piece of chrome, so a decoration can be
on a card and can never be on the navigation, a dialog, the edit button or a toast.

**Which host a figure belongs in is a physical question, not a stylistic one.** A bat, a ghost, a
spider and a cat are behind the furniture; leaves are in the air. But the constraint that decides it in
practice is different: **behind the page, a figure shows only as much of itself as the gap around a card
allows, and this site's gaps are 12–44px.** A figure whose identifying feature falls below that reveal
line is invisible while being perfectly visible. Halloween's arrivals therefore play in `#bss-fore`.
Standing decoration stays behind.

---

## 4 · Scoping — why not `@layer`

Root-attribute scoping, not cascade layers:

```css
:root[data-season="halloween"] .sn-lantern-foot { … }
```

`@layer` is the obvious tool and the wrong one here, measured: **all 7,873 lines of this site's CSS are
unlayered, and an unlayered declaration beats every layered one regardless of order.** A seasonal
`@layer` would lose to every rule it needs to sit beside. Root-attribute scoping adds specificity
honestly, and the attribute *is* the on/off switch — remove it and the season is gone.

Two hard rules that make the layer removable:

- **Every seasonal selector begins `.sn-`**, a namespace that appears nowhere in the site's own CSS.
- **No seasonal rule sets a property on an element the site styles.** `check_isolation.mjs` asserts it
  and prints the count. One documented exception is allowed and enforced by shape: a rule may *read* a
  site state class (`body.is-evening`) provided it sets only `--sn-*` tokens. That is how a season
  defers to a site behaviour instead of overriding it.

`.card::before` and `.card::after` are already spoken for by the paper-texture system on thirteen
selectors, so **decorations are real DOM nodes, never pseudo-elements on site components.**

---

## 5 · Placement

A rule names a selector, an anchor point and a host. The engine measures the live page and writes
`left`/`top` in document coordinates; the theme's stylesheet moves the node into position with one
transform. **The engine measures, the stylesheet composes**, so a change of taste is a change to one
transform rather than to measuring code.

**`space(el, side)` is a raycast, not geometry.** It asks `document.elementFromPoint` what is actually
painted — three sample columns across the edge, sixteen steps of four pixels, a 64px cap. Two
geometry-based versions failed first: distance-to-previous-sibling assumes a vertical stack and returned
−370px on a grid; nearest-overlapping-sibling was blind across containers and reported clear space in a
gap that held a button. The browser already knows what is painted where; ask it.

**Two guards, and they are deliberately different.**

| | Standing decoration (`avoid: true`) | Transient arrival |
|---|---|---|
| Measured against | every control **and** every text line-box | fields, live regions, errors |
| Selector set | `a[href],button,input,select,textarea,summary,label,.chip,.btn,.pill,.badge,.count,.status,.tag,.crumb,[role=button]` plus `h1–h6,p,li,td,th,dt,dd,figcaption,blockquote,legend` | `input,select,textarea,[contenteditable],[role=alert],[role=status],[aria-live],[aria-invalid=true]` plus the site's error/toast/banner classes |
| On refusal | not placed, counted in `skipped` | not fired, and **no counter is spent** |

They differ because the risks differ. An ornament sits there indefinitely and may not cover a word. A
2.4-second arrival held to the same rule was measured refusing **six of seven figures on every card of
every route** — this site's cards are dense, and a rule that refuses everywhere has stopped being a
rule. A heading crossed for two seconds comes back; a validation message nobody saw is a mistake
repeated.

**Text is measured by line boxes, not block boxes.** An `<h2>`'s bounding box spans the full card width,
so a 40px corner ornament 60px from the last word "overlapped" it. `Range.getClientRects()` returns the
actual lines. Controls keep their bounding boxes, because a control's whole box is its target.

**Believe the guard.** A guard that refuses everywhere has measured something true about the interface.
This site's cards have no empty corner; the correct output was to delete the card-web rule and record
what was tried, not to shrink the ornament until it squeezed through.

---

## 6 · Motion

`<html data-season-motion="on|off">`, written from three inputs by one expression used both at mount
and on change: the pause control, `prefers-reduced-motion`, and `forced-colors`.

- **Motion off keeps the season and stops the movement.** Ambient decoration keeps its full treatment;
  surprises are `display: none`, because a surprise is motion and nothing else.
- **A visible pause control is required, not optional.** WCAG 2.2.2 (Level A) covers moving content that
  starts automatically, lasts more than five seconds and is presented in parallel with other content;
  the "essential" exception does not rescue decoration. `prefers-reduced-motion` is *not* itself a
  success criterion and does not satisfy 2.2.2 — somebody can be motion-sensitive without setting the
  OS flag. The control lives in the footer and takes the footer link's own box under 2.5.8's Inline
  exception, so the footer does not change height.
- **Five seconds is the number that shapes the design.** A burst under five seconds is exempt from
  2.2.2 and needs no control; anything continuous is not exempt and does. This is why the only looping
  motion in a theme is ambient, slow, and behind the pause control.
- **Only `transform` and `opacity` are ever animated** — asserted across every seasonal animation.
- **Prefer the no-motion-first pattern in new themes**: write the base rules still, and enable motion
  only inside `@media (prefers-reduced-motion: no-preference)`, so an environment that does not support
  the query falls through to the still version rather than the moving one.

---

## 7 · The surprise scheduler

Six limits, all enforced in shared code so no theme can get them wrong.

| | Default |
|---|---|
| Quiet period after arriving on a page | 20 s |
| Cooldown between any two | 90 s |
| Probability per eligible interaction | 7% |
| Cap for the life of a page | 8 |
| Concurrent | 1 |
| Never the same one twice running | yes — **as a preference, not a truth** |

That last distinction is load-bearing. Eligibility is a fact about the page and is absolute; not
repeating is a preference about texture. Applied absolutely it deadlocks: on a route where exactly one
surprise is eligible, the survivor can never follow itself and the season goes permanently silent while
every limit reports healthy. The preference yields when honouring it would return nothing.

**What can trigger one.** Only a click that landed on inert card surface. Anything inside a control, a
link, a form, a dialog or the header is refused before the probability roll, not after. Nothing fires
at all while a dialog is open — and that test asks whether the dialog is *on screen*, not whether the
element exists, because this site keeps a `.popup-box` in the DOM at 0×0 on every page.

**Two kinds of surprise, and the second is the better kind.** An **arrival** mounts a figure that was
not there. A **flash** adds a class to something already on the page — the lantern in the footer
brightens. A flash cannot be occluded, cannot leak a node, and cannot appear anywhere unexpected. The
best Easter eggs are the ones somebody was already looking at.

Every arrival is under three seconds, plays once, removes itself on `animationend` with a timeout as
belt-and-braces, and cannot be clicked, tabbed to or read aloud.

**There is no published number for how often is too often.** The design literature documents the
novelty effect without giving a decay curve; the one substantial study — Lakier et al., *More than just
Software Surprises*, CSCW 2022 — records a maintainer removing a six-year-old joke because "humour does
require novelty," and no numeric guidance anywhere. The numbers above are this project's, chosen so a
member sees roughly one surprise per working session, and they are one config change from being wrong
in either direction.

---

## 8 · What a theme actually supplies

Four files in `repo/assets/themes/<slug>/`:

| File | Contents |
|---|---|
| `tokens.css` | `--sn-*` custom properties, each with the arithmetic that derived it written beside it |
| `theme.css` | Where each decoration sits — one transform per rule, and the compositional reason for it |
| `motion.css` | The keyframes. Written in `--sn-show` / `--sn-room`, which the engine publishes per figure |
| `art.js` | The drawings, as inline SVG strings. No `id` anywhere, including `clipPath` |
| `config.js` | The registration: ambient markup, the decoration rules, the surprises, the limits |

Nothing else. A theme that needs a fifth file probably needs a shared capability instead.

**`--sn-show` and `--sn-room`.** The engine measures the gap and publishes two numbers onto each mounted
figure: how far it may stick out past the edge, and how much clear space there is beyond. Keyframes are
written in those, and position the figure by percentages of *its own* size — a percentage in a
`transform` resolves against the element — so one rule works for a 34px leaf and a 112px spider without
either keyframe knowing how big the other is.

---

## 9 · The baseline reference

`repo/assets/themes/original/` is **not a copy of the application.** It is:

- `BASELINE.json` — SHA-256 of the twelve design-system files at the pinned commit
- `BASELINE.md` — what the baseline is, which commit, and how to compare against it
- `verify-baseline.mjs` — a checker that re-hashes and reports `n unchanged · n changed · n missing`

Duplicating the site to preserve it would create the drift it exists to prevent. Hashes cannot drift.
The checker resolves its own directory with `fileURLToPath`, not `new URL(...).pathname`, because this
project's folder name contains spaces and a URL pathname percent-encodes them.

---

## 10 · What is deliberately not built

| | Why |
|---|---|
| A canvas particle system | The best-documented ambient-canvas technique is "resource-demanding" by its own author. Four gradient planes give the same atmosphere for four composited layers and no per-frame work |
| An animation library | Nothing here needs one. No `requestAnimationFrame`, no timers except the one that removes a finished surprise |
| `filter: blur()` anywhere | Roughly quadruples in cost each time the radius doubles, and a page can carry three glows. Every glow is a two-stop radial gradient. Measured elsewhere: `drop-shadow` fell below 10 fps at 200 elements while `box-shadow` stayed fast |
| `will-change` on figures | Every promoted layer costs memory on exactly the low-end machines this has to be cheap on. Transform/opacity animations already stay off the paint path. If promotion is ever needed, it goes on the host, not on every particle |
| A custom cursor | Can make somebody's own enlarged or high-contrast cursor effectively disappear |
| Animating an inherited custom property at runtime | A variable change cascading to 1,300+ elements has been measured at 8 ms per frame. The switch is a root attribute set once at boot |
| Recolouring a data display | GitHub's Halloween contribution graph recoloured the heatmap, which encodes information. This site's six ownership hues mean something and are never seasonal |
| Automatic date activation | See README §8 |
