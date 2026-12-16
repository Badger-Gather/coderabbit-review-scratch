# TRANSFER-MAP — what transfers, what is replaced, what is removed

Measured 16 September 2026 against this tree and against a real fork that was built, run
through `gates/drift.mjs` and published to `public/`. Every number came from a command.

Re-measure at any time:

```bash
node starter-kit/scripts/scan_residue.mjs .          # this tree, the shipped system only
node starter-kit/scripts/scan_residue.mjs . --full   # every file, not the top twenty
node starter-kit/scripts/scan_residue.mjs . --all    # include audits, sources and previews
```

---

## 1. The headline

| | Before | After `fork.mjs` |
|---|---|---|
| Hand-edit references to the previous organisation | 3,918 in 175 files | **1,342 in 162 files** |
| References in generated files | 999 in 9 files | 59 |
| `gates/drift.mjs` | — | **0 P0**, 10 P1 |
| `npm run build` | — | 96 files published, leak audit clean |

**One command removes two thirds of it.** The remaining third is four kinds of thing, and
section 4 accounts for all of it.

---

## 2. The code — transfers almost whole

The parts of this system worth having are the parts with no organisation in them.

**The action router.** `netlify/functions/api.mjs` declares five tiers — `public`, `user`,
`admin`, `area`, `super` — and `assertTiers()` / `assertGrants()` run at module load and
**refuse to boot** if any action has a missing tier or a grant names a `super`, `public` or
`user` action. Per request: parse, look up, read session, acceptance gate, tier check, grant
check (widens only, never narrows), resolve the caller's unit from their own profile and never
from the request, rate limit, dispatch, generic error out. There is nothing organisational in
any of it. Keep it exactly as it is.

**The field registry.** `netlify/lib/fields.mjs` — 24 descriptors generating the CSV template,
the header aliases, the typed parsing and the `fieldRegistry` action, with `people.mjs`
refusing to boot if it ever declares the reserved `area` key. The shape is generic; the values
are Badger's.

**The edit layer.** `repo/assets/js/editor.js` attaches by attribute after every paint:
`data-edit`, `data-edit-img`, `data-block` + `data-block-list`, `data-edit-tpl`. Generic.

**The check rig.** 93 check modules. Section 4 says how many carry Badger facts.

**The database schema.** Generic throughout: table `people` keyed by `username`, everything
else in a `profile` JSONB column. Eleven migrations, all safe on an empty database.

---

## 3. The content — replaced, not edited

`repo/modules/` is 1,249 KB across 23 files. `scripts/seed_modules.mjs` empties the data and
keeps the shape, so the pages still render and the wording is still there to rename.

**Emptied** — the row counts are what was thrown away:

| File | Was | Rows removed | Why it cannot transfer |
|---|---|---|---|
| `resources.json` | 479 KB | 306 | 304 referral records, 278 of them local to one city |
| `campus-map.json` | 191 KB | 2,144 | one city's geometry, projected from one origin |
| `compliance.json` | 122 KB | 8 modules | one university's segregated-fee employment rules and one student government's grant conditions |
| `skills-guide.json` | 58 KB | 47 | screenshots of one organisation's design tool |
| `legal.json` | 53 KB | 41 | a privacy notice, terms and accessibility statement for one jurisdiction |
| `phishing.json` | 49 KB | 3 modules | every lure names the previous organisation's own domains |
| `changelog.json` | 30 KB | 12 | this site's release history, not yours |
| `link-registry.json` | 17 KB | 75 | the outbound-address allowlist |
| `initiatives.json` | 10 KB | 6 | one organisation's programmes |
| `help.json`, `links.json`, `contacts.json`, `jobaids.json`, `workshops.json`, `training.json`, `report.json`, `ai-policy.json`, `spill-ai-policy.json` | 49 KB | 89 | |

**Kept whole** — no organisation in them:

| File | Size | Why |
|---|---|---|
| `competencies.json` | 110 KB | generic peer-support competency content; **7** organisation references in the whole file. Read it before you keep it, but it is the one substantial piece of content that travels. |
| `design-system.json` | 26 KB | token documentation |
| `search-vocabulary.json` | 16 KB | 58 tags, **zero** organisation references |
| `shoutouts.json` | 234 B | already an empty shell |

