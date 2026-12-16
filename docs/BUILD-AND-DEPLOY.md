# BUILD AND DEPLOY

What is deployed, how it is built, what is generated, and how each generated thing is rebuilt.
One document, because these four questions have one answer between them.

---

## 1. What is deployed

Two artefacts, from one repository, on one push.

| Artefact | Built by | Served as | Contains |
|---|---|---|---|
| **the static bundle** | `node ops/build_public.mjs` → `public/` | the Netlify CDN | `index.html`, `manifest.webmanifest`, `assets/`, the published `modules/*.json`, `LICENSE`, `NOTICE.md`, `robots.txt` |
| **the function** | Netlify's esbuild, from `netlify/functions/api.mjs` | `POST /api` | the action router, its actions (`MAP.md` prints the count), and everything under `netlify/lib/` |

**Every published script is minified, and its source map is kept off the CDN** (25 Oct 2026, XSEC-2): after its
comments are stripped, each `.js` but `config.js` goes through esbuild (`minify`, top-level names kept). Its map and its
readable text, `<name>.js.map` and `<name>.src.js`, are written to `release-maps/<version>/` beside `public/`, never
inside it, at the same path the script has in `public/`; `release.json` there names the commit and each script's hash.
The folder is ignored by git, and the newest ten releases are kept. No published file carries a `sourceMappingURL`,
and the leak audit refuses a `.map`, a `.src.js` or that word anywhere in `public/`. Netlify discards the folder with its
container, so a live release's maps are made by building its commit again: the build is deterministic, and the version
in the script's address is the hash of what `public/` held. A stack trace from the site is read with
`node ops/publish.mjs --resolve < trace.txt` (`--release <version>` for an unversioned script).
*History:* from 5 to 25 Oct 2026 (LH-2, LH-4) the map and the `.src.js` were published beside each script, the map was
served as JSON by a `netlify.toml` rule so it was compressed, and a script's last line named its map. His instruction of
24 Oct 2026 — "Stop packaging those artifacts or map directives/headers in `public/`." — ended all three.
**Every published stylesheet is minified too** (16 Oct 2026, Q20): after its comments are
stripped, each `.css` goes through the same esbuild (`minify`, no map), and so does the critical-shell block inlined
into `index.html`. `favicon.ico` is published at the root. esbuild is a `dependency` so Netlify's install has it; `index.html` also gets a
`<link rel="preload">` for `modules/registry.json` at the build's own stamp, which boot() would otherwise ask for only
after app.js has run.

Nothing else in this repository reaches a member. Not `gates/`, not `tools/`, not `docs/`, not the
checks. Deleting all of them would not change a byte that is served — that is measured, not
assumed, and §5 says how to re-measure it.

The database is Netlify DB (Neon Postgres). Migrations live in `netlify/database/migrations/` and
**a failed migration blocks the publish**, so a broken deploy never replaces the working one.

### What one visit costs, measured 25 Oct 2026 (PLAT-C4)

Measured on the laptop, not promised. The rig was `ops/dev.mjs --no-build --seed` with `BSI_COUNT_SQL=1`, which
adds an `x-sql-count` header to every reply on the local rig only. A browser signed in as three fictional accounts
(member, director, super admin) and opened every address in `gates/routes.json`. It released `/api` calls one at a
time, so each count belongs to one call. Figures are calls / database statements.

| Path | Before | After |
|---|---|---|
| Sign-in, member · director · super | 17/205 · 17/215 · 19/231 | 11/140 · 11/145 · 13/161 |
| Each Events screen, director · member | 4/42 · 4/37 | 3/34 · 3/29 |
| `#/events/<id>`, director | 8/84 | 3/34 |
| `#/admin/rwhistory`, director | 12/129 | 2/19 |
| Every screen, member (45) · director (77) · super (77) | 100/1050 · 174/1862 · 208/2231 | 87/941 · 143/1574 · 174/1917 |
| Whole visit, member · director · super | 128/1385 · 202/2211 · 244/2662 | 109/1211 · 165/1853 · 203/2270 |

Four changes made those numbers. Sign-in no longer draws Home twice: the router painted the screen, and the
sign-in step then painted it again. The Events screens pass the directory they already hold to the contact
lookup, where each one used to read it again. `#/events/<id>` loads the events once, where it used to load them
twice. Change History asks for every kind of change it shows in one read, through a `whats` list. That list is
on the server (`netlify/lib/editlog.mjs`, `adminEdits` in `netlify/functions/api.mjs`) and in the Mock, and both
were proved to fail on broken code. Home after sign-in, and the event an address opens, are unchanged.

**What repeats and is not waste.** `moduleContent` and `noticeState` each appear twice on some paths, once for
each of two different documents, and each is held after its first read. The volunteer records read twice on
purpose: the first read learns the current year, and the second loads it. Asking for "the current year" in one
call is proposed, not built, because it changes both halves.

