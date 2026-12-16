# The resource-name security fix (CLEANUP) — your lines (written by start-cleanup.sh, Sun Aug 30 23:34:44 CDT 2026)

The build ran in the worktree `/Users/nicholassinn/bsi-cleanup/2026-08-28/tree` on branch `cleanup-20260831`, cut from `60f30c6`. The commits are in
the package's own `.git`; the real folder is still on its own branch. Read `REPORT.md` beside this
file first (one line per fix, the proof, the parked items), then, in Terminal, from the package folder:

```
cd "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
git log --oneline 60f30c6..cleanup-20260831            # the commits, newest first
git diff --stat 60f30c6 cleanup-20260831               # every file the batch touches
git push origin cleanup-20260831                     # a free preview deploy of the branch, nothing published (if no preview appears, Netlify's branch-deploy setting is off)
git merge --ff-only cleanup-20260831                 # bring today's branch level — refuses if something else landed meanwhile; stop and ask if it does
git push origin HEAD:main                   # the paid publish — members see it
git worktree remove "/Users/nicholassinn/bsi-cleanup/2026-08-28/tree"                   # when you are done with the copy
```

What to check on the preview, signed in: the Links page intro shows a real clickable link (not raw <a> tags); the Home resource line and the sign-out note read as words with no stray &nbsp; or &amp;; the Concerns strip reads cleanly. These are wording/markup fixes — no data or permissions change.
