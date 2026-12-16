# Lane F5 — the Wednesday 5:00 Group: a tie left the Lead blank, and setting it by hand did not stick

**Tree** `/home/claude/f5` · **branch** `lane-f5` · **base** `2593ef5`, the single commit in this tree,
whose own message reads *"Base: integration tip 1b527e4"*. The literal object `1b527e4` is not in this
repository (`git rev-parse 1b527e4` → unknown revision), so every command in this report that the brief
wrote against `1b527e4` was run against `2593ef5` instead, including `git format-patch`.

**The two names the Wednesday 5:00 panel now shows: Tatiana Mamalakis as Lead, Nora McCormick as
Wellness & Support Contact.**

## The commits

| | |
|---|---|
| `042bea2` | The Wednesday 5:00 group now names a lead instead of Not Set when two facilitators share the top role. |
| `12031d7` | The Wellness and Support contact names the next facilitator when no director is on the group, instead of Not Set. |
| `78efa8b` | A lead or contact a director sets by hand is still there after a reload, and a save that did not land says so. |
| `1479ed2` | Setting one group's lead no longer clears the names a director chose for the other peer support groups. |
| `a3f4eff` | A check now proves the Wednesday 5:00 group names both people and keeps the ones a director sets. |

---

## Item 1 — reproduce both halves first, on `ops/dev.mjs`

**Reproduced.** Not on the Mock: on the rig at `http://127.0.0.1:8905` — `ops/dev.mjs` serves the built
`public/` and routes `/api` into `netlify/functions/api.mjs`, the same file Netlify runs, against a real
Postgres. The fixture is his screenshot, uploaded through the real roster importer
(`adminImportPeople`, applied): Paige Kerkhoff (Programs Coordinator, Programs), Nora McCormick and
Tatiana Mamalakis (both Lead Peer Facilitator, Wellness & Support), Isabella White (Peer Facilitator,
Wellness & Support), all four on `W 5:00`, all four flagged as facilitators.

The probe is `out/f5/probes/repro-browser.mjs`; it drives Chromium against the rig. Output before any
code changed:

```
(a) THE TIE — the panel as it stands:
  tiles: ["Wednesday5:00LeadLead: Not Set4 facilitators"]
  LeadNot Set2 share the highest role level
  Wellness & Support ContactNot SetNo director on this group

(b) A DIRECTOR SETS THE LEAD BY HAND:
  right after Save:
  LeadTatiana MamalakisLead Peer Facilitatortatiana.mamalakis@example.eduSet by a director
  what the SERVER stores: {"wellness":{"psg":{"W 5:00":{"lead":"tatiana.mamalakis@example.edu"}},…}}

  after a reload:
  tiles: ["Wednesday5:00LeadLead: Not Set4 facilitators"]
  LeadNot Set2 share the highest role level
  Wellness & Support ContactNot SetNo director on this group
```

Both halves, exactly as he reported them, on his own group's shape.

### Where the second defect actually was — and it is not where "doesn't save" points

**The save was never broken.** `adminSaveArea` accepted it, `kvSet("area_content", …)` stored it, and a
plain `areaContent` call handed the same map straight back — proved at the API level before the browser
was involved (`out/f5/probes/repro-save.mjs`, and now `ops/suite_psg.mjs` leg B).

**The READ was missing, and it was silent.** `repo/assets/js/app.js` had exactly one fetch of
`areaContent`, inside `armAreaOwn()`, and that function's first line is
`if (!AREA_OWN_CARDS) return;`. `AREA_OWN_CARDS` was set to `false` on 24 August 2026 when his ruling
hid the directorate-card editor — "you can just hide the card feature across all directorates" — and the
comment above it says the request goes too, "so a hidden feature costs nothing per page view". The peer
support group's lead and contact are stored in that same record, and they went with it. So
`AREA_CONTENT` was `{}` on every page load, `psgOverrides()` was `{}`, and no override could ever be
read back.

Why it looked like a save failure and not a read failure: `psgSaveOverride()` sets
`AREA_CONTENT = r.areas` from the save's own reply, so the panel repainted with the chosen name and the
"Set by a director" tag the instant Save was pressed. It was correct for as long as that page lived and
gone on the next load. That is **finding 5's shape from his preflight review, one layer along**: the
control did not report success over a no-op — the write really happened — but the screen made a claim
("this is now the lead") that the next page load contradicted, with nothing saying why.

---

