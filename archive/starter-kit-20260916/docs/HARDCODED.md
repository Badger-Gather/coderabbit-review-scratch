# HARDCODED — the organisation's facts that live in code

`org.config.json` is meant to be the single boundary. It is not one yet. This document is the
honest list of what is still in code, where each thing is, and which of them `fork.mjs`
rewrites for you.

Every path and line here was opened on 16 September 2026. **Anchor on the strings, never the
line numbers** — every anchor into this tree has gone stale at least once, which is why
`fork.mjs` matches on text and refuses when a match is not unique.

---

## 1. The name and the domain — rewritten for you

`repo/assets/js/config.js` declares `ORG_NAME` and calls itself "single editable variable".
It is not: `grep -rn ORG_NAME repo netlify ops gates` returns **3 hits** — the declaration and
two readers — while the literal string "Badger Supports" appears **689 times** in the shipped
tree. The variable exists; almost nothing uses it.

So a rename is not a variable change, it is a content sweep. `fork.mjs` rewrites the two
constants; `scripts/scan_residue.mjs` counts the rest.

---

## 2. The sign-in country gate — rewritten for you, and read this anyway

**This is the one rule in the system that fails in a direction nobody notices.**

`netlify/lib/auth.mjs` declares `SIGNIN_COUNTRY = "US"` and, four lines later, refuses any
sign-in whose resolved country is not equal to it. `repo/assets/js/app.js` carries the Mock's
copy as `MOCK_SIGNIN_COUNTRY`, per rule 2 of `CLAUDE.md`.

The declaration alone is a trap. Setting the constant to `null` makes *every* country unequal
to it, so the gate refuses **everyone** — and `geoGate`'s refusal is silent by design, so the
symptom is a sign-in that fails with no message. `fork.mjs` therefore rewrites the test as
well as the constant, in both halves, into one that accepts three shapes:

| `SIGNIN_COUNTRY` | Meaning |
|---|---|
| `null` | every country allowed |
| `["US", "CA"]` | the allowed set |
| `"US"` | one country, the original behaviour |

Eight cases were run against the rewritten expression before this was written down.

One thing does not change and should not: when nobody can resolve a country, the sign-in is
**allowed**. That limit has travelled with the rule since 3 August 2026, and locking people
out because a lookup was unavailable is the worse failure.

---

## 3. The unit taxonomy — four files, and a gate that checks them

Badger calls them directorates. Whatever you call them, the list lives in **four** places and
`gates/drift.mjs` fails P0 when any two disagree. `fork.mjs` rewrites all four.

| File | What it holds |
|---|---|
| `repo/modules/registry.json` → `areas` | the reference set the gate measures the other three against |
| `netlify/lib/store.mjs` → `AREAS` | the server's copy; `AREA_IDS`, `areaTitle()`, `AREA_TITLE_LIST` and the roster matcher all derive from it |
| `repo/assets/js/app.js` → `AREA_IDS` / `AREA_TITLES` | the Mock's copy, **paired by index** |
| `netlify/lib/fields.mjs` → the unit column's `takes` sentence | what somebody filling in a roster copies |

**The fourth one is why this document exists.** `store.mjs`'s own comment says
`AREA_TITLE_LIST` is what writes "the Directorate column's own help in
`netlify/lib/fields.mjs`". It is not — `fields.mjs` imports only `spillRoleFromWord` and
spells the list out by hand. The first real fork of this system rewrote three files, and
`gates/drift.mjs` failed with `missing from takes: ["Outreach"]`. The roster upload assigns a
unit **only on an exact match**, so the sentence people copy was naming units that did not
exist. Nothing else would have caught it.

Order matters as well as membership: the Mock pairs ids and titles by index.

---

## 4. Gated modules — six and seven, recomputed for you

A module is "gated" when its content is only served to a signed-in member. That list is in
`ops/publish.mjs` as `GATED_MODULES` and in `repo/assets/js/app.js` as `GATED_MODULE`, and
`ops/build_public.mjs` **throws** when they disagree or when a gated id names no registry
entry. `fork.mjs` recomputes both from whatever survived the module prune, rather than
editing them by hand.

Adding a module back means adding its id to **both** lists as well as the registry.

---

## 5. Two guards that refuse an empty list, on purpose

Both are right, and both mean a fork cannot simply blank a file.

- `netlify/lib/derive-builtin-modules.mjs` throws *"a guard derived from an empty list is an
  allow"* for any `track` or `skills` module with no items. So `fork.mjs` **removes** those
  modules from the registry rather than emptying them. A page that exists and promises nothing
  is worse than a page that does not exist — rule 8 of `CLAUDE.md`.
