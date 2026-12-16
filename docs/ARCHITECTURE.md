# ARCHITECTURE

What the system is today, what it is becoming, and where the boundary between the two sits.
Measured 2026-08-14 against the source, not carried forward from earlier documents.

---

## 1. The stack

Static files built from `repo/` by `ops/build_public.mjs` into `public/`, served by Netlify.
**One function** at `netlify/functions/api.mjs` answering `POST /api`. **One Postgres database**
(Netlify DB / Neon), migrations in `netlify/database/migrations/`, applied on deploy.

Google Apps Script, `Code.gs`, the `/exec` web app, the EXEC Sheet as a live store and GitHub Pages
are gone and are not coming back. `repo/apps-script/` is empty. Any file telling you to edit
`Code.gs` is stale — six files under `repo/` and roughly twenty-five comments in `app.js` still do.
Fix them in the session that opens them.

**Where the public website answers from, measured 25 Oct 2026 with `dig` (evidence: live).**
`www.badgersupports.org` answers from `ghs.googlehosted.com`, a Google Sites address. The bare
`badgersupports.org` answers from Squarespace's four addresses (198.49.23.144–145,
198.185.159.144–145). `home` is a CNAME to `badger-supports-intranet.netlify.app`. The domain's
name servers are `ns-cloud-a1`–`a4.googledomains.com`. **The rebuilt public website**
(`Public Website/site/`, beside this folder) **is not live**: no record points at it. Its staff
sign-in and forms talk to Connect through `netlify/actions/publicsite.mjs` (evidence: local and
fixture — `ops/suite_public.mjs`). Pointing a record at it is a DNS change, and that is his to approve.

*History:* until 25 Oct 2026 this paragraph read "`badgersupports.org` stays on Squarespace, site
and DNS. The only DNS change anyone makes is one CNAME for `home`." The `home` CNAME was made. The
sentence was wrong about `www`, which answers from Google Sites; when that changed is not recorded.

---

## 2. Front end — as built

**Every figure in the table below is a dated snapshot from 18 August 2026 and all of them are now wrong.**
Re-derive before quoting: `wc -l repo/assets/js/*.js repo/assets/js/ui/*.js repo/assets/js/pages/*.js`.
The table also omits two files that `index.html` loads and the build versions — `motion.js` and
`key-aliases.js`. `MAP.md` is not a rescue: it is regenerated on a schedule of its own and trails the
working tree. Checked 16 September 2026. One file still dominates:

| File | Lines | Role |
|---|---|---|
| `app.js` | 23,700 | shell, routing, every screen, the Mock backend, `api()` |
| `editor.js` | 2,240 | edit-in-place runtime, a fork of the `edit-layer` skill |
| `module-skills.js` | 904 | the Skills Guide module only |
| `ui/shell.js` | 704 | header, nav, sub-nav, footer — one declared state machine |
| `ui/components.js` | 900 | DOM-building helpers for the rebuild |
| `ui/router.js` | 431 | the new async router |
| `ui/dom.js` | 420 | DOM utilities |
| `pages/events.js` | 940 | the one page ported to the new model |
| `config.js`, `icons.js` | 144 | configuration, editor icon set |
| `copy-index.js`, `img-manifest.js` | generated | by `fold_preview.py` |

CSS is 7,873 lines across seven files, `intranet.css` alone 4,956.

**The rebuild is real but partial.** A new component layer, a new non-re-entrant router and a new
shell exist and work — and only **Events** uses them. Everything else still paints through the
legacy `route()` at `app.js:8917`, an if/else chain that re-enters itself when data is missing.
Both routers coexist safely: `route()` hands off at its top to `ROUTER.go()` for ported addresses.
Any statement that "the old front end is gone" describes the intent, not the tree.

### The eight things that make replacing a screen hard