## Item 2 — the tie-break: an automatic placement, never blank

**Fixed** in `042bea2`. `repo/assets/js/app.js`, `psgRoles()` and `psgOrder()`.

### THE ORDERING RULE, STATED PLAINLY — AND IT IS MY INFERENCE FROM HIS ONE EXAMPLE

> **Among the people tied at the highest role level, the lead is the one whose surname comes first
> alphabetically.** Ties below that are broken by the whole name, then by the email address, so the
> answer can never move between two reloads.

He gave one worked example and no rule: *"in this case tatiana should be the lead, and Nora the
contact."* Surname alphabetical among the tied people produces exactly that — Mamalakis before
McCormick — it needs nothing the roster does not already carry, it is the same answer on every machine,
and it is a rule a person can check by looking at a screen. **That is an inference, not something he
said.** If he wants a different one — longest serving, by start date, by hours, by who the group's
members chose — `psgOrder()` is the only place it changes and nothing else moves. One line, one commit.

The old line was `lead: tied.length === 1 ? tied[0] : null, leadTie: tied.length > 1 ? tied.length : 0`
at `app.js:16577` — verified before it was touched, not taken on trust.

**Where the panel says so.** The design forbids helper text under a control, so the note goes exactly
where **"Set by a director"** already goes — `.psg-panel-set`, same class, same muted voice, no new CSS:

* **"Highest role, first by surname"** (`psg:lab:tiebreak`) when the rule had to choose between equals.
* **"No director on the group, so the highest role"** (`psg:lab:nodirector`) on a contact held by a
  facilitator.
* **"Also the lead of this group"** (`psg:lab:alsolead`) when one person holds both.
* Nothing at all when the roster answered on its own — an unambiguous name needs no explanation.

**Never blank while anybody facilitates the group.** The lead pool is the Wellness & Support
facilitators who are not W&S directors; if that is empty it widens to every facilitator on the group;
if that is empty it falls to the W&S directors themselves. Both slots are empty only together, and only
when nobody facilitates the group at all.

**Proof** `ops/suite_psg.mjs` leg A: "the lead is Tatiana Mamalakis", "the panel says the tie was
broken", "neither slot is blank", "the roster arriving in a different order gives the same two names",
"a group with no Wellness & Support facilitator on it still names a lead".

**Mutation** the suite puts `tied.length === 1 ? tied[0] : null` back into the extracted source on every
run and requires the Wednesday case to fail: *"with the old rule back, the Wednesday 5:00 lead is blank
again — so the case above has teeth."* Run once against the real file as well (mutate
`repo/assets/js/app.js`, refold, re-run): **38 passed, 11 failed**, naming the tie case, the contact,
"neither slot is blank", and the browser leg's "the tile names a lead rather than reading Not Set".
Reverted; back to 50/0.

**Both halves** no server change. `gates/parity.mjs`: 0 P0, 0 P1 (2 pre-existing P2 orphan lines,
unchanged from base).

---

## Item 3 — the contact, when no director is on the group

**Fixed** in `12031d7`. Three steps, in `psgRoles()`:

1. the Wellness & Support director on the group — his 15 August ruling, unchanged, except that two
   directors no longer stop it: the same rule breaks that tie;
2. failing that, the highest-ranked facilitator **who is not already the lead** — measured against the
   *resolved* lead, so a director who sets the lead by hand moves the automatic contact off that
   person;
3. failing that, a group of one: the lead, with the panel saying the same person holds both.

**"No director on this group" is gone, and I checked the sentence before leaving it anywhere.** A group
is built out of the people on it, so `psgGroups()` cannot produce a group with nobody on it — the
sentence had no reachable case left. The only way that slot is empty now is a group nobody facilitates,
and both panels say the same thing there, because it is the same fact: **"No facilitator on this
group"** (`psg:lead:none`, and `psg:wscontact:none` re-worded to match). The count sentence
`psg:wscontact:tie` ("directors on this group") and `psg:lead:tie` ("share the highest role level") are
both retired — a tie is now an answer, not a report.

**Proof** leg A: "the Wellness & Support contact is Nora McCormick", "a Programs coordinator on the
group is not made its Wellness & Support contact", "a group with one facilitator gives that person the
lead … and the contact as well … and the panel says the same person holds both", "two directors on one
group no longer leave the contact blank … and the lead is still somebody who is not one of them", "a
group nobody facilitates leaves both slots empty … and it is empty for one reason, not two", "a roster
with nobody in any group produces no groups at all".

