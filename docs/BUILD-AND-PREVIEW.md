# Build and preview

## Run it on your laptop

Needs Node 20 or newer (tested on 24). Nothing here contacts Google, the intranet or any mail service.

```bash
cd "Badger SPILL/badger-spill"
npm install
npm run dev              # add -- --fresh to start from clean fictional data
```

| Open | What you see |
|---|---|
| http://localhost:8888/ | the homepage; the CAPTCHA is a local stand-in checkbox |
| http://localhost:8888/portal/ | the portal; **Development sign-in** lists every fictional account |
| http://localhost:8888/dev/mail | every email the system "sent" — a local sink; nothing leaves the machine |

The database is in-process (PGlite) under `.local/devdb`; delete that folder or use `--fresh` to reset.
If `ops/fake-intranet.mjs` is present the dev server also starts a fake intranet on port 8899, so the
real sign-in round trip (`Sign in with the intranet`) works locally too.

### Fictional accounts (all `@example.org`)

| Account | Roles | Try |
|---|---|---|
| Jordan Rivera | SPILL Response Coordinator (confirmed) | Case Queue: screen, offer, review, compile, send |
| Sam Okafor | SPILL Response Coordinator (confirmed) + SPILL Student Supporter (not activated) | the second coordinator, for concurrency |
| Priya Natarajan | Associate Director of Badger SPILL (confirmed) | flagged SPILLs, reveal, consult, close; confirm Rowan (Today); membership, website and operations too |
| Avery Chen | Associate Director of Badger SPILL (confirmed) | Identity mappings |
| Morgan Lee | SPILL Membership Coordinator | Membership (and Upload a roster), Send Practice |
| Casey Kim | SPILL Technical Coordinator | Website & Email, Operations |
| Taylor Brooks | SPILL Operations Coordinator | Operations |
| Rowan Ellis | SPILL Response Coordinator **pending confirmation** | practice review and settings at once; SPILLs only once an Associate Director (Priya or Avery) or the master admin confirms |
| Alex, Blake, Charlie, Dana, Emery, Finley, Gray | active SPILL Student Supporters (Hollis is unavailable) | My assignments |
| Harper, Indigo | SPILL Student Supporters not yet activated (trainees), ready for practice | Practice |
| Jules | SPILL Student Supporter not yet activated, onboarding incomplete | readiness checklist |
| Kai Outsider | intranet member, no SPILL role | refused |

A quick tour: submit a SPILL on the homepage → sign in as Jordan → Case Queue → screen and clear →
recommend → propose → approve offers → (sign in as the supporters who got offers, accept, respond) →
back as Jordan: approve three → compile → preview → approve → send → open the private link from
`/dev/mail`.

## Checks

```bash
npm run check     # copy keys used in code exist; templates validate; contrast; action table; secret scan
npm test          # all suites; starts a throwaway PostgreSQL 18 (embedded-postgres) in the temp folder
npm run test:pglite   # the same suites on in-process PGlite (no real concurrency)
npm run test:changed  # only the test files that ran or read something changed since the last commit
npm test -- test/x.test.mjs                 # one file
node --test 'test/apps-script/*.test.mjs'   # Apps Script harness only
```

`npm test` needs the embedded-postgres binary that `npm install` downloads; if your platform has
none, use `npm run test:pglite`. It migrates one template database and copies it for each test file,
four files at a time.

**While fixing**, run only what the change touches: the test file, `npm run test:changed` (it picks
files from the map the last `npm test` left; `--list` names them without running, `--wide` also takes
modules a test only loaded), and the sweeps for the affected screens only, `ONLY=` with words from
their names: `ONLY=case-screen,mail SPILL_BASE=http://localhost:<port> npm run a11y` (likewise
`editable` and `click-through`). **Proof matches the size of the change** (Nicholas's ruling,
28 November 2026): a small build commits on what it touched — `npm run test:changed`, the one
test file, the affected sweeps — plus `npm run check`. The full set, `npm test`, `npm run check`
and the three full sweeps, runs once, on the assembled set, before a publish, and nightly. No
small branch runs the full set on its own. Re-record a tutorial only when `npm run check` says
it is out of step.

