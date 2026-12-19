# sub-nav

**Purpose:** navigation inside one section of a site — the second level a reader needs once a site outgrows its top bar. Two shapes: the pill row for up to about six siblings, and the rail for a deep section with many pages.

**Source:** Connect's two-level wayfinding (icon top bar + per-unit pill sub-nav, "IN BADGER SPILL / IN EXECUTIVE") and its admin section rail; SPILL's filled current-nav item. Generalised in refinement Pass 2 with real links (the inventory flagged Connect's non-anchor nav items as an accessibility risk in the original).

**Configuration:** pill row: `.k-subnav` above the section's first panel. Rail: `.k-subrail` wraps nav + page content. The current page carries `aria-current="page"` and is filled — state is fill plus the attribute, never colour alone.

**Every entry is its own pill (Nicholas, 4 December 2026; AP-19).** Each link in the pill row carries its own outline; two or more entries never sit inside one shared pill outline. (The shared pill belongs to a view/filter switch — one control, `components/segmented-control/` — never to a list of destinations.)

**The section-colour exception to Treatment 1.** A view/filter switch fills its chosen side with the deeper shade of the switch's colour; a section sub-navigation is the exception — the current place keeps **its section's own colour**. The page sets `--sec-tone` from a token (the section's accent) and the current pill fills with it, falling back to the action colour where no section tone is set. Nicholas's ruling on SPILL's Directory sub-navigation, 4 December 2026: "Needs to be the green."

**States:** default · current (filled pill / tinted rail row) · mobile: pills wrap; the rail becomes a wrap row above the content.

**Accessibility duties:** a labelled `nav` landmark per sub-nav (WCAG 2.2: 2.4.6); consistent identification — the same label in top bar, sub-nav, and page heading (3.2.4, and STYLE-GUIDE N1); targets meet the 44px house rule.

**Content:** labels are the pages' own names, identical everywhere they appear; a section gets a sub-nav only when it has three or more real pages.

**Do not:** duplicate the top navigation in a sub-nav; invent a third level — restructure the section instead.
