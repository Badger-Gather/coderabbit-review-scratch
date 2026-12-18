# Repository handoff

## Where the work is

| | |
|---|---|
| Local repository | `Badger Supports (2)/Badger SPILL/badger-spill/` |
| Branches | `main` — one commit (README only). `overnight-build-2026-10-07` — the whole implementation |
| GitHub | `nicholas-badgersupports/badger-spill` — exists, **private, empty**; this machine's `gh` login has admin rights (checked 2026-10-07; the earlier 404 was a connection issue, not a missing repository) |
| Pushed? | **No.** The folder rule in `Badger Supports (2)/CLAUDE.md` says never `git push` from here, so pushing is yours |

## Push and open a draft pull request

```bash
cd "~/Documents/Claude/Projects/Badger Supports (2)/Badger SPILL/badger-spill"
git remote add origin https://github.com/nicholas-badgersupports/badger-spill.git
git push -u origin main
git push -u origin overnight-build-2026-10-07
gh pr create --draft --base main --head overnight-build-2026-10-07 \
  --title "Badger SPILL: initial implementation" --body-file docs/PR-DESCRIPTION.md
```

Pushing does not deploy anything until Netlify is connected (below).

## Repository delivery is not deployment

Connecting Netlify and deploying is a separate, deliberate step. A first deploy is safe: intake,
sending and the scheduler are all **off** until their environment variables are set
(`docs/CONFIGURATION-CHECKLIST.md`), and production refuses any request whose configuration is missing.

### Netlify settings

| Setting | Value |
|---|---|
| Repository | `nicholas-badgersupports/badger-spill` |
| Production branch | `main` (merge the PR first), or deploy the feature branch as a branch deploy to review |
| Build command | `npm run build` (from `netlify.toml`; it runs the safety checks — a failing check stops the deploy) |
| Publish directory | `site` |
| Functions directory | `netlify/functions` (`api` on `/api` and `/api/*`; `worker` scheduled every 5 minutes) |
| Node | 22 (`netlify.toml`) |
| Database | Netlify Database extension (sets `NETLIFY_DB_URL`). Migrations live in `netlify/database/migrations/`. Netlify applies the ones a deploy **carries**, just before a production publish, and a deploy carries only what its build packed into `.netlify/internal/db/migrations`. That packing is a Netlify Build step that runs only while Netlify has its `netlify_build_db_setup` setting on for the build. On 16 Oct 2026 three Git builds ran without it: each said "no pending migrations", 023–025 never ran, and portal sign-in failed until 842b521. **The migrations guard** (`netlify/plugins/migrations-guard`, in `netlify.toml`) now fails such a build before it publishes, with a message naming what wasn't packed; the published site stays as it was. **When it does:** from an up-to-date, clean checkout of `main`, run `npx netlify-cli@latest deploy --build --prod --site 01ef5a0a-12cf-4bad-9a1f-07ac00f76efe` (the build on your machine packs them; this is how 023–025 went live, deploy 6ad2c4bf) and tell Netlify support the Git build skipped "Netlify Database migrations". **After any publish that adds a migration:** the deploy's summary says "N database migrations applied" and names it, and `GET /api/health` shows `"behind": []`. Never apply them by hand: Netlify then still lists them as pending. `npm run migrate` is for a database you run yourself (`SPILL_DATABASE_URL`) |
| Environment variables | `docs/CONFIGURATION-CHECKLIST.md` |
| Domain | `badgerspill.org` (Domain management) |

### After the first deploy

1. `https://<site>/api/health` → `{"ok":true,"schema":5,"expected":5,"mode":"production"}`.
2. The homepage loads and says it is not accepting messages yet (intake is off).
3. Operations › Health (after the intranet patch and sign-in work) lists any missing configuration.

## What is in the branch

| Path | Contents |
|---|---|
| `site/` | homepage, portal (all roles), private response page, shared modules, brand assets |
| `netlify/` | API function, scheduled worker, five-minute intranet sync, server libraries, workflow, migrations 001–028 |
| `apps-script/` | Workbook Sync, Mail Transport, Identity Sync (+ migration functions) |
| `integrations/intranet/` | the intranet patch (13 diffs, 9 new files) and its README |
| `ops/` | dev server, fake intranet, fixtures, test runner, checks, migrate, previews, screenshots, accessibility scan, recovery tools |
| `test/` | 122 tests (backend on PostgreSQL, Apps Script harness, intranet contract, security-review regressions, content rules, break mode) |
| `previews/` | email gallery, screenshots, accessibility report |
| `docs/` | guides, contracts, matrices, validation report |
| `brand-source/` | the original supplied cow, logo and font files |

## Remaining changes (none block a first deploy)

See `START-HERE.md` › "Not done" and `docs/OPEN-QUESTIONS.md`.