**The floor under every call is 6 statements.** Every call reads the session (one join), reads the notice version
(two lookups) and counts itself against the rate limits (three writes: per minute, per caller per day, and the
whole site per day). A cache for the notice version was considered and rejected in `netlify/functions/api.mjs`:
for a consent gate, a fresh read is worth more than the saving. Two folds are proposed, not built. One would
write the three rate counts in one statement. The other would read the notice version inside the session's
existing join.

**The timers.** The three Apps Script timers call around the clock. Counted through the suites, with a counting
line added in a scratch copy only, a timer call answered from its quiet note ran 0 statements. One that reached the database ran 6 to 11: the mail sender's check ran 9 to 11,
the newsletter check 6 and the backup pull 9.

**Transferred code.** The built `index.html` asks for 23 files up front: 2,628 KB raw, 552 KB brotli. Of the
brotli total, `app.js` is 348 KB and `events.js` 59 KB. The minified scripts, the critical CSS and the copy index loaded only for
editing are unchanged.

**What the rig gets wrong.** It moves on after 600 ms with no request. While a second rig was running, that cut
some screens short and moved their calls to the next screen. Revisiting within 20 seconds also reuses the
announcements and newsletters reads. Both effects show in the super account's after figures: Home is up 14
statements, and the volunteer records are down 16 because that screen's second read never ran. The director's
run on the same code reads the records correctly. Before you believe a regression, run one rig at a time and
compare call by call.

## 2. How a push becomes a deploy

`netlify.toml` decides three things:

```toml
ignore   = "[ -n \"$CACHED_COMMIT_REF\" ] && git diff --quiet \"$CACHED_COMMIT_REF\" \"$COMMIT_REF\" -- repo ops netlify netlify.toml package.json package-lock.json"
command  = "node ops/build_public.mjs"
publish  = "public"
```

**Only those six paths start a build.** A commit touching only `docs/`, `gates/`, `tools/`,
`QUEUE.md` or `README.md` skips the build entirely and costs nothing.

A push to `main` publishes to members and costs 15 credits. **There are no deploy previews and no
branch deploys** — his correction of 31 August 2026 — so a push to any other branch deploys nothing,
and the local `npm run check` is the only pre-push proof there is. Corrected 16 September 2026; this
document had told the reader to use a preview before every merge, in bold. The same fact had four
different versions across this file, `CLAUDE.md`, `netlify.toml` and `docs/RUNBOOK-backend.md`
(DEP-7 / CONT-5); all four now say this one, and **`docs/RUNBOOK-backend.md` is where the rollback
procedure is** for a deploy that reached members and should not have.

`public/` is **not committed**. Netlify rebuilds it from the repository on every deploy, so nothing
you delete locally can reach the CDN.

### When a push counts as live (22 November 2026, his ruling)

A push counts as live only when **the new deploy is the one answering**: Netlify's deploy of
that exact commit stands published, and the live `index.html` carries the build stamp — the
`/assets/v/<version>/` its scripts name — of that commit's own build. A successful push is not
proof, and neither is the site answering: the Status page and every health read are served by
whichever deploy is current, and the previous deploy answers them just as well as the new one
would. Badger SPILL recorded three publishes as live on 21–22 November 2026 on exactly that
evidence; none of the three ever served, because an invalid `netlify.toml` had refused every
deploy while the old one kept answering. Whoever runs his publish file reads the deploy and
the stamp, never the health answer alone.

The public site and SPILL publish by building on the laptop and deploying from the terminal,
so a failed build shows in the window before anything is live. Connect has no terminal build
to watch — the publish **is** the push, under the same 31 August 2026 ruling — so the pre-push
`npm run check` carries the whole proof, and tier 1 now refuses the two faults Netlify refuses
before it builds anything: `netlify.toml` is parsed whole, the way Netlify parses it
(`ops/p32_netlifytoml.mjs`), and no two migrations share a number
(`ops/p27_migrationnumbers.mjs`, standing since the 13 November 2026 deploy it followed).

### Cache safety, and why it is not fragile

`ops/build_public.mjs` writes the files in its `VERSIONED` array — the ones `index.html` names by
address — into `/assets/v/<version>/` (*that array is the count and this sentence carried a typed
number instead: seven until 16 September 2026, then eighteen, while the array is what moves*), where
`<version>` is a SHA-256 of everything the build produced. `netlify.toml` marks only `/assets/v/*`
`immutable` for a year, and `index.html` is `no-cache`. So a build that changes one byte moves every
versioned address at once, and a build that changes nothing moves none of them. There is no state in
which a member holds half of one bundle and half of another.

