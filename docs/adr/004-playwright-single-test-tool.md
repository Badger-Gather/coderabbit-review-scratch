# ADR-004 — Playwright is the one test tool

**Date:** 3 December 2026 · **Status:** Accepted

## Decision
Playwright (dev-only) covers functional journeys, visual baselines (`toHaveScreenshot`), aria snapshots, and axe accessibility scans (`@axe-core/playwright`) for the kit. Baselines are generated in one pinned environment (the kit's own CI/local machine image) and are **never auto-approved**: a baseline changes only in a commit naming the visual change it accepts. Axe is a floor, not proof — the manual accessibility layer in WORKFLOWS #9 stands.

## Consequences
One harness to learn and maintain. Proof is sized to the change: component suites for component work, the full set on assembled releases.
