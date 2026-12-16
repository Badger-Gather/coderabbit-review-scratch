# Wave 0 — an independent review of the branch, 28 August 2026 (evening)

**Read this after `REPORT.md`.** The builder's report says nine fixes landed and every proof held. This
review checked that claim without the builder: twelve reviewers (one per commit, plus a nothing-outside-
the-wave sweep, a server↔Mock parity pass, and a CSP pass) read every diff at HEAD `2333fd1` against the
acceptance text each item was given, tried to break each fix, and judged each proof. Every finding then
went to three separate skeptics — one asked whether it is literally true of the code, one whether it
matters and at what severity, one whether it can be shown — each told to refute it by default. **A
finding is in §2–§4 only if at least two of its three skeptics could not refute it.** Everything
refuted is in §5, with the reason, so you can see what was checked and dismissed. Read-only throughout:
nothing in the worktree or the package was changed; `git status` in the worktree is still only the
untracked audit folder and the `node_modules` link.

Coverage, honestly: 12 reviews, 60 findings raised, ~280 skeptic verdicts. The account's session limit
stopped the first pass mid-verification; a second pass finished all but four CSP-pass findings (each of
which the W0-8 reviewer had also raised and had confirmed) and the closing "what did nobody check"
critic, which never ran. §6 lists exactly what is unverified.

---

## 1 · The verdict

**Every commit does what its message says for the defect it names, and nothing outside the wave moved.
Five of the nine fall short of their full acceptance, and two of those shortfalls are new regressions.**

| # | id | commit | meets its acceptance? | what stands against it |
|---|---|---|---|---|
| W0-1 | SPILL-1 | `6d2830b` | **yes** | one pre-existing P2 the working desk now exposes; two notes |
| W0-2 | SEC-007 | `2c0fd71` | **yes** | two P2s: the renderer's list is wider than the server's; the new check reads `ok` if it crashes |
| W0-3 | SEC-001 | `880e930` | **no** | **P1 regression** — a requirement titled "Prototype" or "Constructor" is created and then can never be edited or removed; one clause substituted and not declared; the sixteen left-alone sites are listed nowhere |
| W0-4 | AUTH-001 | `10ae873` | **no** | **P1** — a director can still plant a password on another director through the roster import; three record gaps |
| W0-5 | AUTH-002 | `dfef27c` | **yes** | one wording note: the browser forgets a remembered device on a refusal even though the server keeps it |
| W0-6 | DATA-001 | `35738b5` | **no** | **P1** — the three legacy `[object Object]` rows still cannot be re-styled without a Reset; the proof is weaker than reported |
| W0-7 | DATA-005 | `7e0a7a8` | **no** | **two P1s** — the "Save one person" download still writes formula cells, and **re-uploading an export now stores a literal apostrophe in member text** (a new regression); the Mock half is not done; no repro or mutation log |
| W0-8 | SEC-008 | `4642242` | **yes** | report-only, valid, no enforcing header anywhere; two P2s about what the policy allows and what the walk could see |
| W0-9 | AUTH-003 | `2333fd1` | **yes** | one note about how parity reads the Mock |
| sweep | — | — | **yes** | every hunk attributed to an item; the four moved matrix rows are the four the report names; status clean |

**What this means for the push.** Pushing the branch as a preview is free and safe. Publishing it to
`main` as it stands would ship two new regressions — a roster export that corrupts free-text fields on
re-import, and a training requirement that can be made undeletable — alongside three gaps the wave was
meant to close and did not (the import path to a director's password, the "Save one person" export, the
three stored style rows). All five are small: one guard, one prefix line plus one strip rule, one line
in `setStyle`, three names added to a `taken` set. **Recommendation: push the preview, run a short Wave
0.1 for §2 (and the code items in §3), then publish.** Your call — the branch is still a clear
improvement over `983b927` on every item.

---

## 2 · Fix before publishing — P1, each confirmed by all three skeptics unless noted

### P1-1 · W0-4 — the roster import is a second door to a director's password
`netlify/actions/people.mjs:804` — `if (password && was && was.tier === "super" && !bySuper)` is the
import's only target-tier guard, unchanged from `983b927`. A director-tier session that imports a roster
row `Email,Starting password` for another **director** plants a `starter` credential: line 1006 deletes
the target's `starter` and `reset` rows, line 1008 inserts the new starter. Three skeptics each drove it
independently in memory (PGlite, every migration applied, no server): import reply `{ok:true,
imported:1}`; `verifyPassword(B, planted)` → `{ok:true, how:'starter'}`; after a super had reset C, A's
import left C with `[starter]` only — the super's code dead, the planted one live. Narrower than the
original defect (an own password still shadows a planted starter), but the suite's own `makeAccount`
creates directors in exactly that starter-only shape. The Mock mirrors the same super-only guard at
`repo/assets/js/app.js:8912-8916`.
**Fix:** extend the guard to `was.tier !== "member" && !bySuper` on both halves, report the ignored rows
in the import's `problems` list, add a suite case where a director imports a starting password for a
director and it does not land.

