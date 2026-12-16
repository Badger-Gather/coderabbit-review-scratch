# Christmas / winter

**Status: not started.**

**Presented name: "Winter".** Not "Christmas". This is not squeamishness — §5 carries published UW
System guidance that governs it, and the winter framing is both safer and better design.

---

## 1 · Design intent

**Warm light in a cold room.** The one thing December has that no other month does is the contrast
between outside and inside: blue-grey light through a window, and something warm on this side of it.
Halloween was one candle; this is a room with the lamps on.

Should feel: warm, still, generous, quietly festive.
Should not feel: loud, red-and-green, commercial, or like every component got a hat.

## 2 · Palette

Evergreen, a deep cool blue-grey for the outside light, cream, warm bulb-amber, one restrained
cranberry as an accent and never as a field. **Red and green as a pair is the thing to avoid**; the
theme reads as December from the *light temperature contrast*, not from the two colours everybody
expects. Same derivation rule: surface neutrals off `--line` / `--cream` / `--charcoal`, lights off an
existing hue at a fixed angle.

The six ownership hues stay untouched, and this is the theme most likely to tempt somebody to break
that — a "festive" card colour would make every card lie about who owns it.

## 3 · Visual vocabulary

| Object | Canonical view | What carries recognition | Failure mode |
|---|---|---|---|
| **String lights** | along an edge | The **catenary sag** plus alternating bulb colours. Draw the curve once as a static SVG path; place bulbs with `offset-path` and a fixed `offset-distance` — *set*, not animated. Twinkle with `opacity` only | Evenly spaced bulbs on a straight line read as a border pattern. The sag is the whole thing |
| **Evergreen bough** | flat-on | **Needles in opposing pairs along a central stem**, denser at the base. Not a triangle | A filled triangle is a tree icon, not a bough |
| **Snowman** | flat-on | (1) The **waist concavity** between spheres — the notch, not the spheres. (2) The **carrot nose**: a horizontal orange triangle, the only non-white element and the only *pointed* form on an all-round figure | Three near-equal spheres at 40px is a blurred column. Head:body ≈ 1:1.5, waist notch ≥2px at target size, coal eyes larger and wider-spaced than realistic. **Two spheres reads better small than three**; a scarf is worth keeping because its horizontal band restates the waist and its trailing end is the figure's only diagonal |
| **Gingerbread person** | flat-on | (1) The **cookie-cutter silhouette** — no neck, head tangent to body, thick stubby limbs angled down-and-out, one continuous rounded outline. (2) The **white icing**: zigzag cuffs at wrists and ankles plus 2–3 centre buttons | Thin limbs → stick figure. A neck → a person, not a biscuit. Limb thickness ~55–65% of head width. The scalloped outer edge is charming and gone below ~60px — do not rely on it |
| **Ornament** | flat-on | The **cap and hanging loop**. A coloured circle is a dot; the cap says it hangs | Reuse Halloween's hanging-thread construction exactly |
| **Present** | slight three-quarter | The **ribbon cross plus a bow at the intersection**. Box edges second | A plain rectangle. The ribbon is the object |
| **Candy cane** | flat-on | The **hook**, and **diagonal** stripes — a candy cane's stripes are never perpendicular to its axis | Vertical stripes read as a barber pole |
| **Frost** | on an edge | **Sixfold** radial symmetry, branching, thinning outward. Six, not eight | Eight-point stars are sparkles, not frost |

**Snow deserves its own note.** Halloween's fog is the precedent: two wide, slow, low bands moving on
`transform` alone. Snow should be built the same way — **a gradient tile moved by `transform`, never by
`background-position`**, which runs on the main thread and "will hiccup and stall whenever JavaScript
executes, the document reflows, style recalculates, or JSON is parsed." Measured on the same effect,
the transform version gained 49 → 55 fps on a developer machine.

**Sparse.** A handful of flakes drifting in the gutters, not a field over the content.

## 4 · Interactions

**Reuse:** the arrival mechanism, the flash mechanism, the rise/settle/sink keyframe, the drop-and-roll
keyframe, the hanging construction, the pause control, everything in `SHARED-ARCHITECTURE.md`.

- **flash** — a string of lights already drawn on the page brightens, bulb by bulb *(the `flare`
  mechanism, staggered — desynchronised twinkle, never phase-locked)*
- **arrival** — a gingerbread person peeks from behind a card and goes *(the `ghost` keyframe)*
- **arrival** — a snowman peeks from behind a card *(same)*
- **arrival** — an ornament swings briefly at a card's edge *(`rotate` keyframes, `transform-origin` at
  the hanging point, `animation-direction: alternate`)*
