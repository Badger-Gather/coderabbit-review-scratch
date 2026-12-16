# Paste-in: prove you are not about to overwrite another session's work

**Paste everything below the line into any session that is about to write files back to the laptop
— a port, a batch, a fix, anything that leaves the container.** It is written to be run mid-session
by a session that is already deep in its own work; it does not ask what that work is and does not
change it.

Nothing in it needs Nicholas. It ends with a short block the session reports back.

---

## STOP — before you write a single file back to the laptop

The laptop has moved since your container was built. On **15 August 2026** a session wrote its
whole tree back and shipped `2ae7ddd`, which silently reverted the entire Home welcome banner,
the clock greeting, the card actions, four lines of Home content flipped back word for word, and a
probe registry row — all committed by another session while that container was running. The `git
add` line named eight files and every one was correct. The diff read as an ordinary edit. Every
check was green. Nobody noticed for two commits.

**This is not a warning about being careful. Being careful does not detect it.** The repo is
tarred to a container, edited there, and copied back, so git is handed a finished file with no
ancestry: a copy that is merely *old* is indistinguishable from a deliberate rewrite. There is no
merge, so there is no conflict, and the older file is perfectly valid code for an older site.

Run the five steps below. They are mechanical and they take one pass.

### 1 — Write back only the files you changed. Never the tree.

List the files you actually edited. If you cannot list them, you are not ready to write back: diff
your container copy against the tarball your container was built from and let that produce the
list.

Do **not** `cp -r`, do **not** untar over the folder, do **not** write back anything you did not
edit — including files your fold regenerated but did not change. Every file you write back that you
did not edit is a file you are overwriting with a copy that is at best equal and at worst old.

### 2 — Ask the laptop what it is holding, and take a snapshot, BEFORE you touch it.

```bash
cd "<the package folder>" && git log --oneline -10 && git status --porcelain && node ops/commit_scope.mjs --snapshot
```

Two things to read, and both matter:

- **Commits you have never heard of** at the top of `git log` are work that landed after your
  container was built. If any of them touch a file on your list, your copy of that file is stale.
- **Modified or untracked files in `git status` that are not yours** are another session's work in
  flight, on disk, not yet committed. Writing over one destroys it with no record anywhere. As of
  15 August there was live in-flight work from a directorate-page session sitting exactly like
  this.

**The snapshot is not optional and it cannot be taken later.** Every other check in this build
compares the disk against the last commit. So if you overwrite another session's uncommitted file
with a copy that matches the last commit, that file simply *stops being different* — it drops out
of every list, and their work is gone with nothing anywhere recording that it existed. Measured on
15 August: the file vanished from the tool's output entirely between two runs, one minute apart.
The snapshot is the only thing that survives to prove it was there.

### 3 — Write your files back, then immediately run the scope check.

```bash
node ops/commit_scope.mjs --before <every file you meant to change, space separated>
```

Read four sections of its output:

- **OVERWRITTEN** — that file held somebody's uncommitted work before you wrote back and matches
  the published version now. You destroyed it. **git cannot recover it — it was never committed.**
  Stop and ask the session that was editing it for its copy before doing anything else.
- **UNEXPECTED** — a file came back different that you never set out to change. That is a
  whole-tree write-back, or a fold that touched more than you thought. Restore each one
  (`git checkout -- <file>`) unless you can say why it should change.
- **← UNDOES WORK ALREADY ON MAIN** — you are carrying a stale copy of that file. Go to step 5.
- **REFUSED** — do not stage anything until the above are resolved.

### 4 — Let the commit gate have the last word.

`.githooks/pre-commit` runs `gates/norevert.mjs --staged` and **refuses** the commit if what you
staged undoes published work. It is the only refusing check in this build. Confirm it is switched
on — it is a per-clone setting and a fresh clone will not have it:

```bash
git config core.hooksPath        # must print: .githooks
git config core.hooksPath .githooks   # if it printed nothing
```

**Do not reach for `--no-verify`.** It is correct only when you have read the gate's output and it
names a commit you meant to undo. If it names a commit you have never heard of, `--no-verify` is
how the 15 August revert would have shipped anyway.

### 5 — If you are stale, rebase the file. Do not paste your copy over it.

The wrong fix is to take the whole file from anywhere — yours, or an old commit. `app.js` is one
file holding the entire site, so every port collides in it, and a whole-file write in either
direction destroys somebody's work.

```bash
git show HEAD:<file> > <file>      # the current, correct file
```

Then re-apply **your** change to that file — the specific hunks you authored, located by their
text, not by line number. Then re-fold, re-run `node ops/check.mjs`, and go back to step 3.

If your change is large, do it as a patch instead so the merge is three-way rather than a
paste-over:

```bash
git diff <the-file-as-you-had-it> > /tmp/mine.patch
git show HEAD:<file> > <file>
git apply --3way /tmp/mine.patch
```

---

## What these checks actually catch, and what they do not

State this honestly in your report; do not let a green run stand in for coverage it does not have.

**`norevert` catches** a file whose content has both halves of the revert signature at once: lines a
recent commit added are gone from your copy, **and** the exact lines it deleted are back. Only a
stale copy produces both. It is calibrated 7/7, including three negative cases proving a deliberate
deletion, a deliberate rewrite and an ordinary edit all stay silent.

**`norevert` does not catch:**

- A revert smaller than two lines in either direction.
- Anything in a generated file — `copy-index.js`, `img-manifest.js`, the folded preview, `public/`,
  `out/`. Those are rebuilt wholesale, so their lines legitimately move both ways. **The sources
  that feed them are checked, which is where a stale copy shows.**
- Work older than the last twelve commits that touched the file.
- **Anything that was never committed.** Another session's uncommitted work on the laptop is
  invisible to it — git has no record to compare against. Only the step-2 snapshot covers that,
  and only if it was taken before you wrote.
- Anything at all inside the container. There is no `.git` there, so it prints no findings line and
  reports as DID NOT RUN rather than green. Run it on the laptop.

**`commit_scope` catches** files that came back different when you did not mean them to, and — with
`--snapshot` taken first and `--before` on the second run — files that *stopped* being different,
which is the only trace an overwritten uncommitted file leaves. Both halves were run end to end on
15 August against a deliberately flattened file; the second run named it and refused. **Neither
half works without the list of files you meant to change**, and the `--before` half does nothing at
all without the snapshot.

**Nothing here recovers uncommitted work.** These tools tell you it happened, in time to go and ask
for it. That is the whole of what they offer on that case.

---

## Report back exactly this, before you say a port is finished

```
FILES WRITTEN BACK:      <list>
COMMITS THAT LANDED
  AFTER MY SNAPSHOT:     <from git log, or "none">
SNAPSHOT TAKEN BEFORE
  WRITING BACK:          <yes / no — "no" invalidates the two lines below>
OTHER SESSIONS' WORK
  ON DISK:               <from git status, or "none">
WORK I OVERWROTE:        <from commit_scope OVERWRITTEN, or "none">
UNEXPECTED DIFFERENCES:  <from commit_scope, or "none">
STALE FILES REBASED:     <list, or "none">
HOOK ENABLED:            <yes / no>
check.mjs:               <its last line>
NOT PROVEN:              <anything above you could not run, and why>
```

An empty `NOT PROVEN` line that you did not earn is worse than a full one. A check you did not run
reads exactly like a check that found nothing — that rule is in `CHECKS.md` and it applies to this
report too.
