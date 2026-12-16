# Thanksgiving / late autumn

**Status: not started.** Next in the build order, and the first real test of the shared engine — the
first theme that should reuse it without extending it.

**Presented name: "Late autumn".** Not "Thanksgiving". §5 says why, and it is the strongest
do-not-build case in the whole project.

---

## 1 · Design intent

**The last warm light before the cold.** Halloween is candlelight at night; late autumn is low
afternoon sun through bare branches at four o'clock, when the light has gone orange and the day is
already ending. The same paper ground, lit differently.

Should feel: warm, settled, quiet, a little tired in a good way, generous.
Should not feel: like a greeting card, like a harvest festival, or like a history lesson.

Gratitude is the safe emotional frame and it is available without a single word of copy: warm light,
things gathered, somewhere to sit. If the theme needs a sentence to explain itself it has failed.

## 2 · Palette

Amber, rust, cranberry, muted gold, cream, one brown. Every one derived the same way as Halloween's —
a surface neutral off `--line` / `--cream` / `--charcoal`, or a light off an existing hue at a fixed
angle. **Halloween's `--sn-leaf-1..3` and their vein tokens already exist and are the right family;
start from them rather than inventing a second autumn palette.** This theme is warmer and less
saturated than Halloween, which is the whole difference between October and November.

Do not put the whole site in brown and orange. The cards stay white.

## 3 · Visual vocabulary

**Reuse from Halloween, unchanged:** the three leaf species in `art.js` (a maple, and two others),
their tokens, and their keyframes. The leaves were built for a Halloween surprise and they are
literally this theme's central object.

**New drawings, with what makes each recognisable at 40–120px:**

| Object | Canonical view | What carries recognition | Failure mode |
|---|---|---|---|
| **Maple leaf** | flat-on, petiole included | **Deep, sharply angled sinuses** between pointed lobes; palmate veins from one basal point | A smooth ovate outline reads as "generic plant". Colour does not carry "autumn" at small size — **the notched outline does.** Use an odd point count; Canada reduced its flag leaf from 13 points to 11 explicitly "to improve the clarity of the symbol" |
| **Oak leaf** | flat-on | **Rounded** lobes *and* rounded sinuses; pinnate — one central midrib, lobes alternating; longer than wide | Drawn with pointed lobes it is just a bad maple |
| **Acorn** | flat-on, slight tilt | The **cupule**, and specifically the texture line where cup meets nut — two materials, one join | Without the cup it is an egg |
| **Squash / gourd** | flat-on | The engine already has `gourdRing()`. Vary `n`, `rx:ry` and the lobe term — a squash is a pumpkin with different numbers | Same cusp trap as the pumpkin: keep lobe modulation low |
| **Mug** | three-quarter | **The handle's enclosed negative space** — the hole, not the handle. Plus an open elliptical rim (outline, not filled) | The aperture sealing up at small size. Keep it ≥1.5× the stroke width. A solid handle blob is a jug |
| **Bare branch** | flat-on | Asymmetric forking with **decreasing thickness at each fork**; no leaves | Even forking reads as a diagram |
| **Steam** | — | 2–3 wavy vertical strokes above the mug. This is what makes it *hot drink* rather than *container*, and it is the theme's cheapest animation: `translateY` + `opacity`, staggered |

**Composition.** Same rules as Halloween: corner-anchored, edge-anchored, hanging from a real line,
standing on a contact shadow, or banded to one strip. An object that is none of those is floating and
will look it. Leaves collecting in the *corner* of the page — where a real drift would collect, against
an edge — is the theme's signature image and it is a standing decoration, not a surprise.

## 4 · Interactions

**Reuse, no new shared capability expected:**

- **arrival** — a leaf blows out of a card and away across the gutter *(already built as Halloween's
  `leaves`; retune the palette and it is done)*
- **arrival** — a mug appears at a card's edge, steam rising, and goes
- **arrival** — an acorn rolls out from under a card and off the edge *(the `candy` keyframe is the same
  motion: drop, bounce, roll off — reuse it)*
- **arrival** — a squash peeks from behind a card *(the `ghost` rise/settle/sink keyframe)*
- **flash** — a lit window or lantern already on the page warms briefly *(the `flare` mechanism)*