**Four modules are removed from the registry, not emptied.** `compliance`, `skills-guide`,
`competencies` and `phishing` are gated tracks, and the build refuses a gated module with no
items — *"a guard derived from an empty list is an allow"*. Their data files stay in
`repo/modules/` with the shape intact. Fill one, then add its registry row back **and** its id
to both gated lists.

---

## 4. What is left, and where

The 1,342 remaining hand-edit references, largest first:

| File | Hits | What they are | What to do |
|---|---|---|---|
| `repo/assets/js/app.js` | 369 | the demo roster — roughly 90 fictional `@wisc.edu` accounts — plus 11 landmark names and the SPILL block | Replace the demo roster with your own fictional accounts on your own domain. It is one block. |
| `gates/portready-declared.json` | 73 addresses | **Moved out of the gate's source on 16 September 2026.** The gate itself now carries none: 50 fictional demo accounts, 4 role addresses, 5 placeholders, 5 published staff contacts and 9 training addresses, each with the reason it earns its place. | **Swap this one file.** The gate's logic does not change. A missing or unreadable file declares *nothing* and every address in the repo fires — the safe direction for a check whose job is catching real personal data. |
| `ops/resource-addresses.json` | 79 | fixture addresses for the resource checks | Regenerate from your own resource list. |
| `ops/suite_safety.mjs` | 70 | asserts the previous organisation's closed unit set and role vocabulary | Re-datafile. |
| `ops/suite_areaimport.mjs` | 36 | roster-upload fixtures naming the old units | Re-datafile. |
| `ops/suite_taxonomy.mjs` | 33 | the event-type and unit taxonomy fixtures | Re-datafile. |
| `repo/assets/css/intranet.css` | 37 | the SPILL component block and the landmark watermark rules | See `HARDCODED.md` section 8. |
| `repo/scripts/import_resources.py` | 25 | the resource importer's source-format assumptions | Rewrite when you import your own list. |
| `netlify/lib/store.mjs` | 21 | the SPILL role set and its alias map | See `HARDCODED.md` section 8. |
| `QUEUE.md`, `docs/*.md` | ~120 | the previous organisation's working records and port plans | Delete or archive. They are history, and history that is not yours is noise. |

**The realistic day-one failure set is seven check modules**: `suite_safety`,
`suite_areaimport`, `suite_taxonomy`, `suite_psg`, `p22_levelparity`, and `drift`/`cal_drift`.
`portready` came off that list on 16 September 2026 when its allowlist moved to
`gates/portready-declared.json` — it is now one file to swap rather than 91 edits in a gate. Of 93 check modules, 66 mention the previous organisation, but the other
58 do so in fixtures or comments and pass regardless.

---

## 5. Assets

44 image files are removed by `fork.mjs` and every one is still referenced by name.
`repo/assets/ASSETS-OWED.md` is written into the fork listing all of them.

| Where | Count | What |
|---|---|---|
| `repo/assets/img/` top level | 17 | 13 landmark line drawings, 4 organisation marks |
| `repo/assets/img/photos/` | 23 | event photography of real people, 1.7 MB |
| `repo/assets/email/` | 4 | animated banners, 1.5 MB |

Kept: `repo/assets/img/skills/` (41 files, tool screenshots, mostly generic) and
`repo/assets/fonts/` (8 files — the files are generic, the typeface choice is a brand
decision).

Find what references a missing file: `grep -rn "<filename>" repo/`

---

## 6. What the fork does not carry at all

`docs/sources/`, `docs/audit/`, `docs/history/`, `docs/directorates/`,
`docs/signin-rebuild/`, `docs/competencies-2026/`, the root `*-PREVIEW*.html` files,
`seasonal-themes/`, `season-tools/`, `brand/`, `archive/`, and every `_`-prefixed working
folder.

These are one organisation's working material. A fork that inherits another organisation's
audit trail inherits its confusion, and `archive/INDEX.md`'s own rule applies twice over:
anything in there is history — readable for evidence, never citable as a rule.
