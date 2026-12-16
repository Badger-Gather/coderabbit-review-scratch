# Which observation log is this?

**This is `INT-`, the live log.** `log.md` here is the only `skill-observations/log.md` under
`Badger Supports (2)` that takes new entries. Append to it; cite from it as `INT-<n>`.

## Every observation log under `Badger Supports (2)`, measured 6 Sep 2026

| prefix | entries | numbers | path from `Badger Supports (2)/` | status |
|---|---:|---|---|---|
| `INT-` | 261 | 1–261 | `BSS Intranet Transfer v23/skill-observations/log.md` | **live — append here** |
| `ADM-` | 178 | 1–177, 153 twice | `Admin/skill-observations/log.md` | closed 26 Aug 2026; still the file of record for `ADM-` citations |
| — | 225 | 1–225 | `BSS Intranet Transfer v23 copy 4/skill-observations/log.md` | snapshot of `INT-`, 28 Aug |
| — | 201 | 1–201 | `BSS Intranet Transfer v23 copy 3/skill-observations/log.md` | snapshot of `INT-`, 26 Aug |
| — | 194 | 1–194 | `BSS Intranet Transfer v23 copy 2/skill-observations/log.md` | snapshot of `INT-`, 25 Aug |
| — | 190 | 1–190 | `BSS Intranet Transfer v23 copy/skill-observations/log.md` | snapshot of `INT-`, 25 Aug |
| — | 31 | 1–31 | `Admin/_rp-main/…` and `Admin/_rp-base/…` | snapshots of `INT-`, 19 Aug; stale worktrees |

Every snapshot is a strict prefix of the live log: same numbers, same titles, nothing in any of them
that the live log lacks. **Do not append to a snapshot.** If one is ever found holding an entry the
live log lacks, that is a fork: the entry is restored into the live log under a new number, never
merged by renumbering.

A glob for `**/skill-observations/log.md` run from `Badger Supports (2)` matches all eight files; run
from inside this repository it matches this one.

## Why a prefix

`INT-` and `ADM-` were numbered independently from 1 and share no titles, so "Observation 143" is a
different finding in each. A citation is `INT-143` or `ADM-143`, or the number with its title. The
`### Observation N:` headings inside the files are unchanged — the capture steps in `skill-loop` grep
that exact form — and neither file is ever renumbered, because every reference already written would
break.

## Also in this folder

- `skill-usage.tsv` — one line per session: the date and the skills that fired. Written by `skill-loop`.
