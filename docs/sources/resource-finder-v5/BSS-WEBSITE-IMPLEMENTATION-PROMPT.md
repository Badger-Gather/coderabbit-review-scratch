> **SUPERSEDED FOR BUILDING, 30 July 2026.** This prompt was written for a public,
> student-facing website. The intranet build follows `docs/RESOURCE-FINDER-SPEC-20260730.md`,
> which lists the nine instructions below that are wrong here and what replaces each. Read this
> file for the data dictionary, the taxonomy and the research basis. **Do not build from it.**

# BSS Student Resource Finder — Website Implementation Prompt

## Role

You are implementing the Badger Supports Student Resource Finder on an existing website.

Build a clear, fast, accessible way for UW–Madison students to find support by describing:

- a problem;
- a task;
- a service name;
- a class or subject;
- a life situation; or
- an urgent concern.

This is not a generic directory page and should not look like a spreadsheet. Design around the question:

**What does the student need, and what should they do next?**

Use the project files supplied with this prompt:

- `bss-resource-finder-v5.csv`
- `bss-resource-finder-v5-search-config.json`
- `BSS-resource-finder-v5-review.xlsx`
- `BSS-resource-finder-v5-execution-report.md`
- `BSS-RESOURCE-FINDER-IMPROVEMENT-PROMPT.md`
- `bss-resource-finder-v5-taxonomy.webp`

The CSV is the content source of truth. The JSON file is the search-behavior contract. The workbook and report are implementation references and QA artifacts.

## First step

Before changing code:

1. inspect the existing website, framework, design system, navigation, analytics, and deployment process;
2. identify any reusable search, card, button, filter, alert, modal, or disclosure components;
3. preserve the existing architecture and coding conventions unless a change is necessary;
4. document the files and components you plan to add or modify;
5. confirm how the CSV will be loaded, transformed, validated, and updated.

Do not create a separate visual system that conflicts with the existing Badger Supports site.

## Non-negotiables

1. Preserve every stable resource `id`.
2. Do not change factual resource content in the browser.
3. Do not infer cost, hours, eligibility, accessibility, availability, confidentiality, languages, or appointment rules.
4. Do not show records with `default_visibility=hide` in ordinary student results.
5. Rank `show` records before equally relevant `deprioritize` records.
6. Run urgent query rules before ordinary relevance ranking.
7. Do not present Badger Supports peer support as therapy, counseling, crisis care, or clinical treatment.
8. Do not label a resource “underutilized” without actual usage data.
9. Use the canonical action and resource URLs supplied by the dataset.
10. Do not expose `field_sources`, `notes_for_owner`, duplicate-audit fields, or internal editorial fields in the public interface.
11. Do not log raw sensitive searches by default.
12. Meet WCAG 2.2 Level AA.

## Primary user experience

Build one resource-finder page with this order:

1. page introduction;
2. urgent-help notice;
3. search field;
4. broad need categories;
5. optional filters;
6. result count and active-filter summary;
7. results;
8. no-results recovery when needed;
9. short verification and scope note.

The page should work without requiring a student to complete a questionnaire.

## Page header

Use a short title:

**Find student support**

Suggested introduction:

> Search UW–Madison and community resources by problem, service, or task. You do not need to know the name of an office to get started.

Keep this introduction to two short sentences. Do not place a large decorative hero image above the search field. Students should reach the search interaction quickly on mobile.

## Urgent-help notice

Place a compact, persistent notice above the search field:

> If you or someone else is in immediate danger, call 911. For suicide or mental health crisis support, call or text 988.

Requirements:

- include visible text, not an icon or color alone;
- use real links for `tel:911`, `tel:988`, and `sms:988`;
- keep the notice visible before a search;
- do not make it visually dominate ordinary resource browsing;
- when an urgent query rule matches, display the rule-specific message and intended resource before ordinary results;
- do not replace the full result card with a generic crisis banner.

## Search field

Use the visible label:

**What do you need help with?**

Use the hint:

> Search by problem, service, or task—for example, “food,” “resume help,” or “I hurt my ankle.”

Requirements:

- the visible label must remain outside the input;
- a placeholder may repeat a short example but may not replace the label;
- include a clear-search control after text is entered;
- submit on Enter;
- support search as the student types;
- debounce only if needed, approximately 100–200 milliseconds;
- keep focus in the search field while results update;
- announce “Searching,” the result count, and “No results” through an `aria-live="polite"` status region;
- store the query in the page URL so a search can be shared or restored;
- do not send raw query text to third-party analytics.

## Broad need categories

