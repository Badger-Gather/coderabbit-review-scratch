# PORT PLAN — continuity, unified headers, glass coverage

**13 September 2026.** The approved preview is `CONTINUITY-HEADERS-GLASS-PREVIEW-20260913.html`
at the package root (`-SOLO.html` beside it is the generated self-contained copy;
`_fold_preview_solo.py` regenerates it). Nicholas approved the preview and its three design
decisions on 13 September. Nothing under `repo/` has been touched.

**Nothing here changes the backend.** No file under `netlify/` is opened, no action's shape,
tier or name moves, and the Mock inside `repo/assets/js/app.js` keeps every shape it has. So
CLAUDE.md rule 2 does not fire — and that is a claim to re-prove at the end of each batch, not
an assumption: `git show --stat HEAD -- netlify` must print nothing.

---

## CORRECTION, 14 September 2026 — the live database needs no edit at all

**The section below is wrong, and the snapshot it trusted was stale.** It is kept as written
because the reasoning is right and only the data was old.

Dumped from the live `overrides` kv row on 14 September, before touching anything:

| | 28 Aug snapshot (`_dbclean/overrides-live.json`) | live, 14 Sept |
|---|---|---|
| `text` entries | 114 | **5** |
| `events:intro` | present | **absent** |
| `module:people:note` | present | **absent** |
| `module:links:note` | present, an anchor carrying the URL | **absent** |
| any `auto:` key in any bucket | — | **none** |
| `blocks.order` | — | `{}` — empty |

The overrides were cleared between those two dates; `_dbclean/overrides-before-clear.json`
beside the stale one is the record of it. The five that remain are `home:heroTitle`,
`home:areasGloss`, `home:reportText`, `area:wellness:ownTitle` and
`app:adminAnnounce:image-link-hint` — none of them this work's.

So: **cutting the three keys is Direct, not Migration. No row is orphaned, nothing is written
to the database, and nothing has to be restored on a rollback.** The Links URL comes from
`repo/modules/link-registry.json`'s `links-directory` entry — which carries `short` for the
label and `url` for the href — rather than from an override that does not exist, which is also
one fewer copy of the domain name.

This is the rule the project already holds, paying for itself: the shipped file is not the
fact and neither is a snapshot of the database. Dump the live row.

## CORRECTION, 14 September 2026 — what the review of the batch changed, and what was not built

Nicholas held the push after a review of the eleven commits and ruled on what to fix. Where the
batches below say otherwise, this section is the record.

- **A press repaints in place and rewrites the address quietly** — setHashQuiet, no hashchange, no
  Back step — so acceptance item 6 holds. It navigates only when the scope crosses into or out of
  Weekly Meetings on the list, the 18 August destination. List and Month inside Weekly Meetings,
  and the layer chips on a month, repaint in place.
- **The radio buttons are finished, by his ruling.** Events' List/Month and Links' Board/List keep
  `role="radiogroup"` and gain a style for the chosen option (in forced colours too), one Tab stop,
  and Arrow keys, Home and End through `components.js` `radioKeys()`. Calendar/Agenda stays a
  pressed group.
- **Resources' List/Map was never made a radiogroup.** Batch 4's accessibility paragraph names it;
  it is still a pressed pair, and that is not yet ruled on.
- **`#/events/past/month` and `#/events/signup/month` were dropped** and `#/events/signup` and
  `#/events/hidden` added, because the month grid reads the layers and never the chip.
- **Focus.** Previous Events focuses the Past Events chip. After a keyboard press the restored
  control is scrolled clear of the sticky header or the bottom edge; a pointer press leaves the
  scroll alone.
- **Batch 4's gate claim is out of date.** `gates/roundtrip.mjs` names `aria-pressed` for this
  page's filter and layer chips as well as Training's; no gate asserts it on `[data-ev-view]` or
  `[data-lview]`.

## The one thing that changes a classification

**The three intro sentences being cut all carry live database overrides.** Read from
`_dbclean/overrides-live.json` (`text`, 114 entries, snapshot version 2):

