# badger-gather-kit — the map

The shared design system, component library, website builder, editing model, gates, and test harness for Badger Gather websites. Plain HTML/CSS/JS; no build step; sites vendor pinned kit files and own their copies (they must build with this repo deleted).

**Read this first, then only the doc your job names.** This file is a map, not the territory.

## Non-negotiables

1. **Tokens only.** Components consume semantic tokens (`tokens/tokens.css` Layer 2). Raw values in component CSS are a finding (checker: `tokens/check-token-discipline.mjs`).
2. **Components before new code — at implementation time only.** Check `components/` and the gallery before building anything; a new component is admitted only when an existing one cannot be configured to do the job (admission: `docs/WORKFLOWS.md` #3). This rule is void during design work: design exploration follows `docs/DESIGN-PROCESS.md` and starts from the brief and a blank page, never from the component inventory.
3. **Editability.** At Tier 1+, every user-visible text has a `data-edit-key` and a home in the content source (`editing/README.md`). Uneditable new text is a fault.
4. **No secrets** in front-end code, in `site.config.json`, or in this repo. Ever.
5. **Baselines are never auto-approved.** A visual baseline changes only in a commit whose message names the visual change it accepts (`tests/README.md`).
6. **Production sites are untouched** by kit work. Connect, Public, and SPILL adopt kit versions only through their own approved projects.
7. **Gates report; they never block** (`gates/run-gates.mjs`, exit 0 by design). The hard gates are human: editability of shipped content, security evaluation, Nicholas's visual approval (`docs/QUALITY-GATES.md` #4/#8/#14).
8. **No card numbers through any site we build.** Payment happens only on the processor's hosted page.

## Standing disciplines

The estate's standing disciplines — the rules that hold across every site the kit builds, named here with the artefact that owns each one. A discipline with no owning artefact is a wish; each of these has one, and a future gate enforces a written standard from this list, never a one-off fix.

| Discipline | The rule in one line | Owning artefact |
|---|---|---|
| Idle cost | If nobody is using the site, nothing should be firing: no timer touches a site's database on a schedule while idle, and every scheduled thing a site ships is listed in its timer inventory with what wakes it | `docs/OPERATIONS.md` §1 (timer inventory in the site's own record) |
| Credit log | Every firing that can use credits is recorded — time, function, source, whether it touched the database — written only inside invocations already running, and viewable only to the owner | `docs/OPERATIONS.md` §2 |
| Known-failures register | Each site keeps a per-site known-failures register; a run's results are sorted against it, and a failure not on the register reads as new and stops a set | The site's own register file, kept with its check suite (kit model: `gates/KNOWN-FINDINGS.md` for gate findings) |
| Screenshot evidence | A fresh filename for every screenshot sent; a before/after pair is one combined, labelled image with a red box on the change; the image is read back and confirmed to show what the message claims before it is sent | `docs/WORKFLOWS.md` #8 |
| Rehearsal | A publish is rehearsed once in a faithful copy before the real run — fresh install, the real build command — so the owner's run repeats a run that already succeeded; a non-live test deploy is part of the rehearsal only for sets touching deploy configuration, migrations, or functions (narrowed 8 December 2026) | `docs/WORKFLOWS.md` #13 |
| Corrections become checks | A correction is finished only when it is a deterministic check wherever the fault is mechanically detectable; a prose rule is the fallback and says why no check could carry it | The build's handoff, which names the check a correction became — or why none could carry it |

## Where things live

| Thing | Place |
|---|---|
| Design method (brief → identity → studies → design-quality gate → implementation) | `docs/DESIGN-PROCESS.md` + templates in `docs/design-templates/` |
| Design tokens + contract | `tokens/` (`tokens.md` is the contract) |
| Components (44) + contracts | `components/<name>/README.md` |
| Component gallery (= test fixture) | `gallery/` — regenerate with `node gallery/build-gallery.mjs` |
| Builder (init, schema, validator, sync) | `builder/` |
| Page templates | `builder/templates/` |
| Editing model (3 tiers) + edit-layer | `editing/` |
| Security and authorisation standards (action tiers, grants, owner gate, confidentiality, audit log, View As, sign-in) | `docs/SECURITY.md` |
| Security-invariant template (a site adopts it with its own values + calibration) | `docs/SECURITY-INVARIANTS.template.md` |
| Print documents (invoice template + generator) | `documents/` — each document has a README contract and a build record |
| Language system (style guide, terminology, patterns, email, sensitive language, checks) | `language/` + `docs/language/` |
| Gates (report-never-block) | `gates/` |
| Tests (Playwright + axe) | `tests/` |
| Workflows (13) | `docs/WORKFLOWS.md` |
| Operations standards (idle cost, credit log, Development Mode, mail hold, status/health, photo fetching, tutorial freshness, multi-instance, scheduled verification) | `docs/OPERATIONS.md` |
| Definition of done | `docs/QUALITY-GATES.md` |
| Estate catalog (systems, owners, freshness) | `docs/CATALOG.md` |
| Architecture decisions | `docs/adr/` |
| Lessons register | `~/workspace/badger-gather/kit-discovery/LESSONS-REGISTER.md` until it moves here (docs/lessons/) |

## Which workflow for which job

New website → WORKFLOWS #1 · new page → #2 · new component → #3 · extend a component → #4 · editing feature → #5 · form → #6 · integration → #7 · design review → #8 · accessibility review → #9 · security review → #10 · defect → #11 · change review → #12 · release → #13.

## What requires Nicholas's approval

Publishing or deploying anything; visual changes to a live site; pricing, refunds, contract terms; creating accounts or spending; adopting a kit version into a production product; any exception to a hard gate (recorded in `docs/QUALITY-GATES.md`).

## Vendor pointer files

`CLAUDE.md`, `GEMINI.md`, and `.github/copilot-instructions.md` are pointers to this file only. If one grows substance, the drift gate reports it.
