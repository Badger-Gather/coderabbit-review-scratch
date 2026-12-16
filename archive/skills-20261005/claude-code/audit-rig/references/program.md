# The programme around the checks — risk, canary, observability, visual regression

Read when deciding what to test at all, what to build with time reclaimed from the suite, or whether
a visual-regression gate is worth having. None of this is a check; all of it decides which checks
exist.

## Contents

1. [Risk register — and what you choose not to test](#1--risk-register--and-what-you-choose-not-to-test)
2. [What to build instead of more tests](#2--what-to-build-instead-of-more-tests)
3. [Visual regression — narrow, or not at all](#3--visual-regression--narrow-or-not-at-all)

## 1 · Risk register — and what you choose not to test

One page, fifteen rows maximum, in the repo. Likelihood × impact. Test the top band hard, the middle band
once, the bottom band never — **and write down what you chose not to test and why.** An untested area with
a written reason is a decision; without one it is an oversight. Only three admissible reasons: low score ·
cheaply detectable in production · stable and rarely changed.

For choosing what to re-test after a change, **RCRCRC** — Recent, Core, Risky, Configuration, Repaired,
Chronic. Sixty seconds per change, and it is the cheapest regression-selection tool there is.

## 2 · What to build instead of more tests

Reclaimed suite time goes here first, not into more coverage.

- **A production canary.** Sixty seconds, after every deploy and then on a schedule: the front page returns
  200 with a known string · a dedicated **synthetic account** signs in · one read returns data · **one
  privileged action called with the ordinary session returns 403** · the accessibility scan returns zero
  critical violations. This catches the entire class of "the deploy said ready and shipped the wrong
  thing," which is the failure mode most manual-deploy projects actually have.
- **A request id in every user-facing error.** *"Something went wrong (ref 8f3a2c)"* turns an unusable bug
  report from a non-developer into a one-line log search. Highest-value observability change for any site
  operated by non-developers.
- **A global `error` and `unhandledrejection` handler** posting to the backend — the client failures no
  server log will ever show.
- **An error budget, as one sentence the owner owns.** *"If members could not sign in for more than an hour
  this month, we stop shipping features and fix reliability."* That converts "should we deploy?" from a
  feeling into a rule.

## 3 · Visual regression — narrow, or not at all

Worth it on **four to six pinned pages, generated in one environment, non-blocking.** Its value for a small
team is *showing the owner the before-and-after*, not gating on a diff. Snapshots are keyed by
browser-platform, and rendering varies with OS, version, settings, hardware, headless mode and even power
source. **Generate baselines in the container or CI, never on a laptop.** Then: deterministic data and a
fixed clock · animations disabled · `await document.fonts.ready` · mask timestamps, names and progress
numbers · a small non-zero `maxDiffPixels` (exact-match is a flake generator) · **manual
`--update-snapshots` only, never auto-accept on green.**

**How to shoot, as opposed to what to compare**, is the screenshot suite in `references/content-scans.md`
§7: every page at **360 / 768 / 1280 full-page**, external requests aborted by route interception
(**`networkidle` hangs on blocked requests in sandboxes** — use `load` plus a fixed settle that outlasts any
reveal-animation safety net), one **no-JS run** and one **reduced-motion run**, both complete pages, and
console errors captured and filtered for known sandbox noise.

For a small team without CI budget, a routine visual gate's false-positive rate exceeds its true-positive
rate within about two months, at which point people rubber-stamp the updates and the tests are worse than
nothing.
