# Wave 0.1 — your lines for the morning (written by start-wave01.sh, Sat Aug 29 09:57:51 CDT 2026)

The build ran in the worktree `/Users/nicholassinn/bsi-wave0/2026-08-28/tree` on branch `wave0-20260828`, on top of Wave 0's nine commits (`2333fd1`).
The commits are in the package's own `.git`; the real folder is still on its own branch. Read
`REPORT-W01.md` beside this file first (one line per fix, the proof, the parked items), then `REVIEW.md`
§1 to see what it answers, then, in Terminal, from the package folder:

```
cd "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
git log --oneline 2333fd1..wave0-20260828            # this run's commits, newest first
git log --oneline 983b927..wave0-20260828            # the whole branch — Wave 0 and Wave 0.1
git diff --stat 983b927 wave0-20260828               # every file the branch touches
git push origin wave0-20260828                     # a free preview deploy of the branch, nothing published (if no preview appears, Netlify's branch-deploy setting is off)
git merge --ff-only wave0-20260828                 # bring today's branch level — refuses if something else landed meanwhile; stop and ask if it does
git push origin HEAD:main                   # the paid publish — members see it
git worktree remove "/Users/nicholassinn/bsi-wave0/2026-08-28/tree"                   # when you are done with the copy
```

What to look at on the preview before publishing, on top of Wave 0's four: a requirement titled
"Prototype" can be deleted; a director's roster import cannot set another director's password; the
"Save one person" download opens with an apostrophe on a formula cell; a roster exported and re-uploaded
keeps an Instagram handle as typed; a colour can be set on the Home hero.
