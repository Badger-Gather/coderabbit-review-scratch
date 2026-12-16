# QUEUE — seasonal themes

**Separate from the main `QUEUE.md` on purpose.** Seasonal work is scheduled by the calendar, not by
the conformance backlog, and a session is pointed at one item here as its occasion approaches.

Format is the house format: **Why · Build · Accept · Files · Lane**. `grep -n '^## ' QUEUE.md` prints
the index. Open one item; never read this file whole.

**Each theme runs for a calendar month, October through May** — settled 6 September 2026. The
consequence for every item below: **a month-long theme has to survive being looked at for a month.** An
effect that is charming on day one and grating on day twenty is a defect, and the Accept blocks treat it
as one.

**Every item is `overnight: no` unless it says otherwise.** A theme's drawings need a taste ruling and
four rounds of Halloween proved it, so no theme build runs unattended. The shared-capability items and
the test items are mechanical and marked `overnight: yes`.

**Read first, always:** `seasonal-themes/instructions/<theme>.md` — the specification — and
`SHARED-ARCHITECTURE.md` §1, the shared-versus-specific test.

---

## The standard acceptance matrix

Every theme item's **Accept** block includes this by reference. It is written once here.

```
node season-tools/verify.mjs <a freshly built preview>     → ALL CHECKS PASSED
node season-tools/check_isolation.mjs repo                 → 0 site elements restyled, 0 site tokens redefined
node repo/assets/themes/original/verify-baseline.mjs repo  → 12 unchanged · 0 changed · 0 missing
```

And by hand, at 320 / 390 / 768 / 1280, on dashboard, navigation, cards, tables, forms, buttons,
modals, panels, empty states, resource listings, admin, a long page and mobile:

| | |
|---|---|
| Switching | default → theme · theme → default · theme A → theme B · theme B → default · refresh while active · navigate between pages while active · repeat ten times |
| Residue | after returning to default: no host, no `sn-` class, no attribute, no injected link or script, no listener, no observer, no control |
| Reduced motion | the theme is still visibly itself and nothing moves; surprises do not render |
| Forced colours | every host `display: none`; the pause control survives |
| Keyboard | tab order changes by exactly +1 (the pause control) and nothing else |
| Missing art | with `art.js` absent, nothing seasonal mounts, the site renders and navigates, no uncaught error |
| Pixel proof | every arriving figure changes pixels on every route it fires on, and none was skipped |
| Legibility | **each figure screenshotted at full size and looked at.** A passing test is not the judgement |

---

## S1 · Shared: the settle

**overnight: yes · Lane: SMALL**

**Why.** Three later themes want an object that arrives and *stays* for the rest of the page's life —
leaves collecting in a corner, snow settling on a card's top edge, petals landing. Halloween has no such
thing. Built three times it will be built three different ways.

**Build.**
1. A third surprise kind beside `arrival` and `flash`: `settle`, which mounts a figure, plays its
   arrival, and then holds instead of removing itself.
2. A per-page cap on settled figures, defaulting low, and a total-node assertion so a long session
   cannot accumulate.
3. Teardown removes settled figures like any other node — the five-cycle residue assertion must still
   pass with settles on the page.
4. Under reduced motion a settle renders **statically in its final position**, not not-at-all. It is
   ambient decoration once it has landed.

**Accept.** The standard matrix. Plus: a page left open through twenty eligible clicks has no more than
the cap; `_state()` reports settled figures separately; five on/off cycles leave zero residue.

**Files.** `repo/assets/themes/season.js`, `season.css`, `season-tools/verify.mjs`,
`seasonal-themes/SHARED-ARCHITECTURE.md`

---

## S2 · Shared: the small-region burst

**overnight: yes · Lane: SMALL**

**Why.** New Year's wants confetti and Last Day of Classes wants a smaller version of the same thing.
Confetti is the effect most likely to be built unsafely, and the safe shape is fully determined by two
WCAG criteria — so it should exist once, with the numbers as its defaults, rather than as a judgement
call in two themes.

