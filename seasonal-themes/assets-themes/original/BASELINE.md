# `original` — the reference, and why it is not a copy

**The Badger Supports Intranet as it was before seasonal theming existed.**
Pinned to commit `7debf082c7d2f5f74497fe8f729350390b7b1595`, 5 September 2026.

## There is no copy of the application here, on purpose

A duplicated `repo/` would answer "what did it look like?" for about a fortnight and
then quietly become a second, wrong answer that somebody eventually edits. Git already
holds the original perfectly:

```bash
git show 7debf082c7d2f5f74497fe8f729350390b7b1595:repo/assets/css/tokens.css
git archive 7debf082c7d2f5f74497fe8f729350390b7b1595 repo | tar -x -C /tmp/original
```

What is here instead is the thing git cannot give you on its own: **a check that the
baseline has not moved.**

## What `BASELINE.json` is

A SHA-256 of every file that defines how this site looks, taken at that commit. Run the
checker and it tells you, file by file, whether the design system today is the design
system seasonal work started from:

```bash
node repo/assets/themes/original/verify-baseline.mjs repo
```

- **All match** — no seasonal work has leaked into the baseline. This is the state the
  seasonal layer is designed to keep, because it changes none of these files.
- **Something differs** — either somebody made a deliberate design change (in which case
  re-stamp the manifest in the same commit, and say why in the message), or a season has
  started editing the site instead of layering over it, which is the failure this file
  exists to catch.

## Why this is worth having

The seasonal layer's whole claim is that it is additive: three hosts, one root attribute,
and a class namespace that appears nowhere else. That claim decays silently. One "just
this once" edit to `components.css` in October is invisible in a diff full of seasonal
files, and next October nobody knows which of the two is the baseline. This turns that
into one command with a yes or no answer.

## Re-stamping, when a design change is genuinely intended

```bash
node repo/assets/themes/original/verify-baseline.mjs repo --write
```

Do it in the same commit as the design change, never as a tidy-up afterwards.
