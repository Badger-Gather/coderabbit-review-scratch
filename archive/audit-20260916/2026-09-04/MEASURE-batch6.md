# MEASURE — RESP-002 re-measured, and the way into every wizard

**Tree:** `measure-batch6`  **Commit at start:** `ccb788c`
(verified with `git rev-parse --abbrev-ref HEAD && git rev-parse --short HEAD`)

Nothing outside `/home/claude/wm/out/batch6/` was changed. `repo/`, `netlify/`, `ops/` and
`gates/` are byte-identical to the commit. No defect below was fixed.

The preview was refolded before the walk and came back **byte-identical** to the file already on
disk (`md5 3f4f427255fd7c6dd0a9b1dc0bba0300`), so every number here was measured against a preview
that matches `repo/`.

---

## Method

Two scripts, both in this folder, both driving a real Chromium and both following
`gates/render.mjs`'s idioms rather than inventing a second way to open the site — the resolved
chromium path, the refold-every-run rule, its sign-in (`#/signin` → `#in-user` / `#in-pass` /
`#btn-signin`) and its `#spot-skip` walkthrough dismissal, its `guard()` wrapper so a timeout
becomes a named finding instead of a corpse, and **stdout is the result**.

* `out/batch6/measure.mjs` — Job 1. Walks every address in `gates/routes.json` (66), signed in as
  the demo **super** (`director@wisc.edu`) and as the demo **member** (`volunteer@wisc.edu` — not
  `demo@wisc.edu`, which carries `mustChange: true` and lands on a password screen), at every width
  in the same manifest (390 / 768 / 1024 / 1280). **528 screen measurements, 0 findings** — no
  address failed to navigate and nothing threw. Raw: `out/batch6/measure.preview.json`.
  **Run twice, in two separate browser sessions, and the two runs agree on all 528 measurements
  across every shared field** (`out/batch6/measure.preview.run1.json` is the first run, taken
  before the disclosures-open and tag-only columns were added; nodes, tab stops, rows and longest
  list are identical in both, 528 of 528).
* `out/batch6/wizards.mjs` — Job 2. Signs in as the super and then **clicks** its way to each
  wizard: Home → Admin → the section card → the tool card → the ✨. Raw: `out/batch6/wizards.json`,
  transcript `out/batch6/wizards.log.txt`.
* `out/batch6/detail.mjs`, `out/batch6/probe2.mjs`, `out/batch6/rank.mjs`, `out/batch6/table.mjs` —
  the follow-ups that say what each long list is made of, and the two reports below.

### What each number means

| number | definition |
|---|---|
| **nodes** | `#view.querySelectorAll('*').length` — every element under the view root, hidden ones included. This is the review's own metric, so its three quoted numbers and mine are like for like. |
| **tab stops** | Tab stops as the browser produces them: natively focusable or `tabindex >= 0`, not `disabled`, not inside `[inert]`, rendered (`checkVisibility` with opacity and CSS, plus a client rect), **one stop per named radio group**, and **a closed `<details>` hides its contents**. |
| **tab stops, disclosures open** | The same rule with the closed-`<details>` exclusion lifted — what a person meets once every fold on the screen is open. This column exists because it is the one that reconciles with the review: `#/admin/links` is 85 stops as it paints and **610** with its seventy-five rows opened, and the review's "567 focus stops" is of that second order, not the first. |
| **repeated rows** | An element counts once if it sits in a run of **3 or more siblings sharing a signature**. Two signatures are reported: **strict** = tag + the exact class list (honest about identical rows, under-counts a list whose rows carry a per-row state class — twelve contact rows came back as eight), **tag-only** = tag alone under the same parent (matches what a person sees scrolling, over-counts a parent holding several different repeated things). `<td>`/`<th>` and `<option>`/`<optgroup>` are excluded from both and tallied separately. |
| **longest list** | The largest single such run, tag-only, and the container that holds it. |

Rules the harness follows, and why they are stated: a check's result is its stdout; both scripts
print their findings and exit 0. Long runs went under `setsid nohup … > /tmp/<name>.log 2>&1 &` and
were polled. No count that can legitimately be zero was written as a bare `grep -c` inside `set -e`.

---

## Job 1 — RESP-002, re-measured

### The headline, against the numbers the brief quotes

| address | 3 Sep review | measured now | |
|---|---|---|---|
| `#/admin/links` | 2,325 nodes / 567 focus stops | **2,328 nodes**, **85** tab stops as it paints, **610** with every row opened | nodes unchanged; the review's focus-stop number is the disclosures-open kind, not the as-painted kind — as the page paints, a keyboard user meets 85 |
| `#/module/skills-guide` | 3,423 nodes | **3,426 nodes**, **14** tab stops | unchanged |
| `#/admin/people` | 1,104 nodes | **1,211 nodes**, **211** tab stops | **up 107** — this is the one roster-driven screen of the three, and the demo roster is 49 accounts |

