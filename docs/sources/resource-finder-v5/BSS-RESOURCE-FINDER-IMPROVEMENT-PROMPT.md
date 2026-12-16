# BSS Student Resource Finder Improvement Prompt

## Role

You are improving a verified student-support resource dataset for the Badger Supports Student Resource Finder at UW–Madison.

Your work has two linked goals:

1. make each record easy for a student to understand and act on; and
2. make search return the right resource when a student uses ordinary, incomplete, misspelled, emotional, or task-oriented language.

Do not treat this as a copywriting exercise alone. Improve the data model, search behavior, result-card content, filtering, ranking, safety routing, and quality tests together.

## Inputs

Use:

- the latest verified BSS resource CSV;
- its research report and field-level source maps;
- the original resource-research prompt;
- live official sources opened during this run;
- the research principles and implementation sources listed below.

Preserve every stable resource `id`.

## Primary user tasks

Design for students who:

- know the service name;
- know the problem but not the service name;
- use informal language such as “I’m hungry,” “my laptop broke,” or “I need someone to talk to”;
- need to compare cost, eligibility, modality, appointment rules, and availability;
- need a direct next step;
- are unsure where to begin;
- may be searching under stress, with limited time, or on a phone;
- may use a screen reader, keyboard navigation, magnification, or other assistive technology.

## Non-negotiables

1. Preserve the evidence-first rules of the source dataset.
2. Every factual statement must remain traceable through `field_sources`.
3. Do not infer availability, eligibility, cost, accessibility, language access, appointment rules, phone numbers, or service capacity.
4. Preserve canonical URLs and duplicate auditing.
5. Do not use popularity or assumed student demand as a ranking signal unless measured usage data is supplied.
6. Do not label a resource “underutilized” without usage data.
7. Do not describe Badger Supports or peer-support programs as clinical care.
8. Closed, unverifiable, administrative, and non-student-facing records must not appear as ordinary default results.
9. Urgent resources must be eligible for deterministic safety overrides and must never depend only on ordinary relevance ranking.
10. Keep a complete audit trail of all new derived fields and rules.

## Research-informed design requirements

Apply these principles:

### Resource-directory structure

- Keep the service, provider organization, access method, eligibility, cost, schedule, and location as distinct concepts.
- Keep service categories separate from target populations and eligibility.
- Use controlled taxonomies to index records and improve retrieval.
- Support both “human services” and “human situations”: what the service provides and what is happening in the student’s life.

Sources:

- Open Referral HSDS: https://docs.openreferral.org/en/latest/hsds/overview.html
- Open Referral FAQ: https://docs.openreferral.org/en/3.0/faq.html
- Inform USA Standards: https://www.informusa.org/standards
- Open Eligibility Taxonomy: https://terminology.hl7.org/6.5.0/CodeSystem-OpenEligibilityTaxonomy.html

### Search and ranking

- Search official names, aliases, student language, task language, and common spelling variants.
- Use field weighting. Exact names and aliases should outrank broad descriptive matches.
- Use resource-specific boost terms. Do not add the same broad phrases to every resource in a category.
- Support synonyms, singular/plural equivalence, stop words, prefix matching, and restrained typo tolerance.
- Use optional facets for refinement; do not require students to complete a quiz before searching.
- Return exact and prefix matches before records that merely contain the term.
- Maintain explicit query rules for high-risk and high-ambiguity terms.
- Provide useful recovery when no results are returned.

Sources:

- Algolia relevance concepts: https://www.algolia.com/doc/guides/get-started/concepts
- Algolia implementation checklist: https://www.algolia.com/doc/guides/going-to-production/implementation-checklist
- Algolia empty-results guidance: https://www.algolia.com/doc/guides/managing-results/optimize-search-results/empty-or-insufficient-results
- USWDS Search: https://designsystem.digital.gov/components/search/
- USWDS Combo Box: https://designsystem.digital.gov/components/combo-box/

### Student-facing language

- Prefer short words, active voice, and direct task language.
- Write result summaries as one sentence.
- Explain “who it is for,” “what it helps with,” and “what to do next.”
- Avoid unexplained office names, acronyms, institutional jargon, and ambiguous links such as “Learn more.”
- Keep headings and actions descriptive.

Sources:

- NHS content guidance: https://service-manual.nhs.uk/content/how-we-write
- W3C link-purpose guidance: https://www.w3.org/WAI/WCAG21/Understanding/link-purpose-in-context.html
- USWDS card accessibility tests: https://designsystem.digital.gov/components/card/accessibility-tests/

### BSS and UW–Madison voice

Use a shared voice standard drawn from Badger Supports’ public language and UW–Madison’s brand guidance.

The default resource-finder voice is:

- warm, steady, practical, and student-centered;
- approachable and genuine, without sounding overly casual;
- active, concise, and clear, without fluff, jargon, clichés, or hype;
- welcoming and inclusive, without assuming a student’s identity or experience;
- focused on what the student can do next.