**Mutation** as above — the mutant's contact assertion reddens with the lead's, because step two reads
the resolved lead.

**Both halves** no server change; parity clean.

---

## Item 4 — make the manual override actually save

**Fixed** in `78efa8b` and `1479ed2`.

* **The read.** `renderAreaWellness()` now asks for `areaContent` beside the roster —
  `Promise.all([api("directory"), api("areaContent")])` — one extra request, on the one page that shows
  the thing, at tier `user`, which is the tier that page already needs. Not put into `boot`: `boot` is
  composed on every signed-in load of every page, and this is one kv row wanted by one page.
* **A read that fails claims nothing.** `psgPick()` finds no override, so the panel paints the
  worked-out pair and no name carries "Set by a director" that a director did not choose.
* **A stale override does not lie.** An override naming somebody who has left the group falls through
  to the automatic placement *and drops the "Set by a director" tag with it* — saying a director chose a
  name they did not choose is a false statement about who decided.
* **Contract rule 5.** `psgSaveOverride()` refuses a reply with no `areas` in it rather than falling
  back to `|| AREA_CONTENT`, which would have repainted the panel out of memory and shown the new name
  having stored nothing. It then asks the store what it actually kept and compares field by field
  against what was sent, saying so out loud if they differ — "accepted" and "stored what I sent" are two
  different answers, because the server caps each value and drops a row holding neither name.
* **The whole-map write, found while fixing the read** (`1479ed2`). `adminSaveArea` replaces the `psg`
  map wholesale, and the client built its post from the copy in memory — which is `{}` whenever the read
  that fills it failed. One save of the Wednesday group would have posted a map holding Wednesday alone
  and taken the other four groups' names off the site silently. The base of the write is now re-read
  from the server immediately before writing, and a failed re-read writes nothing and says so. This is
  contract rule 3's shape: a save that stores differences needs a floor, and the floor is that the map
  being differenced against was really read.

**Proof** leg B, over HTTP against the real function: "setting the Wednesday lead and contact by hand is
accepted", "the reply carries what was sent", "reading it back — this is the load the page makes, and the
half that was missing", "after a reload the panel shows the names the director chose … and says a
director chose them", "clearing it returns the automatic pair, never a blank slot", "the other group's
name is still there — one group's save does not clear the rest", "a save that empties every row leaves
the cards and tabs beside it alone". Leg A: "an override beats the automatic placement", "an override
naming somebody no longer on the group falls back to the automatic name … and does not claim a director
chose that name".

Browser confirmation on the rig, after the fix (`out/f5/probes/final-panel.txt`):

```
  after a reload:
  tiles: ["Wednesday5:00LeadTatiana Mamalakis4 facilitators"]
  LeadTatiana MamalakisLead Peer Facilitatortatiana.mamalakis@example.eduSet by a director
  Wellness & Support ContactNora McCormickLead Peer Facilitatornora.mccormick@example.eduNo director on the group, so the highest role
```

**Mutation** breaking the new `areaContent` read reproduces the original defect exactly — the override
is stored, read back by leg B, and absent from the panel after a reload. That is the reproduction in
Item 1, which is the mutation for this item.

**Both halves** no server change was needed: `adminSaveArea` and `areaContent` already agree between
`netlify/actions/content.mjs` and the Mock in `app.js`, and the round trip was proved on the real
function before anything was edited. `gates/parity.mjs` clean.

---

## Item 5 — the whole rule in one place

**Done** in `042bea2`–`1479ed2`, recorded in `1479ed2`.

Derivation, tie-break, fallback and the director's override are all in **`psgRoles()`**. `psgGroups()`
now only groups people; it decides nothing. The tile, the pop-up's two panels and the editor's two
pickers all come through `psgRoles()`. `psgResolved()` and `psgIsOverride()` — a second reading of the
same store, and the thing that once let the tile and the pop-up disagree on the same screen — are gone.

**The grep, run over `repo/`, `netlify/`, `gates/` and `ops/`:**

| Looked for | Found |
|---|---|
| `titleRank(` | 12 call sites besides its own definition; only `psgOrder()` and `psgRoles()` rank a group. The rest band the directory, colour a card and sort search results. |
| `psgResolved` / `psgIsOverride` / `leadTie` / `contactTie` | none left |
| a lead or a W&S contact derived on the server | none — no action derives either name |
| `psgStaffing()` (`netlify/actions/events.mjs:559`) | a membership join: which people are on which weekly meeting. It works out no lead. |