### P1-2 · W0-7 — the "Save one person" download still writes formula cells
`repo/assets/js/app.js:29176-29179` — `function csvCell(v) { … return /[",\n\r]/.test(t) ? '"' + … : t; }`
has no prefix line; `apPersonCsv` (`:29867-29871`) quotes through it and `:29903-29907` downloads it as
`person-<username>.csv` from the admin People pane. It sits outside the `BUILD:DEMO-ONLY` sentinels, so
it ships. Lifted and run: `apPersonCsv({funFact:'=HYPERLINK("http://evil","click")'})` emits the formula
quoted, not prefixed. The register named seven exports; this is an eighth it did not name.
**Fix:** give that `csvCell` the same two-line rule as `rosterCSV`'s `cell` (or route `apPersonCsv`
through it), and widen `ops/p16_csvformula.mjs`'s anchor so it lifts every quoter that builds a download.

### P1-3 · W0-7 — re-uploading an export now stores a literal apostrophe in member text *(new regression)*
No importer strips the apostrophe the exports now add. `netlify/lib/fields.mjs:294` `default: return {
value: raw, tidied: "" }`; `people.mjs:686` trims only; the sole repair in the tree is the notice-wording
importer at `content.mjs:854`. Driven at HEAD, `csvCell → parseCsv → readCell`: `"@katiebell"` → file
`'@katiebell` → stored `'@katiebell`; `"=1+2"` → `'=1+2`; `"- none -"` → `'- none -` (only `phone`
renormalises). The documented round trips both hit it: download-the-roster-and-upload-it-again (the
`p13` suite's own name — but `p13` builds its file with the pristine quoter, so it never sees the
apostrophe), and the start-of-year workbook, whose `inlineStr` cells (`app.js:31332`) were never
formula-capable, now show the apostrophe, and hand it back through `soyChooseFile → toCsv → importers`
(`app.js:30421-30443`). An Instagram handle is the everyday case.
**Fix:** in the shared reader (`csv.mjs` cell reading, `fields.mjs readCell`, `people.mjs:686`) strip
exactly one leading `'` when the next character is `= + - @ tab CR`; add a `p13` case that exports a
`funFact` of `=1+2`, re-uploads, and asserts `=1+2`; declare the residual (a value that genuinely begins
with an apostrophe before a formula character loses it).

### P1-4 · W0-6 — the three legacy `[object Object]` rows still cannot be re-styled *(2 of 3 skeptics held P1; the third said note — "Reset works")*
`repo/assets/js/editor.js:48` is `"use strict"`; `:1077` is `var m = state.data.styles[key] || {};
m[prop] = v;`. The legacy string is served raw (`content.mjs:2381 styles: base.styles || {}`) and copied
through by `normalizeData` (`editor.js:195`), so the super's next colour, size, alignment or width click
on one of those three elements throws `TypeError: Cannot create property 'color' on string '[object
Object]'` — silently: `markDirty` never runs, nothing saves, the inline style shows until the next
render and then reverts. The commit's own described symptom, at exactly the rows it names, until
someone knows to Reset the element first (`merge.mjs` deletes the row on `{value:null, base:digest(…)}`).
**Fix:** in `setStyle` read `var cur = state.data.styles[key]; var m = (cur && typeof cur === "object" &&
!Array.isArray(cur)) ? cur : {};` — or drop a non-object style on read in `readOverrides` and the Mock —
and add a suite case that seeds a `"[object Object]"` row and saves a style over it.