**Three scripts are published outside that array on purpose** (EDIT-SEARCH, 10 and 11 October 2026;
COPY-INDEX-SPAN, 16 October 2026): `assets/js/copy-index.js`, `assets/js/copy-text.js` and
`assets/js/edit-search.js`. `index.html` names none of them, so a member downloads none of them. Each
is fetched from its plain address in `assets/js/`, with `?v=` and the build's stamp: the copy index
when edit mode or Admin › Search All Text starts, the other two the first time that page opens or the
plain editor needs a long string's whole wording — never from beside `editor.js`, whose address is
versioned. `ops/build_public.mjs` refuses a build in which any of them is missing or `index.html`
names one.

## 3. What is generated

A generated file that is committed carries its generator in its own first line.

**One of them is not rebuilt by `npm run build`.** `netlify/lib/builtin-lists.mjs` has its own
command, below; `ops/build_public.mjs` does not call the derivation, and that file's own header
says so. Corrected 4 September 2026 — the table said nine and six and did not name this file at
all, so somebody following this section's rebuild would have left it stale and shipped a server
whose idea of what the site ships predated the commit.

**What actually catches a committed copy that has gone stale, file by file** (DEP-4, measured
16 September 2026 — *this section used to say `gates/drift.mjs` fails on any of them, which was
true of three*):

| Committed generated file | What would catch it stale |
|---|---|
| `netlify/lib/builtin-modules.mjs` | `gates/drift.mjs` re-derives and compares bytes — **P0** |
| `netlify/lib/builtin-lists.mjs` | `gates/drift.mjs` re-derives and compares bytes — **P0** |
| `netlify/lib/builtin-notice.mjs` | `gates/drift.mjs` recomputes the digest through `ops/publish.mjs` — **P0** |
| `MAP.md` | `.githooks/pre-push`, and `ops/check.mjs` runs `make_map.py --check --strict` |
| `netlify/lib/builtin-training.mjs` | `ops/p8_traintile.mjs` only — a backend suite, not a gate |
| `netlify/lib/builtin-compass.mjs` | `ops/suite_compass.mjs` re-derives it (`node netlify/lib/derive-builtin-compass.mjs`) and compares bytes — a suite `ops/check.mjs` runs |
| `netlify/lib/builtin-org.mjs` | `ops/suite_org.mjs` re-derives it (`node netlify/lib/derive-builtin-org.mjs`) and compares bytes — a suite `ops/check.mjs` runs; added 5 Oct 2026 (ORG-2) |
| `repo/assets/js/copy-index.js` | `ops/build_public.mjs` refuses on missing, empty or short — **never on stale** |
| `repo/assets/js/copy-text.js` | `ops/build_public.mjs` refuses on missing, on a count that differs from the copy index's cut strings, or on a string that does not begin as the copy index's does — **never on stale** after the 60th character; added 10 Oct 2026 (EDIT-SEARCH) |
| `netlify/lib/builtin-content.mjs` | **nothing** |
| `netlify/lib/builtin-admintext.mjs` | **nothing** |
| `netlify/lib/builtin-homecards.mjs` | **nothing** |
| `netlify/lib/builtin-resources.mjs` | **nothing** — added 9 Oct 2026 (SPILL-INTRANET) |
| `repo/assets/js/img-manifest.js` | **nothing** |
| `repo/modules/resources.json` `terms` | **nothing** — a hand-edited `terms` is refused, staleness is not |
| `ops/resource-addresses.json` | **nothing** |

`gates/drift.mjs` says the same thing about itself in its own comment, and has since 1 August 2026.
The three uncovered `builtin-*` files are the ones that matter most: `builtin-admintext.mjs` is the
only copy of the admin strings a browser can reach, and `builtin-content.mjs` is the only copy of
the compliance training and the Skills Guide. Either going stale is silent — the file parses, the
action returns `ok`, and directors are served yesterday's words.

**What is protected is that none of them gets discarded.** Since 16 September 2026 (DEP-5)
`gates/drift.mjs` asserts every generated `netlify/lib` file is on `ops/commit_scope.mjs`'s REBUILT
list, so the build's own output is never reported as UNEXPECTED and thrown away. That is a
different property from freshness and does not stand in for it.

**The habit that keeps them fresh in practice** is that `ops/build_public.mjs` rewrites six of
them on every build, so a build immediately before a commit leaves them current. A habit is not a
gate.

