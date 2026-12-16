# Apple-design port plan
**Badger Supports Intranet · home.badgersupports.org**
**Written 8 September 2026. Status, 12 September 2026: Stage 0 is PUBLISHED on `main` at `ac3b8fa`
— the line here previously said "unpushed" and was wrong. Stages 1, 2, 3, 4, 5, 6 and 7 are BUILT on
branch `apple-design-stage1`, one commit each, unpushed. **Stage 3's QUICK-SLIDER half is STRUCK
on his ruling of 12 September 2026** — the control it is written against does not exist, both
implementations being two-state with no pointer handlers, and `intranet.css:6777` records the
draggable one being deliberately not ported — **and its edit-pop-up half is built**, carrying §2,
§3, §5, §6 and §9 on its own. Stage 8 is struck. The rulings are in `docs/DECISIONS.md` under 2026-09-10,
2026-09-11 and 2026-09-12.**

**Several measurements in this plan were taken on 8 September and the tree has moved since. Where
this document and the tree disagree, the tree wins; the corrections are recorded in the queue items
AD-1 to AD-7 and in the 2026-09-12 decisions entry. The largest are that Stage 4's "weight, not
size, marks the kind line" shipped in August, that Stage 7's warning and completion kinds already
existed with 23 call sites between them, that Stage 6's header rules live in `components.css` and
not `intranet.css`, and that Stage 5's premise "nothing is translucent today" was false.**
Companion preview: the Badger Motion Bench, eleven interactive benches, one per group of rules.
The bench is `docs/APPLE-DESIGN-MOTION-BENCH.html`, one self-contained page, committed 11 September 2026. Its token values are those of 8 September, before Stage 0, and its banner says so; its numbers are not updated.

---

## The controlling constraint

Nicholas's ruling, 8 September 2026: *preserve the intranet's existing design, purpose and
functionality; refine it with clarity, simplicity and strong visual hierarchy; keep the current
interface features and workflows intact; no design change disrupts how students use the intranet
or what it is intended to accomplish.*

**Every stage below is therefore additive or substitutive, never subtractive.** No control moves,
no string changes, no step is added to or removed from any workflow. Where a stage would change
what a student has to do, it is marked REJECT and the reason is given.

---

## Ruling on all seventeen apple-design sections

| § | What it asks for | Ruling | Why |
|---|---|---|---|
| 1 | Respond on pointer-down, not release | **ADOPT** | The card has no `:active` rule. On a phone the first feedback is the page already changing. |
| 2 | 1:1 tracking, respect the grab offset | **ADOPT, scoped** | Only the two controls a finger actually drags: the edit pop-up header and the quick slider. |
| 3 | Interruptibility — grab anything mid-flight | **ADOPT, scoped** | Follows from §2. Applies only to what §2 covers. |
| 4 | Springs instead of fixed durations | **ADOPT, scoped** | Behind a press, a drag or a dismissal. The other transitions stay CSS. |
| 5 | Velocity handoff at gesture end | **ADOPT, scoped** | Meaningless without §2; same scope. |
| 6 | Momentum projection | **ADOPT, scoped** | Slider notch selection and pop-up dismissal. |
| 7 | Spatial consistency, anchored origins | **ADOPT** | Cheap: `transform-origin` on the pop-up, and matched enter/exit paths. |
| 8 | Hint in the direction of the gesture | **DEFER** | Real, but it needs a gesture to hint at, so it depends on §2 landing first. |
| 9 | Rubber-banding at boundaries | **ADOPT, scoped** | Slider ends and the top of long lists. |
| 10 | Gesture design details (hysteresis, cancel) | **ADOPT** | Cancel-by-sliding-off is part of §1 and costs nothing extra. |
| 11 | Frame-level smoothness, motion blur | **REJECT** | Nothing on this site moves fast enough to strobe. Cost with no case. |
| 12 | Translucent materials and depth | **ADOPT** | Ruled 8 Sept: dim-to-focus on the dialog, and glass on the header **and** the edit pop-up. Makes §14 mandatory. |
| 13 | Multimodal feedback | **REJECT** | Ruled out 8 Sept: works on Android Chrome, does nothing on iOS Safari or desktop, so most students would never feel it. |
| 14 | Reduced motion and the other two settings | **ADOPT, mandatory** | Reduced motion already holds. The other two are now **required**, because §12 glass was adopted. |
| 15 | Size-specific tracking and leading | **ADOPT** | Pure addition. The 14.4px floor is untouched. |
| 16 | The eight foundations, four feedback kinds | **ADOPT, scoped** | Feedback kinds and specific labels. The rest is already how the site is built. |
| 17 | Prototype, review in slow motion | **ADOPT as practice** | Not a code change. The bench is the prototype; keep it. |

