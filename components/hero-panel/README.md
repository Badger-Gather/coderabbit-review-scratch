# hero-panel

**Purpose:** the page opening — the page's single `h1`, a short factual lede, and up to two actions. An optional unboxed kicker line (`.k-hero__kicker`) may precede the heading only when it carries real information (a date, a status, a jurisdiction); the pill-shaped eyebrow label is an anti-pattern (docs/ANTI-PATTERNS.md AP-01) and is not offered.

**Source:** consolidated from the products' page openings; text-led by design (the rejected text-wall directions are the counter-example — the hero carries a heading and two sentences, not the page's whole content).

**Configuration:** `.k-hero--accent` for a tinted opening band. Actions use buttons-links only.

**States:** default · accent variant. No interactive states of its own.

**Accessibility duties:** exactly one `h1` per page; heading order starts here; lede is body text (never below `--text-300`). WCAG 2.2: 1.3.1, 2.4.6.

**Do not:** put body copy, lists, or a comparison table in the hero; use an image as a background under hero text.
