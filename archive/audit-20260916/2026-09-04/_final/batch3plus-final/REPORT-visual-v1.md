# Lane V1 — every icon that drops to its own line, and the space around a trailing icon

**Base commit `b40be0f`** (integration tip 1b527e4, 54 commits on 4b25af8). Branch `lane-v1`,
tree `/home/claude/v1`. Three commits on top of it:

| | |
|---|---|
| `f52c554` | An icon in a sentence, a link or a list now sits on the same line as its words instead of dropping to a line of its own. |
| `daffd2b` | There is now a space between an icon and the words beside it, on the correct side: after a leading icon, before a trailing one. |
| `8d62451` | The shield beside the demo notice on the People page now sits on the same line as the sentence it belongs to, instead of above it. |

All three change one file, `repo/assets/css/intranet.css`. No markup, no string, no copy key, no
width, no container, no gutter.

---

## The two counts

Measured by `out/v1/probe_icons.mjs`: the folded preview, signed in as the demo super
(`robinalva@wisc.edu`) AND as the demo member (`volunteer@wisc.edu`), every one of the 66
addresses in `gates/routes.json`, at 1280 and at 390 — 14,622 icon sightings per walk, 9,207 of
them visible. Every `.ic` and every bare `<svg>` is measured, so an icon that does not carry the
class cannot hide from it.

**An icon is "on its own line" when its box overlaps no line of the text run beside it** — the
rects of the nearest text before it and the nearest text after it, inside its own line-box
container, taken with a `Range` on the rendered page. Not a computed `display`, not a reading of
the CSS.

```
  icons on their own line          BEFORE  45 distinct (122 sightings)
                                    AFTER  37 distinct  (90 sightings)

  of those, in normal flow         BEFORE   7
  (the ones a display rule governs) AFTER   0

  icons flush against their words  BEFORE  88 distinct (218 sightings)
  (0 to 2px between them)           AFTER   0
```

The eight that moved, named:

```
  #/module/links                p.lk-hint > a > .ic          #i-ext      (Nicholas's screenshot)
  #/module/compliance/payroll   div.cites > ul > li > a > .ic #i-ext
  #/area/engagement             a.dp-mod > b > .ic           #i-ext
  #/area/programs               a.dp-mod > b > .ic           #i-ext   x4
  #/module/people               p.campus-only > .ic          #i-shield
```

The same walk at the two widths the stylesheet actually breaks at, 768 and 1024
(`out/v1/icons-after-mid.json`): 37 on their own line, **0 in normal flow, 0 flush**. Nothing
about the fix depends on the two widths it was tuned at.

## Before and after, by screen

Only the addresses where any of the three counts is non-zero are listed; the totals are over all 66.

| address | on its own line, before | after | of those, in normal flow, before | after | flush against its words, before | after |
|---|---:|---:|---:|---:|---:|---:|
| `#/` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/account` | 0 | 0 | 0 | 0 | 4 | 0 |
| `#/admin` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/addperson` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/announce` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/backup` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/contacts` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/editlog` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/eventroles` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/events` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/eventsfile` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/eventtypes` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/eventweekly` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/import` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/links` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/notice` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/people` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/person/blairholl@wisc.edu` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/resources` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/section/content` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/section/events` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/section/people` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/section/system` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/section/training` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/signin` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/tidy` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/training` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/trainingpages` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/trainingrecords` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/admin/yearsetup` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/announcements` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/area/business` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/area/engagement` | 1 | 0 | 1 | 0 | 1 | 0 |
| `#/area/executive` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/area/programs` | 4 | 0 | 4 | 0 | 1 | 0 |
| `#/area/spill` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/area/wellness` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/events` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/events/evseed1` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/events/past` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/events/weekly` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/home` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/module/ai-policy` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/module/changelog` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/module/compliance` | 0 | 0 | 0 | 0 | 2 | 0 |
| `#/module/compliance/communications` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/module/compliance/payroll` | 1 | 0 | 1 | 0 | 2 | 0 |
| `#/module/design-system` | 4 | 4 | 0 | 0 | 10 | 0 |
| `#/module/help` | 0 | 0 | 0 | 0 | 3 | 0 |
| `#/module/initiatives` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/module/jobaids` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/module/legal` | 0 | 0 | 0 | 0 | 4 | 0 |
| `#/module/legal/a11y` | 0 | 0 | 0 | 0 | 4 | 0 |
| `#/module/links` | 1 | 0 | 1 | 0 | 1 | 0 |
| `#/module/people` | 1 | 0 | 0 | 0 | 1 | 0 |
| `#/module/report` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/module/shoutouts` | 1 | 1 | 0 | 0 | 1 | 0 |
| `#/module/skills-guide` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/module/spill-ai-policy` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/module/style-guide` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/module/training` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/notice` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/person/robinalva@wisc.edu` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/resources` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/resources/c/mental_emotional_health` | 0 | 0 | 0 | 0 | 1 | 0 |
| `#/resources/s/food` | 0 | 0 | 0 | 0 | 1 | 0 |
| **all 66 addresses** | **45** | **37** | **7** | **0** | **88** | **0** |

