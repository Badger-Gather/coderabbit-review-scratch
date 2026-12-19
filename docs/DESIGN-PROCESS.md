# Design process — how design work is done in this kit

*This document replaces the kit's previous working method for visual
design. It has three parts: (1) a root-cause assessment of why the
kit's first design passes produced mediocre websites, written from
this project's own record; (2) the studio methodology that replaces
that method, with a design-quality gate separate from the technical
gates; (3) what the kit must gain or change so the method is
supported rather than fought.*

*Rule zero, from Nicholas, 3 December 2026: **the kit serves the
design; the design does not serve the kit.** Where this document and
an older kit document disagree about design method, this document
governs.*

---

# Part 1 — Root cause: why four passes produced mediocre design

Four substantial passes worked on the corporate site's design between
the kit's first build and Nicholas's rejection of the refined
Direction A: the kit v1 build, the character pass, the refinement
pass (section library + registry + five demos), the design-judgment
pass (anti-patterns + five directions), and the Direction A deep
refinement. Each pass fixed real faults. Each pass was rejected or
heavily qualified on the same underlying ground: the result read as
assembled, generic, and inherited — a template wearing the products'
clothes. This part tests the nine hypotheses in Nicholas's brief
against the project's own record and states which process faults are
proven, which are not, and what actually caused the pattern.

## 1.1 The evidence, pass by pass

**Kit v1 (build first, design never).** The kit's first act was
thirteen components, a builder, and a gallery — engineering artefacts,
each with a contract. The first website (the choir proof) was
assembled from those components to prove the builder worked. No art
direction, identity, or composition document existed; `CHARACTER.md`
was written only in the *next* pass, after Nicholas called the output
"soulless and looks nothing like the 3 sites." The design question
was never asked in v1; the build question was answered completely.
This is the original fault, and every later pass inherited its terms:
design work in this project has always been *revision of something
already built*.

**Character pass (identity inherited, not chosen).** The pass derived
the kit's visual character from the three products' CSS — Baloo,
Montserrat, cream paper, Badger red, ledged pills — and recorded the
result as "the family resemblance." It never asked whether Badger
Gather should look like Badger Supports; resemblance to the products
was the brief's own success criterion. Nicholas's later verdict names
the cost: "no compelling brand identity… inherited from Badger
Supports rather than deliberately developed for Badger Gather." The
inheritance was not an accident of execution. It was the assignment.

**Refinement pass (capability mistaken for quality).** The pass
expanded the section library to eighteen components, built the
registry, and generated five demo sites. The five sites shared one
composition grammar, and Nicholas's verdict was precise: "variations
of one template rather than independently designed websites… ~30% of
the way toward the quality I expect." The pass measured itself by
coverage — how many section types, demos, and gates existed — which
is an engineering measure. Nothing in the pass could have detected
that the sites were interchangeable, because no step in it compared
the sites to each other as designs.

