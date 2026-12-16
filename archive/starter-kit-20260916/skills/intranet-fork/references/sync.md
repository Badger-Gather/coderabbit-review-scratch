# Replaying a fix between a fork and the tree it came from

## Contents

- What ORIGIN.json is for
- Replaying
- What is worth replaying
- The other direction
- The limit

## What ORIGIN.json is for

`fork.mjs` writes it at the fork's root. It answers three questions a fork cannot answer any
other way: **which commit** this tree came from, **what was changed on purpose** (so a conflict
there is expected rather than alarming), and **what the answers were** (so the same fork can be
regenerated and compared).

This is the pattern `cruft` uses on top of `cookiecutter` — a generated project stores the
template's commit hash and its answers, and `cruft update` replays later template commits
against it. No tool does that here, so the discipline is manual and this file is what makes it
possible at all.

**Keep it honest.** An `ORIGIN.json` nobody updates is worse than none, because it claims a
relationship that is not being maintained.

## Replaying

```bash
git remote add upstream <the original's URL>     # once
git fetch upstream

git log --oneline \
  $(python3 -c "import json;print(json.load(open('ORIGIN.json'))['forkedFrom']['commit'])")..upstream/main
```

Then, per commit worth taking:

```bash
git cherry-pick -x <sha>      # -x records where it came from
```

On conflict, check `divergedDeliberately` first. A conflict in a path listed there is expected
— take the fork's side. A conflict anywhere else is worth reading properly.

After any cherry-pick:

```bash
node netlify/lib/derive-builtin-modules.mjs
node netlify/lib/derive-builtin-lists.mjs
npm run build
node gates/drift.mjs
node starter-kit/scripts/scan_residue.mjs .
```

**That last one is not optional.** A cherry-pick can reintroduce the original's name, and the
residue count is the only thing that notices.

Update `ORIGIN.json`'s `forkedFrom.commit` when replay has reached a point.

## What is worth replaying

**Replay.** `netlify/functions/api.mjs`, `netlify/lib/auth.mjs`, `netlify/lib/ratelimit.mjs`,
`netlify/lib/safekey.mjs`, the migrations, the gates. This is the security and correctness
surface and it carries almost no organisational content.

**Replay with care.** `repo/assets/js/app.js`. It is the largest file in the tree and holds
both the shell and the Mock backend, so a change to it usually touches something renamed.

**Do not replay.** Anything under `repo/modules/`, `repo/assets/img/`, `repo/assets/email/`,
`docs/`, or `QUEUE.md`. That is the original's content and working record, and taking it is how
a fork quietly turns back into the thing it was forked from.

## The other direction

When the fork fixes something the original has too, send a description of the problem rather
than a patch. The original's tree has its own rules about what lands and who approves it, and
it will have moved.

## The limit

Nothing here is automatic and nothing enforces it. A fork drifts from its origin by default,
and the only thing that stops that is somebody deciding to check. Put it on a named role's list
— the same role the config names as approving spend and deploys — rather than leaving it to
whoever remembers.
