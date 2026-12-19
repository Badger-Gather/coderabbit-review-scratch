# Composition — how kit pages are put together (v2)

v2 replaces v1's grammar. v1 made the contained panel the default section
and treated open sections as breathing room between boxes; the result,
across five demonstration sites, was pages that read as stacks of identical
rounded rectangles — Nicholas's central criticism in the design-judgment
brief (December 2026). v2 inverts the default: **a page is an editorial
composition in which containment is one device among several, used where
it means something.** Read with `docs/ANTI-PATTERNS.md`; the two documents
are the kit's composition law.

## 1. A page is an assembly, never a bespoke design

Every page is an ordered list of sections drawn from the component library,
wrapped by the builder in `[data-k-section]` elements. A page that needs a
shape no component offers is a component admission case (WORKFLOWS #3), not
a one-off layout. But assembly is not the design: the *choices* — which
sections, in which register, at which width and density — are the design,
and they are made per site from its art-direction brief (§4), not inherited
from the last site built.

## 2. The registers — five ways a section can sit on a page

Every section takes one register, chosen by its job:

- **Open** — on the page ground, no boundary. The default for editorial
  matter: introductions, explanations, stories, lists of facts. The
  heading, the measure, and white space do the organising.
- **Contained** — a panel with a real boundary. Reserved for things a
  reader *uses* or that are genuinely one object: a form, a tool, a
  directory, one event, a pricing plan being compared. If you cannot name
  the single object inside the boundary, it should not have one (AP-03).
- **Band** — full-bleed colour or imagery, square-edged, a change of
  register: a statistics band, a photograph at full width, the closing
  call to action. At most two per page, never adjacent.
- **Editorial grid** — two or more columns of unequal weight (a sticky
  heading rail beside flowing content; a 7/5 split; a three-column text
  layout for reference matter). The asymmetry is the point: it tells the
  reader what leads.
- **Media-led** — the image is the section: a full-width photograph with a
  caption, a screenshot demonstration, a gallery. Text serves the image,
  not the reverse.

**Sequence rules.** No more than two contained sections in a row. No two
bands adjacent. Every page of more than three sections uses at least three
registers. A homepage that is one register throughout is a finding in the
design review, whatever the register is. One named variant is exempt from
these rules: look E (§2.1), where containment is the composition itself.

### 2.1 Named variant — look E (Public's settled composition)

Look E is a named, selectable composition variant, not a default. It is
Public's settled composition (Nicholas's ruling, recorded in Public's own
build as `data-palette="e"` in `src/render/layout.mjs`, with palette `e`
defined in `src/styles/blocks.css`: "neutral frames, family accents … each
programme's colour in the outlines only").

**Selection.** A site uses look E only when its art-direction brief (§4)
selects it by name. Choosing a theme — including the Public theme — does
not by itself select look E, and no site is treated as a look-E site
without that recorded selection.

**The variant's rules.**

- Every section sits inside a plain panel with a real visible boundary —
  a panel edge or border, never a tint or a background-colour change
  pretending to be one (the boundary craft in CHARACTER.md R6 applies in
  full).
- The panels themselves are plain: the paper ground (`--paper` in Public's
  palette `e`), no programme fill inside the panel.
- Colour lives in the outlines only: a programme's colour is carried by
  the panel's full outline (its `--fr-panel-edge`, in the programme's deep
  shade; sections with no programme keep the ink), never by a coloured
  fill, and never by an accent bar (R5 applies unchanged).

**Exemption.** A site whose brief has selected look E is exempt from
AP-03 ("every section inside a bordered card") and from the §2 sequence
rules that containment-as-the-rule conflicts with (the two-contained-in-a-row
limit and the three-registers requirement). The exemption covers that site
only. For every site that has not selected look E, AP-03 and the sequence
rules apply exactly as written — look E does not weaken them, and a page
of panels on a non-look-E site is still the AP-03 finding.

## 3. Rhythm, width, and density

- **Widths vary on purpose.** The kit's measures are a palette, not a
  default: narrow (prose), standard (mixed pages), wide (media, tables,
  demonstrations). A page may move between them; the movement is a
  transition the reader can feel.
- **Spacing has registers too.** Tight grouping inside a subject, a
  generous gap at a change of subject. Uniform section spacing down a
  whole page is AP-15.
- **Density follows the job.** Public surfaces are airy; operational
  surfaces (admin, forms) are denser. Density is set by composition and
  prose style, never by shrinking type below the floors in
  `tokens/tokens.md`.
- **One focal point per page** — usually the hero. Everything after it is
  in descending order of the reader's need, and the page's primary action
  appears where the argument earns it, not only in a closing band.

## 4. The art-direction brief comes first

Before a site (or a substantial redesign) is built, its brief is written
and kept with the site: the organisation, its audience, its purpose, the
impression it should leave, its existing identity, its material (what
photography, screenshots, or artwork it genuinely has), and the external
references informing it (`research/DESIGN-REFERENCES.md`). The brief names:

- the hero type (§5) and why;
- the type pairing and the typographic character;
- the colour distribution (what leads, what is accent, what is ground);
- the imagery approach (photography-led, screenshot-led, editorial,
  text-only) — "none" is an answer, decoration is not;
