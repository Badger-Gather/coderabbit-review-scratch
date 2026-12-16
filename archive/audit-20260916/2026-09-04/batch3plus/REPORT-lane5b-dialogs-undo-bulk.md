# Lane 5b — what was done, what was proved, and what was not

Tree `/home/claude/w5b`, branch `lane-w5b`, base commit **`a3ca766`**. Six items, **six
commits** — item 6 was reached, so nothing was skipped.

`node ops/check.mjs` ends with `everything passed — this is worth a deploy`.

Every probe named below lives under `out/w5b/probes/` (gitignored, as `out/` is), prints
`N passed, M failed`, and exits 0 — the stdout is the result. Every one was run against a
**pristine worktree of `a3ca766`** first (`git worktree add --detach`, `node_modules`
symlinked, its own fold), so before and after are the same assertions on two trees rather
than a recollection.

---

## Before anything else: three things the brief said that the tree does not

1. **`ops/check.mjs` and every backend suite default to port 8899, and four lanes share this
   machine.** The first baseline run died on `EADDRINUSE` from `/home/claude/w4`'s run. Every
   run here since is `PORT=8905`. Nothing else was changed and no process of another lane was
   touched.

2. **The line numbers in item 2 are stale, and there are five `twoStep()` call sites, not
   four.** The brief names `~:17467, :17470, ~:18296, ~:29352`; the tree has them at
   `:17967, :17970, :18809, :30040` — and a fifth at `:33451`, the contacts editor's Remove.
   The four named were treated as the item asks. The fifth is in *Found, not fixed*.

3. **`gates/render.mjs` measures one viewport, not two.** It opens a single
   `browser.newContext({ viewport: { width: 1280, height: 1000 } })` at `gates/render.mjs:168`
   and has no width argument, so "render clean at 1280/390" cannot be produced by that gate.
   390 was measured two other ways instead: `gates/ux3.mjs` sweeps `[1280, 768, 390]` at its
   `:480`, and `out/w5b/probes/item01_dialogs.mjs` takes `PROBE_W`/`PROBE_H` and was run at
   390x844 as well as 1280x1000.

Baseline gate numbers, the comparison used throughout: parity clean · drift 16 P1 ·
coverage 265 P1 · placeholders 2 P1 · inplace 6 P1 · portready clean · security clean ·
render clean · 15 backend suites green.

---

## The six items

### 1 · Three "modal" overlays that did not trap focus (A11Y-003) — commit `253fcfd`

