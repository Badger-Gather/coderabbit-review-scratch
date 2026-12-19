# team-directory

**Purpose:** the people a reader may need — leaders, coordinators, contacts — as cards with a portrait or initials, a role, one line saying what to ask them about, and the contact route.

**Source:** Connect's People directory ("search-first directory; a 'Who to Contact' section answers 'who do I ask' before the roster" — comparative inventory), reduced to public-site size; the initials-in-a-circle fallback is the products' avatar treatment.

**Configuration:** `.k-person` cards in `.k-team`. The avatar is an `<img class="k-person__avatar">` when a real portrait exists, otherwise a span of initials. Order people by how a reader chooses among them (role), not by seniority theatre.

**The list form (added 4 December 2026).** `.k-people-list` rows (`.k-person-row`) under a group heading: photo, name, the who-to-ask line, the contact route. Where a page offers both forms, the Cards/List switch between them is a `segmented-control` in its Treatment 1 form. Two rules govern the list form, both Nicholas's (4 December 2026, Treatment 8, corrected twice the same day):

- **The role's colour is a transparent tint behind the photo only.** Colour is applied *with transparency* — the page showing through — never as a solid block. A rounded row is allowed; a solid-colour curved bar is not. The tint sits in the photo's cell (`.k-person-row--accent-N` points it at the role's accent) and stops where the photo stops: **it never crosses into or under the person's name.**
- **A row label that repeats the group heading is dropped.** Rows are grouped under a heading that names the role; the row itself carries no second role label.

**States:** default · with portrait · initials fallback.

**Accessibility duties:** portraits of named people carry alt text with the person's name, or empty alt where the adjacent heading already names them (WCAG 2.2: 1.1.1); the contact link names the role, so it reads out of context (2.4.4).

**Content:** the line under each name answers "who do I ask about what" (STYLE-GUIDE V2 — name the actor). Contact routes are role addresses where the site has them; a personal address is published only with that person's agreement (see `language/SENSITIVE.md`).

**Do not:** list people who have left the role; use portraits without consent; sort by an internal hierarchy the reader cannot see.
