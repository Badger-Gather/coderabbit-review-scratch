# CHARACTER — what the products actually look like, and what the kit must carry

Written 3 December 2026 for the character-v1.1 pass, after Nicholas rejected
kit v1.0.0's visual layer: "way too soulless and looks nothing like the 3
sites." v1 extracted the products' component *structure* and none of their
*character*. This file is the evidence base for the rebuild. Every value
below is quoted from a product source file or a rendered screenshot; where
a value comes from a dated local copy rather than today's repo, that is
stated.

**Provenance note.** The Mac holding the three repos was unreachable over
SSH for this whole pass (the egress proxy refused every connection), so
values were extracted from dated local copies of the products' own built
CSS, cross-checked against the 3 December 2026 discovery screenshots in
`~/workspace/badger-gather/kit-discovery/shots/`:

- **Connect** — built assets of 30 November 2026 (`assets/css/fonts.css`,
  `assets/v/…/css/tokens.css`, `assets/css/intranet.css` header block).
- **Public** — `src/styles/tokens.css` of the public redesign, whose header
  records its sources as read 23 October 2026 from style.badgersupports.org
  (brand v1.0), plus its compiled `dist/site.css`.
- **SPILL** — the site preview source (`src/style.css`, November 2026) and
  the portal stylesheet (`portal.css`, section-band block, October 2026).

---

## 1. Connect (the member intranet)

**Type.** Fonts are self-hosted woff2, loaded by `@font-face`
(`assets/css/fonts.css`): Montserrat 400/600/700/800, **Baloo 2** 400/600/700
as the display face, Caveat 600 for handwritten notes.

```css
--font-display:"Baloo 2","Montserrat",sans-serif;
--font-body:"Montserrat",Arial,sans-serif;
--font-note:"Caveat",cursive;
```