1. **The Mock is 5,155 lines interleaved into `app.js`** (21.8% of it), implementing 96 actions
   and persisting to `localStorage` under `bsi_mock_v5`. It shares helpers and constants with the
   UI code around it. Replacing the UI without extracting the Mock first means either carrying it
   or rewriting it.
2. **Two paint orders.** Nav and sub-nav paint inside `route()` for legacy addresses and inside
   `afterRoute()` for ported ones. Every ported screen has to move its chrome call.
3. **Screens are one `$view.innerHTML = "…"` string.** `render*` functions — 35 on 16 September 2026; count them with `grep -cE '^\s*function render[A-Z]' repo/assets/js/app.js` rather than reading a number here. No component
   boundary except in `pages/events.js`.
4. **Admin is an id-string dispatcher over 21 panes, roughly 5,260 lines.** Find it by
   the string `function renderAdmin(pane)`, never by a line number — every anchor into this block
   has gone stale at least once. `ADMIN_PANES` holds 22 entries: 19 with a real renderer (one of
   them `hidden: true`, reached only by clicking a name) and 3 signposts carrying a `route:` field
   that redirect out of Admin before any `p.id` test runs. The chain is kept in step with the
   array by hand and has fallen out of step twice. Every pane reimplements its own list, form,
   CSV and save cycle.
5. **Edit keys are one flat global map.** `data-edit="home:kicker"` — a hand-typed string per call
   site, with no build-time uniqueness check. Two elements sharing a key share content, silently.
   This is the migration in §7.
6. **`hydrateReqs()` patches every API response on the client** (`app.js:7422`), refilling
   `module`, `url` and blank `title` on training rows. A rebuilt screen that does not call through
   `api()` renders those rows blank.
7. **Two independent multi-step flows sharing no code**: the training track module (`STEP`, about
   `app.js:28730`) and roster import (`adminImport`, about `app.js:35528`). Corrected 16 September
   2026 — this item named four, and two of them are gone. `TOUR` does not appear in `app.js` at all.
   `adminYearSetup` was deleted on 26 August 2026; its headstone is still in the file and the
   `yearsetup` Admin pane outlived it. **All four line anchors it carried were also wrong**, which is
   the general case here: find a function with `grep -n`, never by the number a document prints.
8. **Tokens are split across five `:root` blocks in three files — `tokens.css`, `components.css` and
   `training.css`, and 289 hex literals sit outside
   them.** Two-class scoping for component rules is convention, not enforcement — 198 single-class
   selectors against 56 scoped ones in `components.css` alone, and `intranet.css` carries dozens of
   comments recording specificity bugs caused by exactly that.

### The edit layer — the binding constraint on any new markup

`editor.js` attaches purely by attribute after every paint. New markup must honour all of this or
lose editability silently:

- `data-edit` / `data-cms` — editable text. **The key must be globally unique across the site.**
- `data-edit-img`, `data-edit-icon` — swappable image, icon slot from `window.EDIT_ICONS`.
- `data-block` on each child + `data-block-list` on the container — reorder, hide, duplicate.
  Order cannot be saved without the container key.
- `data-edit-tpl` + `data-edit-vars` — a templated sentence. **What an edit stores is the
  template**, which is why a contact token stays correct when the post changes hands.
- `data-nostamp` — opt out. Legitimate on counts, positions and progress numbers. A blanket
  nostamp over prose is itself a defect.

Nothing validates any of this at build time. A rebuild has to police it, or `docs/CHECKS.md`'s tier 1
has to.

---

## 3. Back end — as built

**The actions — `MAP.md` prints the count, measured from the route table —** sit across the files in
`netlify/actions/`, plus the router and the files under `lib/`. Both are countable and neither number
belongs in this sentence: `ls netlify/actions/*.mjs` and `ls netlify/lib/*.mjs | wc -l`. *Corrected
16 September 2026 (CONT-7): this said "four files" and named `content.mjs`, `people.mjs`,
`events.mjs` and `training.mjs` with an 18 August line count each. There were five — `usage.mjs`
had existed for a day — and every line count was low, one of them by more than double.*

