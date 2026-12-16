# Verification of the review-fix pass — `/home/claude/wv` at `69b3626`

**The tree.** `git -C /home/claude/w archive HEAD | tar -x` into `/home/claude/wv`, `node_modules`
copied across, then `python3 repo/scripts/fold_preview.py repo preview/…PREVIEW.html` and
`node ops/build_public.mjs`. Branch `integration-20260903`, tip **`69b3626`**, which is the six
fix commits on top of the review's base `967eaaa`. `/home/claude/w`, `/home/claude/w4`,
`/home/claude/w5a`, `/home/claude/w5b`, `/home/claude/w6` were read and never written.

A full compare of this copy against `HEAD` after every probe, deliberate break and revert:

```
diff -rq <git archive HEAD> /home/claude/wv --exclude=node_modules --exclude=out
         --exclude=preview --exclude=public --exclude=.local-db
Only in /home/claude/wv: foldbuild.log          ← my own setup log, since moved into out/verify/
```

Nothing tracked differs — `MAP.md` included, and the three generated files the fold rewrites
(`copy-index.js`, `img-manifest.js`, `resources.json`) came back byte-identical, which is its own
small statement that the committed generated files were current.

**Where the evidence is.** Everything is under `/home/claude/wv/out/verify/`. The reviewer's probes
were copied in from `/home/claude/wr/out/review/_work/` and are named `p_*.mjs`; probes I wrote for
this verification are named `v*.mjs`; every log is the `v*.log` beside it. Two rigs: the folded
preview in Chromium, and `ops/dev.mjs --seed` on port **8901** (`out/verify/dev8901.log`).

**What I changed in the reviewer's probes, and why.** Only paths.

| Probe | Change | Why |
|---|---|---|
| `p_contacts.mjs` `p_shortroutes.mjs` | `file:///home/claude/wr/preview/…` → `/home/claude/wv/…` | the probe hardcodes the reviewer's tree |
| `p_migrate.mjs` `p_migrate2.mjs` | `const ROOT = "/home/claude/wr"` → `"/home/claude/wv"` | same |
| `p_walk.mjs` | `resolve(…, '..','..','..')` → `'..','..'`; output `out/review/_work/walk.json` → `out/verify/walk.json` | the probe derived its root by counting directories up from `out/review/_work/`; it now sits one level shallower, in `out/verify/` |
| `p_export.mjs` `p_csrf.mjs` `p_csrf2.mjs` | none | they take `SITE` from the environment |

No probe's assertions, selectors or expectations were touched.

---

## 1 · Admin › Contacts refused every Save — **CLOSED**

### The reviewer's own probe, re-driven

`node out/verify/p_contacts.mjs`, folded preview, signed in as `director@wisc.edu`
(`out/verify/v1_contacts.log`), unmodified but for the preview path:

```
  ..   shipped rows: [{"i":0,"need":"Report a Concern or Mistake","id":"{c1}"},…,
                      {"i":9,"need":"","id":"{c14}"},…]
  ..   Save with no edits -> "Changes Saved. People and Area Pages Updated."
  ok   a director can press Save on the shipped list and it saves
  ok   Remove arms on the first press and says Confirm
  ok   the second press removes the row from the pane
  ..   Save after a Remove -> "Changes Saved. People and Area Pages Updated."
  ok   hiding a shipped contact can be saved

4 passed, 0 failed   (page errors: 0)
```

This same probe gave **2 passed, 2 failed** on `967eaaa` (the fix report's reproduction; the review
itself quoted the refusal rather than the tally), with
`"Unable to Save. Complete the description and identification fields for 1 rows, then try again."`
`c14` still ships with `"need": ""` — untouched, as the fix report says. The refusal is gone
because `ctShipped()` now gates `ctMissing()`, not because the data changed.

### The three flows that depended on it

`node out/verify/v1_flows.mjs` (mine — `v1_flows.log`), same preview, same super. Each flow is
driven to the member-facing consequence, not only to the message line.

