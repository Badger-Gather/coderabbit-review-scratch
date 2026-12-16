# New Year's

**Status: not started.**

**Presented name: "New year".** The riskiest theme after St Patrick's, for two reasons that have
nothing to do with fireworks: **alcohol imagery** and **resolution framing**. Both are live problems in
a peer-support organisation at UW–Madison. §5.

---

## 1 · Design intent

**Coming back, not starting over.** The useful January message for a peer-support organisation is
*"we're here again"* — continuity, the shift schedule resuming, people returning — not *"become someone
else."* That reframing is what makes the theme buildable at all, and it is also the more interesting
design: a fresh page rather than a party.

Should feel: bright, quiet, forward-looking, a little ceremonious.
Should not feel: like a party, like a countdown clock, or like a self-improvement product.

## 2 · Palette

Gold and silver against the site's cream, one deep night-blue. Restraint is the whole brief: this is
the theme where "sparkle" tempts everyone into overdoing it. Gold as a *light*, not as a fill. Same
derivation rules.

**Drop saturated red from the palette entirely.** WCAG 2.3.1 gives red its own, stricter flash
threshold, and the Epilepsy Foundation New England states plainly that red lights are more likely than
white or blue to trigger seizures. This theme has the most transient light in it, so it is the theme
where that matters.

## 3 · Visual vocabulary

| Object | Canonical view | What carries recognition | Failure mode |
|---|---|---|---|
| **Sparkle** | flat-on | A **curvy four-pointed star** — concave sides, long horizontal and vertical points. Not an asterisk, not a six-point | A many-pointed star is a snowflake or a firework; four with concave sides is unmistakably a sparkle |
| **Turning page / notebook** | slight three-quarter | The **lifted corner with a curl**, and a shadow under it. This is the theme's central image | A flat rectangle with lines is a document icon |
| **Calendar** | flat-on | The **binding rings across the top** plus a grid. Rings first | Without rings it is a table |
| **Lantern** | flat-on | Already drawn — Halloween's `lantern()` minus the carved face is a paper lantern. **Reuse the geometry** | — |
| **Streamer** | flat-on | A **helix read as alternating light and dark bands along a curve**. Two tones, one path | One flat ribbon is a ribbon, not a streamer |
| **Confetti piece** | flat-on | Nothing — at this size a confetti piece *is* a small rotated rectangle. Recognition comes from **quantity, spread and rotation variety**, never from the individual shape | Identical rectangles all at the same angle read as a texture |

**Sparkle construction, and the numbers come from a reference implementation.** Josh Comeau's widely
copied sparkle component: size 10–20px, position randomised within the container, new sparkles at
randomised intervals of **50–500 ms** (randomised specifically so there is no mechanical rhythm),
lifetime ~750 ms, then removed by timestamp so the DOM does not accumulate. **Two separate keyframe
animations** so the transforms do not fight: scale 0 → full → 0 over 600–700 ms ease-in-out, and
rotation 0 → 180° over 1000 ms linear. Under reduced motion it kills the keyframes, **stops the interval
loop**, and renders three or four **static** sparkles.

That last behaviour is the pattern for the whole project: **reduced motion degrades to a still
decoration, not to nothing.**

## 4 · Interactions

**Reuse:** everything. This theme should add no shared capability except possibly a burst.

- **flash** — a lantern or a light already on the page brightens
- **arrival** — a small confetti burst at a card's corner, **self-terminating under five seconds**
- **arrival** — a sparkle trail follows a card edge briefly
- **arrival** — a page corner lifts and turns
- **ambient** — a slow shimmer on one edge; a static field of small stars in the gutters

**A burst is the one genuinely new shared thing this theme wants**, and it should go in shared code with
its parameters fixed by accessibility rather than taste:

