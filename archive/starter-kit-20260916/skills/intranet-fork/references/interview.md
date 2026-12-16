# The org-facts interview

## Contents

- How to run it
- Round 1 — what the organisation is
- Round 2 — the units
- Round 3 — the rules
- Round 4 — content and handover
- Binding an answer

## How to run it

The output is a filled `org.config.json`. `decision-interview` is the generic engine — rounds,
binding answers into a document as settled. This is the question set.

Four rounds, at most four questions each, recommendation first and labelled. **Open the folder
before asking**: a question the config, the schema or the docs already answer spends attention
that the real questions need. An option label names an outcome the person can picture, never a
mechanism — "members outside the country can sign in", not "SIGNIN_COUNTRY is null".

Where the person is not present, make the reasonable call, write it into the config, and say so
plainly at the top of the output.

## Round 1 — what the organisation is

1. **Name, short name and slug.** The slug becomes the browser-storage prefix, a CSS prefix and
   part of asset filenames: lowercase letters and digits, 2–12 characters, no hyphen. It cannot
   change later without signing every member out.
2. **The member domain**, and whether there is a public site on the same root. One CNAME is the
   only DNS change the stand-up needs.
3. **One sentence saying what the organisation is.** It appears in the privacy notice and on
   the sign-in card, so it has to be true rather than aspirational.
4. **Is there a parent institution?** Empty is a real answer. It changes nothing mechanical; it
   changes what the compliance and legal modules have to carry.

## Round 2 — the units

1. **What does the organisation call its units?** Directorate, team, chapter, committee. The
   word appears as a roster column heading and in the sentence people copy when filling in a
   spreadsheet.
2. **The list, with ids and titles.** Ids are lowercase, no separator, and a closed set —
   membership test, never a substring match. Two units may not share a title: the roster upload
   matches on title as well as id, so a shared title makes one unreachable from a spreadsheet.
3. **Is one of them the leadership unit?** Anything belonging to the whole organisation falls
   back to it.
4. **Event types.** Seven is the shipped default. They are overridable at runtime, so this is
   a starting vocabulary rather than a decision.

Warn at two thresholds: **one unit** means every by-unit filter, colour and page is a single
choice — ask whether the concept earns its place. **More than nine** means two units share a
colour family and stop being distinguishable on screen.

## Round 3 — the rules

1. **May somebody sign in from outside one country?** The original refuses every sign-in
   resolved outside the United States. Empty means no restriction. This is the answer that
   fails in a direction nobody notices, so ask it explicitly rather than defaulting it.
2. **Must an account use a particular email domain?** **There is no such rule in the shipped
   code** — verified 16 September 2026 by grepping for a domain predicate and finding none.
   Every `wisc.edu` in the tree is data. So this is a policy being added, not lifted, and the
   honest framing is "do you want one?"
3. **When does the year turn over, and in what timezone?** The original uses 1 July in
   `America/Chicago`, which is its funder's fiscal boundary. **Nothing reads this from the
   config yet** — it is two code edits, and `docs/HARDCODED.md` section 6 says where.
4. **Which jurisdiction's law does the privacy notice sit under?** It does not have to be
   resolved to fork, but it blocks sign-in, so it cannot be left open for long.

## Round 4 — content and handover

1. **Which role approves spending, deploying and anything that reaches members?** A ROLE, never
   a person. A named person in a config file is exactly the dependency a handover is for, and
   `check_config.mjs` flags one that reads like a name.
2. **Does the organisation do peer support?** If yes, `competencies.json` — 110 KB with seven
   organisation references in the whole file — is a training track that transfers almost free.
   If no, it is deleted.
3. **Is there a compliance regime the site has to carry?** A grant's conditions, an employment
   rule, a licence. The original's 8-module shell and acknowledgement mechanics transfer; every
   word inside them does not.
4. **Does the site need a map of a place?** Off is the right default and it is the smaller
   first release. On is a project: an OpenStreetMap extract and hand-drawn artwork. The
   original's own document says it plainly — "a design-system document, not a theme. There is
   no flag to flip and nothing to switch off."

## Binding an answer

Write every answer straight into `org.config.json` and re-run `check_config.mjs`. An answer
that lives only in the conversation is an answer that has to be asked again.

Free text outranks every option. When the answer arrives off-menu, mine it for embedded
requirements and give each one a visible landing place — the else-branch of a conditional
answer is a requirement, and it is the branch that executes.
