# Last day of classes

**Status: not started.** The most campus-specific theme, and the one with the biggest factual trap in
it: **the last day of classes is not the end of anything.**

**Presented name: "End of the year". It runs for the month of May.**

Settled 6 September 2026 with the month-long decision, and it changes the theme materially. The last day
of classes happens twice a year and neither instance is a month: **December's falls inside Winter and is
absorbed by it**, and May is the end of the year — the last weeks of instruction, finals, and the
emptying-out afterwards. §1's correction holds even harder over a month: for most of May the semester is
*not* over, and a theme that says it is will be wrong for three of the four weeks it runs.

---

## 1 · Design intent, and the correction that shapes it

**Exhale, then the hard week.** Exams begin about forty-eight hours after the last class. A celebratory
"you made it!" theme is factually wrong and lands on students about to enter finals — in an
organisation whose members are the people others come to when that week goes badly.

From UW–Madison's official academic calendar:

| | Last class day | Study day | Exams | Commencement |
|---|---|---|---|---|
| Fall 2026 | **Wed 9 Dec** | Thu 10 Dec | 11–17 Dec | 13 Dec |
| Spring 2027 | **Fri 30 Apr** | Sat 1 May | 2–7 May | 7–9 May |
| Fall 2027 | Fri 10 Dec | Sat 11 Dec | 12–17 Dec | 19 Dec |
| Spring 2028 | Fri 5 May | Sat 6 May | 7–12 May | 12–14 May |

Two consequences. **The theme is about a transition, not a finish** — a small campus celebration of
getting through the instructional part, with the next part visible. And **Fall's last class day sits
inside Hanukkah in 2026** (4–12 Dec), which matters if a December theme were ever stacked on top of this
one.

Should feel: light, a bit scruffy, hand-made, affectionate about the work.
Should not feel: triumphant, like a graduation, or like pressure.

## 2 · Palette

Notebook: cream paper, graphite, one blue rule line, one red margin line, highlighter yellow, sticky-note
orange and pink. This is the one theme whose palette is genuinely different from the others, and it is
also the closest to the site's own — the intranet already draws dotted rules and perforations, so
notebook paper is its own vocabulary turned up slightly.

## 3 · Visual vocabulary

| Object | Canonical view | What carries recognition | Failure mode |
|---|---|---|---|
| **Paper airplane** | three-quarter from above-behind | (1) The **asymmetric dart silhouette** — long forward point, swept-back trailing edges, and a **concave notched tail** rather than a straight base. (2) The **centre crease**, the single line that turns a triangle into folded paper. Render the two wing planes in slightly different tones split along the crease | A symmetric triangle with a centre line is the generic "send" glyph — fine as an icon, abstract as a figure. **The concave tail and the tonal split are what make it paper** |
| **Pencil** | diagonal, tip down-left, 40–45° | (1) The **sharpened cone with a distinctly darker tip**. (2) The **ferrule band** — a short high-contrast perpendicular stripe near one end — with a contrasting eraser. (3) The hexagonal barrel as one or two long parallel lines | Horizontal reads as a ruler. A yellow rectangle with a point is a crayon or a rocket. **The ferrule is the disambiguator** and it downscales far better than the hexagon lines |
| **Mug** | three-quarter | **The handle's enclosed negative space** — the hole, not the handle — plus an open elliptical rim. Steam is what makes it a hot drink rather than a container | Aperture sealing up at small size. Reuse late autumn's mug exactly |
| **Sticky note** | flat-on, slightly rotated | The **curled bottom corner** and a shadow. A square is a square | Never rotate it more than about 4° — more reads as a mistake |
| **Notebook** | slight three-quarter | The **spiral binding** — evenly spaced rings through punched holes along one edge | Without the binding it is a rectangle |
| **Book stack** | flat-on from the side | **Varied spine heights and slight offsets** — three or four books, none aligned | Perfect alignment reads as a bar chart |
| **Doodle** | — | A single continuous line with **deliberate imperfection** — this is the one place in the whole project where the confident-line rule is relaxed, and it should look drawn by a person waiting for a lecture to end |
| **Checkmark** | flat-on | The **short-then-long asymmetric stroke** at roughly 110°. Equal arms make a V | Draw it as one stroke with a varying width, not two lines |

## 4 · Interactions

**Reuse:** everything.

- **arrival** — a paper airplane crosses a background band and leaves *(the `bat` sideways traverse,
  with a slight arc)*
- **arrival** — a pencil rolls along a card's edge and off *(the `candy` roll, rotated)*
- **arrival** — a book stack wobbles and settles *(rotate keyframes, `transform-origin` at the base,
  `animation-direction: alternate`, damped)*