**Build.**
1. A fixed count of absolutely positioned elements, `--x` and `--delay` randomised once at render.
2. `animation-iteration-count: 1`, **total duration under five seconds** — that is the WCAG 2.2.2
   exemption, and it means the burst needs no control of its own.
3. Confined to a region **no larger than about 148 × 148 px** — the 2.3.1 small-safe-area exemption
   (0.006 steradians, 25% of any 10° visual field).
4. The whole block inside `@media (prefers-reduced-motion: no-preference)`, no-motion-first, so an
   environment without the query falls through to still.
5. No saturated red in any burst palette. Red has its own, stricter flash threshold.
6. Assertions: duration < 5000 ms; region ≤ the cap; nothing flashes more than three times in a second.

**Accept.** The standard matrix, plus the three assertions above as machine checks in `verify.mjs`.

**Files.** `repo/assets/themes/season.js`, `season.css`, `season-tools/verify.mjs`

---

## S3 · Shared: the hidden-object hunt

**overnight: no · Lane: CAREFUL** — it touches storage, and CLAUDE.md rule 5 governs storage.

**Why.** Easter asks for it and St Patrick's wants one hidden four-leaf clover. It is the only seasonal
feature that keeps state, so it is the only one that can get privacy wrong.

**Build.**
1. A per-theme pool of findable objects, placed by the same engine that places decorations.
2. Progress is **a count in `localStorage` and nothing else.** No server, no member record.
   **CLAUDE.md rule 5: write a flag when somebody *acts*, never when something is merely *shown*.** A
   hunt records finds, never impressions.
3. Participation optional; nothing gated; no functionality behind it.
4. Finding one swaps a class on a node in the fore host. No navigation, no dialog, no toast, no layout
   change.
5. Hidden objects stay `aria-hidden` — a screen reader must never announce "egg".
6. Switching to default clears the key. Resetting is one call.

**Accept.** The standard matrix. Plus: `localStorage` holds exactly one key while a hunt theme is
active and zero after switching away; no network request is made by the hunt, asserted; no hidden
object overlaps a control; the accessibility tree contains nothing from the hunt.

**Files.** `repo/assets/themes/season.js`, `season.css`, `season-tools/verify.mjs`,
`seasonal-themes/SHARED-ARCHITECTURE.md`

---

## T2 · Thanksgiving / late autumn

**overnight: no · Lane: CAREFUL**

**Why.** Halloween is the only theme built, so the architecture has one data point. Thanksgiving is the
test of whether it generalises — and it should need **nothing new**, because its central object (autumn
leaves) is already drawn and its motions are already written. If it needs a new shared capability, that
is a finding.

**Build.**
1. Read `instructions/thanksgiving.md` end to end. §5 first — it is the strongest do-not-build case in
   the project and it has sources.
2. Research late-autumn colour and leaf construction. Reuse Halloween's three leaf species and their
   tokens; do not invent a second autumn palette.
3. `repo/assets/themes/thanksgiving/` — five files, nothing else.
4. Standing: leaves collected in a page corner; a bare branch on an edge; a mug on a section rule.
5. Arrivals: leaf, mug with steam, acorn, squash peek. All reusing existing keyframes.
6. Ambient: the warm plane lower and warmer; a two-or-three-leaf drift behind the pause control.
7. Register in `season.js`, add to the preview toolbar, add a row to `THEME-REGISTRY.md`.
8. **Record honestly whether anything new went into shared code, including "nothing".**

**Accept.** The standard matrix. Plus: no Pilgrim, hat, headdress, cornucopia or Mayflower anywhere,
checked by reading `art.js`; the drift stops dead under reduced motion and the leaves stay visible;
node delta under +100; worst text contrast over the seasonal ground recorded.