| key | live value |
|---|---|
| `events:intro` | `Find upcoming events, how to help, and where to sign up!&nbsp;` |
| `module:people:note` | `Your Badger Supports Team!` |
| `module:links:note` | `<a href="https://links.badgersupports.org" target="_blank" rel="noopener">Find all links at links.badgersupports.org</a>` |

Two consequences.

1. **Cutting a key orphans its override.** The row stays in the kv `text` map forever, listed by
   the edit index, editable, and rendered by nothing. So each cut is a **Migration**: the key
   comes out of the renderer *and* out of the kv map, in the same batch, with the removal
   written down.
2. **The Links URL lives in the override, not in the source.** `links.json`'s `note` is the
   default; what members actually see is that anchor. The new `links:directoryLink` key must be
   seeded from the **live override**, not from `links.json`, or a director's edited URL is
   silently replaced by a source default.

The snapshot is dated 28 August. **Re-dump the live kv before Batch 4 and diff it against the
snapshot** — the shipped file is not the fact, the override is. Read it with a key Nicholas gives for
that task (RUNBOOK-backend, *Live reads*).

---

## Batch 1 — glass coverage, the dialog that already claimed it, and the gate that could not see it

| Field | |
|---|---|
| **Route** | none. A stylesheet and a gate. Every route inherits. |
| **Approved preview component** | `<style id="pv-proposed">` block 1, and the five swatches in panel 3 |
| **Existing production component** | the glass block, `repo/assets/css/components.css:3225-3293` |
| **Class** | **Direct** for the seven names; **Direct** for the specificity fix; **Refactor** for the gate |
| **Current state source** | n/a — no runtime state |
| **Destination state model** | n/a |

**Files.**
`repo/assets/css/components.css` — add `dialog.dlg.psg-dlg[open]`, `.dp-wdlg[open]`, `.crop-box`,
`.adm-search-results`, `.spot-box` to the ONE selector list at `:3287`, and extend the prose list
at `:3250-3260` and the exemption paragraph at `:3268-3276` in the same edit.
`repo/assets/css/base.css` — the same five names into all three preference lists, `:384`, `:396`,
`:435`. A partial override is worse than none; `base.css:378-381` says so.
`gates/glass.mjs` — `SURFACES` at `:351` grows from nine to fourteen, and G8's probe at `:364-376`
stops building a bare-class element.
`gates/cal_glass.mjs` — its G4 anchor string occurs zero times in `components.css` today, so the
calibration can score at most 4/5. Fix the anchor in this batch or the gate's own check is blind.

**Acceptance.**
1. `dialog.dlg.psg-dlg[open]` renders a background with an alpha, not `rgb(255,255,255)`.
2. All fourteen surfaces render translucent, asserted by population — fourteen checked, not "no
   failures found".
3. `.card` and `.tile` still render fully opaque with no backdrop-filter.
4. The three preference blocks each name all fourteen.
5. Text inside each newly-glassed surface measures at least 4.5:1 against the ground rendered
   behind it, sampled as the median so a minority of pixels cannot drag it.

**Testing evidence.** `node gates/glass.mjs` stdout, read not exited-on. `node gates/cal_glass.mjs`
scoring 5/5. A rendered probe of the real `dialog.psg-dlg` opened from `#/area/wellness`, not a
synthetic element — that is the whole lesson of this batch.

**Accessibility.** Reduced transparency, increased contrast and forced colours each get the five
names. Forced colours needs the border, because a translucent panel with no author background is
an invisible rectangle of Canvas over Canvas.

**Deployment risk.** **The highest in this plan.** It is the one change that alters what the site
looks like at rest on every screen, and `gates/glass.mjs`'s own header names it as able to break
the live site. **Rollback:** revert the commit. The change is purely additive to one selector list
and three preference lists; nothing else reads them.