**Rulings recorded 8 September 2026:** §12 adopted in full (item A), §13 rejected (item H). See the
final section.

---

## What the tree looks like today — measured 8 September 2026

All figures from `repo/assets/css/*.css` and `repo/assets/js/*.js`.

| Measure | Count |
|---|---|
| CSS lines across eight sheets | 13,032 |
| JS lines across nine files (`app.js` alone 39,306) | 43,111 |
| `transition:` declarations | 73 |
| …of those, touching `transform` or `opacity` | 28 |
| …of those carrying a **literal** duration rather than a `--dur-*` token | **32 of 51** |
| `animation:` declarations | 25 |
| `@keyframes` blocks | 10 |
| …running `infinite` | 4 |
| `prefers-reduced-motion` blocks (5 files) | 40 |
| `backdrop-filter` uses | **0** |
| `prefers-reduced-transparency` uses | **0** |
| `prefers-contrast` uses | **0** |
| `prefers-color-scheme` uses | **0** |
| `pointerdown` handlers in all JS | **2** |

**Two of these decide the shape of the plan.**

**Only 2 pointerdown handlers exist in 43,111 lines of JS.** This port does not replace a gesture
layer; there is no gesture layer. It adds one. That makes Stage 2 a new module rather than a
rewrite, which is the cheaper and safer shape.

**32 of the 51 timed transitions carry a literal duration, not a token.** Forty-three literal
durations in all, because one `transition:` can carry two: `.15s` thirteen, `.14s` eight, `.18s` six,
`.12s` five, `.16s` four, `120ms` three, `.4s` twice, `220ms` once, `140ms` once. A motion system
cannot be changed coherently while most of its numbers sit outside the token file, so token hygiene
is a prerequisite and not a nice-to-have.

---

## Stages

Each stage names its files, what it depends on, and how it is checked. Stages are ordered by
dependency, not by value.

### Stage 0 — token hygiene · PREREQUISITE

**What changes, as planned on 8 September — replaced on 10 September; see Landed below.** Every
literal duration in a `transition:` is replaced by the nearest existing `--dur-*` token, or the token set is extended once to cover a value that genuinely has no home.
`.4s` and `220ms` are the two that will need a decision rather than a lookup.

**Files.** `repo/assets/css/components.css`, `intranet.css`, `pages.css`, `skills-guide.css`.
Token definitions at `tokens.css:472–482` since Stage 0 landed (472–479 before it).

**Depends on.** Nothing.

**Check.** `grep -rho "transition:[^;}]*" repo/assets/css/*.css | grep -cE "[0-9]+(\.[0-9]+)?m?s"`
must return 0. Add it as a gate beside the existing `gates/cal_*.mjs` set.

**Risk, as planned on 8 September — replaced on 10 September; see Landed below.** Zero visible
change is the contract, and a zero-visible-change contract must enumerate
its own intended diffs — every substitution is a value swap, so any rendering difference is a bug
in the substitution, not an intended effect.

**Caution.** `tokens.css` carries three `CRITICAL-SHELL:START/END` marker pairs (lines 36/54,
244/411, and 636/638 since Stage 0 landed, 633/635 before it) whose contents `ops/build_public.mjs` lifts into an inline `<style>` in
`index.html`. To put a new token in the first painted frame you **move a marker**; you never paste
a copy. Every byte inside those markers is downloaded on every visit forever.