---

## Item by item

### 1 · Measure the whole site first

**Reproduced.** `out/v1/probe_icons.mjs`. Two sign-ins, 66 addresses, two widths, both the `.ic`
class and every bare `<svg>`. For each icon it records the address, a short CSS path, the
computed `display`, the computed left and right margin, its own box and its parent's box, which
side of the text it is on (`lead` / `trail` / `mid` / `alone`), the pixel gap to that text, and
whether it shares a line with it. Raw JSON: `out/v1/icons-before.json`, `icons-disp.json`,
`icons-after.json`, `icons-after-mid.json`, `icons-mutate-display.json`.

**The count before anything changed: 45 icons on a line of their own, 7 of them in normal flow.**
That number is in the first commit message, as the brief asked.

**Two things the measure had to learn, both by being wrong first.** (a) A flex or grid ITEM is
blockified whatever `display` says, so an icon stacked by its container is not the defect and
never was; the probe records the parent's display and reports the two populations separately.
(b) Comparing the icon only against the LINE of text nearest it reported four rows as dropped
where nothing had dropped — a top-aligned icon beside a three-line label overlaps the label's
first line and not its last. The measure now takes every line of the neighbouring runs. Both
corrections were made BEFORE the fix was committed, and the before/after walks in this report
were both re-run under the corrected measure.

### 2 · Fix the display defect at the root

**Reproduced.** `base.css:110` — `img, svg, video, canvas { display: block }`. `.ic` set width,
height, `flex`, `vertical-align` and `margin` and never set `display`. A previous session had
fixed four selectors (`h1 .ic, h2 .ic, h3 .ic, summary > .ic`); everywhere else the icon was a
block and took a line of its own.

**Fixed** by moving `display:inline-block` onto `.ic` itself (`intranet.css`, inside the
CRITICAL-SHELL block so it is inlined in the head and no icon is ever painted as a block first).
The heading rule keeps only its `vertical-align` tweak.

**What it could have broken, checked before it was taken.** A flex item — blockified regardless,
no change, and the walk confirms every `.btn`, `.chip` and nav-link icon still computes `block`.
An icon relying on `display:block` for centring — the three rules that say so
(`.bm > .bm-ic .ic`, `.site-nav-list .site-nav-link > .ic`, `.step .qed-mini .ic`) are all more
specific and still win. Sprite `<use>` sizing — the icon's own box is 20x20 before and after in
every one of the 9,207 visible sightings.

**Proof, by rendering.** Identical element count (14,622 sightings in both walks, none gained or
lost). Page heights: 12 of 264 (address x width x account) changed, and all 12 are the four
screens that had the defect, every one SHORTER — links -14px, compliance/payroll -13px,
area/engagement -18px, area/programs -73px. The other 252 are identical to the pixel. No icon
overlaps its text.

**Mutation.** Declaration removed, refolded, walked again: 45 and 7, with the seven icons
reddening under their own addresses. Restored: 38 and 0. (`out/v1/icons-mutate-display.json`.)

**Two side effects, both measured, both kept on purpose.** The eye inside `.pw-toggle` was a
block box pinned to the left of its own 44px tap target and is now centred in it — it moved 6px
right and 1px down. And two icon-only wrapper spans, `.adm-toolcard-go` and `.lk-tile-go`, grew
from 18px to 23px and from 16px to 23px tall, because an inline-level box in a block wrapper takes the wrapper's line
height; their arrows sit 3px and 4px lower inside a row whose own height did not change. No page
height moved for either. Both are named under "Decisions I made for you" with the way back.

### 3 · Fix the spacing so it is correct on both sides

**Reproduced, and the brief's premise corrected.** The brief says `.ic` sets `margin-right:7px`.
It does — and `components.css:1562` says `.ic{margin:0}` and loads afterwards, so it wins: **no
icon on this site carried a margin of its own.** A leading icon inside a row component was never
spaced by that margin; the row's `gap` did it. What had nothing at all was an icon in running
text (88 of them, flush at 0px) and an icon inside a row whose component had forgotten to declare
a gap.