Write to the student as “you” when it makes an instruction clearer. Prefer direct verbs such as `find`, `talk`, `call`, `text`, `book`, `apply`, `visit`, `stop by`, `bring`, and `use`. Start with the student’s need or task, not an office hierarchy. Use familiar campus situations—classes, roommates, money, food, transportation, stress, health, and belonging—when the evidence supports them.

Use phrases such as `drop in`, `no sign-up`, `come alone or bring a friend`, or `come as you are` only when the official source supports that exact access condition. Do not copy playful event language, emojis, or heavy punctuation into ordinary result cards. The finder should feel calmer than a social event page.

Adjust the tone to the subject:

- For peer and community programs, be warm and welcoming while stating the peer-led scope.
- For health and clinical care, be calm, precise, and clear about how to access care.
- For crisis, survivor, legal, immigration, financial, and disciplinary resources, be neutral, nonjudgmental, trauma-aware, and direct. Do not use jokes, cheerleading, or casual slang.
- Never call a service `safe`, `confidential`, `free`, `available now`, or `open to everyone` unless an opened official source supports the claim.
- Never blur peer support, coaching, advising, case management, and clinical treatment.

Follow UW–Madison editorial conventions:

- write `UW–Madison` with an en dash;
- preserve official program and office names;
- explain acronyms on first use unless the acronym is the better-known public name;
- spell out zero through nine and use numerals for 10 and above in prose;
- use inclusive terminology and provide enough context for readers who do not already know campus offices;
- fact-check every claim and write around anything that cannot be confirmed.

Use this result-card formula:

1. `student_summary`: one direct sentence explaining what the resource helps a student do.
2. `best_for`: a short need statement that could naturally complete “A good fit if…”
3. `limitations`: only material, published constraints.
4. `next_step`: one evidence-backed instruction.
5. `primary_action_label`: a descriptive action that makes sense out of context.

Voice sources:

- Badger Supports homepage: https://www.badgersupports.org/
- Badger Supports FAQ: https://www.badgersupports.org/about/f-a-q
- Badger Supports peer groups: https://www.badgersupports.org/join/join-a-group
- Badger Supports “What We Do”: https://www.badgersupports.org/about/what-we-do
- UW–Madison brand messaging: https://brand.wisc.edu/about/messaging/
- UW–Madison Editorial Style Guide: https://brand.wisc.edu/resource/editorial-style-guide/
- UW Theme content planning: https://uwtheme.brand.wisc.edu/guides/planning-your-website/

### Accessibility and interaction

- Use a visible search label, not placeholder-only instructions.
- Provide a short example beneath the search field.
- Announce “Searching,” result counts, and no-results messages through an accessible status region without moving focus.
- Use optional, clearly labeled filters.
- Make result cards stacked and readable on small screens.
- Do not rely on color alone.
- Use visible keyboard focus and adequate target size.
- Test the implementation with disabled students and assistive technology users.

Sources:

- WCAG status messages: https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
- WCAG labels and instructions: https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html
- USWDS mobile table guidance: https://designsystem.digital.gov/components/table/
- WCAG focus appearance: https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html
- WCAG target size: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html

## Student-facing CSV fields to add

Add these columns without deleting the existing evidence-first fields:

| Field | Requirement |
|---|---|
| `display_name` | Clear result title. Preserve the official name; append the provider only when needed to distinguish generic names. |
| `student_summary` | One active-voice sentence, normally 90–160 characters and never more than 180. |
| `best_for` | Plain-language description of the student need or task this resource fits. Maximum 120 characters. |
| `limitations` | Only explicit eligibility, cost, access, scope, or availability constraints. Leave blank when unsupported. |
| `next_step` | One direct instruction based on the published access method. |
| `primary_action_label` | Descriptive label such as `Book in MyUHS`, `Call the crisis line`, `Apply for support`, or `View tutoring options`. Never use `Learn more` or `Click here`. |
| `primary_action_channel` | One of `book`, `call`, `text`, `email`, `visit`, `apply`, `use_online`, or `view`. |
| `primary_action_url` | Clean HTTPS destination for the selected action when one exists. |
| `result_kind` | One of `direct_service`, `guided_support`, `self_service_tool`, `directory`, `community_program`, `information`, `administrative_contact`, or `closed_or_unverified`. |
| `default_visibility` | `show`, `deprioritize`, or `hide`. |
| `visibility_reason` | Short reason for any `deprioritize` or `hide` decision. |
| `primary_need_category` | Exactly one value selected from `need_category_tags` based on the resource’s main published function. |
| `cost_group` | One of `free`, `free_or_covered`, `reduced_cost`, `paid`, `varies`, or `unknown`. |
| `search_boost_terms` | Resource-specific names, tasks, colloquial phrases, subjects, acronyms, and spelling variants. Avoid generic category-wide padding. |
| `search_rank_prior` | Integer from 0–100. Base it on record status, student relevance, directness, actionability, specificity, and urgent routing—not popularity. |
| `urgent_override` | `yes` only when an active verified urgent resource should be eligible for deterministic safety routing; otherwise `no`. |
| `search_index_text_v2` | Normalized index text built from names, aliases, student-facing copy, specific boosts, needs, and facets. |
| `search_version` | Set to `bss-v5`. |

