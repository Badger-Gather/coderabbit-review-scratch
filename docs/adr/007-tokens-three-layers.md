# ADR-007 — Design tokens in three layers, one file

**Date:** 3 December 2026 · **Status:** Accepted

## Decision
One `tokens/tokens.css`: primitives (named by what they are) → semantics (what components consume) → theme (per-site files re-pointing the semantic layer only). Light is the default theme on every site; dark exists only as an explicit visitor choice. A value that fits no token category is a design discussion, not a new token. Changing a theme file must be sufficient to re-brand a template — that is the test of the layering, exercised by the builder proof site.

## Consequences
Components never reference primitives (checked). Sites keep distinct identities on shared foundations — the kit standardises quality, not appearance.
