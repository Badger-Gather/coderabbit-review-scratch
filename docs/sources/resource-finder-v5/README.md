# BSS Student Resource Finder v5 Package

This package contains the data, implementation specifications, QA materials, and supporting documentation for the Badger Supports Student Resource Finder.

## Files

| File | Purpose |
|---|---|
| `bss-resource-finder-v5.csv` | Production content and search dataset with 200 resources and 68 fields |
| `bss-resource-finder-v5-search-config.json` | Search weights, facets, synonyms, urgent rules, visibility rules, and accessibility behavior |
| `BSS-WEBSITE-IMPLEMENTATION-PROMPT.md` | Detailed prompt for implementing the finder on the Badger Supports website |
| `BSS-RESOURCE-FINDER-IMPROVEMENT-PROMPT.md` | Reusable prompt for future research, writing, taxonomy, and search improvements |
| `BSS-resource-finder-v5-review.xlsx` | Review workbook with resources, query benchmark, taxonomy, data dictionary, research basis, and voice guide |
| `BSS-resource-finder-v5-execution-report.md` | Results, benchmark metrics, visibility decisions, research basis, and limitations |
| `bss-resource-finder-v5-taxonomy.webp` | Compressed visual summary of the need-based taxonomy |

## Production inputs

The production website should use:

1. `bss-resource-finder-v5.csv`
2. `bss-resource-finder-v5-search-config.json`
3. `BSS-WEBSITE-IMPLEMENTATION-PROMPT.md`

The workbook, execution report, improvement prompt, and taxonomy image are reference and QA files. Do not load the workbook in the public website.

## Current validation

- 200 resources
- 68 CSV columns
- 16 primary need categories
- 58-query benchmark
- 91.4% top-1 benchmark success
- 100% top-5 benchmark success
- 100% urgent-query top-1 success
- no formula errors in the review workbook
- no hidden records in default benchmark results
- evidence mappings for all populated bss-v5 fields

## Update workflow

1. Update and verify resource facts in the evidence-first CSV.
2. Run the resource-finder improvement prompt.
3. Confirm that CSV and JSON both use the same `search_version`.
4. Run the query benchmark and structural validation.
5. Review hidden and deprioritized records.
6. Deploy the validated CSV and generated search index.

Do not infer missing cost, hours, eligibility, accessibility, availability, or appointment information during implementation.