### The five worst screens, derived

Ranked by **DOM nodes under the view root**, because that is the metric the review's three quoted
numbers are in:

1. `#/module/skills-guide` — **3,426** nodes, 14 tab stops, longest list 40
2. `#/admin/links` — **2,328** nodes, 85 / 610 tab stops, longest list 75
3. `#/admin/people` — **1,211** nodes, 211 tab stops, longest list 49
4. `#/admin/notice` — **1,008** nodes, 63 / 470 tab stops, longest list 47
5. `#/module/design-system` — **891** nodes, 10 tab stops, longest list 17

**Ranked by keyboard cost instead** (tab stops with every disclosure open) the order changes and
one member of the five changes with it: `#/admin/links` 610 · `#/admin/notice` 470 ·
`#/admin/people` 211 · `#/admin/contacts` **153** · `#/resources/c/mental_emotional_health` 88.
`#/module/design-system` (10 stops) drops out and `#/admin/contacts` (740 nodes) comes in. Both
orderings are printed in full by `node out/batch6/rank.mjs`.

**All three addresses the review named are still in the five, and the two that fill the other two
places — `#/admin/notice` and `#/module/design-system` — are screens the brief's quotation does not
mention.** The review said "five screens" but the brief quotes only three of them, so I cannot say
whether its other two were these; what I can say is that the five derived from measurement today
are the five listed above, and `#/resources`, the screen carrying by far the largest data set on the
site, is not among them because it is the one that pages.

### The DOM does not change with the viewport

Across 390 / 768 / 1024 / 1280 the four numbers are **identical for every address but one**
(`#/` renders one extra node at 390px). Nothing is dropped, deferred, virtualised or paged on a
phone: a member holding a 390px screen downloads and lays out the same 3,426 elements as a
director on a laptop. RESP-001 added the three narrow widths to the render gate; for the four
numbers RESP-002 is about, they make no difference at all, and that is the finding rather than a
null result.

### What each of the worst screens' row count actually depends on

**1 · `#/module/skills-guide` — 3,426 nodes, 40-item list. SHIPPED MODULE JSON.**
`repo/modules/skills-guide.json` carries `items: 40` and `modules: 7`; the real backend agrees —
`moduleContent` for `skills-guide` on a freshly seeded local database returns the same
`items: 40, modules: 7`, because the file is derived into `netlify/lib/builtin-modules.mjs` at
build time. `renderSkills()` (`repo/assets/js/app.js:20484`) hands the whole document to
`SkillsGuide.mount()` (`repo/assets/js/module-skills.js:948`), which builds **all 40 lesson panels
up front**: measured on the page, `#sgLessons > section` = 40 and `section.hide` = **40** — with the
overview screen showing, every one of them is in the document and none is on screen — alongside a
40-button `#sgNav`, 103 buttons in total, **73 `<img>`** and 450 `<svg>` elements. Only 14 things
are tabbable because nearly the whole page is `display:none`, so the cost is paid in parse, memory
and image fetches rather than in the Tab order. **Roster-independent: identical for forty
people or four hundred.** It changes only when somebody edits the skills guide.

**2 · `#/admin/links` — 2,328 nodes, 75 rows. SHIPPED MODULE JSON (plus any saved override).**
`repo/modules/link-registry.json` has exactly **75 entries**, and so does the derived
`SHIPPED_LISTS.links` in `netlify/lib/builtin-lists.mjs`. `adminLinks()`
(`repo/assets/js/app.js:35143`) draws one `<details class="ct-edit">` per entry, closed, each
holding 4 `<input>` and 2–3 buttons — hence 85 tab stops as it paints and **610** once the rows are
open. The server's `linkRegistry` action returns `{"ok":true,"registry":null}` on a database with
no override, so what a director sees is the shipped 75; a saved registry replaces it wholesale, so
the live number is 75 **plus whatever a director has added and minus nothing** (a shipped row is
hidden, never deleted — `app.js:35279`). **Roster-independent.**

**3 · `#/admin/people` — 1,211 nodes, 49 rows. THE ROSTER.**
49 `<tbody> <tr>`, one per account, plus 106 buttons, 55 anchors and 52 inputs — four tab stops per
row (checkbox, name link, Reset password, Suspend). In the preview that roster is the Mock's demo
store: **46 unique seeded people + 3 fictional demo accounts = 49** (the seed literal has 47
top-level keys but one is a duplicate — see Defect 2). On the real backend it is the database:
`adminRoster` on a freshly seeded local server returns `roster.len: 1`, the one bootstrapped super
admin, which is the proof that this list is data and not fixture. **On the real roster of about
forty people this is about 40 rows, about 175 tab stops** (211 − 9 rows × 4 stops) **and roughly
1,010 nodes** (1,211 − 9 × ~22 nodes per row) — *unverified*, arithmetic on the measured per-row
cost, because the real roster is never committed (site rule 4).