Show broad categories below the search field before a student searches. Use plain-language labels, not internal IDs:

| Internal value | Student label |
|---|---|
| `academic_learning` | Academic help |
| `research_creation` | Research and creation |
| `technology_access` | Technology |
| `career_employment` | Jobs and career |
| `financial_support` | Money for school |
| `food_essential_needs` | Food and essentials |
| `housing` | Housing |
| `transportation` | Transportation |
| `physical_health` | Physical and sexual health |
| `mental_emotional_health` | Mental and emotional health |
| `safety_survivor_support` | Safety and survivor support |
| `legal_rights` | Legal help and rights |
| `identity_belonging` | Identity and belonging |
| `disability_access` | Disability and access |
| `parenting_child_care` | Parenting and child care |
| `navigation_general` | Not sure where to start |

Implement these as buttons or links that apply a category filter. They must:

- use the student label as visible text;
- expose pressed or selected state programmatically;
- wrap across lines without horizontal scrolling;
- remain readable at 320 CSS pixels;
- avoid icons that require interpretation;
- show all categories rather than hiding important categories behind a carousel.

## Filters

Filters are optional refinements, not required intake questions.

Support:

- primary need;
- audience;
- free, covered, reduced-cost, paid, varies, or unknown;
- in person, virtual, phone, or other published modalities;
- appointment, application, referral, or drop-in access;
- published availability group.

Desktop:

- use a compact filter panel beside or above the results;
- keep the search field wider and more visually prominent than the filters.

Mobile:

- use a **Filters** button that opens an accessible sheet, dialog, or disclosure;
- show the number of active filters in the button label;
- keep **Show results** and **Clear filters** visible within the filter interface;
- return focus to the Filters button when the interface closes.

General filter requirements:

- use native checkboxes, radio buttons, or select controls where practical;
- do not use color alone to show selection;
- update the result count when a filter changes;
- show active filters as removable text chips;
- include a visible **Clear filters** action;
- preserve filters in the page URL;
- display `cost_group=unknown` as **Cost not listed**, not **Free**.

## Search and ranking

Implement the field weights from `bss-resource-finder-v5-search-config.json`.

Required relevance order:

1. exact `display_name`;
2. exact alias in `also_known_as`;
3. exact or phrase match in `search_boost_terms`;
4. prefix match in names and aliases;
5. task and intent matches;
6. summary and need matches;
7. controlled tag matches;
8. `search_rank_prior` as a tie-breaker only.

Also support:

- the supplied synonym groups;
- singular and plural equivalence;
- prefix matching;
- one-edit typo tolerance for words of at least five characters;
- common punctuation and apostrophe differences;
- diacritic-insensitive matching;
- case-insensitive matching.

Do not let a broad category term overpower a specific service-name or task match.

Default visibility behavior:

- exclude `hide`;
- include `show`;
- include `deprioritize`, but rank it after an equally relevant `show` result;
- never use assumed popularity as a ranking signal.

## Urgent query routing

Load the urgent query rules directly from the JSON configuration.

When a rule matches:

1. place the specified `resource_id` first;
2. show the rule-specific safety message;
3. retain other relevant resources below it;
4. clearly label the first result as **Immediate support** when appropriate;
5. do not rely on a red border alone;
6. do not suppress the student’s original query;
7. do not redirect the browser automatically.

Urgent routing must be deterministic and covered by automated tests.

## Results

Before the cards, show:

- the number of matching resources;
- the current query, when present;
- active filters;
- a clear way to reset the search.

Examples:

- **18 resources for “food”**
- **6 resources in Technology**
- **No resources match all selected filters**

Do not use “Showing 1–10 of 18” unless pagination is actually present.

For 200 records, prefer client-side search with all matching results available. If performance or page length requires limits, initially show approximately 12 results and use a **Show more resources** button. Do not use infinite scrolling.

## Resource card

Use a stacked card with this content order:

1. `display_name`
2. `student_summary`
3. `best_for`, introduced with **Good fit for**
4. concise chips for cost, modality, and access
5. `limitations`, only when populated
6. `next_step`
7. primary action
8. verification date

Optional expanded details may show:

- parent organization;
- eligibility;
- hours;
- after-hours availability;
- phone and phone note;
- text line;
- email;
- location and room;
- languages;
- accessibility information;
- longer description;
- official source link.

Do not show a blank label when a field is empty.

Do not display:

- internal evidence maps;
- duplicate reasons;
- confidence or editor notes;
- internal search fields;
- tag basis;
- `ours`;
- changed-field audit data.

## Primary and secondary buttons

Each card must have one visually dominant action based on:

