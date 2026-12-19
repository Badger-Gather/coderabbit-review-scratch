# resource-collection

**Purpose:** a findable set of things — resources, services, documents, places — presented as search, topic filter chips, a result count, and fact-chipped cards. For any collection a reader arrives at with a need, not a browse.

**Source:** Public's Resources directory, captured in the comparative inventory: "Search field with plain-language prompt, Filters button, topic chips, result count ('Showing 22 of 86 Resources'), cards with topic/cost/location chips" — and its honesty notice about the list's approval state, which this pattern keeps as the provenance line.

**Configuration:** cards are programme-panels `.k-card`s with a `.k-rc__meta` chip list. Chips are toggle buttons (`aria-pressed`); the count is a live `role="status"` line. Filtering logic belongs to the site; the kit fixes the anatomy and the states (including the no-results state — use the empty-state pattern from `language/patterns/search.no-results.md`).

**States:** default · chip pressed · count updates · no results (site renders the empty state).

**Accessibility duties:** the search input has a visible label, never placeholder-only (WCAG 2.2: 3.3.2); chips pair colour with text (1.4.1); result counts are announced via the status role (4.1.3).

**Content:** the search label asks the reader's question in their words; card facts are chips (topic, cost, place), the sentence says what the thing does and who it is for. Where a list's currency or approval is limited, the page says so (Public's honesty notice is the model).

**Do not:** paginate a collection small enough to show whole; hide the count; make the whole card a link (the title is the link).
