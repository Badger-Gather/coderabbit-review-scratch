# The verification rhythm

Added 13 November 2026 (proposal C-40 of the 12 November 2026 audit). `npm run check` and
the full `npm test` are the assembly gate: the full set runs on the assembled set before a
publish, and nightly. Proof matches the size of the change (Nicholas's ruling, 28 November
2026), so a small build commits on `npm run test:changed` plus `npm run check`. This page
records the rest of the rhythm: the runs that used to happen only when a person remembered
them, in one command —

```bash
npm run scheduled              # check, the full test gate, and the four sweeps against a fresh dev copy
node ops/scheduled.mjs --list  # the stages, named, running nothing
```

- **When:** after every merge pass, before the publish that follows it; and weekly whether
  or not anything merged. `node ops/scheduled.mjs --print-plist` prints a launchd entry for
  the weekly run (Saturday 10:00 local); installing it is the owner's one step, and until it
  is installed the weekly run is a command a person runs, not a timer.
- **The test gate is two lanes, and the gate is both in full** (audit item S1).
  `npm run test:core` runs the files that never launch a browser; `npm run test:browser`
  runs the ones that do. Which lane a file is in is read from the file — it names playwright
  or chromium, drives `test/browser-site.mjs`, or carries the `-browser` suffix — never kept
  as a list. A lane run on its own prints that it is one lane of the gate; a skipped lane is
  never silent.
- **A failed browser file is classified, never quietly retried** (item S2). It is re-run
  once, on its own, and reported on its own line: "passed on re-run — flaky" (counted as
  passed, and reported) or "failed twice" (the run fails). The flake is recorded in the
  trace map beside the verdict, and a run's FLAKY lines stay in its log — read a rising
  count across runs with `grep FLAKY .local/scheduled-runs/*.log`.
- **`test:changed` always re-picks a failing file** (item S3). Every run of `ops/test.mjs`
  records each file's verdict in the trace map; the selector adds any file whose last
  recorded verdict is a failure, whatever changed. The selection stays advisory until the
  selected-then-all validation the audit named has been run once; the assembly's full gate
  is what a publish rests on.
- **The sweeps are stages of the scheduled run** (item S4): the accessibility sweep, the
  editability sweep, the click-through and the walkthrough, against a fresh dev copy the
  run starts and stops (`--fresh`, fictional data only, mail to the local sink). They were
  hand-run before this; a rhythm that runs the tests and skips the sweeps proves the
  smaller half.
- **A stage's failure stops nothing.** Each stage is reported under its own name with its
  duration; a stage that could not run says DID NOT RUN; the run's verdict names every
  failure. Every stage's full output is one log in `.local/scheduled-runs/` on the machine
  that ran it.
