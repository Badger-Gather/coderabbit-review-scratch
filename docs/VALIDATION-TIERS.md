# Validation tiers — proof matches the size of the change

Three standard commands (`gates/validate.mjs`), built from the kit's existing checks. Every tier reports and never blocks; the hard gates stay where they have always been — human approval for visual change, editability of shipped content, and security evaluation (QUALITY-GATES #4/#8/#14), plus the language system's locked-files gate, which keeps its own hard exit inside its runner.

| Tier | Command | Runs | Time (measured, refinement Pass 12) | Required for |
|---|---|---|---|---|
| 1 — Fast | `node gates/validate.mjs fast` | Registry↔disk↔schema↔gallery↔tests agreement · token discipline over all components · every demo spec validated · language checks on the kit | ~2 s | Every change, before commit |
| 2 — Site | `node gates/validate.mjs site <site-dir>` | The site's full gate set (editability, secrets, drift, token discipline) + the language checks against the site | ~5–10 s per site | Any change to a site, its spec, or a component the site uses |
| 3 — Full | `node gates/validate.mjs full` | Tier 1 + the Playwright gallery suite (axe on every component page, desktop + mobile baselines, interactive journeys) | ~2 min | Any component or token change; any visual change (with the baseline rule below); a release candidate |

## The baseline rule (unchanged, absolute)

A visual baseline changes only in a commit whose message names the visual change it accepts. Tier 3 failing on a baseline is information, not an instruction to regenerate: either the change was intended (regenerate, and name it in the commit) or it was not (the code is wrong, not the picture).

## Which tier for which job

- **Wording or content change** in a component README, a fragment, or a demo: Tier 1, plus Tier 2 for each affected site.
- **New component**: Tier 1 (the registry check forces the registry, schema, gallery, and tests to agree), then Tier 3 for its first baselines.
- **Token or theme change**: Tier 3 — baselines are the proof.
- **Builder change**: Tier 1 + rebuild one demo of each shape (template site, sections site, editor site) + Tier 2 on each.
- **Release candidate**: Tier 3 + Tier 2 on every site in `sites/` + Nicholas's visual approval of the preview set. Nothing here replaces that approval.