| Generated file | Written by | Committed? |
|---|---|---|
| `public/` | `ops/build_public.mjs` | no — `.gitignore` |
| `preview/*.html` | `repo/scripts/fold_preview.py` | no — `.gitignore` |
| `out/` (copy-review sheets) | `tools/export_copy_review.py` | no — `.gitignore` |
| `repo/assets/js/copy-index.js` | `repo/scripts/fold_preview.py` | **yes** |
| `repo/assets/js/copy-text.js` | `repo/scripts/fold_preview.py` | **yes** |
| `repo/assets/js/img-manifest.js` | `repo/scripts/fold_preview.py` | **yes** |
| `repo/modules/resources.json` `terms` | `ops/build_resources.mjs` / the fold | **yes** |
| `netlify/lib/builtin-{content,training,admintext,homecards,notice,resources}.mjs` | `ops/build_public.mjs` | **yes** |
| `netlify/lib/builtin-modules.mjs` | `netlify/lib/derive-builtin-modules.mjs` | **yes** |
| `netlify/lib/builtin-lists.mjs` | `netlify/lib/derive-builtin-lists.mjs` | **yes** |
| `ops/resource-addresses.json` | `ops/build_resources.mjs` | **yes** |
| `public/robots.txt` | `ops/build_public.mjs` | no — inside `public/` |
| `MAP.md` | `tools/make_map.py` | **yes** (`MAP.html` is not) |

### Rebuilding them

```bash
node ops/build_public.mjs                      # public/ and builtin-{content,training,admintext,homecards,notice,resources}.mjs
python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html
node netlify/lib/derive-builtin-modules.mjs    # builtin-modules.mjs on its own
node netlify/lib/derive-builtin-lists.mjs      # builtin-lists.mjs on its own — the build does NOT
node ops/build_resources.mjs                   # resources.json `terms` and ops/resource-addresses.json
python3 tools/make_map.py --html               # MAP.md and MAP.html
python3 tools/export_copy_review.py            # out/
```

*`ops/resource-addresses.json` joined the table and this block on 16 September 2026 (CONT-17d).
`CLAUDE.md` rule 1 names it as generated and then says "`docs/BUILD-AND-DEPLOY.md` lists every one
and the command that rebuilds it" — which this section did not, so somebody rebuilding from the
block above left one generated file stale. That is the exact failure this section was written
about, recorded above for `builtin-lists.mjs`, happening a second time.*

**Adding or removing a tracked file makes `MAP.md` stale in the same commit.** One line:

```bash
git add -A && python3 tools/make_map.py --html && git add MAP.md && git commit
```

## 4. Working on it

The laptop bridge cannot run this build — it cannot delete files and it has no Chromium, so every browser gate reports NO-BROWSER there. Copy the
folder into a container and work there; `CLAUDE.md` has the one-line command.

```bash
npm install
npm run build      # the real publishing build
npm run check      # tier 1
npm run dev        # a local server against a seeded throwaway database
```

