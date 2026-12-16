# Starter-kit fixtures, 16 September 2026

One file: `epn-fork-fixture.json`, the throwaway config used to verify
`starter-kit/scripts/fork.mjs` end to end on 16 September 2026. The fork it produced built,
published 96 files and passed `gates/drift.mjs` with zero P0.

Its contents were promoted to `starter-kit/org.config.example.json`, which is the live copy.
This one is kept because the verification numbers in `starter-kit/docs/TRANSFER-MAP.md` were
measured against it, and a measurement whose input is gone cannot be re-run.

Nothing reads it.
