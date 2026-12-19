# programme-panels

**Purpose:** the contained blocks pages are assembled from — product/feature cards in a grid, and full-width panels with their own heading. Everything on a kit page sits in a container with a real boundary; content never lies flat on the page background.

**Source:** Public's programme panels (look E — colour in the outlines) and its container rule (28–29 Nov 2026: changing the background colour is not a container), consolidated.

**Configuration:** cards via `.k-card` in `.k-card-grid`, accent via `.k-card--accent-1|2|3` (outline colour only); panels via `.k-panel`, lower emphasis via `.k-panel--muted`. Copy is edited per site via `data-edit-key`.

**States:** default · muted panel · link hover/focus (from buttons-links). Cards are not themselves links — the whole-card-link pattern is not used.

**Accessibility duties:** panel labelled by its heading (`aria-labelledby`); heading levels never skip; accent is decoration, never the only signal. WCAG 2.2: 1.4.1, 1.3.1, 2.4.6.

**Do not:** invent capability claims for a card; make an entire card clickable; use a tint with no border as a container; nest panels more than one level deep; **put a coloured accent bar on any edge of a card or panel** — per-programme colour lives in the outline and in heading/link text only (Nicholas's ruling, 3 December 2026, matching his Public look-E ruling: plain panels, colour in the outlines).