**Untouched.** `--glass-pop` and `--glass-blur` keep their values. `.spot-ov`, the six `::backdrop`
rules, all four `.toast` implementations, `.sg-lb` and the editor's own `.el-*` furniture are
exempt and stay exempt — the editor by Nicholas's ruling of 13 September, the rest by the
exemptions already written at `components.css:3268-3276`.

**Documented exemptions to correct while here, without changing behaviour.** The exemption names
`.spot-ov`, the overlay root, which is already `background:none`; the panel a person reads is
`.spot-box` and it is named nowhere. And "the four `::backdrop` scrims" is six rules across seven
selectors.

---

## Batch 2 — the dim behind the open filter popup

| Field | |
|---|---|
| **Route** | `#/resources`, `#/resources/:rest*` |
| **Approved preview component** | `<style id="pv-proposed">` block 2, and panel 3's stage |
| **Existing production component** | `.rf-pop-host` / `.rf-pop`, `repo/assets/js/app.js:26078` and `:26175`; `intranet.css:7032`, `:7038` |
| **Class** | **Adapter** — one new element, one class, one new token |
| **Current state source** | `FIND.panel`, a boolean, `app.js:26045`; toggled by `findPanelSet()`, `app.js:25897-25903` |
| **Destination state model** | unchanged. The scrim's class follows `FIND.panel`; it stores nothing. |

**Files.** `repo/assets/css/tokens.css` (one new `--rf-dim`, section 13),
`repo/assets/css/intranet.css` (the `.rf-scrim` rule beside `.rf-pop`),
`repo/assets/js/app.js` (`:26175` emits the element inside `.rf-pop-host`; `findPanelSet()`
toggles `is-on`).

**Acceptance.**
1. The scrim is a **child of `.rf-pop-host`**. Outside it the host's `z-index:80` keeps the finder
   card bright while the band and the results dim — a page dimmed in two pieces reads as a fault.
2. `pointer-events:none`, always. The search box, the view switch and every result card stay
   clickable while the panel is open, because the list repaints on every tick — which is why the
   "Show N Resources" button was ruled off.
3. Opacity 0.24, his ruling of 13 September.
4. Escape and outside-click still close the panel and hand focus back to the button that opened it.

**Testing evidence.** A rendered pass at 320/390/768/1280 clicking a filter chip **through** the
scrim and reading the result count change. A screenshot pair, scrim on and off.

**Accessibility.** Hidden entirely under reduced transparency and under forced colours. No
transition under reduced motion. Nothing becomes unreachable, which the `pointer-events` rule is
the whole guarantee of.

**Deployment risk.** Low, one route. **Rollback:** delete the element and the rule; `FIND.panel` is
untouched either way.

**Untouched.** `findApply()`, `findPaint()`, `findResults()`, `visibleResources()`, `findWireDoc()`
and the Escape/outside-click pair.

---

## Batch 3 — the two continuity defects that need no new address

| Field | |
|---|---|
| **Routes** | `#/resources`, `#/resources/:rest*` · `#/module/links` |
| **Approved preview component** | the model in the preview's first `<script>` — merge, never rebuild from defaults |
| **Existing production component** | `findViewSet()` `app.js:25908`; `renderLinks()`'s `paint()` / `filter()` `app.js:22612-22661` |
| **Class** | **Direct**, both. The correct pattern already exists twice in this codebase. |

**Current state source → destination.**

| Value | Now | After |
|---|---|---|
| Resources search `FIND.q` | address `/s/<q>`, but `findViewSet` is handed a stale `parts` at `app.js:26267` and none at all at `:25642` | `findViewSet` derives `parts` from the **live** `location.hash`, which `findHash()` + `replaceState` already keep current. Both call sites drop their second argument. |
| Resources category `FIND.need`, filters `FIND.f` | same defect | same fix, same line |
| Links query | nowhere. `filter()` writes classes and inline styles onto nodes `paint()` destroys. | a closure variable in `renderLinks`, read back before every repaint and re-applied after it — `readRows()` in `adminLinks` (`app.js:35787`) and `adminResources` (`:37175`) is the pattern |
| Links expanded other-team panel | DOM only, collapsed by the same repaint | the same closure variable |

