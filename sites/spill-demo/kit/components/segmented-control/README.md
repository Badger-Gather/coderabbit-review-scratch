# segmented-control

**Purpose:** switch between a small set of related panels in place (stage views, List/Month, plan variants).

**Source:** SPILL portal stage tabs and Connect's segmented controls, consolidated to the full ARIA tabs pattern.

**Configuration:** markup only — one `role="tablist"`, tabs wired to panels by `aria-controls`. Three to five tabs; beyond that, use navigation, not tabs.

**States:** selected · unselected · hover · `:focus-visible` · panel hidden/shown.

**Accessibility duties:** arrow-key/Home/End movement, roving tabindex, panels labelled by their tab. WCAG 2.2: 2.1.1, 4.1.3 (pattern per ARIA Authoring Practices).

**Do not:** use tabs for sequential steps (that is wizard-shell); put a form that must be submitted as a whole across tab panels.