**Landed 10 September 2026** on branch `apple-design-stage0`, commit "Every transition duration reads
from tokens.css, and twenty-eight of them change by role." Nicholas's ruling that day replaced two
sentences above: durations map by ROLE using the token comments, never by the nearest number, and the
zero-visible-change contract gave way to twenty-eight intended changes of 10 to 30 ms, because only
fifteen of the forty-three literals had an equal-valued token. After it: 0 literal durations in the
73 `transition:` shorthands; `tokens.css` section 11 runs 472–482 with `--dur-4`, `--dur-slide` and
`--ease-slide` added; `pages.css` needed nothing. The check is `gates/motion_tokens.mjs` at tier 2
with `cal_motion_tokens.mjs`, registered. The ruling and its two edge cases are in
`docs/DECISIONS.md` under 2026-09-10. On 11 September the gate took in the `transition-duration`
longhand, with the five reduced-motion kill switches exempt, and its calibration gained a registry
row of its own; `docs/DECISIONS.md` under 2026-09-11.

---

### Stage 1 — response · no new dependency

**What changes.** A pressed state for the card and for every control a finger commits on. Feedback
begins on `pointerdown` and is released on `pointerup`; releasing outside the element cancels
visibly. `:active` currently appears 13 times site-wide and never on `.card`.

**Files.** `repo/assets/css/components.css:105–107` (`.card-lift`), plus the button rules in the
same file.

**Depends on.** Stage 0, so the new rule's duration is a token.

**Check.** A calibration that presses and releases outside the element and asserts the state was
cancelled. Probe for the text the edit adds, and test the probe first.

**Preserved.** The 3px lift, the shadow pair, the tap target and what a tap does.

---

### Stage 2 — the spring module · the only new dependency in the plan

**What changes.** One new file implementing a spring parameterised by damping ratio and response,
a velocity tracker, Apple's momentum projection (`(v/1000)·d/(1−d)`, d = 0.998) and the rubber-band
function. No third-party library: the whole model is about 60 lines, and adding a dependency to a
site with none is a larger decision than the feature justifies.

**Files.** New: `repo/assets/js/motion.js`. Registered wherever `app.js` loads its siblings.

**Depends on.** Nothing in the tree. Nothing depends on it until Stage 3.

**Check.** A unit calibration asserting that a spring at damping 1.0 never overshoots its target,
and that projection of 1000 px/s returns 499 px.

**Preserved.** Everything. Until Stage 3 nothing calls it.

---

### Stage 3 — the two gestures and the two overlays

**What changes.** Four things, all in the components a finger already touches.

1. **The edit pop-up** gains `transform-origin` at the pencil, drag-to-dismiss on its header,
   velocity handoff on release, and interruptibility. The dismiss/return decision uses the
   velocity **sign** above 250 px/s and the projected position below it.
2. **The quick slider** gains grab-offset tracking, rubber-banding past both ends, and notch
   selection from the projected resting point rather than the release point.
3. **The dialog** gains a dimming scrim, a background that scales back 2.5% and darkens 10%, and
   an arrival that animates blur and scale together rather than fading. It leaves by the path it
   arrived on.
4. **Long lists** gain rubber-banding at the top and a scroll-edge fade in place of the hard
   divider, only where floating chrome actually overlaps content.

**Files.** `repo/assets/css/components.css:241` (`.btn-pencil`), `:336–342` (`.dlg`, `.dlg::backdrop`);
`repo/assets/js/app.js` (the pencil and `showModal` call sites — 4 and 18 matches respectively);
`repo/assets/js/editor.js` for the pop-up's own handlers.

**Depends on.** Stage 2.

**Check.** Reproduce each gesture in a browser before and after, and record what did **not**
reproduce. A green suite with unread artefacts is how an owner rejection ships.

**Preserved.** Pencil position and size, pop-up placement, the fields, Save and Cancel, Escape,
focus order, and clicking the pencil again to close.

**Risk, named.** `app.js` is 39,306 lines. The pencil and dialog call sites must be found by their
own anchors, not by a structural assumption about where handlers live — a structural change meets
selectors written for the old structure.

---