**Proof matches the size of the change** (Nicholas's ruling, 28 November 2026). A small build
runs the checks for what it touched and nothing more: `node ops/check.mjs --only=<words>`, with
words from the names of the steps it changed — the run says PARTIAL RUN, which is the right
verdict for a small build. The full run, `npm run check` with no flags (`--browser` as well when
pages changed), runs once, on the assembled set, before a publish; the nightly workflow run is
the standing full proof. No small branch runs the full suite on its own.

**Read the full run's failures through the known-failure register** (7 December 2026). A full run
that fails is not finished work until its failures have been sorted against
`.github/known-failures.json`: `npm run triage -- <the run's log>` (the tool is
`ops/known-failures.mjs`, report only, always exit 0). A failure the register names is **KNOWN**:
it is the standing failure, already proven identical on a pristine base, and it needs no pristine
control — do not re-prove it. A failure the register does not name is **NEW**: that one gets the
pristine comparison — run the same failing step on a pristine copy of `origin/main`, and if it
fails there identically it is pre-existing (a candidate for the register, in its own commit,
outside a publish); if it does not, the set introduced it and the set stops. An entry whose
failure no longer appears is **STALE** and is removed in its own commit. The register is the
record; a publish never adds an entry to make its own run green.
### Set size: 1-3 changes, and the run that counts (7 December 2026)

A **set** is the group of changes assembled together for one publish. A **change** is one board
card, built on one branch. **A set carries 1-3 changes.** At 4 or more changes, the set is split
into smaller sets of 1-3 before it is assembled; the oldest changes, and any flagged
`next_set_auto` on the board, form the first set (the weekly slot in the board's README).

The full check set runs once, on the **assembled result** - the tree that will actually publish,
with every change in the set merged in - before any publish: `npm run check` with no narrowing
flags (`--browser` as well when pages changed). **That combined-result run is the run that
counts.** A green run on an individual branch does not count toward a publish, and where the
gate is run in parts or shards, the parts together are that one run - a single part on its own
does not count. Per-branch runs stay small, under the proof-matches-the-size rule above.

The machinery reports the set size; it does not enforce it. A check run given its set context -
`node ops/check.mjs --set-changes=<branch-or-card,...>`, `--set-size=<n>`, or `SET_CHANGES` /
`SET_SIZE` in the environment - prints the count and this rule at the start, and
`node ops/check.mjs --set-report` with the same context prints that line alone. No run fails,
and no landing or publish stops, for set size alone: the gates report, never block
(Nicholas, 28 November 2026).

## 5. Proving a change did not alter the deploy

Both halves, before and after. Identical hashes mean identical bytes served — same pages, same
styles, same behaviour, same cache addresses.

```bash
node ops/build_public.mjs && find public -type f | sort | xargs shasum -a 256 | shasum -a 256
npx esbuild netlify/functions/api.mjs --bundle --platform=node --format=esm \
  --target=node20 --outfile=/tmp/fn.mjs --external:@netlify/* && shasum -a 256 /tmp/fn.mjs
node --input-type=module -e 'import {ROUTES_TIER_REPORT} from "./netlify/functions/api.mjs";console.log(ROUTES_TIER_REPORT.total)'
```

`tools/verify_deploy.sh` runs all three and prints a pass or fail. Use it for any change that
removes files, and for any change you cannot argue is inert.

## 6. Go-live facts worth not rediscovering

- The site answers on **one** address. Anything arriving on `intranet.badgersupports.org` is
  redirected permanently to `home.badgersupports.org`, path and query intact.
- The shell is public; it renders nothing until the backend answers, and the backend answers
  nothing without a session. The compliance training and the Skills Guide are **not** on the CDN —
  they are derived into the function bundle and served at tier `user`.
- `X-Robots-Tag: noindex` on everything. A members' site does not belong in a search index.
- Sign-in from outside the United States is refused, and the sign-in log keeps twelve months
  including location.

## 7. The leaders mailing list feeder

Announcements & Newsletters archives every message sent to `leaders-badgersupports@g-groups.wisc.edu`.
A Google Apps Script in **directors@badgersupports.org** reads that mailbox, copies each message's
pictures into Drive (EXEC: Intranet › Intranet Images › Announcements & Newsletters, shared
"anyone with the link can view"), and posts the message to `ingestNewsletter`
(`netlify/actions/newsletters.mjs`). The script is `tools/apps-script/newsletter-import.gs`; it is
**not deployed by a push** — it lives in the directors@ account and is pasted there by hand.

| What | Where | Notes |
|---|---|---|
| The key | Netlify env `NEWSLETTER_INGEST_KEY` (secret) **and** the script's Script Property `INGEST_KEY` | Same value in both. A new value needs a deploy before the function sees it. |
| The schedule | the script's trigger, `importNewsletters`, weekly — Thursdays at about noon Madison time (the project timezone must be America/Chicago; the slot was chosen 8 December 2026 from a 90-day audit of the mailbox: most list mail lands Monday and Wednesday late morning) | `installNewsletterTrigger` / `removeNewsletterTrigger` |
| Pause | Admin › Announcements & Newsletters › **Pause Import** (super admin), or `pauseNewsletterImport` in the script | Pausing loses nothing; the next run after resuming imports what arrived meanwhile. |
| What it imports | mail to or cc'd to the list; not calendar invitations, not Drive/Docs/Sheets share notices | A reply keeps only its new text; a forward keeps what it forwards. |
| Duplicates | the email's Message-ID, unique in the `newsletters` table | Re-running anything is safe. |
| Errors | Admin › Announcements & Newsletters › Last Error; after five failed runs on one message, one email to directors@ | `Last Checked` getting old means the script has stopped running. |
| Summaries | `netlify/lib/mailhtml.mjs`, by rules, from the email's own lines | No outside service, no cost. A director corrects one in its pop-up › Edit Highlights; a correction is never overwritten. |

**directors@ must be a member of the leaders list**, or the script sees only the mail directors@
sent itself. **Rotating the key:** set a new value in Netlify, deploy, then paste the same value
into the Script Property — imports fail with "Unknown action." in between, and resume on their own.

## 8. What lives only in the Netlify dashboard

SWP-32 (DEP-10), 6 October 2026. Everything that decides what the site does is in this repository —
`netlify.toml` holds the build command, the publish folder, the function folder, every header and
both redirects, and `ops/dev.mjs` reads it rather than restating it — **except these**, which exist
only in Netlify's settings for the project `badger-supports-intranet` (site id
`124fe7f1-2cae-4304-b3f7-4e0bad2c3a88`) and are therefore unversioned and invisible to every check:

| Setting | Where in the dashboard | What it must be | If it is wrong |
|---|---|---|---|
| The database | Project › Database (Netlify DB) | connected; `@netlify/database` reads its connection itself (`netlify/lib/db.mjs`) — never written in a file | everything fails |
| `NEWSLETTER_INGEST_KEY` | Project › Environment variables, marked secret | the same value as the feeder script's `INGEST_KEY` (§7) | imports refused with "Unknown action." |
| `MAIL_TRANSPORT_KEY` | Project › Environment variables, marked secret | the same value as the email sender script's `MAIL_KEY` (§9) | the sender is refused with "Unknown action." and approved emails wait on the site |
| `EMAIL_SENDS_KEY` | Project › Environment variables, marked secret | the same value as the Prof Dev Newsletter script's Script Property `EMAIL_SENDS_KEY` (§9, *Open counts*) | the newsletter drafts and sends without its picture and says so; Email Opens lists no newsletter send |
| `VOL_BACKUP_KEY` | Project › Environment variables, marked secret | the same value as the volunteer backup workbook script's Script Property `BACKUP_KEY` (`docs/VOLUNTEER-SIGNUPS.md`, *The backup workbook*) | unset: the workbook's door does not exist and Admin › Volunteer Email says the backup is not set up; different: each run is refused with "Unknown action." Sign-ups on Connect are untouched either way |
| `WALL_NOTES_URL` | Project › Environment variables | the published sheet the Home wall reads, owned by somebody who stays in the organisation | the Home wall is off — handled, not a failure |
| `BOOTSTRAP_SECRET` | Project › Environment variables | **absent** once the first account exists (RUNBOOK-backend.md, *The build key*) | a second first-account door stays open |
| The address | Domain management, plus one CNAME at Squarespace | `home.badgersupports.org` primary; `intranet.badgersupports.org` redirects to it (`netlify.toml`) | the site is unreachable or answers twice |
| Deploys | Build & deploy › Branches and deploy contexts | production from `main` only; **no deploy previews, no branch deploys** (his correction of 31 Aug 2026, §2) | a push to another branch would publish |
| The Lighthouse plugin | Integrations / build plugins | installed from the dashboard (not in `netlify.toml`); it scores `/` on each deploy | the deploy summary has no scores; nothing else changes |
| Web Analytics | Analytics & metrics › Analytics, per project | Nicholas's decision; **he reports turning it on** (24 Oct 2026); which project, and whether it is billed, is not read here (RUNBOOK-backend.md, *What each Netlify feature costs*) | on without his ruling: Netlify's charts count visitors by IP address; nothing on the site changes and no script is added |

**A change made here is not live until the next deploy** — the function reads its environment when it
is built (RUNBOOK-backend.md: *A Netlify environment variable is not visible to the function until the next
deploy*) — and a deploy costs 15 credits. Write any change you make here into this table in the same edit.

**To rebuild the site from nothing:** create a Netlify project from this repository's `main`; connect Netlify
DB (the migrations in `netlify/database/migrations/` apply on the first deploy); set the variables above; point
the domain; deploy once; create the first account with `BOOTSTRAP_SECRET` set (RUNBOOK-backend.md, *The build
key*), then delete it and deploy again; upload the roster through Admin. Nothing else is needed: the static
site, the function, the headers and the redirects all come from the repository.

## 9. The intranet's email sender

WELCOME-EMAIL, 9 October 2026. Admin › Email holds every email the intranet sends to its account holders: the
welcome queued when an account is made (the wizard, the full form and the roster upload all make accounts through
`adminImportPeople`), and the announcement a super admin prepares for the people they choose. **The site sends
nothing itself.** A Google Apps Script — `tools/apps-script/mail-sender.gs`, pasted by hand into the Google account
the emails should come from and **not deployed by a push** — asks the site every five minutes for the emails a super
admin has approved, sends each with Gmail, and reports what happened (`mailTransport` in
`netlify/actions/mail.mjs`). No mail service and no cost; Google's daily limit for a script applies — 1,500
recipients on a Google Workspace account, 100 on a personal one — and `startHere` prints what is left today.

| What | Where | Notes |
|---|---|---|
| The key | Netlify env `MAIL_TRANSPORT_KEY` (secret) **and** the script's Script Property `MAIL_KEY` | Same value in both. Unset in Netlify, the sender's door does not exist. A new value needs a deploy before the function sees it. |
| The schedule | the script's trigger, `sendIntranetMail`, every 5 minutes | `installMailTrigger` / `removeMailTrigger` |
| Nothing without the press | a queued email is **To Review**; only Send, pressed in a review pop-up with the recipients and the email on screen, makes it **Waiting to Send** | Welcomes are **Off** until a super admin turns on *Prepare a Welcome for Each New Account*. **Leave Pending** keeps an email, and the Admin alert, until it is sent or removed. |
| Pause | Admin › Email › *Welcome Sending* or *Announcement Sending* › Paused; or `turnSendingOff` in the script, which stops everything, tests included | Nothing is lost: approved emails wait. |
| Never twice | a claimed email is **Sending** under a ten-minute lease and is never handed out again | A run that stopped part-way looks in the account's Sent folder before reporting; a claim nobody reported for a day shows as **Failed**, saying so. |
| Failures | Gmail's refusal is **Failed** with its reason; the sender's own trouble is *Last Problem* on Admin › Email | Only a super admin's **Try Again** sends a failed email again. A later send clears *Last Problem*. |
| Tests | Admin › Email › **Send a Test to Me** | To the super admin who pressed and nobody else, "[Test]" before the subject, at most 20 a day. Never paused. |
| Open counts | a picture in each email, added at the claim | **Reversed 16 Oct 2026** (addendum 14; `5dde8ca` said "No tracking picture"). Each email the sender claims carries a 1×1 picture whose address names its type, its send and a random code; the stored email beside its address never does. Nothing records a click, and no link is per person. Only accounts on the Email Senders list (Admin › Email) send or read the counts on Admin › Email Opens. `ops/suite_opens.mjs` proves the boundary; `ops/suite_mail.mjs` fails on a per-person link or a name in an email. |

**Setting it up, once.** In this order, because a Netlify variable is only seen after a deploy:

1. Make a long random value — `openssl rand -hex 32` in Terminal — and set it in Netlify as `MAIL_TRANSPORT_KEY`
   (Project › Environment variables, marked secret) **before** the push that publishes this, so that push's deploy
   carries it and no second deploy is needed.
2. Signed in as the account the emails should come from — directors@badgersupports.org, where the newsletter
   feeder already runs and which outlasts any one person — open script.google.com › New project, name it
   "Intranet Email Sender", paste `tools/apps-script/mail-sender.gs` over `Code.gs`, and save.
3. Project Settings (the gear) › Script Properties › Add script property: `MAIL_KEY`, the same value. To send from a
   Gmail "Send mail as" alias instead of the account itself, also add `FROM_ADDRESS`.
4. Choose `startHere` in the function menu and press Run. If Google says it hasn't verified the app, choose
   Advanced, then Go to Intranet Email Sender — it is your own script. Google then lists the permissions in its own
   words: *Read, compose, send, and permanently delete all your email from Gmail*; *Send email as you*; *Connect to
   an external service*; *Allow this application to run when you are not present*; *See your primary Google Account
   email address*. The first is how Google words every script that uses `GmailApp`, which this one needs to send and
   to search the Sent folder: for an email it is unsure about it reads the date, subject and To line of sent
   messages to that one address, and it never opens anything else or labels, moves or deletes anything.
   `startHere` checks the key, the site and today's Gmail allowance and **sends nothing**; its log ends "Nothing was
   sent."
5. Run `turnSendingOn`, then `installMailTrigger`. Admin › Email shows the Sender as Set Up once the key is
   deployed, and *Last Checked In* with the time of the script's first run.

**Open counts (addendum 14, 16 October 2026).** `GET /o/<type>/<send>/<code>.gif` answers every request with the same
43-byte picture and status 200; `netlify/actions/opens.mjs` decides whether it counts and holds the whole boundary. Two
things outside this repository feed it: the newsletter script (`../Admin/Projects/Prof Dev Newsletter/ProfDevNewsletter.gs`)
registers each issue with `registerEmailSend` and reports it sent with `markEmailSent`, both behind `EMAIL_SENDS_KEY`; and
**New Send** on Admin › Email Opens hands out a picture for an email written anywhere else. To set the key: make a value
with `openssl rand -hex 32` in Terminal, set it in Netlify as `EMAIL_SENDS_KEY` (marked secret) before the push that
should carry it, and add the same value as the Script Property `EMAIL_SENDS_KEY` in the newsletter's Apps Script project
(Project Settings › Script Properties). Unset in either place, the newsletter goes out without its picture and its toast
and Prof Dev Log say so.

**Volunteer sign-up emails (20 October 2026).** Version 2 of the sender reports the account it runs as and its
version on every check-in, and `startHere` prints both. Volunteer emails — confirmations, changes, cancellations,
reminders and directors' messages — are handed only to a sender running as **directors@badgersupports.org** at
version 2 or later, and only while Volunteer email is on (Admin › Events › More Tools › Volunteer Email); otherwise
they wait and that screen says why. They never fall back to another account. Pasting version 2 over `Code.gs` keeps
the trigger, the on/off switch and the Script Properties, but **not a key written into the code itself** — which is
how the 9 October copy in directors@ was set up, and its key file went to the Trash on 16 October. So that copy
runs `keepKeyForVersion2` first, which saves the key as the Script Property `MAIL_KEY` that version 2 reads
(`docs/VOLUNTEER-SIGNUPS.md`, Setting it up, step 1). How directors use it, and the backup workbook: the same file.

**Testing it.** On the site, Admin › Email › Send a Test to Me; then in the script, run `sendIntranetMail` by hand
rather than waiting five minutes. The test arrives in the inbox of the super admin who pressed, and Admin › Email
lists it as Sent. Nothing reaches a member until a super admin presses Send in a review pop-up.

**Rotating the key:** set a new value in Netlify, deploy, then paste the same value into `MAIL_KEY` — sending
stops with "Unknown action." in between and resumes on its own; approved emails wait. **To stop for good:** run
`removeMailTrigger`.

## 10. The Status page and Health

**The public Status page** is `status.html` at the site's root (`repo/status.html`, `repo/assets/js/status.js`,
`repo/assets/css/status.css`), copied into `public/` by `ops/build_public.mjs` beside `invite.html`. It is a file, not a
hash route, so it opens when sign-in or the rest of Connect does not. Its one read is `publicStatus`
(`netlify/actions/health.mjs`), a public action the router answers before the session, the notice and the spending
ceiling, without the database. The answer is the overall state, the state of four broad parts (the website, email, the
newsletter archive and the volunteer sign-up backup) and when they were read — nothing else. The three parts after the
website come from the Apps Script timers' check-ins in Netlify Blobs (`netlify/lib/quiet.mjs` › `beat`): the sender's
check, the feeder's check and the workbook's pull each write one, whether they reach the database or not, with one word
beside it: paused, a current problem, or neither. A part with no check-in, or one older than three of its timer's turns, is Unknown, and the page shows Unknown
for every part when the read itself fails. The website part reads what ordinary requests found (`noteDatabaseAnswered` and
`noteDatabaseDown` in `quiet.mjs`, called from `netlify/functions/api.mjs`): a request that had a statement answered leaves a
note, at most once per function instance per five minutes, and a request the database did not answer, by failing or by
keeping it waiting, leaves a problem note straight away and spoils the timers' notes. The website part reads Problem from
that note and Unknown when the newest note is older than a day and two hours, which is longer than the timers go without
reaching the database. Until the next request after a fault clears, or after a deploy before anything has reached the
database, it is not Working on its own say-so. The answer is held for a minute in each function instance. The page stores
nothing and asks again only when Check Again is pressed.