**The mechanism the brief suggested does not work on this markup, and that is measured too.**
`app.js` emits `<h2><svg class=ic>Heading</h2>` and `<b>Label<svg class=ic></b>`. In BOTH the
icon is `:only-child`, because the words beside it are a bare text node and a selector cannot see
a text node. `:first-child`, `:last-child` and `:only-child` therefore cannot tell a leading icon
from a trailing one, nor either from an icon-only button — a rule written on them would have put
a margin on the pencil inside `.btn-pencil` and none on the mark that needed one. CSS also cannot
ask what a parent's `display` computes to, so a blanket `.ic` margin lands on top of every row
component's `gap`.

**Fixed** by declaring the space where the walk shows the site actually puts each kind:

```css
h1 .ic,h2 .ic,h3 .ic{margin-inline-end:8px}                     /* a heading's icon leads */
:where(b,strong,em,i,small,cite,code)>.ic:last-child{margin-inline-start:4px}   /* a mark trails */
.edit-fab{gap:var(--s1)}   .cites-h{gap:6px}                    /* two rows that owned it and had not said so */
#ann-home>h2>.ic,#home-events>h2>.ic,.report-strip h2>.ic{margin-inline-end:0}  /* three rows that had */
```

8px is the gap `#ann-home` and `#home-events` already declared; 4px is the value
`.cites li a .ic`, `.sticky li a .ic` and `.lk .lk-hint a .ic` had each been carrying separately.
Nothing after a trailing icon, which needs no declaration because `components.css`'s `.ic
{margin:0}` already is that.

**Four exclusions, each made by measurement, not by taste.**
`<summary>` — both folding summaries on the site (`.acct-work`, `.rs-oursfold`) are flex rows with
a gap of their own, so the margin is on the headings alone.
A bare `<a>` — it was in the trailing rule until the walk showed `.init-links a` is
`display:inline-flex;gap:5px` and carries no class, so the mark on `#/module/initiatives` was
spaced twice, 5px to 9px. It is out, and the two anchors that do hold a trailing mark in running
text already carry their own 4px rule.
The three flex headings keep their row's 8px and take no margin.
`.adm-cards .adm-main h2 > svg.ic` keeps the 6px a previous session gave it.

**Proof, by rendering.** 88 icons flush against their words before, 93 after the display fix
alone (the five marks that had been dropping landed on the line with nothing between them),
**0 after this commit**. Every reading left under 3px is NEGATIVE — an icon measured against text
in a different column of a grid or a table row, which is the measure's artefact and not a gap.
Page heights: 0 of 264 changed. The only boxes that moved are the three this is about: the Edit
button 88px -> 94px wide, 82 heading icons +8px on the right, 20 trailing marks +4px on the left.

**Icon-only controls, proved not to have moved.** `.btn-pencil`, `.rf-arrow`, `.lk-pencil`,
`.popup-x`, `.pw-toggle`, `.btn-icon`, `.ap-chev` and every `aria-hidden` icon-only button appear
NOWHERE in the geometry diff for this commit — not one of them changed box, position or margin.
(`.pw-toggle` moved under item 2 above, not this one.)

**Mutation.** The four declarations removed, refolded, walked again: 93 icons flush against their
words, and the headings, the Edit button and the five external-link marks all reddened.
Restored: 0.

### 4 · Sweep the call sites for what CSS cannot fix

**Two classes swept. One fixed, one deliberately left, and the reason for leaving it is a
rendering, not an opinion.**

**Fixed in CSS, not markup: `.campus-only`.** The demo notice on `#/module/people` put its shield
on a line of its own with the sentence starting underneath, at every width. The cause is not
`display` — it is `flex-wrap:wrap`. A flex line breaks on the items' hypothetical sizes BEFORE
any item is allowed to shrink, so a one-sentence notice is always wider than the row and the row
always wrapped. The span already carries `min-width:0`; with no wrapping it shrinks and wraps its
own text beside the icon. The three notices built to the same pattern — `.report-urgent`,
`.restrict`, `.mod-head-out` — declare no `flex-wrap`; this one was the outlier. Measured
(`out/v1/look2.mjs`): 1280 icon 362-380 against a first line at 386-404, now both at 362-380 and
the notice 24px shorter; 390 icon 388-406 against 412-430, now both at 388-406. Mutation: put
`flex-wrap:wrap` back and both widths report different lines again.

