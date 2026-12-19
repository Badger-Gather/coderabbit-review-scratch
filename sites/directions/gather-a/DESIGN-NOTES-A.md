# Design notes — Direction A deep refinement

*The working record of the refinement passes: what was rendered, what
the criticism found, what changed and why. CONCEPT.md is the concept;
research/COHESION.md is the applied research; this file is the
criticism. Passes are dated December 2026.*

## Before Pass 1 — what was inherited

Direction A as selected had two pages (home, products overview), a hero
whose screenshot showed one client's unit page inside Connect — the
unit being Badger SPILL, so the hero read as Connect running inside
SPILL — fake browser chrome on every frame, a five-step process in
five paragraphs, and plans/pay compressed onto the homepage. The
refinement rebuilt the imagery set first (one product per image, task
crops, MEDIA-RECORD.md), wrote CONCEPT.md, and built the full site:
home, products overview, three product pages, plans, about, register,
pay, contact, legal centre and three legal documents.

## Pass 1 — critique of the first full build

Rendered all 13 pages at desktop (1440) and mobile (390) and read them.

**Weakest areas, in order:**

1. **The hero composition fights itself (visual/structural).** The
   words column (0.82fr) is too narrow for the display face: the
   heading's first composed line wraps, giving three lines where two
   were set, and the layered detail exhibit sits exactly over the main
   exhibit's caption, so the page's first caption is unreadable. The
   screenshot is beside the text in the way Nicholas criticised — the
   two halves share nothing but a row.
2. **The closing band collides with the footer (visual).** The concept
   called the red band "the footer's colour arriving early"; rendered,
   band and footer are two red fields separated by nothing, reading as
   one mass with a seam. The concept was wrong at this point, and is
   amended in Pass 2: the site gets one red field (the footer), and
   the closing ask becomes an open movement on paper.
3. **Two pages shipped a broken band (technical).** Plans (and, on
   inspection, every page that did not load section-shell CSS) rendered
   the band transparent with its heading in footer-white on cream —
   invisible. Cause: `.k-band` rules live in section-shell; cta-band's
   registry record declares the dependency and the pages ignored it.
   A build error, and a generalisable one (see kit preservation).
4. **The footer wraps (visual).** The kit footer's grid is three
   columns; this site's footer has four groups, so Legal dropped to a
   second row on every page.
5. **Mobile has no navigation (structural).** The primary nav hides at
   phone width and no mobile-nav was included: a phone visitor could
   reach only the footer links. The header also crowds — the brand
   wraps to two lines beside the pay link and the button.
6. **The Connect movement's exhibit is mostly empty paper (editorial/
   visual).** The directory crop shows one person and a long empty
   panel — the demo seed is thin, and the crop kept the emptiness.
   The exhibit argues less than the admin screen it follows.

**What held up:** the plans page (open plan entries, the terms table,
the FAQ) reads as one designed page; the Public movement (words on the
axis, exhibit wide beneath) is the homepage's strongest passage and
becomes the model for the hero restructure; the process rail is the
quiet passage the concept wanted; captions name product, content, and
data status consistently; the pay strip is plain in the right way.

## Pass 2 — corrections (from the Pass 1 critique)

1. Hero restructured to the Public movement's model: words on the axis
   at reading measure, then the exhibit stack at wide measure below,
   overhanging into the products heading. The heading keeps its two
   composed lines at full display size. The overlap exhibit moves to
   the stack's right side, clear of the main caption.
2. Closing ask rebuilt as an open movement on paper (display heading,
   one line, the red button), placed before the pay strip on the
   homepage; interior pages use the same open close. The footer is
   the site's only red field. CONCEPT.md amended to match.
3. All pages audited for component CSS: every component a page uses —
   and its registry dependencies — is loaded. (Band pages no longer
   need section-shell once the band is gone; index keeps it for its
   text hero variant.)
4. Footer grid set to four columns in site.css.
5. Mobile navigation added to every page (kit mobile-nav, same items
   as the primary nav plus Pay an invoice); the header's pay link
   hides at phone width, where the panel carries it; the brand no
   longer wraps.
6. Connect directory crop tightened to the populated region.

## Pass 2 — critique of the corrected build

Rendered again in full (ga2 set) after the Pass 1 corrections.

**What the corrections bought.** The hero now opens the way the concept
says: two composed heading lines at full display size, a lede at
reading measure, then the exhibits wide — the page's first screen is
words, then proof. The footer stands in four columns. The plans page's
closing ask is visible and plain. Mobile has a working menu. The SPILL
page is the site's best interior: the workflow exhibit, the
training-path pair, and the ruled includes list carry the whole
argument with almost no prose.

**What Pass 2 still found:**

1. **The main caption still ran under the overlap (editorial).** Moving
   the overlap to the stack's right was not enough: the hero caption
   was one long line, and its tail passed under the detail exhibit.
   The fix is editorial, not geometric — the caption now says only what
   fits the clear zone ("The admin home, run by your officers."); what
   the admin home holds is legible in the exhibit itself and stated in
   the Connect movement. Recorded as a kit rule (COMPOSITION.md §9).
