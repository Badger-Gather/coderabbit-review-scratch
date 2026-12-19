# Language checks

Run the whole suite against a site (or the kit itself):

```
node language/checks/run-language-gates.mjs <target-dir>
```

The suite also runs as part of the standard gate run (`gates/run-gates.mjs` invokes this runner), so it no longer depends on anyone remembering the separate command.

Every check **reports and never blocks**, with one exception: `locked-files` is a hard gate, and the runner's exit code is its result. A style finding is a work item for the handover; a silent Class L change is a stop. Findings name their fix (errors carry their fix).

## The checks

| Check | What it does | Catches |
|---|---|---|
| Vale (house style, `vale/`) | The free Vale CLI with the BadgerGather style — 10 rules generated from the registry's `avoid` fields plus the V8 filler/intensifier lists. Dev-time only, offline. The runner resolves the binary from the kit's tooling locations, in order: `$VALE_BIN`, `vale/bin/vale` beside the config, `~/.local/bin/vale` (the documented install), then PATH — and prints the resolved path and version when it runs. If no binary works, the runner prints a banner stating the lint **did not run**: a non-run is reported loudly, never as a quiet skip (from 3–9 December 2026 the binary was installed nowhere and the lint silently never executed; RESULTS.md records both eras). | Avoided terms, British spellings, filler, intensifiers, clinical terms for peer support, absolute security claims, "staging", "click here", heading case. |
| `undefined-variables` | Every `{{variable}}` used in a pattern is declared in its Variables field; every variable used in a target's templates/content (`.html`, `.json`) is declared by some pattern. | A message shipping with a raw `{{amount}}` or a silently empty slot. |
| `placeholder-integrity` | Template↔values matching for the kit's own template systems (builder templates/sections/components against the builder's substitution chain; the invoice template against render.mjs's `tokens`), in both directions, plus a rendered-literal scan of built pages for unrendered `{{variable}}`/`{variable}` text. Ported in shape from Connect's `gates/placeholders.mjs`. | A template variable with no supplied value rendering literally, a supplied value orphaned by a rename (the number silently vanishes from the sentence), a literal `{day}` on a built page. |
| `hardcoded-text` | For a Tier 1+ site, visible strings in pages that resolve to neither the content source nor a `data-edit-key` line. | New text bypassing the language system — and usually the editing system too. Runs with the editability gate's report, not instead of it. |
| `product-names` | Known wrong names/casings (registry cluster 5) over all text files, including config Vale does not read. Files that record the wrong terms as data (registry, checks, decision register) are excluded by path. | "Badger Gathers", "Badger Spill", "Support Badgers", "BSS Intranet". |
| `doc-references` | Quoted candidate control/screen names in `docs/` that match no component, registry term, pattern, or navigation label. Hits are **candidates** for human verification, not verdicts. | Documentation describing renamed or removed interface elements (decisions R-10/R-11). |
| `locked-files` | **Hard gate.** Class L files in the target's manifest exist, carry the marker matching the manifest's version + approval reference, and — in a git tree — have not changed since HEAD without a version bump. The manifest belongs to the target (a site's `language/locked-files.json`; the kit's own manifest applies only when the target is the kit). No manifest = no Class L files declared = pass with a note. | The silent legal/crisis-text edit (SENSITIVE.md H5). |
| `volunteer-links` | Anchors in volunteer-mail templates (path names the file as volunteer mail) whose target is neither an email address nor one of the product's own domains (declared in the target's `volunteer-mail.json`). | An outside web link made clickable in volunteer mail (EMAIL.md §9). |

## Tests

`placeholder-optional.test.mjs` (run: `node --test language/checks/placeholder-optional.test.mjs`) pins the placeholders-are-optional rule (STYLE-GUIDE §4 / EMAIL.md / EDIT-LAYER-CONTRACT: placeholders are information, never a save gate) the way SPILL's `test/email-optional-vars.test.mjs` pins it there: a pattern's wording with every placeholder removed is reported clean by the gates, saves into a built site's content source, and renders on the built page — with a control proving the gates do report an undeclared placeholder, as a report, never a refusal.

## Mechanical vs editorial — the honest split

- **Mechanical (machines check, humans read the report):** avoided terms, name errors, capitalisation, variant consistency, undefined variables, hardcoded text, locked-file changes, doc references to absent controls, missing pattern fields.
- **Editorial (humans decide; machines may flag candidates):** tone fit per product, whether a section earns its place, whether an error message's remedy is the right remedy, warmth calibration in SPILL and Public, any Class O statement's accuracy, all Class L substance. No check auto-rewrites anything, at any severity — and nothing auto-rewrites legal, sensitive, or approved product-specific text.

## Exceptions

One file per site: `language-exceptions.json` in the site root (the kit's own is `exceptions.json` beside this README). Format:

```json
{ "id": "exc-001", "check": "product-names", "path": "docs/history/**", "reason": "Quotes the organisation's former name in a dated historical record.", "reviewDate": "2027-03-01" }
```

Every entry names the check, a path glob, the reason, and a review date. An entry past its review date suppresses nothing and is itself reported by the runner. Vale inline disables are permitted only with the reason in the same comment. **The warning budget is a design constraint:** if a rule fires constantly on good text, the rule is wrong and is fixed or removed — the system protects its own credibility. The house style is capped at 25 rules; v1 ships 10.

## Results

Each run against the kit and the choir scaffold is recorded in `RESULTS.md` in this folder, honestly — skips and noise included.