- a **fixed count** of absolutely positioned elements, randomised `--x` and `--delay` set once at render
- `animation-iteration-count: 1`, total duration **under five seconds**
- the whole block inside `@media (prefers-reduced-motion: no-preference)`
- confined to a **small region** — under roughly 148 × 148 px — never viewport-scale

Under five seconds is not a style choice: it is the exemption in WCAG 2.2.2, which means the burst
needs no control of its own. Confining it to a small region is the "small safe area" exemption in
2.3.1 (no more than 0.006 steradians, or 25% of any 10° visual field — about a 341 × 256 px rectangle
at typical viewing distance, so 25% of that). **Confetti spread across the viewport can use neither
exemption. Confetti in a badge-sized region can use both.**

## 5 · Do not build — two named risks

**No champagne, flutes, clinking glasses, bottles, or party poppers.**

UW–Madison's own University Health Services reports **37% of UW–Madison undergraduates drink at
high-risk levels**, and its *Color of Drinking* study found white students engage in high-risk drinking
at rates 50% higher than students of colour, with students of colour reporting diminished safety and
psychological wellbeing as a result. Badger Supports is dual-registered with UHS Prevention. The
counter-fact that settles the design question: **63% of UW–Madison undergraduates drink little or
nothing.** A champagne glyph is not only risky for people in recovery, it misrepresents the majority.

**No "new year new you". No scales, weights, before-and-after motifs, goal streaks, or resolution
copy.**

Eating-disorder risk among US college students rose from about 15% (2013) to about 28% (2020–21) on
screening measures. *Verification note: those are screening indicators, not diagnoses; and the widely
repeated claim of a January helpline spike is asserted by treatment providers but I could not find
published data confirming it — do not cite the spike.* The better-evidenced adjacent finding is
**socially prescribed perfectionism** — perceiving excessive expectations from others — which rose
**33%** across 41,641 American, Canadian and British college students between 1989 and 2016 (Curran &
Hill, *Psychological Bulletin*, 2019). A self-improvement mandate rendered as interface chrome is a
small dose of exactly that.

**No fireworks.** A firework is by construction a rapid high-luminance transient, which is the hardest
thing on this list to make compliant, and the payoff is the smallest. A single slow static sparkle
does the job.

**Also do not build:** rapid flashing of any kind; a countdown timer; the upcoming year as large
numerals (it dates the theme and looks like a marketing banner); confetti on page load rather than on a
discrete event; anything phase-synchronised.

## 6 · Accessibility and performance

Shared, plus the burst constraints in §4. Note the prevalence figures so the effort is weighted right:
about **3% of people with epilepsy** are photosensitive, with 5–30 Hz most likely to trigger — a small
absolute number, severe consequence, cheap fix. The larger exposure is migraine: **24.7% of US women
and 11.0% of US men aged 18–44** reported a severe headache or migraine in the past three months
(NHIS 2015). For a student population that is roughly one in five, and it is the group ambient motion
actually bothers.

## 7 · Testing

Standard matrix, plus: no element flashes more than three times in any one second; no burst exceeds
five seconds; no burst region exceeds ~148 × 148 px; no two sparkles share a phase; reduced motion
renders **static** sparkles rather than none; no saturated red anywhere in the palette.

## 8 · Build status

| | |
|---|---|
| Status | **Not started** |
| Branch | — |
| Folder | `repo/assets/themes/new-years/` (not created) |
| Research | Cultural, clinical and accessibility research complete and recorded above |
| Visual direction | Proposed: coming back, not starting over. Not ruled on |
| Interactions | Proposed above. None built |
| Shared reused | Expected: everything |
| Shared added | Expected: a self-terminating small-region burst, with the WCAG numbers baked into its defaults |
| Reduced motion | Not implemented |
| Accessibility | Not implemented |
| Performance | Not measured |
| External assets | None planned |
| Rejected | §5 |
| Known limitations | — |
| Activate | `ACTIVE_THEME = "new-years"` once built |
| Return to default | Set it back to `"default"` |