Settle the count from the code, not from a document — four different figures (62, 63, 81, 96) are
in circulation across the old documents and at least three of them are wrong.

**The router is the strong part of this system.** `assertTiers()` and `assertGrants()` run at
module load and **refuse to boot** if any action has a missing tier or a grant names a
`super`/`public`/`user` action. Per request: parse → look up action → read session → privacy-notice
acceptance gate → tier check → grant check (widens only, never narrows) → `area` resolves from the
caller's own `profile.area` and never from the request → rate limit → dispatch inside
`trackWrites()` → generic error out.

Tiers, measured 2026-08-14 with comments stripped: `public` 5 · `user` 31 · `admin` 46 · `area` 1
· `super` 16 — **an 18 August snapshot, and every figure in it is now wrong.** On 16 September 2026 the
same command gave **125** — `public` 5 · `user` 36 · `admin` 55 · `area` 1 · `super` 28. Four documents have carried four different figures here and `MAP.md`
carries a fifth, so trust none of them. Re-derive it, every time:

```bash
cat netlify/actions/*.mjs netlify/functions/api.mjs | \
  perl -0777 -pe 's{/\*.*?\*/}{}gs; s{//[^\n]*}{}g' | \
  grep -oE 'tier:\s*"(public|user|admin|super|area)"' | sort | uniq -c
```

Counting **without** stripping comments gives 48 admin and 21 super, and that is where at least
one wrong figure in circulation came from.

### Tables

`people` (PK is the column `username`, whose value is the lower-cased address — CLAUDE.md names it
the same way, and every foreign key in the schema references `people(username)`) · `credentials` · `sessions` (PK = SHA-256 of the cookie) · `signins`
· `progress` (PK year + username + module + item) · `prefs` · `person_alias` (PK = the address) ·
`kv` (JSONB catch-all, prefix-scanned: `ann:` `shout:` `evimg:` `photo:` `ovimg:` `rem:`) · `edits`
· `acceptances` and `notice_versions` (both **append-only, enforced by database trigger**) ·
`passkey_credentials` (one row per bound passkey, PK the credential id — migration 053) ·
`passkey_challenges` (WebAuthn ceremony challenges, kept only as SHA-256 hashes, single-use) ·
`events` · `usage` (feature-use records — the four acts §2.F of the privacy notice names, created
16 September 2026 by `014_usage` and extended by `015_usage_detail`).

Public team exports read current eligible profiles, then fetch their photo pairs in bounded batches and retain only
the selected rendition's version hash. Individual public photos read the same source pair afresh. Authenticated
account/person portraits join the current active person with both photo keys in one statement before applying the
existing visibility rules. These reads keep no portrait or roster cache; compact boot/directory photos and the Mock's
portrait selection, visibility and response shapes are unchanged.

**Do not recreate a database from the paragraph above.** The list comes out of the migrations, and
`usage` was missing from this one between the migration landing and this correction — a table short
in the single list a person restoring a lost database would read (CONT-7 / REQ-8, 16 September 2026):

```bash
grep -rhoiE "CREATE TABLE( IF NOT EXISTS)? +[a-z_\"]+" netlify/database/migrations/*/migration.sql \
  | awk '{print tolower($NF)}' | sort -u
```

15 migrations on disk, 16 September 2026 — `ls netlify/database/migrations/`. `010` backfills `people.profile.area`, closing a proven privilege escalation
that had been reading a substring of a free-text field. `011` moves events out of a single `kv`
array into their own table and leaves the old row aside as `events_before_011` rather than
deleting it. Its rollback lives outside the migrations tree on purpose.

