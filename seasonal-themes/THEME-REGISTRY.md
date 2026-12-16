# Theme registry

**Ten slots, one active at a time, one value that decides.** The registry itself is
`repo/assets/themes/season.js`; this file is the human-readable copy of it.

---

## How to switch

**In the application** — one value, in `repo/assets/js/config.js`:

```js
window.CONFIG.ACTIVE_THEME = "default";     // → "halloween" to turn the season on
```

**In the preview** — the toolbar at the foot of any built preview file has a theme row, a strength
slider, a surprise-rate slider, "Fire one", "Show all", and "Simulate reduced motion". The toolbar is
injected by `season-tools/build_preview.py` and exists **only** in a preview build; it is not in
`repo/` and cannot reach a member.

**As a member** — My Account carries a decoration setting. A member's answer outranks the
organisation's: if they turn decoration off, `resolve()` returns `"default"` for them on that device
whatever the flag says.

**Right now, in this session** — nothing is on. `ACTIVE_THEME` is `"default"`, the wiring patch is not
applied, and no date check exists.

---

## The slots

| Slug | Name | Folder | Status | Intended window (inert data) |
|---|---|---|---|---|
| `original` | Baseline reference | `repo/assets/themes/original/` | **Reference** — hashes only, never rendered | — |
| `default` | Badger Supports Intranet | `repo/assets/themes/default/` | **Live** — the normal site | always |
| `halloween` | Halloween | `repo/assets/themes/halloween/` | **Built** | **October** |
| `thanksgiving` | Late autumn | `repo/assets/themes/thanksgiving/` | Not started | **November** |
| `christmas` | Winter | `repo/assets/themes/christmas/` | Not started | **December** |
| `new-years` | New year | `repo/assets/themes/new-years/` | Not started | **January** |
| `valentines` | Appreciation | `repo/assets/themes/valentines/` | Not started | **February** |
| `st-patricks` | Early spring | `repo/assets/themes/st-patricks/` | Not started | **March** |
| `easter` | Spring | `repo/assets/themes/easter/` | Not started | **April** |
| `last-day-of-classes` | End of the year | `repo/assets/themes/last-day-of-classes/` | Not started | **May** |

**Each theme runs for a calendar month.** Settled 6 September 2026. Eight themes, October through May —
the academic year minus September — one per month, no gaps and no overlaps. That decision does more work
than it looks like it does: a month-long theme cannot be built around a single day, which is why several
of the presented names below are seasons rather than holidays, and it is what turns March from
St Patrick's Day into a whole month of thaw.

**Two consequences.** *The last day of classes happens twice a year and neither instance is a month* —
December's falls inside Winter and is absorbed by it, and the May theme is the end of the year rather
than one day. And *a month-long theme has to survive being looked at for a month*, which raises the bar
for restraint on every one of them: an effect that is charming on day one and grating on day twenty is a
defect, and the surprise scheduler's limits exist for exactly this.

**The windows are still data and nothing reads them.** `SCHEDULE` in `season.js` records each month so a
future scheduler has somewhere to look. Building that scheduler is out of scope and is not queued;
somebody flips the flag.

**Several theme names are deliberately not the holiday's name.** `christmas` is presented as *Winter*
and `easter` as *Early spring*, for the reasons in the UW System General Counsel guidance summarised in
`README.md`. The slugs stay as they are because they are the eight occasions this project was asked for
and renaming a slug breaks the folder path; the *presented* name is the one members would see, and it is
recorded per theme in its instruction file.

**`st-patricks` was resolved on 6 September 2026: Option A.** The March slot is a general early-spring
theme and 17 March is not marked. The slug stays `st-patricks` because the folder path is referenced in
five places; the presented name is *Early spring*. See `instructions/st-patricks.md` §1 for the evidence
that settled it.

**March and April are now both spring, and they are deliberately different.** March is the **thaw** —
grey-brown, wet, first green, ice going out. April is **blossom** — full colour, birds back, everything
at once. Building them without that distinction would produce one theme shown twice.

---

## There is no `prairie` slot any more

A candidate for the site's permanent look — a nod to Madison — was registered here on 6 September 2026
and **deregistered the same day**. Three rounds of rejection settled that the vehicle was wrong, not just
the drawings.

**A permanent identity does not belong in a seasonal slot.** One config edit switches it off by accident,
and the baseline then no longer describes what members see. Worse, building it as a theme layer meant
building *beside* the Madison system this site already has — eleven landmark line drawings in
`repo/assets/img/` and the watermark rules that place them — rather than in it.

The work moved to `docs/MADISON-LANDMARKS.md`, which is a design-system document. **This engine is for
seasons again**, and that is the useful outcome: the shared architecture was asked to carry something it
was not for, and it did, and it should not.

## Adding a ninth theme

1. Write `seasonal-themes/instructions/<slug>.md` first, from the shape every other instruction file uses.
2. Add the slug to the registry table in `season.js`, with its `SCHEDULE` entry.
3. Create `repo/assets/themes/<slug>/` with `tokens.css`, `theme.css`, `motion.css`, `art.js`, `config.js`.
4. Add the slug to the preview toolbar list in `season-tools/build_preview.py`.
5. Add it to this table, to `BUILD-STATUS.md`, and to `QUEUE.md`.
6. Build, verify, document, then update status.

**Nothing else knows about themes.** If a sixth place needs editing, the architecture has leaked and
that is the defect to fix rather than the sixth place.

## Removing a theme safely

Delete `repo/assets/themes/<slug>/` and its registry row. Nothing else references it: no route, no
component, no stylesheet, no build step. If `ACTIVE_THEME` still names a removed slug, `resolve()`
falls through to `"default"` and the site is normal — which is the same behaviour as a theme whose art
file fails to load, and that path is asserted in the suite.