| | |
|---|---|
| **Reproduced** | `item01_dialogs.mjs` against the pristine tree — **12 passed, 7 failed**. `#spot-ov` had no trap at all: twelve Tabs from inside it landed on a control behind it **eleven times**, on `BUTTON#btn-edit`, `A.skip-link` and `A.wordmark`. `#search-ov` and `#popup-ov` kept Tab in with `trapTab()` and still let a control behind them take focus, which no class-toggled div can prevent. None of the three was a `<dialog>`. |
| **Fixed** | All three are native `<dialog>` opened with `showModal()`. `trapTab()` is **deleted** rather than left beside the platform's own trap. `wireNativeDialog()` routes every close request back through the overlay's own closer — `cancel` is prevented and `closeSearch`/`closePopup`/`closeWalk` runs — and a `close` listener keeps `hide` true whatever closed it. The walk's document-level capture keydown went with it: its own comment said it existed only because "this overlay is a div rather than a `<dialog>`". |
| **What is kept on purpose** | The `hide` class. Eight readers ask `#spot-ov:not(.hide)` — `gates/render.mjs`, `ux3.mjs`, `editing.mjs`, `quiz.mjs`, `rules.mjs`, `skeleton.mjs`, `ops/suite_search.mjs`, `ops/override_keys.mjs` — and `clearOverlays()` sweeps `.popup-ov:not(.hide)`. `data-route-safe` on all three, for the reason `route()`'s own comment already gave. `#spot-skip` and every `data-edit` key are unchanged, and the probe asserts the keys. |
| **The custom properties, before moving anything under a new root** | The three overlays' rules read **25** of them. Twenty-three are declared on `:root` in `tokens.css`, which is an ancestor of the top layer as much as of anything else; `--tex-grain-op` and `--tex-fleck-op` are declared on `.popup-box` itself at `intranet.css:4366`, inside the overlay. Nothing resolves differently. |
| **The user-agent sheet, undone where it would show** | `width`/`height: fit-content`, `margin: auto`, `border: solid` and `max-width` would have shrunk a full-viewport overlay to a bordered box in the middle of the screen. `::backdrop` is transparent for all three and each keeps painting its own scrim, so the walkthrough's lit rectangle is still the one thing on screen that is not dimmed — asserted, not assumed. |
| **Proof** | **19 passed, 0 failed** at 1280x1000 and again at 390x844. `gates/render.mjs` clean, 72 addresses, 2163 keys, 0 console errors. `node ops/audit.mjs --id=ux3` **78 findings (0 P0, 37 P1, 41 P2)** before and **78 findings (0 P0, 37 P1, 41 P2)** after. |
| **Mutation** | `showModal()` replaced by `setAttribute("open")` — **12 passed, 7 failed**, under "never land on a control behind the overlay" and "a control behind the overlay cannot take focus". The tag name is not what does the work. |
| **Both halves** | Single-half by nature: three elements of chrome, one stylesheet, the client code that opens them. No action added, removed or reshaped. |

### 2 · Undo instead of a second click for Hide (B-02) — commit `005b1e7`

| | |
|---|---|
| **The item's premise is false, and it was checked before anything was built** | "the server already keeps hidden rows" is not true of a shoutout. `deleteShoutout` in `netlify/actions/content.mjs` is `kvDel(hit.key)`. There is no hidden store for a shoutout and no unhide action, so "act now, unhide on Undo" — the shape every other Hide on this site has, because every other one has a Show beside it — needed a new action in both halves, which this lane may not add. |
| **What was built instead** | The undo is bought on the client, and honestly: the note leaves the list on the first press, and the call that really ends it is **held** for the length of the offer and cancelled if Undo is taken. The server sees exactly one call either way, no action changed shape, `gates/parity.mjs` has nothing to say about it. The failure direction is the safe one — a tab closed inside the window sends nothing and the note is still there, which is "not yet removed", never "removed the wrong one". The two exits the page can see flush first: `route()` and `signOutNow()`. |
| **The two area sites are behind a switched-off feature** | `AREA_OWN_CARDS = false` — his ruling of 24 August 2026, "you can just hide the card feature across all directorates", hidden and not deleted. Nobody on this build can open the editor those two Removes live in. They were changed anyway, so that unhiding the feature does not bring the old second click back with it. |
| **Reproduced** | `item02_undo.mjs` against the pristine tree **with `AREA_OWN_CARDS` flipped to true in that copy** — **8 passed, 12 failed**. One press armed the button, the note stayed on the list, and there was no Undo anywhere on any of the three. |
| **Proof** | The same probe here — **22 passed, 0 failed** with the area editor switched on in a copy of this tree, **15 passed, 0 failed** as the build ships. It posts a shoutout through the real form, hides it, takes the Undo, and asks again after a navigation; then hides it, takes no Undo, and asks again **after a reload**, which throws the held call away with the tab — so a note still missing is one the store lost. The announcements Remove still arms, still reads Confirm on the second press, still offers no Undo. |
| **Mutation** | `shoutFlush()` dropped from `route()` — **14 passed, 1 failed**, under "taking no Undo and leaving the page really hides it". |
| **The toast** | `.toast` is `pointer-events:none` so it can never take a click meant for the page beneath; `toast-act` turns that on for one toast and off again with it. The message and the Undo sit inside the element that is already `role="status" aria-live="polite"`. Six seconds rather than 2.6. The button is 44px (`--target-min`), white on `--charcoal`, and underlined. |
| **Both halves** | Single-half by nature: one stylesheet and the client code that draws three lists. `deleteShoutout` is called with the same body as before. |

