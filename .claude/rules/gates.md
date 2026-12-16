---
paths:
  - "gates/**"
description: Rules for authoring and changing the verification harness. Loads only when a gate file is open.
---

# Gate-authoring rules

Each one is here because it already went wrong in this repo.

- **A gate's result is its stdout, never its exit code.** If you brief a subagent to "report only
  the failing tests", it silently discards findings from every gate that prints and exits 0.
  Return the full stdout.
- **Never hardcode a list of known-good names inside a gate.** Derive it, or key on structure.
  This codebase has been bitten four times. If a check reports something you believe is
  legitimate, fix the derivation, not the finding.
- **Calibrate every new check against a deliberately broken build**, and calibrate **per case**,
  not per gate — a gate at 2/5 reads identically to one at 5/5 until each case is exercised
  alone. A behaviour case must break the *rendered page* and refold, never only the source.
- **`EXPECTED_CHECKS` moves in the same edit that adds or retires a check.** A mid-suite exception
  truncates the run and reports the checks it reached as the whole gate — "151/152 passed" once
  hid 221 assertions that never ran.
- **A gate covers only its `ROUTES` list, and the list must cover states, not addresses.** A quiz
  step, an opened fold, an empty state and a purged image are surfaces no hash lands on. Retiring
  or adding a route means editing every gate's list in the same edit.
- **Prefer geometry and interaction assertions over presence checks.** A signal shown twice needs
  an assertion naming the place it means.
- **Flatten rendered text by stripping tags to spaces.** `innerText` skips collapsed `<details>`;
  `textContent` glues adjacent elements together and silently kills every `\b` in your pattern.
- **When a feature is deliberately removed, retire or invert its assertions in the same edit.**
  A fixture that outlives its feature is a false gate.
- **Time-dependent behaviour is simulated by injecting the clock**, never waited for.
- **Do not optimise by deleting coverage.** A faster gate that checks less is not a faster gate.
  If a check has stopped earning its place, say which and why and let Nicholas rule.

## Sleeps

`waitForTimeout` is **67.5 % of `verify_v8`** (measured 29 July 2026). A fixed wait survives only
where the thing waited for is genuinely unobservable — an animation settling, a debounce — and
then it carries a one-line comment naming what it waits for and why no condition exists.
Everything else is `waitForSelector`, `waitForFunction`, or a web-first assertion.

Converting a wait is the highest-risk edit in this harness: a wait that was accidentally
load-bearing becomes a flaky check, and a flaky check in a 455-assertion suite is worse than a
slow one. Acceptance is not "it is faster" but **"it is faster and it still finds what it found
before"** — run against a deliberately broken build and confirm it still fails, then three times
clean and confirm three identical results. **The assertion count must not move.**

## Isolation

`BSI_ROOT` points a gate at a copy of the package. **Lanes may share a machine; they may not
share a mutable root** — every `cal_*` suite rewrites the 10 MB preview mid-run. Five files ignore
`BSI_ROOT` and always hit the canonical root: `_probe_nick`, `_probe_quiz`, `_probe_res_admin`,
`_probe_tpl`, `_shot_rev`.

## Timing anything

`gates/_timing/` instruments a run without editing a gate file:
`node --import ./gates/_timing/hook.mjs gates/<gate>.mjs` with `BSI_TIMING_OUT` set. Overhead
0.33 %. **Calibrate the instrument too** — it has already failed twice by recording almost
nothing and completing normally, which looks like a finding rather than a failure.