- `netlify/lib/derive-builtin-lists.mjs` throws *"an empty shipped list makes every saved row
  look new"* for `contacts`, `link-registry` and `workshops`. `fork.mjs` seeds the first two
  with one row each that is true of the new organisation, and removes `workshops` from the
  derivation entirely, because there is nothing truthful to seed it with.

---

## 6. The year boundary — rewritten for you, since 16 September 2026

`netlify/lib/yearsetup.mjs` and the progress code turn the year over at midnight on **1 July**
in `America/Chicago` for Badger. That is its funder's fiscal boundary, not a law of nature, and
it is the single thing another organisation is most likely to need different.

It used to be the literal `>= 7`, written out at three sites in `netlify/lib/store.mjs` and
four in `repo/assets/js/app.js`, with nothing checking the seven agreed. It is now **one
declaration per half**, and `fork.mjs` rewrites both from `year.boundaryMonth` and
`year.boundaryDay`:

| Half | Declaration |
|---|---|
| server | `YEAR_BOUNDARY = { month, day }` in `netlify/lib/store.mjs`, with `onOrAfterYearBoundary()` beside it |
| Mock | `YEAR_BOUNDARY_MONTH` / `YEAR_BOUNDARY_DAY` in `repo/assets/js/app.js`, beside `SITE_TZ` |

**The two must agree.** The year is part of the progress key, so a disagreement files a
member's work under a year the other half cannot read. `ops/p3_yearsetup.mjs` asserts it across
twelve dated cases and is the check to run after changing either.

Day granularity is real: `{month: 7, day: 1}` behaves exactly as the old `>= 7` did — verified
across 180 dates spanning 2024–2028, zero differences — and `{month: 8, day: 15}` turns the
year over on 15 August.

**The timezone is the part that still costs something.** `fork.mjs` rewrites it in both halves
when `year.timezone` differs, but `ops/p3_yearsetup.mjs`'s twelve cases name instants in
`America/Chicago` and will fail until they are rewritten for yours. That is correct behaviour
for that check — it exists to catch exactly this — and it is work the fork owes.

There is a correction worth knowing: until 3 September 2026 both halves read the host clock
rather than a named zone, so on a UTC server the year turned over at 19:00 on 30 June. Read the
zone, never the host.

## 7. The place system — off by default, and it is not a theme

`place.enabled: false` in the config, and `fork.mjs` empties `repo/modules/campus-map.json`
and removes the landmark drawings. That is the smaller first release and it is the right
default.

Turning it on is a real project, not a flag. `docs/MADISON-LANDMARKS.md` says so in its own
words: *"a design-system document, not a theme. There is no flag to flip and nothing to switch
off."* What it consists of:

- `repo/modules/campus-map.json`, **195 KB** — 1,098 building footprints, 417 of them named,
  27 places, 353 water features, 200 preserve, 22 roads, projected in metres from an origin at
  one city's coordinates. Generated by `ops/build_campus_map.mjs` from OpenStreetMap extracts.
  **The generator is reusable. The data is not.**
- 13 hand-drawn landmark PNGs, referenced by name from the sign-in card, the event-card
  watermarks and 16 CSS rules.

The generator works for any city given an extract and an origin. The drawings are artwork.

---

## 8. What is bespoke to Badger and has no equivalent in your organisation

**SPILL is a fourth axis** — not a tier, not just a unit. It has its own closed role set and
alias map in `store.mjs`, its own `spillRole` column of `type: "spill"` in `fields.mjs`, 22
scoped CSS selectors, 10 `--own-spill*` tokens and a whole `SpillHero` component block in
`repo/assets/css/intranet.css`. 378 references.

`fork.mjs` does **not** remove it, because removing a cross-cutting feature by script is how a
half-removed feature happens. If your organisation has a sub-unit with its own role ladder,
rename it. If it does not, remove it deliberately: start at `SPILL_ROLES` in `store.mjs`, take
the field out of `fields.mjs`, then the CSS block, then the tokens, and grep until the grep is
exhausted — not until the count matches what you expected.

---

## 9. Where the storage prefix went

`bsi_` is the prefix on twelve browser-storage keys. `fork.mjs` rewrites all of them to your
slug in one pass, across `repo`, `netlify`, `ops` and `gates`.

This happens at fork time because it is free then and a migration afterwards: rename the
prefix on a live site and every member is signed out, every stored preference is orphaned and
the first-run tour replays for everyone.
