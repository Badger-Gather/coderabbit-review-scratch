# Design tokens — the contract

One file: `tokens.css` (plus `fonts.css`, which it imports, and `base.css`).
Three layers. Components consume **Layer 2 (semantics) only**.
The values are the products' own — the evidence and the binding design
rules (R1–R10) live in `CHARACTER.md` at the repo root.

| Layer | Contents | Who may reference it |
|---|---|---|
| 1 — Primitives | The family palette (`--palette-*`: Badger red, cream paper, charcoal ink, SPILL slate/milk/pink, programme pairs), font stacks, type scale, 8px spacing scale (`--space-1…8`), radii, ledged shadows, paper texture, motion, breakpoints | `tokens.css` itself and theme files |
| 2 — Semantics | `--color-bg/surface/text/heading/edge/action/action-tint/link/border/border-strong/field-border/focus/error/success/warning/info/backdrop/footer-*`, composite edges `--border-card` / `--border-control`, `--accent-1…3` (+`-bg`), `--space-section`, `--space-card`, `--target-min` | Every component and page |
| 3 — Theme | `[data-theme="dark"]` in tokens.css; per-site files in `themes/` | The site's `<head>` link order: tokens.css, then theme |

## Rules

- **Light is the default theme** on every site. Dark exists only as an explicit visitor choice (`data-theme="dark"`), never as a default and never from a media query alone.
- **The ground is paper** (R1): `base.css` lays the `--texture-page` dot grid over `--color-bg`. A flat page background is a defect.
- **Boundaries are drawn in ink** (R2): cards, panels, dialogs and controls use `--border-card` / `--border-control` (the theme's `--color-edge` at its width). `--color-border` is for internal rules only.
- **Depth is a ledge** (R3): `--shadow-100/200/300` and `--shadow-button*` carry the hard offset in the ink; soft shadows accompany, never replace.
- **Colour in outlines, never bars** (R5): a programme accent is a card's full outline plus its tint fill. No coloured top/left accent bars anywhere.
- **A theme is an identity** (R9): a theme file re-points the semantic layer and may also re-point `--font-display` / `--font-body`, the radius scale, `--border-card` width and the ledge colour — `themes/spill.css` is the worked example. It never edits component CSS.
- **Type is self-hosted** (R10): `fonts.css` + `fonts/` vendor the products' own woff2 files; no CDN fonts.
- **Spacing is a scale, not a choice:** multiples of 8px via `--space-*`. Hairlines (1–3px borders) are the only sub-scale lengths.
- **`--target-min: 44px`** is the minimum interactive target size — the house rule, above WCAG 2.2 §2.5.8's 24px floor. Buttons, nav items, and segmented controls honour it.
- **Focus is a token** (`--color-focus`); every interactive component renders a visible `:focus-visible` outline in it. A sticky header must not obscure the focused element (WCAG 2.4.11) — components use `scroll-margin-top`.
- **Finite categories:** colour, type family, type size/leading, spacing, radius, shadow, border, focus, target size, breakpoints, motion, texture. A value fitting no category is a design discussion first.
- **No coloured accent bars on cards or panels; colour lives in outlines and text.** A thick coloured border on one edge of a card, panel, or notification (a top bar, a side stripe) is not permitted. Per-programme and status colour is carried by the element's full outline (`--accent-*`, `--color-success/error/info` as `border-color`) and by heading/link text colour. Nicholas's ruling, 3 December 2026, on the kit v1.0.0 choir proof site; it matches his Public look-E ruling (plain panels, colour in the outlines only). A control's own state indicator (a selected tab's underline, the current nav link's underline) is not an accent bar. (CHARACTER.md R5 states the same rule.)
- **Enforcement:** `node tokens/check-token-discipline.mjs <css…>` reports raw colours, primitive references in components, and off-scale px values. It reports; it never blocks (house rule L-12). Findings name their fix.

## Type rules (refinement Pass 3, 3 Dec 2026)

The scale is the products' own (13/15/17/19/21/24/32/42/52). The rules govern its use:

- **Three compositions.** *Display* (default): headings in `--font-display`, body at `--text-300`. *Editorial* (`.k-prose`): relaxed leading, a lede first paragraph at `--text-450`, headings tied to their text — for reading pages. *Operational* (`.k-prose--operational`): body at `--text-200`, snug leading, headings one step down — for admin and working text, where density is the job. A page picks one composition; sections do not mix them.
- **Floors.** Body copy is never below `--text-300` in display/editorial, `--text-200` in operational. `--text-100` (13px) is for labels, chips, captions, and status words only — never a sentence a reader must read.
- **Eyebrows are rationed.** The eyebrow chip is optional and most sections should not have one; when used it is sentence case. Uppercase is reserved for a theme's display voice (the poster composition, `.k-type-poster` — opt-in per theme) and for genuine status labels. A page of uppercase eyebrows is shouting at every section boundary.
- **Measure.** Reading text sits at `--measure-text` (42rem); narrow asides at `--measure-narrow` (34rem). Display headings may run wider; body copy may not.
- **Mobile.** Display sizes step down one notch under 40rem (`--text-600/700`); body size never steps down — small screens get the same readable text, stacked.
- **Do not use:** primitives in component CSS; hex values anywhere outside `tokens.css` and `themes/`; a second tokens file in a consuming site (the site's theme file is the only override).

Source pattern: Public's `tokens.css` + DESIGN.md discipline ("when this page and that file disagree, the file is right"), layered per USWDS token architecture (SYSTEM-PROPOSAL §1.5). Character evidence: `CHARACTER.md`.
