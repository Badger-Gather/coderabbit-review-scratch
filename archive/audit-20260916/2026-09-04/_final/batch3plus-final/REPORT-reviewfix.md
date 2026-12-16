# Review-fix pass — what was done, what was proved, and what was not

Tree `/home/claude/w`, branch `integration-20260903`, base commit **`967eaaa`** (the integrated
tip the review was driven against). Six items, **six commits**, in the brief's order.

`node ops/check.mjs` ends with `everything passed — this is worth a deploy`.
`git status` is `M MAP.md` and nothing else. Six patches in
`/home/claude/w/out/reviewfix/patches/`.

Every probe named below lives in `/home/claude/w/out/reviewfix/probes/` (gitignored, as `out/` is)
and prints `N passed, M failed` — the stdout is the result. Every run's log is in
`/home/claude/w/out/reviewfix/logs/`. The reviewer's own probes were copied in and re-pointed at
this tree rather than rewritten: `p_contacts.mjs`, `p_migrate.mjs`, `p_migrate2.mjs`,
`p_shortroutes.mjs`. Suites named `ops/*.mjs` run against `ops/dev.mjs` — the real Netlify
function over HTTP against a throwaway PGlite database.

Two of the review's factual claims did not hold, both named again below: the wholesale-list
migration's *contacts* case hides `c15` and `c16` rather than the review's `c16 c77` (the review
seeded an extra row of its own), and the manifest notes' account of *why* the seven dead addresses
were listed — "titlecase.mjs ONLY", "editable.mjs only" — is wrong in both directions.

---

## The six items

### 1 · Admin › Contacts cannot be saved at all — commit `62a0fde`

| | |
|---|---|
| **Reproduced** | `p_contacts.mjs`, folded preview, signed in as `director@wisc.edu`, `#/admin/contacts`, Save with nothing changed → `"Unable to Save. Complete the description and identification fields for 1 rows, then try again."` **2 passed, 2 failed.** |
| **The rule, read off the server** | `adminSaveContacts` keeps any row whose id the shipped file carries, whatever its fields say — `.filter((c) => c.need \|\| shippedIds.has(c.id))` (`netlify/actions/content.mjs:2247`) — and the Mock says the same, `!shippedRow && (!need \|\| (!match.length && !ext))` (`repo/assets/js/app.js:8891`). `repo/modules/contacts.json` ships `c14` with `"need": ""`. Only `ctMissing()` disagreed, and `#ct-save` refused the **whole** list on it. So the client changed: `ctShipped()` gates the predicate. **No member-facing copy was invented; `c14` is untouched.** |
| **Fixed** | Same probe, **4 passed, 0 failed** — `"Changes Saved. People and Area Pages Updated."` |
| **Proof, end to end** | `p_contacts_hide.mjs`: Remove → Save stores `{"v":2,"rows":{},"added":[],"hidden":{"c2":true}}`, the row leaves the pane, and "Media Requests" leaves `#/area/executive`. The refusal that remains reads `…for row 12…` and `…for rows 12, 13…`. **7 passed, 0 failed.** |
| **Proof, on the server** | A new leg-A case in `ops/suite_lists.mjs` saves the shipped contacts list unchanged over HTTP and reads it back identical to the file, `c14` included. **104 passed, 0 failed.** |
| **Mutation** | Removing `if (ctShipped(c)) return null;` reddens `p_contacts.mjs` under "hiding a shipped contact can be saved" (2 failed). Breaking the **server's** rule to `.filter((c) => c.need)` reddens the new suite case by name, printing `{"hidden":{"c14":true}}` (96 passed, 8 failed). Both reverted. |
| **Both halves** | `repo/assets/js/app.js` (client predicate + message; Mock comment) and `netlify/actions/content.mjs` (comment). `gates/parity.mjs` 0 P0, 0 P1. |

Also in this commit: the refusal counted into a fixed plural ("for 1 rows") and named no row, which
the predicate's own comment claimed it existed to do. It now names them and pluralises.
A stale count was corrected in both halves and in the suite: the server and Mock comments said
"three of them — c14, c15 and c16 — carry no `need`"; **one** does, counted 4 September 2026.

### 2 · The wholesale-list migration hides shipped rows — commit `1bf48c4`

