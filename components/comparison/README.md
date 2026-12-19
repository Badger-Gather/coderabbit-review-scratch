# comparison

**Purpose:** help a reader choose between two or three options — plans, programmes, ways to join — by their deciding differences. Card form for the summary, a small table for the detail, never a feature matrix as a page's centrepiece.

**Source:** written against the failure recorded in the comparative inventory: the rejected Badger Gather directions made a large comparison table the homepage's centrepiece, "inverting the products' own order" — the service in use first, terms behind it. The card anatomy follows programme-panels.

**Configuration:** two or three `.k-compare__option` cards; mark at most one `--featured` (the one most readers should pick, where that is true). The detail table answers questions in the reader's words as row headings.

**States:** default · featured option · mobile: cards stack; the table becomes headed blocks (the `thead` is visually hidden but available to assistive technology — check with the axe pass). In the mobile layout each value cell names its column from its `data-label`, so a table's cells carry `data-label="<column heading>"` — a cell without one renders unlabelled on mobile, which is a content fault, not a style choice.

**Accessibility duties:** the table is a real table with `scope` headings and a caption (WCAG 2.2: 1.3.1); the featured option is never identified by colour alone — its action button is the primary button (1.4.1).

**Content:** differences are stated as facts from decided terms only; where a price or term is not decided, the copy says where it is decided ("confirmed in a written quote and invoice", DEC-L13) — never a placeholder figure. Each option's summary says who it suits.

**Do not:** compare more than three options; list features neither option has; use ticks and crosses as the only difference signal.
