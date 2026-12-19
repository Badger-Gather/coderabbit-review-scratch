# Language governance — how the language system changes

Four habits, not a committee. This is one operator's system; the governance below is the smallest set of procedures that keeps wording from decaying back into per-site improvisation. Approved with the language system, 3 December 2026.

## 1. One home per artefact

The registry, the patterns, and the wording decision register live in the kit repo (`language/`, `language/decisions/`), versioned with the kit. A wording fact stated in two places is a defect in the system, whichever copy is right.

## 2. Introducing new terminology

1. Propose the record in `language/TERMINOLOGY.md` (and `terminology.json`) with `status: proposed`, in the full schema — including `history` (why this term, why now) and `mechanical_check` (which machine will watch it, or "none — editorial" with the reason).
2. Approval follows the record's review class (`language/SENSITIVE.md`): F — the kit maintainer; O — Nicholas (or the client organisation's designated approver for client-scoped terms); L — the Class L route.
3. On approval the record flips to `approved` **and its Vale/gate rule is added in the same change**. A term without its check, where a check is possible, is an unfinished change (the corrections-become-checks rule, applied to words).

## 3. Changing established terminology

1. **Impact list first.** Before the change is proposed, list every pattern, site, and document using the old term. The registry's usage references make this a search, not a memory exercise.
2. Nicholas approves the change **and the propagation list** explicitly.
3. The old record is not edited silently: it is marked `deprecated` with `superseded_by` pointing at the new record, so historical text remains interpretable.
4. **Nothing auto-propagates.** A kit wording change reaches a site only through that site's pinned-version bump and its own review — exactly like a component change.

## 4. Adding or revising a content pattern

1. A new pattern is proposed as a complete file under the pattern contract (all fields; a pattern missing a field is not finished). Its `product_examples` are quoted from real product text or marked **[invented]**/**[new]** — never presented as found when they were written.
2. A pattern revision states what changed in the default wording and why, in the pattern's approval line; Class O and L patterns follow their class route.
3. Where a pattern's wording quotes a control's label, it cites the label by reference (the `{{button}}` dependency pattern, decision R-10) — never by retyping.
4. Kit release notes list changed pattern defaults and changed registry records, so "what wording changed in this kit version" is a document, not a diff hunt.

## 5. Distribution and override preservation

- A site keeps a **`language-overrides` manifest** listing every layer-1/2 item it has overridden at layer 3, with the reason.
- On a kit sync: files whose checksums match the old kit version are replaced by the new version; files that diverge are **never overwritten** — they are reported, and the manifest is what the reviewer reads to decide, item by item, whether the override still stands against the new default.
- Client-specific terminology (layer 3) is never overwritten by a kit change. Class L files are outside sync entirely (H5).

## 6. Interface-change hook and cadence

- The kit's page/component workflows gain one step: renaming a control or screen triggers the `doc-references` check across help text and patterns before the change is handed over.
- The registry's `last_reviewed` fields and the exceptions files are read at each kit release (and in the quarterly estate review). Stale records and expired exceptions are report items, not crises.
- Quoted wording is verified before it is used in any decision (R-15/R-20): a proposal that quotes "current" wording quotes it from its owning system, verbatim, or marks it as not yet verified.

## 7. Proposed gate 15 — content review (for QUALITY-GATES.md)

`docs/QUALITY-GATES.md` is **not** renumbered by this change. The following gate is proposed for addition as item 15 at the next approved revision of that file, in the same form as the existing items:

| # | Gate | Evidence | Kind |
|---|---|---|---|
| 15 (proposed) | Content review — the site's wording reviewed in the rendered pages, not only in files | A content review note recording: the rendered wording was reviewed in context; the terminology, hardcoded-text, and doc-reference reports were read; patterns used are listed, with any locally written message named as a candidate pattern or an exception; Class O/L content carries its recorded approval | Both — reports mechanical, the in-context review human, Class L approval a hard gate via the locked-files check |

Until the gate is adopted into QUALITY-GATES.md, this proposal is the operative instruction for language work: no site built on the kit is handed over without the content review note.

## 8. Follow-up integrations (approved design, not yet built)

1. **Gallery content section** — patterns rendered inside their real components in the existing gallery, with a product switcher (corporate / Connect / Public / SPILL), variable stress cases (a 60-character organization name, a five-figure amount, the longest registry plural), and the pattern index as the approval page. The gallery pages become Playwright fixtures (axe + aria snapshots) as component pages already are.
2. **Builder language inputs** — three inputs added to the builder's question set (site tone; client terminology facts recorded as layer-3 registry deltas in `site.config.json`; environment naming fixed from cluster 3), the pattern defaults resolved into a generated site's content source, and the language checks wired into generated sites' check scaffolds.
3. **Validation pass** — the proposal §10.3 five-step validation (corporate site pattern census, choir scoping test, deliberate-error test, locked-content test, residual list) run when items 1–2 land.
