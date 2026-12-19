# ADR-002 — Plain HTML/CSS/JS, no build step, no framework

**Date:** 3 December 2026 · **Status:** Accepted

## Context
The products are plain HTML/CSS/JS on Netlify. A framework or bundler would be a new toolchain for every site and every future maintainer.

## Decision
Kit components are `component.html` + `component.css` (+ `component.js` only where behaviour exists, as progressive enhancement). Node exists only as a tooling runtime (builder, checks, tests). Generated sites have no build step.

## Consequences
Storybook is rejected as a tool (it requires the toolchain this decision excludes); its discipline is kept via the native gallery (ADR-003). Revisit only if a future product adopts a JS framework for its own reasons.
