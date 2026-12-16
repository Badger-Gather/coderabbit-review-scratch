# DEVELOPMENT

How to get this repository running on a machine that has never seen it, what each command needs
before it will work, and what to do when one of them fails.

Written 16 September 2026 for somebody taking this over. It assumes you can use a terminal and
nothing else. `docs/ARCHITECTURE.md` says how the system is built; this says how to run it.

Every figure below was read out of the source on the date given. Where a number can drift, the
command that produces it is next to it. **Where this document and the code disagree, the code is
the fact** — fix this file in the same session you find it wrong.

## 1. What you need

| | Version here on 16 Sept 2026 | Why |
|---|---|---|
| Node | v22.23.2 | everything in `ops/`, `gates/` and `netlify/` is ES modules |
| npm | 10.9.8 | ships with Node |
| Python | 3.10.12 | the document checks, the preview folder and the leak guard |
| Chromium | only in a container | the browser gates; see section 6 |

`package.json` has no `engines` field, so npm will not stop you on an older Node. Nothing has been
tested below 22.

## 2. Get it running

```bash
git clone https://github.com/nicholas-badgersupports/bss-intranet.git
cd bss-intranet
npm install
git config core.hooksPath .githooks
npm run dev
```

Four things about those five lines.

**`npm install`, never `npm install --production`.** `@electric-sql/pglite` is listed under
`devDependencies` and it *is* the local database — `netlify/lib/db.mjs` imports it whenever
`BSI_LOCAL_DB` is `1`. `--production` or `--omit=dev` removes it and `npm run dev` then fails with
a module-not-found that does not mention the database. `playwright` is the other devDependency and
every browser gate needs it.

