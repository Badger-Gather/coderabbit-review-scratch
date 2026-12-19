# accordion

**Purpose:** a list of questions with short answers (FAQ), where the questions themselves are the navigation.

**Source:** Public's FAQ pattern.

**Configuration:** markup only; heading level set by the page (example `h3`). Panels may be open simultaneously.

**States:** collapsed · expanded · hover · `:focus-visible`.

**Accessibility duties:** real `<button>`s with `aria-expanded`/`aria-controls`; panel is a labelled region; answers reachable and readable with JS off only if the page also offers them expanded — the default kit pattern requires JS and says so. WCAG 2.2: 4.1.2, 2.1.1.

**Do not:** hide essential, non-optional information (terms, prices, deadlines) inside collapsed panels; use an accordion for navigation menus (that is mobile-nav).