**Set size: 1-3 changes, and the run that counts** (7 December 2026). A **set** is the group of
changes assembled together for one publish; a **change** is one board card, built on one branch.
**A set carries 1-3 changes.** At 4 or more changes, the set is split into smaller sets of 1-3
before it is assembled; the oldest changes, and any flagged `next_set_auto` on the board, form
the first set (the weekly slot in the board's README). The full check set - `npm run check` plus
`npm test`, both lanes and the quarantine lane - runs once, on the **assembled result**, the tree
that will actually publish with every change in the set merged in, before any publish. **That
combined-result run is the run that counts.** A green run on an individual branch does not count
toward a publish, and the sharded publish gate (`.github/workflows/publish-gate.yml`, planned by
`ops/gate-shards.mjs`) counts only as that one run: its shards together are exactly the full
gate, and a single shard on its own does not count. The machinery reports the set size; it does
not enforce it: `node ops/gate-shards.mjs --set-report --set-changes=<branch-or-card,...>` (or
`--set-size=<n>`, or `SET_CHANGES` / `SET_SIZE` in the environment) prints the count and this
rule, and the same context prints the line ahead of any other gate-shards mode. No run fails,
and no landing or publish stops, for set size alone: the gates report, never block
(Nicholas, 28 November 2026).

**Publish triage of the full gate** (6 December 2026): after the full gate on an assembled set,
run `node ops/known-failure-triage.mjs <gate-log>` before reaching for a pristine worktree. The
register at `test/known-failures.json` names the gate's standing failures at test level, each
resting on a recorded set's proof that it is identical on a pristine tree. A failure the register
names is known and needs no pristine re-run; a failure it does not name is new — it alone gets
the pristine check, and a set-introduced fault still stops the set, because by construction it
cannot be in the register. The report never blocks and never changes an exit code. Adding or
removing a register entry is an edit in its own commit, outside a publish.

`npm run editable` (dev server running) walks 39 screens, including every step of a fictional SPILL,
and lists any visible words that can't be edited; it should print `0 unowned string(s)`. Editor
tooling labels (the names of the fields the editor edits) are counted separately.
`node ops/content-approval.mjs` rewrites `docs/CONTENT-APPROVAL.md` from the registry.

To try the on-page editor locally: sign in as Casey Kim (content editor) and press **Edit text on this
page**, or open `http://localhost:8888/?edit=1` and `http://localhost:8888/response/?edit=1`.

## The deployable site (`dist/`)

`site/` is the authored source and keeps its comments: the dev server, the tests, the previews and the function bundler
(`netlify.toml › included_files "site/shared/**"`) read it. `npm run build` (what Netlify runs) does the checks, then
writes `dist/`: the same files with developer comments removed and scripts and styles minified (`ops/artifact.mjs`;
esbuild for JS, `.mjs` and CSS, parse5 for HTML), and reads it back for leaks. Only files on the allowlist
(`ops/artifact.mjs › ALLOW`) ship; a new kind of file in `site/` stops the build until it is added there. Licence
comments (`/*!`, `@license`) and the font licence stay; words people read are data to every parser and come through
unchanged (`test/artifact.test.mjs`).

```bash
npm run build                                    # check, build dist/, audit it
node ops/dev-server.mjs --memory --site=dist     # serve the built site (same server code), then run the sweeps against it
SPILL_SITE_DIR=dist npm test -- test/today-browser.test.mjs   # a browser test against the built site
SPILL_BASE=http://localhost:<port> node ops/measure-loading.mjs # scripts and styles each role's first portal load fetches
```

`npm run check` builds into a scratch folder every time, so a comment, a source map or a stray file that would ship is
an error before any deploy. The build needs `esbuild`, `parse5` and `acorn` (dev dependencies); without them it stops
and prints the install command.

## Previews

```bash
npm run previews -- --shots   # previews/email/: every template as HTML + text; phone/desktop PNGs of six
npm run screens               # previews/screens/: homepage, supporter, response page (dev server running)
npm run click-through         # previews/click-through/: every screen, clickable (dev server running)
```

`npm run click-through` walks a fictional SPILL through every role, photographs each screen on a
desktop and a phone, and records where its buttons and links are. Open
`previews/click-through/index.html` and click through: the SPILL button, the menu, each step, the
email's button. It is generated, so git ignores it; add `--artifact` to also write `page.html` for
publishing as a private claude.ai page.

Open `previews/email/index.html` in a browser for the email gallery. Coordinator and leadership
screens are in `previews/screens/coord-*.png`; editor/operations/membership/purge in
`previews/screens/admin-*.png`.

## How the code is laid out

| Path | What |
|---|---|
| `site/` | the authored site (published as the cleaned copy in `dist/`, made by `npm run build`): `index.html` (homepage), `portal/`, `response/`, `assets/`, and `shared/` (modules used by both browser and server: copy registry, theme, email templates and renderer, address rule, time rules) |
| `netlify/functions/api.mjs` | the one API function (`/api`, `/api/service`, public GETs) |
| `netlify/functions/worker.mjs` | scheduled work every 5 minutes (off unless `SPILL_SCHEDULER_ENABLED`) |
| `netlify/functions/sync.mjs` | the intranet sync every 30 minutes from 09:00 to 21:00 Madison, after the day's first run only once the portal has been used since the last (`lib/quiet.mjs › syncGate`); it stands aside while the scheduler is on, which syncs every 5 minutes instead. Accounts, resources and training sessions in (resources and training hourly); statuses and SSIDs out; no mail (off with `SPILL_HOURLY_SYNC=off`) |
| `netlify/lib/` | server core: config, db, crypto, identity store, sessions, roles, router, mail queue |
| `netlify/lib/domain/` | the workflow: cases, assignments, responses, packages, recipient, leadership, purge, practice, membership, readiness, inbound, resources, reports, migration, worker |
| `netlify/actions/` | action tables (each action names its auth and capability) |
| `netlify/database/migrations/` | schema (idempotent SQL) |
| `apps-script/` | the three Apps Script projects |
| `integrations/intranet/` | the patch the intranet needs |
| `ops/` | dev server, fixtures, test runner, checks, migrate, previews, screenshots, recovery tools |
| `test/` | suites (real PostgreSQL) and the Apps Script harness |
| `docs/` | everything else; start at `START-HERE.md` |

## Definition of done (added 7 December 2026)

A SPILL change is done when all of the following hold:

- The change does what its brief says, and its must-not-change list is checked item by item.
- The checks for the size of the change have run and their results are in the build record (the full check set runs on the assembled set before a publish, and nightly).
- **Feature map and ADR updated**: any page, screen or control the change adds, renames or removes is updated in the [feature map](FEATURE-MAP.md) under its exact on-screen name, and any standing decision the change makes or changes is recorded in [`doc/adr/`](../doc/adr/README.md) — a changed decision gets a new record that supersedes the old one; the old record is never edited.
- The build record carries its rules-touched line (see `doc/adr/0010-build-records-name-rules-touched.md`).
