# BSS Student Resource Finder v5 — Execution Report

Generated 2026-07-28.

## Outcome

The 200-row verified resource dataset was rebuilt as a student-facing search dataset. No resource IDs were deleted or changed. The release adds 18 display, action, visibility, need, cost, and search fields to every row while preserving the evidence-first fields from v4.

The descriptions now use a shared Badger Supports and UW–Madison voice: warm, practical, concise, and student-centered. Peer and community programs sound welcoming; clinical, crisis, survivor, legal, immigration, and financial resources use calmer and more precise language. Badger Supports peer programs remain explicitly separate from therapy and crisis care.

## Benchmark

| Metric | Baseline | bss-v5 |
|---|---:|---:|
| Top-1 success | 43.1% | 91.4% |
| Top-5 success | 55.2% | 100.0% |
| Explicit urgent top-1 success | n/a | 100.0% |
| Zero-result queries | 1 | 0 |

The benchmark contains 58 queries spanning exact names, ordinary student language, long questions, subjects, technology, jobs, money, food, housing, parenting, international-student needs, health, disability, transportation, safety, urgent terms, and misspellings.

All benchmark queries placed an acceptable resource in the top five.

## Voice and result-card changes

- 101 high-use or sensitive resources received a purpose-written student summary.
- All 200 rows received a maximum-180-character `student_summary`, a maximum-120-character `best_for` statement, a direct `next_step`, and a descriptive primary action.
- 9 generic titles were disambiguated with the provider name.
- Vague primary-action labels such as “Learn more” and “Click here” are prohibited.
- Published constraints remain in `limitations`; blank limitations mean no additional constraint was safely derived.
- Claims such as free, confidential, drop-in, or open to everyone are retained only when supported by the row’s verified source.

## Default visibility

| Treatment | Rows | Meaning |
|---|---:|---|
| Show | 170 | Active student-facing service, program, tool, or guided support |
| Deprioritize | 22 | Broad directory, parent hub, or information page shown after actionable matches |
| Hide | 8 | Closed, unverifiable, administrative, governance, or non-service record |

Hidden rows are retained for auditing:

- `mental-health-services-student-advisory-board` — Administrative or governance contact, not a student-facing service.
- `sankofa-behavioral-community-health` — Record status is unverifiable; keep it for reconciliation, not default search.
- `catholic-multicultural-center-food-pantry` — Record status is unverifiable; keep it for reconciliation, not default search.
- `mount-zion-baptist-church` — Record status is unverifiable; keep it for reconciliation, not default search.
- `advisor-uhs` — Administrative or governance contact, not a student-facing service.
- `advisor-board` — Administrative or governance contact, not a student-facing service.
- `directors` — Administrative or governance contact, not a student-facing service.
- `togetherall` — Record status is closed; keep it for reconciliation, not default search.

Deprioritized rows:

- `mental-health-services` — Broad information or directory page; show after more actionable matching services.
- `prevention-services` — Broad information or directory page; show after more actionable matching services.
- `psychology-today` — Broad information or directory page; show after more actionable matching services.
- `inclusive-therapists` — Broad information or directory page; show after more actionable matching services.
- `national-queer-and-trans-therapists-of-color-net` — Broad information or directory page; show after more actionable matching services.
- `bipoc-mental-health-resource-guide` — Broad information or directory page; show after more actionable matching services.
- `off-campus-mental-health-care` — Broad information or directory page; show after more actionable matching services.
- `basic-needs-resources` — Broad information or directory page; show after more actionable matching services.
- `suicide-prevention-and-mental-health-promotion` — Broad information or directory page; show after more actionable matching services.
- `recognize-respond-refer` — Broad information or directory page; show after more actionable matching services.
- `thrive-workshop-series` — Broad information or directory page; show after more actionable matching services.
- `violence-prevention-workshops` — Broad information or directory page; show after more actionable matching services.
- `emergency-support` — Broad information or directory page; show after more actionable matching services.
- `student-mental-health-hub` — Broad information or directory page; show after more actionable matching services.
- `find-tutoring-learning-support` — Broad information or directory page; show after more actionable matching services.
- `wisconsin-scholarship-hub` — Broad information or directory page; show after more actionable matching services.
- `pregnancy-parenting-rights-accommodations` — Broad information or directory page; show after more actionable matching services.
- `campus-lactation-space-map` — Broad information or directory page; show after more actionable matching services.
- `wisconsin-discovery-portal` — Broad information or directory page; show after more actionable matching services.
- `occfr-child-care-search-referrals` — Broad information or directory page; show after more actionable matching services.
- `occfr-family-child-care-programs` — Broad information or directory page; show after more actionable matching services.
- `off-campus-housing-services` — Broad information or directory page; show after more actionable matching services.

## Result kinds

