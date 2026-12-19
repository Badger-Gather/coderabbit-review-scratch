# ADR-006 — Gates report; they never block

**Date:** 3 December 2026 · **Status:** Accepted (standing owner rule, 28–30 Nov 2026, applied to the kit)

## Decision
Every kit check exits 0 and prints its findings in full. Findings are work items for the handover. Three gates are hard, and they are human-enforced at handover: editability of shipped content (#4), security evaluation (#8), and the owner's visual approval (#14).

## Consequences
Checks are run early and often because they never punish the runner; a failing informational check is listed for fixing rather than hidden. The failure mode this avoids: gates so punitive that people stop running them — the products' history (LESSONS L-12).
