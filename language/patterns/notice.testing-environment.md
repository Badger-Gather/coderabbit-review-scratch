# Pattern `notice.testing-environment` — Testing-environment notice

- **Purpose:** a person is in a test, demonstration, or practice environment. The notice states which environment it is (registry cluster 3), whether records are real, whether actions affect production, and how to leave.
- **Used in:** environment banner on every page of a non-production environment (generated, layer 4); practice and tutorial surfaces inside production.
- **Structure:** (1) the environment, named; (2) the data fact; (3) the consequence fact — what actions here do and do not do; (4) the way out, where one exists.
- **Default wording:**
  - Test: `Test environment. Records here are not real, and nothing you do here affects the live site.`
  - Demonstration: `Demonstration site with sample data. Nothing here is real.`
  - Practice (in production): `This is a fictional practice scenario. It does not count toward real {{items}}.`
- **Variables:** `items` (practice variant only — the registry plural for the real thing the practice mirrors).
- **Tone:** per product; the facts do not soften at any tone.
- **Product examples:** SPILL's rig banner — "Development preview with fictional data. Nothing here is real." SPILL's tutorial banner — "Tutorial uses sample SPILLs and Student Supporters. No changes here affect the live website." Public's prototype strip — "Anything sent through a form here is a test: nothing is emailed, and nothing reaches the team's real inbox." (All audit §2.4 — the ecosystem's strongest notice practice, adopted whole.)
- **Alternatives:** the three variants above are selected by the environment's registry term — test, demonstration, or practice. There is no fourth wording for a staging environment, because there is no staging environment (registry `env.production`).
- **Accessibility:** the banner is present in the page's reading order, not only visually at the top; it is not dismissible in a way that survives navigation (a reviewer who dismisses it on one page must meet it on the next); never conveyed by colour alone.
- **Common mistakes:** a notice on the entry page only; "Sandbox" or "staging" vocabulary the registry does not hold; a practice surface inside production with no notice (the reader cannot tell their work is fictional — the exact harm this pattern prevents); a notice that says data is fictional when some of it was copied from production (a V4 falsehood and a privacy incident — copied data is never used this way).
- **Do not use when:** the environment is production (no notice — its absence is the signal); a single record is a test record inside production (that record is marked in its own label, e.g. Connect's "[Test]" subject prefix — a different mechanism for a different fact).
- **Review class:** F.
- **Editable layer:** layer 4 — generated from environment configuration on every page; never hand-typed per page.
- **Approval:** approved with the language system, 3 December 2026.