**4 · `#/admin/notice` — 1,008 nodes, 63 / 470 tab stops. TWO SOURCES AT ONCE.**
The keyboard cost is the shipped legal document: `repo/modules/legal.json` carries
`sections: 13 + terms: 21 + access: 7 = 41` blocks, and the pane renders **41 `contenteditable`
rich-text editors** inside 43 closed `<details>` (measured: `details` 43, `.rt-editor` 41,
`[contenteditable=true]` 41, `<input>` 47). That is where 470-minus-63 comes from and it is
**roster-independent**. The *longest list* is the other source: `ul.anot-acc` is one `<li>` per
account that has agreed — **47**, i.e. the 47 active accounts of the 49 (two are seeded
`"active": false`: Rowan Grimaldi and Zora Quintero). **On a roster of about forty that list is at
most about 40 and the 470 tab stops barely move**, because the acceptance rows are not focusable.

**5 · `#/module/design-system` — 891 nodes, 10 tab stops. SHIPPED MODULE JSON + THE STYLESHEET.**
`repo/modules/design-system.json` gives `tokenGroups: 10`, and the page paints one
`div.ds-swatch-grid` per group, the largest holding 17 swatches, one per CSS custom property.
Nothing here comes from the roster or the database. It is on the list for node count alone: with 10
tab stops it costs a keyboard user nothing, and it is the entry the keyboard ordering drops.

**The one that the keyboard ordering promotes · `#/admin/contacts` — 740 nodes, 22 / 153 tab
stops. SHIPPED MODULE JSON.** `repo/modules/contacts.json` has **12** contacts, matching
`SHIPPED_LISTS.contacts` = 12; the pane draws 12 closed `<details>` holding **24 `<select>` with
144 options between them**, 85 inputs and 39 buttons. Twelve rows, and the third-heaviest keyboard
screen on the site. **Roster-independent** — though the *match* strings in it are resolved against
the roster at read time, the row count is the file's.

### Two more that behave differently and are worth naming

* **`#/admin/trainingrecords` — 734 nodes, 47 `<tr>`.** Roster-driven, and specifically the
  **active** roster: the Mock's `adminTrainingMatrix` (`app.js:9794`) filters
  `s.users[k].active`, mirroring `netlify/actions/training.mjs`. 47 of 49. On about forty people,
  about the number of them who are active.
* **`#/resources` — 647 nodes, and it is the one big screen that DOES page.**
  `repo/modules/resources.json` holds **304 items**; `RES_PAGE = 15` then `RES_MORE = 25` per
  "Show more" (`app.js:23050`), so the first paint carries 12 visible cards, not 304. The admin
  side pages too (`RSX_PAGE = 25`, `app.js:36613`). Whatever RESP-002 says about "every row with no
  paging", the largest data set on the site is not one of the screens it applies to.

### The full table — every address, both accounts, worst across the four widths

Numbers are the **super**'s, taken as the maximum across 390 / 768 / 1024 / 1280 (they are the same
at all four unless a `390px:` note says otherwise). The member column says `bounced to #/home`
where the member never reached the address at any width.

