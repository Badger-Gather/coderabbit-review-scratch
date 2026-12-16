# Lane F3 — the admin screens the review found broken, and the safety nets that were not safe

**Tree:** `/home/claude/f3` · branch `lane-f3`
**Base commit:** `0b5b11e66f2bbcb63892caac340a76af23e94e2e` — *"Base: integration tip 1b527e4"*.
The brief names `1b527e4`; that object does not exist in this clone (`git cat-file -t 1b527e4`
→ *not a valid object name*), and `0b5b11e` is the only commit before mine on either branch and
says in its own subject that it is that tip. Every patch is cut from `0b5b11e..HEAD`.

**Six commits, one per item, newest last:**

| | commit | item |
|---|---|---|
| 1 | `7d112d7` | finding 3 — the bulk checkbox and the `.trn-row` grid |
| 2 | `7adf1fd` | finding 12 — bulk Deactivate and the acting director |
| 3 | `b4ec05d` | finding 10 — the wizard draft deleted before the write |
| 4 | `477bd47` | finding 15 — the silently truncated resumed draft |
| 5 | `87bb71c` | findings 11 and 18 — the toast's expired Undo |
| 6 | `7a2933c` | finding 17 — the Ctrl-K palette's empty subtitle |

**Final check:** `node ops/check.mjs` — 40 checks, 0 FAIL, last line
`everything passed — this is worth a deploy` (`out/f3/evidence/00-final-check.txt`).
`python3 tools/make_map.py --html` was run locally first (448 tracked files) and its `MAP.md` is
left **uncommitted**, as the brief requires.

**Patches:** 6, in `out/f3/patches/`.
**Probes:** `out/f3/probes/` (six, plus `_harness.mjs`). **Evidence:** `out/f3/evidence/`.
Neither is committed — the brief forbids committing `out/`.

---

## How each item was proved

Every one of these was found by a person looking at a screen, so every one is measured by
rendering it: a Playwright probe per item, driven through the real controls, at the four widths
`gates/routes.json` walks (390 · 768 · 1024 · 1280), signed in as a **super**
(`director@wisc.edu`) and as a **plain director** (`wrenpemb@wisc.edu`) wherever the two could
differ. No fix was judged by reading the CSS or the source.

A member cannot reach any of these screens, so "as a member" is not a case that exists for items
1–5; the third account (`volunteer@wisc.edu`) reaches none of them. Item 6's palette is the one
place a member and an admin differ, and `paletteFor()` returns nothing at all for a member —
which is why that probe drives an admin session.

---

### Item 1 — the bulk checkbox breaks the `.trn-row` grid (finding 3, BLOCKING) · `7d112d7`

**Reproduced.** `out/f3/probes/p1_trnrow.mjs`, first row of `#/admin/training`, both accounts,
identical numbers. At 768/1024/1280 the row laid out **two** grid rows where the template
declares one, `.trn-acts` landed in a 56px cell its own controls overflowed by **70px**, and the
row grew from 78px to **150px**. At 390 the training title's cell was the **56px** icon column
and the title's own text box overflowed it at 66.5px.
Before: `out/f3/evidence/01-trnrow-BEFORE-{super,director}.txt`.

**Fixed.** `trnRow()` asks for a new `.trn-row-sel`, which declares four columns
(`min-content var(--trn-pick) minmax(0,1fr) auto`) and three at ≤767px. `min-content`, so the
column is the checkbox's own 24px target and no width is typed. `.trn-sel` loses its
`padding-right` — the row's column gap separates the tick from the tile now, and the padding was
costing the title 10px at 390. The other two shapes that use `.trn-row` — `modvisRow()` and
`.trn-row-plain` — carry no tick and still declare three columns, which is why this is a class
the row asks for rather than a change to `.trn-row`.

**Proof.** The title's measured cell width, before → after:
390 `56.0px → 162.8px` · 768 `376.7 → 315.5` · 1024 `376.7 → 282.5` · 1280 `376.7 → 378.5`.
Declared grid rows 2 → 1 above 767px (2 is the declared shape at 390). `.trn-acts` overflow
+70px → 0. Row height at 1280 150px → **78px**, which is what it measured before the bulk tick
landed. After: `out/f3/evidence/01-trnrow-AFTER-{super,director}.txt`.

**Mutation.** Both `.trn-row-sel` declarations deleted from `training.css`, refolded: the probe
reddens under `P1 TRN-ROW-GRID` with all three original verdicts back
(`out/f3/evidence/01-trnrow-MUTATION.txt`).

