# The Admin dashboard — how to add a section, a tool, or a step-by-step

Written 15 August 2026, the day the side cards were ported. **Read this before adding anything to
Admin.** Everything here was measured from the code on that day; the code is the fact and this is a
claim with a date on it, so re-check any number before relying on it.

The dashboard has exactly three moving parts, and they are three edits in one file:

| You want | You edit | It appears |
|---|---|---|
| a new **section** — a card down the left | `adminGroups()` | the side cards, and `#/admin/section/<id>` |
| a new **tool** — a card in the middle | `ADMIN_PANES` | the section's card grid, and `#/admin/<id>` |
| a **step-by-step** on a tool | one word on that pane's entry | the ✨ on its card |

All three live in `repo/assets/js/app.js`, between the `ADMIN-TEXT:BEGIN` and `ADMIN-TEXT:END`
markers. **Everything you write between those markers is stripped out of the published bundle and
served by the `adminText` action instead** — that is the bundle split, and it happens
automatically. You do not do anything to make it happen; you only have to know it does, because it
is why every string down here is written as `edt("some:key", "The Words")` and never as a bare
string.

---

## 1 · Adding a section (a card down the left)

One entry in `adminGroups()`:

```js
{ id: "safety", tone: "person", title: edt("app:top:safety", "Safety"),
  icon: "i-shield", note: edt("app:top:safety-note", "Incident reports and check-ins.") },
```

- **`id`** is permanent. It is what every pane's `group:` field points at and what the address
  `#/admin/section/safety` carries. Changing it orphans every pane in the section and every
  bookmark. Do not change one; add a new section and move the panes.
- **`tone`** is the colour. Use one of the ten already declared in `intranet.css`:
  `people · training · program · announce · log · import · add · person · signin · perm`.
  **Do not invent an eleventh.** Each sets `--pane` and `--paneT`, which is what makes the card
  fill with its own colour when selected, in white text that clears 4.5:1 — measured across all
  of them, the worst is 5.93:1.
- **`icon`** is a symbol id from the sprite in `repo/index.html`. If the one you want is not there,
  add the `<symbol>` there first — the card will render an empty box otherwise, silently.
- **`note`** is **never drawn**. It exists so the admin search can find the section by words that
  are not in its title. He ruled on 15 August that no description line appears under a section
  name; that ruling is why the string is data and not markup.
- **Order is the array's order.** The side cards render in it, top to bottom.

**Then add the address to `gates/routes.json`:** `"#/admin/section/safety"`. Without it,
`gates/render.mjs` never opens the screen, and a screen nobody walks reads exactly like a screen
with nothing wrong. `gates/route_manifest.mjs` checks the other direction and will name the section
if the address is there and the group is not.

**A section with no panes this person can see is not drawn at all** — `adminNavGroups()` filters
it. That is deliberate: a director does not see an empty Maintenance card just because a super
admin would.

---

## 2 · Adding a tool (a card in the middle)

One entry in `ADMIN_PANES`:

```js
{ id: "incidents", group: "safety", title: edt("app:top:incidents", "Incident Reports"),
  nav: edt("app:top:incidents-nav", "Incidents"), icon: "i-shield", tone: "person",
  note: edt("app:top:incidents-note", "Read and close incident reports."), superOnly: true },
```

Then, in the same edit, all four of these — a tool is not finished until every one is done:

1. **A renderer**, and a branch for it in `renderAdmin()`:
   `if (p.id === "incidents") return adminIncidents(p);`
   The renderer writes `$view.innerHTML = adminHead(p) + …its own html…`. **It does not need to
   know about the side cards.** `adminHead()` opens the shell and `admShellFill()` moves whatever
   the renderer wrote into the main column afterwards. That is why this port did not touch any of
   the seventeen existing renderers, and it is why you should not "helpfully" wrap your content in
   `.adm-main` yourself.
2. **The address in `gates/routes.json`:** `"#/admin/incidents"`.
3. **The pane id in `ops/_probe_q35_1.mjs`'s `PANES` list.** That file holds a HAND COPY of the ids
   and its own header says it goes stale silently. `gates/route_manifest.mjs` RM5 compares the two
   and fails if they disagree — which is the only reason the copy is safe to keep.
   **Deleting a pane is the same three edits in reverse, plus a redirect.** Removing the entry
   without one turns every existing link into a silent fall-through to the section screen — the
   defect the `permissions` note below records. `add` was deleted on 18 August 2026 and
   `#/admin/add` redirects to `#/admin/training`.
4. **A server action, in BOTH halves**, if the tool reads or writes anything —
   `netlify/actions/*.mjs` and the Mock inside `repo/assets/js/app.js`. Same name, same shape,
   same tier. In the Mock, **position is the permission**: a handler above the shared
   `if (!rec.admin)` line is reachable by a member whatever it says inside.

Field notes:

- **`superOnly: true` hides the card from a director's screen entirely.** It does not grey it out
  and it is not a server check — the server's own tier is what actually protects the action. Four
  existing panes carry this flag while their server actions are tier `admin`; that gap is
  deliberate and recorded, and it is not a bug to "fix".
- **`nav`** is a short label. It is not currently drawn anywhere — the cards use `title` — and is
  kept because the admin search reads it.
- **`route: "#/module/x"`** makes the entry a **signpost**: a card that leaves Admin. It gets an
  arrow-out mark beside its title and `renderAdmin()` redirects before any renderer runs.
  A signpost's address must **not** be in `gates/routes.json` — walking it measures the page it
  points at, under an admin name.
- **`hidden: true`** keeps a pane out of the cards while leaving its address working. `person` is
  the only one: it is reached by clicking somebody's name.
- **`tucked: true`** draws the card under the section's closed **More Tools** fold instead of in
  the main grid (his ruling, 19 October 2026 — `docs/DECISIONS.md`). Find in Admin and the
  pane's address are unaffected. Put it after `tone:`, never between `id`, `group`, `title` and
  `nav`: `gates/rules.mjs` RULE 5 reads those four in that order. Whether a tool is everyday or
  tucked is his decision, not a builder's.
- **`note`**, like a section's, is search fodder and is never drawn. If a card's label does not
  carry its meaning, **fix the label** — five pane titles were rewritten rather than explained on
  14 August for exactly this reason.

---

## 3 · Adding a step-by-step (the ✨ on a tool card)

**Two edits, and they are one change.** Add `wizard: true` to that pane's entry in
`ADMIN_PANES`, and add that pane's opener to `ADMIN_CARD_WIZARD`:

```js
{ id: "incidents", group: "safety", …, wizard: true },

var ADMIN_CARD_WIZARD = { …, incidents: function (b) { incOpenWizard(b); } };
```

`paneHasWizard()` reads **both**, and the section screen draws the ✨ only on a card that has
them. **Two panes declare it as of 4 September 2026: `training` and `yearsetup`** —
`bss-intranet-wizards` is explicit that it is **one wizard per release**. Before 18 August 2026
nothing declared it, on purpose, because a sparkle that opens nothing is a control that lies.

**And that is exactly what shipped between 26 August and 4 September 2026.** `yearsetup` took
`wizard: true` with SOY-6 and the card drew its ✨ from that day, but the only handler matched
`[data-wizard="training"]` literally, so pressing the Start of Year sparkle did not
`preventDefault()` and the click followed the card's own anchor to the pane. The handler keys off
the pane the button names now, and `paneHasWizard()` requires an opener, so the flag alone can no
longer draw a button with nothing behind it.

**An opener may need the pane.** `training`'s runs where it stands, loading the catalogue first.
`yearsetup`'s cannot: its wizard reads `SOY`, which `#/admin/yearsetup` builds, and its "back to
the full form" repaints that screen. Its opener sets a one-shot flag and navigates, and the pane
opens the wizard once it has painted.

**And the mark is the ✨ character, not a symbol.** `adminSection()` asked the sprite for
`i-spark` for as long as this slot existed; the sprite has thirty-seven ids and none of them is
that one, so the first pane to turn the slot on would have drawn an empty box. Corrected in the
same edit that turned it on. `components.sparkleButton()` writes the character into a `.spark`
and the card now does the same, so a page and its card carry one mark rather than two.

### Where the button actually goes, in both places

- **On the tool card**, on the section screen: `.adm-spark-card`, drawn by `adminSection()`. It
  marks that a step-by-step exists. It is *not* the only way in and *not* the default — the card
  still opens the full page when clicked. Since 25 Oct 2026 it is the card link's **neighbour**,
  not inside it: the `<li class="adm-toolitem">` carries the box, the link's `::after` covers the
  card, and the ✨ is its own Tab stop, named "Step by step" plus the card's title.
- **On the page itself**: the **bottom toolbar**, beside the primary action. That is settled in
  `badger-intranet-design` — never in the header, never the default route, never the only route.
  Use `BSI.components.sparkleButton({ label })`, which throws if you give it no accessible label.

### What to build behind it

**`BSI.components.wizard()` already exists** in `repo/assets/js/ui/components.js` and is published.
It carries the progress bar as a real `progressbar`, announces each step to a live region, refuses
to advance when `validate` returns a sentence, and offers a route to the full form that keeps what
was entered:

```js
BSI.components.wizard({
  title: "Add a person",
  steps: [{ q: "Who are you adding?", render: (state) => …, validate: (state) => …|null }],
  onFinish: (state) => …,
  onFullForm: (state) => …,
});
```

**Do not write a second one.** One hand-rolled flow already exists — the Home card-arranging
sparkle in `app.js`, with its own `wiz-*` markup and a step line that reads "Step 2 of 6" where the
component's reads "Step 2 Of 6". Two guided flows with two behaviours is the defect, not the
starting point. Count them before quoting this: `grep -rn "✨\|sparkleButton(" repo/`.

