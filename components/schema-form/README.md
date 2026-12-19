# schema-form

**Purpose:** one labelled control with its hint and error, plus the form-level error summary — the only form pattern on kit sites.

**Source:** Public's schema-driven forms (definition in config, errors tied to fields and announced); the error-carries-its-fix house rule (25 Nov 2026).

**Configuration:** `data-invalid="true"` on `.k-field` marks the error state; error text is referenced by `aria-describedby` together with the hint. Optional fields say "(optional)" in the label — never rely on a required marker alone. Hints exist only where a person cannot act correctly without one (helper-text rule: less is more).

**States:** default · focus · invalid (border + text message) · summary shown/hidden.

**Accessibility duties:** every control has a visible `<label>`; errors announced via the `role="alert"` summary and tied by `aria-describedby`; `aria-invalid` set only when invalid; redundant entry avoided (WCAG 2.2 §3.3.7 — never ask twice for the same fact in one flow). WCAG 2.2: 3.3.1, 3.3.3, 1.3.1, 4.1.3.

**Do not:** use placeholder text as a label; validate on every keystroke; clear the user's entries when an error is shown; gate a save on an optional placeholder being present (placeholders are information, never gates).