**Both halves.** Client only — CSS and one class name. No server action, nothing to match.

---

### Item 2 — bulk Deactivate never excludes the actor (finding 12) · `7adf1fd`

**Reproduced.** `out/f3/probes/p2_bulkoff.mjs`. As a plain director, "Select everyone shown"
ticks 6 of 6 rows **including the actor's own**; the confirm lists *Wren Pemberton* first and
never says the reader is in it; after Suspend the actor's own row carries the suspended mark and
its button reads "Reactivate" — at all four widths, toast "6 suspended."
(`02-bulkoff-BEFORE-director.txt`). As a super the confirm is equally silent, and the actor
survives only by accident: Demo Director is last in roster order and by then is the last active
super, so the Mock's own last-super guard refuses that one row — 48 of 49 suspended
(`02-bulkoff-BEFORE-super.txt`).

**The Mock was hiding the rest of it, and that is part of this commit.** The server's
`adminSetActive` runs `DELETE FROM sessions WHERE username = u`, so the account it suspends has
no session on the next request. The Mock's token gate asked only whether the account *row*
existed, so a suspended account went on working in the preview — and in every check that reads
it. With the Mock told the truth (`02-bulkoff-BEFORE-director-honestmock.txt`) the whole finding
appears: the run reaches the actor's row first, the next call answers `auth:true`, and the page
is at `#/signin` in **every one of 70 samples taken 50 ms apart**, with **5 of the 6 rows never
written** and "Unable to change 5 of 6. Your session ended." on screen.

**Fixed.** Three changes. (a) `peopleBulkOff()` drops the acting account before it asks; if that
leaves nothing it says so and writes nothing. (b) `selRun()` reads the acting username before the
first write and compares after every one — the run **stops** when it changes, and the callers do
not repaint the roster over whatever screen the sign-out landed on. (c) the Mock's token gate
refuses an inactive account, the way `login` and `resume` already did.

**Proof.** After, both accounts, all four widths: the confirm reads "Suspend 5 accounts?" plus
"Your own account is not in this list. Nobody can suspend the account they are signed in with.";
5 of 6 suspended; the actor's row still reads "Suspend"; the hash stays `#/admin/people`; 0 of 70
samples on `#/signin`; the sentence afterwards is "5 suspended. Your own account was left as it
is." (`02-bulkoff-AFTER-{director,super}.txt`).

**Mutation.** (a) exclusion removed, guard kept: reddens under `P1 BULK-OFF-ACTOR`, and the guard
is visible doing its job — "Stopped after 2 of 5. The account doing this is no longer signed in,
so the remaining 4 were left as they were." (`02-bulkoff-MUTATION-a-exclusion-removed.txt`).
(b) both removed — the shipped defect — 5 of 6 abandoned at the sign-in screen
(`02-bulkoff-MUTATION-b-guard-and-exclusion-removed.txt`).

**Both halves.** No server change: `netlify/actions/people.mjs` already behaves this way, and the
Mock was brought up to it. `gates/parity.mjs` — 2 findings (0 P0, 0 P1, 2 P2), byte-identical to
the same run on the base commit; both P2s are pre-existing orphan actions. Four new copy keys,
all inside the ADMIN-TEXT region, so `netlify/lib/builtin-admintext.mjs` was regenerated and
committed with its source: `app:adminPeople:bulk-off-skip-self`, `:bulk-off-only-you`,
`:bulk-off-done-self`, `app:bulk:stopped` — added 4, removed 0, verified by diffing the two maps.

---

### Item 3 — the wizard draft deleted before the write is confirmed (finding 10) · `b4ec05d`

**Reproduced.** `out/f3/probes/p3_wizdraft.mjs`, two measurements per width.
**A** — the real announce wizard driven through its five steps and posted; the draft is read at
the instant `onApply` is entered, with the click and the read in one synchronous block, so this
is its state while the write is in flight: **"draft already deleted"**, every width, both
accounts. **B** — the component under a caller whose `onApply` resolves `false`, which is what
`annWizPost` does on a refusal: **draft kept after the refusal = false**.
(`03-wizdraft-BEFORE-{super,director}.txt`.)

