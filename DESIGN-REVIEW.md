# Design review — the design-judgment pass, judged against itself

December 2026. The twelve passes from Nicholas's brief, run over the five
directions in `sites/directions/` and the kit changes beneath them.
Nicholas scored the previous iteration at roughly 30% of the standard he
expects. This review scores this one the same way, and says where it is
still short. Nothing here is a release request.

## The acceptance questions, answered first

- **Would a professional studio ship these?** Direction B (Gather
  editorial) and Choir B (poster) — yes, as first presentations a studio
  would defend. Gather A — close; it is the most conventional of the five
  by design. Gather C — credible for its audience, deliberately plain.
  Choir A — the composition is right and the photography is real, but the
  lead photograph is 1024px wide stretched across a 1440px page; a studio
  would source a larger file before shipping.
- **Identity visible in grayscale?** B and Choir B pass outright — their
  identities are typographic. C passes (density and the table are the
  identity). A partially: remove the colour and A and the old corporate
  demo are cousins, though the composition (index + demonstration) still
  separates them. Choir A relies on its photographs, which is the point
  of the direction, but its *layout* in grayscale is the least distinct
  of the five.
- **Free of generic AI conventions?** The named ones are gone from the
  defaults and from all five directions: no eyebrow pills, no drawn
  mock-ups, no checkmark lists (the last one was hiding in product-demo's
  own CSS — fixed at kit level), no three-column feature grids, no
  overlapping shapes, no stats band of invented numbers, no filler
  sections. The gates confirm the mechanical subset; the rest was checked
  by reading every rendered page.

## The twelve passes

**1. Art direction.** Each direction has a written brief (in its folder)
naming organisation, audience, impression, hero type, colour
distribution, and imagery approach, made before the pages. The five
briefs cannot be swapped without changing decisions — the test
COMPOSITION.md v2 sets. Weakness: Gather A's brief is "evolve the current
identity", so its distinctness is bounded by intent; if Nicholas wants
five strangers, A is the one to push further.

**2. Page composition.** The five-register grammar (open / contained /
band / rail / media-led) is now kit law and kit CSS (`tokens/layout.css`).
Across the five homepages: contained sections total three (Gather A's
demonstration, Choir A's schedule, Gather C's form-adjacent table area) —
each names its single object. The previous iteration's homepage was
eleven panels; Gather A's is one panel and a band. Weakness: interior
pages are thinner than homepages in every direction; a full site per
direction was beyond this pass.

**3. Typography.** Three genuinely different type systems are in play:
Baloo/Montserrat (family), Fraunces/Source Serif (editorial — vendored
this pass, OFL), Montserrat-800-uppercase + Atkinson + mono (operations),
plus the poster's display numerals. Reviewed in rendered text, not
tokens: B's headline measure and standfirst hold up at mobile; C's
uppercase at 800 is Public's poster voice and reads as such. Weakness:
Fraunces is vendored as TTF (the woff2 route failed); file weight is a
real cost a production adoption should fix.

**4. Imagery and iconography.** Functional icons: Lucide adopted and
vendored (36, ISC) after licence verification against Phosphor and
Tabler. Gather: real sanitised product screenshots in framed
demonstrations, captioned. Choir: ten licensed photographs with a full
media record; two are of a real Madison choir. Weaknesses: the Flickr
sources serve 1024px maximum, soft at full width (recorded above);
photography this honest also exposes that the fictional choir's "hall"
photographs are other towns' halls — acceptable for a labelled
demonstration, not for a real client, and the media record says what
each photograph actually is.

**5. Visual originality.** The strongest evidence is comparative: put the
five homepages side by side and no two share a hero, a grid, a type
system, or a colour distribution. The research file
(`research/DESIGN-REFERENCES.md`, 29 sites) converged on the same
corrections independently — lists as first-class layout, labels as
coloured words not pills, operational facts as trust — which is some
assurance this is not one reviewer's taste.

**6. Content and wording.** Demo copy was cut to verified capabilities
(Gather) and specific fictional facts (choir). Gone: introductory
labels, process narration, "drawn for this site" apologies, generic CTAs
(every button names its action: Register interest, Join the choir, Pay
an invoice, Ask for a demonstration). Demonstrations label themselves
once, in the footer (AP-18). Weakness: Gather B's pull quote is the
company's own line presented as a quote — defensible, but it is the one
piece of copy performing a convention, and a stricter editor would cut
it.

**7. Interaction design.** Deliberately quiet: accordions, the demo
editor's variant switching, real links. No scroll-triggered motion
anywhere (the products' click-only rule). Weakness: the directions do
not yet demonstrate the richer interactive components (showcase tabs,
wizard) in their new compositions; they are unchanged from the previous
pass and inherit its quality, good and bad.

**8. Administrative editing.** Demonstrated live on Gather A
(`editor-demo.js`, screenshots in review-shots/): hero variant switched
(screenshot ↔ band ↔ text-only, using the registry's variant mechanism),
hero image replaced (alt text and caption replaced with it), plans
section hidden and restored, demonstration section reordered. Every
text on every direction page carries a data-edit-key; the edit-key gate
is clean on all five. Weakness, stated plainly: the toolbar is a review
surface proving the *model*, not the production Tier 2 editor — that
promotion remains RA-03, Nicholas's decision.

**9. Responsive design.** All five directions shot at 390px and read
back. Rails and indexes collapse in reading order; the poster direction
loses nothing on mobile (arguably gains); Gather C's table is the one
strain — it holds, but a denser data page would need the comparison
component's headed-block mobile treatment, and that is recorded here as
kit work for the next pass rather than solved by hand in the demo.

**10. Accessibility.** The full Playwright + axe suite is green
(116 passed) including the rebuilt gallery with real photographs and the
new hero variants. Direction pages use the components' own semantics;
text never sits on photography. Weakness found in review: the band hero
variant's primary button is the house red on the red band — readable in
the products' own usage, but the weakest contrast moment in the set, and
it belongs to the kit's band treatment, not to Direction A. Recorded as
a kit finding for the next pass.

**11. Reusability.** Every improvement is in the kit, not the demos:
anti-pattern library + gate, layout primitives, three new themes, two
vendored typefaces, the icon library, the media sets with records, the
hero and product-demo corrections, COMPOSITION.md v2. The direction
pages contain only composition choices any generated site could make;
their per-direction CSS is typography and register furniture, not
one-off page styling. The union, harbour, and admin demos were left
untouched, as briefed — they still carry the old defaults (their
eyebrows are now gate findings, which is the gate working as intended).

**12. Preservation of previous decisions.** Nothing approved was
reversed silently. The one genuine conflict — CHARACTER R6's universal
containment vs the brief's composition demand — is resolved in writing:
R6 stands for the three products' own surfaces and is amended, with
reasons, for new sites. Nicholas's earlier rulings (colour in outlines,
light default, click-only icon animation, no prices published, SPILL
described as peer support) all still hold in every direction. RA-01…
RA-06 are untouched and still his.

## Score

Against Nicholas's 30% baseline for the previous iteration, this pass
puts the kit at **roughly 55%** of the expected standard. The gain is
real — composition, imagery honesty, and per-site identity were the
named failures and they are the things that changed — but 55% is not a
rounding of 90: the directions are two pages each, not whole sites; the
photography is resolution-limited; the production editor remains a
decision away; and Gather A, the direction closest to the eventual real
site, is also the most conventional. The next increments, in order:
full sites for the chosen directions, larger photography, the band
button finding, and the mobile table treatment.

*No merge, no tag, no release is requested by this review.*