**Left, with the measurement: the four `icon("i-check") + " " + text` call sites**
(`app.js:32088`, `32125`, `32130`, `36756` — the Import, Tidy and Notice results panes). These
are the only places on the site where whitespace separates an icon from its words, so they are
the only candidates for "split by a line break". The obvious grouping, `&nbsp;`, was tried and
REJECTED BY RENDERING (`out/v1/look3.mjs`, the real markup injected into the real document so the
real rules apply): an inline-block icon offers a soft-wrap opportunity at its own boundary, so a
no-break space does not keep it with the first word. At a 96px container both spellings keep the
mark and "Changes" on one line; at 80px BOTH put the mark alone, `&nbsp;` included. The only
thing that would work is a `white-space:nowrap` wrapper around the mark and the first word, and
nothing on the site is near 80px — the narrowest these panes reach is about 350px at a 390px
viewport. Changing four strings to buy nothing, at the cost of a grouping element inside a
`data-edit` region, is not worth it. Listed rather than done.

**No icon on the site is split from its words at any width the site claims to support.** 1280 and
390 (`icons-after.json`) and 768 and 1024 (`icons-after-mid.json`): 0 in normal flow at all four.

**Icons whose text is in a separate element, so no CSS rule can pair them:** all 37 that remain.
They are listed under "Found, not fixed" — 36 are the design's own stacks and 1 is the measure's
own artefact.

### 5 · Keys and counts

No string was touched — all three commits are CSS — so every `edt()` key is unchanged by
construction. Run against the base tree and against `HEAD` with `BSI_ROOT`:

```
  gates/coverage.mjs       base b40be0f  268 P1        HEAD  268 P1     unchanged
  gates/placeholders.mjs   base b40be0f    2 P1        HEAD    2 P1     unchanged
```

---

## unverified

- **Every measurement in this report is of the folded preview, not the published site.** The fold
  concatenates the same sheets in the same order `repo/index.html` loads them and
  `ops/build_public.mjs` lifts the same CRITICAL-SHELL block, so the cascade is the same one — but
  nothing here was rendered from `public/` or from a deployed URL.
- **Chromium only.** `display:inline-block` on an inline `<svg>`, `margin-inline-start/end` and
  the flex-line rule are all long-settled CSS, but no other engine was run.
- **Two `<summary>` icons are reasoned about, not rendered on their own line.** `.acct-work` and
  `.rs-oursfold` are both closed in every route the walk visits, so the summary rows were measured
  in their closed state (the probe was corrected to treat a summary inside a closed `<details>` as
  visible, which it is). Their icons are flex items with a container gap and take no margin from
  this lane's rules; nothing opened them to look.
- **The four `ok-line` results panes were never driven.** They appear only after an import, a tidy
  or a notice apply, which no hash reaches. Their icons are covered by the `display:inline-block`
  rule like every other, and the line-break question was answered by injecting the same markup
  into the same document — but the real panes were not produced by a real action.
- **`#/resources` carries a second `.campus-only` notice that the walk never saw** — it is behind a
  filter state, and `out/v1/look2.mjs` reports it as not on the screen at either width. It gets the
  same rule and was not looked at.
- **`MAP.md` was already stale in the base commit** — it measures 1016 tracked files against the
  448 that are actually here, so this tree has never matched it. `python3 tools/make_map.py` was
  run locally to let the check pass and the result is deliberately NOT committed, per the brief.
  Nothing in this lane caused it and nothing in this lane fixes it.
- **`node ops/check.mjs` had to be given `PORT=8901`.** The V2 lane's `ops/dev.mjs --seed` holds
  8899 in this container, and the check's backend suites bind that port by default. `PORT` is the
  file's own documented override (`ops/check.mjs:40`), the database is in memory and per process,
  and the run is otherwise the default one.

## Decisions I made for you, and how to reverse each

1. **The space beside an icon is declared per context, not once on `.ic`.** The alternative — one
   `.ic` margin plus a list of every flex and grid container that must cancel it — would put the
   same fact in forty places and break the moment somebody adds the forty-first row. *To reverse:*
   delete the two margin rules in the critical shell and put `margin-inline-end` back on `.ic`
   itself; then every row component needs `> .ic{margin:0}`.
2. **8px after a heading icon, 4px before a trailing mark.** Both are values already on the site,
   not new ones. *To reverse:* the two numbers are in `h1 .ic,h2 .ic,h3 .ic` and in the
   `:where(b,strong,…)` rule, four lines apart in the critical shell.
3. **A bare `<a>` is not in the trailing-mark rule.** It was, and the walk showed it double-spaced
   `#/module/initiatives`. *To reverse:* add `a:not([class])` back to the `:where(...)` list — and
   give `.init-links a > .ic` a `margin-inline-start:0` in the same edit, or the mark there goes
   to 9px again.
