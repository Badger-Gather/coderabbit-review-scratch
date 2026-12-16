# H-04 — secret custody, the week's action

**Finding:** the external review, 4 September 2026 — "Sensitive material is duplicated in ambiguous
local retention areas." Confirmed by reproduction. **No credential value was opened, copied or
recorded at any point, by the reviewer or in this note.**

## Superseded by measurement — there are five copies, not two (5 September 2026)

`find ~ /Volumes -name ".db.env"` returned **five** files across three trees, and a hash comparison
made them **one credential, not several**: all five are 152 bytes with the same digest
(`60a417b24bcd`).

| Path, under `~/Documents/Claude/Projects/Badger Supports (2)/` | |
|---|---|
| `BSS Intranet Transfer v23/.db.env` | the working tree — the copy every session sources |
| `BSS Intranet Transfer v23/_to_delete/.db.env` | stale, in a folder named for removal |
| `BSS Intranet Transfer v23 copy 4/.db.env` | a real clone of the private repo, HEAD `983b927` |
| `BSS Intranet Transfer v23 copy 4/_to_delete/.db.env` | stale, inside that clone |
| `BSS Intranet Transfer v23 copy 5/_to_delete/.db.env` | `copy 5` is not a repository at all |

**The irreversible risk is clear: the credential has never been in git, in any tree, on any branch.**
`git ls-files` returns nothing for it in either repository, and a full history scan
(`git log --all --pretty=format: --name-only`) never names it. Both repositories point at
`github.com/nicholas-badgersupports/bss-intranet`, so a committed copy would have reached GitHub;
none did.

**Nothing was found outside the Projects folder** — no hit in `/Volumes`, no backup, no sync path.
*One thing this session could not settle: whether `~/Documents` is covered by iCloud's Desktop &
Documents sync. The bridge sees the folder through a mount that masks it. If that setting is on,
all five copies are in Apple's cloud and rotation moves from optional to owed.*

**What this changes:** the review's finding was two copies in ambiguous retention areas. It is five,
all live, two of them in `_to_delete` folders and one in a clone parked three weeks behind. The
duplication is worse than reported and the exposure is narrower — the containment held everywhere it
was tested.

## What the review found, measured before the search widened

| | |
|---|---|
| `.db.env` at the package root | exists · mode `600` · untracked · ignored by `.gitignore:138` (`/.db.env`) |
| `_to_delete/.db.env` | exists · mode `600` · untracked · ignored by `.gitignore:31` (`_to_delete/`) |
| Tracked by git | **neither** — `git ls-files` returns nothing for either path |
| Any other file naming `NETLIFY_DATABASE_URL` | none outside those two |

**The containment is sound and the duplication is the whole finding.** Both copies are outside git,
both are owner-read-only, and nothing else in the tree names the variable. What is not sound is that
a production database credential exists twice, one of them in a folder named `_to_delete`, with no
record of when the second copy was made or why it survived.

## What the credential is

`.db.env` holds `NETLIFY_DATABASE_URL` for the production Neon database. Netlify sets that
connection for the deployed function itself; this file is a **local convenience copy** so read-only
queries can be run from the laptop without the Netlify UI. It is not required for the site to run,
and deleting both copies would not affect a single member.

## The four steps, in order

1. **Confirm the two files are the only copies, including outside this repository.** Check the
   laptop's own backup and any sync folder — Time Machine, iCloud Drive, Dropbox — because an
   ignored file is invisible to git and entirely visible to a backup. This is the step that decides
   whether step 3 is optional.
2. **Delete `_to_delete/.db.env`.** It is a second copy of a production credential inside a folder
   whose name says it is waiting to be removed. There is no argument for keeping it. Do this from
   Finder or your own terminal — the device bridge cannot delete files.
3. **Rotate the Neon connection string if custody is uncertain** — that is, if step 1 finds the file
   in a backup or a sync folder, or if you cannot say when the `_to_delete` copy was made. Rotation
   is done in Netlify against the attached database; the deployed function picks up the new value
   on the next deploy, which is a cost worth naming before you start.
4. **Record the decision in `docs/RUNBOOK-backend.md`.** Its handover table already carries the row
   — "The laptop that holds the checkout … and `.db.env` · Nicholas" — with no retention or
   rotation statement beside it. Add what was decided and the date, so the next person inherits the
   ruling rather than the ambiguity.

## What not to do

**Do not delete the root `.db.env` on the strength of this note.** It is the documented one-command
route to a read-only look at the live store, and losing it costs a working diagnostic tool for no
security gain while the same credential still exists in Netlify. The review says the same:
"Do not delete solely on this review."

## Authority

The system and data owner decides rotation and retention. Where the answer touches university
records or privacy obligations rather than convenience, the appropriate UW privacy, security or
records authority is the one to ask — the review names them and this note does not displace that.

## Ruled, 5 September 2026 — no rotation

**The connection string is not rotated.** Nothing left the Projects folder, nothing reached git or
GitHub in any of the three trees, and the five files are one credential duplicated rather than
several leaked. Deleting the four spares removes the exposure; rotation would cost a deploy and buy
nothing this evidence supports.

**Two things still owed on this finding:**

1. Delete the four spare copies (`_to_delete/` in the working tree, both in `copy 4`, and the one in
   `copy 5`), leaving `BSS Intranet Transfer v23/.db.env` alone. From Finder or his own terminal —
   the device bridge cannot delete.
2. **Check System Settings → Apple Account → iCloud → iCloud Drive → Desktop & Documents Folders.**
   If that is on, all five copies are in Apple's cloud and this ruling is reopened.

## Cleared for deletion — nothing sources the spare copies (5 September 2026)

