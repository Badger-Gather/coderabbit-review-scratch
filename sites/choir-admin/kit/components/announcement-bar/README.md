# announcement-bar

**Purpose:** one site-wide notice above the header — a closure, a deadline, an interruption, or the demonstration banner that marks a test site as not real. It states the fact first and the action second, in one or two lines.

**Source:** the products' honesty furniture, which the comparative inventory names as part of their composition: Public's "Prototype for review — not the live site" banner, SPILL's pink "Development preview — fictional data" banner, Connect's first-run notices. The wording standard is `language/patterns/notice.testing-environment.md` and `service.interruption.md`.

**Configuration:** one bar per page, chosen in the page template; `--demo` for test/demonstration sites (a Tier/config fact, never an editor's whim), `--alert` for urgent service facts. The bar is a region with a label.

**States:** default (warning tint) · demo (accent tint) · alert (error tint).

**Accessibility duties:** the bar is plain text in reading order, not an interrupting dialog (WCAG 2.2: no `alert` role for standing notices); tint is never the only signal — the first words carry the fact (1.4.1).

**Content:** fact, then consequence, then action, in that order (STYLE-GUIDE V5). A demonstration banner always says what is not real and what does not happen (no sending, no payment).

**Do not:** stack two bars; use the bar for marketing; leave a dated announcement up after its date.
