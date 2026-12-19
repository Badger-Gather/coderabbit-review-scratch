# showcase-tabs

**Purpose:** an interactive showcase of three to five features or products, one large panel at a time, switched by ledged pill tabs. The reader explores instead of scrolling past a grid of identical cards.

**Source:** Public's tabbed workshop explorer (numbered tabs switching a panel with diagram, checklist, and actions) — "real interactivity on a marketing page; content depth without page sprawl" (comparative inventory, 3 Dec 2026).

**Configuration:** one `.k-showcase` per showcase. Variants: `.k-showcase--media-first` puts the picture before the words (for showcases where the screen is the argument); a tab may carry its subject's colour in `--tab-accent`, which the selected tab then fills with, so the reader learns the colour with the name. tabs and panels pair by `aria-controls`/id. Panels pair words with one picture each. Three to five tabs; more than five is a directory (use resource-collection).

**States:** selected tab filled with the action colour · panels hidden with the `hidden` attribute · keyboard: arrow keys move and activate, Home/End jump.

**Accessibility duties:** full ARIA tabs pattern (WCAG 2.2: 2.1.1, 4.1.3); the panel is focusable so keyboard users can move into it; images carry alt text describing the screen shown (1.1.1).

**Content:** tab labels are the feature's own name, two or three words; panel headings state the benefit, body text states the fact (`language/STYLE-GUIDE.md` V3, V5). Every panel's claims are verified against the product.

**Do not:** auto-rotate panels; put a form or a purchase inside a tab panel; use tabs to hide content a reader must not miss (safety, price terms) — that content gets its own section.