**Fixed.** `handOff()` calls the caller *first*. A promise means "wait for me" — the draft goes
when it resolves to anything but `false`, and stays when it resolves `false` or rejects. Anything
else, including nothing, drops it exactly as before, which is right for the three list panes
(links, resources, contacts): their `onApply` hands the row straight to the pane the director is
standing in. A caller that throws keeps its draft. `annWizPost` and `apFinish` now return their
promise and resolve `false` on refusal — and so do the one-line wrappers at the call sites, which
is the half that actually carries it.

**Proof.** After: A "draft still there" at all four widths, both accounts; "once the post landed:
draft present = false", so nothing piles up. B "draft kept after the refusal = **true**" at all
four widths. (`03-wizdraft-AFTER-{super,director}.txt`.)

**Mutation.** `dropDraft()` put back ahead of the hand-off in `applyAll()`: reddens under
`P1 WIZ-DRAFT-EARLY` with both original verdicts (`03-wizdraft-MUTATION.txt`).

**Both halves.** Client only.

---

### Item 4 — a resumed draft silently truncated at 2,000 characters (finding 15) · `477bd47`

**Reproduced.** `out/f3/probes/p4_drafttrunc.mjs` types **3,107 characters** of body into the
announce wizard's step 3, presses Next (which is what writes the draft), closes the dialog, and
reopens the wizard. Every width, both accounts: the draft kept **2,000**, lost **1,107**, and the
banner read *"Your unfinished answers are back. Discard Draft starts again."* in `.msg-ok` —
a positive claim of completeness over text cut mid-tag.
(`04-drafttrunc-BEFORE-{super,director}.txt`.)

**Fixed** by the contract's second option, because the first is not available: `savePrefObject`
caps every string at the same 2,000 in **both** halves, and the whole draft row still has to fit
`WIZ_DRAFT_MAX`, so raising the client cap alone would buy nothing. `wizDraftPlain(state, cut)`
now records one entry per field it shortened — strings and lists, against declared
`WIZ_FIELD_MAX` / `WIZ_LIST_MAX` / `WIZ_LIST_ITEM_MAX` rather than numbers typed at the slice.
`BSI.drafts` stores it beside the draft **only when there is one** and hands it back through
`cut(key)`; `components.wizard()` reads it once on restore through an optional `draftCut()`.

**Proof.** After, every width, both accounts, the banner is `.msg-warn` and reads *"Your
unfinished answers are back, but one of them was too long to save and is missing its ending.
Check it before you finish."* — singular and plural are two sentences, not one with an "s". It
sits in the live region the wizard already announces, so it is read out too. The probe's third
measurement proves the warning cannot creep: **a draft that fitted still gets the plain `.msg-ok`
confirmation**, before and after. (`04-drafttrunc-AFTER-{super,director}.txt`.)

**Mutation.** The one line that records the cut removed from `wizDraftPlain`: reddens under
`P1 WIZ-DRAFT-SILENT-CUT` (`04-drafttrunc-MUTATION.txt`).

**Both halves.** Client only. No cap was raised or moved — see *CONTRACT.md* below.

---

### Item 5 — the toast's Undo is never removed (findings 11 and 18) · `87bb71c`

**Reproduced.** `out/f3/probes/p5_toastundo.mjs` runs the real bulk Set Directorate on two roster
rows and waits 7.5 s, past the 6 s offer. Both accounts, all four widths: the button is **still
in the document**, `#toast` still holds **1** button, the keyboard **can** focus it, and pressing
it **silently put both rows back** ("Business Development, Business Development" →
"Advisor, Badger SPILL"). Computed style of the toast at that moment: `opacity=0 display=block
visibility=visible pointer-events=none` — which is exactly why opacity was never enough.
(`05-toastundo-BEFORE-{super,director}.txt`.)

**Fixed.** `toastHide()` removes the button; the six-second timer *is* `toastHide`; and the
button's own handler is guarded so one press ends the offer before the write runs.

**Proof.** After, both accounts, all four widths: in the document = false, buttons inside
`#toast` = 0, focusable = false, rows unchanged. And the probe's second measurement guards the
other direction: Undo pressed **inside** the six seconds is still offered and still puts the two
rows back, before and after the change. (`05-toastundo-AFTER-{super,director}.txt`.)

**Mutation.** The timer put back to removing the two classes: reddens under `P1 TOAST-UNDO-STALE`
with all three original verdicts (`05-toastundo-MUTATION.txt`).

**Both halves.** Client only.

---

### Item 6 — Ctrl-K paints an empty subtitle on every non-admin route (finding 17) · `7a2933c`

