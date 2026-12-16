# Runner mechanics — waits and parallelism

Read when writing or fixing the runner itself: Law 4 (no hard waits) and Law 5 (mutable state per
worker) in full. Both are enforced in code, not in a document.

## Contents

1. [Law 4 in detail — no hard waits](#1--law-4-in-detail--no-hard-waits)
2. [Law 5 in detail — parallelism](#2--law-5-in-detail--parallelism)

## 1 · Law 4 in detail — no hard waits

The browser driver already waits for visible, stable, receives-events and enabled before every
action, and defines *stable* as **the same bounding box for two consecutive animation frames** — so
it already waits out CSS animations before clicking. Almost every sleep is redundant.

| Anti-pattern | Replacement |
|---|---|
| sleep before a click | nothing — just click |
| sleep then assert | `await expect(loc).toBeVisible()` |
| `expect(await loc.isVisible()).toBe(true)` | `await expect(loc).toBeVisible()` |
| sleep waiting for a list | `await expect(loc).toHaveCount(n)` |
| sleep waiting for a JS value | `await page.waitForFunction(...)` |
| sleep waiting for a non-DOM value | `await expect.poll(() => …).toBe(x)` |
| sleep around a flaky block | `await expect(async () => {…}).toPass()` |
| sleep after a fetch-triggering click | `await page.waitForResponse(...)` |
| sleep after navigation | `await page.waitForURL(...)` |
| `waitForLoadState('networkidle')` | a web-first assertion on rendered content |
| **sleeping past a debounce** | **`page.clock`** — `install()` before `goto`, then `runFor` / `fastForward` / `setFixedTime` |

**Change the helper once, not the call sites.** If N tests sleep through the same helper, fix the
helper. If the app has no quiescence signal to wait on, **add one** — a single `data-busy` attribute
toggled around render work is a smaller change than N test edits and it makes the tests honest.

**The one legitimate exception** is proving something *does not* happen; `toBeHidden()` returns the
instant it is hidden and proves nothing about staying hidden. Fast-forward the clock instead. If
you truly cannot, one bounded sleep, in one place, with a comment saying why.

Disable animation three ways, in order: `animations: 'disabled'` on screenshot assertions (already
the default there, and not on plain `page.screenshot`) · `reducedMotion: 'reduce'` in config · an
injected stylesheet zeroing every duration and delay, in an `auto: true` fixture so nobody has to
remember it.

**Profile before budgeting the win.** If a helper's sleep arithmetic does not match its measured
share of the suite, it is doing something besides sleeping — find out what before promising a
saving.
## 2 · Law 5 in detail — parallelism

**Fix the waits before tuning concurrency.** Sleeping processes cost no CPU, so ten workers on two
cores looks free on a sleep-bound suite and is *slower* once the work is real. Doing these in the
other order produces a number that becomes wrong the moment the waits are fixed.

- Per-worker temp tree keyed on **`parallelIndex`**, never `workerIndex` — the latter climbs
  forever and leaks a directory per worker restart.
- Build the artifact **once per worker**, not once per test. Same for database seeding.
- One server per worker on `basePort + parallelIndex`, from a worker-scoped fixture. A single
  shared `webServer` is right for one worker and wrong for several.
- Reuse auth via `storageState`, ideally from an API login rather than a UI one. If tests mutate
  account state, cache per worker.
- Lanes may share a machine; **they may never share a mutable root.** Anything a test writes, that
  test creates.
- `workers: '50%'` so a laptop scales up and a small container does not thrash. Sweep the count and
  stop at the first diminishing return — there is no formula.
- Split any single file that exceeds ~90 s. One long file is the critical path for every runner and
  leaves the other workers idle.

**Retries are a measurement tool, not a fix.** Set `retries: 0` locally — you want to see the
flake. A race between render and assertion is also a race a user can lose; retrying until green
deletes the signal and keeps the defect. Use `--fail-on-flaky-tests` so "flaky" is not a silently
tolerated third state. Quarantine by tag, with a date and an issue on every quarantined test, and
delete anything quarantined more than 30 days — a quarantined test nobody fixes is a test you do
not have, plus maintenance.

Artifacts on failure only: `trace: 'on-first-retry'`, `video: 'retain-on-failure'`,
`screenshot: 'only-on-failure'`. `trace: 'on'` is a real tax across a whole suite.
