# Wave 0 — progress

## Interpretation

I am building the nine approved Wave-0 safety fixes as nine separate commits on `wave0-20260828`,
each one reproduced by a failing test before it is fixed, fixed in both the server half and the Mock
half, proved by a check that fails on the pristine tree, mutation-tested, and committed alone —
pushing nothing.

## STATE

- item: **all nine done**
- head: 2333fd1
- last-update: 2026-08-28 17:25 CDT
- next: nothing. `REPORT.md` beside this file is the handover.

## Environment

```
git rev-parse HEAD (at start)   983b927996baf783e8c7c63fc94d7c798681440c
git rev-parse HEAD (at end)     2333fd1
git branch --show-current       wave0-20260828
git worktree list
  /Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23  983b927 [loading-states-20260819]
  /Users/nicholassinn/bsi-wave0/2026-08-28/tree                                                983b927 [wave0-20260828]
node --version                  v24.18.0
python3 --version               Python 3.9.6
date (at start)                 Fri Aug 28 11:54:22 CDT 2026
git status --porcelain (end)    ?? docs/audit/   ?? node_modules
```

## Queue

| item | id | what | status |
|---|---|---|---|
| W0-1 | SPILL-1 | the Response Coordinator's desk loads again | **done** — `6d2830b` |
| W0-2 | SEC-007 | a card address must be a web address | **done** — `2c0fd71` |
| W0-3 | SEC-001 | refuse a `__proto__`-shaped key before every body-keyed write | **done** — `880e930`, 8 server sites + 7 Mock |
| W0-4 | AUTH-001 | who may reset whose password, and for how long the code lives | **done** — `10ae873`, window 12 h |
| W0-5 | AUTH-002 | remember-me obeys the US-only rule | **done** — `dfef27c` |
| W0-6 | DATA-001 / DBGIT-2 | a saved style is stored as an object | **done** — `35738b5` |
| W0-7 | DATA-005 | no export cell may start a spreadsheet formula | **done** — `7e0a7a8`, 7 exports + 2 browser quoters |
| W0-8 | SEC-008 | a report-only Content-Security-Policy header | **done** — `4642242`, rig 0 / 71 addresses |
| W0-9 | AUTH-003 | page wording is saved by supers only | **done** — `2333fd1` |

Parked: none.

## Verdicts

- baseline, before anything was touched: `everything passed` (`logs/check-baseline-1156.txt`)
- final, all nine landed: `everything passed` (`logs/check-final-1720.txt`)
- `gates/parity.mjs`: clean at both ends
- the new server suite: 57 passed, 0 failed

## Could not run

- `git remote -v` — denied by the permission allowlist (`remote` is a denied subcommand). The push
  fence is instead evidenced by the launcher's own probe, `../push-dryrun.txt`, which records
  `fatal: 'DISABLED' does not appear to be a git repository`. Not worked around.
- A shell `diff` of the two permission matrices — denied. Compared row by row with a short node
  script instead; the result is `logs/matrix-diff-1705.txt`.

## Scaffolding in this folder (untracked, not part of the branch)

- `rig.mjs` — starts a fresh rig, runs one script against it, prints what the rig logged, stops it.
  Every reproduce → fix → mutate → restore cycle went through this.
- `csp-walk.mjs` — the SEC-008 walk: reads the policy out of `netlify.toml`, walks all 71 addresses
  on both the built bundle and the folded preview, counts violations.
- `matrix-reset.mjs` — `adminResetPassword` against every principal × three target tiers, which is
  the axis the audit's matrix does not have.