### P1-5 · W0-3 — a requirement titled "Prototype" or "Constructor" is created, then can never be edited or removed *(new regression)*
`netlify/actions/training.mjs:1045` `const id = slugId(title, taken)` — no `isSafeKey` on the minted id.
`slugId("Prototype")` → `"prototype"`, `isSafeKey("prototype")` → `false` (run in memory). The row is
pushed to `training_custom` with `assign {everyone:true}`; from then on `adminSaveTrainingPlan` (`:818`),
`adminAssignTraining` (`:846`), `adminImportTrainingPlan` (`:1119`) and `adminDeleteRequirement`
(`:1155`) all refuse that id with "“prototype” is not a name this site can store", so it sits on every
member's list and no director can move, hide, reassign or delete it. On `983b927`, `prototype` was an
ordinary key. The Mock does the same for "Prototype" (`app.js:7882` bumps `constructor` by accident,
mints `prototype`). The commit message's promise — "the names the site really uses are untouched" — is
broken by a name the site itself mints.
**Fix:** seed `taken` with the three refused names before `slugId` (both halves) so the slug becomes
`prototype-2`, and add the case.

---

## 3 · Fix in the same pass — P2

- **W0-1 · the desk's only gate is a field any director can set on their own record.**
  `content.mjs:308` gates on `spillRoleOf(me.profile) === "Response Coordinator"`; `profile.spillRole`
  is written by `adminSavePerson` (`people.mjs:1079-1121`, tier admin, no self-edit check) and the roster
  import for any username the caller names — the field carries `tone: "core"` but not `core: true`, so
  line 1095's `if (f.core …) continue` does not skip it. Two requests from the UI and a director who is
  not the coordinator is on the desk, against the 24 August ruling. Pre-existing; unreachable while the
  desk threw, reachable now it works. *Fix:* skip `tone === "core"` fields unless the caller is a super
  (both halves), or give `spillRole` a super-only setter like `adminSetPersonArea`.
- **W0-2 · the renderer admits `//host` and `/\host`.** `app.js:17009` `if (v.charAt(0) === "#" ||
  v.charAt(0) === "/") return v;` while the `safeHref` it says it copies (`sanitize.mjs:67`) allows only
  `#/` and `#`. Only pre-fix rows and snapshot restores reach it, and it is navigation, not script (one
  skeptic called it cosmetic). `p14`'s `["/help", false]` case asserts a root-relative value is "still a
  link" although the store now refuses to save one. *Fix:* match `safeHref`; flip the p14 case.
- **W0-2 · `ops/p14_cardhref.mjs` reads as a pass if it crashes.** It prints its tally only on its last
  line and installs no crash handler; `ops/check.mjs:220` judges `t ? t.fail === 0 : !/FAIL/.test(out)`
  and never reads `r.ok`. Shown: delete the `icon` stub, exit 1, no `FAIL`, no tally — and the check line
  says `ok`. The same class as the dead `p2_registry` the builder's own §3 names, added to the branch in
  the same wave. *Fix:* an `uncaughtException` handler that prints a `FAIL` line and a tally, or make
  `check.mjs` treat a non-zero exit as not clean for every source check (which also fixes RIG-DEAD-2).
- **W0-3 · the sixteen left-alone key sites are listed nowhere.** `REPORT.md:35` says they are "listed
  in the commit's reasoning"; the body of `880e930` is sixteen lines of prose with no list, and no log,
  note or comment carries one. A reviewer re-derived them and they hold (`people.mjs:1063` SHEET_IDS
  allow-list; `content.mjs:1226` a two-key allow-list; `:1777` a regex; `:2308` keyed by an AREA_IDS-
  validated area; `:183/:188` after the leaf-key allow-list at `:843`; `events.mjs:332/486/607` and
  `content.mjs:2635` keyed by matched columns; `:1619` boolean; `progress.mjs:70` always `module:item`;
  `api.mjs:369` `hasOwnProperty` on ROUTES). *Fix:* put that list in the report.
- **W0-4 · three record gaps.** The report never says the Mock has no clock-based expiry (the commit
  body says it does); "two mutations, each failing only its own names" has no log and names nothing
  (every other mutated item names its cases); `auth.mjs:117` and `012/migration.sql:18` both say `p15` is
  what fails if the constant and the `INTERVAL` disagree, and `p15` reads neither. *Fix:* one sentence,
  two saved mutation runs, and either make `p15` read the migration or reword both comments.
- **W0-6 · the proof is weaker than reported.** `logs/w0-6-mutation-1526.txt` is byte-identical to
  `w0-6-repro-1520.txt` (md5 `2afe9da2…`), so whatever was mutated was equivalent to reverting the fix,
  and the row is the only one with no "Mutation —" sentence; the link/icon "still stored as text" cases
  send strings, so the wrong fix they say they guard against passes them. *Fix:* mutate one clause
  (drop `group === "styles"`, or measure the ceiling on `String()`), and send a number under `icons`
  and assert `typeof === "string"`.