- **arrival** — a few sheets of paper flutter out from behind a card *(the `leaves` keyframe with a
  slower, flatter rotation — paper tumbles differently from a leaf)*
- **arrival** — a pencil draws a short doodle, stroke by stroke *(`stroke-dasharray` / `stroke-dashoffset`
  on one path. **This is the only new animation technique the whole project needs**, and it is worth
  putting in shared: a "draw-on" for any single-path figure. Note it animates `stroke-dashoffset`, which
  is not on the compositor's free list — keep the path short and the count at one)*
- **flash** — a sticky note or a highlight already on the page brightens
- **hidden object** — semester-themed objects, if the hunt mechanism exists by then

**Ambient** — notebook rule lines faintly visible at the page's edges; a warm late-afternoon wash. Very
little motion; this theme is quieter than it sounds.

## 5 · Do not build

**No GPA, grades, test scores, report cards, trophies, podiums, medals, or progress bars implying
completion. No streaks. No leaderboards. No "crush your finals".** No graduation caps used as generic
decoration — that is the wrong milestone by a month and by a whole degree.

- In summer 2019 the **National Academies of Sciences, Engineering and Medicine added youth in
  "high-achieving schools" to its list of at-risk populations** in its consensus report on child health
  equity. The underlying work (Suniya Luthar) finds adolescents in high-achieving environments show
  anxiety, depression, substance abuse and delinquency at **two to three times national averages**. The
  Robert Wood Johnson Foundation separately named "excessive pressure to excel" as a key environmental
  condition harming adolescent wellness.
- **Socially prescribed perfectionism** — the *perception of external expectation*, which is precisely
  what an achievement badge manufactures — rose **33%** across 41,641 college students between 1989 and
  2016 (Curran & Hill, *Psychological Bulletin*, 2019).

**No "You're done!", "Semester complete!", or "No more work!"** — all three are false on the day.

**Do not reference the Mifflin Street Block Party.** University Housing states it "is not a
University-sponsored event," runs check-in stations and extra staffing, restricts residence-hall guests,
and warns specifically about BORGs: "we have seen a much higher rate of students who need medical
assistance due to alcohol poisoning" requiring detox or hospitalisation. It falls the weekend before the
last class day. A peer-support organisation nodding at it would be a serious misstep.

**Do not use the Bascom Hill Lincoln statue as a motif.** The foot-tapping tradition is real, and the
statue is contested at UW–Madison specifically: in June 2020 the Wisconsin Black Student Union campaigned
for its removal citing Lincoln's 1862 order executing 38 Dakota men and the Morrill Act's seizure of
Native land; the Chancellor declined. The dispute is unresolved. Using it here would put the
organisation on one side of an active campus argument about Indigenous history — the same argument as
late autumn's.

**Also do not build:** confetti at viewport scale (see `new-years.md` §4 for the safe shape); anything
that implies finals are over; a countdown.

## 6 · Accessibility and performance

Shared. Two theme-specific items:

- **`stroke-dashoffset` is not compositor-accelerated.** One short path, one instance, and measure it.
  If it costs more than a frame, cut it — a doodle is charming and not load-bearing.
- **Notebook rule lines behind text are a contrast risk and a vestibular one.** WebAIM lists "high
  contrast graphics with tight parallel lines" as a trigger. Keep them faint, keep them at the page's
  edges, and never behind body copy.

## 7 · Testing

Standard matrix, plus: no string anywhere in the theme implies the semester or finals are over; no
achievement or grade imagery; the doodle's frame cost measured and recorded; rule lines measured for
contrast against the text nearest them.

## 8 · Build status

| | |
|---|---|
| Status | **Not started** |
| Branch | — |
| Folder | `repo/assets/themes/last-day-of-classes/` (not created) |
| Research | Calendar, campus and clinical research complete and recorded above |
| Visual direction | Proposed: exhale, then the hard week. Notebook paper. Not ruled on |
| Interactions | Proposed above. None built |
| Shared reused | Expected: everything |
| Shared added | A "draw-on" for single-path figures (`stroke-dasharray` / `stroke-dashoffset`), if it measures cheaply enough to keep |
| Reduced motion | Not implemented |
| Accessibility | Not implemented |
| Performance | Not measured |
| External assets | None planned |
| Rejected | §5 |
| Known limitations | The window is a few days, twice a year, on dates that move. There is no scheduler, so somebody flips the flag |
| Activate | `ACTIVE_THEME = "last-day-of-classes"` once built |
| Return to default | Set it back to `"default"` |