**Files.** `repo/assets/js/app.js` only — `:25642`, `:25908-25916`, `:26267`, `:22358-22378`,
`:22612-22661`.

**Acceptance.**
1. Type in Resources search, press Map: the box, the count and the address all still say the same
   thing. Reload: still the same thing. One URL, one page.
2. Pick a category, press Map, press Close Map: the chip is still pressed.
3. Tick filters (which use `replaceState` and no render), then press Map: the filters survive.
4. Type in Links, press List, press Board: the query and the filtering survive both ways.
5. `autoStamp()` and `rescanEditor()` still run after every Links repaint, or the edit layer stops
   seeing the page.

**Testing evidence.** The four reproductions above, re-run in a rendered build, before and after,
with the counts printed. `npm run check` stdout.

**Accessibility.** Restoring the query must not steal focus back into the field mid-repaint;
restore the value, leave focus where the person put it.

**Deployment risk.** Low. Both are one-function changes on member-facing pages. **Rollback:** revert;
neither touches stored data or an address.

**Untouched.** `savePref` / `PREFS` and their two keys `finderView` and `links:view` — the Board/List
and List/Map choices are *stated preferences* and stay stored. Nothing observed is recorded;
CLAUDE.md rule 5 is unaffected. `safeCardHref()` stays the only writer of a Links href.

---

## Batch 4 — one header, joined to its controls, on Links, Events and People

| Field | |
|---|---|
| **Routes** | `#/module/links` · `#/module/people` · `#/events*` · `#/resources` (reference, unchanged) |
| **Approved preview component** | the four blocks inside `<template id="pv-port">` — transcribe them, do not retype from this plan |
| **Existing production component** | `pageHead()` `app.js:20605`; `renderLinks()` `:22613`; `renderDirectory()` `:22744`; the hand-built band at `pages/events.js:3623` |
| **Class** | **Refactor** for Events adopting `pageHead()`; **Adapter** for the three control cards; **Migration** for the three cut keys |

**Current state source → destination.** No runtime state moves. What moves is markup:

| Page | Now | After |
|---|---|---|
| Events | hand-built band; `<p data-edit="events:intro">`; `.ev-toolbar` loose, carrying Add Event and its own bottom rule | `pageHead()` with Add Event in the actions slot; intro cut; `.ev-toolbar` inside `section.card` |
| Links | band; `<p class="lk-hint">`; `.lk-top` loose inside `.lk` | band with the directory link as `.page-head-meta` beside the pencil; hint cut; search and Board/List inside `section.card` |
| People | band; `<p class="muted">`; `.search-row` loose | band; note cut; search inside `section.card` |
| Resources | already joined | unchanged. It is the reference. |

**Files.** `repo/assets/js/app.js` (`:22613-22622`, `:22358-22378`, `:22601-22610`, `:22744-22750`),
`repo/assets/js/pages/events.js` (`:3623-3628`, `:620-672`),
`repo/assets/css/intranet.css` (three rules: `.page-head.is-band + .card{padding:var(--s4)}`,
`.page-ctl`, `.page-ctl-main`/`-side`), `repo/assets/css/components.css` (`.ev-toolbar` at
`:1988-1999` loses its margin and bottom rule when inside `.page-ctl`),
`repo/modules/links.json` (`note` and `noteRef` retire), and the kv `text` map.

**Three new copy keys, and only three:** `events:view:list`, `events:view:month` (the List/Month
segment has no key today — the words are hard-coded at `pages/events.js:629-631`), and
`links:directoryLink`, seeded from the **live** `module:links:note` override.
`repo/assets/js/copy-index.js` is generated by `repo/scripts/fold_preview.py` — regenerate, never
hand-edit.

**Acceptance.**
1. On all four pages the band reports `border-radius: 10px 10px 0 0`, `border-bottom-width: 0px`
   and a gap of exactly `0px` to its next sibling, at 320, 390, 768 and 1280.
