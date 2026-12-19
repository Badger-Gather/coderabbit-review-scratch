# header-nav

**Purpose:** the sticky site header — brand, primary navigation, one call to action.

**Source:** consolidated from Connect's top bar, Public's header, and SPILL's portal bar (COMPARATIVE-INVENTORY: all three keep brand left, nav centre/right, one prominent action).

**Configuration:** nav items are generated from `site.config.json` `navigation` by the builder — never hand-written per page. Current page carries `aria-current="page"`. Brand text is an editable key (`site-name`). One CTA maximum.

**States:** default · link hover · link focus-visible · current page (inset underline in the action colour).

**Accessibility duties:** `<nav aria-label="Primary">`; focus never obscured by the sticky bar (pages get `scroll-margin-top` from this CSS — WCAG 2.4.11); 44px targets; brand image decorative (`alt=""`) with the name as text. Below 40rem the desktop nav hides and mobile-nav takes over.

**Do not:** add a second CTA; hand-edit nav on one page only; make the header taller than one row on desktop.
