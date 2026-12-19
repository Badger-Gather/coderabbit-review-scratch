# ADR-001 — A separate, versioned kit repository, consumed by vendoring at pinned versions

**Date:** 3 December 2026 · **Status:** Accepted (owner approval, Stage 2 gate)

## Context
Connect, Public, and SPILL each rebuilt the same capabilities independently; the copies drifted (audit Stream B). The estate needed shared infrastructure without coupling three independent publish paths.

## Decision
One internal repository, `badger-gather-kit`, versioned with tags. Sites consume it by **vendoring**: `builder/sync.mjs` copies the files a site selects into the site's own repo, with a checksummed `KIT-VERSION` record. A site must build and run with the kit repository deleted. Locally modified vendored files are reported, never silently overwritten.

## Alternatives considered
- **Monorepo** — rejected: migration risk and deploy blast radius across three independent publish paths.
- **Copy-per-site without versions** — rejected: unversioned copying is the failure mode being fixed.
- **Docs only** — rejected: prose standards without shared implementation decay (the consistent finding of the harness-engineering research).

## Consequences
Improvements propagate through an explicit, testable mechanism (a sync the site owner runs deliberately). The kit can be revised without touching a production site. Cost: vendored copies can drift locally — mitigated by the checksum record and the divergence note in each site's own docs.
