# Seasonal themes — the Badger Supports Intranet

**One folder for the whole seasonal project: what exists, what is decided, what is queued, and the
specification for every theme whether or not it has been built.**

Preview and development only. No seasonal theme is deployed, merged to `main`, or active for any
member. `ACTIVE_THEME` is `"default"` and no date check exists anywhere in the code.

---

## The files, and which one you want

| File | Answers |
|---|---|
| `README.md` (this) | How the project is organised and what is decided across all eight |
| `SHARED-ARCHITECTURE.md` | How the engine works — hosts, the flag, the placement rules, what belongs in shared code and what does not |
| `THEME-REGISTRY.md` | Every registered theme, its slot, its folder, and how to switch |
| `BUILD-STATUS.md` | What is built, what is next, what was rejected and why |
| `QUEUE.md` | The buildable items, one per theme, in the house `Why / Build / Accept / Files / Lane` format |
| `instructions/<theme>.md` | The specification for one theme. **The source of truth for that theme.** |
| `HANDOFF-20260913.md` | **Start here after a gap.** What is on disk, what moved, what is broken, what waits on Nicholas |

**The code lives beside this file, for now.** Since 10 September 2026 the engine and every theme
folder sit at `seasonal-themes/assets-themes/` (`season.js`, `season.css`, one folder per theme). They
were built at `repo/assets/themes/`, the path the build script, the fold and the wiring patch resolve,
and were moved out on Nicholas's ruling: `ops/build_public.mjs` ships everything under `repo/assets`,
and an unwired `season.js` that calls `console.warn` is a build P0 that also stops the local check rig
before any database suite runs. When the theme is wired, the folder moves back to `repo/assets/themes/`
and `season-wiring.patch` applies as written. Every other document in this folder,
`HALLOWEEN-THEME-NOTE.md`, the patch and `season-tools/` still name the old path: they describe the
theme as built and are not rewritten for a temporary move. This file is documentation and
specification; `assets-themes/` is implementation.

---

## The order of work, and why it is not negotiable

```
Shared architecture  →  all eight instruction files  →  one theme  →  test, document, status  →  next theme
```

Instruction files are written **before** the themes they specify, so that a project stopped after three
themes still contains the specification for the other five. A theme is finished — built, tested,
documented, status updated — before the next one starts. There are no half-finished themes in the tree.

---

## What is decided across every theme

**0 · Each theme runs for a calendar month, October through May.** Settled 6 September 2026. That is the
academic year minus September, one theme per month, no gaps and no overlaps. It is the constraint that
shapes everything below: **a month-long theme has to survive being looked at for a month.** An effect
that is charming on day one and grating on day twenty is a defect, not a matter of taste, and it is why
the limits in §7 of `SHARED-ARCHITECTURE.md` are as tight as they are.

**1 · Discovery over saturation.** Somebody should notice the intranet has a seasonal treatment and
still recognise it instantly as the Badger Supports Intranet. The deeper details reveal themselves
over time. The target reaction is *"wait, did that just happen?"* — not a page that demands attention
while somebody is trying to work.

**2 · The six ownership hues are untouched, in every theme.** Colour on this site *means* something:
each area owns a hue and a card's colour says who owns it. No seasonal palette introduces a seventh
hue. Every seasonal value is either a surface neutral derived from `--line` / `--cream` / `--charcoal`,
or a *light* derived from an existing hue by raising its lightness at a fixed hue angle. The arithmetic
is written beside each token.

**3 · Themes are overlays, never forks.** There is one card component. Halloween does not get a
`HalloweenCard`. A theme supplies art, tokens and a config; the engine supplies hosts, placement,
scheduling, motion gating, teardown and the switch.

**4 · Returning to `default` leaves nothing behind.** No class, no attribute, no host, no injected
stylesheet or script, no listener, no observer, no timer, no control. This is asserted over five
on/off cycles in `season-tools/verify.mjs` and it is the safe fallback the whole system rests on.

**5 · Nothing decorative touches what somebody is reading.** A standing decoration is measured against
every text line-box and control on the live page and refused if it grazes one. A transient arrival is
held to a shorter list — fields being typed into and things the page is trying to say — because a rule
written for a permanent ornament refuses everywhere when applied to a two-second one.

**6 · Accessibility is not per-theme work.** `prefers-reduced-motion`, forced colours, the pause
control, `aria-hidden` hosts, `pointer-events: none`, zero focusable nodes in any host, and the
member's own off switch are all in shared code. A theme cannot get them wrong because a theme does not
implement them.