| Result kind | Rows |
|---|---:|
| `direct_service` | 137 |
| `guided_support` | 12 |
| `self_service_tool` | 11 |
| `directory` | 14 |
| `community_program` | 12 |
| `information` | 6 |
| `administrative_contact` | 4 |
| `closed_or_unverified` | 4 |

## Cost grouping

| Cost group | Rows |
|---|---:|
| `free` | 147 |
| `free_or_covered` | 2 |
| `reduced_cost` | 1 |
| `paid` | 0 |
| `varies` | 2 |
| `unknown` | 48 |

`unknown` is intentional when a source does not publish enough information. It must not be displayed as “free.”

## Primary-need taxonomy

| Category | Student label | Rows | Show | Deprioritize | Hide |
|---|---|---:|---:|---:|---:|
| `academic_learning` | Academic help | 15 | 14 | 1 | 0 |
| `research_creation` | Research and creation | 7 | 6 | 1 | 0 |
| `technology_access` | Technology | 8 | 8 | 0 | 0 |
| `career_employment` | Jobs and career | 8 | 8 | 0 | 0 |
| `financial_support` | Money for school | 11 | 9 | 2 | 0 |
| `food_essential_needs` | Food and essentials | 32 | 30 | 0 | 2 |
| `housing` | Housing | 3 | 2 | 1 | 0 |
| `transportation` | Transportation | 6 | 6 | 0 | 0 |
| `physical_health` | Physical and sexual health | 15 | 15 | 0 | 0 |
| `mental_emotional_health` | Mental and emotional health | 39 | 26 | 10 | 3 |
| `safety_survivor_support` | Safety and survivor support | 15 | 13 | 2 | 0 |
| `legal_rights` | Legal help and rights | 8 | 8 | 0 | 0 |
| `identity_belonging` | Identity and belonging | 18 | 18 | 0 | 0 |
| `disability_access` | Disability and access | 2 | 2 | 0 | 0 |
| `parenting_child_care` | Parenting and child care | 8 | 4 | 4 | 0 |
| `navigation_general` | Not sure where to start | 5 | 1 | 1 | 3 |

Every resource retains secondary need tags but receives one `primary_need_category` for the first level of browsing.

## Duplicate audit

| Index | Suspected groups |
|---|---:|
| Display name | 0 |
| Canonical URL | 1 |
| Phone | 7 |
| Email | 4 |
| Booking URL | 1 |
| Address | 9 |

These are audit signals, not automatic merge decisions. Shared phones, addresses, or booking portals can be legitimate.

## Research applied

- [Open Referral HSDS](https://docs.openreferral.org/en/latest/hsds/overview.html) supports keeping services, organizations, locations, access, eligibility, and schedules distinct.
- [Inform USA Standards](https://www.informusa.org/standards) supports controlled taxonomy and resource-retrieval quality practices.
- [Open Eligibility](https://terminology.hl7.org/6.5.0/CodeSystem-OpenEligibilityTaxonomy.html) supports indexing both service types and human situations.
- [Algolia relevance guidance](https://www.algolia.com/doc/guides/get-started/concepts) informed weighted fields, synonyms, typo tolerance, and benchmark testing.
- [USWDS search guidance](https://designsystem.digital.gov/components/search/) and [WCAG status-message guidance](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) informed labels, result updates, filters, and no-results behavior.
- [UW Theme content planning](https://uwtheme.brand.wisc.edu/guides/planning-your-website/) says to organize content around what users need to know and do, put important content first, and use plain language.
- [UW–Madison brand messaging](https://brand.wisc.edu/about/messaging/) defines an approachable, purposeful, grounded voice that is active, concise, clear, and fact-checked.
- [Badger Supports](https://www.badgersupports.org/) and its [peer-group FAQ](https://www.badgersupports.org/about/f-a-q) informed the warm student voice and the boundary between peer support and clinical treatment.

## Recommended implementation

1. Index the weighted fields from the JSON configuration and use `search_rank_prior` only after textual relevance.
2. Apply urgent query rules before ordinary ranking.
3. Exclude `hide` rows by default; include `deprioritize` rows after matching `show` rows.
4. Render one primary action per card and keep secondary contact details behind an expanded view.
5. Show broad need chips before search, then optional audience, cost, modality, access, and availability filters.
6. Announce searching, result counts, and no-results messages without moving keyboard focus.
7. Collect anonymous no-result queries and clicked-result position; do not infer “underutilization” without actual usage data.
8. Re-run the benchmark after every taxonomy, synonym, or ranking change.

## Remaining limitations

- The benchmark is an editorial test set, not student usability research. Test with a diverse group of UW–Madison students, including disabled students and mobile users.
- `cost_group=unknown` and blank limitations reflect missing published facts, not a service guarantee.
- Live capacity, wait times, same-day availability, and open/closed state can change and require scheduled verification.
- This pass adds a student-facing and search layer; it does not replace the v4 field-level source audit.