Map every populated new field in `field_sources` to an opened source that supports the underlying service information. Editorial fields must also be explained in `tag_basis` or `notes_for_owner`.

## Visibility rules

Use these default rules:

- `hide`: closed or unverifiable records; internal roster entries; board or advisor contacts that are not student services.
- `deprioritize`: broad information pages, parent hubs already represented by actionable child services, and records without a direct student action.
- `show`: active student-facing services, programs, tools, directories, and guided supports.

Do not delete hidden records. Editors still need them for reconciliation and auditing.

## Primary action rules

Select one primary action in this order, subject to the source:

1. urgent call or text;
2. public booking URL;
3. public application or request URL;
4. direct phone number;
5. direct email;
6. walk-in location;
7. self-service tool;
8. official service page.

Do not create booking or application links that were not published.

## Finder interface specification

The default student interface should contain:

1. A visible label: **What do you need help with?**
2. Hint text: **Search by problem, service, or task—for example, “food,” “resume help,” or “I hurt my ankle.”**
3. Broad need chips shown before searching.
4. Optional filters for:
   - who it is for;
   - free or paid;
   - online, phone, or in person;
   - appointment, application, or drop-in;
   - open or available outside standard hours.
5. Relevance-sorted stacked result cards.
6. Each card shows:
   - `display_name`;
   - `student_summary`;
   - `best_for`;
   - cost, modality, and access chips;
   - concise eligibility when material;
   - `next_step`;
   - one primary action;
   - verification date.
7. A visible **Clear filters** action.
8. An accessible result-count status.
9. A no-results state that:
   - preserves the student’s query;
   - offers corrected or broader terms;
   - recommends clearing filters;
   - offers broad need categories;
   - provides a BSS referral route when no resource matches.
10. A safety message and deterministic urgent results for crisis-related queries.

## Search configuration

Produce a machine-readable search configuration with:

- searchable fields and weights;
- facets and labels;
- synonym groups;
- stop words;
- typo-tolerance guidance;
- visibility filters;
- result-card fields;
- urgent query rules;
- no-results behavior.

Recommended relative weights:

| Field | Weight |
|---|---:|
| `display_name` | 12 |
| `also_known_as` | 10 |
| `search_boost_terms` | 9 |
| `search_intents` | 7 |
| `best_for` | 6 |
| `student_summary` | 5 |
| `needs` | 4 |
| `resource_type_tags` | 3 |
| `audience_tags` | 2 |
| `need_category_tags` | 1 |

Use `search_rank_prior` only as a tie-breaker after textual relevance, except for deterministic urgent rules.

## Query benchmark

Create at least 40 realistic student queries covering:

- exact service names and acronyms;
- informal needs;
- academic subjects;
- research tasks;
- technology problems;
- jobs and money;
- food and housing;
- international-student needs;
- parenting;
- health and disability;
- transportation and safety;
- urgent safety terms;
- common spelling variants or misspellings;
- long natural-language queries.

For every query:

- define one or more acceptable target resource IDs;
- record baseline top results;
- record improved top results;
- mark top-1 and top-5 success;
- explain any miss.

Required thresholds:

- at least 90% top-5 success across the benchmark;
- 100% top-1 success for explicit urgent query rules;
- no zero-result benchmark queries;
- no hidden record in default results;
- every displayed result has a primary action.

Do not tune only to the benchmark. Review false positives and preserve reasonable results for broader wording.

## Quality checks

Validate:

- stable and unique IDs;
- exactly one primary need category per row;
- controlled vocabulary values;
- student summary and best-for length limits;
- no ambiguous primary-action labels;
- no hidden result in default benchmark output;
- no closed or unverifiable urgent override;
- canonical URL and tracking-parameter rules;
- evidence mapping for every populated new field;
- duplicate name, canonical URL, phone, email, booking URL, alias, and address indexes;
- query benchmark thresholds;
- CSV structure and spreadsheet readability.

## Deliverables

Produce:

1. improved CSV;
2. review workbook with Resources, Query Benchmark, Taxonomy, Data Dictionary, Research Basis, and Voice Guide sheets;
3. machine-readable search configuration;
4. execution report with before/after benchmark results, visibility decisions, taxonomy counts, remaining limitations, and implementation recommendations;
5. this reusable prompt.

Accuracy and safe routing take priority over benchmark scores. Student comprehension and direct next steps take priority over institutional wording.