| | |
|---|---|
| **Reproduced** | `p_migrate.mjs` (the reviewer's, in-process, own database): `rows the file gained after the copy: spill-supporter-overview spill-email-src` / `hidden by the migration: spill-supporter-overview spill-email-src`. **11 passed, 3 failed.** |
| **The fix** | `listDiff` splits into `listDiff` (a save — absence is a hide, **unchanged**) and `listMigrate` (a copy — only what it positively states: a row it carries that differs becomes a field override, a row it carries that the file lacks becomes an added row, a row it marks hidden stays hidden, and a shipped row it does not mention is LEFT ALONE). `netlify/actions/content.mjs:336` calls `listMigrate`; `saveListOverrides` still calls `listDiff`. |
| **Fixed** | Same probe, `hidden by the migration:` empty. **14 passed, 0 failed.** |
| **Proof, the Mock half, in a browser** | `p_migrate_mock2.mjs`: a demo seeded with a pre-3-September copy short of those two rows **and** of one link the Links page draws converts to a map that hides nothing, the member still sees every link they saw before, the rename the copy carried is the only thing that reads differently, and a second boot changes nothing. **7 passed, 0 failed.** |
| **Proof, the suite** | `ops/suite_lists.mjs` leg B asserts the new rule for all three lists, that a director hiding the same row **afterwards** still hides it, and that the hide survives the next read. **113 passed, 0 failed.** |
| **Mutation** | `diffRows(shipped, rows, true)` — the inference restored — reddens `p_migrate.mjs` and prints the two rows by name. Reverted. |
| **Both halves** | `netlify/lib/merge.mjs` + `netlify/actions/content.mjs`, and `listOvDiff` / `listOvMigrate` in `repo/assets/js/app.js`. `gates/parity.mjs` 0 P0, 0 P1. |

**The editor path was checked for the same inference and does not have it.** `adminSaveLinks`,
`adminSaveWorkshops` and `adminSaveContacts` each send the whole list the person was shown, so a
row left out is a row removed; `adminSetLinkHidden` writes the hidden set absolutely and
`adminSaveLinks` carries the previous hidden set through untouched. Nothing else calls `listDiff`.

**One correction to the review.** Its contacts run reported `c16 c77` as the rows hidden; `c77` was
a row the reviewer's own earlier probe had added to `repo/modules/contacts.json`. On this tree the
contacts case hides **`c15` and `c16`**. The links case — `spill-supporter-overview`,
`spill-email-src` — reproduces exactly as written.

### 3 · The idempotency assertion is key-order sensitive — commit `77eb847`

| | |
|---|---|
| **Reproduced** | The reviewer's `p_migrate2.mjs` no longer reproduces — after item 2 the migration hides nothing, so the map has no multi-key object. `p_keyorder.mjs` reproduces the assertion's fault on its own terms: hiding `public-site` then `instagram` stores `{"public-site":true,"instagram":true}` and reads back `{"instagram":true,"public-site":true}`. "the suite's string comparison holds" **FAILS**; "the values themselves are identical" passes. **1 passed, 1 failed.** |
| **Why** | Postgres returns a jsonb object's keys sorted by length then bytes; the map a route hands back at **write** time is in JavaScript insertion order. |
| **Fixed** | One `sameValue()` helper, used by the five checks that ask "is this the same map as that one": the idempotency assertion, "reading it back gives the same map" (a write-time map against a read-back — the same fault), "the database was not written to when the file changed", the new unchanged-contacts case, and the training plan's second read. Arrays are still compared **in order**; only an object's key order stops counting. |
| **Proof** | A new leg-B case drives exactly that pair through `adminSetLinkHidden`, **prints both spellings**, and asserts the values. **115 passed, 0 failed.** |
| **Mutation** | Putting `JSON.stringify(read.registry) === JSON.stringify(wrote.registry)` back into that case reddens it by name — 114 passed, 1 failed. Reverted. |
| **Both halves** | Not a server change; `ops/suite_lists.mjs` only. |

Two comparisons were deliberately **left** as string equality: the backup restore's `"<store>" is
byte-equal to the file` and "nothing was written by the dry run". Both compare two read-backs, and
"byte-equal" is what those checks claim.

### 4 · `adminSiteBackup` has no label — commit `388b6b0`

| | |
|---|---|
| **Reproduced** | `p_exportlabel.mjs` reads the export flag out of the router's own files: `actions flagged as an export: 7 … adminSiteBackup logs as "Site backup"   (derived — no LABEL entry)`. **0 passed, 2 failed** (the table, and the Mock's mirror of it). |
| **Fixed** | `adminSiteBackup: "The whole intranet, downloaded"` in `netlify/lib/editlog.mjs`'s `LABEL` and in the Mock's `EDIT_LABELS`, in the same position — `ops/p5_editlog.mjs` compares the two whole, order included. |
| **Proof** | `p_exportlabel.mjs` 2 passed, 0 failed. `ops/p5_editlog.mjs` **88 passed, 0 failed**, including a new derived check — "every action flagged as an export has its own label (7 flagged)" — and a live drive of `adminSiteBackup` (one row, the right label, counts in it, nothing of the file). |
| **Mutation** | Removing the entry and restarting the rig reddens **three** checks by name: the derived one, "every label is identical to the backend's, word for word", and "adminSiteBackup's row reads as a download, not as a pane". 85 passed, 3 failed. Reverted. |
| **Both halves** | `netlify/lib/editlog.mjs` and `repo/assets/js/app.js`. `gates/parity.mjs` 0 P0, 0 P1. |

The derived check is the part worth keeping: the list of exports is now read from
`netlify/actions/*.mjs` and `netlify/functions/api.mjs` (where `adminEditsCsv` and
`adminSigninsIps` live), so the **next** export to arrive without a label fails here.

### 5 · `docs/BUILD-AND-DEPLOY.md` §3, and `gates/drift.mjs` — commit `a4ba1e3`

| | |
|---|---|
| **Reproduced** | `p_listsdrift.mjs` adds a row to `repo/modules/contacts.json` without re-deriving, runs the gate, and puts the file back: `with the file stale, the gate says: nothing about it`. **1 passed, 2 failed.** |
| **The document** | "Nine things. Six are committed" → "Ten things. Seven are committed", the table gains `netlify/lib/builtin-lists.mjs` / `netlify/lib/derive-builtin-lists.mjs`, the rebuild block gains that command, and a paragraph states in the document's own voice that this is the one committed generated file `ops/build_public.mjs` does **not** rebuild. The first rebuild line's comment was corrected too — it said "every `netlify/lib/builtin-*.mjs`", which was never true of `builtin-modules.mjs` either. |
| **Should the gate watch it? Yes** | Same criterion as the two files the gate already watches: a committed generated file the deployed function imports, silently wrong rather than absent, with a real consequence — a shipped row the server does not know about is stored as a row a director **added** the first time anybody presses Save, which is the whole-list copy DATA-002 replaced. And it is the only one an ordinary build leaves behind. `ops/suite_lists.mjs` makes the same comparison but needs a running rig, and the document points at this gate. Added at P0, as a regeneration. |
| **Fixed** | `P0 [generated-stale] netlify/lib/builtin-lists.mjs has drifted … committed holds contacts 12 · links 75 · workshops 4, the site's own JSON now gives contacts 13 · … — rows the files have gained: c99`. **3 passed, 0 failed.** A clean run prints `generated lists: builtin-lists.mjs matches repo/modules — contacts 12 · links 75 · workshops 4` and the gate's tally is unmoved at **16 P1, 0 P0**. |
| **Mutation** | The probe *is* the mutation — it breaks the tree deliberately and reverts it — and the same break is now **case 6 of `gates/cal_drift.mjs`**, which reports `6/6 cases confirmed`. |
| **Both halves** | Not a server change. `tools/docs_budget.py --strict`: the authoritative set 17 of 17, 0 P1, 0 P2. |

### 6 · Seven dead addresses, and the gate that called them clean — commit `69b3626`

**The highest-value line first.** `gates/render.mjs`'s R1 asks only whether `#view` holds an
element with visible text, and a Page Not Found has text. **R6** asks the question that was
missing, and it is *derived*, not described: the obvious test is to look for the words "Page Not
Found", which is wrong twice — those words are a copy key a director can reword, and this site
renders **two** not-found pages (`renderNotFound()` for an unknown address, the module renderer's
own for an unknown module id). So the gate asks the site: it visits two addresses that cannot exist
in each family and keeps the `[data-edit]` keys the outlet paints for **both**. The per-address
auto key differs between them and drops out of the intersection with no rule about prefixes. An
address whose outlet carries every key of a signature is that page. An empty signature is a P0 and
no judgement at all.

| | |
|---|---|
| **Reproduced** | `p_shortroutes.mjs` prints the seven at 98–101 and 28 characters of "Page Not Found". With R6 in place and the seven still listed, `gates/render.mjs` gives **28 findings (28 P0)** — exactly 7 addresses × 4 widths, and nothing else. Before R6, the same walk was `no findings`. |
| **Fixed** | 65 of 65 addresses reached and painted at every width, **no findings**, and the verdict line names the two signatures it derived. |
| **Mutation** | Pointing one manifest row at a nonsense address (`#/module/links` → `#/module/lnks`) gives 4 findings, all `R6-NOTFOUND`, one per width. Reverted. The same break is **case R6 of `gates/cal_render.mjs`**, which reports `8/8 cases held` on a clean baseline. |
| **Both halves** | Not a server change. |

**The seven, looked up rather than guessed at.** No route was added and no page was invented.

| Address | What it is | What the manifest says now |
|---|---|---|
| `#/links` `#/people` `#/training` | Not routes. `#/:page` reaches `legacyView()` → `renderNotFound()`. | Removed. The addresses that exist — `#/module/links`, `#/module/people`, `#/module/training` — were **already in the list**. |
| `#/module/bizdev` `#/module/governance` `#/module/programs-playbook` | Real modules in `repo/modules/registry.json`, all `status: soon, hidden: true` — unfinished on purpose, so the module renderer refuses them. | Removed. Their area pages `#/area/business`, `#/area/executive`, `#/area/programs` list them as in progress and are already in the list. |
| `#/module/wellness-practice` | No module of that id exists anywhere in `repo/`. `QUEUE.md` has carried it as **V36** since BLK-ROUTES was written. | Removed. Nothing replaced it. |

Each keeps a dated note saying what it was and which address exists instead, and the manifest's
`source` records the change and why the gate never noticed.

**The manifest's own account of these rows was wrong in both directions**, and that is why they
survived: `#/links`, `#/people` and `#/training` were annotated "titlecase.mjs ONLY" — there is no
`gates/titlecase.mjs` in this package — and the four `#/module/*` rows "editable.mjs only", but
`gates/editable.mjs` keeps its **own** literal ROUTES array and takes only the `#/admin/*`
addresses from this manifest. All seven rows were serving nothing.

---

## `unverified`

- **Anything about the deployed site or the live database.** No network reads of
  `home.badgersupports.org` were made and no deploy was run. "The live database holds a
  `linkRegistry` wholesale copy" is still taken from `netlify/actions/content.mjs:284`, not
  measured; if that copy does not exist, item 2 costs nothing on this deploy and stays a latent
  fix.
- **Postgres, as opposed to PGlite.** Item 3's reproduction depends on jsonb returning object keys
  sorted by length then bytes. That is what PGlite did here, and it is documented Postgres
  behaviour, but Neon was not exercised. The fix is safe either way — comparing values is correct
  whatever the ordering.
- **Whether `listMigrate` ever runs in production.** The migration path is driven here on seeded
  databases in both halves; no live database was read, so how many wholesale copies exist is
  unknown.
- **Item 2's cost to a director who used the pre-3-September editor.** A removal recorded only by
  absence comes back on the first read. This is stated in `listMigrate`'s header and asserted as a
  behaviour, but nobody has been asked whether any such removal exists.
- **`ops/audit.mjs` (tier 2) as a whole.** Only `ops/check.mjs`, `gates/parity.mjs`,
  `gates/drift.mjs`, `gates/render.mjs`, `gates/coverage.mjs`, `gates/cal_drift.mjs` and
  `gates/cal_render.mjs` were driven directly. Tier 2 was not re-run.
- **`gates/editable.mjs` walking four addresses that paint a 404.** Named below under "Found, not
  fixed"; measured only by reading its ROUTES array, not by driving that gate.

---

## Decisions I made for you, and how to reverse each

1. **A shipped contact row is complete by definition, in the client too** (item 1). The alternative
   was to give `c14` a `need` — which would be inventing member-facing copy for the SPILL response
   desk, and would contradict two server halves that deliberately keep it. *Reverse:* delete
   `ctShipped()` and its call in `repo/assets/js/app.js`, and give `c14` a `need` in
   `repo/modules/contacts.json`; the server halves need no change either way.

2. **The migration carries a director's old removal forward as a row that comes back, rather than
   as a hide** (item 2). A copy cannot say why it lacks a row, and the two directions are not
   symmetric: a row that returns is two presses to hide again, a row that vanishes silently is not
   recoverable. *Reverse:* `listMigrate` → `diffRows(shipped, rows, true)` in
   `netlify/lib/merge.mjs`, `listOvMigrate` likewise in `repo/assets/js/app.js`, and flip the two
   leg-B assertions in `ops/suite_lists.mjs` back to "is HIDDEN, not lost".

3. **`"The whole intranet, downloaded"`** (item 4) — chosen to sit in the same voice as the six
   beside it. *Reverse:* change the string in `netlify/lib/editlog.mjs` **and** in the Mock's
   `EDIT_LABELS`, in the same edit; `ops/p5_editlog.mjs` compares them whole and its live check
   quotes the label, so three places move together.

4. **`gates/drift.mjs` gained a check** (item 5), which the brief allowed. It is P0, so it can
   block `ops/check.mjs`. *Reverse:* delete the `the generated shipped-list file, still fresh`
   block and case 6 of `gates/cal_drift.mjs`; `ops/suite_lists.mjs` still catches the same
   staleness where a rig is running.

5. **The seven dead addresses were removed, not repointed** (item 6). Three of them have a live
   twin already in the manifest and repointing would have measured the same page twice under two
   names — the defect `#/admin/eventtags`' note already records. *Reverse:* the notes in
   `gates/routes.json` name each address and what replaced it, so putting a row back is one line
   plus the reason it was taken out.

6. **`gates/coverage.mjs` moves 264 P1 → 265 P1**, and it is item 4's doing: the Mock's
   `EDIT_LABELS` is a mirrored data table of plain strings, all 47 of which this gate counts as
   uncovered copy, and the fix adds a 48th. It cannot be keyed without breaking the byte-for-byte
   comparison `ops/p5_editlog.mjs` makes between the two halves. *Reverse:* widening a CATEGORY in
   `gates/coverage.mjs` to exempt that table would drop all 48 — a larger change to the baseline
   than this pass should make on its own.

---

## Found, not fixed

Measured, with the probe and the log named. None is in this pass's brief.

1. **A link a super has hidden still paints on Home.** `registryUrl()`
   (`repo/assets/js/app.js:16941`) states the rule — "A HIDDEN ENTRY RESOLVES TO NOTHING,
   deliberately … it has to mean that wherever the id is read" — and `areaCardLinks()`
   (`repo/assets/js/app.js:16954`) does not filter `hidden`, so an `onCard` entry keeps its place
   on the directorate card. Driven (`p_found_hidden_card.mjs`, log `27-found-not-fixed.log`):
   hiding `spill-submit` leaves **"Submit a SPILL" still painted on `#/home`**. It also means the
   review's "vanish from every member's page" is not quite the whole picture for the two `onCard`
   SPILL rows: they would have left the Links page and every `ref:` resolution, and stayed on the
   Home card.

2. **The Mock lowercases a contact's keywords and the server does not.**
   `repo/assets/js/app.js:8888` `String(x).trim().toLowerCase()` against
   `netlify/actions/content.mjs:2226` `plain(m, 40)`. Measured in the same probe: saving the
   shipped contacts list **unchanged** through the Mock stores
   `{"v":2,"rows":{"c8":{"match":["education"]}},"added":[],"hidden":{}}` — `c8` ships
   `"match": ["Education"]`. Over HTTP the same save stores nothing (`ops/suite_lists.mjs`, item
   1's new case). A both-halves divergence, one word wide, with no member-facing loss: the demo
   stores a difference that says the same thing.

3. **`gates/editable.mjs` still walks four addresses that paint a 404.** Its own ROUTES array
   (`gates/editable.mjs:90`) lists `#/module/bizdev`, `#/module/governance`,
   `#/module/programs-playbook` and `#/module/wellness-practice`, and it does not read them from
   the manifest, so item 6 did not reach them. `QUEUE.md` carries this as **V36**, in BLK-ROUTES,
   beside O65 ("the five ROUTES lists agree on 8 routes out of 48") — which is the item that
   should settle it, not a side effect of this pass.

4. **The seven-address family is bigger than the manifest.** `gates/route-exemptions.json` names
   the same four `#/module/*` addresses in three gates' exemption lists. An exemption for a route
   no longer in the manifest is harmless — `gates/honest.mjs` only asks whether a *real* route is
   in some gate's list — but it is four stale rows in a file whose whole job is to be read.

5. **The reviewer's `p_migrate2.mjs` no longer reproduces anything** and is kept only as the
   record of what was measured on `967eaaa`. After item 2 the migration hides nothing, so the map
   has no multi-key object for jsonb to reorder. `p_keyorder.mjs` is what reproduces item 3 now.