### Stage 4 — hierarchy and typography · independent of every other stage

**What changes.** Tracking becomes size-specific: negative on display sizes, zero on body. Leading
tightens on large headings. Weight, not size, marks the kind line on a card. Spacing that must
scale with a student's text-size setting moves from px to rem.

**Files.** `repo/assets/css/tokens.css` (the `--fs-*` block at 298–322 gains a matching tracking
set), `components.css` for the card's own rules.

**Depends on.** Nothing.

**Check.** Assert that no computed font-size falls below 14.4px on any screen; the existing type
floor rule already states the three legacy tokens that walk under it.

**Preserved.** Every string, the ownership colour, the pills, the tap targets, the 14.4px floor,
and Rule 0.

---

### Stage 5 — the two accessibility settings · MANDATORY · gates Stage 6

**What changes.** `prefers-reduced-transparency: reduce` makes any translucent surface solid.
`prefers-contrast: more` gives it a near-solid ground and a defined border.

**Files.** `repo/assets/css/base.css` alongside the existing reduced-motion block.

**Depends on.** Nothing. **Blocks Stage 6, and Stage 6 is now approved, so this stage is no longer optional.**

**Why it is ordered before the thing it serves.** Both queries appear **zero** times in the tree
today, correctly, because nothing is translucent. The moment glass lands without them, the site is
worse for every student who has set either. Writing them first makes that impossible to forget.

**Check.** Render each media query forced on and read the screenshot for the thing you did not
think to assert.

---

### Stage 6 — glass chrome · RULED 8 September 2026: adopt, header and edit pop-up

**What changes.** The header and the edit pop-up become a translucent layer: content scrolls
visibly under them, and the hard divider becomes a short fade. Cards, page grounds and the dotted
edges stay paper. **Nicholas's ruling, 8 September 2026: both surfaces, not the header alone.**

**Files.** `repo/assets/css/intranet.css` (the header rules) and `components.css:336` (the pop-up),
both in scope.

**Depends on.** Stage 5, absolutely.

**What it costs, stated plainly.** It introduces a second surface language to a site that has had
exactly one since August, and it is the only stage in this plan that changes what the site looks
like when nobody is touching it. Everything else in the plan is invisible at rest.

---

### Stage 7 — the four feedback kinds

**What changes.** Status, completion and warning join the error that already exists. The tokens are
all present: `--status-info`, `--status-ok`, `--status-warn-ink`, `--status-danger-ink`. Validation
moves inline, so a warning arrives while a student types rather than after they submit.

**Files.** `repo/assets/js/app.js` and `editor.js` at the form submit paths;
`repo/assets/css/components.css` for four message classes.

**Depends on.** Nothing.

**Rule 0.** Not broken. An error is a named exception, and nothing here appears under a control at
rest — every message is a response to an action.

**Preserved.** One-row forms, the same fields, the same Save, the same result.

---

### Stage 8 — multimodal feedback · STRUCK 8 September 2026

**Not being built.** Nicholas ruled it out on 8 September 2026 on the ground that
`navigator.vibrate` works on Android Chrome and does nothing on iOS Safari or desktop, so most
students would never feel it and the ones who did would get an inconsistent product.

Kept here rather than deleted so the reason survives, and so a future student leader can see that
the option was considered and declined rather than missed. Bench 11 on the Motion Bench still
demonstrates it if the ruling is ever revisited.

---

## Files touched, whole plan

| File | Stages | What happens to it |
|---|---|---|
| `repo/assets/css/tokens.css` | 0, 4 | Duration tokens reconciled; a tracking set added |
| `repo/assets/css/components.css` | 0, 1, 3, 4, 7 | Card press, dialog, pencil, card hierarchy, message classes |
| `repo/assets/css/intranet.css` | 0, 6 | Literal durations tokenised; header chrome if glass is adopted |
| `repo/assets/css/base.css` | 5 | Two new media queries beside the reduced-motion block |
| `repo/assets/css/pages.css`, `skills-guide.css` | 0 | Literal durations tokenised only |
| `repo/assets/js/motion.js` | 2 | **New file.** The spring, the tracker, projection, rubber-band |
| `repo/assets/js/app.js` | 3, 7 | Pencil and dialog call sites; form submit paths |
| `repo/assets/js/editor.js` | 3, 7 | Pop-up drag handlers; inline validation |
| `gates/` | 0, 2, 4, 5 | Four new calibrations, one per checkable claim |
| `ops/build_public.mjs` | 0 | Only if a token enters the critical shell — move a marker, never paste |

