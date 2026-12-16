# SYNC — replaying a fix between a fork and the tree it came from

**This document is a pointer, on purpose.** The method lives in one place:

```
starter-kit/skills/intranet-fork/references/sync.md
```

Two copies of a fact is the defect class this repository has been bitten by five times, and a
sync procedure that exists twice is a sync procedure that will be half-updated.

What is there: what `ORIGIN.json` records and why, the cherry-pick commands, the rule about
checking `divergedDeliberately` before fighting a conflict, the five commands to run after
every pick, what is worth replaying and what is not, and the honest limit — nothing here is
automatic, and a fork drifts from its origin unless a named role checks.

**The one line worth repeating here**, because it is the one people skip: after every
cherry-pick, re-run `node starter-kit/scripts/scan_residue.mjs .` A pick from the original can
reintroduce the original's name, and the residue count is the only thing that notices.