- **W0-7 · the Mock half is not done and the proof is thin.** Four demo exports still write formulas —
  `adminNoticeCsv`/`adminNoticeDocCsv` via `csvCellM` (`app.js:5063`), `adminResourcesCsv` via its own
  `csvCell` (`:6925`), `adminEditsCsv` via `editCsv` (`:1287`, which also still lacks `\r`); `p16` lifts
  only the `var cell = function (v) {` anchor and so counts 2 of the 7 quoter bodies in `app.js`, while
  the report says "every quoter in the tree". Demo-only (excised from the published bundle), but the
  acceptance's Mock half and the report's claim are not met. There is no pristine repro log and no
  mutation log for this item; the "seven" reddened cases re-run as six. *Fix:* the prefix line in the
  three quoters, a `p16` anchor that lifts every `replace(/"/g, '""')` body, and the two logs.
- **W0-8 · `img-src` names bare hosts the site's own picture rule treats as families.**
  `netlify.toml:107` lists `https://badgersupports.org https://supportbadgers.org`; CSP matches those
  exact hosts only, but `imageHostOk` (`store.mjs:286`, mirrored `app.js:2163`) accepts any subdomain —
  and `www.badgersupports.org` is the form the public site uses (37 references in `repo/` to 2 bare). A
  picture a director pastes from there is accepted and stored today and blocked the day the header is
  renamed; no walk could show it because no seed stores one. *Fix:* add `https://*.badgersupports.org
  https://*.supportbadgers.org` beside the bare hosts (a wildcard does not match the bare host, so keep
  both) and change the comment's "exactly".
- **W0-8 · the built bundle's "0 violations" could not have moved.** The 16:30 run reported `rig: 0`
  with `www.instagram.com` still missing from `connect-src`, and 0 again after it was added: the rig's
  seeded database has no Instagram handle and no Drive or announcement pictures, so those loads never
  fire there — only the folded preview exercised them. The headline number is insensitive to exactly the
  directives the walk is credited with finding. *Fix:* seed the rig with a handle and one `lh3` picture
  before the walk, or have `csp-walk.mjs` assert it observed a request to each third-party origin; say in
  the report that content-dependent sources were measured on the preview only.

---

## 4 · Notes — worth a sentence, not a fix before publishing

- W0-1: the regression guard's only negative principal is a plain member (a director is not asserted);
  the `ReferenceError` the report quotes lives in the audit's `logs/dev-0836.txt`, not in the wave logs.
- W0-3: `isSafeKey` refuses three names, so `plan["hasOwnProperty"] || {}` (`training.mjs:823`, `:852`)
  still hands back a shared builtin on a warm instance and hangs `.add` on it — transient, nothing
  observable, since every reply re-reads the plan from the database. The `bareMap` helper written for
  the "Object.create(null) or Map" clause has zero callers; both merges still `Object.assign({}, …)` with
  an `isSafeKey` skip inside — the goal is met, the substitution is undeclared. The Mock's
  `mockMergeNoticeDoc` (`app.js:4997`) did not get the guard its server twin got (`merge.mjs:299`);
  inert. `adminSaveOverrides`' `images` loop is outside the five checked buckets; it writes
  `ovimg:<key>` rows by string concatenation, harmless.
- W0-4: a director resetting **their own** password is told it is "another director's" (`people.mjs:524`).
- W0-5: "the remembered device survives a refusal" is true of the server row only — `app.js:10336`
  clears the token on any failed `resume`, so a member refused abroad comes home to a browser that has
  forgotten them while the server keeps a live 30-day token no browser holds. The suite proves only the
  `body.geo` fallback branch of the gate. Reword the row, or carry a `geo` flag on the refusal and keep
  the token when it is set.
- W0-7: a leading line feed is quoted but not apostrophe-prefixed; the pipe character is not covered.
  The register asked for `= + - @ tab`; the skeptics split on whether OWASP's current page also lists
  LF — check the page before the enforcing step of nothing, this is a note.
- W0-8: no `report-to`/`report-uri`, so in production the header speaks only to each member's own
  devtools console and the "leave it a week and read the reports" step has no data source; the walk was
  signed in as a **super**, not a director; only Chromium was walked; `script-src-attr 'unsafe-inline'`
  stays, so the future enforcing header would stop `<script>` and `javascript:` but not `<img onerror>`;
  the W0-8 row omits the policy text and the preview's 21 named lines.
- W0-9: `gates/parity.mjs` proves the Mock's super refusal by text presence only — a miswritten inline
  check would still read as super. The W0-9 mutation is claimed with no log; it is true when re-run.
