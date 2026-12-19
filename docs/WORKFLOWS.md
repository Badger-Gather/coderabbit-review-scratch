# Reusable development workflows

Thirteen workflows. Each has the same shape — **inputs, references, process, validation, deliverables** — and is written to be executed by a fresh session from this document alone. Kit root is the working directory unless a workflow says otherwise.

## 1. Initialise a website
- **Inputs:** the §7 facts (name, purpose, audience, branding/theme, pages, components, navigation, editing tier, auth, integrations, admin features, deployment).
- **References:** `docs/DESIGN-PROCESS.md` (the design stages run first), `builder/site-config.schema.json`, `editing/README.md`, `docs/QUALITY-GATES.md`.
- **Process:** complete the design stages in `docs/DESIGN-PROCESS.md` part 2 first — brief, identity, style tiles, composition studies, the design-quality gate, high-fidelity refinement — in the site's `design-studies/` folder. The builder runs only on a selected, approved composition. Then: write the spec as `site.config.json`; run `node builder/init.mjs <spec> <dir>`; replace placeholder copy with verified facts — every replacement updates the string's source in `content/content.json` in the same change (owner with the record named, or approved with its record); text a fragment carried in stays `kit-draft` until then; record the site in `docs/CATALOG.md` when it becomes real.
- **Validation:** builder refuses an invalid spec; run `node <site>/kit/gates/run-gates.mjs <site>`; visual self-review (#8).
- **Deliverables:** the site folder, `KIT-VERSION`, the provenance report (`gates/check-text-provenance.mjs`) at zero kit-draft strings or with each survivor named with the owner's approval, `PLACEHOLDERS.md` completed or carried as an explicit list.

## 2. Design a new page
- **Inputs:** page job, audience, the content (verified facts only).
- **References:** the site's pattern page (an existing approved page of the same site — a new page is built on an approved pattern, never a raw layout), `components/`, tokens contract.
- **Process:** assemble from kit components inside `programme-panels` containers; add `data-edit-key` to every user-visible text (Tier 1+); write the page's copy short — detail moves to dedicated pages. If the page is a surface type the kit has no component for, stop: the component is admitted to the kit first (workflow #3) and the page is then built on it — a surface never ships hand-rolled from a site (gate #2/#16).
- **Validation:** gates; rendered side-by-side comparison against the pattern page; desktop + mobile inspection.
- **Deliverables:** the page, its baselines, the comparison note in the change record.

## 3. Add a reusable component
- **Inputs:** the need, and evidence it is needed by (or reusable across) more than one site.
- **References:** `components/` inventory, admission criteria (SYSTEM-PROPOSAL §3.2), tokens.
- **Process:** first try to configure an existing component; if it cannot stretch, create `components/<name>/` with `component.html/.css` (+`.js` only for behaviour) and a README in the fixed contract shape (purpose, source, configuration, states, accessibility duties, do-not list). Cover every state the component can enter.
- **Validation:** token check; gallery regeneration (`node gallery/build-gallery.mjs`); Playwright suite green incl. axe; a fresh-context review (#12).
- **Deliverables:** the component, its gallery page, its tests.

## 4. Extend an existing component
- **Inputs:** the variation needed. **References:** the component's README (configuration is the intended variation mechanism).
- **Process:** prefer a new modifier class / `data-*` option over a fork; document it in the README's Configuration in the same change; regenerate the gallery.
- **Validation:** existing baselines must pass unchanged except where the extension deliberately alters appearance (baseline rule applies); gates.
- **Deliverables:** the extension, updated contract, updated gallery.

## 5. Implement an administrative / editing feature
- **Inputs:** what must be editable, by whom. **References:** `editing/README.md`, `editing/EDIT-LAYER-CONTRACT.md`.
- **Process:** choose the lowest sufficient tier; at Tier 1 add keys + content entries; at Tier 2 implement the backend clauses of the contract (server-side authorisation, conflict rejection, audit log, versioning) — the kit ships no backend.
- **Validation:** `check-edit-keys.mjs` + editability gate report clean or findings recorded; a save/restore/conflict test at Tier 2; confirm no editing path can reach the code-only list.
- **Deliverables:** the feature, its keys in the registry of the site, contract compliance notes.
- **Annotation features** (notes, comments-for-editors) follow `editing/notes/`: they name places and carry text, render only inside editing surfaces, and are validated by showing no path from the annotation to content, security, payment, or approval state.

## 6. Add a form
- **Inputs:** fields, destination route, confirmation behaviour. **References:** `components/schema-form/`.
- **Process:** define fields in the site's config/content; build with the schema-form pattern (label, hint only where needed, error tied to the field + summary); the confirmation states only what actually happened.
- **Validation:** journey test (valid submit, each validation error, failure of the route); axe; keyboard-only pass.
- **Deliverables:** the form, its journey tests.

## 7. Add an external integration
- **Inputs:** the service, the data it touches, the owner's approval (integrations are named, separately approved additions — never builder defaults).
- **References:** `docs/CATALOG.md` (does the estate already have one?), security workflow (#10).
- **Process:** isolate the integration in its own folder; keys in the deployment environment only; failure of the integration must fail the feature, not the page.
- **Validation:** security review; failure-mode test (service down, bad response); catalog entry updated.
- **Deliverables:** the integration, its catalog entry, its failure behaviour documented.

## 8. Conduct a design review (the design-quality gate)
- **Inputs:** the rendered site/page, its brief. **References:** `docs/DESIGN-PROCESS.md` §2.2 (criteria, named tests, benchmark procedure), the site's `BRIEF.md`, named external reference sites.
- **Process:** run the design-quality gate in `docs/DESIGN-PROCESS.md` §2.2 — analysis against the brief only, the named tests, side-by-side benchmarking against named references, faults classified and ordered, verdict recorded with the critique template (`docs/design-templates/CRITIQUE.md`). The critique record includes the template's anti-pattern checklist: all 19 entries of `docs/ANTI-PATTERNS.md` are worked through line by line (pass, finding, or recorded exception) — the entries no gate detects are discharged there, not from memory. Grading is against the brief and the benchmarks, never against the previous version. Correct deficiencies **before** presenting; record what was checked (desktop, tablet, mobile). On operational surfaces, the review also checks placement: every control cluster sits inside the panel it acts on (COMPOSITION §10).
- **Validation:** screenshots under fresh filenames, read back and confirmed to show the claimed state. The screenshot evidence standard (AGENTS.md, standing disciplines): every screenshot sent goes out under a filename never sent before — overwriting a file already sent and re-sending the same name shows the reader the earlier image, not the current state; a before/after pair is combined side by side into one image (before left, after right, labelled), never sent as separate images, and carries a clear red box marking what changed; before attaching any screenshot, the image file itself is read and its content and labels confirmed against what the message claims — a builder's note that a pair was replaced is not proof of what the file shows.
- **Deliverables:** the review note + screenshots. A design is not presented on the strength of its code.

## 9. Conduct an accessibility review
- **Inputs:** the changed pages/components. **References:** WCAG 2.2 AA, component README duties.
- **Process:** run axe (tests); then the manual layer — keyboard-only walk, focus visibility, heading order, zoom/reflow at 200%/400%, reduced motion, one screen-reader pass over new components.
- **Validation:** axe report + manual checklist recorded. An automated score alone is not proof of compliance.
- **Deliverables:** the review record with any exceptions named.

## 10. Conduct a security review
- **Inputs:** the change and its data flows. **References:** OWASP ASVS baseline (kit research), `docs/SECURITY.md` (authorisation, grants, owner gate, confidentiality, audit log, View As, sign-in), `docs/SECURITY-INVARIANTS.template.md` (the site's adopted invariant record), the editing contract's boundary and signed-in surface class rule, `docs/CATALOG.md`.
- **Process:** check authorisation is server-side where a backend exists, against the standards in `docs/SECURITY.md`; secrets absent from front-end (gate); demo/production separation; tenant isolation where data is shared; payment only on the processor's hosted page.
- **Validation:** secret scan report; the site's security-invariant gate report and its calibration record; unauthenticated and wrong-permission attempts reveal nothing (tested where a backend exists).
- **Deliverables:** the review record, naming the invariant record and calibration it rests on. An unevaluated security surface is a hard-gate failure (QUALITY-GATES #8).

## 11. Fix a reported defect
- **Inputs:** the report, in the reporter's terms. **References:** lessons register, the owning component's README.
- **Process:** reproduce first; confirm the defect in the reporter's terms; find the systemic cause; decide where the fix belongs — the page, the component, the standard, or a test (the continuous-learning loop). Fix at the highest level that is true.
- **Validation:** a regression test that fails without the fix and passes with it; gates; if the same defect class exists in sibling components/sites, check them in the same change.
- **Deliverables:** the fix, its regression test, and — where the cause was systemic — the standard/component/test that now prevents it.

## 12. Review a change (fresh context)
- **Inputs:** the diff and the brief it was built from. **References:** the brief's must-not-change list, QUALITY-GATES.
- **Process:** a fresh agent (not the builder) reviews the diff against the brief, item by item, including the must-not-change list; wording/styling changes take the standard checks; anything touching sign-in, sessions, permissions, email sends, or migrations also names, in the handover, what breaks if the change is wrong.
- **Validation:** the review exists as a record; unresolved findings are listed, not smoothed over.
- **Deliverables:** the review record.

## 13. Prepare a release
- **Inputs:** the assembled set of changes. **References:** QUALITY-GATES (the definition of done), the site's publish route.
- **Process:** run the full gate + test set on the assembled set (small changes run small proof; the full set runs here and nightly); dress-rehearse the publish once in a faithful copy — fresh install the way the real route installs, the real build command — so the real run repeats a run that already succeeded; a non-live test deploy is part of the rehearsal only for sets touching deploy configuration, migrations, or functions (narrowed 8 December 2026 — other sets rehearse without it); send screenshots before publishing (SPILL waits for the owner's go).
- **One assembly, one release per site per round (Nicholas, 30 November 2026).** A site's finished fixes are batched into a single assembled set and a single release; one publisher per small fix is not an efficient use of the round. **One release in flight per site at a time:** the next release for a site opens only after the previous one's run has finished and its outcome has been read from its log.
- **One named cleanup per assembly (Nicholas, 23 November 2026).** Every assembled set includes one named cleanup of an old pattern in an area it touches — or states, in the set's record, why none was taken. A cleanup is named (what pattern, where), not absorbed silently into the set's diff.
- **Validation:** rehearsal log exists; gates reported; visual approval recorded where required.
- **Deliverables:** the release, its rehearsal log, its outcome record (one line, kept with the set — the record carries the named cleanup, or the stated reason none was taken).
