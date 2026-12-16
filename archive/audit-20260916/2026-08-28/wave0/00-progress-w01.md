# Wave 0.1 — progress

## Interpretation

I am closing the independent review of the Wave-0 branch: the review's five P1s and four P2 code
items, plus the record item, as ten more commits on `wave0-20260828` on top of `2333fd1` — each one
reproduced the way the review's skeptics reproduced it, fixed in both the server half and the Mock
half, proved by a check that fails on `2333fd1`, mutation-tested, and committed alone. Wave 0's nine
commits are not amended, rebased or reverted. Nothing is pushed.

## STATE

- item: **all ten done**
- head: aeccb91
- last-update: 2026-08-29 20:20 CDT
- next: nothing. `REPORT-W01.md` beside this file is the handover.

### Resumed 17:05 CDT, after the run was stopped a second time, part-way through W01-7

W01-6 had committed (`15df517`) but this file had not been updated to say so — corrected below.
The working tree carried W01-7 whole: `check.mjs`'s verdict line, `p2_registry`'s import rewiring,
and the two corrected comments in `fields.mjs` and `p16_csvformula.mjs`.

**I finished it rather than restoring and redoing it**, on the same reasoning as W01-4: every proof
the item turns on was already on disk and re-deriving it from identical code would produce identical
logs. `logs/w01-7-repro-1530.txt` is the reproduction (`node ops/p2_registry.mjs` exits 1, dies at
its seventh case with ERR_MODULE_NOT_FOUND, prints no `FAIL`); `logs/w01-7-fixed-1542.txt` is the
fix (exit 0, 18 passed); `logs/w01-7-crashprobe-1556.txt` is the acceptance's scratch crashing check
run under `check.mjs`'s own lifted verdict line; `logs/w01-7-mutation-1600.txt` is the mutation
(dropping `r.ok &&` reddens exactly the one case that names it). Re-run from scratch on resuming:
`p2_registry` (18/0, exit 0) and the crash probe (7/0).

**Why the earlier attempts at the full check died, since it is worth writing down.** Three
`npm run check` runs in a row failed with "the local rig did not start". It was not this item and
not the 60-second deadline: `logs/w01-rigtime-1650.txt` times one rig start at **1.8 s**. The cause
was mine — I had left a `npm run check` running in the background and started a second one, and both
bind port 8899, so the second could never come up. One run at a time from here.

### Resumed 14:05 CDT, after the run was stopped part-way through W01-4

The stop landed between W01-4's last mutation-restore and its commit. The working tree carried the
whole item — `csvUncell`/`readCsvCell` in `csv.mjs`, the six server readers, `evfile.mjs`'s `tidy`,
the four Mock readers, `p13` through the real quoter, `p16` §3c, and the suite section — in its
**restored** (un-mutated) state, and the item's reproduction and mutation logs were already on disk.

**I finished it rather than restoring and redoing it.** The reason is that the evidence the item
turns on was already recorded and is not improved by being re-made: `logs/w01-4-repro-1250.txt` is
the reproduction (`@katiebell` → `'@katiebell`, `=1+2` → `'=1+2`, `- none -` → `'- none -`, 8 red)
and `logs/w01-4-mutation-1348.txt` is the mutation (the strip made a pass-through, which is exactly
`2333fd1`'s behaviour at every server door — 7 suite cases, `p16` and `p13` all redden). Both were
produced by the same tree that is now committed. Re-doing the item would have re-derived identical
logs from identical code. What I did re-run from scratch before committing, because those were the
runs the stop interrupted: `p16` (51/0), the suite on the rig (99/0, `logs/w01-4-fixed-1410.txt`),
and the full `npm run check` (`everything passed`, `logs/w01-4-check-1414.txt`).

One defect found on re-reading the diff and fixed before the commit: a comment I had added above
`tidyM` in `app.js` had a six-character escape sequence sitting in the prose where a dash belonged,
rather than the dash itself. The same slip had already been caught and fixed in `evfile.mjs` during
the original pass; the committed diff now carries none.

## Environment

```
git rev-parse HEAD (at start)   2333fd116147ef4e66a8d25116861c997eb36b88
git branch --show-current       wave0-20260828
git worktree list
  /Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23  983b927 [loading-states-20260819]
  /Users/nicholassinn/bsi-wave0/2026-08-28/tree                                                2333fd1 [wave0-20260828]
node --version                  v24.18.0
date (at start)                 Sat Aug 29 09:58:32 CDT 2026
git status --porcelain (start)  ?? docs/audit/   ?? node_modules
```

## Baseline

fold → `npm run build` → `npm run check`: **`everything passed — this is worth a deploy`**
(`logs/w01-check-baseline-1002.txt`). Every source check, gate, and all fifteen backend suites green,
including Wave 0's own `suite_safety` at 57 passed / 0 failed. Nothing in the baseline was fixed.

## Queue

| item | review id | what | status |
|---|---|---|---|
| W01-1 | P1-5 | a requirement can be given any name and still be removed | **done** — `4f4c7a0` |
| W01-2 | P1-1 | the roster import cannot hand a director's password to another director | **done** — `c7176f8` |
| W01-3 | P1-2 / §3 W0-7 | every download that leaves the site escapes a formula | **done** — `df8cbd4`, 7 quoters → 2 |
| W01-4 | P1-3 | what was exported comes back as it was | **done** — `8caa2a3` |
| W01-5 | P1-4 | a style saved before 28 August can be changed again | **done** — `6da42ba` |
| W01-6 | §3 W0-2 | a card link is exactly what the server allows | **done** — `15df517` |
| W01-7 | §3 W0-2 / RIG-DEAD-2 | a check that crashes is a failed check | **done** — `cfe6869`, p2_registry 18/0 |
| W01-8 | §3 W0-8 | the picture rule and the policy agree | **done** — `d1a0a61`, rig 0 with both origins observed |
| W01-9 | §3 W0-1 | only a super admin decides who the Response Coordinator is | **done** — `552052f` |
| W01-10 | §4 / record | the report says what was done, with the hash | **done** — `aeccb91` |

Parked: none. All ten are committed.

## Verdicts

- baseline, before anything was touched: `everything passed` (`logs/w01-check-baseline-1002.txt`)
- final, all ten landed: `everything passed` (`logs/w01-10-check-2005.txt`)
- `gates/parity.mjs`: clean at every commit
- `ops/suite_safety.mjs`: 57 cases at `2333fd1`, **123** now
- `ops/p2_registry.mjs`: dead at `2333fd1` (exit 1, no FAIL printed), **18 passed** now

## Could not run

- `git remote -v` — denied by the permission allowlist (`remote` is a denied subcommand). The
  push fence is evidenced by the launcher's own probe rather than by me testing it. Not worked
  around.
- `git restore` / `git checkout` of a working file — denied. Where a mutation had to be undone I
  put the line back by hand and re-ran the check to prove the tree was clean again.
- Three `npm run check` runs died with "the local rig did not start" before I understood why. It
  was not the 60-second deadline (`logs/w01-rigtime-1650.txt` times a rig start at 1.8 s) and not
  any item — I had two `npm run check` runs going at once and both bind port 8899. One at a time
  after that, and every item's final check is a clean single run.
