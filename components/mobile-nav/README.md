# mobile-nav

**Purpose:** primary navigation at mobile widths — a labelled Menu toggle and a full-width panel with the same items as header-nav.

**Source:** SPILL portal and Public mobile menus, consolidated; replaces Direction B's ad-hoc toggle from the rejected previews.

**Configuration:** items come from the same `site.config.json` navigation as header-nav (the builder emits both). Visible only ≤40rem.

**States:** closed · open (`aria-expanded="true"`, panel visible) · link hover/focus/current.

**Accessibility duties:** real `<button>` with `aria-expanded`/`aria-controls`; Escape closes and returns focus; 44px rows; panel is a labelled `<nav>`. WCAG 2.2: 2.1.2, 2.4.7, 4.1.3 (state exposed programmatically).

**Do not:** diverge the mobile item list from desktop; hide the only navigation behind JS (desktop nav is CSS-hidden only at the same breakpoint where this appears).
