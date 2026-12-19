# Lakeshore Community Choir — site instructions

- Purpose: The choir's administration area: members, dues, schedule, and the website's sections.
- Audience: The Lakeshore Community Choir's officers and administrators (demonstration)
- Built from badger-gather-kit 1.0.1 (vendored under `kit/`, record in `KIT-VERSION`). The kit's AGENTS.md is the map for shared standards; this file holds only what is specific to this site.
- Editing tier: 1 (0 = config only · 1 = content source in `content/` · 2 = in-browser edit layer, needs this site's own backend).
- Accessibility target: WCAG 2.2 AA. Deployment: netlify.
- Rules that bind here: tokens only (no raw values in page CSS); every user-visible text carries a `data-edit-key` at Tier 1+; no secrets in front-end code or in `site.config.json`; visual baselines are never auto-approved.
- Checks: `node kit/gates/run-gates.mjs .` from this directory. Tests: see `tests/`.