### 3 · Bulk actions on the People and Training lists (B-03) — commit `ad44a1f`

| | |
|---|---|
| **Reproduced** | `item03_bulk.mjs` against the pristine tree — **0 passed, 10 failed**: 0 ticks for 49 people and 0 for 5 trainings, and no bar on either pane. |
| **Fixed** | A checkbox per row on both lists and a bar that appears only when something is ticked, reading "3 selected". People: Assign Training · Set Directorate · Deactivate. Training: Assign · Waive. |
| **No new server action** | Each bulk action is the same per-row action looped — `adminSavePerson`, `adminAssignTraining`, `adminSetActive`, each already reachable one row at a time from a person's own screen. No file under `netlify/` is touched except the regenerated `builtin-admintext.mjs`, whose diff, read key by key, is **31 added and nothing removed or changed**. |
| **The one pane shape** | The page-level action on the title row is untouched; the bar is contextual. On People the head tick takes everything the **filter is showing**. On Training the selection deliberately survives a filter press, because "3 selected" has to mean three or pressing a chip silently changes what is about to happen. |
| **The undo is the prior value, read before the write** | Not the opposite of what was just done: un-assigning is not the inverse of assigning for somebody individually exempt beforehand, and "not that directorate" is not a directorate. Each action reads what each row held first and Undo writes those values back through the same action. Deactivate is the exception the item names — it confirms, saying how many and what it does to them, and offers no undo. |
| **Sequential, not parallel** | `ops/p2_smoke.mjs` already runs at the limiter's ceiling (`personPerMinute: 240`); forty requests in one instant earns the site's own "receiving requests faster than a person can make them", which reads as a defect to whoever pressed the button. One at a time, in order; a refusal is counted and the rest still run; the sentence afterwards is failed-action-then-recovery carrying the refusal the server sent. |
| **Proof** | **27 passed, 0 failed.** Three people are selected **by keyboard alone** — focus a tick, Space, Tab to the next row's tick, Space — the bar reads "3 selected", Set Directorate moves all three, and Undo puts each one back to the directorate **it** had. Three trainings are assigned to one person and `trainingPlan` is asked afterwards: all three are in that person's own `add` list, and Undo takes all three off. Deactivate opens a confirm reading "Suspend 1 account? They cannot sign in until each one is reactivated." with Cancel and Suspend, and no undo. |
| **What the probe does NOT do, and why** | It does not watch the wire for "no new action". On the folded preview there is no wire: the Mock answers in process, and the admin panes call `app.js`'s own `api()` rather than the `BSI.host` bridge a probe can wrap — a listener there records **nothing** and reads green while proving nothing. It was measured and removed for exactly that reason. The claim rests instead on reading the result back out through the actions that already existed, on `gates/parity.mjs` unchanged, and on the diff. |
| **Mutation** | The directorate undo made to write the picked value instead of the captured one — **26 passed, 1 failed**, under "Undo puts each row back to the directorate it had", reporting `["Business Development" x3]` against `["Advisor","Badger SPILL","Badger SPILL"]`. |
| **ux3** | 78 findings (0 P0, 37 P1, 41 P2) — the baseline numbers, so the tick column and the bar add no 2.5.8 target and no contrast finding. |

### 4 · The ten remaining "Loading…" placeholders (R-16) — NOT REPRODUCED AS BRIEFED — commit `477c07f`

