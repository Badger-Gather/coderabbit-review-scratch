# CONTENT — filling what the fork emptied

`fork.mjs` leaves `CONTENT-OWED.md` at the root of the new tree listing every emptied file and
what it owes. This document is the order to do them in, and it is ordered by what unblocks the
site rather than by what looks important.

```bash
grep -l '"_seeded"' repo/modules/*.json     # what is still outstanding
```

Delete a file's `_seeded` key when you have filled it. That is the whole tracking mechanism.

---

## First, because it blocks sign-in: `legal.json`

The privacy-notice acceptance gate runs on every request. Nobody gets past the sign-in screen
until there is a notice to accept. Three arrays:

- `sections` — the privacy notice
- `terms` — the terms of use
- `access` — the accessibility statement

Two mechanical rules the build enforces:

1. **The version in `legal.json` and `NOTICE_VERSION` in `repo/assets/js/app.js` must match.**
   `ops/build_public.mjs` throws when they do not. Bumping one and not the other is how this
   tree itself failed to build on 16 September 2026.
2. **`acceptances` and `notice_versions` are append-only, enforced by a database trigger.**
   You cannot quietly correct a published notice. Publish a new version.

Badger's structure — 13 privacy sections, 21 terms rows, 7 accessibility rows — is a
reasonable shape to copy. The words are not.

**This is legal text for your jurisdiction and Claude is not a lawyer.** Get it reviewed by
someone who is, or by whoever at your institution reviews these. Set `legal.jurisdiction` in
the config so the review has a target.

---

## Second, because it is a safety path: `report.json` and `contacts.json`

`fork.mjs` wrote one contacts row pointing at whoever your config named as approving spend and
deploys, **with no URL**. A "Report a Concern" route that goes nowhere is a gap, not a blank
field. Fill both before anyone signs in.

Keep the boundary the original kept: this is peer support, not therapy, diagnosis, treatment,
case management or an emergency service. The reporting route exists to get a concern to a
person who can act on it, and to name the professional service for anything clinical. Say so
in the copy.

---

## Third, because the site looks broken without it: the pictures

`repo/assets/ASSETS-OWED.md`, written into the fork, lists 44 removed files. Each is
referenced by name. Either supply a file of the same name or remove the reference —
`grep -rn "<filename>" repo/`.

Two rules worth keeping from the original:

- **Photographs of real people need consent on file.** A members' site is not public, but it
  is not private either.
- **Pictures are linked, not uploaded.** The original stores image references and serves the
  files from a drive. That decision keeps the repository small and keeps faces out of git
  history, which matters more than it sounds.

---

## Fourth: `resources.json`

The largest single piece of work, and the one with the most value in it. Badger's held 304
records of which 278 were local to one city.

`resources.json` keeps its `facets` — the filter vocabulary — and `search-vocabulary.json`
(58 tags, zero organisation references) survives whole. So the search and filtering machinery
works the moment you add records; you are supplying rows, not building a system.

`repo/scripts/import_resources.py` imports from a spreadsheet, but it carries the previous
organisation's source-format assumptions. Read it before you trust it.

---

## Fifth: the four removed modules

`compliance`, `skills-guide`, `competencies` and `phishing` were removed from
`repo/modules/registry.json` because the build refuses a gated module with no items. Their
data files are still there with the shape intact.

To bring one back:

1. Fill its data file.
2. Add its row back to `repo/modules/registry.json` → `modules`.
3. Add its id to `GATED_MODULES` in `ops/publish.mjs` **and** `GATED_MODULE` in
   `repo/assets/js/app.js`. The build throws if the two disagree or if a gated id names no
   registry entry.
4. `node netlify/lib/derive-builtin-modules.mjs && npm run build`

**`competencies.json` is the exception worth knowing about.** It was kept whole — 110 KB of
peer-support competency content with 7 organisation references in the entire file. If your
organisation does peer support, read it, fix the 7, and you have a training track for free.
If it does not, delete it.

**`compliance.json` is the opposite.** Its 8-module shell and acknowledgement mechanics are
worth keeping; every word inside them is one university's employment law and one student
government's grant conditions. Write your own.

---

## The wording, as opposed to the content

Emptying a module leaves its own wording behind — titles, notes, button labels, empty-state
text. That is deliberate: it is a working site's copy, and rewriting it from nothing is harder
than editing it.

Two ways to change it:

- **In the browser**, for the 2,187 strings in the copy index. A director with the right
  permission edits them in place. That covers the chrome.
- **In the files**, for everything else. `repo/scripts/export_copy.py` exports to a spreadsheet
  and reads it back.

Know the limit: the chrome is editable in the browser, the module JSON is not. The bulk of
what you are writing is module JSON.