- Sweep: the edit-log CSV now quotes a lone-CR cell — declared in the commit, not in the report. The
  `QUEUE.md` DBGIT-2 line reads `Built: wave0-20260828 — …` with no commit hash: the prompt asked for
  `Built: wave0-20260828 <commit>`, and the builder wrote the line inside the commit it names, so could
  not know the hash and could not amend. Add it in Wave 0.1.
- The Mock has no reset-code expiry (by design — no clock); the report should say so (see §3 W0-4).

---

## 5 · Checked and dismissed

Each of these was raised by a reviewer and refuted by at least two of three skeptics.

- W0-2 — an upper-case scheme is refused at save and an old one renders without `noopener`: pre-existing,
  unreachable.
- W0-2 — the server now refuses `http://`, `mailto:`, `tel:`, `/path`, `//host` cards it used to accept
  by raw request: true, and it is the rule the acceptance asked for (`https://` or `#`).
- W0-2 — a super's site rollback rewrites `area_content` without the address rule: the rollback restores a
  whole snapshot, and the render-time check now covers a stored bad value.
- W0-3 — Mock-only handlers read `Object.prototype` through a body username: crosses no trust boundary,
  persists nowhere, pre-dates the wave.
- W0-3 / W0-4 — "the item's own check logs ended red": the only red line was the stale-map gate, which is
  expected before the map is regenerated; a skeptic rebuilt the map at `880e930` in a scratch clone and
  proved the committed `MAP.md` correct.
- W0-5 — the Mock's `resume` gate cannot be reached from the demo: the client sends no geo on `resume`
  by design (edge geo only), declared in `REPORT.md` §2.
- W0-6 — "plan deviations undeclared": `REPORT.md:28` declares that W0-6 needed no Mock change.
- X-parity — a "sixth body-keyed loop" in `adminSaveOverrides`: it is a string-concatenated `kvSet`
  key, not an object index; no consequence.
- X-parity — the Mock applies no size ceiling to links/icons/styles: pre-existing, demo-only, unchanged
  by the wave.
- X-sweep — `safekey`'s refusal sentence is a bare literal on the server: the copy sheet never harvests
  `netlify/`; this is the lib convention.

---

## 6 · What was not verified

- The CSP pass's four findings never reached their skeptics. Three are the same defects the W0-8
  reviewer raised and had confirmed (§3: `img-src` subdomains, the insensitive rig count; §4: no
  `report-to`); the fourth (`script-src-attr 'unsafe-inline'`) W0-8 also raised, as a note.
- Two X-parity findings have no verdict: the Mock's `mergeNoticeDoc` twin (confirmed at note through
  W0-3's copy of it) and "the Mock's training-plan import writes to `s.trainingPlan`, which nothing
  seeds" — a source-read hypothesis, unverified.
- The completeness critic — "what did nobody check?" — did not run. No reviewer drove a browser; every
  render claim here is from lifting the function out of `app.js` and running it in node.

---

## 7 · Two things about the launcher, for the next wave

- **The prompt is not in the worktree.** `start-wave0.sh` copies the audit folder with `--exclude
  'wave0/'`, so `docs/audit/2026-08-28/wave0/WAVE0-PROMPT.md` never exists in the tree — yet the resume
  command tells the session to "re-read WAVE0-PROMPT.md", and the prompt itself says to re-read it after
  a compaction. Copy the prompt into the worktree's `wave0/` (and exclude it from the sync back).
- **The check runner reads a crash as `ok`** (`ops/check.mjs:220`): the builder found `p2_registry`
  dead this way and then added `p14` in the same shape. Fixing the runner once (non-zero exit → not
  clean) closes the class.

---

## 8 · What you do

1. Read §2. Five fixes, each a few lines; the two marked *new regression* are the ones that argue
   against publishing the branch as it stands.
2. Push the branch as a free preview now — nothing here makes the preview unsafe.
3. Decide: a short Wave 0.1 on this branch for §2 and the code items of §3 (recommended), or publish
   and carry §2 as the first items of Wave 1.
4. Whichever you choose, add the DBGIT-2 commit hash to `QUEUE.md:2530` and the two launcher fixes in §7
   before the next unattended run.

```bash
cd "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
git log --oneline 983b927..wave0-20260828      # the nine commits
git push origin wave0-20260828                 # free preview, nothing published
# after Wave 0.1, or if you accept §2 as Wave 1 work:
git merge --ff-only wave0-20260828
git push origin HEAD:main                      # the paid publish
```