The stylesheet header is explicit: "Montserrat body · Baloo 2 display
(Decided #9, 2 Aug 2026 — replaces Fredoka) · Caveat notes" and "Photo-centric
and warm, with no status chrome."

**Colour** (`tokens.css`, 30 Nov 2026 build):

```css
--red:#B60000;  --red-dark:#8F0000;
--cream:#FAF7F2;  --cream-deep:#F0EAE0;
--charcoal:#393737;  --line:#E8E0D4;  --rule-strong:#CDBBA2;
```

**Shape and the ledge.** Radii are small (`--radius:7px; --radius-sm:5px;
--radius-btn:7px; --radius-pill:999px`), but the character is in the edge
and the shadow: a card is a **1px solid charcoal edge sitting on a hard 1px
charcoal ledge**, with a soft warm shadow behind it:

```css
--card-edge:1px solid var(--charcoal);
--card-shadow:0 1px 0 var(--charcoal), 0 1px 2px rgba(57,55,55,.05), 0 6px 18px rgba(57,55,55,.05);
--btn-ledge:1px;  --btn-sink:1px;   /* buttons press down by the ledge height */
```

**Texture.** The page ground is never flat. A two-layer dot grid
(`--paper-dot-img: radial-gradient(rgba(57,55,55,.045) 1px, transparent 1px)`
at 7px and 11px) plus SVG grain and fleck textures whose opacity is a
per-surface token (`--tex-card-grain-op:.18`, `--tex-page-grain-op:.95`).

**Colour means ownership.** Each directorate owns a colour pair, always a
deep shade plus a pale tint: `--own-ws:#2C6E4E`, `--own-workshops:#1F5E86`,
`--own-craft:#A85207`, `--own-eng:#8A6100`, `--own-biz:#6E4194`,
`--own-exec:#a40000`. The file's rule: "one channel, one meaning, never
alone" — colour always arrives with a word or an icon.

**Chrome.** The header is liquid glass: `--glass-bar: color-mix(in srgb,
var(--cream) 72%, transparent)` with `--glass-blur: blur(14px)
saturate(1.3)`. Focus is the house red at 3px (`--focus:var(--red);
--focus-w:3px`). Measure `--maxw:1120px`. Motion lives in the icons —
per-icon durations (`--dur-icon:.6s`) and logo animations — and Nicholas's
standing rule is that icon animation plays on click only.

## 2. Public (badgersupports.org)

**Type.** Montserrat only — the brand's headline face (More Sugar) "is set
in Canva and there is no web version", so the poster headline is Montserrat
at its heaviest, **uppercase and tight**: `--fw-display:800`,
`--lh-display:.95`, `--fs-h1: clamp(2.25rem, 1.45rem + 3.6vw, 4.5rem)`.
Body is Montserrat at 1.0625rem/1.6.

**Colour** (brand v1.0, read 23 Oct 2026): `--red:#B60000`,
`--cream:#F2EBE1`, `--ink:#393737`, `--khaki:#A99A6F`, and the link is not
the red but the workshops navy: `--link:#304674`.

**Shape.** "Corners round (~20pt), soft, never sharp." The scale is
`--r-card:20px` (the default), `--r-panel:32px` for cards and panels,
`--r-input:8px`, `--r-chip:999px`. Bands, header and footer stay square —
they run edge to edge.

**Buttons and cards.** "A button is a flat pill with no shadow" in the
brand system; on the site, cards are white on the cream with a 1px line
`#E2D8C6` and "the softest lift" (`--lift: 0 2px 10px rgba(80,60,20,.06)`),
and the tactile note survives as `--ledge: 0 3px 0 var(--rule-strong)`
under notes and SPILL buttons (`box-shadow:0 5px 0 var(--spill-ink)` in
the compiled CSS).

**Texture.** "Backgrounds are never a flat fill": a coldpress paper
photograph multiplied under a 70% veil of the ground colour
(`--tex-ground`), crumpled paper under coloured blocks. Contrast figures
in the file are measured *at the darkest point of the texture*.

**Programme colour.** Each programme wears its own pair — deep for text
and edges, tint for fills: peer support `--peer:#346B4F` / tint `#DDEEE1`;
craft nights `--craft:#4F4F7D` / tint `#E8E8F5`; workshops
`--workshops:#304674` / tint `#DCEAF3`. Header and footer are brand red,
full-bleed. Photography is a primary material: circular photo crops,
photo panels, the Wall of Support's tinted paper notes.

## 3. SPILL (badgerspill.org)

**Type.** A hand-drawn display face, self-hosted: `@font-face{font-family:
"Lazy Dog"}` — headings are Lazy Dog, **uppercase, letter-spacing .04em,
weight 400**. The body face is an accessibility face chosen on purpose:
"Atkinson Hyperlegible" 400/700 at **18px**, line-height 1.45.

**Colour** (preview source `:root`):

```css
--primary:#7aaac6;  /* milk blue */
--ink:#2a374b;      /* slate ink — text and every structural edge */
--accent:#e6a0ca;   /* pink */
--bg:#f2ebe1;  --surface:#fff;  --panel:#fffaf3;  --crisis:#fdf1f6;
--rule:#d9d2c7;  --link:#1f5a80;  --danger:#a1262b;
```

Public's token file deepens the milk blue for text: `--spill-deep:#336A8C`
("deepened until words on cream pass AA"), panel `#FFFAF3`, tint `#E4EEF4`.

**Shape and the press.** SPILL is the most physical of the three: buttons
are pills with a **3px solid ink border**, and a filled button carries a
hard offset shadow that *is* the press affordance:

```css
.btn{border-radius:999px;border:3px solid var(--ink);…}
.btn.primary{background:var(--primary);box-shadow:0 3px 0 var(--ink)}
.card{background:#fff;border:3px solid var(--ink);border-radius:18px}
```

Inputs are 2px `#778093` at radius 12px and min-height 52px; chips are
2px ink pills. Portal radii run 999 / 18 / 14 / 12px, with a
`--shadow-press` token. In the portal, every page opens on a **colour band
of its section's tone at 40% tint, closed by an SVG wave**, the section's
mark in a white circle beside the title; the current nav item is *filled*
with the section tone. The mascot illustration is part of the interface,
not decoration beside it.

## 4. The family resemblance — what all three share

Under three different identities, the same hand:

1. **A warm paper ground, never flat.** Cream pages (`#FAF7F2` / `#F2EBE1`
   / `#f2ebe1`) carrying a texture — dot grid, grain and fleck, coldpress
   paper — with white surfaces laid on top.
2. **One ink does the drawing.** Charcoal `#393737` (Connect, Public) or
   slate `#2A374B` (SPILL) is simultaneously the text colour and the
   structural edge colour. Boundaries are drawn in ink, not in grey
   hairlines.
3. **The hard ledge.** Cards and filled buttons sit on a solid offset
   shadow in the ink colour (1px Connect, 3px SPILL, `0 3px 0` Public
   notes) and sink when pressed. Depth is printed-paper, not glassy.
4. **A display voice, always.** Baloo 2, Montserrat-800-uppercase, Lazy
   Dog — no product lets a neutral sans set its headings. Body faces are
   warm and humanist (Montserrat; Atkinson Hyperlegible).
5. **Pill buttons with an ink edge**, filled with the house colour or
   left white; an icon or an arrow-in-a-circle rides along.
6. **Colour is a programme, never a decoration.** Each programme/section
   owns a deep+tint pair, used in its outlines, its fills and its text —
   and always accompanied by a word.
7. **Everything sits in a container with a real boundary** — an ink or
   strong-line edge plus a radius (20–32px on Public panels, 18px on
   SPILL cards) — including tinted section bands that close with a wave
   or a texture change.
8. **Real imagery.** Photographs (often circular or in rounded panels)
   and a drawn mascot are interface material, not stock filler. Icons are
   custom line icons, rounded caps, drawn in the ink.
9. **Small, physical motion.** 120–200ms ease-out, a press that sinks by
   the ledge height, icon animation on click only.
10. **Craft details are tokens, not accidents.** Focus is the house
    colour at 3px; targets are 44px; even texture opacity is tokenised
    per surface.

## 5. Design rules for kit themes (binding on this rebuild)

- **R1 — Paper first.** A kit page ground is the cream token *plus* the
  dot/paper texture token. A flat background is a defect.
- **R2 — Ink edges.** Cards, panels, dialogs and controls draw their
  boundary in the theme's ink token (`--color-edge`) at 2px (3px in the
  SPILL theme). Grey hairlines are for internal rules only.
