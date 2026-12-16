---
name: intranet-fork
description: "Stands up the Badger Supports intranet as a new site for a DIFFERENT organisation, and keeps that fork in step with the original afterwards. Use when the request is to recreate, clone, fork, re-skin, white-label or hand this intranet to another organisation, student org, chapter or campus; when filling in a new organisation's org.config.json; when running starter-kit/scripts/fork.mjs, check_config.mjs, seed_modules.mjs or scan_residue.mjs; when deciding what content a new organisation must supply; when standing up its Netlify site, database, first administrator or domain; and when replaying a fix from one tree into the other. Not for work on home.badgersupports.org itself, which is badger-intranet-framework's surface."
license: CC BY 4.0
---

# Forking this intranet for another organisation

The machinery is `starter-kit/` in the intranet package; this is the method. Read
`starter-kit/README.md` before acting. Five documents under `starter-kit/docs/` each answer one
question: SETUP (stand-up), TRANSFER-MAP (what moves), HARDCODED (org facts in code), CONTENT
(filling what was emptied), SYNC (staying in step).

## The one thing to know before starting

**The cheap-looking job is the expensive one, and the scary-looking job is already done.**

`repo/assets/js/config.js` declares `ORG_NAME` and calls itself "single editable variable".
Three things read it. The literal "Badger Supports" appears 689 times. Meanwhile the six-unit
taxonomy, which looks like the hard part, is four files with a gate already checking they agree.

**Re-taxonomy is a four-file edit. Rename is a content sweep.** Never call this a rename.

## Order of work

1. **Build the source first.** `npm run build` on the tree being forked. A fork of a tree that
   does not build does not build, and the first hour goes on an inherited fault.
2. **Interview, then write the config.** Question set in `references/interview.md`. Rounds of
   at most four, recommendation first, and never ask what the folder already answers.
3. `node starter-kit/scripts/check_config.mjs my-org.json` until no P0 remains. Read the notes
   as well as the findings — two of them describe policy being chosen, not inherited.
4. `node starter-kit/scripts/fork.mjs --config my-org.json --out ../new-tree`
5. **Read the owed list it prints.** It is the difference between a site that works and a site
   that looks like it works. Deliver it in full; never summarise it away.
6. `npm install && npm run build` in the fork. It must reach the leak-audit line.
7. `node gates/drift.mjs` in the fork. **Zero P0 is the bar.**
8. Content, in the order in `starter-kit/docs/CONTENT.md` — legal first, because the
   acceptance gate blocks sign-in until there is a notice to accept.
9. Stand-up per `starter-kit/docs/SETUP.md`: repository, Netlify, database, three environment
   variables, first account, roster, then DNS.

## How the scripts behave

`fork.mjs` performs only the provably mechanical rewrites and **reports** everything else.
Every rewrite is anchored on a string and must match **exactly once**; zero or two stops the
run. Anchoring on a line number is how every stale anchor in this repository got stale, and a
rewrite that silently hits the wrong line is worse than one that does not run.

It never writes inside the source tree, never runs git, never deploys, and **never deletes
anything** — files that must not travel are not copied, rather than copied and removed.

If an anchor fails, **the source has changed: re-read the file and update the anchor. Never
loosen the match.**

## The measurement that says where you are

```bash
node starter-kit/scripts/scan_residue.mjs <tree>
```

It separates generated files from hand-edit files, because a hit in a generated file is not
work — it goes on the next build. Counting them together reports a 3,918-hit job as a
4,917-hit job.

Measured 16 September 2026 on a real fork: **3,918 hand-edit hits before, 1,342 after.** Quote
the number from the run in front of you, never this one.

## Five things that will bite, in the order they bite

Each was found by running the real thing against a real fork, not by reading the code.

1. **The taxonomy is in FOUR files, not three.** `repo/modules/registry.json`,
   `netlify/lib/store.mjs`, `repo/assets/js/app.js`, and the unit column's `takes` sentence in
   `netlify/lib/fields.mjs`. `store.mjs`'s own comment claims that sentence is generated from
   its `AREA_TITLE_LIST`; it is not. `gates/drift.mjs` catches it and nothing else would — the
   roster upload assigns a unit only on an exact match, so the sentence people copy out of the
   template was naming units that did not exist.
2. **The sign-in country gate fails CLOSED if the constant is rewritten alone.** Setting it to
   `null` makes every country unequal to it, so it refuses everyone, silently, because
   `geoGate`'s refusal has no message by design. Both the constant and the test beside it
   change, in both halves. `fork.mjs` does this and eight cases were run against the result.
3. **The build refuses an empty gated module** — "a guard derived from an empty list is an
   allow". So an empty module is REMOVED from the registry, not emptied. A page that exists
   and promises nothing is worse than a page that does not exist.
4. **The gated module list is two more copies of the same fact**, in `ops/publish.mjs` and
   `repo/assets/js/app.js`, and `ops/build_public.mjs` throws when either disagrees with the
   registry. `fork.mjs` recomputes both from what survived the prune.
5. **`gates/portready.mjs` fires on day one.** Its job is catching real personal data in
   `repo/`, and it does it with a hand-maintained allowlist of the previous organisation's
   fictional accounts. Every entry is wrong in a fork. Re-datafile it before the first green
   run, and **do not weaken it** — the thing it catches is the thing that matters.

## What may not be done quietly

- **Ship another organisation's content under a new name.** The compliance module is one
  university's employment law and one student government's grant conditions; the referral list
  is one city's. Emptying them is the point of the kit, not a shortcut it takes.
- **Leave a placeholder that reads as finished.** A page with invented content is worse than a
  page that says it is not ready.
- **Put photographs of real people into another organisation's repository.** They are not
  copied, and deleting them afterwards would not undo the git history.
- **Remove a cross-cutting feature by script.** The sub-unit role system is a fourth axis with
  its own field, CSS block and tokens. `fork.mjs` leaves it deliberately. Removing it is a hand
  job, and the grep runs until it is exhausted, not until the count matches expectation.
- **Deploy.** A production deploy costs 15 credits and reaches members. It belongs to whoever
  the config names in `governance.approvesSpendAndDeploys`.

## Keeping a fork alive afterwards

`ORIGIN.json` at the fork's root records the commit it came from, the answers it was built
with, and what was diverged on purpose. It is the only thing that makes a later fix replayable.
`references/sync.md` has the commands and the rule about what is worth replaying.

After every cherry-pick, re-run `scan_residue.mjs`: a cherry-pick from the original can
reintroduce the original's name, and the residue count is the only thing that notices.

## Reporting

Lead with the measurement, not the activity — the residue count, the gate result, whether the
build reached its leak-audit line. State a failure as a failure. No time estimates: say what
the work is and what it depends on, and name a large job as large by naming what makes it
large. Every real fork goes to the owner as a multiple-choice question, recommendation first.

## Pre-flight

- The source tree built before anything was forked.
- `check_config.mjs` showed no P0, and its notes were read rather than skipped.
- The fork's `npm run build` reached the leak-audit line and `gates/drift.mjs` shows zero P0.
- `scan_residue.mjs` was run on the fork and its number quoted, not estimated.
- The owed list from `fork.mjs` was delivered in full.
- Nothing was published, deployed or pointed at DNS without the named approver saying so.