```
A · hide a contact and Save
  ..   removing row 2: {"id":"c2","need":"Media Requests"}
  ..   ct-msg -> "Changes Saved. People and Area Pages Updated."
  ok   hide + Save is accepted
  ..   stored override map: {"v":2,"rows":{"c8":{"match":["education"]}},"added":[],"hidden":{"c2":true}}
  ok   the store records the hide as hidden.c2, not as a deletion
  ok   the row is gone from the pane after a reload
  ok   "Media Requests" has left #/area/executive

B · edit a contact's title and Save
  ..   ct-msg -> "Changes Saved. People and Area Pages Updated."
  ok   edit + Save is accepted
  ..   stored row override for c3: {"need":"Payroll and Timekeeping (verify pass)"}
  ok   the store keeps the edit as a DIFFERENCE on c3
  ok   the new title is what the pane paints after a reload

C · the contacts ✨ wizard, opened and completed
  ..   wizard: {"tag":"DIALOG","open":true,"bar":true,"step":"Step 1 Of 5"}
  ok   the ✨ opens a real dialog with a progressbar on step 1
  ..   step 5 -> "…Ready to add it? Need Verify-pass Sundries Desk Resolves to Nobody matches,
                 so a sentence reads Verification Lead. Area Page Engagement Color Band Ask…"
  ok   the review step is reached and names the need
  ok   Add Need is offered
  ..   ct-msg after the wizard -> "Changes Saved. People and Area Pages Updated."
  ok   completing the ✨ presses the pane Save and it is ACCEPTED
  ..   added rows in the store: [{"id":"c4","need":"Verify-pass Sundries Desk"}]
  ok   the new need is stored as an ADDED row
  ok   the pane paints the new row after a reload
  ok   the wizard dialog closed

16 passed, 0 failed   (page/console errors: 0)
```

### The server's half, over HTTP

`SITE=http://127.0.0.1:8901 node ops/suite_lists.mjs` (`v3_suite_lists.log`) — leg A talks to
`ops/dev.mjs`, the real function:

```
  A · the shipped contacts list, saved with nothing changed
  ok   saving the shipped contacts list unchanged is accepted
  ok     it stores no difference of any kind
  ok     and the list a member sees reads back identical to the file
  ok     including the row the file ships with no wording at all
```

**CLOSED.** One thing surfaced rather than caused: the stored map above carries
`{"c8":{"match":["education"]}}` on a save that changed nothing, because the Mock lowercases a
contact's keywords (`repo/assets/js/app.js:8888`) and the server does not
(`netlify/actions/content.mjs`, `plain(m, 40)`). `c8` ships `"match": ["Education"]`. The server
half stores nothing for the same save (the suite line above). This is the fix pass's own
"found, not fixed" item 2 — a one-word both-halves divergence with no member-facing loss. It was
always in the code; it became *reachable* the moment the pane could be saved.

---

## 2 · The wholesale-list migration hid shipped rows — **CLOSED**

### The reviewer's own probe, re-driven

