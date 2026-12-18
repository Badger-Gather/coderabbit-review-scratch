<picture><source media="(prefers-color-scheme: dark)" srcset="assets/header-dark.svg"><img alt="Badger SPILL — the SPILL logo in a quiet meadow" src="assets/header-light.svg" width="100%"></picture>

Confidential written peer support for UW–Madison students, live at **[badgerspill.org](https://badgerspill.org)**. Students write in; trained peer supporters reply in writing. A Badger Supports program. **Private repository** — nothing here is public, and SPILL content stays confidential (see [docs/CONFIDENTIALITY.md](docs/CONFIDENTIALITY.md)).

Start with **[START-HERE.md](START-HERE.md)** — what works, what is tested only with fixtures, what is blocked, and the shortest path to enabling the system.

## Run it

```
npm install
npm run dev        # local site + portal with fictional data and a local mail sink
npm test           # every suite, against a throwaway PostgreSQL
npm run check      # registry, configuration and safety checks
```

Local runs use fictional data only. Never point a local run, a test, or Development Mode at production data.

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/trail-dark.svg"><img alt="" src="assets/trail-light.svg" width="100%"></picture>

## What is in the repo

| Folder | What it holds |
| --- | --- |
| `site/` | The public site and the supporter portal — pages, styles, and client code |
| `netlify/` | The server functions behind the site and the portal |
| `ops/` | Build, checks, migrations, and the operator scripts |
| `test/` | Every test suite; runs against a throwaway PostgreSQL |
| `console/` | The multi-campus centre console — its own site and database, inside this repo |
| `campus/` | Per-campus instance configuration |
| `docs/` | The operating guide, the decision record, and the configuration and role matrices |
| `apps-script/` | The mail and backup jobs that run beside the site |
| `integrations/` | The connection to Connect (sign-in and member data) |

## How a change reaches badgerspill.org

1. Work happens on a branch, never on `main`.
2. Finished branches join a numbered **assembly**. The full check set runs once on the assembled set; a small change runs only the tests for what it touched, plus the quick check.
3. The check gates **report** every failure so it can be fixed — a failure is listed, never silently passed over.
4. Nicholas runs the assembly's publisher file on his Mac. That run is the step that puts the change live.
5. The live site is checked after every publish, and the publish is recorded.

## More than one campus

SPILL runs as managed single-tenant instances. Each campus gets its own Netlify site, database, domain, keys, and mailbox, deployed centrally from the same tagged release of this one repository and customised in the portal — never by editing code per campus. This instance, **Badger SPILL**, is UW–Madison's. SPILL is licensed to campuses by Badger Gather LLC.

The **centre console** (`console/`) is the operator's control surface across instances. It is a separate site with its own external database, it is not connected to GitHub, and its deploys are manual and owner-commanded only. Sign-in is by password, with a passkey step-up for consequential actions.

## Where the records live

- [docs/OPERATING-GUIDE.md](docs/OPERATING-GUIDE.md) — how the system is run day to day
- [docs/DECISIONS.md](docs/DECISIONS.md) — the settled decisions, with their dates
- [docs/CONFIDENTIALITY.md](docs/CONFIDENTIALITY.md) — what stays confidential, and how
- [QUEUE.md](QUEUE.md) — the current work queue
- [START-HERE.md](START-HERE.md) — the state of the system, and the way in for a new reader

## Confidentiality

SPILLs are confidential. Test data and Development Mode data are fictional. Real case content never goes into commits, issues, screenshots, or documents in this repo.
