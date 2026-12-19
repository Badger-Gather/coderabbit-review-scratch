# Tests — Playwright harness

One tool: Playwright (dev-only). The **gallery is the fixture** — the pages Nicholas inspects are the pages under test; there are no separate test copies.

## Run

```
cd tests && npm install   # once
npx playwright test       # structural + functional + axe + visual baselines
```

Layers, cheapest first (proof matches the size of the change):

1. **Structural checks** — `gates/run-gates.mjs` and the builder/editing checkers (seconds; run always).
2. **This suite** — axe scan per gallery page (WCAG 2.0/2.1/2.2 A/AA tags), a visual baseline per component per width (desktop 1280, mobile 390), aria snapshots for interactive components, and functional journeys for each component's behaviour.
3. **Site suites** — each consuming site carries its own `tests/` scaffold (builder-generated) for its real workflows.
4. **Site-page rendered proof** — `site-pages/` in this folder: every page of a consuming site rendered at desktop and phone widths against a stored visual baseline, plus a mechanical overflow check (no element past its container or the viewport, no clipped content). A site adopts it with one manifest (`site-pages.json` in the site folder) and runs it in its own test pass; the run is QUALITY-GATES #5's evidence for the pages it covers. See `site-pages/README.md`.

## Baseline governance (absolute)

- A visual baseline changes **only** in a commit whose message names the visual change it accepts. Never run `--update-snapshots` to make a failing test pass.
- Baselines are generated in **one pinned environment**: this kit's Playwright 1.65 Chromium on the kit machine. Rendering differs across platforms and Playwright encodes the platform in baseline filenames — a baseline from another platform must not be committed.
- A baseline diff is reviewed **as images** before acceptance (the visual self-review rule applied to tests).
- Axe is a floor, not proof: the manual accessibility layer (WORKFLOWS #9) still applies.

## Results

The latest run for this kit version is recorded in `RESULTS.md`, regenerated at each kit tag.
