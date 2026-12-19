# Anti-patterns — what kit sites must not do by default

Written for the design-judgment pass (December 2026), after Nicholas's verdict
that the kit's output read as generic AI-generated websites: "Do not simply fix
these individual issues. Determine why the kit repeatedly produces these
outcomes and correct the underlying design conventions."

Each entry: what it is, why it is a problem, when it is nevertheless the right
choice, and the stronger alternative the kit offers instead. These are
defaults, not bans — a deliberate, recorded exception beats a silent habit.
Where a pattern is mechanically detectable, the report-only check
`gates/check-anti-patterns.mjs` flags it; the rest are design-review duties
(WORKFLOWS #8), enumerated line by line in the anti-pattern checklist in
the critique template (`docs/design-templates/CRITIQUE.md`).

The root cause, stated once: the kit's earlier templates treated every page as
a stack of identical contained sections and every opening as the same
five-part formula. Components were correct; composition had no judgment in
it. These entries exist so the judgment is written down where a builder —
human or agent — will meet it before assembling a page.

---

## AP-01 — The eyebrow pill above the hero heading

**What:** a small pill-shaped label ("For organisations like yours") floating
above the main heading, carrying no information the heading doesn't.
**Why it fails:** it is the single most recognisable tic of generated landing
pages. It delays the actual message, spends the reader's first glance on a
category label, and exists because the template had a slot for it.
**When it's right:** when the label carries real, decision-relevant
information — a status ("Applications close 12 January"), a jurisdiction, a
content warning, the name of a programme the heading then describes.
**Instead:** let the heading open the page. If a fact must precede it, set it
as a plain line of text in the flow (a dateline, a breadcrumb, a status
line), not a decorated chip. The kit's hero components no longer ship an
eyebrow slot by default; `hero-kicker` exists for the informational case and
renders as unboxed text.

## AP-02 — Decorative badges and status pills without information

**What:** chips reading "New", "Popular", "Trusted", or coloured dots whose
only job is visual rhythm.
**Why it fails:** a badge is a claim. An unearned one teaches readers to
ignore all of them, including the ones that matter (a real deadline, a real
closure).
**When it's right:** genuine state — full, closed, postponed, two places
left — stated in words, dated where it can go stale.
**Instead:** put the fact in the sentence it belongs to. Reserve chip
styling for real state in operational interfaces.

## AP-03 — Every section inside a bordered card

**What:** the whole page as a vertical stack of large rounded rectangles
with ink outlines and shadows, one per section.
**Why it fails:** when everything is contained, nothing is emphasised; the
page reads as a parts list, not an argument. It is the visual signature of
assembly-from-a-library. Nicholas, on the refinement previews: "Nearly
every section is contained within a large rounded rectangle with a dark
outline and shadow."
**When it's right:** a section that is genuinely one object — a tool, a
form, a directory, one event — earns its boundary. A site whose
art-direction brief has selected the look E composition variant
(`docs/COMPOSITION.md` §2.1 — plain panels, colour in the outlines only)
is also exempt: containment is that variant's composition. The exemption
belongs to that site only; it does not weaken this entry for any site
that has not selected look E.
**Instead:** the composition grammar in COMPOSITION.md v2: open editorial
sections, background-colour sections, full-width media, and contained
sections alternate deliberately. A card must answer "what single thing is
inside this boundary?" before it is drawn.

## AP-04 — Cards nested inside cards

**What:** a bordered panel whose children are themselves bordered panels,
two or three levels deep.
**Why it fails:** each nesting level spends contrast and space to say
"grouping" again; the eye stops at the frames instead of the content.
**When it's right:** almost never on public pages. In admin interfaces, one
level (a settings card inside a page) is the ceiling.
**Instead:** group with spacing, headings, rules, and tint — hierarchy
without boxes. The anti-pattern gate flags nested `[data-k-section]` and
card-in-card built from the kit's own `.k-card` / `.k-panel` classes.

## AP-05 — The three-column feature grid as default

**What:** three (or four) equal cards, icon + heading + two lines, repeated
for every "features" need.
**Why it fails:** it forces unlike things into equal weight and equal
length; the reader learns nothing about what matters most. It is a layout
that requires no decision, which is exactly the problem.
**When it's right:** genuinely parallel items of genuinely equal weight —
three programmes, three prices — where comparison is the reader's task.
**Instead:** lead with the one thing that matters (a demonstration, a
story, a number), and demote the rest to a list, a table, or prose. If a
grid is used, vary it: one wide + two narrow, or an editorial split.

## AP-06 — Arbitrary pastel combinations

**What:** soft tints in several hues chosen because they "go", with no
relationship to the organisation.
**Why it fails:** pastel variety signals "template with colour options".
Colour in the products means something (CHARACTER.md §4.6): a programme
owns a deep+tint pair. Unowned colour is decoration wearing meaning's
clothes.
**When it's right:** a tint pair that belongs to a named programme, section,
or state — always with its word attached.
**Instead:** one house colour, programme pairs where programmes exist, and
restraint everywhere else. A page should survive in grayscale (see the
acceptance questions in the design review).

## AP-07 — Excess borders and shadows

**What:** outline + ledge + soft shadow + tint on every surface, all at
once.
**Why it fails:** depth cues compete; the page gets heavy and slow-looking.
The products use *one* depth device at a time (Connect's 1px ledge, SPILL's
3px press shadow, Public's soft lift) — restraint is what makes it read as
craft.
**When it's right:** interactive objects (buttons, cards that are links)
may carry the theme's one device.
**Instead:** pick the theme's single depth treatment; static editorial
surfaces get none.

## AP-08 — Overlapping decorative shapes

**What:** circles, blobs, and rings overlapping the hero or section edges,
saying nothing.
**Why it fails:** pure filler with a strong generated-design smell; both
refinement demos shipped the same overlapping-circle hero illustration,
which made two different organisations look like one template.
**When it's right:** a shape that *is* content — a photograph crop, a map,
a chart, a product's own established motif (SPILL's section waves).
**Instead:** if a hero needs a visual, use a real one (AP-10). If it
doesn't, a typography-led hero is stronger than a decorated one.

## AP-09 — Simplistic geometric SVG illustration

**What:** people and scenes drawn from circles, rounded rectangles, and
outlines by the site builder.
**Why it fails:** it reads as placeholder no matter how carefully drawn,
and it imposes one naive style on every organisation. The kit's generated
illustration set is retired as a default for this reason.
**When it's right:** a product's own established artwork (SPILL's mascot,
drawn for SPILL) is identity, not illustration-by-default — it stays with
its product.
**Instead:** photography, real product screenshots, an established icon
library for functional icons, or no image at all. Commissioned artwork is
a per-organisation art-direction decision, recorded in the site's brief.

## AP-10 — Placeholder illustration presented as a product demonstration

**What:** a drawn browser window with grey bars, captioned as if it showed
the software.
**Why it fails:** it claims evidence it doesn't contain. A company selling
software credibility cannot fake its central proof.
**When it's right:** never as a demonstration. A labelled schematic ("how
the queue flows") is a diagram, and is captioned as one.
**Instead:** sanitised screenshots of the real product (demonstration data
only), in a browser-frame composition, captioned with what the reader is
looking at. The Gather site does this with the discovery screenshot set.

## AP-11 — The checkmark list

**What:** a column of ✓-prefixed short claims as the main proof device.
**Why it fails:** checkmarks assert without evidencing; a list of six
unverifiable ticks is marketing noise, and the tick itself has become a
generated-design cliché.
**When it's right:** a genuine completion state in an operational UI
(steps done in a wizard) — there the tick is data.
**Instead:** one claim with its evidence beside it: a screenshot, a number,
a named mechanism. Where a list is needed, plain bullets in sentences.

## AP-12 — Gratuitous gradients

**What:** colour-fade backgrounds behind heroes and bands with no
organisational source.
**Why it fails:** the default backdrop of a decade of startup templates;
dates instantly and flattens type.
**When it's right:** a brand that genuinely specifies one (none of ours
does).
**Instead:** flat colour, paper texture, photography, or type at scale.

