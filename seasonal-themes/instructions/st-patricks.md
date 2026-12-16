# Early spring — the March theme

**Status: not started. The decision that blocked it was settled 6 September 2026: Option A.**
**The March slot is a general early-spring theme. 17 March is not marked.** The slug stays
`st-patricks` because the folder path is referenced in five places.

**Presented name: "Early spring". March is the THAW** — grey-brown, wet, first green, ice going out.
April is blossom. Building them without that distinction produces one theme shown twice; see
`instructions/easter.md`.

**§2 onward is the Option B specification and is retained as evidence, not as a plan.** Nothing in it
is built.

---

**This is the highest-risk theme in the project.** Not because it is hard to draw — because the entire
popular visual vocabulary for it is a documented ethnic caricature, and the holiday's other main
association is drinking, at an institution with a measured drinking problem, in an organisation
dual-registered with UHS Prevention. §1 is the decision; §2 onward is what to build if the answer is
"build it".

---

## 1 · The decision, first

**Option A — build "Early spring" instead and skip 17 March. CHOSEN, 6 September 2026.** The March
slot becomes a general spring-is-coming theme: thaw, first green, longer light, the ice going out on
Mendota. It carries no caricature risk, no alcohol association, no Ramadan collision, and it fills the
same calendar gap.

**What March is, now that it is a month rather than a day.** The thaw is the most Wisconsin thing that
happens all year and nobody decorates it. Grey-brown ground coming out from under snow; standing melt
water; the first green at the base of last year's dead grass; ice going out on Mendota — a date the
Wisconsin State Climatology Office has recorded every year since 1855–56, and one of the few genuinely
local facts with a 170-year series behind it. Sandhill cranes come back through in March. The palette is
the hardest one in the project because it is honestly drab, and that is the design problem worth
solving rather than avoiding.

Reuse: late autumn's bare branch with buds starting; the fog bands as low ground mist; the leaf
keyframes for wet leaves uncovered by melt. The **ice-out date as a single quiet number or a thin bar**
is a candidate for the one piece of real data in the whole seasonal system.

**Option B — build a St Patrick's theme, correctly.** It is possible. It requires deliberately rejecting
almost everything a search for "St Patrick's Day graphics" returns, and using genuine Irish material
culture instead. §3 says what that is. It is more work and more risk for a theme that occupies one day.

**The evidence for A:**

- **"Stage Irish" is a named, documented caricature with a three-hundred-year history** — the Irish as
  "garrulous, boastful, unreliable, hard-drinking, belligerent (though cowardly) and chronically
  impecunious." Victorian *Punch*, *Harper's Weekly* and *Puck* cartoons gave Irish figures **simian,
  ape-like facial features**. It traces to *The Irish Hudibras* (1689) and was carried into the
  twentieth century by Hollywood, notably *Darby O'Gill and the Little People*. **The leprechaun with a
  pint is a direct descendant of a dehumanising colonial caricature**, which is why it is not equivalent
  to a snowman or a pumpkin.
- **The drinking association compounds the New Year's problem.** 17 March is one of the highest-risk
  drinking days of the spring semester. UW–Madison's UHS reports 37% of undergraduates drink at
  high-risk levels. A peer-support organisation shipping themed drinking iconography is
  counter-mission, and this organisation is dual-registered with UHS Prevention.
- **Ramadan collision, 2026 specifically.** Ramadan 2026 runs 17 February – 19 March, so **17 March 2026
  falls inside Ramadan**, in its last days. *(Dates are moon-sighting dependent.)* In 2027 Ramadan ends
  around 9 March and clears it.
- **Naming is a trap in both directions.** *Paddy* derives from the Irish *Pádraig* — hence the
  double-d — while *Patty* is short for Patricia; "Paddy not Patty" is a real convention. But the same
  sources note that in some contexts "Paddy" is itself read as an ethnic slur. **The safe institutional
  form is "St Patrick's Day", written out. Do not abbreviate at all.**

**If Option A is chosen**, this file's §3–§7 still apply to nothing, and `instructions/easter.md` — which
is already an early-spring theme — should be checked for overlap. Two spring themes six weeks apart need
different material or one of them is redundant.

---

## 2 · Design intent (Option B only)

**Green as one colour among several, on paper.** The Irish state's own visual identity is not
monochrome green. The theme that works is early-spring Wisconsin with Irish ornament used sparingly —
knotwork as a *pattern* on an edge, not as a costume.

## 3 · Authentic versus stereotype

The table is the whole specification, and the correction happens also to improve legibility.

