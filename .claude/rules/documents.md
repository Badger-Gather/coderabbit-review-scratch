---
paths:
  - "README.md"
  - "CLAUDE.md"
  - "docs/ARCHITECTURE.md"
  - "docs/BUILD-AND-DEPLOY.md"
  - "docs/CHECKS.md"
  - "docs/PREVIEW-STANDARD.md"
  - "docs/DECISIONS.md"
  - "docs/WORK.md"
description: Rules for the authoritative documents. Loads only when one is open.
---

# The authoritative documents

- **The set is closed.** `tools/docs_budget.py` holds the list and fails if a document appears at
  the top level that nothing declared. Adding a seventh governing document is a decision made in
  that file and in `README.md`'s table, in the same commit — not something that happens by writing
  a file.
- **Authoritative for decisions, only indicative for implementation.** Grep the source before
  building on anything a document claims about the code.
- **A figure in a document is a claim about the moment it was written.** Carry the date with the
  figure, or do not carry the figure. Anything countable belongs in `MAP.md`, which is generated.
- **Correct in place; do not silently delete.** When a measurement overturns a claim, strike the
  claim and put the correction beside it, so the record of what was believed survives.
- **`archive/INDEX.md` names what is history.** History may be read for evidence and may never be
  cited as a rule. It names history rather than holding it — the files are in git at `38ee886` — except
  the dated folders of what was retired on purpose since 13 September 2026, which it lists.
- **Nothing shipped reads as unfinished.** Provenance statements and honest-limit statements are
  facts about the system and stay. "This section is a draft" is a confession and does not ship.
