# buttons-links

**Purpose:** the one button and link treatment for every kit site. A plain unstyled link is a fault (L-06); a control whose label hides its job is a fault (L-07 — wizard buttons read "Start Wizard: ‹name›", see wizard-shell).

**Source:** the products' portal link treatment (Connect/Public/SPILL), consolidated.

**Configuration:** variants via modifier classes — `.k-btn` (primary), `--secondary`, `--quiet`, and the on-field pair `--cream` / `--outline-cream` for buttons on a deep colour field (hero-field, the deep cta band), where the action colour cannot sit on itself; links via `.k-link`. No other button styles may be introduced on a kit site.

**Action rows sit on one line (Nicholas, 3 December 2026).** Buttons that belong to one row are placed in a `.k-actions` row and sit on **one line** — a row that wraps onto two lines is a fault, checked before handover. ("I should not have to keep asking, stop doing this" — the ruling followed repeated split rows across SPILL and Connect: Save / Start a New Cycle; Save Roles / Switch Off / Set-Password Link.) The check is `gates/check-button-rows.mjs`: it loads each page at desktop width (1280px) and reports any button group that wraps, and at phone width (390px) it reports any button that overflows its container or the screen (wrapping at phone width is composition, not a finding). When no browser can run, a static source scan runs instead, labelled as the fallback, so the check never silently skips. It reports; it never blocks.

**States:** default · hover · `:focus-visible` (3px focus-token outline) · active · disabled (`disabled` attribute, 55% opacity, no pointer action) · loading (`.k-btn--loading` + `aria-busy="true"`, spinner suppressed under reduced motion).

**Accessibility duties:** minimum target 44px (`--target-min`); focus always visible; loading state announced via `aria-busy`; disabled buttons use the native attribute, never colour alone. WCAG 2.2: 2.4.7, 2.5.8, 1.4.1.

**Do not:** style a one-off button in page CSS; remove the underline from `.k-link`; put a link inside body text without `.k-link`.
