# The copy review round trip

## Contents

- The tools
- The decision convention
- Where a key actually lives
- Refusals the importer must make
- Validation, every run
- Deletion
- Calibration
- Two things the sheets do not cover
- Output contract

Bulk copy review on the intranet runs as CSVs. Both halves are built and live in the transfer
package. Neither is site code; both are tooling.

## The tools

```bash
python3 tools/export_copy_review.py --help     # the exporter's flags and its docstring's plain run
python3 tools/import_copy_review.py --help     # the importer's flags, --dry-run and --verify-only
```

**The tools are the authority on their columns; run `--help` and read the docstring before quoting them.**
This file does not restate the schema, because it did once and was wrong within a fortnight: it described 14
numbered CSVs of eight columns written into a folder, and the documented command crashed with
`IsADirectoryError` against a tool whose `--out` is one file (28 Aug 2026). As read that day, the exporter's
docstring says *"one CSV, every string on the intranet, who wrote it"* with a plain run and a `--diff-pre` join
against the first run's `_pre.csv`; its `COLUMNS` list is the schema. The importer's docstring names the three
write-back families, its two refusals and the `*_Rewritten.csv` convention it reads. **If the exporter's column
names and the importer's expected columns disagree on the day, stop and put the mismatch to the copy owner before
importing anything** — a returned sheet in a schema the importer does not read is silently all-Keep.

`out/` is gitignored on purpose: **the exporter is the artefact, its output is not.** Sheets are
rebuilt on demand and never committed.

## The decision convention

Whatever the column names on the day, three decisions and only three, and the anchor is never edited:

- **Keep** — the decision column says Keep (or the output columns are both blank in the older two-column form).
- **Change** — the complete final replacement goes in the rewrite column; never byte-identical to the source.
- **Cut** — the rewrite column blank and the cut marker set. Never both a replacement and a cut.
- **`Key` is the anchor and must never be edited.** Everything outside the decision and rewrite columns is
  immutable: headers and their order, row count, row order, `Where`, `Kind`, source text, historical text,
  delimiter, quoting, embedded line breaks, encoding, BOM behaviour, line endings. The current-text column is the
  authoritative source; any "changed / was" column is historical evidence only.

Earlier batches carried other column sets (eight columns with `Old text · New text · Delete?`; nine with
`Current text · Your new text · Keep / Change / Cut`). **If a returned sheet's output convention cannot be
established from the file, a prior completed batch, or a saved rule — stop and offer the copy owner two or three
concrete conventions. Never invent one.**

## Where a key actually lives

Two write-back families, and only two. The profile's round-trip section names this organisation's
paths, its retired backend, and the exact helper functions; the shapes are these:

| Key shape | Source | How it is written |
|---|---|---|
| the script-bundle prefix | the site's single JS bundle | the text argument of an editable-string call (the profile lists the helper family) |
| the same prefix (a handful) | the site's root HTML page | the text inside a `data-edit="…"` element |
| everything else | the module JSON file named by the key's stem | the leaf at the row's JSON path |

**Parse, never match.** The bundle nests single-quoted HTML inside double-quoted JS, so a regex over it
runs straight across live code — the first attempt undercounted by 3.4×. The package's string scanner
(`scripts/scan_app_strings.mjs` in the site repo) parses with acorn and reports each call's key, text,
wrapper and the **byte span of the text literal**. Patch by span, in descending order, re-encoding with the
literal's own original quote character.

**One key can name several call sites.** Fifteen do on the profile's site. Patch all of them together — patching
one makes `export_copy.dedupe()` report a key clash.

## Refusals the importer must make

- **Stale source.** If `Old text` no longer matches what the repo holds, skip the row and report it.
  The repo moved after the sheet was cut, and writing anyway silently reverts newer work. This has
  already fired once, on the photo-sweep warning.