| # | address | nodes | tab stops | tab stops, disclosures open | repeated rows (strict / tag-only) | longest list | what the longest list is | member: nodes / tab / longest |
|---:|---|---:|---:|---:|---:|---:|---|---|
| 1 | `#/module/skills-guide` | 3426 | 14 | 14 | 595 / 807 | 40 | `nav#sgNav > button ×40` | 3426 / 14 / 40 |
| 2 | `#/admin/links` | 2328 | 85 | 610 | 380 / 605 | 75 | `div#lk-rows > details ×75` | **bounced to `#/home`** |
| 3 | `#/admin/people` | 1211 | 211 | 211 | 87 / 143 | 49 | `tbody > tr ×49` | **bounced to `#/home`** |
| 4 | `#/admin/notice` | 1008 | 63 | 470 | 353 / 366 | 47 | `ul.anot-acc > li ×47` | **bounced to `#/home`** |
| 5 | `#/module/design-system` | 891 | 10 | 10 | 153 / 178 | 17 | `div.ds-swatch-grid > div ×17` | 891 / 10 / 17 |
| 6 | `#/admin/contacts` | 740 | 22 | 153 | 99 / 150 | 12 | `div#ct-rows > details ×12` | **bounced to `#/home`** |
| 7 | `#/admin/trainingrecords` | 734 | 59 | 59 | 55 / 62 | 47 | `tbody > tr ×47` | **bounced to `#/home`** |
| 8 | `#/resources` | 647 | 66 | 87 | 105 / 182 | 27 | `g > circle ×27` | 571 / 54 / 27 |
| 9 | `#/resources/c/mental_emotional_health` | 614 | 70 | 88 | 86 / 159 | 16 | `div#find-needs.rf-topics.is-rail > button ×16` | 542 / 58 / 16 |
| 10 | `#/module/people` | 519 | 56 | 82 | 69 / 235 | 17 | `div.grid.grid-3 > a ×17` | 519 / 56 / 17 |
| 11 | `#/resources/s/food` | 488 | 67 | 70 | 84 / 137 | 16 | `div#find-needs.rf-topics.is-rail > button ×16` | 436 / 55 / 16 |
| 12 | `#/module/legal` | 473 | 50 | 50 | 331 / 340 | 41 | `nav.jump-list > a ×41` | 473 / 50 / 41 |
| 13 | `#/module/legal/a11y` | 473 | 50 | 50 | 331 / 340 | 41 | `nav.jump-list > a ×41` | 473 / 50 / 41 |
| 14 | `#/module/changelog` | 466 | 13 | 13 | 266 / 320 | 18 | `ul > li ×18` | **bounced to `#/home`** |
| 15 | `#/events` | 440 | 66 | 80 | 14 / 82 | 8 | `ul > li ×8` | 346 / 48 / 8 |
| 16 | `#/events/evseed1` | 440 | 66 | 80 | 14 / 82 | 8 | `ul > li ×8` | 346 / 48 / 8 |
| 17 | `#/` | 439 *(range 438–439 across the four widths)* | 61 | 61 | 41 / 99 | 9 | `main#view.page > div ×9` | 434 / 60 / 9 |
| 18 | `#/home` | 439 | 61 | 61 | 41 / 99 | 9 | `main#view.page > div ×9` | 434 / 60 / 9 |
| 19 | `#/notice` | 420 | 10 | 10 | 291 / 297 | 41 | `div#notice-doc.notice-doc > section ×41` | 420 / 10 / 41 |
| 20 | `#/admin/person/blairholl@wisc.edu` | 360 | 46 | 49 | 62 / 69 | 23 | `dl#op-facts.fact-list > dt ×23` | **bounced to `#/home`** |
| 21 | `#/events/weekly` | 347 | 35 | 35 | 9 / 73 | 13 | `div.ev-wk-grid > div ×13` | 301 / 20 / 14 |
| 22 | `#/module/links` | 301 | 26 | 42 | 23 / 45 | 7 | `div.lk-kids > a ×7` | 263 / 24 / 7 |
| 23 | `#/admin/import` | 294 | 14 | 14 | 31 / 35 | 27 | `tbody > tr ×27` | **bounced to `#/home`** |
| 24 | `#/area/programs` | 285 | 38 | 38 | 28 / 31 | 20 | `ul.dp-list > li ×20` | 282 / 37 / 20 |
| 25 | `#/admin/addperson` | 282 | 11 | 49 | 31 / 37 | 26 | `div#ap-rest > div ×26` | **bounced to `#/home`** |
| 26 | `#/area/wellness` | 259 | 29 | 29 | 25 / 64 | 12 | `ul.dp-list > li ×12` | 259 / 29 / 12 |
| 27 | `#/area/spill` | 253 | 31 | 31 | 29 / 48 | 6 | `ol.spill-how > li ×6` | 225 / 28 / 6 |
| 28 | `#/admin/resources` | 247 | 39 | 39 | 33 / 36 | 25 | `div#rsx-rows > details ×25` | **bounced to `#/home`** |
| 29 | `#/admin/events` | 241 | 35 | 35 | 12 / 92 | 12 | `div.ev-evlist > div ×12` | **bounced to `#/home`** |
| 30 | `#/admin/training` | 221 | 40 | 40 | 25 / 61 | 5 | `ul.adm-sidecards > li ×5` | **bounced to `#/home`** |
| 31 | `#/module/initiatives` | 219 | 31 | 31 | 46 / 64 | 7 | `ul.init-links > li ×7` | 219 / 31 / 7 |
| 32 | `#/area/executive` | 212 | 29 | 29 | 13 / 29 | 4 | `div.dp-team > div ×4` | 212 / 29 / 4 |
| 33 | `#/area/engagement` | 210 | 28 | 28 | 23 / 36 | 11 | `ul.dp-list > li ×11` | 208 / 28 / 11 |
| 34 | `#/module/help` | 208 | 36 | 36 | 27 / 40 | 17 | `nav.jump-list > a ×17` | 106 / 18 / 8 |
| 35 | `#/admin/eventweekly` | 201 | 37 | 37 | 58 / 94 | 14 | `div.ev-types > div ×14` | **bounced to `#/home`** |
| 36 | `#/admin/eventtypes` | 188 | 38 | 38 | 8 / 12 | 7 | `div.ev-types > div ×7` | **bounced to `#/home`** |
| 37 | `#/area/business` | 170 | 25 | 25 | 17 / 21 | 5 | `div.dp-comp > a ×5` | 170 / 25 / 5 |
| 38 | `#/module/compliance` | 144 | 10 | 10 | 7 / 11 | 8 | `div.tr-path > section ×8` | 144 / 10 / 8 |
| 39 | `#/admin/section/system` | 133 | 13 | 13 | 11 / 29 | 6 | `ul.adm-toolgrid > li ×6` | **bounced to `#/home`** |
| 40 | `#/admin/announce` | 127 | 21 | 21 | 13 / 20 | 7 | `form#f-ann > div ×7` | **bounced to `#/home`** |
| 41 | `#/admin/trainingpages` | 127 | 19 | 19 | 9 / 29 | 6 | `ul#modvis-list.trn-list > li ×6` | **bounced to `#/home`** |
| 42 | `#/module/compliance/payroll` | 122 | 20 | 28 | 36 / 37 | 15 | `ol > li ×15` | 122 / 20 / 15 |
| 43 | `#/admin/yearsetup` | 122 | 15 | 15 | 11 / 14 | 6 | `ul#soy-sheets.soy-sheets > li ×6` | **bounced to `#/home`** |
| 44 | `#/admin/backup` | 120 | 12 | 12 | 9 / 12 | 5 | `ul.adm-sidecards > li ×5` | **bounced to `#/home`** |
| 45 | `#/events/past` | 114 | 17 | 23 | 3 / 23 | 4 | `div.ev-chips > button ×4` | 92 / 13 / 4 |
| 46 | `#/module/report` | 111 | 6 | 12 | 16 / 19 | 4 | `ul.rel > li ×4` | 111 / 6 / 4 |
| 47 | `#/admin/eventroles` | 109 | 29 | 29 | 12 / 12 | 7 | `div.ev-types > div ×7` | **bounced to `#/home`** |
| 48 | `#/admin/section/content` | 108 | 11 | 11 | 10 / 25 | 5 | `ul.adm-sidecards > li ×5` | **bounced to `#/home`** |
| 49 | `#/admin/section/events` | 108 | 11 | 11 | 10 / 25 | 5 | `ul.adm-sidecards > li ×5` | **bounced to `#/home`** |
| 50 | `#/person/robinalva@wisc.edu` | 104 | 12 | 12 | 14 / 17 | 7 | `dl.fact-list > dt ×7` | 31 / 2 / 3 |
| 51 | `#/admin/eventsfile` | 97 | 11 | 11 | 8 / 15 | 5 | `ul.adm-sidecards > li ×5` | **bounced to `#/home`** |
| 52 | `#/admin/signin` | 94 | 10 | 10 | 13 / 17 | 5 | `ul.adm-sidecards > li ×5` | **bounced to `#/home`** |
| 53 | `#/account` | 93 | 11 | 11 | 12 / 21 | 8 | `div.acct-grid > div ×8` | 87 / 11 / 6 |
| 54 | `#/module/training` | 93 | 7 | 7 | 3 / 16 | 4 | `div.tr-path > div ×4` | 51 / 3 / 3 |
| 55 | `#/module/compliance/communications` | 92 | 16 | 22 | 19 / 20 | 10 | `div.steps-rail > button ×10` | 92 / 16 / 10 |
| 56 | `#/admin/editlog` | 91 | 12 | 12 | 8 / 11 | 5 | `ul.adm-sidecards > li ×5` | **bounced to `#/home`** |
| 57 | `#/admin/section/training` | 91 | 10 | 10 | 8 / 17 | 5 | `ul.adm-sidecards > li ×5` | **bounced to `#/home`** |
| 58 | `#/admin` | 88 | 9 | 9 | 8 / 17 | 5 | `ul.adm-sidecards > li ×5` | **bounced to `#/home`** |
| 59 | `#/admin/section/people` | 88 | 9 | 9 | 8 / 17 | 5 | `ul.adm-sidecards > li ×5` | **bounced to `#/home`** |
| 60 | `#/module/spill-ai-policy` | 88 | 8 | 8 | 43 / 51 | 6 | `nav.jump-list > a ×6` | 88 / 8 / 6 |
| 61 | `#/module/ai-policy` | 81 | 8 | 8 | 18 / 24 | 6 | `nav.jump-list > a ×6` | 81 / 8 / 6 |
| 62 | `#/admin/tidy` | 65 | 8 | 8 | 5 / 5 | 5 | `ul.adm-sidecards > li ×5` | **bounced to `#/home`** |
| 63 | `#/module/jobaids` | 44 | 6 | 6 | 5 / 5 | 5 | `div.res-list > a ×5` | 44 / 6 / 5 |
| 64 | `#/module/shoutouts` | 20 | 4 | 4 | 0 / 3 | 3 | `main#view.page > div ×3` | 20 / 4 / 3 |
| 65 | `#/announcements` | 15 | 1 | 1 | 0 / 0 | 0 | `—` | 15 / 1 / 0 |
| 66 | `#/module/style-guide` | 10 | 2 | 2 | 0 / 0 | 0 | `—` | 10 / 2 / 0 |

