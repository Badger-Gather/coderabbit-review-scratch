# ADR-008 — Design precedes implementation; the kit is extended after selection

**Date:** 3 December 2026 · **Status:** Accepted

## Decision
Visual design work in this kit follows the staged method in
`docs/DESIGN-PROCESS.md`: brief → strategy & identity → style tiles
→ free-form composition studies → design-quality gate → high-fidelity
refinement → implementation → kit extraction. Design exploration is
conducted away from the component inventory (AGENTS.md rule 2 applies
to implementation only), weak studies are discarded by the designer
with reasons recorded, and the design-quality gate (DESIGN-PROCESS.md
§2.2) must pass before implementation begins. The kit is extended
*after* a design is selected, to serve it — never consulted *before*
composition as the boundary of what can be designed. Kit themes are
worked examples of particular sites' identities, not defaults for
new sites.

## Consequences
Nicholas's design approvals move upstream to identity and selected
composition, where changes are cheap; implementation is then checked
for conformance to the approved design. The root-cause assessment
(DESIGN-PROCESS.md part 1) is the standing evidence: four passes that
ran build → assemble → correct produced rejected work with all
technical gates green, while self-assessment graded against the
previous version reported 30 → 55 → 75–80% over the same period.