**Health** is Admin › Maintenance › Health (`#/admin/health`, super admins only): every connection in `REGISTRY` in
`netlify/actions/health.mjs`, set up or not, with the evidence it leaves, its setting names with Present or Missing
(never a value), where it is set and what to do. The state is worked out on the screen from that evidence and is never
stored. Refresh repeats the same reads and writes nothing; it never runs a script, sends a test, imports, copies or
installs a trigger. The Email pane's waiting-emails warning links to it.

**Switching it on** is the deploy that carries it; nothing else is set. After that deploy, the Status page reads
Unknown for each timer's part until that timer's next call (at most one turn: five or thirty minutes, or a week for the newsletter feeder), because
the check-ins it reads are the ones written from then on. `ops/suite_quiet.mjs` (section 6) proves both reads write
nothing and that the public read runs no statement; `ops/suite_safety.mjs` proves who is refused.


### Structured sign-in activity

Migration `040_signin_activity` adds allowlisted activity metadata to the existing sign-in log and independent flow/method
provenance to one-time handoff rows. Old metadata is deliberately empty. No setting activates mail or another service.
The manual rollback removes metadata columns only, after reverting their readers/writers; it retains the original log.
Local proof lives in the existing Google sign-in suite, which exercises the actual password, Google, remembered-device
and signed SSO routes, privacy, lockout isolation, expiry, historical rows and deterministic display/reveal windows.
Routine status polling writes no activity. Sign-in rows remain excluded from downloads and restores.