- `primary_action_label`
- `primary_action_channel`
- `primary_action_url`

Use this mapping:

| Channel | Element and behavior |
|---|---|
| `call` | Link using `tel:` when a verified phone is present |
| `text` | Link using `sms:` when a verified text number is present |
| `email` | Link using `mailto:` when a verified email is present |
| `book` | Link to the verified booking URL |
| `apply` | Link to the verified application or request URL |
| `use_online` | Link to the verified online tool |
| `visit` | Link to the official page or map only when supplied |
| `view` | Link to the canonical service page |

Do not invent `tel:`, `sms:`, `mailto:`, booking, application, map, or service destinations.

Button rules:

- use an `<a>` element for navigation, calls, texts, and email;
- use a `<button>` only for actions that change the interface;
- use the exact descriptive action label from the data when possible;
- never use **Click here**, **Go**, **Submit**, or **Learn more**;
- provide at least a 44-by-44 CSS-pixel target;
- show a clear hover state and a clearly visible keyboard focus state;
- keep at least eight pixels between adjacent targets;
- do not make the entire card clickable;
- do not place several equally prominent buttons on one card;
- open links in the same tab by default;
- if a link must open a new tab, say so in visible or assistive text.

Recommended hierarchy:

- primary: filled UW red button;
- secondary: outline or text link;
- tertiary interface actions: quiet text button.

Do not use disabled buttons when the action is unavailable. Omit the unavailable action and explain a material limitation when the dataset provides one.

## Expanded details

Use either:

- an accessible `<details>` element; or
- a **View details** button with `aria-expanded` and an associated region.

Do not open a modal merely to show ordinary resource details unless the existing site has a well-tested accessible dialog component.

The primary action should remain visible without expanding details.

## Readability

Use:

- body text of at least 16 CSS pixels;
- approximately 1.5 line height for body copy;
- a readable sans-serif typeface already used by the site;
- a maximum text measure of about 65–75 characters;
- left-aligned paragraphs;
- sentence case;
- short labels;
- sufficient spacing between cards and sections.

Avoid:

- all-caps paragraphs;
- justified text;
- long centered paragraphs;
- dense metadata rows;
- text smaller than 14 CSS pixels;
- truncating material eligibility or limitation text;
- multi-line ellipsis on the main summary;
- horizontal scrolling at mobile widths.

Allow browser zoom to 200% without loss of content or controls.

## Visual direction

Match the Badger Supports site while using UW–Madison conventions.

Suggested core colors:

- UW red: `#C5050C`
- dark text: `#282728`
- white: `#FFFFFF`
- light neutral page background: approximately `#F7F7F7`

Requirements:

- verify contrast rather than assuming brand colors pass;
- use red for primary actions and limited emphasis, not for all metadata;
- use borders, text, and icons together when communicating status;
- retain a calm visual tone for crisis, survivor, legal, and health content;
- do not use emojis as controls or status indicators;
- do not place decorative photos on every card;
- use the included taxonomy image for documentation or an editor page, not as the primary student navigation.

## Mobile layout

At small widths:

- use one result column;
- keep the search field and urgent notice near the top;
- let category buttons wrap;
- move filters into a dedicated accessible control;
- keep card actions full-width when that improves target size;
- prevent long URLs, emails, and resource names from overflowing;
- keep important information in the same order as desktop.

Test at 320, 375, 768, 1024, and 1440 CSS pixels.

## No-results state

When no results are found:

1. retain the query;
2. say that no resources matched;
3. suggest a corrected or broader term when appropriate;
4. show **Clear filters** when filters are active;
5. offer several relevant broad need categories;
6. provide a link to browse Badger Supports resources;
7. keep the urgent-help notice available.

Suggested copy:

> We could not find a resource matching all of those terms. Try a shorter description, check the spelling, or clear one of the filters.

Do not blame the student or say the service does not exist.

## Empty and loading states

Before a query:

- show several high-level categories;
- optionally show a short explanation of how to search;
- do not show an arbitrary “popular resources” list without usage evidence.

During search:

- keep existing results visible if the update is nearly immediate;
- announce **Searching** to assistive technology;
- avoid a full-page loading spinner.

If data fails to load:

- show a plain error message;
- retain the urgent-help notice;
- provide the Badger Supports resource-page link;
- log the technical error without including the student’s search text.

## Verification and scope note

Place a short note after the results:

> Resource details can change. Each listing includes its most recent verification date. Check the official service page before relying on hours, availability, or eligibility.

Show `verified_on` in a human-readable form such as:

**Verified July 28, 2026**