**This one cannot be proved against the folded preview, and that is the finding's own point.**
`repo/` keeps the real literal as `edt()`'s second argument; `ops/publish.mjs` rewrites every
built-in inside the ADMIN-TEXT region to `A("<key>")` in the **published** bundle, and `A()`
answers `""` until `ensureAdminText()` has run — which only happens on arrival at an admin
address, while ⌘K fires everywhere. Confirmed in the built file before touching anything:
`public/assets/v/…/js/app.js` carries both `title: edt("app:top:announcements",
A("app:top:announcements"))` and `sub: tcHead(p.title)`.

**Reproduced.** `out/f3/probes/p6_palette.mjs` serves the real `public/` build over http on
**127.0.0.1:8903** and drives it with a session placed in `sessionStorage` before the first
frame. Its `/api` implements exactly one action — `adminText`, from
`netlify/lib/builtin-admintext.mjs` — and answers `ok:false` for everything else. That single
action is what makes `#/admin/people` a **control** rather than a coincidence. Four widths ×
four addresses: `#/home`, `#/account` and `#/people` each painted **three
`<span class="muted"></span>` with nothing in them, 0px tall** — 12 empty elements per width —
while `#/admin/people` correctly showed "Announcements" / "Add an Account" / "People".
(`06-palette-BEFORE.txt`.)

**Fixed.** `rowHTML()` renders the subtitle element, and the `<br>` before it, only when there is
a subtitle. The guard is on `rowHTML` rather than on the palette because a page hit whose passage
comes back empty has exactly the same shape.

**Proof.** After: 0 empty elements at every width and every address; the three row titles
unchanged; `#/admin/people` still shows its subtitles. (`06-palette-AFTER.txt`.)

**Mutation.** The guard removed and `public/` rebuilt: reddens under `P1 PALETTE-BLANK-SUB`,
listing all twelve route-and-width combinations again (`06-palette-MUTATION.txt`).

**Both halves.** Client only, no new copy key.

---

## unverified

- **Nothing was run against the deployed function or a real Postgres.** Every statement about
  server behaviour — `adminSetActive` deleting sessions, the router authorising from the session
  row, `savePrefObject`'s 2,000-character cap, `adminPostAnnouncement`'s 6,000 — comes from
  reading `netlify/actions/*.mjs` and `netlify/functions/api.mjs`. The Mock is what actually ran.
- **The admin pane painted *over* the sign-in form (finding 12) was not reproduced.** Every Mock
  call resolves inside one tick, so the repaint and the sign-out land in the same frame; 0 of 70
  samples taken 50 ms apart caught both on screen at once. The abandonment and the sign-out were
  reproduced. On the deployed site, with a round trip between them, the finding's ordering is the
  one to expect.
- **Item 3's refusal branch was exercised on the component, not through a refused server call.**
  Nothing reachable from the announce wizard makes the Mock refuse a post the wizard's own
  `validate()` has already passed — the picture step calls the same `checkAnnouncementImage()`
  the Mock does — and the preview has no network to interrupt. The probe therefore measures the
  order directly (the draft's state at the instant `onApply` is entered, which is what the rule
  is about) and drives a refusal through `BSI.components.wizard()` with an `onApply` that
  resolves `false`, which is exactly what `annWizPost` now does.
- **The three list-pane wizards (links, resources, contacts) were not driven.** Their `onApply`
  returns nothing, so `handOff()` drops the draft as it always did; that is by reading, not by
  measurement.
- **Screen readers.** Focusability, DOM presence and live-region text were measured; no assistive
  technology was run.
- **Chromium only**, one engine, headless, at four widths.
- **Item 6's probe ran against a stub `/api`.** Only `adminText` answers; the published bundle's
  behaviour under the real function is unverified by me.
- **One `gates/render.mjs` run died mid-walk** when its browser was killed (60 `P0 NAV` findings,
  all "Target page, context or browser has been closed", 390 and 768 having completed 66/66
  clean). Re-run immediately afterwards: clean. Four other lanes were driving browsers on the
  same machine. Every render result quoted here is from a run that completed.
- The other lanes' trees (`/home/claude/f1`, `f2`, `f4`, `f5`) and `/home/claude/w` were not
  touched, read or run.

---

## Decisions I made for you, and how to reverse each

1. **I made the Mock refuse a suspended account's session** (item 2), because without it the
   preview says a deactivated person can go on using the site, which is why this finding could
   not be seen here. It is the Mock catching up with `netlify/actions/people.mjs`; no server
   change. *Reverse:* drop `|| s.users[u].active === false` from the token gate in `app.js`.
