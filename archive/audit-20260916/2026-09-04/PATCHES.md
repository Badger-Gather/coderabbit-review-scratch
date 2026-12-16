# What landed on 5 September 2026, and how

The patch files this evening produced are **deliberately untracked** — they were a delivery
mechanism between a Cowork session and this laptop, not repository content, and every one of them
is spent. This file is the durable record; it names commits, which survive, rather than filenames,
which do not.

| Change | Landed as | Proof it works |
|---|---|---|
| The round-trip gate opens a contact disclosure before reading it, on the write and on the read-back | `0c34d60` | `gates/roundtrip.mjs` returns PASS on `editing a contact row`, 8/12 flows, 4 findings — identical to the revision before the pane went lazy |
| `e.spill = normaliseSpill(…)` moves below `e.team = deriveTeam({…})` in `netlify/actions/events.mjs` | `1ebeaa7` | `ops/suite_taxonomy.mjs` 10 passed / 1 failed becomes 11 / 0 |
| Two contrast fixes, the `components.css` stray `}`, both leaked `.st-calibration` lines, and 15 dead `.ev-adm` lines | this commit | contrast 0 below AA on `#/module/changelog` and `#/admin/training`; live CSSOM 4,392 → 4,377 with nothing added; `gates/cal_editable.mjs` reports `CAUGHT a meaning-carrying colour literal is added to the stylesheet` |

## The two rules this evening paid for

**Retire a patch file in the same step that applies it.** `git apply --check` answers "does this
apply", never "should this apply", so a spent patch and a pending one are the same object to every
tool and to every reader who was not there. One re-cut patch here overlapped hunks already in the
index and would have double-applied; it was caught by a person reading, not by a check.

**Name a patch after the tree state it was cut against, not the intent.** A file called
`fix-calibration-and-dead-evadm.patch` contained no calibration hunk, because by the time it was cut
that change had already landed. The intent was true when the name was chosen and false by the time
anyone read it.

## Staging

**Stage by name, never by directory.** `git add -- docs/audit/2026-09-04/` swept 194 files from
another workstream — two patch series, a penetration-test write-up and unrelated measurement
reports — into a commit about a version number's colour. It was reset before it reached the remote.
A directory add is `git add -A` in a smaller costume.