**Design-judgment pass (judgment deferred upward).** This pass came
closest to a design method: research on 26 real sites, an
anti-pattern library, per-direction art-direction briefs, five
genuinely different directions. Two faults are visible in its own
review (`DESIGN-REVIEW.md`). First, its research method: the 26 sites
were "read as rendered pages via text fetch… layout and colour
inferred from page structure and copy rather than pixels" — a study
of visual design conducted without looking at the designs. The
synthesis is good prose about design; it is not visual knowledge.
Second, the pass's own review judged Gather B (editorial) and Choir B
(poster) the strongest — "Direction B and Choir B — yes, as first
presentations a studio would defend. Gather A — close; it is the most
conventional of the five by design" — and then presented all five to
Nicholas anyway, including the one it had already judged conventional.
The selection decision, the single most consequential design act in
the pass, was handed upward instead of exercised. Nicholas chose A,
the direction the process itself had ranked weakest of the three
Gather options on design grounds (its brief was literally "evolve the
current identity," so its distinctness was "bounded by intent").

**Direction A deep refinement (concept as rationalisation).**
`CONCEPT.md` — "The work, exhibited on paper" — was written in stage 1
of the refinement, *after* Direction A already existed as two built
pages with a hero, a frame treatment, and the products' cream ground.
The concept describes, accurately and elegantly, the composition that
was already there: real screens as framed exhibits on the family's
cream paper. It could not have produced a different composition,
because it was written to fit one. The three critique passes that
followed are dominated by local, correctable faults — a caption
running under an overlapping exhibit, a footer grid wrapping, a phone
header colliding, a band rendered invisible by a missing stylesheet
(`DESIGN-NOTES-A.md`, Passes 1–2). These are checklist-shaped
criticisms: each names a defect and its fix. The one whole-page
question (Pass 3: "is it designed as a whole?") was asked only after
the composition was final, answered "yes, with one honest
qualification," and the qualification — interior pages sharing one
opening shape, "the template under the variation" — was recorded and
not acted on. The final self-estimate was 75–80% of the expected
standard. Nicholas's verdict on the same artefact: "still not
acceptable… still feels like a generic AI-generated website… a
technical product walkthrough rather than a professionally designed
corporate website." The gap between 75–80% and that verdict is the
single most damning artefact in this record.

## 1.2 The hypotheses, tested

| # | Hypothesis (Nicholas's brief) | Verdict | Evidence |
|---|---|---|---|
| H1 | Kit components unnecessarily constrain the design | **Proven as process, not as code** | Composition in every pass started from the existing component inventory (v1's thirteen, then the eighteen sections). No pass ever composed a page from a blank sheet and then asked what the kit needed. But the same components were re-skinned into five genuinely different directions in one pass, so the code did not prevent difference; the *order of work* did. |
| H2 | Page-generation templates produce predictable compositions | **Proven** | The builder's page templates and the five-register grammar produced the same rhythm on every demo; Nicholas identified the choir and corporate sites as one template in two colourways, and Pass 3 of the refinement found the same shape under all three product pages. |
| H3 | Design decisions made per-section, not per-page | **Proven** | Every pass report is organised by component and section; critiques enumerate per-element faults. Whole-page questions appear once (refinement Pass 3), at the end, as commentary rather than as a gate anything had to pass. |
| H4 | Excessive emphasis on component reuse | **Proven** | AGENTS.md rule 2 ("components before new code") was applied to *design* work, where it does not belong: it made the inventory the starting point of composition. Reuse is a virtue at implementation time; at design time it is a constraint smuggled in as a virtue. |
| H5 | Consistency confused with uniformity | **Proven** | COMPOSITION.md v2's five registers, one left axis, and one exhibit treatment were applied to every page of the refined site. The result was consistent the way a form is consistent. The reference research the project itself gathered says the opposite: strong pages "vary density deliberately" and "no two consecutive sections share a layout" (DESIGN-REFERENCES synthesis). The kit encoded uniformity and called it cohesion. |
| H6 | Screenshots compensate for insufficient art direction | **Proven** | The refinement's Pass 1 critique records the hero exhibit as "mostly empty paper" (thin demo seed) — and the exhibit shipped as the hero anyway, because the composition needed visual weight. A full-page Public screenshot 6,090px tall was used as a homepage movement: an entire interface deployed where the design needed *a* visual event. When the composition is weak, screenshots get bigger; that is the tell. |
| H7 | Implementation begins before a strong concept exists | **Proven** | v1: no concept at all. Character pass: tokens before identity. Refinement: library before composition. Gather A: concept written after two pages existed, describing them. In four passes, a concept preceded implementation zero times. |
| H8 | Feedback applied literally, as a checklist | **Proven** | Each of Nicholas's complaints produced a named, local, verifiable fix — coloured bars removed (v1.0.1), eyebrow pill removed, checkmarks removed (AP-11), helper text cut — while the composition generating the complaints survived each fix. The anti-pattern library, this project's proudest design artefact, is itself a checklist: it can certify the *absence* of listed faults, and the passes repeatedly read that certification as the *presence* of design. |
| H9 | Gates measure correctness, not quality | **Proven** | The Playwright suite stood at 116–119 passing tests, with axe clean, at every stage Nicholas rejected. The only design gate in QUALITY-GATES.md is #14, Nicholas's visual approval — a human gate placed at the *end* of the pipeline, after the implementation cost is sunk, exercised by the one person the process was supposed to serve. No internal gate could fail a page for being generic. |

## 1.3 What cannot be proven from this record

- **That the components, as code, are bad.** They were never given a
  strong composition to serve. The record shows a process failure, and
  it would be a further error — the same error, inverted — to respond
  by discarding working engineering.
- **That any individual pass author lacked design ability.** The
  analytical writing in the reviews is strong; several correct
  judgments (B and Choir B ranked first; the caption and axis
  findings) were made and then not given authority over the outcome.
  The record cannot separate skill from a process that never let
  judgment act early.
- **That a different direction would have been accepted.** Direction B
  was never developed past two pages; its strength is asserted by the
  same review process whose estimates proved unreliable. Unknown.
- **That more research would have helped.** Research volume was not
  the deficit — 26 sites, a cohesion study, a benchmarking catalog.
  The deficit was that research was consumed as prose principles and
  checklists, never as visual study, and never *before* composition.

## 1.4 The root cause, stated plainly

The process ran **backwards**. It built components, assembled pages,
inserted content, added visuals, and corrected complaints — in that
order, four times. Design, where it appeared at all, appeared as the
last step (critique of the built thing) instead of the first
(identity, exploration, composition, selection). Three reinforcing
habits kept it backwards:

1. **Proof-of-kit displaced proof-of-design.** Each pass's real
   deliverable was evidence that the kit worked — coverage, gates,
   demos, editability. A pass could succeed completely on its own
   terms while the website stayed mediocre, and several did.
2. **Self-assessment measured improvement, not standard.** The
   internal scale (30 → 55 → 75–80%) tracked distance from the
   previous version. A process that grades against its own last
   attempt will always report progress and will be surprised by every
   rejection.
3. **Judgment was documented instead of exercised.** The passes are
   full of correct critical observations recorded in files — and then
   routed around: the conventional direction presented anyway, the
   template-under-the-variation noted and kept, the empty hero
   exhibit shipped. Writing a criticism down was treated as answering
   it.

Part 2 defines the replacement method. Its non-negotiable features
follow directly from this diagnosis: identity and composition are
explored **before** implementation and **away from** the component
inventory; weak explorations are discarded by the designer, not
presented for rescue; the design-quality gate sits **before**
implementation and is graded against external references, not against
the last version; and the kit is extended **after** a design is
selected, to serve it.

*(Part 2 — the studio methodology — and Part 3 — the kit mapping —
follow in this document.)*

---

# Part 2 — The studio methodology (the replacement method)

Researched from professional practice and published case studies
(full notes with sources: the research file for this pass; key
sources are named inline). The through-line of every source:
**professional studios do not start with screens.** They agree a
brief, settle strategy and identity in cheap artefacts, diverge
before they converge, and judge work against the brief — never
against taste, and never against the last version.

## 2.1 The staged method

Every website or substantial redesign runs these stages **in
order**. A stage's artefact is the entry ticket to the next stage.
No stage may be skipped by pleading that its output is obvious —
"obvious" is what the old process said at exactly these points.

| # | Stage | Artefact | What it prevents (Part 1 ref) |
|---|---|---|---|
| 0 | **Creative brief** — objectives, audience, the visitor's core transaction, personality in 3–5 adjectives, anti-goals ("if this project went badly wrong, it would look like…"), constraints, approved business facts | `BRIEF.md` in the site's design-studies folder | Designing to an unspoken brief (H3, H8). The brief is also the critique's yardstick — critique without stated objectives collapses into taste (Connor & Irizarry, *Discussing Design*) |
| 1 | **Strategy & identity** — the onliness statement ("the only ___ that ___", Neumeier), then the identity system: wordmark, type, colour, graphic language, imagery treatment, voice — tested by the swap test and the hand test | `IDENTITY.md` + identity tests recorded | Inherited or category-average identity (the character-pass fault). Identity expresses strategy; it cannot invent it |
| 2 | **Style tiles** — the visual language as real type, colour values, and element treatments tied to adjectives, with **no layout** (Samantha Warren: Listen → Interpret → Define → Iterate; conservative / moderate / aggressive variants) | Rendered tiles (HTML) | Moodboard false alignment (images carry no stated reason — annotate every reference with the one attribute borrowed, or skip boards entirely) and comp fixation |
| 3 | **Composition studies** — at least three complete homepage compositions, built free-form, **kit components forbidden**; divergence is scheduled, not hoped for (Double Diamond's Develop phase) | Study pages in `sites/design-studies/` | Premature convergence on the first workable — usually most conventional — idea (H1, H2, H7) |
| 4 | **Design-quality gate** — structured critique and selection (§2.2). Weak studies are discarded **by the designer, in writing**; only the selected concept proceeds | Critique record (`EXPLORATION.md`) | Judgment documented instead of exercised; mediocre options presented for rescue (the design-judgment pass's fault) |
| 5 | **High-fidelity refinement** — the selected concept completed (homepage + representative interior pages), desktop and phone composed **separately, extremes first** (Work & Co, Alaska Airlines), with real content at real density (NN/g: raise the content-fidelity dial early); at least two critique rounds against §2.2, fixes between | Refined studies + `REFINEMENT.md` | The scroll-marathon mobile page; placeholder copy hiding real failures; single-pass self-approval (H9's design half) |
| 6 | **Implementation** — the design is built with the kit's engineering: builder, components, editing tiers, technical gates. Where the kit cannot express the design, the design wins and stage 7 is triggered | The site | The design serving the kit (rule zero) |
| 7 | **Kit extension** — after a design is selected and built, what generalises is extracted into the kit: primitives, components, composition capabilities. Extraction is a separate, reviewed change; a successful design is never frozen into a template | Kit change + ADR where architectural | One site's composition becoming every site's template (H2, H5) |

Foundations work (grid, type scale, colour rules with accessibility
used as a *generative filter* — Clearleft × Imperial: a contrast
grid eliminated most of a 27-colour palette's combinations by rule,
not taste) belongs to stages 1–2, before pages are composed
(Müller-Brockmann: the grid is an aid, not a guarantee — and it is
decided first).

**Imagery discipline (the brief's imagery approach, stage 1, states
it):** a photograph is used **once** on a site (Nicholas, 12 November
2026). The one exception is directions/wayfinding photography of the
same destination, which may repeat where several pages give directions
to that place. Each site also keeps a **banned-asset list** (in the
site's root, `banned-assets.json`: file names or SHA-256 hashes, each
with its reason and the ruling's date) — a banned photograph is never
used anywhere on any site; the first bans were set 23 November 2026 and
live in the products. `gates/check-photos.mjs` scans a built site and
reports any photograph used twice and any banned asset present; it
reports, never blocks.

## 2.2 The design-quality gate (separate from the technical gates)

The technical gates (QUALITY-GATES.md) certify correctness. This
gate certifies design. It runs at stage 4 and again at stage 5, and
**no implementation begins until it passes**. It is a human gate
exercised by the designer first and by Nicholas at selection —
moved upstream, where the old process's only design gate (visual
approval, #14) sat at the end, after the cost was sunk.

**Criteria** (each scored in writing, against the brief):
originality · visual cohesion · brand distinctiveness · typography
· composition · imagery · editorial quality · visual storytelling ·
professional credibility for the intended audience.

**Procedure** (Connor & Irizarry's discipline, made literal):
1. **Analysis only.** Every criticism names the brief objective or
   criterion it serves. Reaction ("I don't like it") and direction
   ("make it bigger") are returned with one question: *what problem
   is inadequately solved by what we are seeing?*
2. **Named tests.** Swap test (a competitor's name in the design —
   if it still works, it is undifferentiated); hand test (logo
   covered — is it still this company?); five-second test (claim,
   offer, and one action legible); grayscale test; plates-removed
   test (the page must argue with its imagery taken out — imagery
   is evidence, not structure); plates-only test (the imagery must
   not argue a different site's identity).
3. **Side-by-side benchmarking.** The study is rendered beside two
   or three named reference sites from the research set, at the
   same width, and the differences are written down. Benchmarks are
   chosen for the site's sector and ambition, not for convenience.
4. **Scoring discipline.** Work is graded against the brief and the
   benchmark set — **never against the previous version**.
   Percentage estimates are permitted only when anchored to named
   references ("between X and Y in composition discipline"), never
   as bare numbers. Improvement over our own last attempt is not
   evidence of quality; Part 1 §1.1 is the standing proof.
5. **Discards are deliverables.** Every discarded study stays in
   the folder with its reasons. Presenting only survivors hides
   the exploration and invites re-walking dead ends.

**Nicholas's approvals in the new method** move to where they are
cheap: the identity (stage 1–2 output) and the selected composition
(stage 4–5 output). Implementation after those approvals needs
conformance review (does the build match the approved design?),
not fresh design approval.

## 2.3 Working rules for an AI-assisted studio

The research's transfer notes, adopted as rules:

- **The brief is the highest-leverage document in the building.**
  A generator converges instantly and plausibly on the category
  average — precisely what the swap test detects. No brief, no
  generation.
- **Divergence is scheduled.** Generation defaults to convergence;
  the conservative/moderate/aggressive spread at style-tile stage
  and the three-study minimum at composition stage are quotas, not
  aspirations.
- **Moodboards are annotated or skipped.** Every reference names
  the one attribute borrowed and what is ignored; the board is then
  converted into written principles. An unannotated board is not
  an artefact.
- **Critique runs as a checklist because there is no corridor.**
  §2.2's procedure is applied literally, in writing, by a pass
  that did not produce the work where the work allows it.
- **Real content early.** Fictional-but-specific content at real
  density from stage 3 onward; placeholder copy is a finding.

---

# Part 3 — Kit mapping: what the kit must gain or change

Part 1's diagnosis was procedural, not technical: the kit's
engineering (builder, vendoring, editing tiers, gates, Playwright)
was never shown to be bad — it was simply allowed to go first. The
mapping therefore separates the layers the old process blurred, and
changes only what the diagnosis justifies.

## 3.1 The layers, separated

| Layer | What it is | Kit's job |
|---|---|---|
| **Technical foundations** | Builder, config schema, vendoring + pins, editing tiers, gates, tests, language checks | Unchanged. Reliable, and not the problem |
| **Design primitives** | Grid mechanics, type-scale mechanics, plate/media treatments, spacing systems | The kit provides *mechanics* (a grid can be declared, a scale can be set) — never the choices themselves |
| **Components** | Implementation vocabulary: the rendered form of recurring elements | **Demoted.** Components serve a selected design at stage 6. AGENTS.md rule 2 ("components before new code") applies to implementation only; it is explicitly void during design stages 0–5, where starting from the inventory is the H1/H4 fault |
| **Composition capabilities** | What a page *can* be: registers, entry/table/plate grammars, hero families | Grows only by stage-7 extraction from selected designs, each with the design it came from named |
| **Art direction** | Per-site: brief, identity, tiles, studies, critique records | **New kit-supported layer**: the design-studies convention and templates (§3.2). Art direction is a per-site artefact, never a kit default |
| **Brand identity** | A site's own identity system | Lives with the site (`IDENTITY.md`). **The kit stops shipping identities as defaults**: the kit's existing themes are henceforth *worked examples* (the products' identities, the choir's), labelled as such — a new site that starts from a kit theme has started from someone else's identity, which is the character-pass fault in product form |

## 3.2 Changes made with this document

1. **This document** — the method itself, with the design-quality
   gate defined separately from QUALITY-GATES.md.
2. **ADR-008** — records the reversal as an architecture decision:
   design precedes implementation; the kit is extended after
   selection, not consulted before it.
3. **Templates** (`docs/design-templates/`) — `BRIEF.md`,
   `STYLE-TILE.md`, `CRITIQUE.md`: the stage 0, 2, and 4 artefacts
   as fill-in documents, so the method is executable by a fresh
   session without re-deriving it.
4. **AGENTS.md** — this document added to the map; rule 2 scoped
   to implementation.
5. **WORKFLOWS.md** — workflow #1 (initialise a website) now opens
   with the design stages; workflow #8 (design review) points at
   §2.2 instead of a self-review checklist.

## 3.3 Changes deliberately NOT made

- **No component is deleted or rewritten.** Part 1 §1.3: the record
  does not prove the components bad; it proves they went first.
  Deleting them would repeat the error inverted — process by
  bonfire.
- **No new design tooling.** The method runs on documents, rendered
  HTML studies, and the existing screenshot harness. Tooling was
  not the constraint.
- **The three products are untouched**, and their themes remain
  theirs. The corporate site's new identity (developed under this
  method in `sites/design-studies/`) is a design study, not a kit
  theme, until a stage-7 extraction is separately justified.
- **Full implementation of the selected corporate design is a
  later assignment.** This pass proves the method on the design
  itself; building the production site from it — and extracting
  what generalises — waits for Nicholas's view of the design, per
  the method's own stage order.

---

# Part 4 — Nicholas's design preferences (recorded 3 December 2026)

*These are the owner's stated preferences for Badger Gather's own
surfaces, recorded with the context he gave them. They guide judgment;
they are not gates, tokens, or universal requirements, and they do not
bind the three products or client sites. A future session that treats
any line here as an absolute rule has misread this section — that
misreading is itself one of the faults recorded below.*

## 4.1 The preferences, in his framing

- **Warm over sterile.** Interfaces should feel warm and lived-in, not
  clinical. Cream grounds, paper texture, and colour are part of the
  warmth, not decoration on top of it.
- **Colourful but controlled.** A real palette, spent deliberately —
  colour carries identity and grouping, not noise. The family
  distribution is the model: one strong brand colour, programme
  colours as deep+tint pairs, neutrals that are warm.
- **Approachable typography.** Rounded, friendly display type (the
  Baloo 2 / Montserrat pairing) over corporate or editorial severity.
  Type should invite reading, not perform importance.
- **Meaningful visual richness.** Photography, graphics, layered
  composition, and interactive elements are wanted — where they carry
  meaning or demonstrate something real. Richness is a quality of the
  products he likes (Public above all), and its absence is a defect,
  not a virtue.
- **Rounded elements, used thoughtfully.** Generous radii, pills, and
  ledged buttons are the family's handwriting. The criticism was of
  repetition and defaulting, never of roundness itself.
- **Distinctive character.** A site should be recognisably itself.
  For Badger Gather, that character is a sibling of Connect, Public,
  and SPILL — same family, its own face.
- **Concise, natural wording.** Short, plain, human sentences under
  the language system. Concise is not austere: cutting words is an
  editorial act, not a licence to strip the page of life.
- **Professionalism without austerity.** Credibility comes from
  composition, accuracy, and finish — not from removing colour,
  warmth, or personality. A black-and-white editorial treatment is
  not more professional than a warm one; for this company it is less
  appropriate.

## 4.2 The correction this section exists to prevent

On 3 December 2026 Nicholas rejected "The Register" identity
(black/white/ochre, Libre Franklin, register tables) as a significant
regression — excessively austere, text-heavy, and lacking the
personality of the earlier work. The rejection was of the identity
substitution, not of the methodology in Parts 1–3, which stands.

The chain that produced it, recorded so it is not repeated: criticisms
of the original identity's *execution* (excess text, weak composition,
poorly drawn illustrations, generic conventions, repetitive layouts,
card overuse, badly integrated screenshots, weak cohesion) were read
as criticisms of the identity itself, and then applied as absolute
rules — anti-card, anti-illustration, anti-text — until the only
design left standing was an austere one. Each individual reading was
defensible; the compound was the opposite of what was asked.

The standing instruction: **feedback names a fault in an execution;
exercise judgment about its scope before generalising it.** When a
criticism and a preference in §4.1 appear to conflict, the preference
is the context the criticism was made in — resolve in favour of the
original identity, executed better.

## 4.3 What this means for the current work

Badger Gather's identity is the original one: Badger red
(`--palette-red-700`), warm cream paper with its dot texture, Baloo 2
display with Montserrat body, pastel programme pairs (Connect red,
Public peer green, SPILL milk blue), ink edges and ledged pills —
recovered from `tokens/tokens.css` and `tokens/themes/corporate.css`,
not reinvented. The open design problem is composition, richness, and
cohesion *within* that identity. New homepage compositions are
explored homepage-first (Part 2 method, §2.1 stages applied to one
page), compared against the three products, and no interior page is
rebuilt until Nicholas approves a homepage.