4. **`.edit-fab` and `.cites-h` got a `gap` rather than their icons getting a margin.** That is
   this stylesheet's own settled ruling (`intranet.css`, the note above `#ann-home > h2`): the row
   owns the gap, and two ways to set one gap is the duplicated-fact defect. *To reverse:* remove
   the two `gap` declarations; both rows go back to 0px between mark and label.
5. **The password eye is now centred in its own button.** It was a block box pinned to the left of
   a 44px target and is now on that button's centred text line — 6px right, 1px down. This is a
   consequence of `.ic` being inline-level, not a separate change, and it is an improvement, so it
   was kept. *To reverse without giving up the fix:* `.pw-toggle .ic{display:block}`.
6. **Two icon-only wrapper spans grew by their line height.** `.adm-toolcard-go` 18px -> 23px and
   `.lk-tile-go` 16px -> 23px, with the arrow 3px and 4px lower inside a row whose height did not
   change. `.ic:only-child{display:block}` would undo it and CANNOT be used: on this markup an icon
   with a bare text node beside it is `:only-child` too, so that rule would re-break the marks on
   Programs, Engagement and Payroll. *To reverse for these two alone:*
   `.adm-toolcard-go > .ic,.lk-tile-go > .ic{display:block}`.
7. **`.campus-only` lost `flex-wrap:wrap`.** At a viewport narrow enough that the icon plus the
   first word do not fit, the sentence can no longer drop to a second flex line — it wraps inside
   itself instead, which is what the three sibling notices do. *To reverse:* put `flex-wrap:wrap`
   back in `.campus-only`.
8. **The `&nbsp;` grouping at the four `ok-line` call sites was not made.** See item 4 above; the
   rendering says it would not have worked. *To reverse:* wrap the mark and the first word in a
   `white-space:nowrap` span at `app.js:32088`, `32125`, `32130` and `36756`.

## Found, not fixed

**The 37 icons still on a line of their own.** Every one is a flex or grid ITEM, which is
blockified by its container whatever `display` says, so no icon rule can move them.

| what it is | where | count |
|---|---|---:|
| the empty-state mark above its sentence — `div.empty > .ic`, a `display:grid` box that stacks mark over words on purpose | the Shoutouts slot on Home and on every admin address | 31 |
| the same empty-state mark, in the Design System's own specimen of it | `#/module/design-system` | 3 |
| the same, on the Shoutouts page | `#/module/shoutouts` | 1 |
| a tile's mark above its label — `span.tile-icon`, the Design System's specimen of the archetype tile | `#/module/design-system` | 1 |
| **not a defect: the measure's own artefact.** The mail mark at the end of a contact card. Measured live: the mark is 889-909 and the card's three lines are 863-890, 893-911 and 916-931, so it sits vertically centred beside the block and overlaps its middle line. It counts as "dropped" only because the nearest text node before it is the card's LAST line. | `#/module/report` | 1 |

Verified by direct rect inspection, not by assumption, for the last row (`out/v1/look.mjs`).

**Other things seen while measuring, and left alone because they are not this lane's:**

- `#btn-search`, `.adm-search`, `.lk-search`, `.ov-search` hold an absolutely positioned mark
  inside a search box. The gap beside those is a coordinate, not a margin, and the probe excludes
  them from the gap count for that reason.
- `.ros-mark` and `.adm-mark` report large negative gaps because the nearest text before them is
  in another column of a table row or another cell of a card. Nothing is wrong with them; the
  measure simply cannot express "beside" across a column boundary.
- `intranet.css` declares `.campus-only .ic` twice, at 771 and at 820, with different values.
  Only the second wins. Untouched — it is a duplicate-fact defect in someone else's block.
- `.ic` still carries `margin-right:7px` in `intranet.css` and it is dead: `components.css`'s
  `.ic{margin:0}` loads later and wins. It was left in place deliberately — removing a
  declaration that has no effect is a change with no observable result, and this lane's rule is
  that everything it does is visible in a rendering.

## The final check

`PORT=8901 node ops/check.mjs`, with `python3 tools/make_map.py` run locally and left
uncommitted. Full log: `out/v1/check4.log`.

```
  ok   the file against the database, for the three editable lists  — 115 passed, 0 failed

everything passed — this is worth a deploy
```

`gates/render.mjs` — every address paints, says nothing to the console and shows its primary
control — is `clean` inside that run, which is the second independent rendering of all 66
addresses in this lane.

---

## How to re-run any of this

```bash
cd /home/claude/v1
python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers PROBE_TAG=now node out/v1/probe_icons.mjs
node out/v1/diff_icons.mjs out/v1/icons-before.json out/v1/icons-now.json
```
