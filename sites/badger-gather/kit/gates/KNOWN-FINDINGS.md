# Known gate findings — accepted, with reasons

A finding recorded here is a decision, not an oversight. Anything not listed here is a live work item.

| Finding | Where | Why accepted |
|---|---|---|
| "3px is off the 8px spacing scale" | token-discipline, every component | 3px is the kit's focus-outline width (`outline: 3px solid var(--color-focus)`), a deliberate accessibility constant, not spacing. The checker's scale rule cannot tell an outline from a margin; the finding is noise and is expected on every run. |
| Primitive values inside `tokens/tokens.css` itself (radii 4px, pill 999px, shadow offsets) | token-discipline | Layer 1 is where raw values live by design; the checker flags them because it scans the file it was told to scan. |
| Gallery pages carry component markup without `data-edit-key` on every element | editability (when run against the gallery) | The gallery is a fixture, not a site; editability applies to sites at Tier 1+. |
| "14px is off the 8px spacing scale" in `components/header-nav/component.css` | token-discipline | 14px is Connect's liquid-glass blur radius (`backdrop-filter: blur(14px)`), a product-evidenced effect value, not spacing (CHARACTER.md §2). |
| Product radii in `tokens/themes/spill.css` (18px cards, 24px panels, 12px inputs) | token-discipline | A theme file carries its product's real geometry by design (CHARACTER.md R9); SPILL's radii are not on the family 8px scale and must not be rounded to it. |
