# Design critique record — <study or site name>

*The design-quality gate's record (docs/DESIGN-PROCESS.md §2.2).
Analysis only: every point names the brief objective or gate
criterion it serves. Reaction and direction are returned with the
question — what problem is inadequately solved by what we are
seeing?*

- **Brief objectives under test** — copied from BRIEF.md, not
  paraphrased.
- **Criteria scores** — originality · cohesion · brand
  distinctiveness · typography · composition · imagery · editorial
  quality · storytelling · credibility. Each: a judgment in prose
  with the rendered evidence for it. No bare percentages; any
  comparative estimate names its reference sites.
- **Named tests** — swap test · hand test · five-second test ·
  grayscale · plates-removed · plates-only. Result and evidence
  for each.
- **Benchmark comparison** — rendered beside two or three named
  reference sites at the same width; the differences, written down.
- **Faults, in order of seriousness** — each classified visual /
  editorial / structural / technical, each with its fix or its
  reason for acceptance.
- **Verdict** — proceed / revise / discard, with the reasons. A
  discard is a successful outcome of exploration, and the study
  stays in the folder.

## Anti-pattern checklist — all 19 entries (docs/ANTI-PATTERNS.md)

*Work through every line against the rendered pages; record pass,
finding, or a deliberate recorded exception for each. Entries marked
"gate" are also flagged report-only by `gates/check-anti-patterns.mjs`
— a clean gate report does not clear the line, because each scan only
sees the shapes named in gates/KNOWN-FINDINGS.md. The other 15 entries
are design-review duties only: this checklist is where they are
discharged.*

- [ ] **AP-01** — The eyebrow pill above the hero heading *(gate)*
- [ ] **AP-02** — Decorative badges and status pills without information
- [ ] **AP-03** — Every section inside a bordered card
- [ ] **AP-04** — Cards nested inside cards *(gate: `[data-k-section]` nesting and `.k-card`/`.k-panel` nesting)*
- [ ] **AP-05** — The three-column feature grid as default
- [ ] **AP-06** — Arbitrary pastel combinations
- [ ] **AP-07** — Excess borders and shadows
- [ ] **AP-08** — Overlapping decorative shapes
- [ ] **AP-09** — Simplistic geometric SVG illustration
- [ ] **AP-10** — Placeholder illustration presented as a product demonstration
- [ ] **AP-11** — The checkmark list
- [ ] **AP-12** — Gratuitous gradients
- [ ] **AP-13** — Centred everything
- [ ] **AP-14** — The identical hero on every site *(gate: collage hero on more than one page of one site only; the across-sites case is this line's duty)*
- [ ] **AP-15** — Uniform section spacing and rhythm
- [ ] **AP-16** — Generic calls to action
- [ ] **AP-17** — Elements that exist only to fill space
- [ ] **AP-18** — Process narration and developer language on public pages
- [ ] **AP-19** — Several entries inside one shared pill outline *(gate: shared pill outline visible in markup; the segmented control — one switch, Treatment 1 — is the recorded exception, not a finding)*
