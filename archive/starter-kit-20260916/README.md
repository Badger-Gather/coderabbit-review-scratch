# Starter kit — this intranet, for a different organisation

This folder turns the Badger Supports intranet into something another organisation can stand
up. It is not a product and it does not pretend the result is finished: it does the part that
is mechanical, measures the part that is not, and names every piece of work that is left.

**One command does the mechanical part.** Everything else in this folder exists to tell you
what that command could not do.

```bash
node starter-kit/scripts/fork.mjs --config my-org.json --out ../my-org-intranet
```

---

## What a fork actually costs

Measured on this tree, 16 September 2026. Every number came from a command in
`scripts/scan_residue.mjs`, not from an estimate.

| | Before the fork | After `fork.mjs` |
|---|---|---|
| References to the previous organisation, in files a person edits | **3,918** across 175 files | **1,342** across 162 files |
| References in generated files (these go on the next build) | 999 | 59 |
| `repo/modules/` content | 1,249 KB | ~200 KB, shape intact, content gone |
| Images belonging to the previous organisation | 44 | 0, and `ASSETS-OWED.md` lists every one |
| `gates/drift.mjs` | — | **0 P0**, and the site builds |

The 1,342 that remain are not evenly spread. Four files hold 569 of them: the demo roster
inside `repo/assets/js/app.js`, the demo-address allowlist in `gates/portready.mjs`, and two
test fixtures under `ops/`. `docs/TRANSFER-MAP.md` accounts for all of it.

---

## The four things that are not mechanical, and never will be

1. **Content.** Another organisation's referral list, compliance rules and privacy notice are
   not yours, and editing them is worse than starting from nothing. The kit empties them and
   keeps the shape. `docs/CONTENT.md`.
2. **Pictures.** 44 image files are removed and still referenced by name. Until each is
   replaced or its reference deleted, the site renders with broken images.
3. **The demo roster and the checks that assert it.** Roughly 570 references live in fictional
   accounts and the checks that allowlist them. `docs/TRANSFER-MAP.md` section 4.
4. **Whatever your organisation is that Badger Supports was not.** The taxonomy transfers; the
   judgement about what belongs in it does not.

---

## The files here

| File | What it is |
|---|---|
| `org.config.json` | The single boundary. Every organisation fact lives here. Fill this first. |
| `org.config.badger.json` | The same shape, filled in for Badger Supports, as a worked example. Nothing reads it. |
| `scripts/check_config.mjs` | Reads the config and says what is missing. `fork.mjs` refuses while a P0 stands. |
| `scripts/fork.mjs` | Copies the tree, rewrites the organisation's facts, empties the content, removes the pictures, writes `ORIGIN.json`. |
| `scripts/seed_modules.mjs` | Empties `repo/modules/*.json` and keeps the shape. Called by `fork.mjs`; runs alone with `--dry`. |
| `scripts/scan_residue.mjs` | Counts what is left of the previous organisation. Run it on any tree, any time. |
| `docs/SETUP.md` | Empty repository to a live site with one working sign-in. Ordered. |
| `docs/TRANSFER-MAP.md` | What transfers, what is replaced, what is removed — file by file, with numbers. |
| `docs/HARDCODED.md` | The organisation's facts that live in code, where each one is, and which are rewritten for you. |
| `docs/CONTENT.md` | Filling the emptied modules, in the order that unblocks the site fastest. |
| `docs/SYNC.md` | Replaying a fix from the original into a fork, and the honest limits of that. |
| `skills/INSTALL.md` | The two skills that must be swapped by hand, with a probe per action. Read it before uploading anything. |
| `skills/intranet-fork/` | The method this kit is the machinery for. Already on the account. |
| `skills/intranet-design/` | The screen design system as an engine plus `profiles/`. A fork writes its own profile; Badger's is in there. |
| `skills/intranet-copy/` | The interface voice as an engine plus `profiles/`, same shape. |

---

## Before you fork

**Build the source first.** `npm run build`. A fork of a tree that does not build does not
build, and you will spend the first hour debugging a fault you inherited. This is not
hypothetical: on 16 September 2026 this tree failed that check, because
`repo/modules/legal.json` had been bumped to notice version 2.1 while
`repo/assets/js/app.js` still said 2.0.

**Then read `docs/HARDCODED.md` section 2.** It is the sign-in country gate, and it is the
one rule in this system that fails in a direction nobody notices until a member cannot get in.
