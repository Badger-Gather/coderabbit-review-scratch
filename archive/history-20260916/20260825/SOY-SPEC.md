# Start of Year — the site file, one download, three steps

**26 August 2026.** Supersedes `_history-20260825/SOY-WIZARD-SPEC.md` and its readiness note.
Preview: `SOY-PREVIEW-20260826.html`. Port session: `SOY-QUEUE.md`, `SOY1-BUILD.py`,
`SOY1-VERIFY.mjs`, `SOY1-COMMIT.txt`.

> **FOUR CLAIMS IN THIS FILE WERE FALSE AND ARE CORRECTED BELOW, 26 August.** Found by the
> build session, verified against the tree: `ops/_probe_admintext.mjs` and
> `ops/_probe_q35_1.mjs` were **deleted** by `b16c67a` ("the repository cut to what runs, 872
> files to 407"); the `p3_yearsetup` replacements this file pointed at were prose in a queue, not
> files; "no route work" holds only while the pane is hidden; and `adminSetLinkHidden` takes an
> **absolute map**, so I3 as written would have un-hidden every other hidden link. That last one
> was a data-loss bug in the design, not a documentation slip.
>
> I read both probe files earlier in this session — on 19 August, before the cut — and carried
> them forward without re-checking. That is precisely the failure `SOY-RUN.md` warns about, and
> it was mine.

**Everything below was re-read off the tree on 26 August.** A week of work moved every line
number in the previous spec and made most of its plan obsolete — in the project's favour.

---

## 0 · What changed since 19 August, and why the plan got smaller

| Then | Now |
|---|---|
| "`.xlsx` is a new capability, one library plus two actions, ~2.5 days" | **The `.xlsx` reader and writer already ship**, in the browser, in `app.js` — `evxZip`, `evxSheet`, `evxStyles`, `evWorkbookBuild`, `evWorkbookRead`, published on the bridge as `H().wb`. |
| "one workbook, six tabs, its own file" | **The site file already exists** with six tabs. Start of Year adds its five and picks which come. |
| "Read Me tab plus a frozen instruction row 2" | **The shipped shape wins**: a `How to Fill This In` sheet — `Column · What it is · Example · Needed?` — plus cell drop-downs. |
| "Release 1 = People, Resources, Events" | **Release 1 = all six areas.** The expensive unknown is gone. |

The `evWorkbookBuild` header comment already anticipated this: *"nothing about an .xlsx writer
belongs to events."* Nothing here writes a second one.

---

## 1 · Grounding — read off the tree, 26 August 2026

Line numbers are today's and they move. Anchor on text, not on numbers — which is what
`SOY1-BUILD.py` does.

### The machinery that already exists

| Piece | Where | What it does |
|---|---|---|
| `evxZip(files)` | `app.js` ~29852 | ZIP, **method 0 (stored)**. No compression code. |
| `evxSheet(header, rows, opts)` | ~29888 | Sheet XML. Freezes row 1 (`ySplit="1"`), column widths, text style for columns Excel would mangle, `dataValidation` drop-downs capped at 250 chars with `showErrorMessage="0"`. |
| `evWorkbookBuild(cols, rows, dropdowns, help)` | ~29968 | **Already multi-sheet.** `help.extraSheets` is `[{name, cols, rows}]`, each with its own header — added by EVW-2. |
| `evWorkbookRead(bytes)` | ~30060 | Any `.xlsx`. `DecompressionStream("deflate-raw")`. Lifts a real hyperlink out of the sheet relationships and returns `=HYPERLINK("…","…")`. |
| `H().wb` | ~9990 | `{ build, read, readGroups, toCsv, help, csvRows }` — already a public API. |

Its own header states the ruling this design inherits: **the workbook is built and read in the
browser, not the server** — one implementation for the live site and the preview, no Mock copy to
drift, no new action to tier, no base64 through an API with no other reason to carry bytes.

### The importers all take a string of CSV — still true

| Action | Tier | Signature | Source |
|---|---|---|---|
| `adminImportPeople` | admin | `{ csv, apply, only: [usernames] }` | `netlify/actions/people.mjs` |
| `adminImportResources` | admin | `csvToResources(String(body.csv \|\| ""), current)` | `netlify/actions/content.mjs` |
| `adminImportEvents` | **super** | `csvToEvents(String(body.csv \|\| ""), current)` | `netlify/actions/events.mjs` — ruling EVW R5 |
| `yearSetup` · `adminMarkYearSetup` | **super** | | `netlify/actions/people.mjs` |
| `fieldRegistry` | **user** | → `templateCsv` | `netlify/actions/people.mjs` |
| `adminSaveTrainingPlan` | admin | `{ plan: { id: { assign, due, off, … } } }` — **merges per id** | `netlify/actions/training.mjs` |
| `adminSaveLinks` | admin | `{ registry: { entries } }` — **replaces** | `netlify/actions/content.mjs` |
| `adminSaveContacts` | admin | `{ contacts: [...] }` — **replaces** | `netlify/actions/content.mjs` |

So each sheet becomes CSV in the browser and calls the action that already exists.
**`H().wb.toCsv` is that conversion and it is already written.**

Only `adminImportPeople` supports `only:[]`. Resources and Events apply whole-file. That is why
the review ticks per **sheet** and never per row.

### Edit sites

| What | Where |
|---|---|
| the step list | `netlify/lib/yearsetup.mjs` — `GROUPS`, `STEPS`, `STEP_IDS`, `stepCount()` |
| the generated copy | `app.js` `var YEAR_SETUP = {` |
| the pane entry | `app.js` `{ id: "yearsetup", group: "system", …, superOnly: true` |
| the renderer | `app.js` `function adminYearSetup(p)` |
| the Admin side card | `app.js` `admYearCard()`, string `app:admin:ysNudge` **(corrected 26 Aug: `admYearCardHtml()` has never existed. Its only two occurrences in the tree are prose — a comment in `adminPeople()` and this table. The slot is drawn inline in the side-card column and filled by `admYearCard()`.)** |
| the gate | `ops/p3_yearsetup.mjs` |
| key aliases | `repo/assets/js/key-aliases.js` — **one row today** |

`gates/routes.json` already carries `#/admin/yearsetup`. `ops/_probe_q35_1.mjs` **no longer
exists** — deleted by `b16c67a` — so the hand-copied pane list it held, and the
`gates/route_manifest.mjs` RM5 check that compared against it, are both gone. Re-read
`gates/route_manifest.mjs` before SOY-6 rather than trusting this line.

**"No route work" holds only while the pane is hidden.** `#/admin/yearsetup-new` is reachable and
absent from `gates/routes.json`, so `gates/render.mjs` never walks it — a screen nobody walks
reads exactly like a screen with nothing wrong. SOY-6 adds the address, moves the id, and adds the
redirect that stops every existing link falling through to the section screen.

---

## 2 · The design

### The page — `#/admin/yearsetup`

Three numbered steps, and **no prose anywhere**. Ruled 19 August: *"No helper text, the design of
the SOY should be intuitive and easy to understand and facilitate the workflow."*

```
Start of Year                                              ✎
2026–27

① Choose what to download
   ☑ People 154   ☑ Training 12   ☑ Links 63
   ☑ Contacts 24  ☐ Resources 312 · Applied 12 Aug   ☑ Events 48
   [⬇ Download 5 Sheets]
············································································
② Fill it in                                              🔒 until ①
   [How to Fill This In] [People] [Training] [Contacts]
   [Live Events] [Archived Events] [Weekly Meetings]
   [Peer Support Groups] [Event Types] [Event Roles]
   [Choose Completed File]
············································································
③ Upload and apply                                        🔒 until ②
   ☑ People    31 created · 96 updated · 27 unchanged · 22 set to inactive
   …
············································································
[Apply Changes]                                                         ✨
```

- **A later step is dimmed and inert until the one before it is done.** The number, the lock and
  the tick carry the meaning that a sentence used to.
- **The download button counts** and is disabled at zero.
- **One emphasised button at a time**, always the next action.
- **An area already applied this academic year arrives unticked.** His example — *"you won't
  always change Resources"* — is a fact the page holds, not a sentence.
- **Six ticks, up to twelve tabs.** Ticking Events brings its five companion sheets; they are
  named in step ② and are not separately choosable.
- The ✨ is in the bottom toolbar beside Apply Changes.

### The wizard

Same three steps, same fragments, same writes, on `BSI.components.wizard()` with `tab`, `apply`
and `leads`. `onFullForm` returns to the page — do **not** pass `startNodes`.

| Step | Question |
|---|---|
| 1 · Download | Which areas are you changing this year? |
| 2 · Fill it in | Which file have you filled in? |
| 3 · Apply | What should be applied? |

### The file

`badger-supports-2026-27.xlsx`, built by `H().wb.build`, downloaded filled in with what is on the
site now, carrying **only the ticked areas** plus `How to Fill This In` first.

The help sheet is generated from the sheets actually in the file — the general rows, then an
`EVERY COLUMN` section per tab. A help sheet that could describe a tab that is not there is the
defect a hand-written one has.

**No instruction row 2.** Ruled 26 August: the sheet already freezes row 1 and already carries
drop-downs, so row 2 would be a second answer to a question already answered, and it would move a
freeze pane every existing tab inherits.

---

## 3 · Copy

Errors — failed action, then the recovery step. Same sentence in the wizard and on the page.

- `Unable to Continue. Select at least one area.`
- `Unable to Continue. A completed spreadsheet is needed before changes can be applied.`
- `Unable to Save Changes. Select at least one sheet.`
- `Unable to Read This File. Upload the .xlsx that was downloaded from this page.`
- `Unable to Read Row {n}. Hours must be a time range or a dash.`

**Spreadsheet, never workbook.** `admin:openBook` — "Open the workbook" — already links to the
organisation's Google Sheet from the People pane.

Every new string is `edt()` between `ADMIN-TEXT:BEGIN`/`END`, so it is stripped from the published
bundle and served by `adminText`, and `netlify/lib/builtin-admintext.mjs` is regenerated with it.

**The probe that used to check this is gone.** `ops/_probe_admintext.mjs` was deleted by
`b16c67a`. Nothing now proves the bundle split holds, and nothing would catch a regeneration that
drops strings — which happened on 19 August, 78 of them, unnoticed. Until something replaces it,
the check is a key count, asserted mechanically rather than remembered:

```bash
node -e 'const n=Object.keys(require("./netlify/lib/builtin-admintext.mjs").ADMIN_TEXT).length; \
  if(n<944){console.log("FAIL admin strings fell to "+n);process.exit(1)}; console.log("ok "+n)'
```

941 before SOY-1; SOY-1 adds three. A rule is advisory; a line that fails is not.

---

## 4 · The two things that bite

### `ops/p3_yearsetup.mjs` must be rewritten, not re-run

Three of its assertions are about properties this design deletes:

```js
/var YEAR_SETUP = \{\s*groups: (\[…\]),\s*steps: (\[…\])\s*\};/    // groups goes → regex fails
STEPS.every((s) => /^#\//.test(s.route))                          // sheets have no route
STEPS.every((s) => (s.what || "").length > 40)                    // ← the old helper text, as a test
```

Replacements are in `SOY-QUEUE.md` item SOY-5, with a calibration for each.

### Key aliases, in the same commit

`key-aliases.js` still holds **one row** and its rule 2 is absolute: *"NEVER RENAME A KEY WITHOUT
ADDING ITS ROW IN THE SAME COMMIT."* Three retired strings alias cleanly. **Four have no
successor** — `yearsetup:intro`, `app:yearsetup:open`, `app:yearsetup:by`,
`app:top:what-to-set-up-each` — and the file cannot express a deletion.

**Still open:** query the live overrides for those four before shipping. Zero rows and it stops
being a decision.

### And one that bites later — corrected 26 August

`adminSaveLinks` force-preserves `hidden`, so it cannot un-hide. The fix I first wrote — call
`adminSetLinkHidden` "per un-hide" — **would have destroyed data.** That action takes an
**absolute map of the whole registry** (`content.mjs:1490`):

```js
reg.entries.forEach((e) => { if (want[e.id]) e.hidden = true; else delete e.hidden; });
```

Every entry **not named** in `want` is un-hidden. One call naming one link would have un-hidden
every other hidden link on the site.

The correct shape is one call carrying the complete map derived from the sheet — which is also
simpler than what I wrote. Two consequences to build for:

- `adminSetLinkHidden` is tier **`super`**, not `admin`. The whole Start of Year pane is
  `superOnly: true`, so `adminImportLinks` is tier `super` too and nothing is lost.
- It refuses when the map would leave nothing showing —
  *"Unable to Save. Leave at least one link showing."* A sheet hiding every link must surface that
  refusal by name in the review, not swallow it.
