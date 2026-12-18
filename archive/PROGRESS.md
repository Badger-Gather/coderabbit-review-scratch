# Overnight build — checklist and progress notes

Run of 2026-10-07 from `../OVERNIGHT-PROMPT.md` (interrupted once at a usage limit, then resumed and
completed). The handoff is `START-HERE.md`. Nothing has been pushed (folder rule: never `git push`
from here); the owner pushes (`docs/REPOSITORY-HANDOFF.md`).

## Done

- [x] Contracts: `docs/contracts/SERVICE-API.md`, `docs/contracts/INTRANET-API.md`
- [x] Schema and seed: migrations 001 core, 002 seed (owner's deadline policy and practice scenario),
      003 legacy import, 004 restore purges
- [x] Server core and workflow (`netlify/lib`, `netlify/lib/domain`, `netlify/actions`): 117 actions,
      signed service ops, mail queue, identity store, purge, practice, membership, inbound, reports,
      migration, worker
- [x] Front end: homepage, private response page, portal for every role, editors (`site/`)
- [x] Apps Script: Workbook Sync (+ Migration.gs), Mail Transport, Identity Sync (`apps-script/`)
- [x] Intranet patch, fake intranet, contract tests (`integrations/intranet/`, `ops/fake-intranet.mjs`)
- [x] Tests: 112 pass / 0 fail / 10 skipped (`npm test`); patched-intranet 21/21
- [x] Edit text on the page; removal rules; step-by-step portal; on a break mode; one-time practice;
      coordinator note removed; new look (owner direction, 7 Oct)
- [x] Independent security review: nothing critical; 10 findings fixed, each with a regression test
      (`test/security-review.test.mjs`, validation report)
- [x] Checks, accessibility scan (0 violations), screenshots, email previews, bundle check
- [x] Docs: START-HERE, build/preview, configuration, Apps Script, email enablement, intranet,
      migration/recovery, operating guide, matrices, state diagrams, confidentiality, walkthroughs,
      decisions, open questions, content approval, validation report, repository handoff

## Owed (see START-HERE › Not done)

- Real-client email rendering; screen-reader session; live verification of every integration
- Intranet-side follow-ups listed in `integrations/intranet/README.md`
- Owner configuration listed in `docs/OPEN-QUESTIONS.md`