`grep -n "Loading…" repo/assets/js/app.js` does return **10**, and **every one of the ten is
inside a comment** recording that the word was already taken out — at `:11579, :12181, :14783,
:15721, :15838, :15863, :16787, :17737, :26962, :26982`, each a note under D5's standing rule
saying which paragraph went and why removing it was most of the fix (`skelSlot()` arms only on
an empty element, so a grey sentence sitting in the box was what stopped the shimmer). The
loading-states plan the item asks for had already been carried out. Nothing there was changed.

**One live placeholder was found**, by asking the rendered page instead of grepping one file:
`repo/assets/js/pages/events.js` drew `<p class="muted">Loading…</p>` in the version fold at
the foot of the events file pane.

| | |
|---|---|
| **Reproduced** | `item04_loading.mjs` against the pristine tree — **5 passed, 6 failed**; the held fold read "Loading…", carried no slot, no shapes, and 49px. |
| **Fixed** | `components.skelSlot("ev-versions", { kind: "line", lines: 3 })`. |
| **Proof (hold and release)** | **11 passed, 0 failed.** The hold goes **on the bridge** — `BSI.host.api`, which is how the events module reaches the server — because the framework's `fetch` shim does not apply to a call that never touches the wire on the folded preview. Held: three shapes, `aria-busy`, `aria-hidden`, **no text at all**, and 96px of reserved height where the sentence was 49px. Released: the answer paints and the slot is gone. It then walks nine addresses and asserts the word appears in no visible text. |
| **Mutation** | The paragraph put back in place of the slot — **5 passed, 6 failed**, under "while the wait is on, the fold shows the skeleton and not a word". |
| **Four more strings contain the word and are left** | Each is a **status sentence in a live region**, not a placeholder standing in for content. `app:route:loading-page` is the route skeleton's own visually-hidden `role="status"` line, which deliberately names the page — "Loading Home", because "Loading…" announces as nothing useful, which `app.js:11579` already says. `app:resver:reading` sits in `#rsv-msg` with the shimmer **already armed** on `#rsv-preview` one line below. `app:import:checking`, `app:adminNotice:sheetChecking` and `app:adminSignin:ips-checking` are the same shape. Taking the sentence away would take the announcement with it. |
| **`gates/skeleton.mjs`** | 8 findings (0 P0, 1 P1, 7 P2), 43 of 43 addresses measured, 36 painting a stand-in — **identical on the pristine tree**. |

### 5 · A gloss on first use (UX-TERM) — commit `dda7513`

**Measured first, on the rendered site rather than in the source.** `item05_gloss.mjs` walks
Home, all six area pages and Help and reports the first visible occurrence of each word:

| term | first read | what was beside it |
|---|---|---|
| Directorate | `#/home`, the heading over the six team cards | nothing saying what one is |
| Badger SPILL | `#/home`, an area card | the registry's own sentence, directly under the name |
| PSG | nowhere on Home or any area page | — |
| Tidy | nowhere on Home or any area page | — |
| Restore point | nowhere on Home or any area page | — |

and **none of the five was on the Help page**, in any form.