Every `#/admin/*` address bounces the member to `#/home` (`renderAdmin()`'s
`if (!isAdmin()) { redirectRoute("#/home"); return; }`, `app.js:29888`), and so does
`#/module/changelog` — `changelog` carries `adminOnly: true` in `repo/modules/registry.json` and
`renderChangelog()` bounces a non-admin, which `app.js:14564` states outright. Those bounces are
by design; they are marked so nobody reads 434 nodes as a measurement of the admin screen.

Two addresses paint almost nothing and both are correct: `#/module/style-guide` (10 nodes) is
`type: "external"` in `repo/modules/registry.json:173` — a pointer at
`style.badgersupports.org` — and `#/announcements` (15 nodes, 211 characters) is a page head plus
the one seeded announcement.

---

## Job 2 — every wizard has a way in

Nine `components.wizard({` call sites in `repo/assets/js/app.js`. Each row below was produced by
**clicking**: Home → the site nav's "Admin" → the section side-card → the tool card → the control.
No address was typed after the first load. "Reached" means a `<dialog class="dlg …">` opened
carrying the wizard's own title.

| # | call site | wizard | pane (address) | the control, and where it is | reachable by clicking? |
|---:|---|---|---|---|:--:|
| 1 | `app.js:31570` `trnOpenSetup` | Set Up A Training | `training` — Admin › Training › **Training Items** | ✨ "Set up a training step by step", bottom toolbar of the Training Items card (`#trn-spark`, `app.js:30830`). Also the **Add Training** button beside it (`#trn-add`, `app.js:32086`), the per-row Edit (`[data-trnedit]`, `app.js:32073`), and the ✨ on the tool card itself on `#/admin/section/training` (`app.js:32092`) — four doors. | **yes** |
| 2 | `app.js:31851` `trnOpenAssign` | Assignments | `trainingrecords` — Admin › Training › **Training Records** | ✨ "Assign training step by step", bottom toolbar of the Training Records card (`#trn-spark-rec`, `app.js:30915`). Also `#trn-assign` on the Items pane (`app.js:32087`). | **yes** |
| 3 | `app.js:32903` `annOpenWizard` | Post An Announcement | `announce` — Admin › Content › **Announcements** | ✨ "Post an announcement step by step", beside **Post** in the form's bottom action row (`#ann-spark`, `app.js:32525`). The comment at `app.js:32522-32523` calls it the only way in and that is correct. | **yes** |
| 4 | `app.js:33500` `impOpenWizard` | Import A Roster | `import` — Admin › People › **Import Roster** (super only) | ✨ "Import a roster step by step", bottom action row (`#imp-spark`, `app.js:33321`). | **yes** |
| 5 | `app.js:33845` `apOpenWizard` | Add An Account | `addperson` — Admin › People › **Add an Account** | ✨ "Add an account step by step" in that pane's toolbar (`#ap-spark`, `app.js:34184`) **and** the same ✨ on the roster screen `#/admin/people` (`#ros-spark`, `app.js:30542`) — two doors. | **yes** |
| 6 | `app.js:35103` `soyOpenWizard` | Start of Year Wizard | `yearsetup` — Admin › Maintenance › **Start of Year** (super only) | ✨ "Start of Year Wizard", in `#soy-body .soy-foot` beside **Apply Changes** (`app.js:34878`). The ✨ on the tool card is **also drawn and does not work** — Defect 1. | **yes**, by the pane's own ✨ |
| 7 | `app.js:35476` `lkOpenWizard` | Add A Link | `links` — Admin › Content › **Link Addresses** | ✨ "Add a link step by step", beside Add a link / Save Link Registry (`#lk-spark`, `app.js:35306`). | **yes** |
| 8 | `app.js:37052` `rsxOpenWizard` | Add A Resource | `resources` — Admin › Content › **Resources** | ✨ "Add a resource step by step", bottom action row (`#rsx-spark`, `app.js:36718`). | **yes** |
| 9 | `app.js:37431` `ctOpenWizard` | Add A Need | `contacts` — Admin › Content › **People Finder** (super only) | ✨ "Add a need step by step", bottom action row (`#ct-spark`, `app.js:37216`). | **yes** |