- which registers the homepage will use, in order.

Two sites whose briefs could be swapped without changing a decision are
not yet designed. Identity must survive grayscale: if removing colour
makes two kit sites indistinguishable, the composition — not the palette —
is what to change.

## 5. Heroes are chosen, not defaulted

The hero family (all in the kit; the formula "pill + heading + paragraph +
two buttons + illustration right" is retired, AP-14):

- **Typography-led** — the heading itself, set large and well, is the
  visual. For organisations whose authority is verbal: institutions,
  professional services, editorial sites.
- **Photography-led** — a real photograph leads (full-width, split, or
  Public's circular-crop collage where that is the organisation's own
  treatment). Only where the photography is genuinely the organisation's
  world.
- **Product-demonstration** — a framed screenshot of the real product
  beside or below the words (`hero-media--shot`, `product-demo`). The
  default for software, and for Badger Gather itself.
- **Editorial** — a magazine opening: headline, standfirst, byline/date
  furniture, a column structure. For content-led organisations.
- **Text-only, restrained** — a short heading and one paragraph on an
  open ground. For pages whose job is a task (pay an invoice, find a
  form), and for organisations whose credibility is understatement.
- **Band** — the deep full-bleed band, retained for poster-voice and
  institutional pages.

Not every page needs a hero at all: interior task pages open with a
heading and get to work.

## 6. Page archetypes (starting points, not templates)

- **Homepage** — hero (chosen per §5) → the offer, in the register it
  deserves → evidence (a demonstration, real numbers, named work) →
  participation or process → questions → closing action, integrated where
  the argument lands. Each homepage does one job: Public's showcases,
  SPILL's starts the intake, Connect's is a work dashboard.
- **Product page** — demonstration first or second, capabilities as
  evidence beside screenshots, comparison only where a real choice
  exists, then the route to act.
- **Editorial page** — open sections and editorial grids; at most one
  pull quote; ends with a door (a link or action), not a full stop.
- **Directory/schedule pages** — contained by right (they are tools):
  resource-collection, event-list, team-directory, with provenance and
  currency lines.
- **Form pages** — a restrained opening, the form, and "what happens
  next" beside it.
- **Admin pages** — admin-shell; density and predictability are the
  service.

## 7. Honesty furniture is composition

Trust signals are designed elements, carried as before: the
announcement-bar for closures and deadlines, provenance and currency
lines on directories, demonstration captions on screenshots, "what
happens next" beside forms, and a single plain demonstration label on
test surfaces (footer or about line — AP-18). A page missing its honesty
furniture is not finished.

## 8. Mobile is the same composition, stacked

No separate mobile design: sections stack in DOM order, grids collapse
in reading order, media follows its heading. If a page only makes sense
wide, its composition is wrong, not its breakpoint.

## 9. Exhibits, colour fields, and page assembly (Direction A refinement)

Three rules earned by rendered criticism on the Badger Gather
Direction A refinement (December 2026; the passes are recorded in
`sites/directions/gather-a/DESIGN-NOTES-A.md`):

- **Screenshots are exhibits, and a layered exhibit never covers a
  caption.** Product screens take the one `shot-frame` treatment —
  frame, mat, and a caption naming the product, what the screen shows,
  and the data's status. Where a detail exhibit overlaps a main one,
  the main caption is written to fit the clear zone beside the overlap,
  and the overlap is placed on the side the caption does not read from.
  A caption that runs under an overlap is a defect, however good the
  layering looks.
- **One colour field per closing.** A closing band and a footer in the
  same colour, adjacent, read as one mass with a seam — not as a
  signature. A page gets one full-strength colour field at its foot:
  either a coloured closing band over a quiet footer, or an open
  closing ask on the page ground over a coloured footer. Decide in the
  art-direction brief, not at build time.
- **A page loads what its components depend on.** Every component a
  page uses — and every dependency its registry record declares — has
  its CSS on the page. The failure mode is silent: a band with no
  background and a heading in footer-white on cream. Check the
  registry's dependency list when assembling a page, the way the
  registry is checked when generating one.

## 10. Operational surfaces: controls live inside the panel they act on

On operational surfaces (admin, queues, mail, directories — the products'
working screens), placement is part of containment: **a screen's control
cluster sits inside the panel it acts on.** Filters stand inside the card
whose results they filter; an action row (select-all, a bulk action) sits
inside the panel it acts on — not standing flat on the page ground above
or below it. A control floating outside its panel reads as belonging to
the page, or to nothing, and the second containers sweep on SPILL found
exactly that fault twice on live screens (the Email Opens filter cluster
above its carded results; the Membership pipeline's "Select All / Request
Forms Redo" row beneath the last panel). Nicholas directed containering
the remainder, 4 December 2026. This is an operational-surfaces rule: it
does not extend the containment register to public pages, which compose
under §§1–9. Checked at design review (WORKFLOWS #8).

---

*Supersedes COMPOSITION.md v1 (refinement pass). The change of law: v1 §2
made containment the default; CHARACTER.md R6 is amended accordingly —
containment with a real boundary remains the rule for the three products'
own surfaces, where it is their established identity, and becomes a
per-site art-direction choice for new sites.*