- **Key no longer exists.** The string was deleted after export. Skip and report.
- **Protected content.** The profile's protected list — the policy modules' section, term and access
  headings and bodies; any lure field inside a simulated-message path; anything `export_copy.collect()`
  returns in its `provided` list. Report the count **even when it is zero** — a silent zero and a
  check that never ran look identical.
- **Official link labels.** A pure capitalisation or en-dash normalisation applies. A reorder or a
  rename ("Institution: Beware the phish" → "Beware the Phish | Institution", the profile holds the real
  case) does not — that is somebody else's page title and it goes back to the copy owner.

## Validation, every run

Structural — CSV parses · headers and order identical · row count and order identical · immutable
cells byte-identical after parsing · keys unchanged and unique · no row carrying both a replacement
and a deletion marker · no replacement identical to its source · encoding, BOM, line endings and
embedded breaks preserved.

Tokens and markup — placeholder multisets match · emails, hrefs, URLs, phone numbers, routes,
filenames, ids and classes still present · **every numeric difference listed and resolved by hand** ·
HTML parses with equivalent tag balance · functional attributes untouched · Unicode renders.

Cross-references — **for every changed row whose Kind is a title or heading, grep the SAME module file for the
old text and list every hit that was not also changed; report the count even when it is zero.** A validator
that checks rows one at a time cannot see a relation between two rows: one review renamed a training section and
its module titles, and twelve of fifteen source notes plus all six "Related and policies" links still carried the
old names, every one a rendered string a member reads, every one passed by the per-row gates (28 Aug 2026; the
profile's ruling log holds the titles).

Semantic — no invented fact, requirement, deadline, authority, instruction or safeguard · no changed
modal, negation, actor, exception or consequence · no changed correct answer or assessment
distinction · no changed safety, privacy, crisis, referral or reporting path · no lost uncertainty,
draft status, attribution or date · raw artifacts exact · protected bodies exact · terminology
consistent across files.

Then, mechanically: refold the preview, run the package's check script, and **re-export and diff the result
against the returned CSVs** — every applied row's new text must equal its `New text` byte-for-byte,
and every row you did not apply must still hold its original text byte-for-byte. Finish with a
mutation test: corrupt one applied row in each family, confirm the diff fails naming exactly those
rows, restore and prove the restore with a hash.

## Deletion

Rare. Cut a row only when it is demonstrably redundant or nonfunctional, its deletion semantics are
known, no required instruction, fact, token, accessibility content or code is lost, anything
necessary has been deliberately preserved elsewhere, and the resulting interface is still complete.
Record the key that receives merged content. Apply deletions **after** all text writes, and in
descending index order within a list. Never cut a row because it is difficult, informal or protected.

## Calibration

The profile's round-trip section holds the completed run's figures and its per-file table. Read the
percentage there as **an audit signal, not a quota.** Ordinary shared interface files run near or above
70–80%; protection-heavy files run much lower and are right to. Never rewrite official, educational,
technical, accessibility or raw-artifact content to raise a percentage, and never delete a row to raise
one.

## Two things the sheets do not cover

The exporter's `collect()` returns far more build-written strings than any review sheet has carried — server
messages, many toasts, alt text and admin chrome have never been through a review pass. The profile holds both
counts. Say so rather than implying the corpus is done.

And some rows are **org-authored** (`provided_reason()` reads each module file's own declaration, never
a filename list). They are excluded from the build-written sheets by construction. A classification
defect worth not repeating: a module file was once filed as org-written because the tool keyed on
the *presence* of a `source` field rather than reading it — the file's own declaration says it was written
by the intranet — which would have dropped hundreds of rows out of the review. The profile names the file
and the count.

## Output contract

One clean file per source, named `<source>_Rewritten.csv`. For a batch, one folder inside one archive
plus `00 INDEX_Rewritten.csv` (`File · Rows · Changed · Deleted · Kept`). No source files, prompts,
answer banks, edit maps, scripts, logs or hidden files in the archive. Test the archive and verify its
file list before delivery. Return one concise completion sentence and the file — no counts, notes or
explanations unless the copy owner asks.