## Assemblies land as pull requests (28 November 2026)

The routine, adopted with the GitHub practices review (item 3, ruled with a known-failures list):

1. An assembly is built on its branch as before, with its handoff and its must-not-change list.
2. The branch is opened as a pull request against `main`. The Checks workflow runs the full
   tier-1 gate on the pull request — the same `node ops/check.mjs` the publisher runs.
3. The run's failures are read through `.github/known-failures.json` by `ops/known-failures.mjs`
   and reported: a failure the list names is reported as known; a failure NOT on the list is
   reported as new, so it can be fixed; a listed failure that stops appearing is flagged stale
   and is removed from the list in its own commit. Nobody edits the list to make a run green —
   an entry is added only on evidence the failure is identical on the pristine base, in its
   own commit, outside a publish.
4. The checks report; they do not block the merge. The pull request is merged on Nicholas's
   decision, with the report read and any new failure taken up as its own fix — never by
   holding the landing. The merge is the publish: a push to `main` still publishes to
   members, and that decision stays Nicholas's.
5. The publish is recorded as before (the release line in PUBLISHES.md and the member-facing
   changelog), with the pull request named — the PR is the record of the diff, the checks,
   and the decision in one place.

**No GitHub setting is needed for this, and one is expressly not to be set:** branch
protection is NOT to be turned on for this check — do not add a rule requiring the
**"tier 1 — would a member notice something broken?"** check before merging. Nicholas
ruled on 28 November 2026 (23:50 CST) that the checks report every failure, listed or
new, so it can be fixed, and that nothing stops a landing or a publish. The workflow
runs on every pull request and reports; the merge stays a decision, not a gate result.
