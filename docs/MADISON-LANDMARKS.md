# The Madison landmark set

**What the drawings in `repo/assets/img/*-red.png` are, which of them work, which do not, and what
governs adding one.** Written 6 September 2026.

This is a **design-system document, not a theme.** There is no flag to flip and nothing to switch off:
the landmark set is part of the site, used by the watermark rules in `components.css` and governed by
`badger-intranet-design`.

---

## Why this document exists

A "Madison theme" was built as a switchable seasonal-engine layer and rejected three times. The third
correction was the useful one: *"look at how the existing original madison icons look, and how detailed
and thoughtful they are."*

**The site already had a Madison system and the theme was building beside it instead of in it.** Eleven
landmark line drawings, a defined item watermark and a defined page watermark. The right work was never
a new layer; it was fixing the set that exists.

---

## The set, and the test that sorts it

**The test: can a student name it?** Not "is it a Madison landmark" — a student walks past several of
these daily and could not tell you what they are called. A watermark whose subject cannot be named is a
texture with extra bytes.

| File | Subject | Passes? |
|---|---|---|
| `bascom-red.png` | Bascom Hall | **Yes** |
| `capitol-red.png` | The State Capitol | **Yes** |
| `union-red.png` | Memorial Union | **Yes** |
| `redgym-red.png` | The Red Gym | **Yes** |
| `animals-red.png` | Two flamingos and a cow | **Yes** — and it was held in reserve |
| `flamingo-red.png` | Two flamingos, alone | **Yes**, but the drawing is archived: new 6 September 2026, it failed step 3 (below) when measured on 13 September, and is in `archive/madison-landmarks-20260913/` |
| `arch-red.png` | The Camp Randall Memorial Arch | Borderline — see trademarks below |
| `sciencehall-red.png` | Science Hall | **No** |
| `musichall-red.png` | Music Hall | **No** |
| `observatory-red.png` | Washburn Observatory | **No** |
| `carillon-red.png` | The Carillon Tower | **No** |
| `lady-red.png` | "Lady Forward" | **No**, and the name is wrong — see below |

**CORRECTED 14 September 2026 — do not retire them.** Commit 37d6013 recorded the proposal as dead, and the
code says why. Science Hall and the Carillon are the Programs and Wellness & Support watermarks on the Links
board (`LINK_TEAM` in `app.js`). Every event card
carries a landmark watermark: the drawing chosen for it, or else its team's (`LANDMARK_OF_TEAM` and
`landmarkOf()` in `pages/events.js`) — the Carillon for Wellness & Support, Science Hall for Workshops, and the
Observatory for the two teams with no drawing of their own (`training` and `other`). The event form's picker offers seven drawings, three of these five
among them (the Carillon, Science Hall and the Observatory), and both halves accept any of the eleven as a
stored choice (`EV_LANDMARKS` in `app.js` and in `netlify/lib/evmark.mjs`). And `signinLandmarks()` captions
every drawing with its own name, which is what the "can a student name it" test was reaching for. The
paragraph below is kept as written.

**Retire the five, do not delete them.** They are correct drawings of real buildings and a future page
about campus history may want them. They should stop being used as watermarks on pages where the subject
carries no meaning for the reader.

**`lady-red.png` is mislabelled.** *Lady Forward* is the ground-level statue outside the Capitol. The
figure on the dome is *Wisconsin*, sculpted by Daniel Chester French in 1920. Whichever the drawing
shows, the filename is wrong for one of them.

---

## The flamingo, and why it is the strongest subject here

On **1 September 1979** the Pail and Shovel Party — the *student government* — put **1,008 plastic
flamingos** on Bascom Hill overnight. In **2009 the Madison City Council made the pink plastic flamingo
the city's official bird.** It is now the university's annual giving day; **2025 put 4,474 on the hill
and raised over $750,000.** It appears on murals across town and on Forward Madison FC's crest.

It is a student prank that became the city's emblem, on an intranet run by students. And unlike almost
everything else on this list, **it carries no UW trademark — the bird belongs to the city.**

`flamingo-red.png` is a pair, one facing each way, drawn to join the set. The construction rules it
was meant to follow are in `seasonal-themes/assets-themes/prairie/art.js` and they are worth reading before drawing another
animal for this set:

**MEASURED 13 SEPTEMBER 2026, AND IT FAILS THIS DOCUMENT'S OWN STEP 3.** `flamingo-red.png` is
**960 x 480**, twice every other file in the set, and is **100% opaque with a white background** while
every original is 85-93% transparent with a corner pixel of `rgba(0,0,0,0)`. These drawings are painted
as watermarks onto cream and coloured card surfaces: an opaque white PNG paints a white rectangle over
the card. It is also the least stroke-consistent file in the folder -- 65.3% of its ink runs sit within
+/-1 of its modal stroke, against 78.7-92.6% for the originals -- and nothing on the site ever drew it. It
left `repo/assets/img/` for `archive/madison-landmarks-20260913/` the same day, so the image manifest no longer lists it. **`animals-red.png` already contains two flamingos,
already sits in the sign-in gallery captioned "Animals", and draws them better.** The construction rules
below are sound and were arrived at independently of the file that failed to follow them; read them,
and do not read `flamingo-red.png` as an example of them.

- **One continuous contour, never assembled parts.** John Muir Laws names the failure in bird drawing
  **"the snowman"** — a body circle and a head circle whose junctions are never carved into. The
  silhouette is one path: bill, over the head, down the back of the neck, along the back, around the
  tail, under the belly, up the front of the neck, back into the bill. The neck is part of the outline.
