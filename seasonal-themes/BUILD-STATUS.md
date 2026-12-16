# Build status

**Updated 6 September 2026.** Three decisions landed that day: themes run **a calendar month each**,
October through May; **March is early spring** and 17 March is not marked; and **Winter** and **Spring**
are the presented names for December and April. One row per theme, plus what the shared engine gained, what was rejected,
and what is still open. A theme is not "done" until every line of its block is answered.

**Re-measured 13 September 2026 — see `HANDOFF-20260913.md` for what moved.** The theme was built
against `main` at `7debf082c7d2f5f74497fe8f729350390b7b1595` (5 September). `main` is now at
`dfa010a2f3555ac6721e6ec2cf0a246f5e2f6468`, 37 commits later, almost all of them the apple-design motion port. The
engine and every theme folder moved out of the shipped assets to `assets-themes/` on 10 September,
byte for byte; all five tools in `season-tools/` still name the old path and none of them runs today.

Nothing is deployed. `ACTIVE_THEME = "default"`. No date check exists.

---

## At a glance

| Theme | Status | Research | Built | A11y | Reduced motion | Mobile | Rollback | Documented |
|---|---|---|---|---|---|---|---|---|
| Halloween | **Complete (preview)** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Thanksgiving | Not started | 🟡 partial | — | — | — | — | — | ✅ spec written |
| Christmas | Not started | 🟡 partial | — | — | — | — | — | ✅ spec written |
| New Year's | Not started | 🟡 partial | — | — | — | — | — | ✅ spec written |
| Valentine's | Not started | 🟡 partial | — | — | — | — | — | ✅ spec written |
| Early spring (March) | Not started — **decision settled** | 🟡 partial | — | — | — | — | — | ✅ spec written |
| Easter | Not started | 🟡 partial | — | — | — | — | — | ✅ spec written |
| Last day of classes | Not started | 🟡 partial | — | — | — | — | — | ✅ spec written |

*"🟡 partial" means the cross-cutting and cultural research is done and recorded in the instruction
file; the theme-specific visual research happens when that theme is built.*


---

## Madison — attempted as a theme, moved to the design system

**Built and deregistered on 6 September 2026, and the record is worth more than the code was.**

A candidate for the site's permanent look, carried on the seasonal engine because the engine existed.
Three rounds, three rejections, and the third one named the real problem.

**Round 1** was Frank Lloyd Wright's 60/120 diamond grid from the First Unitarian Meeting House,
staghorn sumac as an art-glass light screen, glacial drumlins, a sandhill crane and the Lake Mendota ice
record. Every piece researched and sourced. *"None of those elements make sense, they won't mean anything
to any UW-Madison student."* Correct: a student walks past Science Hall daily and cannot name it, nobody
knows what a drumlin is, and sumac is a plant historians of Prairie School know.

**Round 2** was the flamingos — the 1979 Pail and Shovel prank, Madison's official bird since 2009 — the
isthmus, and Bascom Hill. *"The birds are dumb and look low effort, look at how the existing original
madison icons look."* Also correct, and it turned up the finding that mattered: **this site already owns
eleven Madison landmark line drawings, and one of them is a pair of flamingos.** The theme had been
building beside the system rather than in it.

**Round 3** was the redrawn flamingos walking up the hill on the footer's rule. *"The flamingos on the
line don't really make sense, that just seems out of place."* Correct again, and the reason generalises:
it was a **scene** — a little picture with its own ground plane and narrative — parked at the bottom of
an interface. A scene has nothing to do with the page it sits on, so wherever you put it, it is pasted on.

**The ruling that ended it: improve the design system directly, not as a theme.** So:

- `flamingo-red.png` — a new pair, drawn to join the set. Measured against the set on
  13 September 2026 it failed, and it is archived in `archive/madison-landmarks-20260913/`
- `docs/MADISON-LANDMARKS.md` — which of the eleven pass the "can a student name it" test, why the
  proposal to retire five of them is dead, what UW's trademark claims permit, and the flamingo's construction rules
- `repo/assets/themes/prairie/` — kept, **unregistered**, because its `art.js` carries those rules and
  the isthmus geometry. It loads for nobody.

**What the seasonal engine learned by being asked to do this.** It carried a non-season without a single
change — the hosts, the placement engine, the guards, the motion gate and the teardown all worked
unmodified, and `verify_prairie.mjs` passed 26 assertions on a theme with zero animations at rest. That
is real evidence the architecture generalises. It is also evidence that **generalising is not the same as
belonging**: the engine could carry it and should not have.

