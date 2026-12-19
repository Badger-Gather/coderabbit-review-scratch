# Decisions — where each kind lives, and how to find one

One authoritative home per record. Nothing in this index restates a decision; it points at the home and says how the decision is enforced. Search all in-kit records with:

```
node registry/search-decisions.mjs <words>     # e.g. "editing", "helper text", "gate"
```

## The homes

| Record | Home | Covers | Enforcement |
|---|---|---|---|
| Architecture decisions (ADR-001…007) | `docs/adr/` | Versioning/vendoring, the plain stack, the gallery, the test tool, editing tiers, gates, token layers | ADR-005's boundary is architectural; ADR-006 is the gates runner's exit-0 design; the rest bind through WORKFLOWS |
| Design rules R1–R10 | `CHARACTER.md` | What kit output must look like (paper, ink edges, the ledge, display voice, no bars, containment, pairs, pills, theme identity, self-hosted type) | Token layer + component CSS; the token-discipline check reports raw values; visual baselines catch regressions (never auto-approved) |
| Wording decisions R-01…R-20 | `language/decisions/REGISTER.md` | Helper text, voice, per-product rulings from the language audit | `language/STYLE-GUIDE.md` states the standard; `language/checks/` detects the mechanical subset |
| Language patterns (28) | `language/patterns/` | The exact words for recurring situations (payment, forms, notices, access) | Referenced by ID in component content schemas (`components/registry.json`); undefined-variable check keeps patterns internally consistent |
| Error reference registry | `language/error-reference-registry.json` | The E-number classes and entries behind pattern `error.reference` (Nicholas, 4 Dec 2026) | Append-only by discipline (TERMINOLOGY note E-2); a site's tests can verify every rendered error carries a reference |
| Quality gates (14+) | `docs/QUALITY-GATES.md` | The definition of done | `gates/run-gates.mjs` — reports, never blocks; hard gates are human (QUALITY-GATES #4/#8/#14) |
| Component facts | `components/registry.json` | What exists, its variants, content schema, tests | `registry/check-registry.mjs` reports drift between the registry, the disk, the schema, the gallery, and the tests |
| Token contract | `tokens/tokens.md` | The three layers, the type rules, the no-bars rule | `tokens/check-token-discipline.mjs` |
| Composition rules | `docs/COMPOSITION.md` | Contained/open/band, rhythm, archetypes, identity through composition | Design review (WORKFLOWS #8); section fragments are built to it |

## Outside the kit (authoritative there, indexed here so they are findable)

| Record | Home |
|---|---|
| Business decisions for Badger Gather (plans, payments, tax, add-ons) | `~/workspace/badger-gather/DECISION-REGISTER.md` |
| Lessons register (L-01…L-15+) | `~/workspace/badger-gather/kit-discovery/LESSONS-REGISTER.md` until it moves into `docs/lessons/` |
| Research-to-implementation register | `research/REGISTER.md` |
| External research catalog | `research/catalog.json` + `research/SOURCES.md` |

## The rule this index implements

A decision is best preserved by making it hard to violate: where a decision is mechanical, it is encoded (schema, gate, test, token) and the table above names the encoding; where it is judgment, its home carries the examples that teach the judgment (the language register's model pairs are the pattern). A new decision goes in exactly one home, and this index gains a row only when a new *kind* of record appears.