## AP-13 — Centred everything

**What:** hero, headings, and body copy all centre-aligned down the page.
**Why it fails:** centre alignment is a ceremony setting; applied to
everything it destroys the left edge the eye navigates by and makes long
pages feel like a stack of posters.
**When it's right:** a single short ceremonial moment — a poster band, a
one-line statement page.
**Instead:** left-aligned text with a deliberate measure; centre only by
decision, per section.

## AP-14 — The identical hero on every site

**What:** pill + large heading + short paragraph + two pill buttons +
illustration right, re-skinned per client.
**Why it fails:** it makes the builder's fingerprint louder than the
client's identity. Two of the kit's own demos shipped it side by side.
**When it's right:** never as a default. A hero is chosen from the hero
family (typography-led, photography-led, product-demonstration, editorial,
text-only) by the page's purpose and the organisation's material.
**Instead:** the art-direction brief for the site names its hero type and
why, before any page is built (COMPOSITION.md v2 §4).

## AP-15 — Uniform section spacing and rhythm

**What:** every section the same padding, the same gap, the same width, metronome-regular.
**Why it fails:** rhythm without variation is monotony; real editorial
design breathes unevenly — tight where things belong together, open where
the subject changes.
**When it's right:** operational pages (admin, forms) where predictability
is the service.
**Instead:** spacing tokens used in at least two registers per page;
density follows the argument (COMPOSITION.md v2 §3).