---

## Halloween — complete

| | |
|---|---|
| **Status** | Complete to preview state, 6 September 2026 |
| **Branch** | none yet — files are in the working tree; `season-wiring.patch` is unapplied |
| **Folder** | `repo/assets/themes/halloween/` |
| **Preview** | `BSS-Halloween-PREVIEW-20260906.html` |
| **Note** | `HALLOWEEN-THEME-NOTE.md` — the full fifteen-point record |
| **Verification** | `season-tools/VERIFICATION.txt` — 45 assertions, all passing |

**Visual direction.** *Lantern light on paper.* The site's ground is already paper; Halloween is what
that page looks like by candlelight, late in October. The drawings are done to *It's the Great Pumpkin,
Charlie Brown* (1966) — ink outline on every filled shape, sparse single strokes and never hatching,
flat cel colour with at most one hard-edged flat shadow, no gradient on any object.

**Interactions.** Five standing decorations (a 190px corner web, a bat hanging from it, a lantern
standing on the footer rule, a lantern beside an empty state, a web in a dialog corner). Seven arrivals
(leaves, ghost, bat, cat's tail, candy, eyes, spider) and one flash (the footer lantern brightens).

**Shared infrastructure this theme added**, all of it now available to the other seven:

- the three hosts and the stacking analysis behind them
- `space()` as a raycast
- the two-tier guard — full for standing decoration, protected-only for arrivals
- the placement engine, `--sn-show` / `--sn-room`, and the arrival/flash split
- the scheduler and its six limits, with no-repeat as a yielding preference
- the motion gate, the footer pause control, and the member's My Account setting
- `unmount()` / `teardownAll()` and the five-cycle residue assertion
- `.sn-host svg { max-width: none }` — the site's media reset otherwise sizes a nested figure to zero
- the 45-assertion suite, `check_isolation.mjs`, `build_preview.py`, and the baseline checker

**Numbers.** DOM +57 on Home (page's own 747). Four animations at rest. p95 16.8 ms. 47 KB gzipped
across seven files with the season on; 18 KB with it off. Isolation: 65 selectors, zero site elements
restyled, one documented read-only rule, seven `!important` all inside motion-off rules, zero site
tokens redefined. Baseline 12/12 unchanged.

**Known limitations.** On Home every measured gap is zero, so only the flash is eligible and it repeats;
the spider does not fire on Links or Training, which have one card each. The pixel-diff check runs at
1280 only. Nothing has been seen by a member.

**Rejected, with reasons** — the full list is `HALLOWEEN-THEME-NOTE.md` §14. The ones that generalise:
recolouring the interface orange and black (the six ownership hues mean something); a canvas particle
system; a custom cursor; falling-particle effects at viewport scale; a seasonal sound; webs across cards
or headings; a cobweb on the sign-in card; a skeleton hand gripping a card; `@layer` for the override.

---

## Everything else — not started

Each has a written specification at `instructions/<slug>.md` and a queue item at `QUEUE.md`. None has
a folder, a branch, or a line of code.

**Thanksgiving** is next in the build order and is the real test of the architecture: it is the first
theme that reuses the engine without extending it, and if it needs new shared capability that is a
finding worth recording rather than a failure.

---

## Open questions

1. ~~Which occasions get a theme.~~ **Settled 6 September 2026.** Eight themes, one per month, October
   through May. December presented as *Winter*, March as *Early spring*, April as *Spring*, May as
   *End of the year*, February as *Appreciation*.
2. ~~Whether St Patrick's Day should be built at all.~~ **Settled 6 September 2026: no.** March is a
   general early-spring theme and 17 March is not marked. `instructions/st-patricks.md` §1 has the
   evidence.
3. **Whether members are told, and how.** There is a per-member off switch and a footer pause control;
   a one-line notice on the day the flag flips is what turns a surprise into a courtesy. The wording is
   Nicholas's, and `HALLOWEEN-THEME-NOTE.md` §15.4 has a blank line waiting for it.
4. **Whether Halloween's strength should ship at 1.0.** Every opacity in the theme reads
   `--sn-intensity`. Quieter is a one-token change, not an edit to thirty rules.

---

## How to update this file

When a theme is finished, fill in its row in the table, add a block in the shape of Halloween's, and
move its queue item to the bottom of `QUEUE.md` under "Done". Record what the theme added to shared
infrastructure even when the answer is "nothing" — a theme that needed nothing new is the strongest
evidence the architecture is right.
