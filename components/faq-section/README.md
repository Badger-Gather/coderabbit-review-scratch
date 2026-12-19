# faq-section

**Purpose:** a frequently-asked-questions section — a heading, one line of orientation, and the accordion of questions. The section wrapper exists so FAQ pages are composed, not pasted: the accordion alone is a control, not a section.

**Source:** Public's FAQ pattern (the accordion component) given the section treatment every other content type has; the orientation line follows the language system's rule that a section states its job and its exit route.

**Configuration:** questions are accordion items inside the wrapper. Four to ten questions; more than ten means the content belongs in a directory or help pages. The component's JS is the accordion's behaviour with an idempotence guard, so a page may load both components.

**States:** all closed by default · any number open (the accordion does not force one-at-a-time).

**Accessibility duties:** inherited from accordion — buttons with `aria-expanded`/`aria-controls`, panels as labelled regions (WCAG 2.2: 4.1.2, 2.4.6). Questions are headings, so the section is navigable by heading.

**Content:** questions are written in the asker's words, answers in the site's (STYLE-GUIDE V1–V3); an answer that needs a process links to the page that holds it rather than summarising it. Every answer is complete on its own — readers land mid-list from search.

**Do not:** hide essential instructions inside an FAQ (instructions live on the page they govern); write questions no one has asked to fill the section.
