# The resource-name security fix (SEC1) — your lines (written by start-sec1.sh, Sun Aug 30 20:19:08 CDT 2026)

The build ran in the worktree `/Users/nicholassinn/bsi-sec1/2026-08-28/tree` on branch `sec1-20260831`, cut from `aeccb91`. The commits are in
the package's own `.git`; the real folder is still on its own branch. Read `REPORT.md` beside this
file first (one line per fix, the proof, the parked items), then, in Terminal, from the package folder:

```
cd "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
git log --oneline aeccb91..sec1-20260831            # the commits, newest first
git diff --stat aeccb91 sec1-20260831               # every file the batch touches
git push origin sec1-20260831                     # a free preview deploy of the branch, nothing published (if no preview appears, Netlify's branch-deploy setting is off)
git merge --ff-only sec1-20260831                 # bring today's branch level — refuses if something else landed meanwhile; stop and ask if it does
git push origin HEAD:main                   # the paid publish — members see it
git worktree remove "/Users/nicholassinn/bsi-sec1/2026-08-28/tree"                   # when you are done with the copy
```

What to check on the preview before publishing, signed in as a director: on a Resource Finder or Home
resource card, save a resource whose name is `Test<img src=x onerror=alert(1)>`, then open the page
where it shows — the name must appear as plain text (or with the tag removed) and NO alert box may pop.
Confirm an ordinary resource with an ampersand in its name (`Food & Shelter`) still reads correctly.