**Files.** `seasonal-themes/instructions/thanksgiving.md`, `repo/assets/themes/thanksgiving/*`,
`repo/assets/themes/season.js`, `season-tools/build_preview.py`, `season-tools/verify.mjs`,
`seasonal-themes/BUILD-STATUS.md`, `seasonal-themes/THEME-REGISTRY.md`

---

## T3 · Christmas / winter

**overnight: no · Lane: CAREFUL**

**Why.** December is the month somebody will ask for, and it is the month with published guidance
governing what may be shown. Getting it right once means never re-litigating it.

**Build.**
1. Read `instructions/christmas.md`. **§5 is not optional and it is not a matter of taste** — the UW
   System General Counsel's holiday-display guidance is the governing document.
2. Presented as **Winter**. The slug stays `christmas`.
3. Research: string-light catenaries, snowman and gingerbread construction, frost sixfold symmetry.
4. `repo/assets/themes/christmas/` — five files.
5. Standing: string lights along one edge (static path, `offset-path` placement, `opacity`-only
   twinkle); an evergreen bough in a corner; a snowman beside an empty state.
6. Arrivals: gingerbread peek, snowman peek, ornament swing, present drop, sleigh or shooting star
   traverse, snow sliding off a card edge.
7. Ambient: cool above, warm below, sparse snow **moved by `transform` on a tall gradient tile — never
   by `background-position`**, behind the pause control.
8. Register, toolbar, registry row.

**Accept.** The standard matrix. Plus: no nativity, angel, cross, star of Bethlehem, menorah or kinara
anywhere; no December symbol collage; twinkle cycles ≥350 ms with **no two elements sharing a phase**,
asserted; snow never renders beneath body copy, checked at all four widths; snow stops under reduced
motion and under the pause control while the theme stays visibly winter; no saturated red as a field.

**Files.** `seasonal-themes/instructions/christmas.md`, `repo/assets/themes/christmas/*`,
`repo/assets/themes/season.js`, `season-tools/build_preview.py`, `season-tools/verify.mjs`,
`seasonal-themes/BUILD-STATUS.md`, `seasonal-themes/THEME-REGISTRY.md`

---

## T4 · New Year's

**overnight: no · Lane: CAREFUL** — depends on **S2**.

**Why.** January is when the spring term restarts and the shift schedule resumes. The theme worth having
says "we're here again", not "become someone else", and §5 of its instruction file explains why that is
a clinical judgement rather than a stylistic one.