**One thing the grep found, and it is not a copy of this rule — see "Found, not fixed" below:** a weekly
meeting row carries its own `lead`, **typed** by a director on Admin › Events, and five of those rows
are these same peer support groups.

**Proof that it stays one place:** `ops/suite_psg.mjs` does not restate the rule. It slices the
derivation out of `repo/assets/js/app.js` by its own anchors and runs the shipping source, so a second
copy of the rule cannot make the suite pass — the site would still disagree with itself and the suite
would still be reading the original. A missing anchor is a named failure, never a silent fall-back.

---

## Proof, as a whole

`ops/suite_psg.mjs`, listed in `ops/check.mjs` in the same commit as the file. **50 passed, 0 failed.**
Three legs:

* **A — the rule, run from the shipping source.** His fixture; determinism; the four edges (one
  facilitator, nobody facilitating, two directors, a group facilitated from another directorate); the
  override, a stale override, and clearing it; and the mutation.
* **B — over HTTP against `ops/dev.mjs`.** The roster goes in through the real importer, the derivation
  is run over *what the server actually sent* rather than over the fixture, and the override is set,
  read back, re-read as a reload does it, and cleared.
* **C — in a browser against the folded preview.** Opens the Wednesday group's panel and reads the two
  names off the screen; asserts neither says "Not Set", that they are two different people, that the
  panel names the rule that chose them, and that the retired sentence is not on a group somebody is on.

`node ops/check.mjs` (`PORT=8905`), last three lines:

```

everything passed — this is worth a deploy

```

Zero `FAIL` lines in the whole run. `gates/parity.mjs` 0 P0 / 0 P1. `gates/coverage.mjs` **268 P1**, and
`gates/placeholders.mjs` **2 P1** — both measured against the base tree as well, both identical, so
neither count rose.

`git format-patch 2593ef5..HEAD -o /home/claude/f5/out/f5/patches` → **5 patches**.

---

## unverified

* **The ordering rule is an inference from one example.** Stated at Item 2. He never named a rule; I
  chose the one that reproduces his answer with data the roster already holds. He can overturn it in one
  line.
* **The real roster is not this fixture.** Everything here runs on four people built from his
  screenshot. Their spellings, titles and directorates are what the screenshot showed; a live row could
  carry a title `titleRank()` reads differently (it is a longest-match over a fixed pattern list) or a
  `psgSlot` cell spelled another way. What the fix guarantees is that a tie resolves and a slot is never
  blank while anybody facilitates the group — not that the live roster ranks these four the way the
  screenshot implies.
* **`rosterName` is preferred over the shown name for the surname.** On this rig they are the same
  string for every fixture row; a nickname-bracketed roster name ("Katherine (Katie) Bell") is handled
  by the bracket-stripping in `psgNameKeys()` but has not been seen on a real row here.
* **No override existed in production for the two retired copy keys.** `psg:lead:tie` and
  `psg:wscontact:tie` are gone and `psg:wscontact:none` has new default words. If a director had
  overridden any of those on the live site, the first two stop applying and the third keeps saying
  something about directors on a slot that is now about facilitators. I cannot read the production
  override store from here; it is a one-line edit on the live site if it happened.
* **The browser leg reads the preview's demo group, not his.** Its assertions are about shape — a name
  rather than "Not Set", two different people, a stated reason — because the preview's Mock roster is
  fictional. His two names are asserted by legs A and B, against the real function.
* **Nothing was pushed and nothing was deployed.** `MAP.md` is regenerated in the working tree and
  deliberately **not** committed (the brief forbids it); it is stale in git by one added file,
  `ops/suite_psg.mjs`. `git add MAP.md` before the batch is cut, or `node ops/check.mjs` will report the
  map does not match the tree in a clean clone.
* **Other lanes' rigs.** While restarting mine I used a process filter that matched every lane's
  `ops/dev.mjs`, and it may have stopped f1's or f4's local rig once or twice. Both were running again
  at the end; the filter is now scoped to `/home/claude/f5/`. No file outside `/home/claude/f5` was
  touched.

---

## Decisions I made for you, and how to reverse each

1. **Ties break on surname, alphabetically.** *Reverse:* rewrite `psgOrder()` in
   `repo/assets/js/app.js` — it is four lines and it is the only place the order is decided.
   `ops/suite_psg.mjs` will name the case that changes.
