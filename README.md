<picture><source media="(prefers-color-scheme: dark)" srcset="assets/header-dark.svg"><img alt="Connect — the Badger Supports members' intranet, with the Badger Supports hand-and-heart logo and a badger sitting nearby" src="assets/header-light.svg" width="100%"></picture>

The members' intranet for Badger Supports, a student-run peer support organisation at UW–Madison, live at **[home.badgersupports.org](https://home.badgersupports.org)**. Members sign in to see their directorate, their events, their training and their account. **Private repository** — it is not open to outside contributions.

Members sign in with Google. A member's Google account is the normal door; the Connect password exists only as a quiet fallback for recovery.

Taking this over? Read **[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)** first — what to install, how to run the site, and what to do when a command fails. Then **[docs/RUNBOOK-backend.md](docs/RUNBOOK-backend.md)** — what the site costs, who holds each account, where the backups are, and how to recover. **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** says how the system fits together.

## Run it

```
npm install                            # full install: the local database is a dev dependency
git config core.hooksPath .githooks    # once per clone, or the commit guards do not run
npm run dev                            # local server, seeded with one demo admin
npm run build                          # the real publishing build
npm run check                          # tier 1: would a member notice something broken?
node ops/audit.mjs                     # tier 2: the full pass
```

A check's result is its printed output, never its exit code. The checks print findings and exit 0, so empty output means the check did not run.

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/trail-dark.svg"><img alt="" src="assets/trail-light.svg" width="100%"></picture>

## What is in the repo

| Folder or file | What it holds |
| --- | --- |
| `repo/` | The site itself: pages, styles and browser code |
| `netlify/` | The server side: the API function, the actions behind it, and the database migrations |
| `ops/` | The build, the checks and the scheduled jobs |
| `gates/` | The standing quality gates the checks run |
| `org/` | One config file per organisation running an instance (see below) |
| `style-guide/` | The Badger Supports style guide, living inside Connect (see below) |
| `brand/` | The canonical logo files |
| `apps-script/` | The mail and backup jobs that run beside the site |
| `docs/` | The written record: development, architecture, decisions, runbook |
| `MAP.md` | A generated list of every file and what it does. Never edit it by hand |
| `QUEUE.md` | The work record, with acceptance criteria |
| `PUBLISHES.md` | The publish record: one line per publish — date, version, commit, deploy, migrations |
| `archive/` | Retired material. `archive/INDEX.md` says what was removed and where it went |

## How a change reaches members

1. Work happens on a branch, never on `main`.
2. Finished branches join a gathered set. A small change runs only the tests for what it touched, plus the quick check; the full check set runs once on the gathered set.
3. The check gates **report** every failure so it can be fixed — a failure is listed, never silently passed over.
4. Before the set ships, it is rehearsed once in a clean copy — fresh install, the real build, and a test deploy that does not go live — and screenshots of every visual change go to Nicholas.
5. Nicholas merges the set to `main` and pushes. **Pushing `main` publishes to members at once. There is no preview stage.** That push is his decision and his action; nobody else pushes `main`.
6. The live site is checked after every publish, and the publish is recorded in `PUBLISHES.md`.

## More than one organisation

Connect is being made ready to run for other organisations as managed single-tenant instances: each organisation gets its own Netlify site, database, domain, keys and mailbox, deployed centrally from this one repository and customised in the portal — never by editing code per organisation. **Phase 1 is built:** one config file per organisation in `org/` carries its names, its domains, the domains a Google account may prove at sign-in, its operator account, its time zone and its mail identity, with a validator and a generator. [org/README.md](org/README.md) says what may and may not go in a config. This instance, **Badger Supports**, is instance #1 and runs unchanged. Connect is licensed to organisations by Badger Gather LLC.

## The style guide lives here now

The Badger Supports style guide — the page, its in-page editor and its Worker — lives in `style-guide/` in this repository. Its old standalone repository was archived on 29 November 2026, because the guide had moved here. Nothing new goes there.

## The other two sites

Connect is one of three repositories. Badger SPILL (`badger-spill`) is the confidential peer support service at badgerspill.org; SPILL reads its people and roles from Connect. The public website (`badgersupports`) is badgersupports.org. The three are separate repositories and separate identities. A change to one is not a change to the others.

## Where the records live

- [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) — how to set this up and run it
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — how the system works
- [`docs/BUILD-AND-DEPLOY.md`](docs/BUILD-AND-DEPLOY.md) — what is deployed, how it is built, what is generated
- [`docs/CHECKS.md`](docs/CHECKS.md) — which checks matter, and how to add one
- [`docs/RUNBOOK-backend.md`](docs/RUNBOOK-backend.md) — who owns what, and what to do when it breaks
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — why it is like this
- [`docs/WORK.md`](docs/WORK.md), with criteria in [QUEUE.md](QUEUE.md) — what is being built next
- [PUBLISHES.md](PUBLISHES.md) — the publish record
- [MAP.md](MAP.md) — where the file that does a given thing is
- [`WORDING-RULES.md`](WORDING-RULES.md) — the wording rules that apply

The governing set also includes `CONTRIBUTING.md`, `docs/FEATURE-SWITCHES.md` and `docs/PREVIEW-STANDARD.md`, the records `docs/EVENTS-DECISIONS.md`, `docs/ADMIN-DASHBOARD.md`, `docs/HOME-RECOVERY.md`, `docs/CHANGELOG-HANDOFF.md` and `docs/PORT-SAFETY-PROMPT.md`, the port plans `docs/APPLE-DESIGN-PORT-PLAN-20260908.md`, `docs/CONTINUITY-HEADERS-GLASS-PORT-PLAN-20260913.md`, `docs/PEOPLE-PORT-PLAN-20260915.md` and `docs/GOALS-PORT-PLAN-20261002.md`, and `docs/MADISON-LANDMARKS.md`, `docs/ORG-CHART.md`, `docs/VOLUNTEER-SIGNUPS.md` and `HALLOWEEN-THEME-NOTE.md`.

## Who decides

Badger Supports is run by its student leaders. The Board Alumni Advisor advises; decisions stay with the student leaders, the Board, and university offices. Repository rules that bind the work are in `AGENTS.md` and `CLAUDE.md`; the governing documents themselves (the Constitution and Bylaws) live outside this repository.