## AP-16 — Generic calls to action

**What:** "Get started", "Learn more", "Find out more" — buttons that
could sit on any website on earth.
**Why it fails:** the button is where the page's purpose becomes an action;
a generic label wastes the most valuable words on the page and tells the
reader the organisation hasn't decided what it wants.
**When it's right:** rarely; "Learn more" survives only where the
destination genuinely has no shorter honest name.
**Instead:** name the action and its object in the audience's words —
"Register interest", "Join the choir", "Pay an invoice", "Book a visit".
The language system (V-rules) governs; the button is a sentence fragment
the reader completes by clicking.

## AP-17 — Elements that exist only to fill space

**What:** a decorative divider, a stats band of invented numbers, a logo
wall of organisations never worked with, a section whose removal would
lose nothing.
**Why it fails:** readers can tell. Filler spends the credibility the real
content earned, and on a company site it edges into misrepresentation.
**When it's right:** never. White space is the honest filler.
**Instead:** cut the section; let the page be shorter. The composition
review asks of every section: "what is lost if this goes?" — no answer,
no section.

## AP-18 — Process narration and developer language on public pages

**What:** copy explaining how the website or the demo was built ("This
page demonstrates the kit's section library"), or internal vocabulary
(tiers, registries, viewports) facing visitors.
**Why it fails:** visitors came for the organisation, not its tooling. It
also dates and embarrasses.
**When it's right:** a demonstration site labels itself a demonstration —
once, plainly, in the footer or an about line — and then speaks as the
organisation throughout.
**Instead:** write as the organisation to its audience; build notes live
in the repo, not the page.

## AP-19 — Several entries inside one shared pill outline

**What:** two or more menu or panel entries grouped inside a single pill
outline — one bordered container holding several destinations, instead of
each entry carrying its own outline.
**Why it fails:** the shared outline reads as one control, so the entries
blur into a single block; the reader cannot see where one destination
ends and the next begins, and the current-place fill has no single entry
to land on. Nicholas, 4 December 2026 ("Remember this for the future"),
after SPILL's "…" panel shipped Overview + Leadership Applications inside
one big pill and was redone as two separate pills.
**When it's right:** never for entries. The one exception is not an entry
list at all: a view/filter switch (Treatment 1, `components/segmented-control/`)
is a single control whose options share one pill by design.
**Instead:** every entry is its own pill with its own outline
(`components/sub-nav/`, `components/admin-shell/` state the rule on their
surfaces). The anti-pattern gate flags it report-only: a container whose
markup carries a shared pill outline (a pill-named class, or an inline
style pairing the pill radius with a border/outline/shadow) holding two
or more entry links. Outlines applied only through a stylesheet class
that names no pill are beyond the markup scan — recorded in
`gates/KNOWN-FINDINGS.md`, and still this entry's design-review duty.

---

*Maintenance: new anti-patterns are added when a review finds a recurring
failure, with the finding's date and source. Entries are never silently
deleted; a retired entry is marked so, with the reason.*
