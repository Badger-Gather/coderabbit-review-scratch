# CLAUDE.md

The Badger Supports intranet, `home.badgersupports.org`. Static front end, one Netlify function,
one Postgres database, published by pushing `main`.

**Read `README.md` for the document map, then the document or bounded section your task needs.**
Search generated `MAP.md` by filename, heading or task term and read matching entries; expand when
needed. Never edit `MAP.md` by hand.

## Eight rules that are not negotiable

1. **Edit `repo/`, never generated files:** `preview/*.html`, `public/`, `MAP.md`,
   `repo/assets/js/copy-index.js`, `repo/assets/js/copy-text.js`, `repo/assets/js/img-manifest.js`,
   `repo/modules/resources.json`, `ops/resource-addresses.json`, `netlify/lib/builtin-*.mjs`.
   Scripts overwrite hand-edits. `node ops/build_resources.mjs` destroys edited titles, notes
   and URLs in `resources.json`; only edited `terms` is refused. `builtin-modules.mjs` and
   `builtin-lists.mjs` require their own `derive-*.mjs`, never `npm run build`.
   `docs/BUILD-AND-DEPLOY.md` lists the generators and commands.
2. **Every backend change lands in both halves** — `netlify/actions/*.mjs` and the Mock inside
   `repo/assets/js/app.js` — same shapes, same tiers. A green check proves the Mock, not the server.
3. **One copy of any fact.** For a changed rule, exhaust searches for its message and predicate
   across client, server and Mock; an expected match count is not a stopping point.
4. **No real member data in `repo/`, ever.** Demo accounts stay fictional. The roster arrives by
   upload into the running site and is never committed.
5. **No behavioural tracking, ever** — but for his written carve-out of 16 Sept 2026: *"a tracker on who
   clicked the 'Concerns' button and who clicked 'Report a Concern'"* and *"who is clicking on what resources,
   and who is searching on what resources"*. Those four acts record a name, nothing else does;
   `netlify/actions/usage.mjs` holds the boundary. And his of 16 Oct 2026, *"an embeded tracking pixel on all
   of the emails"*: an open records a type, a send, a random code and the time — never a person — and no
   table holds a recipient beside a code; `netlify/actions/opens.mjs` holds that boundary. Stated preferences
   are stored; observed behaviour is not. Write a flag when somebody *acts*, never when something is merely *shown*.
6. **Nicholas approves anything that spends money, changes DNS, deploys, or reaches members.**
   Never `--dangerously-skip-permissions`.
7. **Verify member-facing promises against code first.** For each factual sentence, name and
   open its implementing file. A promise without one is a defect, not a caveat.
8. **Nothing shipped reads as unfinished.** No "draft", no placeholder copy. Finish it or leave it
   out and say so.

## Replacing shipped content — prove it against the original

A fix that replaces content the site already ships — a photograph, a document, a data
default — proves each replacement against the original source before it is written: for a
photograph, the Drive file fetched by its ID (a dead `lh3` link is not a dead file; the
files outlive the link form), or the picture the live page currently shows. "It loads" is
not proof, and neither is a bundled file whose name matches the slot. On 30 November 2026
the broken-images fix repointed 38 dead Drive URLs at bundled files with matching names
and different photographs; every check passed and the wrong photographs published, because
no step compared a replacement with the original. A slot whose original is truly gone is
stated as gone, with the evidence, and its replacement is named as a chosen replacement —
never written as if it were the original. Bundled pictures carry a provenance record
(`gates/image-provenance.json`, kept honest by `gates/image-provenance.mjs`): changing a
picture's bytes and its entry is one commit, and the entry names the new source.

## Commands

```bash
npm run build  # node ops/build_public.mjs — the real publishing build
npm run check  # tier 1 — prints its own timing; docs/CHECKS.md says what it does not cover
node ops/audit.mjs  # tier 2, the full pass, grouped by dimension
python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html
python3 tools/make_map.py --html  # rebuild MAP.md in every batch: it measures line counts and sizes too
```

**A check's result is its stdout, never its exit code.** They print findings and exit 0, so empty
stdout means *did not run*, never *found nothing*. The exceptions are the two commit guards in
`.githooks/pre-commit` and the map guard in `.githooks/pre-push`, which refuse — three, in two
files. `npm install` installs them (`prepare`); after `--ignore-scripts`, run `git config core.hooksPath .githooks`.

**An early stop proves nothing about later checks.** Name each environmental failure, then
finish somewhere capable. On 15 Sept 2026, stopping after three environmental failures hid four
more for a day, including two defects that reached members.

## Environment

**Bridge/container setup:** the laptop bridge cannot delete (`npm run build` fails at
`rename public -> public.stale-N`) or run Chromium (NO-BROWSER). The cloud container can do both.
Copy there with these exclusions: the recorded tar was 670 MB without them, about 45 MB with them:

```bash
tar --exclude=node_modules --exclude=.git --exclude='^public*' --exclude=_to_delete \
    --exclude=_xfer --exclude=archive --exclude=_history-20260825 --exclude='archive/audit-20260916' \
    --exclude='docs/sources' --exclude='archive/history-20260916' -czf _xfer/p.tgz .        # ~45 MB
# in the container, after extracting:
npm install --ignore-scripts && PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node ops/check.mjs
```

Launch Chromium by path: `/opt/pw-browsers/chromium-1194/chrome-linux/chrome`. A container copy
that omits `archive/` makes `docs_budget --strict` report `declared and missing: archive/INDEX.md`
as a P1 — that is the tarball, not the repo. File edits in place through the bridge are fine; git
writes through it leave `.git/*.lock` files it cannot unlink, so `mv` them into
`_to_delete/gitlocks/` after every git write or the next one is blocked.

**Claude Code running on the Mac itself is neither the bridge nor the container.** Git, deletion, node and
Playwright's cached Chromium all work there, and `node ops/check.mjs --browser` finishes (measured 31 Oct 2026).
To verify a commit while the shared tree holds someone's uncommitted edits, run the check in a
`git worktree add --detach` of it with `node_modules` symlinked. The check folds the preview itself
when it is missing or stale (S4-BUNDLE / R16, 13 November 2026); the manual fold in Commands is
only for opening the preview by hand.

**The live database is reachable from the LAPTOP bridge only** (the container times out), through
`getDatabase({connectionString})` from `@netlify/database` — not `neon()`, which that package does
not export, and the object it returns is not itself callable: use `db.sql || db.query`, bound. The
table is `people`, keyed by `username`, everything else in a `profile` jsonb column.

**Publishing is `git push`, and it is Nicholas's to run, in person.** A push to `main` publishes to
members and costs 15 credits. **There are no previews and no branch deploys** — his correction of
31 Aug 2026 — so a push to any branch other than `main` deploys nothing, and the local
`npm run check` is the only pre-push proof there is. Run `git show --stat HEAD` first and say which
paths will trigger a paid build: only `repo`, `ops`, `netlify`, `netlify.toml`, `package.json` and
`package-lock.json` do.

## The other sessions' inbox

The protocol is `../Admin/Handoffs/Exchange/README.md`; it lives there, not here. List
`to-intranet/` at the start and again before finishing, and handle each `open` item as it says.
Send a request the public website must meet to `to-public/`, and one for Badger SPILL to
`to-spill/`. If `to-public/` is absent, the website session has not registered it yet: record the
handoff as pending in `QUEUE.md` and carry on, and never create that folder. An item never carries
a secret, a real person's details, a deploy command or authority over another repository, and the
commits it leads to follow this file's rules, not the README's.

## Reporting to Nicholas

At most **five numbered things he does next**, one sentence each, each an action of his, in plain
words with no file or function names. Commands go in a code block underneath. If nothing needs him,
say so in one line and skip the list.

**No time estimates of any kind.** Say what the work is and what it depends on; name a large job as
large by naming what makes it large.

**Every real fork is a multiple-choice question**, never a paragraph asking him to explain himself —
and open the artefact before asking about it. State a failure as a failure.

## Repository hygiene (approved 30 Oct 2026)

Plan: Repository Clarity Review, https://claude.ai/artifact/HsS2C3et5GR4wSDqkCyY1G. These are the rules from it that bind work inside this repository, numbered as in the working folder's `CLAUDE.md` on the laptop, which holds all seven.

- **Rule 3.** A commit subject reads `area: what now works (ITEM-ID)`, using the queue or Exchange item ID where there is one. Aim for 50 characters and never exceed 72. Under the subject go one line each for Why, Proof and Limits. Claude commits and pushes its own finished work itself (Nicholas, 2 Nov 2026), passing the message as `git commit -m "…" -m "…"`, never as a heredoc, and every push carries `[skip netlify]`. Publishing, spending money, a sign-in, a secret or a decision stays his: hand that over as a numbered double-click file, and open its folder in Finder for him. On Connect a push to `main` goes live, so it is his: Claude commits and hands him the push command. Only a documentation-only commit here carries `[skip netlify]`, because Netlify obeys a push's last commit and would skip his publish.
- **Rule 4.** A code comment states a rule, an invariant, a side effect, failure behaviour or a compatibility constraint. Dates, rulings, quotations, run IDs, line numbers in other files and counts go in the commit or the decision record. A TODO names the queue item that tracks it, as in `TODO(AUDIT-14): what remains`.
- **Rule 6.** Open no pull request on bss-intranet, badger-spill or badgersupports until Nicholas confirms that Netlify Deploy Previews are switched off. According to Netlify's agent guidance, which has not been checked on a live page, a preview gets a copy of the production database.

<!-- BEGIN NICHOLAS WEBSITE WORDING -->
**Website wording:** before writing or revising site text, read [WORDING-RULES.md](WORDING-RULES.md); it governs wording only, and this file's rules on facts, data, privacy and publishing still hold.
<!-- END NICHOLAS WEBSITE WORDING -->