2. **The phone header collided (structural).** Brand, a labelled Menu
   toggle, and the Register button exceed 390px together; the toggle
   rendered on top of the button and the button's text clipped. At
   phone width the toggle is now the icon alone (its name stays in the
   markup), and the header action never wraps.
3. **The admin crop started mid-panel (visual).** The hero/Connect
   exhibit's crop began inside the screenshot's own header panel,
   leaving a sliver that read as a rendering fault. Re-cropped to begin
   at a panel boundary — a crop should start and end on the exhibited
   product's own boundaries, never mid-element.
4. **Small survivals.** The SPILL path exhibit ends mid-panel at its
   lower edge (accepted: an exhibit may crop a long screen, and the
   caption zone is clear); the pay page's lower half is empty until a
   lookup runs (accepted: a utility page's rest state is its form).

## Pass 3 — fresh-eyes critique against the acceptance questions

Rendered in full again (ga3 set) and read as a first-time visitor.

**Is it designed as a whole?** Yes, with one honest qualification. One
axis, one exhibit treatment, one caption contract, product colour spent
only on names and captions, one red field at the foot — the pages are
recognisably one site, and the interiors vary their composition by
purpose (SPILL demonstrates, plans tabulates, pay verifies, legal
reads). The qualification: the interior pages share one opening shape
(coloured-name heading, lede, then content) — deliberate and navigable,
but a visitor paging through all three product pages will feel the
template under the variation.

**Five-second understanding?** Yes on the homepage: heading, one
sentence, and a real product screen land inside five seconds, and the
two things a visitor can do (register interest, pay an invoice) are
both visible without scrolling. On interior pages the coloured product
name does the same work in about two seconds.

**Is the attention path deliberate?** Mostly. Homepage: claim →
exhibit → three movements in descending density → quiet process →
plans → decision → utility. The one weak joint is plans → closing ask:
two text-only movements in a row flatten the rhythm just before the
decision. It is mitigated by the ask's display heading and the pay
strip's rules, but a future pass should give the plans movement one
demonstration element or accept the flatness as the "rest" register —
the notes record it as an open weakness, not a solved one.

**Does every element earn its place?** Audited against the concept's
cut rule. Removed across the passes: the process paragraphs (became
the numbered rail), the feature lists (became the movements), the red
band, the second hero button's competition (it is a quiet secondary),
the header pay link at phone width. Remaining candidates a stricter
pass would cut: the products overview page largely restates the
homepage's movements (its defence is that it is the nav's landing and
the comparison surface — the defence holds, barely); the footer
carries three nav groups for a thirteen-page site (kept: the legal
group is a trust element, not navigation fat).

**Honest weaknesses.** (1) The demo seed data is thin — the directory
exhibit shows one person, and no crop can make it look lived-in; a
richer demonstration dataset would raise every exhibit on the site.
(2) The site has no photography or imagery of its own beyond product
screens — deliberate under the concept, but it caps how warm the site
can feel. (3) The plans→ask rhythm flattening above. (4) The legal
documents are structural placeholders; their real text is a legal
deliverable, not a design one, and is outstanding.

**Estimate.** Against Nicholas's 30% for the pre-refinement directions
and the ~55% the design-judgment pass scored itself: this refinement
stands at roughly **75–80%** of the expected quality. The remaining
distance is mostly not composition — it is the thin demo data, the
absent imagery library, and legal/pricing content that design cannot
supply.

## Kit preservation — what generalised, what stayed site-specific

**Into the kit:**
- `shot-frame` component (built in stage 2 of this refinement): the
  one exhibit treatment, with the caption contract and the layered and
  paired variants; hero-media and product-demo frames aligned to it,
  browser-dot bars removed everywhere including builder fragments.
- COMPOSITION.md §9: exhibits never cover captions (write the caption
  to the clear zone); one colour field per closing; a page loads its
  components' registry dependencies.
- ANTI-PATTERNS: no new entries — the band/footer collision and the
  covered caption are composition faults, recorded in COMPOSITION.md
  rather than the pattern library.

**Site-specific (not kit, not template):** the six-movement homepage
rhythm, the exhibit choices and crops, the product colour key
assignment, the open closing ask as this site's closing form, and
site.css itself. The homepage is a composition built from kit parts,
not a kit template; another site taking the same parts should compose
differently.

## Verification (after Pass 3)

- Axe over all thirteen pages: zero serious or critical violations.
  The single recurring finding is a moderate `region` note on the
  editing demonstration's own toolbar — kit review tooling, labelled
  on the page as not part of the page.
- Playwright suite: 119 passed, including the shot-frame baselines
  regenerated in the stage-2 commit that names the visual change.
- Editability: every visible text on the thirteen pages carries a
  data-edit-key; the hero's three variants, the replaceable hero
  exhibit (image, alt, caption, and accent change together), the
  hidable plans section, and the movable product section all still
  work through the editing demonstration.