2. No horizontal overflow at any of those widths, and nothing clips or overlaps.
3. The control card is `--s4` on every page, so the four match by construction and not by two
   numbers that happen to agree. Measured in the preview: 88 / 88 / 82 / 102 px, the differences
   being the controls' own heights.
4. Every existing `data-edit` key on these headers survives with the same name and the count
   matches; three keys are removed and three added, and that is the whole delta.
5. The three removed keys are gone from the kv `text` map as well as from the renderers.
6. The Links pencil is still super-admin only and still absent for a member.
7. The result list, the board, the directory and the calendar all stay **outside** the header card.

**Testing evidence.** A 390 and a 1280 diff of each shipped page against the preview. The
`data-edit` count before and after. A kv dump before and after showing exactly three rows removed
and the new key's value equal to the URL that was live. Edit mode entered on each of the three
pages: what should light up lights up and nothing is occluded.

**Accessibility.** `.page-head-title` keeps its 44px floor. The `sr-only` labels on all three
searches survive. The People placeholder is a bare literal today (`app.js:22749`) and gains its
first copy key. The List/Month, Board/List and List/Map controls move from
`role="group"` + `aria-pressed` to `role="radiogroup"` + `role="radio"` + `aria-checked`, which is
the ARIA pattern for a mutually exclusive presentation choice. **Checked: no gate asserts
`aria-pressed` on any of these — `gates/roundtrip.mjs` is the only gate that names the attribute
and its two uses are on Training's `.item-check[data-reqkey]`.**

**Deployment risk.** Medium: three member-facing pages change shape, and the kv edit is not
revertible by `git revert`. **Rollback:** the markup and CSS revert with the commit; the three kv
rows must be restored from the pre-batch dump, which is why the dump is an acceptance item and not
a suggestion.

**Untouched.** `moduleBack()` and the crumb, which stays above the band. `autoStamp()` /
`autoKey()` / `rescanEditor()`. `linkCls()` and the per-tile ownership hues. `GROUPS`, `paint()`
and `bareFragmentJumps()` on People. The `.rf-bar` on Resources, entirely.

**One stale rule to correct while here:** `intranet.css:6038` still names `.seg` for the Links view
switch, which became `.ev-seg` on 20 August. It has matched nothing since.

---

## Batch 5 — Events: scope and view become two dimensions, and Month gets an address

| Field | |
|---|---|
| **Routes** | `#/events`, `#/events/past`, `#/events/weekly` (unchanged) plus `#/events/month`, `#/events/past/month`, `#/events/weekly/month`, `#/events/both/month` |
| **Approved preview component** | the first `<script>` in the preview: `parse`, `write`, `layers`, `merge` |
| **Existing production component** | `page()` `pages/events.js:3665-3682`, `PENDING` + `leaveWeekly()` `:613-618`, `toolbar()` `:620-672`, the layer chips `:1189-1193`, `routeTable()` `app.js:12473-12498` |
| **Class** | **Refactor** |

**Current state source → destination.**

| Dimension | Now | After |
|---|---|---|
| scope | `S.chip`, reset to a literal on every arrival (`:3674`), with a one-use `PENDING` putting one field back | a path segment; merged, never rebuilt from defaults |
| view | `S.view`, reset to `"list"` on every arrival (`:3675`), **in no address at all** | a path segment |
| Month layers | `S.layers = {events:true, weekly:false}` (`:75`), a separate object that never speaks to `S.chip` | derived from scope. One fact, one place. |
| Month sub-view `S.mview` | never reset, so it leaks across navigations, and is in no address | out of scope for this batch; **named as a known leak, not fixed here** |
| date anchor, scroll, focus | rebuilt | preserved across a view change |

**The defect, stated correctly.** Pressing Month from the Weekly Meetings list does **not**
deselect anything. The Month layer defaults off and is preserved independently — set it on, leave,
come back, and it is still on. The two states simply never communicate. The fix is the same either
way; the sentence matters for whoever greps this later.