**Not touched anywhere in this plan:** `fonts.css`, `training.css`, `seasonal-themes/assets-themes/season.css` (moved out of `repo/assets` on 10 September),
`config.js`, `icons.js`, `key-aliases.js`, `copy-index.js`, `module-skills.js`. `img-manifest.js` was regenerated once by the fold in housekeeping on 10 September, not by a stage.

---

## The four looping animations

`badger-intranet-design`'s Motion section states "Nothing loops." The tree runs four `infinite`
animations: `spin` (`components.css:307`), `shimmer` (`:742`), `evr-hl-breathe` (`:1962`) and
`sk-sheen` (`intranet.css:5187`).

**Recommended, and the default unless vetoed:** scope the rule to what it means — *nothing loops on
resting content; a loading indicator may loop while it is loading* — and stop `evr-hl-breathe`,
which is a highlight on content at rest, oscillating at 2.6s. apple-design §14 names that
oscillation band specifically. The other three are loading indicators and survive the scoped rule.

Logged as observation **ADM-219** in `Admin/skill-observations/log.md`, status OPEN.

---

## Skill reconciliation

Two skills would otherwise hold rules about the same pixels.

**Recommended, and the default unless vetoed:** everything proved by the bench folds into
`badger-intranet-design`, and `apple-design` is not installed as a separate skill. One skill owns
these pixels, no second always-loaded description competes for selection, and there is no chance of
two skills disagreeing about the same card.

**What gets added to `badger-intranet-design`.** A response rule (feedback on the press). A spring
rule naming damping and response as the two parameters, with the values this plan settles. The
gesture set and its scope. The dim-to-focus versus parallel-panel distinction. Size-specific
tracking. The four feedback kinds. The two extra accessibility settings, tied explicitly to the
glass decision. The scoped loop rule.

**What must be preserved verbatim.** The settled wave, its five angles, `--dur-wave`, `--delay-wave`
and `transform-origin: 50% 8%`. The rule that a new motion reuses a settled one or names which it
could not use. Rule 0. The 14.4px type floor. Colour-is-ownership and its seven hues.

**Watch the body cap.** `badger-intranet-design` was 499 lines against a 500-line cap on 10 September 2026. A
body within 20 lines of the cap is already at it: move a case narrative out to `references/` before
adding a principle, not after.

---

## Explicitly not being done

- No layout changes anywhere.
- No copy changes anywhere.
- No new colour, and no seventh ownership hue.
- No third-party motion library.
- No change to any workflow: nothing gains a step and nothing loses one.
- No dark mode. `prefers-color-scheme` appears zero times today and this plan does not add it.
- No motion blur, no looping ambient motion, no parallax.

---

## Open items requiring a ruling

**Both were ruled on 8 September 2026. Nothing in this plan is now waiting on a decision.**

| # | Item | Ruling, 8 Sept 2026 | Effect |
|---|---|---|---|
| A | Glass chrome | **Adopt, header and edit pop-up** | Stage 6 proceeds. Stage 5 becomes mandatory and must land first. |
| H | Haptics on commit | **Do not build** | Stage 8 struck. §13 moves from DEFER to REJECT. |

The three standing defaults also hold: springs only where a finger touches; the loop rule scoped to
resting content with `evr-hl-breathe` stopped; every new rule folded into `badger-intranet-design`
rather than installing `apple-design` as a second skill.

## Build order, settled

`0 → 1 → 2 → 3` · `4` and `7` any time · `5` **then** `6` · `8` struck.

Stage 0 unblocks everything. Stages 4 and 7 depend on nothing and can run in parallel with the
motion work. Stage 5 must be complete and checked before Stage 6 touches a single rule.