**7 · No sound, ever.** Discord shipped Snowsgiving's notification sounds default-on for a few hours
on 7 December 2021 and made them opt-in the same day after immediate backlash; the visual theme, which
was behind a pre-existing "Show Seasonal Theme" checkbox, drew essentially none. The channel with a
flag survived; the channel without one was rolled back in hours. This site has no sound and is not
getting one for a decoration.

**8 · No automatic date activation, and none is being built.** Each theme's intended window is recorded
in `SCHEDULE` as inert data, read by nothing. Ant Design shipped a Christmas Easter egg into other
companies' production apps on 25 December 2018 that made the primary button snowy — invisible in every
test run until the day it fired. A time-triggered change nobody can see before its date is a class of
defect, and the answer to it is a flag a person flips, plus a preview switcher that forces any theme on
any date.

**9 · This is a feature, not an Easter egg.** Documented, flagged, opt-out-able seasonal decoration is
a thing the organisation chose. Microsoft's 2002 Trustworthy Computing ban on Easter eggs turns on
*undisclosed* behaviour — "there's absolutely NOTHING on your computer that isn't planned." Everything
here is planned, written down in this folder, switchable off in two places, and provable.

---

## The governing constraint nobody would guess

**The UW System Office of General Counsel publishes guidance on holiday displays, and it binds this
institution.** It is written for physical displays in physical spaces, and applying it to an interface
is an extension rather than its stated scope — but it is the closest governing document there is, and
its logic transfers:

- A **Christmas tree** is treated as "simply a secular symbol associated with the winter holiday season"
  and is generally permissible.
- A **nativity scene or a menorah** may be displayed only within a larger presentation serving a secular
  purpose, and any display carrying an overtly religious symbol "should include at least one other
  religious symbol from a different religious tradition."

Practical consequence for this project: **a tree is fine; a menorah alone is not; and a
menorah-plus-tree pairing is the exact arrangement that guidance exists to prevent being read as
endorsement.** The safe direction for December is winter, not Christmas-plus-tokens. Source:
`https://www.wisconsin.edu/general-counsel/legal-topics/holiday-displays/`

**And UW–Madison's own heritage marker settles Thanksgiving.** *Our Shared Future*, dedicated 18 June
2019, states the campus "occupies ancestral Ho-Chunk land, a place their nation has called Teejop since
time immemorial," that the Ho-Chunk were "forced to cede this territory," and that "decades of ethnic
cleansing followed." An institution that installed that marker cannot ship a Pilgrim icon. The fourth
Thursday in November is also the National Day of Mourning, observed at Plymouth continuously since 1970.

---

## The open governance question, and it is Nicholas's

**Which eight occasions get a theme is a governance decision, not a design one.** Google's doodle policy
— no doodles for religious holidays, with an exception for "non-religious celebrations that have grown
out of religious holidays" — has produced sustained public criticism over Easter receiving two doodles
in twenty-five years against annual Holi and Tu B'Av. The criticism landed on the institution, not the
designers.

The list in this project is Christmas, Easter and St Patrick's Day among five secular occasions. That is
a defensible list and it is also a set of choices somebody may ask about. Two of them have a lower-risk
framing already built into their instruction file — December as **winter**, April as **early spring** —
and one, **St Patrick's Day, is the highest-risk theme on the list** and has a documented case for being
dropped entirely in favour of a general "spring is coming" slot.

**Settled 6 September 2026.** March becomes a general early-spring theme and 17 March is not marked —
`instructions/st-patricks.md` §1 carries the evidence. December is presented as *Winter* and April as
*Spring*. What remains open is only whether the eight months are the right eight, and that is a question
somebody may ask rather than one this project has to answer first.

---

## Where everything is

| | Path |
|---|---|
| Engine (shared) | `seasonal-themes/assets-themes/season.js`, `season.css` (built for `repo/assets/themes/`) |
| One theme's implementation | `seasonal-themes/assets-themes/<slug>/` |
| Baseline reference | `seasonal-themes/assets-themes/original/` |
| Verification | `season-tools/verify.mjs`, `check_isolation.mjs`, `build_preview.py` |
| Wiring patch (not applied) | `season-wiring.patch` — one `<script defer>` and one config value |
| This folder | `seasonal-themes/` |
