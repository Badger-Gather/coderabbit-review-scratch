# Pattern `search.no-results` — Search with no results

- **Purpose:** a search or filter matched nothing. The wording names the search that produced the emptiness and offers the one action that changes it — clearing or widening it.
- **Used in:** search results, filtered lists and directories (segmented-control and list views).
- **Structure:** (1) the result fact, with the search terms or active filters named; (2) the clearing action.
- **Default wording:**
  - Body: `No results for {{search_terms}}.`
  - With filters: `No {{items}} match the filters you have set.`
  - Action: `Clear the search` / `Clear filters`
- **Variables:** `search_terms` (the reader's own terms, echoed exactly), `items` (registry plural for the list's noun).
- **Tone:** per product; Public follows P1 — the reader's words are echoed back, not corrected.
- **Product examples:** Connect's Resource Finder is the ecosystem's defined-vocabulary model (audit §2.7): every tag has a plain-language label, a definition, and synonyms — a no-results state there can name the tag the reader chose by its label, because the vocabulary exists.
- **Alternatives:** where the underlying list is also empty with no search active, this pattern is not used — that is `state.empty-dashboard`, and the difference is the reader's cause and next action.
- **Accessibility:** the result count is announced politely when results update in place; the clear action's label names what it clears; the echoed terms are text, never only a visual highlight.
- **Common mistakes:** "No results found" with no terms named and no way back; suggesting the reader "try different keywords" without the clear action; showing the empty-dashboard pattern (which promises a first item the reader may not be able to add).
- **Do not use when:** the search itself failed to run (use `service.interruption` — no results is a finding, a failed search is a fault, and the wording must not merge them).
- **Review class:** F.
- **Editable layer:** layer 1 structure; layer 2–3 supply `items`.
- **Approval:** approved with the language system, 3 December 2026.