Do not imply that verification guarantees present capacity or availability.

## Data loading and validation

Preferred approach:

1. parse the CSV during the build or deployment process;
2. generate a typed JSON search index;
3. validate required columns and controlled vocabularies;
4. fail the build if stable IDs are duplicated;
5. fail the build if an urgent rule references a missing or hidden record;
6. fail the build if a displayed record lacks a primary action;
7. validate HTTPS destinations and reject tracking parameters;
8. preserve empty fields as unknown rather than guessing.

Use a version check:

- CSV `search_version` must be `bss-v5`;
- JSON `version` must be `bss-v5`;
- fail clearly when the two versions do not match.

Do not make the spreadsheet workbook part of the production runtime.

## Privacy and analytics

Resource searches may reveal health, safety, identity, financial, legal, or immigration concerns.

By default:

- do not store raw query strings;
- do not send raw query strings to Google Analytics, advertising systems, session replay, or third-party error tools;
- do not capture form autofill values;
- do not use personalized ranking;
- do not create student profiles from searches.

If Badger Supports later approves analytics, use privacy-preserving events such as:

- search performed: yes/no;
- result count band;
- category selected;
- filter count;
- result position clicked;
- resource ID clicked;
- no-results event;
- urgent-rule match ID.

Do not include the raw query in those events.

## Accessibility requirements

Include:

- a skip link;
- one logical page heading;
- visible form labels;
- keyboard-operable search, filters, disclosures, and actions;
- visible focus;
- correct heading order;
- semantic landmarks;
- status announcements;
- accessible selected states;
- text alternatives for meaningful images;
- reduced-motion support;
- error messages associated with the relevant control;
- no content or action conveyed by color alone.

Test with:

- keyboard only;
- VoiceOver with Safari;
- NVDA with Firefox or Chrome when available;
- 200% zoom;
- mobile screen reader;
- forced-colors or high-contrast mode;
- reduced motion.

## Performance

The dataset contains 200 rows and should not require a server search service for the first release.

Targets:

- load and index the dataset without blocking the main thread for a noticeable period;
- return client-side results quickly after input;
- avoid loading the workbook or audit report in production;
- lazy-load nonessential documentation images;
- keep JavaScript and component dependencies proportionate to the task.

Do not add a large search platform solely for 200 records unless the existing site already uses one or measured requirements justify it.

## Testing

Create automated tests for:

### Data contract

- 200 unique IDs load;
- required finder fields exist;
- controlled vocabulary values are valid;
- hidden records are excluded by default;
- every displayed record has a primary action;
- every urgent rule resolves to an active visible resource;
- CSV and JSON versions match.

### Search

Use the Query Benchmark sheet in the workbook as the acceptance test set.

Required:

- 100% of the 58 queries return an acceptable target in the top five;
- explicit urgent queries return the intended resource first;
- no benchmark query returns zero results;
- hidden records never appear;
- exact service names outrank broad descriptive matches;
- misspellings such as `studnet` and `sience` still find the intended resource.

### Interface

- Enter submits the search;
- clear search restores the default state;
- filters can be applied and removed;
- Clear filters works;
- query and filters survive refresh through URL state;
- focus does not jump when results update;
- the result count is announced;
- mobile filters open, close, and return focus correctly;
- links use the correct action channel;
- empty fields do not create empty labels.

### Accessibility

- automated accessibility checks show no serious or critical violations;
- all interactions work by keyboard;
- focus indicators are visible;
- controls retain accessible names at mobile and desktop widths;
- content remains usable at 200% zoom and 320 CSS pixels.

## Deliverables

Provide:

1. production implementation in the existing site;
2. reusable search, filter, result-card, and urgent-message components;
3. build-time CSV validation;
4. the generated production search index;
5. automated data, search, interface, and accessibility tests;
6. a brief implementation note describing:
   - files changed;
   - data-loading approach;
   - search algorithm;
   - urgent-routing behavior;
   - privacy treatment;
   - accessibility checks;
   - how to update the CSV later;
7. screenshots at mobile and desktop widths;
8. a list of any assumptions or unresolved issues.

## Final acceptance criteria

The implementation is complete only when:

- a student can search without knowing an office name;
- the correct resource is easy to identify;
- every visible card explains what the resource does and what to do next;
- the primary action is descriptive, operable, and evidence-backed;
- urgent searches route deterministically;
- filters remain optional;
- the page works with keyboard and screen readers;
- sensitive searches are not recorded as raw analytics;
- hidden or closed records do not appear;
- all benchmark and accessibility tests pass;
- the interface remains readable on a phone.

