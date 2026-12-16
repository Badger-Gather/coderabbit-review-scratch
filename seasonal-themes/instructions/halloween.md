# Halloween

**Status: complete to preview state, 6 September 2026.** The full fifteen-point record is
`HALLOWEEN-THEME-NOTE.md` at the repository root; this file is the specification and the summary.
Where the two disagree, the note is newer.

Presented name: **Halloween**. No governance question — Halloween in a US university context is a
secular seasonal occasion, and nothing in the theme is religious.

---

## 1 · Design intent

**Lantern light on paper.** This site's ground is already paper — a grain texture, dotted rules,
perforations, one hairline colour. Halloween is not a repaint of that. It is what the same page looks
like by candlelight, late in October.

Should feel: subtle, atmospheric, playful, slightly spooky, polished, discoverable.
Should not feel: grotesque, frightening, cluttered, childish, or like a haunted-house game.

Three tiers, in the order somebody meets them. **Arriving:** the page is warmer, the corners settle
cool, a moon sits in the right-hand gutter. **Looking:** a 190px cobweb in the page's top-left corner, a
bat hanging from it into the left gutter, a lit lantern standing on the footer's own rule, a strand off
a section rule. **Staying:** a web in a dialog's corner when you open one, and occasionally something
comes out from behind a card and goes back again.

## 2 · Art direction

***It's the Great Pumpkin, Charlie Brown* (1966).** Four production rules, taken from how that special
was physically made, written into `art.js` beside the shapes they govern:

- Schulz drew with an Esterbrook Radio 914 flexible nib, so **every filled shape carries an ink
  outline**, and strokes are **sparse and single — never hatching**.
- Cel animation means **flat paint with at most one hard-edged flat shadow** and **no gradient on any
  object**. Backgrounds may blend; objects may not.
- The 1966 line is a **confident** line, not the tremor of the later strips.
- Colour is flat, warm, and limited.

This direction was reached after three rejected rounds. The lesson is recorded in
`skill-observations/log.md` #269: a visual direction made of adjectives is unbounded and gets rejected
on taste; a **named work** has a production process you can look up, and its material constraints are
checkable.

## 3 · Palette

Every value is a surface neutral derived from `--line` / `--cream` / `--charcoal`, or a light derived
from an existing hue by raising lightness at a fixed hue angle. **`--sn-stem` is the single
non-derived value in the theme and it is documented as such.** No seventh hue. The arithmetic is
written beside each token in `tokens.css`.

## 4 · What is built

**Standing** — corner web 190px (16 radials at unequal angles, 9 rings log-spaced by `(j/RINGS)^1.35`,
4.5% sag, broken segments, one hanging thread, drawn as a wide faint pass under a narrow sharp one);
a hanging bat; a 118px lantern standing on the footer rule in the page gutter; a second lantern beside
an empty state; a web in a dialog's top-left corner; a strand off a section rule; the moon; the ambient
warm/cool planes; two fog bands at 42 s — **the only looping motion in the theme**.

**Arrivals (7)** — leaves, ghost, bat, cat's tail, candy, eyes, spider. All in `#bss-fore`, at full size.
**Flash (1)** — the footer lantern brightens. `mode: "flash"` adds a class to a node already on the page.

**The pumpkin** is a superellipse: `|x/rx|^n + |y/ry|^n = 1`, n = 2.3, width:height 1.18, 24 points,
lobe modulation **1.4%** — more puts cusps at the horizontal extremes and a cusped oval reads as a
football. Ribs are drawn *on* the gourd, never in the silhouette. A seeded PRNG plus Catmull-Rom
smoothing makes every instance a different gourd. Carved corners rounded by 3.2px.

## 5 · Do not build

Recolouring the interface orange and black · a canvas particle system · a custom cursor ·
falling-particle effects at viewport scale · a seasonal sound · webs across cards, headings or the nav ·
a cobweb on the sign-in card · anything on a status pill, form row, table cell, dialog or the header ·
gore, realistic anatomy, jump-scares, cobwebbed error states · a skeleton hand gripping a card ·
automatic date activation. Reasons in `HALLOWEEN-THEME-NOTE.md` §14.

## 6 · Accessibility, performance, testing

All shared. See `SHARED-ARCHITECTURE.md` §6 and §5. Theme-specific results:
45 assertions passing; worst text contrast over the seasonal ground 6.19:1; DOM +57; four animations at
rest; p95 16.8 ms; every seasonal animation on `transform` and `opacity` only; layout parity at 320,
390, 768 and 1280 across eight routes with ~3,000 rectangles identical.

## 7 · Build status

| | |
|---|---|
| Status | Complete (preview) |
| Branch | none — working tree; `season-wiring.patch` unapplied |
| Folder | `repo/assets/themes/halloween/` |
| Research | Complete — Peanuts production craft, cobweb and gourd construction, seasonal-UI precedent |
| Visual direction | Lantern light on paper; Peanuts 1966 |
| Interactions | 5 standing, 7 arrivals, 1 flash |
| Shared reused | n/a — first theme |
| Shared added | hosts, `space()` raycast, two-tier guard, placement, scheduler, motion gate, pause control, member setting, teardown, the suite |
| Reduced motion | Season stays drawn, fog invisible rather than frozen, surprises not rendered |
| Accessibility | Zero focusable nodes in any host; all hosts `aria-hidden`; tab order +1 (the pause control only) |
| Performance | See §6 |
| External assets | **None.** No file fetched, no library, no network request |
| Rejected | §5 |
| Known limitations | Home has no gaps so only the flash is eligible; the spider does not fire on Links or Training; pixel-diff at 1280 only; no member has seen it |
| Activate | `ACTIVE_THEME = "halloween"` in `repo/assets/js/config.js`, after applying `season-wiring.patch` |
| Return to default | Set it back to `"default"`. Five-cycle residue assertion covers it |
