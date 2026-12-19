# team-directory

**Purpose:** the people a reader may need — leaders, coordinators, contacts — as cards with a portrait or initials, a role, one line saying what to ask them about, and the contact route.

**Source:** Connect's People directory ("search-first directory; a 'Who to Contact' section answers 'who do I ask' before the roster" — comparative inventory), reduced to public-site size; the initials-in-a-circle fallback is the products' avatar treatment.

**Configuration:** `.k-person` cards in `.k-team`. The avatar is an `<img class="k-person__avatar">` when a real portrait exists, otherwise a span of initials. Order people by how a reader chooses among them (role), not by seniority theatre.

**States:** default · with portrait · initials fallback.

**Accessibility duties:** portraits of named people carry alt text with the person's name, or empty alt where the adjacent heading already names them (WCAG 2.2: 1.1.1); the contact link names the role, so it reads out of context (2.4.4).

**Content:** the line under each name answers "who do I ask about what" (STYLE-GUIDE V2 — name the actor). Contact routes are role addresses where the site has them; a personal address is published only with that person's agreement (see `language/SENSITIVE.md`).

**Do not:** list people who have left the role; use portraits without consent; sort by an internal hierarchy the reader cannot see.
