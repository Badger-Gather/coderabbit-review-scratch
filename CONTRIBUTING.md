# Contributing to Connect

Connect is a private repository and is not open to outside contributions. This file is for the
people who maintain it: it states the route a change takes from a branch to members.

## The route

1. Work on a branch off `main`, in your own worktree. Never work in a tree another writer is
   using.
2. Run the checks before you call anything finished:
   - `npm run check` — tier 1: would a member notice something broken?
   - `node ops/audit.mjs` — tier 2: the full pass.
   A check's result is its printed output, never its exit code.
3. Screenshots of every visual change go to the owner before the set ships.
4. Finished branches are gathered into one set. Before a publish, the set is rehearsed once in
   a clean copy: fresh install, the real build, and a test deploy that does not go live.
5. The owner merges the set to `main` and pushes. **Pushing `main` publishes to members at
   once; there is no preview stage. The push is the owner's decision and the owner's action.**

## Rules that bind every change

- Wording a member sees lives in the copy system, not in code. `WORDING-RULES.md` states the
  rules.
- `MAP.md` is generated. Never edit it by hand.
- Work items and their acceptance criteria live in `QUEUE.md`. Open one item, never the whole
  file.
- Retired material goes to `archive/` with a line in `archive/INDEX.md`. Nothing is deleted.
- Repository rules for coding agents are in `AGENTS.md` and `CLAUDE.md`. Settled design
  decisions are in `docs/DECISIONS.md`.

## Who decides

Badger Supports is run by its student leaders. The Board Alumni Advisor advises; decisions stay
with the student leaders, the Board, and university offices.
