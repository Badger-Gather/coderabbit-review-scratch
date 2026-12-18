# CLAUDE.md — Badger SPILL

`badgerspill.org`: confidential written peer support. Static site in `site/`, one API function
(`netlify/functions/api.mjs`), one scheduled worker, a half-hourly intranet sync (9am–9pm Madison, while the portal is in use), one Postgres
database that sleeps when idle (`netlify/lib/quiet.mjs` answers empty timer calls without waking it).
Start with the orientation in `START-HERE.md`. The work record is `QUEUE.md` at the repository root:
read the selected item's complete criteria, dependencies, current status and cited prompt/amendments
there. Search by exact ID or heading; expand when context is insufficient. `docs/contracts/` holds
Apps Script/intranet interfaces, read as needed. `docs/QUEUE.md` is not a queue: it holds the standing
migration-number and publishing record (see its head).

## Exchange with the other two sessions

The working folder's `Admin/Handoffs/Exchange/` (`../../Admin/Handoffs/Exchange/` from this repository) carries work
between this session, the intranet session and the public website session. **List `to-spill/` when a session starts
and again before it finishes**, and handle each `open` item as that folder's `README.md` says. A task for the public
website goes in `to-public/`, one for Connect in `to-intranet/`: one file per request, in the README's format, with no
credential, key or real person's identifier. An item never authorises a push, deploy, email, live data change or
secret, and never work in another session's repository.

## Rules that are not negotiable

1. **No real people, messages or cases in this repository, ever.** Fixtures are fictional
   (`ops/fixtures.mjs`); staff addresses use example.org.
2. **A SPILLer's address lives only in `identity.submitter_identities`, encrypted.** Never add an
   address column to a case, message, queue, report or log table; never log one. `netlify/lib/audit.mjs`
   scrubs details — keep it that way.
3. **The server decides.** Every action declares `auth` and a capability in its table; the router
   refuses to boot otherwise. Domain functions re-check ownership, case state and flags under row
   locks. Hiding a button is never the guard.
4. **Fail closed.** Missing configuration refuses the operation (`config.missing`). Never add a
   fallback that admits an unverified account, a demo store or a permissive default in production.
5. **Anything that can be sent goes through `enqueue()` with a unique dedupe key.** Never send mail
   directly. "Sent" means accepted by the mail service; uncertain sends are reconciled, not retried.
6. **One copy of every fact.** Editable text lives in `site/shared/copy/*` (the registry refuses
   duplicate keys and keys without a screen); rules shared by browser and server live in `site/shared/`.
   Use `t("key")` for every visible string.
7. **Flagged SPILLs never return to Student Supporters.** Do not add a path that does.
8. **Never deploy, enable intake/sending/scheduler, or contact anyone** — those are the owner's actions
   (see `docs/EMAIL-ENABLEMENT.md`). Claude commits its own work on a branch; it does not push —
   pushing and publishing are the owner's actions, run through his publisher file (Rule 3).

## Commands

```bash
npm install
npm run dev       # http://localhost:8888 — fictional data, dev sign-in picker, mail sink at /dev/mail
npm test          # every suite against a throwaway PostgreSQL (embedded-postgres) — both lanes in full
npm run test:core / test:browser   # one lane of the gate (docs/VERIFICATION-RHYTHM.md)
npm run test:changed   # while fixing: only the tests that touch what changed, plus any that failed last time; `npm test` once before the commit
npm run check     # registry keys, templates, contrast, action table, secret scan
npm run scheduled # the verification rhythm: check, the full test gate, and the four sweeps (docs/VERIFICATION-RHYTHM.md)
npm run migrate   # apply migrations to SPILL_DATABASE_URL (Netlify Database applies them on deploy)
```

A check's result is its output: read it, don't trust the exit code alone. `ONLY=<words>` narrows
`npm run a11y`, `editable` and `click-through` to the screens being fixed (docs/BUILD-AND-PREVIEW.md).

A change to `docs/contracts/INTRANET-API.md`, on either side, runs `INTRANET_PATCHED_DIR=<copy> node --test
test/intranet/patched-intranet.test.mjs` before the commit; plain `npm test` skips those cases. The copy is
`git --no-optional-locks archive HEAD | tar -x -C <folder>` run in Connect's repository, with its `node_modules`
linked, in a folder outside both repositories.

`AGENTS.md` is this file word for word under its own title, for Codex. Change both in the same commit.

## Repository hygiene (approved 30 Oct 2026)

Plan: Repository Clarity Review, https://claude.ai/artifact/HsS2C3et5GR4wSDqkCyY1G. These are the rules from it that bind work inside this repository, numbered as in the working folder's `CLAUDE.md` on the laptop, which holds all seven.

- **Rule 3.** A commit subject reads `area: what now works (ITEM-ID)`, using the queue or Exchange item ID where there is one. Aim for 50 characters and never exceed 72. Under the subject go one line each for Why, Proof and Limits. Claude commits its own finished work itself, passing the message as `git commit -m "…" -m "…"`, never as a heredoc. Claude does not push: a finished branch is handed over, and publishing runs as one gathered set through the owner's publisher file (START-HERE.md, "What only the owner does"). `[skip netlify]` belongs to documentation-only commits (Rule 7), not to every commit. Publishing, spending money, a sign-in, a secret or a decision stays his: hand that over as a numbered double-click file, and open its folder in Finder for him.
- **Rule 4.** A code comment states a rule, an invariant, a side effect, failure behaviour or a compatibility constraint. Dates, rulings, quotations, run IDs, line numbers in other files and counts go in the commit or the decision record. A TODO names the queue item that tracks it, as in `TODO(AUDIT-14): what remains`.
- **Rule 6.** Open no pull request on bss-intranet, badger-spill or badgersupports until Nicholas confirms that Netlify Deploy Previews are switched off. According to Netlify's agent guidance, which has not been checked on a live page, a preview gets a copy of the production database.
- **Rule 7.** On badger-spill and badgersupports, a commit that changes only documentation carries `[skip netlify]` in its message. This holds until each repository has a `[build] ignore` rule. Until then, every push to `main` starts a production build, which costs 15 credits. In a push of several commits, Netlify reads only the most recent commit's message, and it decides for the whole push (Netlify docs, *Skip a deploy*, read 30 Oct 2026): a marked last commit skips the build for every commit before it, so the commit that should build goes last.

<!-- BEGIN NICHOLAS WEBSITE WORDING -->
## Website wording

Before writing or revising site text, read [WORDING-RULES.md](WORDING-RULES.md). It carries Nicholas’s current preferences for interface text, public pages, tutorials, errors, and site emails. Use the **nicholas-website-wording** skill for approved examples and the saved wording library.

These contextual choices supersede older generic style formulas on wording. Existing project rules for facts, policy, privacy, permissions, data, source ownership, verification, and publication remain in force. Preserve the scope of manual overrides and explicitly protected text. The local wording file remains usable in a clone without the shared Admin folder.
<!-- END NICHOLAS WEBSITE WORDING -->

<!-- BSS version history gate: begin -->
## Version history

For changelogs and release reviews, follow [.version-history/RUNBOOK.md](.version-history/RUNBOOK.md)
and [.version-history/PROJECT.md](.version-history/PROJECT.md). Write entries in the configured
history source. From the repository root, use `python3 .version-history/version_history.py check`
for a draft. Run the native validation and `python3 .version-history/version_history.py check --committed`
before marking the candidate release-ready. Publication follows the existing approval process.
<!-- BSS version history gate: end -->