- **R3 — The ledge.** Filled buttons and cards carry the hard offset
  ledge in the ink; pressing a button sinks it by the ledge height.
  Soft shadows may accompany, never replace, the ledge.
- **R4 — Display voice.** Headings set in the theme's display face
  (`--font-display`): Baloo 2 for the family/corporate/choir themes,
  Lazy Dog for SPILL-derived themes, Montserrat 800 uppercase available
  as the Public-derived poster treatment. Georgia and system serifs are
  not a display voice.
- **R5 — Colour in outlines, never bars.** (Nicholas's ruling, restated
  on the v1.0.0 choir screenshot.) A programme's colour appears as the
  full outline of its card, its tint as the card's fill, its deep shade
  as text. No coloured top/left accent bars, on cards or toasts.
  **Named exception — the message/letter panel (Nicholas, 4 December
  2026):** the products' established treatment for a message being read
  — a letter panel carrying a coloured rule on its left edge — is
  excepted from this rule. Nicholas kept the blue left rule on SPILL's
  read step, and the no-side-bars check's failure for that treatment
  stays report-only. The exception covers the message/letter panel
  treatment only; it does not reopen accent bars anywhere else.
  (`tokens/tokens.md` states the same exception.)
- **R6 — Contained, with a boundary.** Every section is a panel with a
  real visible boundary (edge + radius 20–32px); a tint alone is not a
  container. Light is the default theme; dark only by visitor choice.
  **Amended by the design-judgment pass (December 2026):** R6 describes
  the three products' own surfaces, where containment is their established
  identity, and remains binding there. As a universal default for *new*
  sites it produced the stacked-boxes monotony Nicholas rejected; new
  sites now compose under `docs/COMPOSITION.md` v2, where containment is
  one register among five, chosen per section by its job. The products'
  boundary craft (a real edge, never a tint pretending to be one) still
  governs any section that *is* contained, on any site. On the products'
  operational surfaces the containment rule reaches the small pieces
  too: empty states and the standing state pages (access denied, a page
  that failed to load, a setup-complete line) render inside a card,
  never as bare text on the page ground (Nicholas, 4 December 2026;
  `components/empty-state/` carries the rule).
- **R7 — Programme pairs.** Accents ship as deep+tint pairs from the
  products' own palettes (§1–§3), and a coloured element always carries
  its label in words.
- **R8 — Pills and presses.** Buttons are pills with an ink edge;
  targets ≥44px; focus is the house colour at 3px; motion is
  120–200ms ease-out and icon animation is click-only (R11).
- **R11 — Icon motion (Nicholas's settled rule, 12 November 2026).**
  An icon animation plays **only on a click**, and a click plays **only
  the single animated icon closest to the click point**. No animation
  plays on scroll or on an icon's appearance on screen, and none replays
  on hover (or on keyboard focus). Narrowing the motion set must not
  remove animations: **every icon kind that ships an animation keeps
  it** — the animated set is inventoried, and an icon outside the
  inventory stays still rather than borrowing a trigger. The reference
  implementation is SPILL's, where the rule is enforced by test, not
  only described: `test/icon-motion.test.mjs` (at `main`) pins the
  retained inventory (`ICON_MOTION_KEYS` in `site/assets/js/lib/dom.js`),
  the click as the one trigger playing the marked icon closest to the
  click point, and the absence of `IntersectionObserver`, `pointerenter`
  and `focusin` triggers; `test/icon-motion-browser.test.mjs` and the
  logo rules in `site/assets/js/lib/logo-motion.js` (all of the logo's
  moves kept, click-only) are pinned the same way. A kit site that adds
  animated icons adopts the rule and the test pattern together.
- **R9 — Themes are identities, not tints.** A theme may re-point the
  semantic layer *and* the display/body faces, radius scale, edge width
  and ledge colour — the SPILL theme must be able to look like SPILL,
  not like the corporate site in blue.
- **R10 — Self-hosted type.** The kit vendors the products' own woff2
  files (`tokens/fonts/`); no font is fetched from a CDN, matching all
  three products.

## 6. What v1.0.0 got wrong, specifically

Georgia serif headings; a navy/green palette none of the products use;
1px grey-blue borders (`#d9e2ee`); soft grey shadows with no ledge; flat
`#f7f5f0` ground with no texture; 8px card radii; accent bars on cards
and toasts (also separately ruled out by Nicholas); a footer
indistinguishable from body text. The structure was the products'; the
surface was a generic template's. This pass rebuilds the surface only:
tokens, themes, base and component CSS. Component structure, contracts,
the builder, editing and gates are unchanged except where a visual
change requires it (the vendored font files and their `@font-face`).