**Read `bss-intranet-wizards` before designing the flow itself.** Its rules are not repeated here,
and three of them decide the shape of the work: a wizard is not a front end over an unchanged
backend; warn and carry on rather than block; and never label a control Delete when the backend
hides.

---

## 4 · What will tell you that you got it wrong

Run `node ops/check.mjs`. It ends with a verdict line and that sentence is the only thing that
should start a deploy conversation. The four that speak to this file:

- **`gates/render.mjs`** opens every address in the manifest in a real browser and fails on a
  console error. It is what caught a helper deleted by this very port — on all six admin addresses
  at once, before anything shipped.
- **`gates/route_manifest.mjs`** compares `gates/routes.json` against `ADMIN_PANES` and
  `adminGroups()` in both directions, and against the hand copy in `ops/_probe_q35_1.mjs`.
- **`gates/parity.mjs`** compares every action's tier across the two halves. It reads the Mock's
  gate line as a string literal, so **do not reword `if (!rec.admin)`**.
- **`ops/_probe_admintext.mjs`** (tier 2, needs `ops/dev.mjs` running) proves the strings you added
  are absent from the published files, refused to a stranger, served to a director, and painted.

Two shapes of mistake the checks cannot see, so check them by looking:

- **A tone or icon that does not exist** renders as a colourless card or an empty box, quietly.
- **A section whose panes are all `superOnly`** disappears entirely for a director. That may be
  what you want; know that it is what happens.

---

## 5 · Where a pane's actions go — the button standard

Settled 16 November 2026 by the admin button-layout audit (`CONNECT-ADMIN-BUTTON-LAYOUT-AUDIT-2026-11-16.md`, §4). **Read this before placing a button on a pane.** Before that audit, placement was a habit held by the list panes, not a rule the shell enforced — `adminHead()` built an actions slot (`#admin-head-actions`) into every pane's head and no code ever filled it. The slot was removed from `adminHead()` in the same pass that adopted this standard, so the toolbar row below is the only home a pane's actions have. The `.page-head-actions` class itself stays: other page heads (Training, Goals, the generic page head) still use it.

- **A1 · One action row per pane.** Every pane's actions live in the toolbar row directly under the pane head — the row most list panes already use (`.adm-bar`; the collection panes use `adminCollectionBar()`). The row's order is fixed: the pane's one Primary first, then Secondaries in the order Create · Download/Export · Refresh · pane-specific tools, then the ✨ at the row's right end.
- **A2 · One Primary per pane.** A pane shows exactly one Primary at a time. On list panes it is the create action. On settings panes with several cards, each card is its own form and may carry its own Primary **inside that card only** — and the pane's top row then carries none, so the screen never shows two Primaries in the same visual group. Where cards are short and stacked (Email Settings), the cards' saves are labelled per card ("Save Welcome and Announcement") so five same-named buttons never face the reader at once.
- **A3 · Card saves sit at the card's foot, left, under the fields.** The GOV.UK form order: fields, then the button. Card saves do not sit at the foot's right and do not sit in a bar at the card's top. On any card taller than about two screens, the save also sticks (the collection bar's sticky treatment), so the commit is never a full scroll from the field it commits.
- **A4 · The label set.** One verb per job, sentence case, object named: **Add** *thing* (no "＋", no "New"), **Save** / **Save** *card name* where a page has more than one save, **Download** *thing* for every file out (including the roster CSV), **Refresh**, **Open** *destination* on hub rows, **Approve Selected**, **Discard Changes**. "Apply Changes" and "Save Changes" are retired in favour of "Save". A label names the action the button performs — a download is never labelled "Save".
- **A5 · Row actions in one order, one danger style.** Every list row's actions read Edit · Hide/Retire · Delete, left to right, Delete last. There is one destructive treatment — the filled Danger style in editors and confirms; the quiet red-text `.adm-danger` is retired, and account-level destructive actions (Suspend) take the Danger treatment at the confirm step, with the row entry staying Quiet (plain entry, red only on the final confirmation).
- **A6 · Selection bars are the one exception, and it is stated.** A bar that acts on a selection (Compass's bulk bar, Mail's task bar) puts the bulk Primary last, at the bar's right end — the dialog order — because the selection controls precede it in reading order. All other page bars are primary-first (A1). Dialogs and inline confirms keep the settled order: Cancel left, the confirming action right (A7).
- **A7 · Settled items this standard matches and does not reopen:** component-dialog feet (Cancel left; the collection editor's single Primary "Done"); wizard feet (one Finish); the People toolbar's membership (Nicholas's August 2026 settlement — only its "Save one person" label changes, under A4, to "Download one person"); the Project Dashboard's header toolbar (pass 4, member side).
