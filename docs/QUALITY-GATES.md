# Quality gates — the definition of done

A website or material feature is **done** only when every applicable item below is evidenced, not asserted. Gates **report; they do not block** — with three hard exceptions: #4 (shipped content that cannot be edited), #8 (an unevaluated security surface), and #14 (missing visual approval) each stop a handover cold.

| # | Gate | Evidence | Kind |
|---|---|---|---|
| 1 | Existing products/components reviewed before building | The workflow record names what was reviewed and reused | Human |
| 2 | Shared components reused where appropriate; any new component admitted or justified; a new surface type does not ship from a consumer site until the kit has its component (admitted under WORKFLOWS #3 first) | Diff review against the component inventory; the surface's registry record | Human + structural |
| 3 | Design follows the tokens and standards | Token-discipline report; visual self-review recorded | Mechanical + human |
| 4 | Required content is editable at the site's tier | Editability + edit-key gate reports | Mechanical — **hard gate** |
| 5 | Desktop, tablet, mobile inspected in the rendered site | For every page the site-page rig covers (`tests/site-pages/`): the rig's run — per-page visual baselines (desktop + mobile) and the overflow report — attached to the handover. The builder's visual self-review note is evidence only for pages the rig does not cover; it no longer stands as the visual evidence for a covered page | Human + mechanical |
| 6 | Important workflows tested end-to-end | Playwright journey results | Mechanical |
| 7 | Accessibility checks completed (automated + manual) | Axe/aria results + manual checklist record | Both |
| 8 | Security/privacy evaluated (secrets, authorisation, demo/prod separation) | Security review record against `docs/SECURITY.md`; the site's adopted record from `docs/SECURITY-INVARIANTS.template.md` with its calibration output; scans reported | Both — **hard gate** |
| 9 | Known historical defects considered | Lessons register consulted; applicable lessons named | Human |
| 10 | Regression tests pass, including a new test for any defect fixed | Test results; the defect's test exists | Mechanical |
| 11 | Placeholders, incomplete integrations, and draft wording identified — and draft wording cleared or named | Provenance report (`gates/check-text-provenance.mjs`): every shipped string's source is recorded in the content source (owner / approved with its record / kit-draft), and the kit-draft count is zero — or each surviving kit-draft string is named in the handover with the owner's approval. The measure is clearance, not currency: the list must shrink. `PLACEHOLDERS.md` carries the same list for non-copy items | Mechanical + human |
| 12 | Documentation updated (contracts, site AGENTS.md, decisions) | Docs diff in the same change | Human |
| 13 | Outstanding decisions recorded | Decision register / ADR updated | Human |
| 14 | Visual approval obtained where required | The owner's recorded approval — never inferred | Human — **hard gate** |
| 15 | Operations standards met, where the site has a backend | Timer inventory current; statement-count proof for idle calls; the handover evidence each applicable standard names in `docs/OPERATIONS.md` | Both |
| 16 | Shipped markup is styled: every class in a page's main content resolves to a stylesheet the page loads, no list ships bare, and the page carries its header/footer chrome | Unstyled-markup gate report (`gates/check-unstyled-markup.mjs`) | Mechanical |
| 17 | Copy states each fact once, within its page budget, and carries no helper text | Copy gate report (`gates/check-copy.mjs`): visible word count against `copyBudgets` in the site's config; duplicate-statement report; helper-text report — keyed texts against the cut patterns in `gates/helper-text-seed.json` (seeded from the 4 Dec 2026 helper-text cut), its kept-on-purpose lines allowlisted | Mechanical |

## Exceptions

An exception exists only as a written entry below naming the gate, the reason, the owner's approval, and a review date. A silently bypassed gate is a defect in the work.

| Date | Gate | Site/change | Reason | Approved by | Review by |
|---|---|---|---|---|---|
| — | — | — | No exceptions recorded. | — | — |