**A new person-linked table is not done until it is classified** (rule, 13 November 2026 —
the overnight audit's C-D1, built in the §4 bundle). A merge deletes the absorbed `people`
row, so a table the merge does not move and the schema does not cascade loses its rows
silently — no error, no orphan, just absence — and a table with no foreign key and no
written reason leaves rows pointing at a person who no longer exists: the same seam, the
opposite failure. So a migration that adds a table holding a person column (`username`,
foreign key or not) states two things before it ships, in its own header and in the merge's
account in `netlify/actions/people.mjs`: **(1) its delete behaviour** — `ON DELETE CASCADE`,
`ON DELETE SET NULL`, or no foreign key with the reason written (the standing examples are
`acceptances`, whose consent record must survive the account, `spill_own_forms`, and
`signins`, which must be able to name addresses that have no account); and **(2) its merge
treatment** — moved, merged, left alone as a record of what happened, or gone with the row.

Today's state, verified 12–13 November 2026 (audit verification pass 1, C18, and a
mechanical re-scan of the migrations against the merge's statements): the classification is
complete. All 32 tables holding a foreign key to `people(username)` are accounted for —
each is named by a statement in `adminMergePeople`, or declares `ON DELETE CASCADE` and is
meant to die with the row (`public_sso_codes`, `spill_sso_codes`, `spill_setup_links` —
short-lived sign-in codes). One case predates the rule and is named here rather than
grandfathered by silence: `proj_item_assignees.username` (migration 050) has no foreign key
and no written reason — classifying it, one way or the other, is a small follow-up owed.
The standing gate C-D1 asks for (fail when a table names `people` in neither place) is not
built yet; the re-scan behind this paragraph was mechanical and repeatable, and wiring it
into `gates/` is a recorded next step, not a silent omission. Migration 053's two tables were
classified in their turn, in the migration's header and the merge's account, as the rule asks:
`passkey_credentials` is **moved** to the surviving account on merge (a bound passkey is the
member's own sign-in, and follows them) and dies with the row otherwise (`ON DELETE CASCADE`);
`passkey_challenges` is gone with the row (cascade) — a ceremony in flight is not a record.
Migration 052's `auth0_identities` and `auth0_signin_attempts` stand dormant since the same
day's native build retired the Auth0 route: no code reads or writes them, and they are kept
rather than dropped, as production tables are not dropped.

Identity: wisc.edu address plus password, PBKDF2-SHA256 at 210,000 iterations, salt and count per
row. httpOnly/Secure/SameSite=Lax cookie; the database stores only its hash. Lockout is five wrong
at one address in fifteen minutes and fifty from one network — high on purpose, because campus wifi
shares addresses.

Progress is per academic year (`month >= 7 ? y : y-1`, read in `America/Chicago`). Midnight on
1 July in Madison resets automatically; prior years stay archived. Corrected 3 September 2026 —
until then both halves read the host clock, so on a UTC server the year turned over at 19:00 on
30 June.

### The seam that keeps costing money

**The server does not read the site's own data files.** `repo/modules/*.json` ships with the static
site; the database stores only *decisions about* those things. `netlify/lib/builtin-content.mjs`,
`builtin-training.mjs` and `builtin-lists.mjs` are **generated at build time** from
`repo/modules/*.json` — so the server holds a frozen copy, and an edit to a module JSON that is not
rebuilt silently diverges from what the server enforces.

Everything keying off the server's copy degrades plausibly rather than loudly. The test, for every
field the server returns: **which half actually knows it?** A field the server merely passes
through is a field it will one day return empty.

Two fixes, not alternatives. **Display belongs to the client** — hydrate at the one seam every
caller passes through, never in each renderer. **Rules belong to the server** — derive the fact
into the function bundle at build time; never hand-maintain a second list, and never accept it from
the client, which is not a guard.

### Three field registries, not one

`netlify/lib/fields.mjs` genuinely is the single definition of a **roster** field — 28 descriptors on 16 September 2026
generating the CSV template, header aliases, typed parsing and the `fieldRegistry` action, and
`people.mjs` refuses to boot if it ever declares the reserved `area` key. But resources carry their
own 45-column `RES_COLS` in `content.mjs`, and events their own `EV_COLS` in `events.mjs`. The
one-registry rule is true of one domain out of three.

---

## 4. Target — capability modules

The frontend should ask for a capability and not know how it is stored. These are the boundaries
the existing action list already implies; adopting them is renaming and regrouping, not rewriting.

| Module | Owns | Tables |
|---|---|---|
| **Accounts** | `login, resume, forget, me, changePassword, bootstrap` | `people, credentials, sessions, signins, person_alias` |
| **People** | `adminRoster, adminImportPeople, adminSavePerson, adminPerson, adminTidyRoster, fieldRegistry, directory` | `people` |
| **Permissions** | `adminSetTier, adminSetActive, adminSetGrants, adminSetPersonArea, adminSetSpillAdmin, alias + merge, adminResetPassword` | `people, person_alias` |
| **Training** | `trainingPlan, completeRequirement, adminSaveTrainingPlan, adminAssignTraining, adminMarkTraining, adminTrainingMatrix/Csv, add/deleteRequirement, moduleContent` | `progress`, `kv:training_*` |
| **Events** | every `event*` and `adminEvent*`, `setEventInterest` | `events`, `kv:evimg:*`, `kv:event_types` |
| **Resources** | `resources, adminSaveResources, adminImportResources, resourceVersions, contacts, adminSaveContacts` | `kv` |
| **Announcements** | `announcements, adminPost/DeleteAnnouncement, shoutouts, post/deleteShoutout` | `kv` |
| **Consent** | `noticeState, acceptNotice, noticeDoc, adminNotice*` | `acceptances, notice_versions` |
| **Site content** | `overrides, adminSaveOverrides, areaContent, adminSaveArea, linkRegistry, quiz` | `kv` |
| **Audit** | `adminEdits, adminEditsCsv, adminSignins, adminSigninsIps` | `edits, signins` |
| **Versioning** | `siteVersions, adminSnapshotSite, adminRollbackSite` | reads every store — legitimately cross-cutting |
| **Year setup** | `yearSetup, adminMarkYearSetup` | `kv` |

`boot` belongs to none of them. It is a router-level composition that batches eight reads into one
request, and it stays in the router.

**Actions shaped by a screen rather than by the domain** — these will fight a rebuild and should be
reshaped or dropped as their screen is replaced: `boot` (composes exactly what today's load
sequence wants), `directory` (flat field list matching the current person page), the notice CSV
round-trip (shaped for Excel's quirks), the `events` payload's `hasImage`/`image` split (exists
because of a 210 px card decision), `adminWithdrawEvent` (superseded by `adminHideEvent`). The workbook stub that stood beside it
was removed on 3 September 2026, along with the store nothing wrote and the client that read it.

---

## 5. What the front end is becoming

Not a merge of old and new. **Replace a screen with the approved design and connect the capability
behind it.**

The order matters and it is the order in `docs/WORK.md`:

1. **Extract the Mock** out of `app.js` behind the same `api(action, payload)` contract, so demo
   mode survives a UI rewrite without carrying 5,155 lines into it.
2. **Re-key the overrides** (§7) so no rebuilt screen can orphan somebody's edit.
3. **Port screens onto the new router and component layer, one batch at a time**, each batch
   leaving the site working.
4. **Extract the wizard** from the strongest of the four existing step implementations rather than
   writing a fifth.

Keep the parallel implementations short-lived. Two routers is tolerable while Events is the only
ported page; two routers across a half-ported Home is where paint-order bugs live.

---

## 6. IDs

| Thing | Identifier | Minted by | Stable? |
|---|---|---|---|
| person | lower-cased email address | roster import / admin add | yes; merges resolve through `person_alias`, which is keyed on the **address** |
| event | `ev` + 10 hex | server, `shortId(10)` | yes, and renumbering is forbidden in code comments |
| contact | `c<n>`, minted on save | server | yes — training sections reference contacts by id |
| module | hand-authored slug in `registry.json` | content author | permanent — `progress` rows key on it, so renaming resets completion |
| requirement | slug of the title, `req`+random fallback | server | same |
| resource | `id` inside the 45-column blob | import | opaque string |
| edit key | hand-typed `ns:key`, and in seven places derived from data | whoever wrote the call site | **not stable — this is the problem in §7** |
| edit-log row | BIGSERIAL | database | fine, never referenced externally |

**Before referencing any record by id, read its write path.** `adminSaveContacts` once dropped the
`id` on every save — harmless for weeks, because nothing pointed at one, and a silent data-loss bug
the moment something did. Ids are minted, kept, and never renumbered.

Renumbering risk concentrates wherever an id is embedded in `progress.item_id` / `module_id` or in
a `kv` prefix key (`photo:<username>`, `evimg:<id>`). Changing any of those orphans completion
history or images.

---

## 7. The one migration that has to happen first

Every editable string on the site is keyed by a hand-typed label in a single flat map. Measured
2026-08-14: **3,894 distinct override keys** — 2,613 reachable by crawling the rendered pages, plus
**1,281 that no DOM crawl can ever see**, because `edt()`, `edf()` and `edth()` return a plain
string with no element (dialogs, toasts, attributes, error branches). Every earlier figure in this
package, including 2,595, was the crawl alone. **The tool this line named is not in this repository.** `tools/rekey_export.py` has never been tracked
here and `find . -iname '*rekey*'` returns nothing, so the figures above cannot be re-derived by any
documented route. Treat them as a 14 August 2026 snapshot until an export is rebuilt. (16 September 2026.)

They are mostly literals inside `ed()` / `edt()` / `edb()` / `edfb()` calls, and in seven places
they are **derived from data**, which is worse: one key was built from a link's own URL, so six
lessons sharing a Canva address shared one key and two of them carried different text. Rebuild the
markup and the keys change; change the keys and every edit a director has made is orphaned.

**39 keys collide today** — one key emitted from more than one place. Two were serious: the Canva
key above, fixed 2026-08-14, and `data-block-list="contacts"`, one literal rendering on all five
area pages, so a single stored block order applies to all of them. The rest were listed in
`out/rekey/collisions.csv` — **which does not exist**, nor does `tools/rekey_plan.md`. Both went with the
toolchain. `data-block-list="contacts"` is still a single literal in `app.js`, so that defect is unfixed.

**Re-key before rebuilding, as its own shipped batch.** Nicholas ruled this 2026-08-14. The plan file is **missing** (above); what survives is the summary in summarised in `docs/WORK.md` batch 0. The shape: export every key with its rendered string and route, assign a
permanent `screen:section:field` key, write a forward map, migrate the stored `kv:overrides` rows
through it, and verify by count and by sampling that every previously-overridden string still shows
its override. Nothing is deleted; the old key stays as an alias.

One smaller migration is left, cheap and worth doing while the keys move: fold
`adminWithdrawEvent` out, and give resources and events the same registry treatment roster fields
already have. The workbook stub that used to stand beside it went on 3 September 2026.

**Do not change a persistent identifier without writing down what breaks.** That sentence is the
rule; §6 is the list.

---

## 8. What can be edited, by whom, and how it is kept (PLAT-C2)

Measured 25 October 2026 from the tree: **279 actions** in the router's table, **29 site stores**
in `SITE_STORES` (`content.mjs`), **18 keys and 14 prefixes** deliberately outside them
(`NOT_A_SITE_STORE` in `ops/p11_siteroll.mjs`, each with its reason), a copy index of **6,664**
strings over 13 routes, **640** distinct `srv:` message keys in `netlify/`, and **7** menu entries.
Every action below is checked by the router before it runs (`netlify/lib/api.mjs`), and every write
leaves a change-history row: an action with no entry in `LABEL` is written with a derived label
(`labelFor`, `netlify/lib/editlog.mjs`), and only a maintenance action such as `setEventInterest`
writes none, by design.

A Save publishes at once, everywhere; there is no second Publish step. **Version** says what can be
gone back to. **Conflict** says whether two directors' edits are merged or refused rather than the
later one silently winning.

| Category | Editing path · tier · grant | Version | Conflict | Gaps | Read from |
|---|---|---|---|---|---|
| **Strings** (body text, buttons, headings, tooltips, empty states) | the pencil and Search All Text → `adminSaveOverrides` · super | a restore point only when somebody takes one (`adminSnapshotSite`) or rolls back; none on save | per string, `mergeBucket` | super only; 185 occurrences of 43 strings unreachable, each with its reason (AM12-7) | `editor.js`, `content.mjs`, `merge.mjs` |
| **Attributes** (labels, placeholders, alt text) | the same, `t`/`T` kinds · super | as strings | per key | as strings | `editor.js` |
| **Server messages** | none at runtime: `fmt(key, tpl)` ignores its key in both halves | git | — | **640 keys editable only in source, in both halves** | `netlify/actions/*.mjs`, `app.js` |
| **Navigation** | labels as strings, key `chrome:nav:<key>` · super | as strings | per key | order, rank and who sees an entry are code | `shell.js` |
| **Sections and layouts** | hide, reorder, duplicate: the `blocks` bucket · super; area pages: `adminSaveArea` · area | blocks as strings; areas inside a restore point | blocks as one atomic entry; **areas last write wins** | `data-block-list="contacts"` is one key across five area pages (§7) | `content.mjs`, `editor.js` |
| **Forms** | dropdown answers: `adminSaveChoice` · admin; labels as strings | none — `fieldChoices` is outside restore points | **last write wins** | which fields exist is code (`fields.mjs` 28, `RES_COLS` 45, `EV_COLS`) | `choices.mjs`, `fields.mjs`, `events.mjs` |
| **Feature settings** (mail, invites, volunteering, events, goals, rewards, menu modules, SPILL desk, quiz, training plan, organisation) | one action each · super, except quiz, training plan and volunteering · admin | in a restore point, except mail, invite and volunteer settings and their words | `adminOrgSave` and `adminVolSave` refuse a stale save; **the rest last write wins** | — | `mail.mjs`, `invites.mjs`, `volunteer.mjs`, `goals.mjs`, `rewards.mjs`, `org.mjs`, `training.mjs`, `content.mjs` |
| **Links and contacts** | `adminSaveLinks` · admin · links; `adminSaveContacts` · admin · contacts; `adminSaveWorkshops` · admin · workshops; `adminSetLinkHidden` · super | in a restore point | per item, `saveListOverrides` | — | `content.mjs` |
| **Media** | page pictures and icons: the `images`/`icons` buckets · super; email pictures: `adminEmailPicture` · super | page pictures in a restore point (`ovimg`) | per key | event pictures and member photos are outside restore points by design | `content.mjs`, `opens.mjs` |
| **Content lists** | resources `adminSaveResource` · admin · resources; events `adminSaveEvent` · admin · events; announcements post and edit · admin · announcements; home lists · admin; notices `adminSaveNotice` · admin | resources keep 12 automatic versions; events version on import, paste and rollback; notices keep every version | resources, announcements and notices merge per field; events refuse a stale `baseRev` when sent; **home lists last write wins** | announcements keep no version, but their history row holds the words before and after | `content.mjs`, `events.mjs` |

**What this leaves undone, in order of reach:** the live edit layer is super-only; it keeps no
version on save; fourteen saves are last write wins (area pages, the two home lists, dropdown answers,
module visibility, the SPILL desk, the quiz, the training plan and six settings actions);
server messages and form structure are source edits; no action reverts one change-history row.