| | |
|---|---|
| **Reproduced** | **5 passed, 9 failed.** |
| **Fixed** | Help gets all five, one sentence each, in **two** sections: "What the Words Mean" in Common Questions for the three a member meets, and "What the Admin Words Mean" in the director half for the two only a director ever sees. The site gets **one** gloss — the only first use on Home or an area page that had nothing beside it. |
| **A parenthesis, not an `<abbr title>`** | A title attribute is a hover: a phone cannot reach it, a keyboard cannot reach it, and screen readers announce it inconsistently. That is the same objection as "colour never carries meaning alone", one channel over. The bracket after the Directorates heading is read by everybody, is its own copy key so a director can rewrite or empty it without touching the heading, and sits at 14.4px in `--muted`, which `tokens.css` records at 7.6:1 on white. |
| **Every sentence checked against the code before it was written** | Six areas in `modules/registry.json` and one page each in `gates/routes.json`; assignment by directorate is `trnAsnApplies()`/`ASN.areas`. "PSG slot" is the roster field's own label and `psgSlotLabel()` renders it as a day and a time. **Nothing in this repository says what the letters SPILL stand for**, so the gloss does not claim an expansion. Tidy's sentence is `adminTidyRoster`, which re-reads only the `term`, `phone` and `slot` fields, returns `from`/`to` for each, and writes nothing without `apply` and `only`. The restore-point sentence is `adminSnapshotSite`/`adminRollbackSite`, where a restore is itself recorded as a new version and `VER_KEEP` bounds how many are kept — so it says "the most recent" and carries no number. |
| **No sentence under a control** | `docs/WORK.md`'s ruling of 14 August struck those in Admin and rewrote five titles instead; Tidy the Roster and Restore Points and Downloads are two of the five. The explanation belongs on Help, which is where this put it. |
| **Proof** | **14 passed, 0 failed.** |
| **Mutation** | The Home gloss and both Help sections removed — **5 passed, 9 failed**. |
| **The copy gates** | coverage 265 P1, placeholders 2 P1, inplace 6 P1 — unchanged; and `gates/editable.mjs` **11 findings (0 P0, 4 P1, 7 P2)** over 63 routes here against the **identical** 11 findings on the pristine tree (1050 controls against 1047, the three new bulk controls). |

### 6 · A command palette on the rebuilt search overlay (B-08) — commit `61d9611`

Items 1–5 left room, so it was built — on top of item 1's overlay rather than beside it.

| | |
|---|---|
| **Reproduced** | `item06_palette.mjs` against the pristine tree — **1 passed, 13 failed**; the chord did nothing at all. |
| **Fixed** | Cmd-K / Ctrl-K opens the same overlay. A director gets Post an Announcement, Add a Person and Open Admin > People, ahead of the page hits, filtered by the same words as everything else. |
| **The tier is not retyped** | Each row names a **pane id** and is drawn only if that pane comes back from `navPanes()` — the filter the admin rail and the admin search already run on. The address is the pane's own route, never a literal. A pane that becomes super-only later takes its row with it. |
| **A second door, never the only one** | The visible search button is untouched; `/` is unchanged; a member gets search with no action rows. The modifier is the whole reason for a second shortcut — `/` cannot be pressed while somebody is typing and this can, which the probe drives with half a title already in the announcement form. |
| **Proof** | **14 passed, 0 failed**, asking the tier question from **two accounts**: the demo super admin gets exactly three rows pointing at three admin addresses, one of which is pressed and lands on `#/admin/announce` with the overlay shut behind it; the demo member, signed in from an emptied browser, gets the same overlay, six rows, and none of them an action. |
| **Mutation** | The `isAdmin()` guard removed and `allPanes()` put in place of `navPanes()` — **12 passed, 2 failed**, under "a member is offered no action rows at all", which reported all three rows on a member's screen. |
| **Regression** | `item01_dialogs.mjs` re-run against this change — 19 passed, 0 failed. |

---

## `unverified`

**Nothing in this lane spans the Mock and the server.** Every one of the six items is
single-half by nature and each commit says so under its own name: three elements of chrome and
a stylesheet (1), one stylesheet and three client lists (2), three existing actions looped from
the client (3), one client render (4), one data file and one line of Home (5), one renderer and
one keydown (6). No `netlify/actions/*.mjs` file was opened for editing, no action was added,
removed or reshaped, and `gates/parity.mjs` reports 0 P0 and 0 P1 on both trees.

Three things are worth naming as **unproven** rather than unverified:

1. **Nothing was driven against the deployed site,** and `ops/check.mjs --live` was not run and
   must not be. Everything here is the folded preview or `ops/dev.mjs` on a throwaway PGlite
   database.
2. **`gates/rules.mjs`, `gates/roundtrip.mjs`, `gates/quiz.mjs`, `gates/integrity.mjs` and
   `gates/route_manifest.mjs` were not run.** None is in tier 1. `render`, `ux3`, `skeleton`,
   `editable` and `editing` were, and all five are either clean or numerically identical to the
   pristine tree.
