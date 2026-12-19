# header-nav

**Purpose:** the sticky site header — brand, primary navigation, one call to action.

**Source:** consolidated from Connect's top bar, Public's header, and SPILL's portal bar (COMPARATIVE-INVENTORY: all three keep brand left, nav centre/right, one prominent action).

**Configuration:** nav items are generated from `site.config.json` `navigation` by the builder — never hand-written per page. Current page carries `aria-current="page"`. Brand text is an editable key (`site-name`). One CTA maximum.

**Menus carry the main sections (Nicholas, 4 December 2026 — "Add it as a rule from now on").** A navigation menu carries links to the site's main sections; where any menu on the site (a tools grid, a "…" menu, a footer column) lists a section's siblings, the main sections are not missing from it. The ruling followed SPILL's Tools menu gaining its missing Directory link. Builds check other menus and surfaces for a main section absent where its siblings are present; `gates/check-nav-coverage.mjs` makes the comparison mechanical and reports a gap.

**States:** default · link hover · link focus-visible · current page (inset underline in the action colour).

**Accessibility duties:** `<nav aria-label="Primary">`; focus never obscured by the sticky bar (pages get `scroll-margin-top` from this CSS — WCAG 2.4.11); 44px targets; brand image decorative (`alt=""`) with the name as text. Below 40rem the desktop nav hides and mobile-nav takes over.

**Do not:** add a second CTA; hand-edit nav on one page only; make the header taller than one row on desktop.