`node out/verify/p_migrate.mjs` (`v2_migrate.log`). A note on the brief's wording: this probe is
**in-process on its own PGlite database**, not over HTTP, and it has to be — the migration needs a
wholesale copy already sitting in the store, and no action on this site can write one any more
(`ops/suite_lists.mjs`'s own header states this and splits its legs for it). So the HTTP half is
covered by `ops/suite_lists.mjs` against `ops/dev.mjs` on 8901, quoted below.

```
  contacts —
  ok     converting on a read counts as no edit-log write
  ok     the wholesale copy becomes a v2 override map
  ok     the changed row is kept as a difference
  ok     the added row is kept
  ok     the old key contacts_list is removed
  ok     a second read converts nothing
       rows the file gained after the copy: c15 c16
       hidden by the migration:
  ok     a row a COMMIT added after the copy still reaches a member

  links —
       rows the file gained after the copy: spill-supporter-overview spill-email-src
       hidden by the migration:
  ok     a row a COMMIT added after the copy still reaches a member

14 passed, 0 failed
```

The review recorded **11 passed, 3 failed**, with the same two link ids listed on *both* lines.
`hidden by the migration:` is now empty. The contacts case names **`c15 c16`**, not the review's
`c16 c77` — I confirm the fix pass's correction: `c77` was a row the reviewer's own earlier probe
had added to `repo/modules/contacts.json`, and it is not in this tree.

### The thing the inference existed for

`node out/verify/v2_after.mjs` (mine — `v2_after.log`). Value equality is used throughout so this
probe cannot fail for item 3's reason.

```
After the migration — links
  ..   migrated map hidden: []
  ok   the migration hides nothing
  ok   both rows the file gained are showing (spill-supporter-overview spill-email-src)
  ..   after an explicit Hide of spill-email-src: {"spill-email-src":true}
  ok   a director's explicit Hide of spill-email-src IS recorded
  ok   …and the row has left what a member is shown
  ok   …and the OTHER gained row is untouched
  ok   …and the hide survives the next read
  ok   a second read of the migrated map changes nothing (value equality)
  ok   replaying the same wholesale copy converts to the SAME map
  ok   the old key is gone again after the replay
  ok   and a read after the replay is stable

After the migration — contacts
  ok   the migration hides nothing (gained: c15 c16)
  ..   after a Remove of c15: {"c15":true}
  ok   a director's Remove of c15 through the pane IS recorded as hidden
  ok   …and the row has left what a member is shown
  ok   …and the other gained row is untouched
  ok   …and it survives the next read
  ok   replaying the contacts wholesale copy converts to the SAME map

16 passed, 0 failed
```

A director's explicit Hide was driven three ways: `adminSetLinkHidden` (links, above),
`adminSaveContacts` with the row left out (contacts, above), and **through the browser editor end
to end** in item 1 flow A, where hiding `c2` took "Media Requests" off `#/area/executive`.

Idempotency was asked in both senses: a second read of the converted map is value-identical, and
**replaying the same wholesale copy** — the shape a restore of a pre-3-September snapshot leaves,
and the one case where a wholesale copy still wins over an override map — converts to the same map
it converted to the first time.

### Over HTTP

`ops/suite_lists.mjs` leg B on the 8901 rig, for all three lists:

```
  B · an old wholesale copy, converted once and removed
  ok   the contacts wholesale copy converts to an override map
  ok     the shipped row the old copy does not carry is LEFT ALONE, not hidden
  ok     so the migration hides nothing at all
  ok     the old contacts_list key is removed
  ok     reading it a second time converts nothing and changes nothing
  …(the same block for links and for workshops)
  ok   a shipped row is HIDDEN, never deleted — it is still in the list to be put back
115 passed, 0 failed
```

**CLOSED.**

---

## 3 · `ops/suite_lists.mjs` jsonb key-order equality — **CLOSED**

### The reviewer's probe, re-driven

`node out/verify/p_migrate2.mjs` (`v3_migrate2.log`):

```
same? true
first  keys: [ 'v', 'rows', 'added', 'hidden' ] rows: 1 hidden: 0 added: 1
second keys: [ 'v', 'rows', 'added', 'hidden' ] rows: 1 hidden: 0 added: 1
stored linkRegistry after: null
```

It **no longer reproduces anything**, and cannot: after item 2 the migration hides nothing, so the
map has no multi-key object for jsonb to reorder. That is a consequence of the fix, not evidence
about it, so I built the shape the review actually described, directly.

### The shape, built directly

`node out/verify/v3_keyorder.mjs` (mine — `v3_keyorder.log`). It lifts `sameValue()` out of
`ops/suite_lists.mjs` by reading the file, rather than retyping it, so the thing under test is the
suite's own helper:

```
Two hidden links, written and read back
  ..   at write : {"public-site":true,"instagram":true}
  ..   read back: {"instagram":true,"public-site":true}
  ok   hiding two links is accepted and names both
  ..   the two SPELLINGS DIFFER — this is the shape the review measured
  ok   the suite's comparison (sameValue) holds on the same map
       JSON.stringify(read) === JSON.stringify(wrote)  ->  false

Does the looser comparison still refuse a real difference?
  ok   an EXTRA hidden row is not equal
  ok   a MISSING hidden row is not equal
  ok   a row hidden:true vs hidden:false is not equal
  ok   only the KEY ORDER changing is still equal
  ok   ARRAY order is still a real difference (row order is a claim)

8 passed, 0 failed
```

The two spellings are exactly the pair the review named. String equality is `false`; the suite's
comparison is `true`; and the comparison still refuses every real difference, so the assertion was
loosened in one dimension rather than neutered.

### And the suite carries the case itself

`ops/suite_lists.mjs` on the 8901 rig prints both spellings so a later reader can see whether they
still differ at all:

```
  B · two hidden links, written and read back
       at write: {"public-site":true,"instagram":true}
       read back: {"instagram":true,"public-site":true}
  ok   hiding two links is accepted and names both
  ok     and the map read back holds the same values as the map just written
115 passed, 0 failed
```

**CLOSED.**

---

## 4 · `adminSiteBackup` missing from `editlog.mjs`'s LABEL table — **CLOSED**

### The reviewer's own probe, re-driven

`SITE=http://127.0.0.1:8901 node out/verify/p_export.mjs` (`v4_export.log`), unmodified — a live
drive of all seven exports against `ops/dev.mjs`:

```
       adminRosterExport: label="The roster, downloaded"        next={"rows":3}
       adminEditsCsv:     label="The change log, downloaded"    next={"rows":3,"total":3,…}
       adminEventsCsv:    label="The events file, downloaded"   next={"rows":0,"weeklyRows":14}
       adminNoticeCsv:    label="Who has agreed, downloaded"    next={"rows":3,"docId":"legal",…}
       adminTrainingCsv:  label="Training records, downloaded"  next={"rows":6,"year":2026,…}
       adminSigninsIps:   label="Sign-in addresses revealed"    next={"rows":2}
       adminSiteBackup:   label="The whole intranet, downloaded"
                          summary="3 people, 7 stored rows, 0 training records"
                          next={"kv":7,"prefs":0,"events":0,"people":3,"signins":2,"progress":0,"person_alias":0}

24 passed, 0 failed
```

The review recorded the derived `"Site backup"` for that row. It now reads in the same voice as the
other six. Both halves carry it in the same position: `netlify/lib/editlog.mjs:121` and the Mock's
`EDIT_LABELS` at `repo/assets/js/app.js:1568`.

### The derived check that stops the next one

`SITE=http://127.0.0.1:8901 node ops/p5_editlog.mjs` (`v4_p5_editlog.log`):

```
  ok   every action flagged as an export has its own label (7 flagged)
  ok   adminSiteBackup answers
  ok   adminSiteBackup writes exactly one row
  ok   adminSiteBackup's row reads as a download, not as a pane
  ok   adminSiteBackup's row says how much of the site left the building
  ok   adminSiteBackup stores none of the file it handed over
88 passed, 0 failed
```

**CLOSED.**

---

## 5 · `docs/BUILD-AND-DEPLOY.md` §3 omitting `builtin-lists.mjs` — **CLOSED**

### The document

`docs/BUILD-AND-DEPLOY.md` §3 now opens **"Ten things. Seven are committed, three are not."**, the
table carries the row

```
| `netlify/lib/builtin-lists.mjs` | `netlify/lib/derive-builtin-lists.mjs` | **yes** |
```

and the rebuild block carries

```
node netlify/lib/derive-builtin-lists.mjs      # builtin-lists.mjs on its own — the build does NOT
```

Counted against the tree rather than taken on the document's word: `netlify/lib/` holds seven
`builtin-*.mjs` and two `derive-builtin-*.mjs`; the ten rows and the seven committed ones tally.

### The gate the document names

`node out/verify/v5_drift.mjs` (mine — `v5_drift.log`). It adds one row to
`repo/modules/contacts.json` without re-deriving, runs `gates/drift.mjs`, and puts the file back in
a `finally` block:

```
A · the gate on a clean tree
  ..   generated lists: builtin-lists.mjs matches repo/modules — contacts 12 · links 75 · workshops 4
  ..   52 findings (0 P0, 16 P1, 36 P2)
  ok   a clean tree: the gate reports builtin-lists.mjs as matching
  ok   a clean tree: no P0

B · one row added to repo/modules/contacts.json, NOT re-derived
  ..   P0 [generated-stale] netlify/lib/builtin-lists.mjs has drifted from
       repo/modules/{contacts,link-registry,workshops}.json
  ..   — committed holds contacts 12 · links 75 · workshops 4, the site's own JSON now gives
       contacts 13 · links 75 · workshops 4 — rows the files have gained: c99. The server would
       treat a row the FILE ships as one a director had added, which is the whole-list copy
       DATA-002 replaced. ops/build_public.mjs does NOT rebuild this one; regenerate with:
       node netlify/lib/derive-builtin-lists.mjs
  ..   53 findings (1 P0, 16 P1, 36 P2)
  ok   with the file stale, the gate NAMES netlify/lib/builtin-lists.mjs
  ok   …at P0
  ok   …and names the row the file gained
  ok   …and the run's tally now carries a P0

  ..   repo/modules/contacts.json put back: true
  ok   the gate is clean again after the revert

7 passed, 0 failed
```

The gate's P1 tally is **unmoved at 16**, which is what the review recorded and what `ops/check.mjs`
reports below. The review said only `ops/suite_lists.mjs` caught this; now `gates/drift.mjs` does
too, at P0, without a running rig.

**CLOSED.**

---

## 6 · Seven manifest addresses that painted Not Found, and the gate that called them clean — **CLOSED**

### The manifest

`gates/routes.json` holds **65** routes. None of the seven is in it:

```
still present: []          ← #/links #/people #/training #/module/bizdev #/module/governance
                             #/module/programs-playbook #/module/wellness-practice
```

Each keeps a dated note saying what it was and which address exists instead, and `source` records
the change. Spot-checked: `#/links` → "The address that exists is `#/module/links`, already in this
list"; `#/module/wellness-practice` → "There is no module with this id anywhere in `repo/`."

### The reviewer's own probe, re-driven

`node out/verify/p_shortroutes.mjs` (`v6_shortroutes.log`). No route was invented, so the seven
still paint what they painted — the point is that nothing claims they are addresses this site
serves, and their live twins do paint:

```
#/links                                98  "Page Not Found\n\nThe “links” page does not exist…"
#/people                               99  "Page Not Found\n\nThe “people” page does not exist…"
#/training                            101  "Page Not Found\n\nThe “training” page does not exist…"
#/module/links                        697  "Engagement\nLinks\n\nFind all links at links.badgersupports.org…"
#/module/people                      4591  "Executive\nPeople\n\nYour Badger Supports Team!…"
#/module/training                     476  "Business Development\nTraining\n4\nleft\n\nStart here…"
#/module/bizdev                        28  "Page Not Found\n\nBack to Home"
#/module/governance                    28  "Page Not Found\n\nBack to Home"
#/module/programs-playbook             28  "Page Not Found\n\nBack to Home"
#/module/wellness-practice             28  "Page Not Found\n\nBack to Home"
```

### The deeper fix: `gates/render.mjs` now FAILS on a Not Found page

Clean run, `node gates/render.mjs` (`v6_render_clean.log`):

```
  [R6] a Page Not Found is recognised by an unknown address → app:notfound:title + app:notfound:home
       ·  an unknown module → app:module:page-not-found + app:module:back-to-home
  [R1] 390px  — 65 of 65 addresses reached, 65 painted …  [R2] 0 console error(s)  [R3] 117 …
  [R1] 768px  — 65 of 65 …
  [R1] 1024px — 65 of 65 …
  [R1] 1280px — 65 of 65 …
  [R2] 0 console errors across every address at every width
  [R5] 2147 distinct [data-edit] keys collected at 390px, 0 carry two different texts

no findings
render: every address in the manifest paints, says nothing to the console, and shows its primary control.
```

R6 derives its signature from the site rather than looking for the words "Page Not Found", and it
derives **two** — one per not-found family.

### Does it bite? — the mutation

`node out/verify/v6_mutate.mjs` (mine — `v6_mutate.log`). One manifest row at a time is pointed at
a nonsense address; `gates/routes.json` is restored in a `finally`. I did it once per family,
because the gate derives two signatures and one break would only prove one of them:

```
an unknown module: #/module/people  ->  #/module/peple
  ..   4 findings (4 P0, 0 P1)
  ..   P0 R6-NOTFOUND  #/module/peple @390px
  ..   P0 R6-NOTFOUND  #/module/peple @768px
  ok   the gate reports R6-NOTFOUND findings
  ok   …and every one of them NAMES #/module/peple
  ok   …one per width (4)
  ok   …and the run is no longer clean

an unknown address: #/home  ->  #/hoem
  ..   4 findings (4 P0, 0 P1)
  ..   P0 R6-NOTFOUND  #/hoem @390px
  ..   P0 R6-NOTFOUND  #/hoem @768px
  ok   the gate reports R6-NOTFOUND findings
  ok   …and every one of them NAMES #/hoem
  ok   …one per width (4)
  ok   …and the run is no longer clean

  ..   gates/routes.json put back: true
  ..   the gate after the revert: no findings
  ok   the gate is clean again after the revert

9 passed, 0 failed
```

The finding names the address, at P0, at every width, in both families, and the gate goes clean
again the moment the manifest is put back.

**CLOSED.**

---

## 7 · The "for 1 rows" plural in the Contacts refusal — **CLOSED**

The refusal is still reachable — an *added* row with nothing in it is genuinely incomplete — so the
sentence can be read straight off the screen. `node out/verify/v7_plural.mjs` (mine —
`v7_plural.log`), folded preview, signed in as the demo super:

```
  ..   the pane starts with 12 rows, all shipped
  ..   one incomplete row -> "Unable to Save. Complete the description and identification
                              fields for row 13, then try again."
  ok   the refusal for ONE row does not say "1 rows"
  ok   it says "row" in the singular
  ok   it NAMES the row (13)
  ..   two incomplete rows -> "Unable to Save. Complete the description and identification
                              fields for rows 13, 14, then try again."
  ok   the refusal for TWO rows pluralises
  ok   it NAMES both rows (13, 14)

5 passed, 0 failed
```

`repo/assets/js/app.js:35674` interpolates `{s}` and `{rows}` rather than a fixed plural and a bare
count. Both halves of the fix landed: the plural, and the rows being named — which the predicate's
own comment had claimed it existed to do.

**CLOSED.**

---

## 8 · The CSRF absent-header allowance — **CLOSED (a stated limit, still stated)**

The limit is written immediately above the check it qualifies, `netlify/functions/api.mjs:157-161`,
four lines before `function fromAnotherSite(req)`:

> TWO HEADERS, AND ABSENCE MEANS ALLOW. Every browser in use sends `Sec-Fetch-Site` on every
> request it makes, so a browser that omits it is not the vector this closes. What omits both
> headers is a script: ops/dev.mjs, the eleven suites, curl, anything on a server. Refusing those
> would break every test on this project to close nothing, so **absence is allowed and that limit
> is stated rather than hidden.**

Re-driven anyway, `SITE=http://127.0.0.1:8901 node out/verify/p_csrf.mjs` and `p_csrf2.mjs`
(`v8_csrf.log`, `v8_csrf2.log`), both unmodified:

```
  ok   a WRITE with Sec-Fetch-Site: cross-site is refused 403
  ok   a READ is treated the SAME as a write (the code says reads included)
  ok   an Origin that is not this site's is refused
  ok   this site's own Origin is allowed
  ok   a forged Sec-Fetch-Site does not rescue a mismatched Origin
  ok   no headers at all is allowed — this is how every suite calls
  ok   a foreign-Origin form POST is refused
  ok   a form POST carrying NEITHER header reaches the router (absence means allow)
10 passed, 1 failed

  ok   adminPostAnnouncement cross-site is refused 403 and writes nothing
  ok   the same call same-origin succeeds and writes one row
  ok   a headerless text/plain form POST carrying a session cookie DOES write
4 passed, 0 failed
```

The one FAIL is the rig, not the code, and the review recorded the same thing: "the session cookie
is HttpOnly, Secure and SameSite=Lax" fails because `ops/dev.mjs:119` strips `Secure` from every
`Set-Cookie` on purpose (`127.0.0.1` is not https). The source is unconditional —
`netlify/lib/auth.mjs:303` — `HttpOnly; Secure; SameSite=Lax`.

Behaviour and statement both unchanged by the fix pass. **CLOSED** as what it always was: a
decision on the record, not a defect.

---

# The independent sweep

## The walk — every address in `gates/routes.json` at 1280 and 390

`node out/verify/p_walk.mjs` (the reviewer's, paths only) then `node out/verify/v9_assert.mjs`
(mine — it turns the brief's two assertions into pass/fail over the walk's own `walk.json`).
Signed in as the demo super `director@wisc.edu`; the demo member is walked beside it and reported,
not asserted. `v9_walk.log`, `v9_assert.log`.

```
walked 65 addresses x 2 widths x 2 principals = 264 loads
console errors: 0 loads
blank outlets: 4                    ← all four are the probe's own "(sign-in)" marker row
member redirected away from 28 addresses (every #/admin/* pane, and #/module/changelog)
```

```
  ..   65 addresses · 130 super loads · 130 member loads · 264 loads in all
  ok   super: 0 console errors across every address at both widths
  ok   super: no address paints a blank outlet
  ok   super: every address lands where it was asked to
  ok   member: 0 console errors either
```

**Primary control — the one place I had to look harder.** `p_walk.mjs` counts
`#view .btn-primary, #view button, #view a.btn, #view .btn`, and by that selector **12 addresses ×
2 widths = 24 super loads paint zero**: `#/admin`, `#/admin/section/{content,events,people}`,
`#/announcements`, `#/area/business`, `#/module/{changelog,initiatives,jobaids,legal,legal/a11y,people}`.
Two things settle it.

*First, they are not empty.* `node out/verify/v9_prim.mjs` (mine — `v9_prim.log`) revisits exactly
those twelve at both widths, widening to every visible interactive element in `#view`:

```
  #/admin                    116 chars ·  9 interactive · {"input":1,"a":8}      input:""  a:"People"  a:"Training"
  #/announcements            211 chars ·  1 interactive · {"a":1}                a:"Home"
  #/area/business           1279 chars · 25 interactive · {"a":25}               a:"Home"  a:"All Links"  a:"Accountability Tracker…"
  #/module/people           4591 chars · 82 interactive · {"a":80,"input":1,"summary":1}
  #/module/legal           46490 chars · 50 interactive · {"a":50}
  …(all twelve, at 1280 and at 390)
24 passed, 0 failed
```

Every one paints its primary control; they are navigation-and-list screens whose controls are
links, search inputs and disclosure summaries rather than `.btn`-classed buttons. `gates/render.mjs`
agrees from the other side — 117 primary controls measured per width, 468 visible `.btn-primary`
across the run, no findings.

*Second, nothing moved.* A machine diff of my `walk.json` against the reviewer's own
`/home/claude/wr/out/review/_work/walk.json` (taken on `967eaaa`, before the fixes):

```
my walk:    264 loads, prim==0 on 38
their walk: 292 loads, prim==0 on 66
of mine that are zero, also zero in the reviewer's walk: 38
differences: none
regressions (theirs painted, mine does not): none
```

66 − 38 = **28** = the seven removed addresses × 2 widths × 2 principals. The whole difference
between the two walks is the seven dead addresses leaving the manifest. Zero regressions in
painting or in text.

## `node ops/check.mjs`

`v9_check.log`. Verdict line:

```
everything passed — this is worth a deploy
```

Every tier-1 gate number, beside what the review recorded on `967eaaa`:

| gate | review, `967eaaa` | this run, `69b3626` |
|---|---|---|
| `parity` | clean | **clean** |
| `drift` | 16 P1 | **16 P1** (not blocking) |
| `coverage` | 264 P1 | **265 P1** (not blocking) |
| `placeholders` | 2 P1 | **2 P1** (not blocking) |
| `inplace` | clean | **clean** |
| `portready` | clean | **clean** |
| `security` | clean | **clean** |
| `render` | clean | **clean** |

One number moved: `coverage` 264 → **265 P1**, and it is item 4's doing exactly as the fix report
predicted — the Mock's `EDIT_LABELS` is a mirrored table of plain strings that this gate counts as
uncovered copy, and the fix adds a 48th. It cannot be keyed without breaking the byte-for-byte
comparison `ops/p5_editlog.mjs` makes between the two halves.

The ten source checks, three document checks, the build and its leak audit, the finder's judgments
and all **seventeen** suites are `0 failed`, including `every action, every tier of caller — 1160
passed` and `the file against the database, for the three editable lists — 115 passed`.

**The whole run, diffed against the review's own.** `diff /home/claude/wr/out/review/_work/check1.log
out/verify/v9_check.log` — five lines out of seventy:

```
19c19
<   the published output, built and audited — 4649 KB -> 2536 KB (2112 KB … left behind)
>   the published output, built and audited — 4652 KB -> 2537 KB (2115 KB … left behind)
27c27
<   the code map still matches the tree — MAP OK — 444 tracked files, 115 actions, 26 modules, matches the tree
>   the code map still matches the tree — MAP OK — 650 files (walked, not git), 115 actions, 26 modules
36c36
<   coverage — 264 P1 (not blocking)
>   coverage — 265 P1 (not blocking)
55c55
<   the edit log — and that reads leave no trace — 82 passed, 0 failed
>   the edit log — and that reads leave no trace — 88 passed, 0 failed
66c66
<   the file against the database, for the three editable lists — 100 passed, 0 failed
>   the file against the database, for the three editable lists — 115 passed, 0 failed
70d69
< CHECK_EXIT=0                                    ← the reviewer's harness appended this line
```

Line by line: **+3 KB of source** is the six commits' comments; **`coverage` +1 P1** is item 4;
**`p5_editlog` 82 → 88** is item 4's new derived check and its live drive of `adminSiteBackup`;
**`suite_lists` 100 → 115** is the cases items 1–3 added. The **MAP line is my rig, not the tree** —
I built this copy with `git archive | tar -x`, so `/home/claude/wv` has no `.git` and
`tools/make_map.py` fell back to walking the filesystem instead of asking git; the check still says
`MAP OK` and the same 115 actions and 26 modules. Nothing else in the run moved.

---

# Anything the fix pass broke

**Nothing that I could measure.** In detail:

1. **No route regressed.** The machine diff of the two walks above: 0 differences in painting, 0
   regressions, and the entire delta accounted for by the seven removed addresses.
2. **No gate rose.** Seven of eight tier-1 gate numbers are identical to the review's; the eighth
   (`coverage` +1 P1) is a predicted, explained consequence of item 4 and is not blocking.
   `ops/check.mjs` still ends `everything passed`.
3. **No suite regressed.** All seventeen are `0 failed`; two grew (`suite_lists` 100 → 115,
   `p5_editlog` 82 → 88 assertions) because items 1–4 added cases. The whole `ops/check.mjs` run
   diffs against the review's in five lines, all accounted for above.
4. **Both halves still agree** where these fixes touched both: `gates/parity.mjs` clean, and
   `ops/p5_editlog.mjs` compares the two label tables whole, order included — 88 passed.
5. **`gates/drift.mjs` gained a P0 check** (item 5), which can block `ops/check.mjs`. It is clean on
   this tree and I drove it red and back again. That is a real widening of what can stop a deploy;
   it is stated here so it is a decision on the record.

Three things that are **not** breakage but are worth having in one place, all of them named by the
fix pass itself under "found, not fixed", all confirmed present on this tree:

- **The Mock lowercases a contact's keywords and the server does not.** Newly *reachable* rather
  than newly broken: saving the shipped contacts list unchanged through the Mock now stores
  `{"c8":{"match":["education"]}}` where the server stores nothing (item 1 above). One word wide,
  no member-facing loss.
- **`gates/editable.mjs` still walks four addresses that paint a 404.** Its own literal ROUTES array
  at `gates/editable.mjs:90-91` still lists `#/module/programs-playbook`, `#/module/wellness-practice`,
  `#/module/bizdev`, `#/module/governance`; it does not read the manifest, so item 6 did not reach
  it. `QUEUE.md` carries this as V36. Read, not driven — it is tier 2.
- **`gates/route-exemptions.json` names the same four addresses in three gates' exemption lists**
  (lines 18, 22, 60). Four stale rows in a file whose whole job is to be read. Harmless — an
  exemption for a route no longer in the manifest is never consulted.

And one pre-existing observation of my own, outside the eight and outside this pass: **`#/announcements`
paints exactly one interactive element** (a "Home" breadcrumb) at both widths, for a super and for a
member. Identical in the reviewer's walk on `967eaaa`, so it predates all of this; recorded because
I looked at it and it is the thinnest screen in the manifest.

---

# Claims I could not test and why

- **Anything about the deployed site or the live database.** No network reads of
  `home.badgersupports.org`, no deploy. So `netlify/actions/content.mjs:284`'s statement that the
  live database holds a `linkRegistry` wholesale copy is still a reading of a comment, not a
  measurement — and with it, whether item 2's fix saves anything on this deploy or stays latent.
  Same limit the review and the fix pass both recorded.
- **Postgres, as opposed to PGlite.** Item 3's whole premise is that jsonb returns an object's keys
  sorted by length then bytes. That is what PGlite did here — I reproduced the exact spelling pair
  the review named — and it is documented Postgres behaviour, but Neon was not exercised. The fix is
  safe either way: comparing values is correct whatever the ordering.
- **Whether `listMigrate` ever runs in production**, and therefore what item 2 is worth. Driven only
  on databases I seeded.
- **What item 2 costs a director who used the pre-3-September editor.** A removal recorded only by
  absence now comes back on the first read. I proved the behaviour (`v2_after.mjs`) and read the
  price in `listMigrate`'s own header; whether any such removal exists is unknowable from here.
- **Tier 2 as a whole (`ops/audit.mjs`).** I drove `ops/check.mjs`, `gates/render.mjs` and
  `gates/drift.mjs` directly and everything `ops/check.mjs` itself runs. `gates/editable.mjs`,
  `gates/editing.mjs`, `gates/ux3.mjs`, `gates/honest.mjs` and the rest of tier 2 were not re-run —
  so `gates/editable.mjs` walking four dead addresses is measured by reading its ROUTES array, not
  by watching it walk them.
- **`ops/dev.mjs` as the rig for item 2's migration.** The brief asked for `p_migrate.mjs` "on
  `ops/dev.mjs`". The probe is in-process by construction and has to be — the migration needs a
  wholesale copy already in the store and nothing can write one over HTTP any more. The HTTP path is
  covered by `ops/suite_lists.mjs` leg B against the 8901 rig, quoted in item 2; I could not drive
  the reviewer's own probe through the function.
- **Whether the two blocking defects were ever live.** I verified the fixes against `69b3626` and
  the review's own measurements on `967eaaa`; I did not go back further than the review did.
