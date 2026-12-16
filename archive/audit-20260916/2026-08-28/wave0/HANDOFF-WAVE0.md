# Wave 0 — your lines for the morning (written by start-wave0.sh, Fri Aug 28 11:53:47 CDT 2026)

The build ran in the worktree `/Users/nicholassinn/bsi-wave0/2026-08-28/tree` on branch `wave0-20260828`, cut from `983b927`. The commits are in
the package's own `.git`; the real folder is still on its own branch. Read `REPORT.md` beside this
file first (one line per fix, the proof, the parked items), then, in Terminal, from the package folder:

```
cd "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
git log --oneline 983b927..wave0-20260828            # the commits, newest first
git diff --stat 983b927 wave0-20260828               # every file the batch touches
git push origin wave0-20260828                     # a free preview deploy of the branch, nothing published (if no preview appears, Netlify's branch-deploy setting is off)
git merge --ff-only wave0-20260828                 # bring today's branch level — refuses if something else landed meanwhile; stop and ask if it does
git push origin HEAD:main                   # the paid publish — members see it
git worktree remove "/Users/nicholassinn/bsi-wave0/2026-08-28/tree"                   # when you are done with the copy
```

What to look at on the preview before publishing: the SPILL Response Coordinator's desk loads; a
directorate card with a `javascript:` address is refused; a director cannot reset another director's
password, and cannot save page wording; exports open in a spreadsheet with a leading apostrophe on any cell that started with = + - @.
