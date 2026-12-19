# buttons-links

**Purpose:** the one button and link treatment for every kit site. A plain unstyled link is a fault (L-06); a control whose label hides its job is a fault (L-07 — wizard buttons read "Start Wizard: ‹name›", see wizard-shell).

**Source:** the products' portal link treatment (Connect/Public/SPILL), consolidated.

**Configuration:** variants via modifier classes — `.k-btn` (primary), `--secondary`, `--quiet`, and the on-field pair `--cream` / `--outline-cream` for buttons on a deep colour field (hero-field, the deep cta band), where the action colour cannot sit on itself; links via `.k-link`. No other button styles may be introduced on a kit site.

**States:** default · hover · `:focus-visible` (3px focus-token outline) · active · disabled (`disabled` attribute, 55% opacity, no pointer action) · loading (`.k-btn--loading` + `aria-busy="true"`, spinner suppressed under reduced motion).

**Accessibility duties:** minimum target 44px (`--target-min`); focus always visible; loading state announced via `aria-busy`; disabled buttons use the native attribute, never colour alone. WCAG 2.2: 2.4.7, 2.5.8, 1.4.1.

**Do not:** style a one-off button in page CSS; remove the underline from `.k-link`; put a link inside body text without `.k-link`.