- **arrival** — a present drops out and settles *(the `candy` keyframe)*
- **arrival** — a small sleigh or a shooting star crosses a background band *(the `bat` sideways
  traverse, unchanged)*
- **arrival** — snow slides off the top edge of a card

**Ambient** — cool light in the top corners, warm rising from below, a slow snow drift behind the pause
control.

**Twinkle has a hard rule.** Keep each element's fade cycle **≥ ~350 ms** and **never synchronise the
phases**. Desynchronised twinkle never sums into a whole-screen flash, which is the actual seizure
risk; WCAG 2.3.1 forbids more than three flashes in any one second, with a separate and stricter
threshold for saturated red. That is another reason red is an accent here and not a field.

## 5 · Do not build — and this one is governed

**No nativity figures, angels, stars of Bethlehem, or crosses.**

The UW System Office of General Counsel publishes guidance on holiday displays. Its position: a
**Christmas tree** has "become simply a secular symbol associated with the winter holiday season" and is
generally permissible; a **nativity scene or a menorah** may be displayed only within a larger
presentation serving a secular purpose, and any display carrying an overtly religious symbol "should
include at least one other religious symbol from a different religious tradition."
`https://www.wisconsin.edu/general-counsel/legal-topics/holiday-displays/`

*Verification note: that guidance is written for physical displays in physical spaces. Applying it to
an interface is an extension of its stated scope, not its stated scope.*

**No December collage.** The likelier mistake than a nativity is a "one of everything" graphic — a
menorah, a kinara and a tree side by side. That is the exact arrangement the guidance exists to prevent
being read as endorsement, and it is also factually wrong most of the time:

- **Hanukkah moves about eleven days a year.** In 2026 it runs 4–12 December and is *over* on the 12th;
  in 2027 it is 24–31 December. A menorah on the page on 20 December 2026 is not inclusive, it is wrong.
- **Diwali is not a December holiday at all** — 8 November 2026, 25 October 2027. Folding it into
  "December inclusivity" is itself the error; it belongs in the late-autumn window if anywhere.
- **Kwanzaa is fixed at 26 December – 1 January and is secular**, not religious — and it falls entirely
  inside winter break, when nobody is reading this intranet.

**If a kinara is ever drawn, draw it right:** seven candles, **three red left, one black centre, three
green right**; the black centre lit first, then outward. A generic seven-branch candelabrum is a menorah
shape, and conflating the two is worse than omitting both.

**The right way to acknowledge multiple observances is dated text in a calendar, not simultaneous
symbols.** That sidesteps both the accuracy problem and the endorsement problem, and it is not a
decoration project.

**Also do not build:** every component in red and green; continuous heavy snowfall; a snow field behind
body text; "Merry Christmas" as copy from the organisation; a seasonal sound; anything on a card that
changes its ownership colour.

## 6 · Accessibility and performance

Shared. Three theme-specific cautions:

- **Continuous snow is exactly the WCAG 2.2.2 case** — moving content that starts automatically, lasts
  more than five seconds, and runs in parallel with other content. It needs a visible pause control,
  which this project has, and `prefers-reduced-motion` alone does *not* satisfy that criterion.
- **Never put the snow layer behind body copy.** WebAIM lists "moving images beneath static text" as a
  vestibular trigger. Gutters and header bands only.
- **Twinkle: ≥350 ms cycles, desynchronised, no saturated red.** The Epilepsy Foundation New England
  states red lights are more likely than white or blue to trigger seizures, and WCAG gives red its own
  threshold.

## 7 · Testing

The standard matrix, plus: snow off under reduced motion and under the pause control while the theme
stays visibly winter; no two twinkling elements sharing a phase; the string-lights path is one static
SVG path with no per-frame geometry.

## 8 · Build status

| | |
|---|---|
| Status | **Not started** |
| Branch | — |
| Folder | `repo/assets/themes/christmas/` (not created) |
| Research | Legal, cultural and accessibility research complete and recorded above. Visual research at build time |
| Visual direction | Proposed: warm light in a cold room; presented as *Winter*. Not ruled on |
| Interactions | Proposed above. None built |
| Shared reused | Expected: everything, plus the *settle* if Thanksgiving builds it |
| Shared added | Possibly a staggered multi-element flash (string lights), if a second theme wants one |
| Reduced motion | Not implemented |
| Accessibility | Not implemented |
| Performance | Not measured |
| External assets | None planned |
| Rejected | §5 |
| Known limitations | — |
| Activate | `ACTIVE_THEME = "christmas"` once built |
| Return to default | Set it back to `"default"` |