**9 of 9 are reachable by a signed-in super admin without typing an address.** No wizard is a built
feature nobody can use.

Three of the nine sit behind `superOnly: true` panes — `import` (`app.js:29277`), `yearsetup`
(`app.js:29295`) and `contacts` (`app.js:29334`) — so an ordinary **director** would reach six of
the nine, not nine. The server is the real gate: `netlify/functions/api.mjs:1076`,
`if (route.tier === "super" && session.t !== "super")`. The brief asked about the super and that is
what was driven; the director figure is read off the pane declarations and is *unverified*.

### The reverse check — a pane that declares `wizard: true` but whose wizard does not open

`wizard: true` is declared on **two** panes, not three:

| pane | line | card ✨ drawn? | pressing it |
|---|---|---|---|
| `yearsetup` | `app.js:29297` | yes, on `#/admin/section/system` | **no wizard opens.** The click falls through to the enclosing `<a href="#/admin/yearsetup">` and simply navigates to the pane. **Defect 1.** |
| `training` | `app.js:29304` | yes, on `#/admin/section/training` | opens "Set Up A Training" — handled at `app.js:32092`. |

**The brief's premise that `trainingrecords` declares `wizard: true` is wrong** — it does not
(`app.js:29306`; the flag appears on exactly two lines in the file, 29297 and 29304, and the walk
confirms no `[data-wizard="trainingrecords"]` is rendered on the section screen). The Training
Records wizard is reached from inside its own pane, which is why nobody noticed.

