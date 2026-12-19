# admin-shell

**Purpose:** the home of an authenticated area — a section rail, a search over every tool, grouped tool cards with one-line descriptions, and settings cards that show their current state. This is the shell the editing experience and any member/admin portal are built in.

**Source:** Connect's Admin dashboard (left section rail, grouped tool cards, "Find in Admin…" search over ~60 tools — "search over tools beats a menu tree", comparative inventory) and its My Account settings card grid ("every setting is a card with its current state visible").

**Configuration:** rail sections are the area's real sections; tool cards carry `data-search` words (the synonyms an administrator would type). Settings cards show state as text with a Change link — the change itself is a form or wizard behind the link. The search JS filters cards and groups and shows a composed no-results line.

**States:** default · filtered · no results · mobile: rail becomes a wrap row, cards stack.

**Accessibility duties:** rail is a labelled `nav`; the current section carries `aria-current="page"` (WCAG 2.2: 3.2.4 consistent identification); search has a visible label (3.3.2); settings state is text, not toggle position alone (1.4.1).

**Content:** tool descriptions are one line, written to the discipline the inventory names — "the tool-card grid depends on short, disciplined descriptions". Names in the shell are the tools' exact on-screen names everywhere (STYLE-GUIDE N1).

**Security boundary:** the shell is presentation only. It renders what a signed-in, permission-holding user may see; it grants nothing. Which tools appear is decided by the site's backend, and no editing path through this shell can change permissions, payment logic, or approval states (see `editing/README.md`).

**Do not:** put public marketing content in the shell; bury a setting as a card without its current state; let the rail outgrow about eight sections — split the area instead.
