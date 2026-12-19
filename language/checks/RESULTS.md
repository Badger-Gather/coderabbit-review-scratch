# Language check results — v1 runs, 3 December 2026

Runner: `node language/checks/run-language-gates.mjs <target>`. Two targets: the kit itself and the choir scaffold (`sites/lakeshore-choir/`). Recorded as run — skips, noise, and defects in the checks themselves included.

## Vale — SKIPPED on both runs

The Vale binary is **not installed on this machine**, so the prose lint did not execute. The configuration and the 10-rule BadgerGather house style ship in `vale/` untested against a live Vale binary. The runner reports the skip in its output; it is recorded here rather than hidden. Installing Vale (free, offline) and running the style once is an open follow-up — expect first-run noise, in particular from the Exclamation and NonClinical rules firing on this system's own quoted counter-examples and avoid-lists, which the warning-budget rule in the checks README exists to resolve.

## Run 1 — the kit itself (exit 0)

| Check | Result |
|---|---|
| undefined-variables | **No findings.** All 28 patterns internally consistent. Pass 2 examined 0 variable uses (the kit's own `.html`/`.json` files are build machinery, generated gallery, or fixtures — out of scope by design). |
| hardcoded-text | Not applicable — the kit has no Tier 1 content source. |
| product-names | **1 genuine finding:** `docs/CATALOG.md:16` calls Connect by its former name, "BSS Intranet". Pre-existing kit documentation, outside this change's file scope — recorded here as a kit backlog fix, not excepted. |
| doc-references | **6 candidates, all human-verified legitimate:** five are Apps Script project names in the fleet catalog ("Badger SPILL Backup" ×3, "Intranet Auto Email", "Intranet Newsletter Import") and one is a catalog table header ("Owner account"). None names an interface control. This is the check working as designed — candidates, not verdicts. No exceptions recorded at v1; the kit's `exceptions.json` is seeded empty on purpose. |
| locked-files (hard) | **Pass.** The one locked record agrees with its manifest entry. |

## Run 2 — the choir scaffold (exit 0)

| Check | Result |
|---|---|
| undefined-variables | No findings. The generated pages carry no unresolved `{{variables}}`. |
| hardcoded-text | **29 findings, all genuine.** Grouped: page titles (6, one per page), the footer legal trio — "Terms of Service", "Privacy Policy", "Legal centre" — on all six pages (18), the 404 heading and body (2), two form labels (2), one button, "Get in touch" (1). Every one is builder-template chrome or template-owned text that does not resolve through the site's content source. That is precisely the gap the **builder language inputs** follow-up closes (the builder resolving chrome text through patterns and the content source); the findings are recorded, not excepted away. |
| product-names | No findings (40 files). |
| doc-references | No findings — the scaffold has no `docs/` folder. |
| locked-files (hard) | Pass with note — the scaffold declares no Class L files (no manifest), so there is nothing to enforce. |

## British spellings in the scaffold — caught indirectly, not by their proper check

The choir carries en-GB spellings: "organisation" in `content/content.json` (the about lede — inside the content source, so hardcoded-text correctly does not flag it), and "Legal centre" plus the form label "Organisation" in the templates (surfaced inside the hardcoded-text findings above). The dedicated catcher is the Vale `BritishSpelling` rule (DEC-L6), which could not run — see the Vale skip. Until Vale runs, these stand as recorded findings against the scaffold's demo content.

## Defects the first runs found in the checks and patterns — all fixed in this change

1. **Nine pattern defects (real):** the first undefined-variables run caught nine variables used but not declared across seven patterns (composed lines such as `billing_line`, the conditional `condition`, the balance variant's `amount_outstanding`, SPILL's quoted-example variables). All seven patterns now declare them properly.
2. **Duplicate scanning:** pass 1 scanned the pattern library twice when the target was the kit itself (the kit's patterns dir and the target's are the same directory). Fixed by resolving and deduplicating the directory list.
3. **Pass 2 scope:** the first run flagged the builder templates' substitution variables (150 uses) — those belong to the builder's schema-validated system, not to content patterns. Pass 2 now scopes to site pages and content sources and documents why.
4. **Locked-files manifest scoping:** the first choir run hard-failed because the check fell back to the *kit's* manifest and looked for the kit's locked file inside the choir. Fixed: a manifest belongs to its target; the kit's manifest applies only when the target is the kit.

## Mechanism tests (scratch fixtures in /tmp, not shipped)

- **Exceptions:** a live exception suppresses its finding; an expired exception suppresses nothing and the finding returns. Verified both ways against `check-product-names`.
- **Locked-files hard gate:** a manifest/marker version mismatch exits 1 with the fix named; agreement exits 0. Verified both ways.

## Not done / not claimed

- Vale has never executed; the house style is unverified against the real binary.
- The gallery content section and the builder language inputs are follow-up integrations (GOVERNANCE.md §8), not part of this change.
- No production site (Connect, Public, SPILL) was touched, scanned, or reworded by this work.

---

# Language check results — v2 runs, 9 December 2026

The fix the 9 December 2026 pattern investigation named (step 5): Vale installed, the suite wired into the standard gate run, and a helper-text test added to the copy gate. Branch `kit-language-gates-2026-12-09`; handoff `~/workspace/KIT-LANGUAGE-GATES-HANDOFF-2026-12-09.md`.

## Vale — RUNS

Vale 3.9.5 (official release tarball, github.com/errata-ai/vale) is installed at `~/.local/bin/vale` on this machine. The runner resolves the binary in order — `$VALE_BIN`, `vale/bin/vale` beside the config, `~/.local/bin/vale`, then PATH — and prints the resolved path and version on every run. With no working binary anywhere, it prints a banner stating the lint **did not run** (verified by hiding the binary and re-running: banner shown, binary restored). The 3–9 December silent-skip era is over; the v1 prediction of first-run noise was correct (see the kit run below).

`gates/run-gates.mjs` now invokes this runner as its final section, so the standard gate run executes the suite; its locked-files hard gate reports there in full and the handover enforces it, as with every hard gate.

## Run 3 — the kit itself (exit 0)

| Check | Result |
|---|---|
| Vale | **Ran** (3.9.5) — 905 warnings, 0 errors, 653 files. First live run against the kit's own tree: the volume is the system's own quoted counter-examples, avoid-lists, and decision records, exactly the noise v1 forecast. Triage of the kit tree's Vale output is a follow-up work item, not a defect in the lint running. |
| undefined-variables | **22 findings** (the pattern library grew on this line since v1; recorded, not excepted). |
| hardcoded-text | Not applicable — the kit has no Tier 1 content source. |
| product-names | **7 findings** (v1: 1 — the catalog grew; recorded, not excepted). |
| doc-references | **16 candidates** for human verification, as designed. |
| locked-files (hard) | **Pass.** The one locked record agrees with its manifest entry. |

## Run 4 — the choir scaffold (exit 0)

| Check | Result |
|---|---|
| Vale | **Ran** (3.9.5) — 66 warnings, 0 errors, 59 files, including `BritishSpelling` firing on the scaffold's en-GB spellings ("organisation", "Legal centre") — the gap v1 recorded as "caught indirectly, not by their proper check" is closed: the proper check now catches them. |
| undefined-variables | No findings. |
| hardcoded-text | **22 findings** (v1: 29 — the scaffold changed on this line; all builder-template chrome, the same class as v1). |
| product-names / doc-references / volunteer-links | No findings. |
| locked-files (hard) | Pass with note — the scaffold declares no Class L files. |

## Copy gate — helper-text report, first runs

`gates/check-copy.mjs` report (c), seeded from `sites/badger-gather/HELPER-TEXT-CUT.md` via `gates/helper-text-seed.json` (the record's kept-on-purpose lines are the allowlist; a site may add kept keys in `helper-text-allowlist.json`).

- **Mechanism proof (scratch fixtures in /tmp, not shipped):** a seeded page carrying one instance of each cut class was flagged 7 times, by key — page-pointer (arrow and "below"), structure narration, interface explanation, control narration, reassurance — plus the structural heading-restating test; an allowlisted key's "below" sentence and a demonstration-disclosure sentence were not flagged; a clean page reported no findings.
- **Badger Gather (15 pages):** 1,168 keyed texts scanned, 11 allowlisted as kept-on-purpose, **48 candidates**: 44 control-narration, 3 heading-restating, 1 page-pointer. The 44 are mostly a handful of shared pop-up keys repeated on every page ("Check the invoice number and the billing email…", "Check your answers, then send.") — the same imperative class the 4 December cut removed from the register review screen, never cut from the pop-ups. Whether error-remedy lines are kept as load-bearing (the cut record kept the 404's error copy) is a ruling for Nicholas, recorded here rather than pre-decided by tuning the pattern to hide them.

## Not done / not claimed

- The kit tree's 905 Vale warnings are untriaged; the warning-budget rule in this folder's README governs what happens next (a rule that fires constantly on good text is fixed or removed — by a recorded change, not by silence).
- No production site (Connect, Public, SPILL) was touched, scanned, or reworded by this work; the vendored kit copies under `sites/*/kit/` are unchanged and take this up at their next kit sync.