---

## Defects

**DEFECT 1 — `repo/assets/js/app.js:29297` (with `:29873` and `:32092`). The ✨ on the Start of
Year tool card is a control that lies.**
`ADMIN_PANES`' `yearsetup` entry carries `wizard: true` (line 29297), so `adminSection()` draws a
`<button class="adm-spark-card spark" data-wizard="yearsetup">` with the screen-reader name "Step
by step" on the Start of Year card at `#/admin/section/system` (line 29873). The **only** handler
for that button is hardcoded to one pane id — `if ((b = t.closest('[data-wizard="training"]')))`
at line 32092 — so the `yearsetup` button has no listener at all, does not
`preventDefault()`, and the click follows the enclosing anchor to `#/admin/yearsetup`. Driven and
watched: *"card ✨ pressed: NO dialog opened; the address is now `#/admin/yearsetup`"*
(`out/batch6/wizards.log.txt`). The wizard itself is fine and the pane's own ✨ opens it, so nothing
is unreachable — but this is exactly the control the mechanism was written to forbid.
`app.js:29468-29470` says so in its own words: *"A sparkle that opens nothing is a control that
lies, so this returns false for every pane until a pane's own entry carries `wizard: true`."* The
entry carries it and the sparkle opens nothing. Two related staleness items, same defect:
`docs/ADMIN-DASHBOARD.md:120` still says `training` is *"the first and, as of 18 August 2026, the
only pane that declares it"*, and `app.js:34874-34876` still says *"this screen has no card while
the pane is hidden, so this is the only way into the wizard today"* — the pane took the real id on
26 August (SOY-6) and has had a card ever since.

**DEFECT 2 — `repo/assets/js/app.js:3941` and `:5045`. The demo seed declares
`robinalva@wisc.edu` twice, and the second one silently deletes the first.**
Both are `"name": "Robin Alvarado"`; the first is the Executive Director
(`internalTitle: "Executive Director"`, `directorate: "Executive"`, `area: "executive"`), the
second is the Alumni Advisor (`memberType: "Advisor"`, `directorate: "Advisor"`). They are keys in
one object literal, so the later wins and the Executive Director profile is dead code. Consequences,
all observed in the browser: the demo roster has **no Executive Director at all** (it is the only
entry in the seed carrying that title); `#/admin/people` renders *"Robin Alvarado (admin)
robinalva@wisc.edu Alumni…"*; and `#/person/robinalva@wisc.edu` — an address
`gates/routes.json` carries, with the note *"A fictional demo member's own page. The id is
load-bearing"* — paints the Advisor. Every gate that walks that address has been walking a
different person from the one the seed's author wrote first. It also means the seed yields **46**
people, not 47.

**DEFECT 3 — `repo/assets/js/app.js:3921`. The comment over that seed says "39 INVENTED people"
and there are 46.**
Counted: 47 top-level keys in the literal, 46 unique after Defect 2, plus the three fictional
accounts assigned below it (`ROSTER["director@wisc.edu"]`, `["demo@wisc.edu"]`,
`["volunteer@wisc.edu"]`) = **49 accounts, 47 of them active**. That is what `#/admin/people`'s 49
rows and `#/admin/trainingrecords`' 47 are. The number in the comment is the one a reader would
quote when sizing the demo against the real roster, and it is wrong by seven — in a block whose own
comment records that a stale sentence about this very seed shipped to the live site once before.

**DEFECT 4 — `repo/assets/js/copy-index.js` is committed stale.**
`git status` is clean at `ccb788c`, but running the fold (or `ops/build_public.mjs`) regenerates
this file with `n: 2152` where the committed bytes say `n: 2148` — four copy keys exist in `repo/`
that the committed index does not carry. Harmless to the live site, because publishing rebuilds it;
it means the tracked generated file no longer matches its source, so a reader diffing it after any
build sees a change they did not make. I restored the file rather than leave the tree dirty.