3. **The two area-card sites in item 2 cannot be exercised on a shipping build.** They are
   behind `AREA_OWN_CARDS = false`. They are proved on a copy of this tree with that one
   constant flipped, which is the only way to reach them, and that is a weakened guard rather
   than a measurement of what ships.

---

## Decisions I made for you, and how to reverse each

1. **A shoutout's Hide holds the delete for six seconds instead of unhiding afterwards.** The
   item assumed an unhide existed; `deleteShoutout` is `kvDel`. The alternative that keeps the
   record — a `hidden` flag on the shoutout row plus an unhide path — is a server change in
   both halves and this lane may not make one.
   *Reverse:* in `repo/assets/js/app.js`, make `shoutHide()` call `shoutCommit(id)` straight
   away and drop the toast's undo. Or build the hidden store, which is the better answer and is
   in *Found, not fixed* #1.

2. **The two area-card `twoStep()` sites were changed although nobody can reach them.** They sit
   behind `AREA_OWN_CARDS = false`.
   *Reverse:* restore the two `twoStep(...)` calls at `[data-acdel]` and `[data-atdel]`. The
   feature is off either way; the difference is only what happens if it is ever switched on.

3. **The fifth `twoStep()` site — the contacts editor's Remove — was left alone.** The item
   named four sites, and that one sits inside the contacts editor lane w6 owns.
   *Reverse:* apply the same shape as the two area sites; it is a local splice in an unsaved
   list, so the undo is the row put back at its index. Coordinate with w6 first.

4. **`trapTab()` was deleted rather than kept beside `showModal()`.** Two mechanisms answering
   one question is the second copy this repository keeps paying for.
   *Reverse:* restore the function and call it from `openDialog()`. It changes nothing while
   `showModal()` is there.

5. **The three overlays keep their own scrim and get a transparent `::backdrop`.** Moving the
   scrim onto `::backdrop` would have changed the measured colour behind every control in them,
   and would have dimmed the walkthrough's lit rectangle — the one thing the spotlight exists
   to keep undimmed.
   *Reverse:* delete the `::backdrop{background:transparent}` rule and the elements' own
   `background`, and re-measure the contrast sweep afterwards.

6. **Bulk "no new server action" is proved by reading the store back, not by watching the
   wire.** A bridge listener records nothing on this rig and would have read green while
   proving nothing.
   *Reverse:* drive the same probe against `ops/dev.mjs` with the published build, where there
   is a wire to watch.

7. **A first-use parenthesis, not `<abbr title>`.** Reasoning in item 5.
   *Reverse:* delete the `.sh-gloss` line from `renderHome()` and wrap the heading in an
   `<abbr title>`; a mouse will then be the only way to read it.

8. **The Help glossary is two sections, not one.** Tidy and Restore point are director words
   and would be noise in a member's Common Questions.
   *Reverse:* move the `a-words-mean` entry from `admin` into `sections` in
   `repo/modules/help.json`.

9. **The three now-unused confirm keys were kept, not deleted** —
   `app:paintShoutouts:confirm`, `app:paint:confirm`, `app:paint:confirm-2`. Same treatment
   `app:adminPeople:account` already has: an override a director saved against one of them
   survives.
   *Reverse:* delete them from the copy sheet; anything saved under them goes with them.

10. **The palette lists three actions, hard-named by pane id.** Deriving one row per pane from
    `ADMIN_PANES` would have put twenty rows above every search result.
    *Reverse:* map `navPanes()` in `paletteFor()` instead of filtering `PALETTE` by it.

---

## Found, not fixed