| Use this | Not this |
|---|---|
| **Shamrock — three leaves, always.** From Irish *seamróg*, "young clover"; usually *Trifolium dubium*. Ireland's national emblem | **Four-leaf clover.** A general good-luck symbol in many cultures, **not an Irish national symbol.** It is the single most common tell that a designer did not check |
| **Trifolium leaflet shape: oval / obovate with a small notch at the apex**, fine teeth on the margins, and on *T. repens* a pale whitish band near the leaflet base — the "watermark" | **Three hearts joined at their points.** That is *Oxalis*, a different plant. Heart-shaped or triangular leaflets are the documented difference |
| **Celtic knotwork and spiral (triskele) ornament** — genuine Insular art vocabulary | **"Celtic" novelty blackletter display fonts**, which are Germanic, not Irish |
| **The tricolour, in order, hoist to fly: green #169B62, white #FFFFFF, orange #FF883E** (Pantone 347 / white / Pantone 151, per the Department of the Taoiseach). Green = Catholics, white = lasting peace between the two, orange = Williamite Protestants | **Gold instead of orange.** "Green, white and gold" is poetic licence; the official guidelines call substituting yellow or gold "a misrepresentation that should be actively discouraged." Never reverse the stripe order |
| Green as one colour in a palette | Everything green |

**Drawing the shamrock, with the recognition features:** exactly three leaflets at about 120°; a **single
stem clearly longer than one leaflet**; and the **apical notch**, which is a concavity and therefore
load-bearing — keep it even at 40px. The marginal teeth are not load-bearing and will alias into fuzz;
drop them. The pale V band is the detail that says *clover* rather than *generic trefoil*, worth having
if there are pixels for it.

**The four-leaf variant, if used at all,** is a mutation of *T. repens* occurring at roughly 1–2 per
10,000. Design consequence: it must read as **the same plant** — same leaflet shape, same stem, one more
leaflet at 90° spacing. Drawn as a different shape it reads as a flower, not as luck.

*Note: the story that St Patrick used the shamrock to teach the Trinity has no early source. Present it
as tradition or not at all.*

## 4 · Interactions (Option B)

**Reuse:** everything.

- **arrival** — a coin rolls out from behind a card and off *(the `candy` drop-and-roll keyframe;
  the coin needs **visible edge thickness** — a face ellipse plus an offset back circle joined by short
  verticals — or it is a button, plus a concentric inner rim and optional milled ticks)*
- **arrival** — two or three shamrocks drift out and away *(the `leaves` keyframe unchanged)*
- **arrival** — a small rainbow arcs into a gutter and fades *(**red on the outside**, 5 bands not 7 —
  indigo is not reliably distinguishable and 7 bands alias into mud below ~80px — equal widths, ≥3px
  each, a full 180° arc. A shallow arc reads as a striped hill. Getting the colour order backwards is
  the one error on this whole project that people consciously notice)*
- **hidden object** — one four-leaf clover somewhere on the page, findable, gating nothing

**The hidden-object idea is shared infrastructure, not this theme's**, and Easter wants it too. Build it
once: a small number of findable objects, participation optional, nothing gated, no data collected
beyond a local count, trivially resettable and removable. Whichever theme is built first pays for it.

## 5 · Do not build

**Leprechauns. Green top hats with buckles. Red beards. Pipes. Pots of gold at a rainbow's end.
"Luck o' the Irish" in a novelty font. Green beer. Pints. Shillelaghs.** §1 has the reasons and they are
not matters of taste.

**Also do not build:** everything in bright green; shamrocks as a repeating field; anything referencing
a drinking occasion; the four-leaf clover as the *primary* motif.

## 6 · Accessibility and performance

Shared. One theme-specific note: **green on cream is the hardest contrast pairing in this project.**
Any green used behind or beside text must be measured, and the theme's own worst-case contrast recorded
the way Halloween's 6.19:1 is.

## 7 · Testing

Standard matrix, plus: every clover in the theme has exactly three leaflets except the deliberate hidden
one; the rainbow's colour order is red-outermost, asserted; no palette value is the gold-for-orange
substitution.

## 8 · Build status

| | |
|---|---|
| Status | **Not started.** Decision settled 6 September 2026 — Option A, early spring, 17 March not marked |
| Branch | — |
| Folder | `repo/assets/themes/st-patricks/` (not created) |
| Research | Cultural research complete and recorded above. This is the theme where the research changed the recommendation |
| Visual direction | **Two options, not one.** A: early spring, skip the day. B: green as one colour among several, genuine ornament. A recommended |
| Interactions | Proposed above. None built |
| Shared reused | Expected: everything |
| Shared added | The hidden-object system — shared with Easter, built by whichever comes first |
| Reduced motion | Not implemented |
| Accessibility | Not implemented |
| Performance | Not measured |
| External assets | None planned |
| Rejected | §5 |
| Known limitations | If Option A is taken, this theme and Easter are six weeks apart and both are spring; they need different material |
| Activate | `ACTIVE_THEME = "st-patricks"` once built |
| Return to default | Set it back to `"default"` |
