# footer

**Purpose:** the site footer — brand line, product links, legal links, and the legal-entity line. Carries the Consistent Help duty: contact/help items appear in the same relative order on every page (WCAG 3.2.6).

**Source:** Public's footer structure + the corporate site's decided footer content (legal entity name in the footer only, never in body branding).

**Configuration:** link lists come from `site.config.json` (`navigation`, `legalPages`); brand line, year, and entity are editable keys.

**States:** link hover/focus only — a footer has no interactive states of its own.

**Accessibility duties:** labelled `<nav>` landmarks per column; 44px link rows; focus visible.

**Do not:** reorder columns per page; put the street address here (decided: no street address on the website — invoices and W-9 only); add social links without a decision.