A grep across all three trees for `_to_delete/.db.env` returns seven hits and **every one is prose**:
`_run/db-to-git-20260828/HANDOFF.md` in three trees, `docs/audit/2026-08-28/HANDOFF-20260828.md` in
two, and this note plus the disposition report. **No script, gate or tool reads any of them.**
Deleting the four spares breaks nothing.

**Do not delete `copy 4` or `copy 5` wholesale on that basis.** `copy 4`'s HEAD `983b927` is
contained in `origin/main`, so no commit would be lost — but it carries **one modified tracked file
and 35 untracked entries at its top level**, and untracked files are exactly what a git check cannot
vouch for. `copy 5` is 187 MB with no `.git` at all, so nothing in it is recoverable from a remote.
Removing either tree is a separate decision that needs its untracked contents inventoried first;
removing the credential from them does not.

## Both owed items discharged — and there were six copies, not five (5 September 2026)

**The spares are deleted.** `find ~ /Volumes -name ".db.env"` now returns exactly one file,
`BSS Intranet Transfer v23/.db.env`, which is the end state item 1 asked for. Nothing sourced the
spares: the clearance grep above was reproduced independently before deleting and returned the same
seven hits, all prose.

**A SIXTH COPY EXISTED AND THIS NOTE HAD NOT COUNTED IT.** `BSS Intranet Transfer v23 copy 5/.db.env`
— same credential (`60a417b24bcd`, 152 bytes), content dated 28 August 06:38 like the two roots. It
did **not** appear in the `find` run minutes earlier in the same session; it surfaced only in the
verification sweep after the four deletions. Its ctime was 4 September 19:55:10 — that evening, not
August — and it carried the macOS `hidden` flag. **What moved it is not established, and this note
does not guess.** It has been deleted with the others. The lesson worth keeping is the one the count
already taught once: this finding has now been measured at two copies, then five, then six, and each
recount came from widening the search rather than from new evidence. Trust the sweep, not the tally.

**THE iCLOUD QUESTION IS SETTLED BY MEASUREMENT, AND THE NO-ROTATION RULING HOLDS.** The open item
asked whether `~/Documents` is covered by Desktop & Documents sync, because if it were, every copy
was in Apple's cloud. Three measurements, all negative:

| | |
|---|---|
| `.db.env` anywhere under `~/Library/Mobile Documents` | none |
| Evicted placeholder `..db.env.icloud` anywhere under `~` | none |
| Is `~/Documents` the synced Documents? | **no** — `~/Documents` is inode 64478, `com~apple~CloudDocs/Documents` is inode 1058539; two different directories on one volume, and `~/Documents` is not a symlink |

The placeholder check is the one that matters and the one a naive sweep skips: an evicted iCloud file
is not named `.db.env` on disk, it is named `..db.env.icloud`, so `find -name ".db.env"` cannot see
it and its absence from that search proves nothing. Searched for explicitly; none exist.

**The credential was never in Apple's cloud, so the 5 September ruling stands unamended: no rotation.**

**What IS in iCloud, and is a separate question from the credential:** the synced `Documents` folder
holds `BSS Intranet Transfer v23 copy 2`, `BSS Intranet Old`, and `Claude`. That is repository
CONTENT in Apple's cloud — no `.db.env` among it, checked above — and whether those trees belong
there is a retention question this note does not rule on.

**Still owed:** step 4, the retention and rotation decision written into `docs/RUNBOOK-backend.md`
beside the handover row that still carries no such statement.

## Closed, 5 September 2026 — one copy, and the count was wrong three times

**End state, verified: exactly one `.db.env` remains** anywhere under `Badger Supports (2)` —
`BSS Intranet Transfer v23/.db.env`, mode 600, 152 bytes. A sweep for `.db.env`, `..db.env.icloud`
and `*.db.env*` across all three trees returns that single path and nothing else.

**The count was wrong three times, and every correction came from widening the search rather than
from new evidence.**

| Stage | Count | What widened |
|---|---|---|
| The external review | 2 | it looked at one tree |
| `find ~ /Volumes -name ".db.env"` | 5 | it looked at every tree |
| The sweep after deleting | **6** | it looked again, and found `copy 5/.db.env` |

**The sixth copy is recorded without a cause.** `copy 5/.db.env` — same credential — carried a
`ctime` of 19:55:10 that evening and a hidden flag, and was absent from a `find` run minutes
earlier. What moved it is not attributable from here, and inventing a cause would be worse than
recording the gap.

## iCloud — settled, on three negatives

The no-rotation ruling holds. **None of the copies was in Apple's cloud:**

1. No `.db.env` beneath `~/Library/Mobile Documents`.
2. No evicted `..db.env.icloud` placeholder anywhere under `~`.
3. `~/Documents` is **not** the synced Documents — inode 64478 against CloudDocs' 1058539, two
   different directories on one volume.

**The second negative is the one that actually closes the question, and every earlier search was
blind to it.** An evicted iCloud file is not named `.db.env` on disk; it is named `..db.env.icloud`.
Every `find -name ".db.env"` run in this thread — the reviewer's, this session's, and the terminal
session's — could not have seen one, so their silence was never evidence. Searching for the
placeholder name explicitly is what settled it, and it came back empty.

## Still open, and not ruled here

**Repository content is in iCloud even though the credential is not.** The synced Documents holds
`BSS Intranet Transfer v23 copy 2`, `BSS Intranet Old`, and `Claude`. No credential among them —
checked. Whether those trees belong in Apple's cloud is a retention question about organisational
records, not a secrets question, and it is the data owner's to answer.

**Step 4 is done.** `docs/RUNBOOK-backend.md` now carries "`.db.env` — retention and rotation, ruled
5 September 2026": one copy only, deleted rather than passed on at handover, the three rotation
triggers, the reasoning behind not rotating, and the `..db.env.icloud` trap.