1. **`deleteShoutout` deletes, and the button says Hide.** D17 renamed Delete to Hide on
   14 August 2026; the action underneath is still `kvDel(hit.key)` in
   `netlify/actions/content.mjs`. Every other Hide on this site has a Show beside it. This is
   the only control on the site whose word and whose behaviour disagree about whether a record
   survives, and item 2's undo is a six-second client-side mitigation of it, not a fix. The fix
   is a `hidden` flag on the shoutout row in both halves plus an unhide path — one small action,
   and it belongs to whoever owns `content.mjs`.

2. **A fifth `twoStep()` site nobody has counted.** `repo/assets/js/app.js` `:33451`, the
   contacts editor's Remove, sitting between Move up and Move down. It is a local splice in an
   unsaved list, exactly like the two area sites, so the same one-press-plus-Undo fits it
   exactly. Left because the item named four and because it is inside w6's contacts editor.

3. **`AREA_OWN_CARDS = false` strands a whole editor.** Two `twoStep()` sites, a card editor, a
   section editor, `armAreaOwn()`'s fetch and `paintAreaOwn()`'s whole director branch are
   behind a constant switched off on 24 August. Hidden and not deleted was his own ruling, so
   it stays — but it is worth him knowing that four items in three briefs have now been written
   against code no member or director can reach.

4. **`gates/render.mjs` measures 1280 only.** Two briefs have now asked for "render clean at
   1280/390" and the gate has one viewport, at `gates/render.mjs:168`. Either it takes a width
   list the way `ux3.mjs` does at its `:480`, or the phrase stops being used about it. This is a
   gate change and belongs to the lane that owns `gates/`.

5. **`ops/check.mjs` hardcodes port 8899 with a `PORT` override and no lock.** Four lanes on one
   machine collide on it, and the failure — `EADDRINUSE` inside a spawned rig — surfaces as
   "the local rig stopped", which reads as a defect in the tree rather than as a busy port. One
   line naming the port in that error would have saved a run.

6. **The Help glossary is not reachable from the words it explains.** A member who meets "PSG"
   on a roster export, or "Restore point" on an admin tile, has to know that Help has a
   glossary. A link from each first use is the obvious next step and is more surface than
   UX-TERM asked for.

7. **`gates/skeleton.mjs` reports `P1 [SK3] #/events/weekly — shape "events"` on both trees.**
   Pre-existing, unchanged by this lane, and not in tier 1.

8. **The demo member `demo@wisc.edu` carries `mustChange: true`,** so every probe that signs in
   as a member gets the starting-password prompt over the page. It did not interfere here
   because `pw-dlg` is `data-route-safe` and closes on Escape, but any future probe driving a
   member's screen has to dismiss it first, and nothing says so anywhere.

---

## The state of the tree

- `node ops/check.mjs` ends `everything passed — this is worth a deploy`. Tier-1 numbers:
  parity clean · drift **16 P1** · coverage **265 P1** · placeholders **2 P1** · inplace
  **6 P1** · portready clean · security clean · render clean — every one identical to the
  baseline. Backend suites 15 of 15 green.
- Tier-2 gates run here: `ux3` 78 findings (0 P0, 37 P1, 41 P2), the same as the baseline ·
  `skeleton` 8 findings (0 P0, 1 P1, 7 P2), identical on the pristine tree · `editable`
  11 findings (0 P0, 4 P1, 7 P2), identical on the pristine tree · `editing` **77 passed,
  0 failed**.
- `git status` shows only `MAP.md` modified. `preview/` and `public/` are gitignored and were
  rebuilt after the last edit. `MAP.md` was regenerated locally with `python3 tools/make_map.py`
  so the document check passes, and is deliberately **not** committed.
- `git format-patch a3ca766..HEAD -o /home/claude/w5b/out/w5b/patches` — **6 patch files**.
- Nothing was pushed, deployed or installed. Nothing outside `/home/claude/w5b` was written
  except the session scratch directory, which holds the pristine worktree, the two
  `AREA_OWN_CARDS`-flipped probe roots and the commit messages.