2. **Only Deactivate excludes the actor.** Set Directorate and Assign Training are legitimate on
   your own row, so they still include it; `selRun`'s identity guard is what covers them.
   *Reverse:* apply the same `targets` filter in `peopleBulkDir` and `peopleBulkAssign`.
3. **The draft contract is "hand back a promise", not a flag** (item 3). It needs no new option
   and no caller has to remember anything, but a caller that forgets to `return` gets the old
   behaviour silently — which is exactly the bug I hit while writing it. *Reverse:* replace
   `handOff()` with an explicit `o.apply.confirms: true` and a `done()` callback.
4. **The truncation is reported, not prevented** (item 4). Raising the client cap alone changes
   nothing, and raising `savePrefObject`'s would be a server change in both halves and a new row
   in `CONTRACT.md` that every other lane inherits. *Reverse:* raise `WIZ_FIELD_MAX` here and the
   2,000 in `netlify/actions/content.mjs` and the Mock together, raise `WIZ_DRAFT_MAX` under
   `savePrefObject`'s own ceiling, and append the row.
5. **Ctrl-K renders nothing rather than fetching the admin text** (item 6), which is what the
   brief asked for. The alternative is to call `ensureAdminText()` from the ⌘K handler for an
   admin, which would restore the subtitle at the cost of a request on a non-admin route — and
   that seam belongs to another lane. *Reverse:* add `if (isAdmin()) ensureAdminText().then(…)`
   to the ⌘K branch and repaint.
6. **`.trn-sel` lost its `padding-right`** (item 1), which is why the title gains 10px at 390.
   *Reverse:* put `padding-right: var(--s2)` back in `intranet.css`.
7. **The probes are not committed.** The brief forbids committing `out/`, and
   `gates/registry.mjs` — the only place a check may be registered — belongs to lane F4. They run
   standalone: `node out/f3/probes/p<n>_*.mjs [super|director]`. *Reverse:* move the six files
   into `gates/` and add six rows to the registry, in F4's lane.
8. **Patches are cut from `0b5b11e`**, since `1b527e4` is not an object in this clone.

---

## Found, not fixed

1. **`wizDraftWrite()` gives up in silence when the whole row will not fit.** Its own comment
   says so: "one draft too big to keep", and "nothing here reports a failure to store one". It is
   the same silence class as finding 15, and I left it because it carries no reassuring banner —
   there is simply no draft to come back to — which makes it the least bad of the three the
   contract names. A word to the person while they are still typing would close it.
2. **`.toast` still hides with `opacity` alone.** Rule 8 is now enforced in JavaScript where the
   control is created, so any control the toast carries today leaves the DOM; but the *stylesheet*
   still has the trap, and the next control added to `#toast` will inherit it. A
   `visibility:hidden` on `.toast:not(.show)` would close it in CSS as well, and needs a
   `transition-delay` so it does not kill the fade.
3. **The header tick still selects the actor's own row.** That is right for two of the three bulk
   actions, but a director who sets their own directorate in bulk changes what `canTouch()` lets
   them reach, and `selRun`'s guard does not catch it because the username has not changed.
4. **Finding 16** (the training requirement's reason lost its copy key and is auto-stamped) lives
   in `repo/assets/js/app.js`, which is my file, but is not on my list. Untouched.
5. **`gates/parity.mjs` reports 2 pre-existing P2 orphans** (15 Mock actions and 15 function
   actions no client call site reaches). Identical before and after my work.
6. **`gates/coverage.mjs` reports 502 uncovered / 268 P1** and `gates/placeholders.mjs` 2 P1,
   both pre-existing and both unchanged by all six commits — checked after every one.
7. **At 390px a training row is 228px tall** after item 1, because a long title wraps inside a
   162.8px column with the row's controls beneath it. That is the ≤767px rule working as written,
   not a defect, but it is three lines for a long name and it is the number to argue with if the
   tile should drop out at phone width.

---

## CONTRACT.md

**Nothing was appended, and nothing needed to be.** Item 4 *hit* the field-cap row (2,000
characters, `savePrefObject`, both halves) and took the branch that row offers — "tell the person
what was cut" — rather than the branch that raises a cap. `CONTRACT.md`'s append section says
"Append below when you **add or move** a limit"; this adds none and moves none. No limit anywhere
in the file was raised, lowered, relocated or newly relied upon by any of the six commits, and no
new endpoint, request body or stored field was introduced.