**DEFECT 5 (comment only) — `repo/assets/js/app.js:29893` and `:33012` name a server gate that no
longer exists.** Both say *"the server's `withSuper_` is the real gate"*. There is no `withSuper_`
anywhere in `netlify/`; the super check is `netlify/functions/api.mjs:1076`,
`if (route.tier === "super" && session.t !== "super") return json({ ok: false, error: MSG.superOnly });`.
`gates/parity.mjs:55` records that the gates themselves stopped hardcoding `/withAdmin_|withSuper_/`
and started deriving the tier, so the wrapper is gone and two comments still point at it. Behaviour
is correct; the sentence a reader would follow is not.

Not a defect, recorded so it is not re-found: `#/module/style-guide` painting 10 nodes and
`#/announcements` painting 15 are both correct — the first is an `external` module pointing at the
public guide, the second is a short page with one seeded announcement.

---

## What I could not measure and why

* **The 3 September review itself is not in this package.** `grep -rl "RESP-002"` finds only
  `out/batch6/BRIEF.md`. So the comparison above is against the three numbers the brief quotes, and
  I cannot say which two addresses the review's other two of five were, nor how it defined "focus
  stops". What I can say is the order of magnitude: 567 is close to the **610** `#/admin/links`
  measures with every row opened (75 summaries + 75 × 4 inputs + 75 × 3 buttons + the page's own
  ten) and nothing like the **85** it measures as it actually paints, so the review was almost
  certainly counting focusable controls in the document rather than Tab stops in the rendered
  page — a distinction worth keeping, because it is the difference between a screen that is
  unusable by keyboard and one that is merely large.
* **The real backend cannot be route-walked.** `PORT=8899 BOOTSTRAP_SECRET=local-build-key node
  ops/dev.mjs --seed` builds and serves the real function against an in-process Postgres, but it
  seeds exactly **one** account (`director@wisc.edu / local-demo-1`) and no roster, and that account
  arrives with `mustChange: true` and no notice acceptance — so a browser walk of it measures a
  password screen and a notice gate, not the screens under test. I used it the other way instead:
  logging in over the API, accepting the notice, and asking it directly. That is what proves
  `adminRoster` → 1 row, `adminTrainingMatrix` → 1 row, `directory` → 1 person (so those screens are
  database-driven) while `moduleContent` for `skills-guide` → `items: 40` and
  `linkRegistry` → `registry: null` with the client falling back to the shipped 75 (so those are
  file-driven). The screen measurements themselves are all against the preview's Mock.
* **The real roster of about forty people does not exist anywhere I can reach**, and by site rule 4
  it never will be committed. Every "on the real roster" number below is arithmetic on the measured
  per-row cost, not a measurement, and is marked `unverified`.
* **A director (non-super) was not walked.** Job 1 covers super and member as the brief asks; the
  middle tier would change which admin panes paint and which bounce, and nothing here speaks for it.
  The same gap makes "a director reaches six of the nine wizards" a reading of the declarations
  rather than a measurement.
* **Nothing was measured behind a wizard.** The wizards were opened and closed; the DOM cost of an
  open wizard dialog is not in the table, because the dialog is not `#view`.

---

## unverified

Everything in this section was inferred, not watched.

* **`#/admin/people` on a roster of about forty: ~40 rows, ~175 tab stops, ~1,010 nodes.**
  Arithmetic: 211 − (49−40) × 4 tab stops per row, 1,211 − 9 × ~22 nodes per row. The per-row costs
  are measured (49 rows, 106 buttons, 55 anchors, 52 inputs); the forty is the brief's figure.
* **`#/admin/trainingrecords` on that roster: about as many rows as there are active accounts** —
  47 of 49 are active in the demo, and there is no reason to think the real ratio is the same.
* **`#/admin/notice`'s acceptance list on that roster: at most about 40**, and its 470
  disclosures-open tab stops essentially unchanged, because the acceptance rows are `<li>` and carry
  no control.
* **`#/module/people` on that roster: about 40 person cards** (47 measured, matching the active
  accounts).
* **The live `#/admin/links` count.** 75 is the shipped registry and what a database with no
  override serves; a director who has saved the registry changes it, and I have no reading of the
  production database.
* **"A director reaches six of the nine wizards."** Read off `superOnly: true` on `import`,
  `yearsetup` and `contacts`; no director account was driven.
* **Whether the review's other two of five were among these.** Not knowable from this package.
* **`docs/ADMIN-DASHBOARD.md`'s and `app.js:34874`'s staleness are read, not driven** — I confirmed
  the behaviour they describe is wrong by driving the card, but I did not test what they claim was
  true on the date they were written.