- **The bill is "bent in half"** (Cornell), so the break is at its **midpoint**, not near the tip. And
  **the deep half is the lower one** — SeaWorld: *"the upper mandible is thin and flat, and functions
  like a lid to the lower mandible. The lower mandible is large and trough- or keel-shaped."* Nearly
  every drawn flamingo has a conventional bird bill, thick above, merely bent.
- **The neck is a "coat-hanger"** (Cornell): three arcs and two inflections, upper inflection about
  30–40% down from the head. Not a C. Built from two separate arcs it kinks at the join, visibly.
- **The joint that bends backward is the ankle**, at the midpoint of the visible leg. The knee is inside
  the body and not externally visible.
- **Proportions of standing height:** head ~7%, neck ~33%, body ~22%, legs ~38%.
- **One leg down, none drawn for the other** — a standing flamingo tucks the raised leg completely into
  its body feathers, so the correct drawing has no mark where the second leg would be.

---

## Trademarks — what may be drawn

**UW's Office of Trademark Licensing claims "distinctive landmarks, geographic references in the
appropriate context",** not only logos. Its protected list includes `Camp Randall Stadium™`,
`Memorial Union™`, `Memorial Union Terrace™`, `Union Terrace™`, the `Terrace chair logo`,
`Babcock Dairy™`, `Wisco™`, `Badger™`, `Bucky™`, `W™`, the Motion W and `On, Wisconsin!™`.

Three consequences:

1. **The Terrace sunburst is out as a PATTERN, not only as a logo.** Its three colours were trademarked
   in 1988 for Wisconsin Union use only.
2. **`union-red.png` and `arch-red.png` name protected subjects.** They predate this document and the
   licensing regime governs *producing merchandise*, which an internal intranet is not — but the claim
   exists and a new drawing should not add to the count.
3. **City and state subjects carry no UW claim at all**, and they are also the ones students name: the
   flamingo, the isthmus and the lakes, the city flag, the Capitol. **Prefer them.**

**No badger animal, ever.** The organisation's name already opens with a word UW claims as a trademark;
an illustrated badger beside it is much closer to the thing the university controls.

**No drift toward Badger Red `#C5050C`.** This site's `#B60000` is visibly distinct and that
distinctness is an asset — a palette that drifts toward `#C5050C` starts looking like it claims to be
the university.

---

## What was not built, and why it is recorded here

**Effigy mounds.** UW–Madison's campus holds surviving Ho-Chunk effigy mounds — sources give counts
between 17 and 38, which is itself a reason for care. They are **burial sites protected by Wisconsin
Statute 157.70**, and the Ho-Chunk Nation's Heritage Preservation Division, UW Tribal Relations, the
Wisconsin Historical Society and UW's own Center for Design and Material Culture **do not address
depicting them at all.** Silence is not permission, and a staff intranet's decoration is not a good
reason to spend a Tribal Historic Preservation Officer's time. The right way to carry that history on
this site is **words with a citation** and a link to tribalrelations.wisc.edu, not shapes.

**A Madison skyline or a floating Capitol dome.** *Isthmus*, on this city's designers: Capitol logos are
"a dime a dozen."

---

## Adding a drawing to the set

1. **Name test first.** If a student cannot name the subject, stop.
2. **Trademark test second.** City or state subject if at all possible. If the subject is a UW landmark
   or carries a UW name, it needs a reason better than "it looks nice".
3. **Draw it in the set's own style**: thin single-weight red line, flat elevation or flat side view, no
   perspective, no fill, generous white space, 480×240.
4. **One continuous contour for anything living.** See the flamingo's rules above.
5. **Look at it at 100px**, which is the item watermark's size, and again blurred. Not at 400%.
6. Add a row to the table above with the name test answered.
7. **Measure it against the set before committing it.** The numbers are below, and they are what the
   first six steps mean in practice.

---

## The set's numbers, measured

Measured 13 September 2026 by run-length on the thresholded ink of all twelve drawings. **These are
descriptions of what the set already is, not a target imposed on it.**

| Property | The set |
|---|---|
| Canvas | 480 x 240 px, every file |
| Background | transparent; 85.3-93.5% of pixels fully clear, corner pixel `rgba(0,0,0,0)` |
| Modal stroke | 2 px |
| Stroke as a share of the ink bounding box | 0.49-1.30% |
| Runs within +/-1 of the modal stroke | 78.7-92.6%, median about 90% |
| Ink coverage of the ink bounding box | 7.7-21.2% |

**Consistency is the property that makes these read as one family**, and it is measurable: what share of
the drawing's ink runs sit within one pixel of its own most common stroke. The best icon sets reach
100%. This set's median is about 90%. **A new drawing below 85% does not belong here yet.**

**Do not import an icon library's stroke weight.** Noun Project line icons measure 3.0-3.5% of canvas;
Lucide, Feather and Tabler sit at 8.33%. This set sits at 0.49-1.30% because these are architectural
line drawings seen at watermark size, not 100 x 100 pictograms. Take the *structure* of those systems --
one weight, held everywhere, with a stated minimum gap -- and take the *number* from the files already
in `repo/assets/img/`.

**Check the strokes, not the shape, when something looks wrong.** A drawing that reads as low-effort
usually has inconsistent line weight rather than bad proportions, and the eye registers the first as the
second.
