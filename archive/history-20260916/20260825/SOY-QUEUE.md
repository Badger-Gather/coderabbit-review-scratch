# Start of Year — the port session

**Open one item, never the file.** Each slice is a `BUILD.py` that asserts its anchors, a
`VERIFY.mjs` that slices the shipped source and carries calibrations, and a `COMMIT.txt`. Same
shape as `_history-20260825/EVW1-*`.

Run everything from the package root. **Read `docs/PORT-SAFETY-PROMPT.md` before writing back.**

---

## The rule this session is built to, ruled 26 August 2026

> *"the goal of this is to build the SOY and not have it affect the functions of other parts of
> the site, so if the port isn't successful everything still works."*

Four decisions follow from it, and every slice below is shaped by them:

| # | Ruled | What it means here |
|---|---|---|
| I1 | **A new pane beside the old one, swapped when proved** | Nothing is deleted until SOY is signed off. A director opening `#/admin/yearsetup` tomorrow sees exactly what they see today. |
| I2 | **One additive parameter to shared code, default unchanged** | `evxSheet` already takes `opts.textAt`; the `extraSheets` loop never passes it. That one line is the *only* edit to shared workbook code, and a calibration proves the events file comes out byte-identical. |
| I3 | **All six areas apply** | Accepted knowing three importers are new. They are therefore **new actions only** — no existing action changes behaviour, including `adminSaveLinks`. |
| I4 | **A restore point is taken automatically before applying** | Uses the shipped Save Restore Point, which snapshots every editable store together. A half-applied upload is one click from undone. |

**I3 — CORRECTED 26 August, and the first version was a data-loss bug.** `adminSaveLinks`
force-preserves `hidden`, so it cannot un-hide. Editing it puts the Links admin pane at risk,
which I1 forbids. The fix I first wrote — *"call `adminSetLinkHidden` for each un-hide"* — was
wrong: that action takes an **absolute map of the whole registry** and un-hides every entry the
map does not name (`content.mjs:1490`). One call naming one link would have un-hidden every other
hidden link on the site.

**The right shape, and it is simpler:** `adminImportLinks` calls `adminSaveLinks` for the labels,
addresses and owners, then `adminSetLinkHidden` **once**, with the complete map for every entry in
the registry. Both existing actions stay byte-identical. Two calls; I4 is what makes the gap
between them recoverable.

`adminSetLinkHidden` is tier **`super`** and refuses a map that would leave nothing showing. So
`adminImportLinks` is tier `super` — consistent, since the pane is `superOnly` — and the review
must surface *"Unable to Save. Leave at least one link showing."* by name rather than swallowing
it.

---

## SOY-1 · The sheet list, added beside the step list

`netlify/lib/yearsetup.mjs` gains `SHEETS`, `SHEET_IDS`, `sheetCount()`. `GROUPS`, `STEPS`,
`STEP_IDS` and `stepCount()` are **untouched**. `app.js` gains a second pane, `yearsetup-new`,
`hidden: true`, `wizard: true`, and a branch to a stub renderer.

**Done when:** `node SOY1-VERIFY.mjs` passes — the checks that it added what it should, the
checks that it changed nothing, the diff check, and its calibrations.

**Corrected 26 August:** the diff check named two files and must name **three**. SOY-1's pane
strings sit inside the `ADMIN-TEXT` region, and `netlify/lib/builtin-admintext.mjs` is generated
from that region — so a slice that adds a string legitimately moves it. A slice that adds a string
is not a two-file slice.

**This slice cannot break anything.** Nothing that ships reads `SHEETS` yet, and the address that
does is hidden.

---

## SOY-2 · The screen

`app.js` — `adminYearSheets(p)` replaces the stub. Transcribe **mechanically** from
`SOY-PREVIEW-20260826.html` (PREVIEW-STANDARD rule 3). `fragPicker`, `fragTabs` and `fragReview`
are the three functions the page and the wizard share — do not write a second set for the wizard.

- `BSI.components.wizard()` with `tab`, `apply: { label: "Apply Changes" }`,
  `leads: { next: "Unable to Continue. ", apply: "Unable to Save Changes. " }`. `onFullForm`
  returns to the page; **no `startNodes`.**
- A sheet whose importer does not exist yet reads **Download Only** and offers no Apply.
- New tokens for `tokens.css`: `--soy-sheet-w: 132px`, `--soy-drop-h: 104px`.
- New state and marks go under their **own** kv key, not `yearsetup`'s — so the old screen's ticks
  are not even read, let alone written.

**Done when:** no text under 14px · no horizontal overflow at 320px · no console error on the new
address · **the page view holds no element of more than six words** (the no-prose rule, asserted)
· and `#/admin/yearsetup` renders character-for-character identically to a pristine tree.

---

## SOY-3 · The file

`app.js` — build and read on `H().wb`. **One edit to shared code and no more:**

```js
// evWorkbookBuild, the extraSheets loop
- evxSheet(x.cols, x.rows || [], { width: 20 })
+ evxSheet(x.cols, x.rows || [], { width: 20, textAt: textAtFrom(x.cols, x.textCols) })
```

