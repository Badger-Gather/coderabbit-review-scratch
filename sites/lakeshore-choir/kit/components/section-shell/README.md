# section-shell

**Purpose:** the page-level containers a composed page is built from — the contained panel (`.k-section`, in programme-panels), the open section on the paper (`.k-section--open`), and the full-bleed band (`.k-band`). Composition chooses among the three deliberately; a page of nothing but panels is a stack of boxes, and a page of nothing but open sections has no focal point.

**Source:** Public's page structure — bordered programme panels over a paper ground, with the brand-red header/footer running edge to edge as bands; Connect's dot-grid paper carrying white surfaces. Generalised in refinement Pass 2; the contained-vs-open rule is written in `docs/COMPOSITION.md`.

**Configuration:** `.k-band--accent-1|2|3` tints a band with a programme pair; `.k-band--deep` uses the footer colours for a closing band. `.k-flow` / `.k-flow--tight` set the vertical rhythm between sibling sections.

**States:** default · tinted band · deep band · open.

**Accessibility duties:** a band is a visual register change only — heading order and landmarks are unaffected; tinted bands must keep text on the deep shade of the pair (WCAG 2.2: 1.4.3). Bands never carry the page's only copy of information (1.4.1).

**Content:** section headings follow the language system's heading standard (`language/STYLE-GUIDE.md`): the heading states the section's job; no eyebrow is required, and most sections should not have one.

**Do not:** use a band as a container substitute for content that needs a boundary (forms, tools); stack two bands; put a panel inside a band inside a panel.
