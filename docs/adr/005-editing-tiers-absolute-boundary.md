# ADR-005 — Editing in three tiers, with an absolute security boundary

**Date:** 3 December 2026 · **Status:** Accepted

## Decision
Editing is tiered (0 config · 1 central content source · 2 in-browser edit layer), chosen per site at initialisation (`editing/README.md`). The kit ships the Tier 2 contract and front-end engine, never a backend. **No editing path — interface, content, or config — can change security controls, permission rules, payment logic, invoice numbering, contractual approval states, or secrets.** Edit keys are machine-checked for uniqueness and coverage, replacing the products' hand-typed keys.

## Consequences
Sites get editing from the start instead of as an afterthought; the boundary is architectural, not a reminder. Tier 2 remains real work per site (its own backend) — stated plainly in the builder output, never hidden.