**Ambient** — the warm plane goes warmer and lower; one slow drift of two or three leaves across the
background at the fog's tempo, behind the pause control. **Not a particle field.** WCAG 2.2.2 covers
anything that moves for more than five seconds, and the drift is exactly that, so it lives behind the
control and stops under reduced motion.

**If this theme needs a new shared capability, say so and put it in shared.** The likeliest honest
candidate is a *settle* — an object that arrives and stays for the rest of the page's life rather than
retreating. Halloween has no such thing and three later themes want one (leaves collecting, snow
settling, petals landing). Build it once, in the engine, with a cap.

## 5 · Do not build — and this one has a source

**No Pilgrims. No buckled hats. No feathered headdresses or "Indian" figures. No two-groups-at-a-table
tableau. No cornucopia paired with either. No Mayflower.**

- UW–Madison's own *Our Shared Future* heritage marker (dedicated 18 June 2019) states the campus
  "occupies ancestral Ho-Chunk land, a place their nation has called Teejop since time immemorial,"
  that the Ho-Chunk were "forced to cede this territory," and that "decades of ethnic cleansing
  followed." An institution that installed that marker cannot coherently ship a Pilgrim icon.
- The fourth Thursday in November is also the **National Day of Mourning**, observed at Cole's Hill,
  Plymouth continuously since **1970** by the United American Indians of New England, whose stated
  purpose includes "dispelling of the mythology commonly taught as part of the Thanksgiving story."
- The Smithsonian's National Museum of the American Indian states that "projects and crafts that
  attempt to adapt or copy Native traditions often perpetuate stereotypes and misunderstandings," and
  publishes a resource titled *Native American Is Not a Costume*. A friendly-Indian SVG is that, in
  vector form.
- November is also Native American Heritage Month, so settler imagery would collide with the
  university's own concurrent programming.

*Verification note: this is strong and well-documented convention. I could not find a US university
with a published, explicit "do not use Pilgrim imagery" communications rule — treat it as convention
with excellent evidence, not as a citable mandate.*

**Also do not build:** turkeys as a motif (once is a joke, everywhere is a greeting card); forced
gratitude messaging — no "what are you thankful for?" prompts, no copy at all; a full brown-and-orange
repaint; food imagery that could read as a comment on eating, in an organisation whose members include
people managing disordered eating.

## 6 · Accessibility and performance

All shared — see `SHARED-ARCHITECTURE.md` §6. Two theme-specific cautions:

- **Drifting leaves are "moving images beneath static text"**, which WebAIM lists as a vestibular
  trigger. Never put the drift behind body copy; put it behind a header band or in a gutter. The
  mechanism is well documented even though drifting-leaves-specifically is not, and roughly one in five
  of a young population reports a severe headache or migraine in a three-month window, so act on the
  inference.
- Leaves are the busiest silhouettes in the project. Watch the node count: Halloween's webs went from
  18 paths to 1 per pass to pay for a 4× larger drawing, and the same arithmetic applies here.

## 7 · Testing

The standard matrix in `QUEUE.md`, plus one theme-specific check: **the drift must stop dead under
`prefers-reduced-motion` and under the pause control, and the leaves must remain visible while still.**
Reduced motion keeps the theme and removes the movement; it does not remove the season.

## 8 · Build status

| | |
|---|---|
| Status | **Not started** |
| Branch | — |
| Folder | `repo/assets/themes/thanksgiving/` (not created) |
| Research | Cultural and accessibility research complete and recorded above. Visual research — late-autumn colour, leaf construction — happens at build time |
| Visual direction | Proposed: the last warm light before the cold. Not ruled on |
| Interactions | Proposed above. None built |
| Shared reused | Expected: everything. This theme should add nothing |
| Shared added | Expected: possibly a *settle* (an object that arrives and stays), if three later themes confirm they want it |
| Reduced motion | Not implemented |
| Accessibility | Not implemented |
| Performance | Not measured |
| External assets | None planned |
| Rejected | §5 |
| Known limitations | — |
| Activate | `ACTIVE_THEME = "thanksgiving"` once built |
| Return to default | Set it back to `"default"` |