**`git config core.hooksPath .githooks` is not optional.** `npm install` sets it (package.json's `prepare`, SWP-33, 6 Oct 2026); a
clone that skipped `npm install`, or ran it with `--ignore-scripts`, must run it by hand. Without it neither
commit guard runs. They are the only two places in this system that refuse rather than report:
`.githooks/pre-commit` stops a commit that undoes work already on `main`, and stops one carrying a
real `@wisc.edu` address, a password or WisCard column, or a non-fictional demo account.
`.githooks/pre-push` regenerates `MAP.md` and refuses the push if the file changed.

**A fresh clone builds without running anything first.** Every generated input the build reads —
`copy-index.js`, `copy-text.js`, `img-manifest.js`, the five `builtin-*.mjs`, `MAP.md` — is committed.

**You do not need a Netlify account, a database URL or any credential to develop.** The local rig is
self-contained. The live database is reachable only from Nicholas's laptop.

## 3. The four commands

```bash
npm run build     # node ops/build_public.mjs — the real publishing build
npm run check     # tier 1: would a member notice something broken?
npm run dev       # the local server, seeded  (node ops/dev.mjs --seed)
node ops/audit.mjs   # tier 2: the full pass, grouped by dimension
```

**`npm run build`** takes no flags and reads no environment variables. It wipes and rewrites
`public/`, and it writes five files *outside* `public/` into `netlify/lib/`. It refuses rather than
warns — roughly 25 distinct refusals plus a leak audit over its own output — so a build that ends
with `leak audit clean` is the proof, not the exit code. Two generated files it does **not**
refresh: `netlify/lib/builtin-modules.mjs` and `builtin-lists.mjs` come only from
`node netlify/lib/derive-builtin-modules.mjs` and `derive-builtin-lists.mjs`. `gates/drift.mjs`
catches them stale.

**`npm run check`** is tier 1. It runs 14 source checks, the real build, one browser suite, three
document checks, 8 gates and 19 backend suites, each suite against its own throwaway database on
port 8899. `--browser` adds the browser gates; `--live` points it at the deployed site instead of
the local rig. **A check's result is its stdout, never its exit code** — they print findings and
exit 0. An empty stdout means *did not run*.

**`node ops/audit.mjs`** is tier 2: every registry row at that tier, 45 of 54 on 16 September 2026.
`--list` prints the plan and exits, `--id <name>` runs one row, `--dimension <name>` filters.

## 4. What `npm run dev` actually gives you

- **It runs the whole publishing build first**, synchronously (`ops/dev.mjs:37`). Every refusal in
  section 3 is therefore a prerequisite for the dev server too.
- **Port 8888** by default; `PORT` overrides. `npm run check` uses 8899 and `ops/audit.mjs` uses
  `BSI_AUDIT_PORT` or 8901, so all three can run at once.
- **The database is PGlite, in memory.** It applies all 15 migrations in `netlify/database/migrations/`
  in name order on first use, and it is gone when the process stops. `--keep` puts it in `.local-db/`
  instead.
- **`--seed` creates exactly one account:** `director@wisc.edu` / `local-demo-1`, tier `super`. There
  is no roster and there are no members. Every backend suite seeds its own data; the demo people live
  in the Mock inside `app.js`, which is why screens are looked at in the folded preview rather than here.
- It serves `public/` only, routes `POST /api` into the real function, and replays `netlify.toml`'s
  header rules. The line to wait for is `the site is at`.

## 5. Environment variables

Nothing below is required to develop. There is no `.env` file and none is read; these are set on the
command line for one run. **Never commit a value for any of them.**

| Name | Default | What it is |
|---|---|---|
| `PORT` | `8888` | the dev server's port |
| `BOOTSTRAP_SECRET` | `local-build-key` | lets `--seed` create the first account. Local only — the deployed site's value is set in Netlify and is a secret |
| `BSI_LOCAL_DB` | set to `1` by `ops/dev.mjs` | switches `netlify/lib/db.mjs` from Netlify Postgres to PGlite |
| `BSI_LOCAL_DB_PATH` | unset (in memory) | set by `--keep` to persist the throwaway database. A kept one runs each migration file once, as the platform does, so a migration edited after it ran needs a fresh one |
| `BSI_ROOT` | the package root | how scripts find the tree; set it if you run one from elsewhere |
| `SITE` | varies by script | which site a check drives. **Read section 7 before setting this** |
| `BSI_CHROMIUM` | resolved from the sandbox | the browser binary a gate launches |
| `BSI_AUDIT_PORT` | `8901` | the shared rig `ops/audit.mjs` starts |
| `BSI_AUDIT_LANES` | `6` | how many source checks run at once |
| `DEMO_PASSWORD`, `PROBE_ADMIN`, `PROBE_ADMIN_PW` | none | credentials a probe signs in with. Pass them on the command line, never in a file |

There are about forty more, almost all `BSI_*` switches that narrow one gate to one route or width
while you debug it. Find them with:

```bash
git ls-files 'ops/*.mjs' 'gates/*.mjs' 'netlify/**/*.mjs' | xargs grep -ohE 'process\.env\.[A-Z_0-9]+' | sort -u
```

## 6. Where the work happens

Two machines, and neither can do everything.

**Nicholas's laptop** holds the files and is the **only** place the live database is reachable.
It cannot delete files, so `npm run build` fails at `rename public -> public.stale-N` and leaves the
old directory behind — there were 30 of those, 209 MB, on 16 September 2026. It has no Chromium, so
every browser gate reports `NO-BROWSER`.

**A cloud container** can run the whole suite, browser gates included, but cannot reach the live
database. Copy the tree over with the command in `CLAUDE.md` — the exclude list matters, this tree
tars to 670 MB without it — then:

```bash
npm install --ignore-scripts
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node ops/check.mjs
```

A container copy that omits `archive/` makes `tools/docs_budget.py --strict` report
`declared and missing: archive/INDEX.md`. That is the tarball, not the repository.

## 7. When it breaks

**`rename public -> public.stale-N`** — you are on the laptop bridge, which cannot delete. Expected.
The `public.stale-*` directories are litter and can go.

**Every browser gate says `NO-BROWSER`** — no Chromium on this machine. Run them in a container.

**`fatal: Unable to create '.git/index.lock': File exists`** — a previous git write through the
bridge left a lock it could not remove. Move it, do not try to delete it:
`mkdir -p _to_delete/gitlocks && mv .git/*.lock _to_delete/gitlocks/`.

**A check printed nothing and the runner said `ok`** — that was possible until 16 September 2026 in
the source-check group only, and is now reported as `it did not run — it printed nothing at all`.
If you see a green line with a blank detail anywhere else, treat it as did-not-run and say so.

**`docs_budget: N P1`** — a document appeared at `docs/` top level that
`tools/docs_budget.py`'s `AUTHORITATIVE` set does not name, or the session-start reading budget was
exceeded. Both are deliberate gates. Add the document to that set in a commit that says why, or put
it in `docs/sources/`, `docs/signin-rebuild/` or `docs/directorates/`.

**A check drove the live site** — a script once defaulted `SITE` to the deployed address
(`ops/p1_lockout.mjs:23`, archived 20 October 2026). The suites now default to this machine, the ones
that write refuse any other target through `ops/target.mjs`, and `gates/portready.mjs` fails on a
default that is not loopback. Still set `SITE=http://127.0.0.1:8888` before running a check by hand.
An audit pass once locked the seeded director out of production this way; `ops/audit.mjs:197-203`
records it.

## 8. Adding a check

A file in `gates/` or `ops/` runs only if something reaches it. There are three ways in and a file
that uses none of them is dead weight — there were six such files on 16 September 2026.

1. **A tier-1 gate or source check** — add it to `SOURCE_CHECKS` or `GATE_GROUPS` in `ops/check.mjs`.
2. **A tier-2 check** — add a row to `gates/registry.mjs`. `ops/audit.mjs` runs every tier-2 row and
   reads nothing else.
3. **A calibration** — a `gates/cal_*.mjs` file, named from its check's row. Write the
   `calibration:` value as a path with the extension (`"gates/cal_x.mjs"`); a bare name is joined to
   the row's `dir` and will point at a file that does not exist, which `gates/honest.mjs` files as a
   P0.

`docs/CHECKS.md` covers what makes a check worth having. Read it before writing one.

## 9. What this document does not cover

Design and copy rules (the `badger-intranet-design` and `bss-intranet-copy` skills, which travel
with the account, not the repository) · how a design becomes a shipped screen (`docs/PREVIEW-STANDARD.md`)
· what is generated and what deploys (`docs/BUILD-AND-DEPLOY.md`) · why any of it is the way it is
(`docs/DECISIONS.md`) · the rules you must not break (`CLAUDE.md`).