**Files.** `repo/assets/js/pages/events.js` (`:71-76`, `:613-618`, `:620-672`, `:1185-1193`,
`:3665-3695`), `repo/assets/js/app.js` (`routeTable()` `:12478-12491`), `gates/routes.json` (four
addresses into `routes`), and whatever `gates/route_manifest.mjs` needs to keep RM1–RM4 true.

**Acceptance — Nicholas's seven, verbatim, plus the four layer cases.**
1. Weekly Meetings in List → Month gives Month with Weekly Meetings still active.
2. It never silently becomes the ordinary Events month.
3. Weekly Meetings stays active until explicitly turned off.
4. Back to List returns to the Weekly Meetings list unless the scope was explicitly changed.
5. Back, Forward, reload and a copied URL all reconstruct the same combined state. **Today Forward
   is lossy on one address: `#/events` renders List whatever you did before, because the view mode
   is in no address. That is what the new segment fixes.**
6. The date anchor, focus and scroll survive a transition that stays in the same context.
7. Focus stays on the button pressed. Today it lands on `<main>`.
8. Weekly only · Events only · both · Weekly explicitly off — all four defined, all four addressable.
9. Both layers on, then List: the Events list, Weekly chip unpressed. His ruling, 13 September;
   it leaves the 18 August "Weekly Meetings is a destination, not a filter" ruling untouched.

**Testing evidence.** A rendered walk of the nine, printing the address and every chip's state at
each step. `node gates/route_manifest.mjs` and `node gates/render.mjs` stdout, with the four new
addresses walked at every width in `routes.json`. A targeted continuity regression added for
Weekly List↔Month, Month Calendar↔Agenda, Resources search/filter↔List/Map and Links
search↔Board/List — **extending an existing gate, not adding a fifth one.**

**Accessibility.** The List/Month pair becomes a real radiogroup (see Batch 4). Focus preserved on
the activating control. No View Transition API anywhere: optional enhancement only, and it must
never own state.

**Deployment risk.** Medium-high, and the only batch that changes addresses. A route the manifest
does not know about is a route no gate walks. **Rollback:** revert the commit; the three existing
addresses are unchanged throughout, so a member holding an old bookmark is never affected. The four
new ones simply stop resolving, which the `:id` fallback already handles by showing "Event Not
Found" rather than a blank page.

**Untouched.** `reload()`, `visible()`, `openWizard()`, `openDetails()`, `markEventsSeen()`, the
`.ics` chain on the bridge (`addToCalendar`), `toggleNope()` / `isNope()`, the five admin panes
dispatched through `BSI.pages.events.admin`, and `#/events/:id`.

---

## Order, and why

Risk ascending: **1 → 2 → 3 → 4 → 5.** Batch 5 is the only one that changes addresses, so it goes
last, after four batches of practice with the gates that walk them. Batch 1 is first despite being
the highest-risk single change because it is also the most isolated — one selector list, one gate,
and a revert that restores the site exactly.

Every batch leaves the site working on its own and ships at least one thing a member can see.

## What is not in this plan, and is therefore unbuilt

- `S.mview` (Month's Calendar/Agenda) leaks across navigations and is in no address. Named, not fixed.
- Scroll restoration on data-gated legacy pages may fire before the content that gives the page its
  height exists. **Unverified — needs a browser check**, and it is not this plan's work.
- The live *rendered* page on `home.badgersupports.org` was never opened; the deployed **stylesheet**
  was fetched and confirmed. A signed-in rendered check is still owed before Batch 1 ships.
- Hash query parameters stay unsupported. The parser exists (`router.js:156-176`) and nothing
  consumes it; adding `?q=` means fixing three unstripped parse sites (`app.js:13782`, `:13033`,
  `:14081`). This plan extends the existing path-segment grammar instead.

## Publishing

Nicholas runs the push, in person. Every batch here touches `repo/`, which is a paid build. Before
each one: `git show --stat HEAD` and say which paths trigger it.