With no `x.textCols` the map is empty and the output is unchanged. **Calibration: build the events
workbook before and after and compare bytes.** Without it, I2 is a claim.

Start of Year passes `id · email · due · date · start · end · phone · hidden · active`.

Upload: `H().wb.readGroups` → `H().wb.toCsv` per sheet → the importer for that sheet.

**Refuses if:** a sheet's header does not match what that area was downloaded with —
`Unable to Read the {name} Sheet. Download the spreadsheet again.`

---

## SOY-4 · The three importers that do not exist

Three **new** actions, both halves, tier `admin`. None of them changes an existing action.

| New action | Writes through | Note |
|---|---|---|
| `adminImportTrainingPlan` | `adminSaveTrainingPlan`'s merge | already merges per id — a mapper, not a new store |
| `adminImportContacts` | `adminSaveContacts` | replaces from `{ contacts: [...] }` |
| `adminImportLinks` | `adminSaveLinks`, then `adminSetLinkHidden` **once with the complete map** | see I3 — tier `super`, and neither existing action is edited |

Each has the roster importer's shape: `apply:false` returns a preview and writes nothing.

**Done when:** each has a verify that applies a sheet to a seeded database and reads the store
back, plus a calibration that corrupts one row and requires a refusal.

---

## SOY-5 · Apply takes a restore point first

`app.js` — Apply Changes calls the existing snapshot action before the first importer, and names
the restore point in the result. No new mechanism; the Backup pane already saves and restores
every editable store together.

**Refuses if:** the snapshot fails. Nothing is applied without one —
`Unable to Save Changes. A restore point could not be saved.`

---

## SOY-6 · The swap, and only then

The commit that makes Start of Year real, taken **after** the screen is signed off:

- delete the `yearsetup` pane entry and `adminYearSetup()`
- `hidden` comes off `yearsetup-new`, and it takes the `yearsetup` id
- `#/admin/yearsetup` redirects — deleting a pane without one is a silent fall-through to the
  section screen, which is the defect `docs/ADMIN-DASHBOARD.md` records
- `ops/p3_yearsetup.mjs` rewritten. Its three assertions about `route`, `what` and the
  `groups:` regex are about properties this design deletes — one of them asserts every step
  carries more than forty characters of explanation, which is the old helper text as a test.
  Replacements and their calibrations are in SOY-5 of the previous queue; carry them over.
- `app:admin:ysNudge` counts sheets
- **alias rows in `key-aliases.js`, in the same commit** — rule 2 is absolute. **Four alias
  cleanly, three have no successor** — corrected 26 August, the earlier count of four orphans was
  one too many.

  | Old key | Aliases to | Why |
  |---|---|---|
  | ~~`app:yearsetup:loading`~~ | — | **CORRECTED 26 Aug: this key does not exist and never did.** Not in `app.js`, not among the 978 keys of `builtin-admintext.mjs`, not in `copy-index.js`. Its only occurrences in the whole tree are this row and `SOY-RUN.md`. An alias row exists to carry a saved override forward, and there can be no override for a key nothing ever wrote — so the row is omitted rather than written. **Three alias, not four.** |
  | `app:yearsetup:not-loaded` | `admin:soy:not-loaded` | same |
  | `app:yearsetup:not-saved` | `admin:soy:not-saved` | same |
  | `app:top:what-to-set-up-each` | `admin:soy:note` | **both are the pane's never-drawn search note. Same role, neither carries a placeholder, so the alias is safe.** |

  Three genuinely have no successor, and what an override on each would actually be worth is
  worth stating rather than assuming:

  | Orphan | Current text | What losing an override costs |
  |---|---|---|
  | `yearsetup:intro` | *"Complete the 14-step Start of Year Checklist. Progress resets July 1 and is retained by academic year."* | An edit describing a screen that will no longer exist. |
  | `app:yearsetup:open` | *"Open Page"* | A two-word button label for a control the new screen does not have. |
  | `app:yearsetup:by` | *"completed by {who}"* | Three words. It cannot alias to `app:soy:applied` — that reads *"Applied {date} by {who}"* and the placeholder sets differ, so an alias would paint an unfilled `{date}`. |

  **None of these is the case `key-aliases.js` was written to protect** — none could be the only
  copy of a sentence somebody wrote, because each describes a control that is going away.
  Check the store if you can; ship and record it in the alias header if you cannot.
- regenerate `builtin-admintext.mjs` and **assert the key count did not fall** — 941 on 26 August,
  944 after SOY-1. A regeneration from a stale tree dropped 78 on 19 August and nothing caught it.
  `ops/_probe_admintext.mjs`, which was the check for this, was **deleted** by `b16c67a`; the
  one-line count assertion in SOY-SPEC §3 replaces it until something better does.
- **`ops/_probe_q35_1.mjs` is gone too**, and with it the hand-copied pane list that
  `gates/route_manifest.mjs` RM5 compared against. Re-read that gate before assuming it still
  checks what this queue says it checks.

---

## Order

**1 → 2 → 3 → 4 → 5 → 6.** Everything before 6 is additive: at any point you can stop, and the
site is exactly what it is today plus one hidden address nobody has been given. Only SOY-6
removes anything, and it is the one commit that needs your sign-off rather than a green check.