2. **The contact falls back to a facilitator when no director is on the group.** His example asks for
   it; it also means a Peer Facilitator can be printed as the Wellness & Support contact on a group with
   no W&S staff at all. *Reverse:* delete the `else` branch in `psgRoles()`'s contact block and the slot
   goes back to blank with "No facilitator on this group".
3. **The quiet note says which rule chose the name.** *Reverse:* return `""` from `why()` in
   `psgDialogHTML()` for `tie`/`nodir`/`both` and only "Set by a director" survives.
4. **"No director on this group" was retired rather than left standing.** *Reverse:* put the old
   sentence and the `contactTie` count back in `psgDialogHTML()`; nothing else depends on them.
5. **The wellness page makes a second request per load** (`areaContent`) instead of that row riding in
   `boot`. *Reverse:* add `areaContent` to `boot`'s composition in `netlify/functions/api.mjs` and to
   the Mock's `boot`, drop the second call, and re-run `gates/parity.mjs`. It is a server change and
   needs both halves; that is why it was not done from this lane.
6. **Every save re-reads the override map first**, costing one extra request on a rare action.
   *Reverse:* go back to `psgOverrides()` as the base — and accept that a page whose read failed can
   erase the other four groups.
7. **The suite executes the derivation out of `app.js` by text anchors.** It is the only way a check can
   prove there is one copy of the rule, and it is brittle by design: move an anchor and it fails by
   name. *Reverse:* replace leg A's `between()`/`fnSource()` with a copy of the rule — and lose the
   guarantee.
8. **The fixture carries his four real colleagues' names**, in `ops/suite_psg.mjs`, with invented
   `@example.edu` addresses. The brief asked for the fixture to be built from his screenshot. It is in
   `ops/`, not `repo/`, so iron rule 4 ("no real member data in `repo/`") is not touched — but it is
   still four real people's names and titles in a committed file. *Reverse:* rename them in the fixture
   and update the four expected-name assertions; the rule under test does not change.

---

## Found, not fixed

1. **A peer support group has two leads, and nothing keeps them in step.** The area page's lead is
   derived-or-overridden and lives in `area_content.wellness.psg`. The weekly meeting rows carry their
   own `lead`, **typed** by a director through the "Lead Contact" button on Admin › Events
   (`repo/assets/js/pages/events.js:817` and `:3062`, stored on the meeting by `adminSaveWeeklyMeeting`), and
   five of those rows — `wk-psg-mo`, `wk-psg-tu`, `wk-psg-we`, `wk-psg-th`, `wk-psg-mo2` — are these
   same groups. Two answers to one question, on two screens, with no link between them. It is not a
   second copy of *this rule* (nothing there derives anything), so pointing it at `psgRoles()` would
   mean changing what that pane **stores**, not where it reads — a different lane's surface. **The
   question for him is a real fork:** should the Events pane's Lead Contact for a peer support group
   show the area page's answer read-only, or should setting it there *be* the override?
2. **`adminSaveArea` will store an override naming anybody at all.** It caps the value at 120
   characters and checks nothing else — not that the address is on the roster, not that the person is on
   that group, not that the slot exists. The client picker only offers people on the group, so this is
   reachable only by a hand-made request, and the panel now falls back safely rather than showing a dead
   name. Closing it properly means the server reading the roster and parsing `psgSlot` inside
   `adminSaveArea` — a second copy of the membership rule on the server unless it is shared, which is a
   bigger change than this lane owns.
3. **`AREA_OWN_CARDS = false` still hides one live thing that is now read another way.** The card
   editor is off by his ruling and that is correct; what the flag also did was stop the one fetch of the
   record. The lead and contact are now read separately, so this is closed for them — but anything else
   later stored in `area_content` will hit the same trap. The flag's own comment ("a hidden feature
   costs nothing per page view") is now only half true and says nothing about the record's other
   tenants.
4. **`psgGroups()` matches a slot by exact trimmed string**, while `netlify/actions/events.mjs` matches
   the same cell case- and punctuation-insensitively (`wkSlotKey`). A roster row spelling it "w 5:00" or
   "W5:00" joins the weekly meeting on the Events pane and forms a *separate* group on the area page.
   Two readings of one cell, in two files. Not touched: changing the client's reading would silently
   merge groups on his live roster, which is his call to make and not a quiet one.
