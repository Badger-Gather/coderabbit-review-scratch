# Feels fast — §8b in full

Perceived speed, measured. The body carries the two assertions and the back/forward headline; everything
below is the battery that follows from them.

## (a) A budget per route, ratcheted

Record every route's measured navigation time in a baseline file **with its date and the machine**; fail on
a regression past a set percentage or on any route over an absolute ceiling. Ratchet *down* when a change
improves it, **never up to make a red run green**. Measure with `performance.mark()` in the browser and read
the mark — never by sleeping, and never by wall-clocking the test, which measures the framework.

## (b) The shape of the curve

Render a route at two element counts — say 50 and 500 — and assert the time ratio is roughly linear. A 10×
input costing 10× is fine; costing 100× is a defect however fast the small case was. Evidence:
`references/cases.md` §16, where a page took **15.5 s** to open because an edit layer serialised a growing
map once per stamped element, 934 times, and one moved line took it to **0.40 s** — while every other route
had been comfortably under budget for weeks. *Any per-item work that touches a whole-collection structure is
the same bug wearing a different hat.*

## The back/forward battery — drive it on EVERY route

Assert each of these, not a sample:

- rendered content matches a direct visit, with the same assertions on both paths (correct forward and
  blank on back is the classic failure);
- **scroll position restored** on back and not on a fresh visit, with `history.scrollRestoration` set
  deliberately rather than inherited, and the choice asserted;
- back after an edit does not silently discard it, and back into a form restores what was typed;
- back does not re-run a mutation;
- forward after back lands on the same state, not one further on;
- back from a deep route lands on the previous route, not home — a fallback home is a `Navigates` finding
  and a `Feels fast` finding at once;
- **back after signing out shows the sign-in page, not cached private content**;
- rendering on `popstate` is inside the same budget as a click.

## Interaction responsiveness, not just navigation

The Core Web Vital is **INP** — Interaction to Next Paint, which replaced FID in March 2024: good ≤ **200
ms**, poor over 500 ms, at the 98th percentile of interactions. Assert it on the interactions that matter,
and assert **no long task over 50 ms** during a route change via `PerformanceObserver` on `longtask` — a long
task is what makes a click feel dead even when the total is under budget.

**Quote the machine with every figure and compare only same-machine before-and-after.** A container is
typically slower than a laptop; the ratios hold and the seconds do not.