**Build.**
1. Read `instructions/new-years.md`. §5 has two named risks with UW–Madison data behind them.
2. Build **S2** first if it is not built.
3. `repo/assets/themes/new-years/` — five files.
4. Standing: a paper lantern (Halloween's `lantern()` geometry, no carved face); a static star field in
   the gutters; a calendar or turning page beside an empty state.
5. Arrivals: a small confetti burst (S2), a sparkle trail, a page corner lifting and turning.
6. Sparkles: **curvy four-pointed star**, 10–20px, randomised 50–500 ms intervals, ~750 ms lifetime,
   two separate keyframes (scale 600–700 ms ease-in-out; rotation 0→180° over 1000 ms linear), removed
   by timestamp. Under reduced motion: three or four **static** sparkles, not none.
7. Register, toolbar, registry row.

**Accept.** The standard matrix. Plus: **no champagne, flute, glass, bottle or popper anywhere**,
checked by reading `art.js`; no resolution, goal, streak, scale or before-and-after imagery; no year
numerals; no saturated red in the palette; nothing flashes more than three times in any one second;
no burst exceeds five seconds or ~148 × 148 px; no two sparkles share a phase; reduced motion renders
static sparkles.

**Files.** `seasonal-themes/instructions/new-years.md`, `repo/assets/themes/new-years/*`,
`repo/assets/themes/season.js`, `season.css`, `season-tools/build_preview.py`,
`season-tools/verify.mjs`, `seasonal-themes/BUILD-STATUS.md`, `seasonal-themes/THEME-REGISTRY.md`

---

## T5 · Valentine's / appreciation

**overnight: no · Lane: CAREFUL**

**Why.** Badger Supports runs on volunteers doing emotionally demanding work, and a slot that thanks
them is worth more to the organisation than a slot about romance. The recommendation is to run it as an
**appreciation week** and decouple it from the 14th; that decision is Nicholas's and should be made
before the build starts.

**Build.**
1. Read `instructions/valentines.md`. Settle the week-versus-day question first.
2. Presented as **Appreciation**. The slug stays `valentines`.
3. `repo/assets/themes/valentines/` — five files. Register: **paper craft** — cut, folded, stuck,
   written on.
4. Standing: a stamp with perforations on a page edge (the site's own perforation vocabulary bent); a
   folded note in a corner; a small flower beside an empty state.
5. Arrivals: envelope opens and a note slips out; two or three hearts float away; a flower blooms and
   closes; a paper valentine drops and settles.
6. **Conversation-heart text is real DOM text, never baked into a path**, with a minimum render size
   below which the shape draws blank.
7. Register, toolbar, registry row.

**Accept.** The standard matrix. Plus: **every conversation-heart string checked against the banned list
by an assertion, not by eye**; no paired figure, couple silhouette, cupid or ring; no "Galentine's"
anywhere; no heart renders text below the minimum size; the theme reads as appreciation, not romance, to
somebody who has not been told what it is.

**Files.** `seasonal-themes/instructions/valentines.md`, `repo/assets/themes/valentines/*`,
`repo/assets/themes/season.js`, `season-tools/build_preview.py`, `season-tools/verify.mjs`,
`seasonal-themes/BUILD-STATUS.md`, `seasonal-themes/THEME-REGISTRY.md`

---

## T6 · Early spring — the March theme

**overnight: no · Lane: CAREFUL** — unblocked 6 September 2026.

**The decision that blocked this item is settled: Option A.** March is a general early-spring theme and
17 March is not marked. Everything below the horizontal rule is the Option B specification, retained as
evidence of why, and it is not the plan.

**Why (Option A).** The thaw is the most Wisconsin thing that happens all year and nobody decorates it.
Grey-brown ground out from under snow, standing melt water, first green at the base of last year's dead
grass, ice going out on Mendota, sandhill cranes back through. The palette is honestly drab and that is
the design problem to solve rather than avoid.

**Build (Option A).** Read `instructions/st-patricks.md` §1. Reuse late autumn's bare branch with buds
starting, the fog bands as low ground mist, the leaf keyframes for wet leaves uncovered by melt. **The
ice-out date is a candidate for the one piece of real data in the whole seasonal system** — the
Wisconsin State Climatology Office has recorded it every year since 1855–56. Deconflict against April
before starting: **if the March theme could run in April, one of the two is wrong.**

**Accept (Option A).** The standard matrix. Plus: nothing green-and-gold, no clover of any leaf count,
no 17 March reference anywhere; the theme is visually distinguishable from April's at a glance, checked
by putting screenshots of both side by side.

---

### Option B, retained as evidence — not the plan

**Why.** The entire popular visual vocabulary for 17 March is a documented ethnic caricature with a
three-hundred-year history, and the holiday's other association is drinking, at an institution where
37% of undergraduates drink at high-risk levels and in an organisation dual-registered with UHS
Prevention.

**This item does not start until Nicholas answers one question:** build "Early spring" and skip the day
(recommended), or build St Patrick's correctly. `instructions/st-patricks.md` §1 carries both options
and the evidence.

**Build (Option B only).** Read `instructions/st-patricks.md` §3 — the authentic-versus-stereotype
table — before drawing anything. Shamrock is **three** leaflets with an apical notch and a long stem;
the three-hearts-joined shape everybody draws is *Oxalis*, a different plant. The tricolour is green
#169B62 / white / orange #FF883E in that order, never gold for orange. Rainbow is **red outermost**,
five bands not seven. Depends on **S3** for the hidden four-leaf clover.

**Accept.** The standard matrix. Plus: no leprechaun, buckled hat, pipe, beard, pot of gold, pint or
shillelagh; every clover has exactly three leaflets except the one deliberate hidden four; rainbow
colour order asserted red-outermost; no gold-for-orange substitution; **worst-case green-on-cream
contrast measured and recorded** — it is the hardest pairing in the project.

**Files.** `seasonal-themes/instructions/st-patricks.md`, `repo/assets/themes/st-patricks/*`,
`repo/assets/themes/season.js`, `season-tools/build_preview.py`, `season-tools/verify.mjs`,
`seasonal-themes/BUILD-STATUS.md`, `seasonal-themes/THEME-REGISTRY.md`

---

## T7 · Spring — the April theme

**overnight: no · Lane: CAREFUL** — depends on **S3**, and on **T6** existing so the two can be
deconflicted.

**Why.** Spring in Wisconsin is an event rather than a colour scheme, and the theme built around it
avoids both the religious framing and the nursery look that the pastel version falls into.
**April is blossom; March is the thaw.** They share a season and are six weeks apart, so the distinction
is the specification: if April could run in March, it is the wrong April.

**Build.**
1. Read `instructions/easter.md`. §5 covers what not to name it and why the "eggs are pagan therefore
   secular" claim should not be repeated.
2. Presented as **Early spring**. The slug stays `easter`.
3. **March took Option A, so deconflict first.** Put screenshots of the two side by side before
   drawing. April is full colour, birds back, everything at once; March is grey-brown and wet.
4. `repo/assets/themes/easter/` — five files.
5. Standing: crocuses or daffodils along a bottom edge; grass on a section rule; a budded branch (reuse
   late autumn's bare branch) in a corner.
6. Arrivals: rabbit peek — **the ears carry the whole recognition, so the reveal must clear them**; egg
   roll; flower bloom; petal drift; butterfly traverse — **clubbed antennae and four wings, or it is a
   moth**.
7. The hunt, on **S3**.
8. Register, toolbar, registry row.

**Accept.** The standard matrix. Plus: no cross, tomb or liturgical arrangement; the feature is not named
"Easter" anywhere a member could see; every butterfly has four wings and clubbed antennae; every rabbit's
ears clear the reveal; the hunt leaves no `localStorage` key after switching away and makes no network
request; the theme reads as spring and not as a nursery to somebody who has not been told what it is.

**Files.** `seasonal-themes/instructions/easter.md`, `repo/assets/themes/easter/*`,
`repo/assets/themes/season.js`, `season-tools/build_preview.py`, `season-tools/verify.mjs`,
`seasonal-themes/BUILD-STATUS.md`, `seasonal-themes/THEME-REGISTRY.md`

---

## T8 · Last day of classes

**overnight: no · Lane: CAREFUL**

**Why.** It is the most campus-specific theme and the one with a factual trap: **the last day of classes
is not the end of anything.** Exams begin about forty-eight hours later. A celebratory theme is wrong on
the day and lands on the people this organisation exists to support.

**Build.**
1. Read `instructions/last-day-of-classes.md`. §1 carries the official calendar dates through 2028.
2. `repo/assets/themes/last-day-of-classes/` — five files. Register: notebook paper.
3. Standing: faint rule lines at the page edges; a book stack in a corner; a mug on a section rule
   (reuse late autumn's).
4. Arrivals: paper airplane traverse; pencil roll; book-stack wobble; papers fluttering; a pencil
   drawing a short doodle.
5. **The doodle is the only new animation technique in the project** — `stroke-dasharray` /
   `stroke-dashoffset` on one path. It is not compositor-accelerated. Measure it; if it costs more than
   a frame, cut it. If it is cheap, put the draw-on in shared.
6. Register, toolbar, registry row.

**Accept.** The standard matrix. Plus: **no string anywhere implies the semester or finals are over**,
checked by grepping the theme's files; no GPA, grade, trophy, medal, podium, streak or progress-to-100%
imagery; no graduation cap; no reference to the Mifflin Street Block Party or the Bascom Hill Lincoln
statue; the doodle's frame cost measured and recorded, or the doodle removed; rule-line contrast measured
against the text nearest them.

**Files.** `seasonal-themes/instructions/last-day-of-classes.md`,
`repo/assets/themes/last-day-of-classes/*`, `repo/assets/themes/season.js`,
`season-tools/build_preview.py`, `season-tools/verify.mjs`, `seasonal-themes/BUILD-STATUS.md`,
`seasonal-themes/THEME-REGISTRY.md`

---

## F1 · Final cross-theme review

**overnight: yes · Lane: SMALL** — after every theme above is done.

**Why.** Eight themes built one at a time will have drifted. This is the pass that makes them one
library rather than eight experiments.

**Build.**
1. **Switch through every pair.** All 72 ordered pairs of the nine states, asserting zero residue at
   every step. This is mechanical and belongs in `verify.mjs`.
2. **One stroke weight and one corner radius across all eight art files.** Measure them; where they
   differ, decide which is right and change the others. That consistency is what makes eight sets read
   as one engine.
3. **One shared `viewBox` convention and safe area**, so figures match optically when rendered at equal
   size.
4. **Silhouette test every figure**: fill every path black and name it. Anything unnameable is redrawn.
5. **Grep for duplicated logic across the eight `config.js` files.** Anything appearing three times is
   a shared capability that was never extracted — extract it.
6. **Re-measure the cost of each theme** and put the table in `BUILD-STATUS.md`.
7. **Re-read every instruction file against what was actually built** and correct the drift. The
   instruction file is the source of truth and a stale one is worse than none.
8. **Grep every path named in this folder against the tree.** A document's file names are claims and
   they rot.

**Accept.** All 72 switch pairs leave zero residue; one stroke weight and one radius across eight art
files, measured; every figure nameable from its silhouette alone; no logic duplicated three times across
theme configs; `BUILD-STATUS.md` carries a per-theme cost table; every path named in `seasonal-themes/`
exists.

**Files.** `season-tools/verify.mjs`, all eight `repo/assets/themes/*/`, all of `seasonal-themes/`

---

## P1 · Prairie: replace the generated ice values with the real series

**Closed as superseded, 12 November 2026 (SWP-36).** Prairie was deregistered the day it was
registered — THEME-REGISTRY.md, "There is no `prairie` slot any more" (6 September 2026: three
rounds of rejection settled that the vehicle was wrong, not just the drawings). There is no
prairie theme for this item to apply to, and no `repo/assets/themes` exists to apply it to. If
prairie is ever re-registered, this item reopens with it.

**overnight: yes · Lane: SMALL**

**Why.** The ice record on the footer is the most distinctive thing in the prairie theme and the only
piece of real local fact in the whole project — one bar per winter of Lake Mendota freeze duration since
1855–56, visibly shortening toward the present. **The values it draws are currently generated from the
published summary statistics, not the raw series.** The shape is the published shape and the drawing
carries no axis, no number and no claim, so it is honest as ornament — but it must not be described as
data, shown to anybody as data, or captioned, until this is done.

**Build.**
1. Fetch *North Temperate Lakes LTER: Ice Duration — Madison Lakes Area 1853–current* (Magnuson,
   Carpenter & Stanley), Environmental Data Initiative package `knb-lter-ntl.33`, DOI
   `10.6073/pasta/ab31f2489ee436beb73fc8f1d0213d97`. Columns: `lakeid`, `ice_on`, `ice_off`,
   `ice_duration`, `year`.
2. **Check the licence before anything else.** The published sampler page does not state it; read the
   EDI metadata for CC0 or CC-BY and record which, with the attribution string if one is required.
3. Filter to `lakeid = ME` (Mendota), take `year` and `ice_duration`, and write it as a compact array in
   `repo/assets/themes/prairie/art.js` — about 170 integers, well under a kilobyte.
4. Delete the generator and the seeded PRNG call with it.
5. Replace the "what is and is not real" comment with the citation and the licence.

**Accept.** No PRNG in the ice path; the array length matches the record's span; the first and last years
match the source; the licence and attribution are recorded in the file; `verify_prairie.mjs` still
passes; the drawing still changes pixels on the footer.

**Files.** `repo/assets/themes/prairie/art.js`, `seasonal-themes/BUILD-STATUS.md`

---

## P2 · Prairie: lint the 60/120 rule

**Closed as superseded, 12 November 2026 (SWP-36).** Prairie was deregistered the day it was
registered — THEME-REGISTRY.md, "There is no `prairie` slot any more" (6 September 2026: three
rounds of rejection settled that the vehicle was wrong, not just the drawings). There is no
prairie theme for this item to apply to, and no `repo/assets/themes` exists to apply it to. If
prairie is ever re-registered, this item reopens with it.

**overnight: yes · Lane: SMALL**

**Why.** The theme's one structural rule is that every angle is 60°, 90° or 120° and no ornament
contains a curve. It is written down in three files and enforced by nothing, which makes it a comment
rather than a rule — and the next person to add a shape will not know it exists.

**Build.** A check in `verify_prairie.mjs` that parses every `d` attribute the theme's art produces and
fails on: any `C`, `S`, `Q`, `T` or `A` command in a `.sn-` ornament path, and any segment whose bearing
is not within a degree of a multiple of 30. Allow the drumlin field's `-22°` rotation by name, with the
reason — it is a compass bearing, not an ornament angle.

**Accept.** The check runs and passes on the theme as built; introducing one curve into `art.js` makes it
fail; the one documented exception is named in the failure message rather than silently skipped.

**Files.** `season-tools/verify_prairie.mjs`, `repo/assets/themes/prairie/art.js`

---

## P3 · One suite for both shapes

**Closed as superseded, 12 November 2026 (SWP-36).** Prairie was deregistered the day it was
registered — THEME-REGISTRY.md, "There is no `prairie` slot any more" (6 September 2026: three
rounds of rejection settled that the vehicle was wrong, not just the drawings). There is no
prairie theme for this item to apply to, and no `repo/assets/themes` exists to apply it to. If
prairie is ever re-registered, this item reopens with it.

**overnight: yes · Lane: SMALL**

**Why.** There are two verification files now — `verify.mjs` for a season and `verify_prairie.mjs` for a
permanent look — and they share seven of their nine check groups. Two copies of a check is one copy that
will silently fall behind, and this project has already been bitten twice by a check that stopped
covering its subject without saying so.

**Build.** Fold the shared groups into one file taking `--theme=<slug>`: layout parity, reflow,
accessibility, reduced motion, forced colours, teardown, cost, and the pixel proof. Keep the two
theme-shaped groups behind a capability the theme declares — a season declares arrivals, a permanent look
declares "nothing runs at rest". **Carry forward every hard-won correction in both files**: the
control-removal split, the DOM-path key that excludes hosts *and* the settings card, the union region,
the no-skip assertion, and the measure-against-default rule for cost.

**Accept.** One file; both themes pass at their current assertion counts or better; every correction
listed above is present and commented; the old files are deleted rather than left beside it.

**Files.** `season-tools/verify.mjs`, `season-tools/verify_prairie.mjs`

---

# Done

## T1 · Halloween — complete 6 September 2026

45 assertions passing. `HALLOWEEN-THEME-NOTE.md` is the record; `BUILD-STATUS.md` is the summary.
Shared infrastructure it paid for is listed there and every item above inherits it.
