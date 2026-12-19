# admin-shell

**Purpose:** the home of an authenticated area — a section rail, a search over every tool, grouped tool cards with one-line descriptions, and settings cards that show their current state. This is the shell the editing experience and any member/admin portal are built in.

**Source:** Connect's Admin dashboard (left section rail, grouped tool cards, "Find in Admin…" search over ~60 tools — "search over tools beats a menu tree", comparative inventory) and its My Account settings card grid ("every setting is a card with its current state visible").

**Configuration:** rail sections are the area's real sections; tool cards carry `data-search` words (the synonyms an administrator would type). Settings cards show state as text with a Change link — the change itself is a form or wizard behind the link. The search JS filters cards and groups and shows a composed no-results line.

**Entries are individual (Nicholas, 4 December 2026; AP-19).** Rail entries, menu entries, and panel entries are each their own item with their own outline — never two or more entries inside one shared pill outline. The shared pill belongs to a view/filter switch (one control), never to a list of destinations.

**Menus carry the main sections (Nicholas, 4 December 2026).** The rail, the tools grid, and any "…" menu in the shell carry links to the area's main sections: where a menu lists a section's siblings, a main section is not missing from it. Builds check the shell's other menus and surfaces for a main section absent where its siblings are present; `gates/check-nav-coverage.mjs` compares menu link sets against the site's section list and reports a gap.

**Urgency counts take the danger fill (Nicholas, 4 December 2026).** A count in the shell that signals urgency — a queue count on the rail or a tool card — is filled with the danger colour with white numbers (`tokens/tokens.md` names the token use). A soft tint on an urgency count is a fault: it does not convey urgency.

**States:** default · filtered · no results · mobile: rail becomes a wrap row, cards stack.

**Accessibility duties:** rail is a labelled `nav`; the current section carries `aria-current="page"` (WCAG 2.2: 3.2.4 consistent identification); search has a visible label (3.3.2); settings state is text, not toggle position alone (1.4.1).

**Content:** tool descriptions are one line, written to the discipline the inventory names — "the tool-card grid depends on short, disciplined descriptions". Names in the shell are the tools' exact on-screen names everywhere (STYLE-GUIDE N1).

**Security boundary:** the shell is presentation only. It renders what a signed-in, permission-holding user may see; it grants nothing. Which tools appear is decided by the site's backend, and no editing path through this shell can change permissions, payment logic, or approval states (see `editing/README.md`).

**Do not:** put public marketing content in the shell; bury a setting as a card without its current state; let the rail outgrow about eight sections — split the area instead.
