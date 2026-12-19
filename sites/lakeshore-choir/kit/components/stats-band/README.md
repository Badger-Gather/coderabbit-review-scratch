# stats-band

**Purpose:** three to five numbers that orient a reader fast — size, age, cost, reach — each as a large figure with a plain label, usually on a tinted band.

**Source:** the products state operational facts as designed elements rather than prose (Public's schedule counts, Connect's badges and counts, SPILL's queue counts); the band presentation is Public's. Generalised in refinement Pass 2.

**Configuration:** a `dl.k-stats` inside a `.k-band` (section-shell) or a `.k-section`. Three to five items; figures are short (a number, a year, an amount).

**States:** default · on deep band (inherits band colours).

**Accessibility duties:** figure and label are a `dd`/`dt` pair in a description list, so the association survives without layout (WCAG 2.2: 1.3.1); figures are text, never images of text (1.4.5).

**Content:** every figure is a verifiable fact about the organisation itself, current at publication, with its basis in the label where doubt is possible ("64 singers on the roster", not "64 happy singers"). No invented metrics, no growth claims without a source (STYLE-GUIDE C2 — no claim without its boundary).

**Do not:** use statistics the organisation cannot stand behind today; animate counters; mix a statistic with a testimonial in the same band.
