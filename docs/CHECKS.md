# CHECKS

The registered checks are one list, `gates/registry.mjs` — `MAP.md` prints the count. Two runners read it, and so do
`gates/honest.mjs` (which imports it) and `gates/cal_honest.mjs` (which edits it as text) — corrected
16 September 2026, the line said nothing else did.

```bash
npm run check          # tier 1 — the gates that run on every change, plus the suites
node ops/check.mjs --only=volunteer                    # while fixing: only the steps whose name holds the word
node ops/check.mjs --only=render --routes='#/events'   # the page walk on the named addresses only
node ops/audit.mjs     # tier 2 — everything else, one pass, grouped by dimension
node ops/audit.mjs --list                # what is registered and what would run
node ops/audit.mjs --dimension=content   # one dimension
node ops/audit.mjs --id=parity           # one check
npm run scheduled      # the scheduled verification run: tier 1, tier 2, the browser set and the lockout proof (the rhythm, below)
SITE=https://<the site> npm run check -- --live   # the same suites, against a deployed site
```

**`--live` writes.** These suites bootstrap the director account with `replace: true`, import rosters, roll resource versions back and restore whole backups, so it refuses to start unless `SITE` names the target, prints that target before the first suite runs, and every one of the twenty-three suites refuses a second time, at run time, naming the irreversible thing it would have done, unless `I_KNOW_THIS_IS_LIVE=1`.

**To add a check: write the file and add one row to `gates/registry.mjs`.** Nothing else. No second
runner, no new command, no new document.

## While fixing, and once before the save

Measured 20 October 2026: a full `npm run check` took **815 seconds**. The page walk (`render`: 107 addresses at
four widths, a fixed pause on each) was 419 of them and the 28 suites 309, and each suite's rig rebuilt the same
`public/` before it started. A session that ran all of it after every fix spent most of its time re-proving screens
it had not touched.

- **While fixing, run what the change touches.** `--only=` keeps the steps whose label or file holds one of its
  words; `--routes=` walks only the addresses named. The publishing build always runs. A narrowed run closes with
  **PARTIAL RUN** and never with "worth a deploy".
- **Once, before the save: `npm run check` with nothing after it.** That run, and only that run, is the evidence
  for a save or a publish.
- **The rigs no longer rebuild.** Once the runner's own build has passed its leak audit, each suite's server starts
  with `ops/dev.mjs --no-build`: one build a run instead of one per suite. The suites fell from 309 seconds to 186
  and the whole run from 815 to 688 (measured the same day).
- **The suites run four at once** (`--lanes=1` for the old way). Each lane has its own port, `PORT` to `PORT+3`, and
  its own server on its own fresh database: lanes may share a machine, never a mutable root. A suite whose source
  writes a file runs alone, first, decided by reading the source each run rather than by a list, so a new suite that
  writes is held back without anybody remembering to. Results print in the suites' fixed order whichever lane
  finished first. One lane for `--live` and for a run whose build failed; a port already in use is left out and the
  run says so. Measured 20 October 2026: the full run took 349 seconds against 539 at one lane, every suite's tally
  equal (27 suites, 5,448 assertions). Calibrated in a scratch copy the same day: one assertion turned false
  failed that suite alone, under its own label; every lane given one port crashed four suites and turned the run red.
- **The page walk waits for the screen, not the clock.** `render` paused a fixed time at every address. It now waits
  for the page to say it is drawn (`view-ready` set on the body again after the address changes) and then for 120 ms in
  which nothing on the page changes, capped at the old pause, so a slow screen is read no earlier than before. Three
  runs of each on 20 October 2026: 452, 420 and 418 seconds before; 238, 224 and 203 after, all six with no findings.
  About 385 of its 433 waits end on the signal; the rest reach the cap, and its `[settle]` line names those addresses.
  Its calibration held 8 of 8. **The walk's own counts move between runs, before and after alike** — 5,002 to 5,004
  primary controls and 11,863 to 12,139 copy keys over three runs of the old gate — so a count a handful apart is
  neither half regressing.
- **`placeholders` asks each function only about its own scope** (20 October 2026). It had been reporting 35 false
  findings: an unnamed function's own parameter was read as the module's function of the same name, and a message with
  escaped quotes read as the two halves disagreeing. Its calibration held 7 of 7 after the change.
- **H8, the ceiling on fixed pauses in the gates, is red, and it was red before that day's work.** The count was 152 at
  `ffcc7f7` against a ceiling of 144 (`gates/measured.json`); the readiness wait took four out, leaving 148. The
  ceiling is a ratchet: lowered to the count, never raised to make the check pass.
- **A new assertion goes in the feature's existing suite.** Grep for the behaviour first: an assertion that exists
  elsewhere is a second copy of one fact. Prefer one end-to-end assertion of what a member sees over several that
  each re-prove a step of it. **A new suite file names, in the same commit, the suite it retires or merges** — the
  suites grew from 19 on 16 September 2026 to 28 without one.

---

## The scheduled verification rhythm

Added 13 November 2026 (proposal C-40 of the 12 November 2026 audit, which also absorbed C-19). Tier 1 is
the merge gate and runs on every change. Tier 2 and the browser set were, until this, things a person had
to remember to start — the audit's finding was not that they were slow but that they ran only when
remembered, and a check that runs only when remembered is evidence about memory, not about the site. They
now run on a rhythm, in one command:

```bash
npm run scheduled              # tier 1, tier 2, the browser set, and the lockout proof, in that order
node ops/scheduled.mjs --list  # the stages, named, running nothing
```

- **When:** after every merge pass, before the publish that follows it; and weekly whether or not anything
  merged. `node ops/scheduled.mjs --print-plist` prints a launchd entry for the weekly run (Saturday 09:00
  local); installing it is the owner's one step, and until it is installed the weekly run is a command a
  person runs, not a timer.
- **The lockout proof opens and closes the run.** `ops/p1_lockout.mjs` (restored under the same proposal;
  archived 20 October 2026, the copy stays in `archive/tests-20261020/`) trips the five-failure lock against
  a seeded local rig, and the run proves the lock let go on its own against the same rig at the end, waiting
  out the fifteen minutes if the other stages finished early. It is a stage here and not a tier-1 suite
  because a suite cannot wait fifteen minutes, and a copy shrunk to fit one would stop proving the window.
- **A stage's failure stops nothing.** Each stage is reported under its own name with its duration; a stage
  that could not run says DID NOT RUN; the run's verdict names every failure. Every stage's full output is
  one log in `ops/scheduled-runs/` on the machine that ran it.
- **The coverage ratchet fails now.** The same ruling re-cut its baseline (the ruling is recorded in
  `gates/coverage-baseline.json`) to the 638 uncovered strings merge pass 2 was published at on
  12 November 2026 — the publish was the owner's recorded call, made with the breach in front of him, and the
  re-cut records that call rather than silently resetting the number; the strings were not paid down, and the
  unit is strings, not actions. From 13 November 2026 a breach fails tier 1 instead of warning, and the
  baseline records the strings themselves, so an addition is named even when the count stands level (a swap
  is an addition). From here the count may only ever fall.
- **A full run prints its duration beside the previous full run's** (`ops/runlog.mjs`), per shape of run —
  plain and `--browser` are recorded separately — so the gate's growth is a number, not an impression. A
  narrowed run neither reads nor writes it.

---

## The three rules that decide whether green means anything

- **A check's result is its stdout, never its exit code.** Every check prints findings and exits 0,
  so an empty stdout means *did not finish*, never *found nothing*. `ops/check.mjs` enforces this:
  a step whose output does not match a findings line is reported as a hard failure under its own
  name. **This is the rule that caught the rot described at the bottom of this file.**
  **It was not true of every loop until 16 September 2026.** The gates, the suites, `suite_search`
  and the document checks each demanded positive evidence; the source checks — the largest
  group in tier 1 — computed `clean` from `!threw && r.ok && !/FAIL/`, so a check that exited 0 and
  printed nothing was reported green with a blank detail. Closed that day by adding a `silent` test
  to that loop. None of them was silent when it was fixed, so it caught nothing on the day
  and turned nothing red — it is a hole that was open, not a set of failures that were hidden.
- **Name the change that would make a check fail before you write the check**, and confirm that
  change is a defect and not a decision. If the only way to break it is a legitimate choice, the
  check forbids a permitted state.
- **No mirror assertions.** An expected value computed by the code under test passes whatever that
  code does. Build the expectation from the contract, by hand, somewhere else.

## What the dimensions are, and why each exists

| Dimension | Protects | Checks |
|---|---|---|
| **contract** | the client and the server agreeing about an action, its shape, its tier and its address — the defect class this build has paid for most often | `parity` `drift` `route_manifest` `integrity` `suite_taxonomy` |
| **content** | a rendered string with no copy key, a placeholder in one half only, a second weaker editor, a duplicate key. Two elements sharing a key share content, silently | `coverage` `placeholders` `inplace` `editable` `rules` `quiz` |
| **safety** | a real address, a credential or a non-fictional demo account reaching `repo/`. It goes public and it is not recoverable once pushed | `portready` `security` |
| **layout** | that a page actually paints, stays quiet in the console, and draws its primary control visibly, **at every width in `gates/routes.json`** — 3 September 2026: it walked one width and the two layouts a member is most likely to be holding were rendered by nothing. A clean report once hid a transparent Sign In button on the live site. Since 10 September 2026 it also holds every transition duration to a token. **Corrected 5 October 2026 (AM11-2): `render` walks every width; `skeleton` walks 1280 alone** (`gates/skeleton.mjs` opens one 1280×800 context), and it never fails the data it holds back, so a placeholder that cannot resolve, a failure with no Try Again, or a loading frame inside a game is outside it — the AM11-2 audit (`_xfer/overnight-20261004/am11-2/`, 390/768/1280, cold · warm · slow · empty · failure · retry) is the evidence for those | `render` `skeleton` `motion_tokens` |
| **behaviour** | drive it the way a person drives it, reload, and assert the result survived | `roundtrip` `editing` `p9_importtidy` |
| **a11y** | WCAG, and the judgement checks no automated tool covers | `ux3` |
| **honesty** | the checks that audit the checks — the calibrations, which break their gate on purpose and confirm it notices, `cal_crash`, which puts a crashing stand-in in place of every registered file and requires the runner to say so, plus `honest.mjs`, plus `norevert` | **28 rows, 26 of them calibrations** — measured 16 September 2026, and `node gates/honest.mjs` prints the corpus line that re-measures it. *This cell said "eighteen calibrations … 21 rows" and then "27 rows, 25 calibrations", both of them stale within days; the figure is dated now because it moves every time somebody calibrates a gate.* |

**A check with no calibration is a check nobody has tested.** `gates/honest.mjs` counts them on every
run and names them (H3d), so the list is measured rather than written down here. `editing`, `ux3` and
`p9_importtidy` have been the uncalibrated ones since 18 August 2026 and `suite_taxonomy` joined
them on 3 September, registered with `calibration: null`. **Those four** are green by assumption,
and that is stated here rather than left to be discovered. `p21_motion` was the fifth from
12 September and got `gates/cal_p21_motion.mjs` on 16 September 2026, which is why this paragraph
says four and not five. Do not count them from this paragraph — `node gates/honest.mjs` names them
(H3d) and is the measurement:

```
P2 [H3d] the uncalibrated share of the audit pass is measured, not assumed
   found: 4 of 45 tier-2 checks declare no calibration: editing p9_importtidy suite_taxonomy ux3
```

**And a calibration nobody can finish is the same thing one layer down.** On 3 September 2026 a single
`node ops/audit.mjs` killed four calibrations at the source timeout and left four tracked files
carrying deliberate breaks — including a member-facing section of `repo/modules/compliance.json`. Every
calibration that patches a source file now writes a `<file>.calbak` beside it before the break and drops
it after the restore, `--repair` puts them back, `ops/audit.mjs` runs `--repair` for any check it kills
and says what came back, and **both runners refuse to start while a marker is on disk** — a number taken
over one is a number about a tree nobody meant to measure. The mechanism is `gates/_calbak.mjs`.

## Tier 1 — would a member notice something broken?

The gates below, plus the publishing build, plus the backend suites. Set on 2026-08-14 as "the
minimum necessary to get the site working as it is expected for the user experience"; `security` was
added on 2026-08-22 on Nicholas's own instruction and nothing has been taken out. `MAP.md` prints the
counts — this list is the names.

`parity` · `portready` · `coverage` · `placeholders` · `drift` · `inplace` · `render` · `security` ·
`route_manifest` · `p22_levelparity`

The names are the thing that goes stale here, so derive them rather than reading them:

```bash
node --input-type=module -e 'const {CHECKS}=await import("./gates/registry.mjs"); \
  console.log(CHECKS.filter(r=>r.tier===1).map(r=>r.id).join(" "))'
```

**Seven registered checks are missing from the table above**, found 16 September 2026 by diffing
`gates/registry.mjs` against this file: `press`, `type_floor`, `glass`, `popup`, `prefs`,
`p21_motion` and `p22_levelparity`. Six are Apple-design-port stages added 12–14 September. The
registry is the list; this table is a description of it that has fallen behind, and `node
ops/audit.mjs --list` is the answer when the two disagree. `p22_levelparity` is also tier 1, and it
is on the tier-1 line above from 16 September 2026 — *until that edit the line named nine gates
while the registry carried ten rows at that tier, and the paragraph you are reading said so and
left it (CONT-8). Naming a discrepancy is not fixing it.*

**`route_manifest` joined tier 1 on 16 September 2026** (GATES-5B), and it is the ninth gate in the
line above. Two admin panes that render — `#/admin/resuse` and `#/admin/concernuse`, one of them
super-only — were missing from `gates/routes.json`, so NOTHING had ever opened either screen: not
`render` at tier 1, not `skeleton` or `type_floor`, which walk the whole manifest, and not
`editable`, `integrity`, `rules` or `ux3`, which take its admin addresses. Corrected by review
16 September 2026: this sentence named `glass`, `press`, `prefs` and `popup`, and those four read
`gates/routes.json` nowhere — they drive fixed addresses of their own. The count of seven was
right and four of the names were wrong, which is worse than either, because it tells the next
person adding a route that seven gates will open it. This gate reported it on every pass, at P1, in a runner where a P1
does not change the word at the front of the line. Its RM1 is a P0 in the same edit. It is a source
check of about a second — no browser, no database, no network.

Alongside them `ops/check.mjs` runs the real build, every row of its own `SOURCE_CHECKS` and `SUITES` arrays — the count is `awk '/^const SOURCE_CHECKS = \[/,/^\];/' ops/check.mjs | grep -c '^  \["'`, and the same for `SUITES`, which answered **17 and 19 on 16 September 2026** (a snapshot, per Observation 338: a document states the command, not the number) — against
fresh throwaway databases, and three document checks — the session-start reading budget, the
acceptance criteria, and whether `MAP.md` still describes this tree.

**`ops/suite_matrix.mjs` is the one of those suites worth naming here**, added 3 September 2026,
because of what it retires the excuse for. `parity` reads source: it proves an action's name, shape
and declared tier and cannot run a handler, which is how a `ReferenceError` in `spillDesk` shipped
green. `ops/p2_smoke.mjs` ran every handler as two callers — signed out, and one super admin — so
nothing had ever asked what a member, a director, or a director who owns a directorate gets from any
action. That grid is five principals by every route in the table, two assertions per cell: the verdict
matches the declared tier, and no reply is the generic "Something went wrong. Try again.". A third
applies to a signed-out caller below the tier: the refusal carries the sign-out flag the browser acts
on. p2_smoke was retired into it on 20 October 2026, with its fourteen round trips.

**`ops/suite_public.mjs`, 20 October 2026, is the only proof of the public website's door** (`netlify/actions/public.mjs`). It signs calls the way badgersupports.org's build does and sends them through the function's entry point, so the lock is tested where it stands, and it builds what may cross for an event, a weekly group and a resource from the file's own list, by hand. It was calibrated by hand that day against seventeen breaks, one at a time, in a scratch copy, and caught each; that calibration is not a registered gate, so `honest.mjs` does not count it.

**`ops/suite_quiet.mjs`, 20 October 2026, is the only proof that the timers let the database sleep** (`netlify/lib/quiet.mjs`). It counts the SQL statements each call runs through the function's entry point, with an in-memory note store and clock in place of Netlify Blobs: a call by the mail sender, the newsletter feeder or the volunteer backup that finds nothing is answered from a note with none, and every way a note is spoiled is driven, one by one. A change made in the site, a new deploy, the morning, and something queued coming due each spoil a note. It finds the routes that may answer that way by reading every action file, not from a list. It was calibrated by hand that day against thirteen breaks, one at a time, in a scratch copy, and caught each; that calibration is not a registered gate either. It cannot prove what Blobs costs, or that the live database does fall asleep: the database's own setting does that, and only the Netlify dashboard shows it.

**The publishing build keeps every script's source map off the CDN, 25 October 2026 (XSEC-2).** Its leak audit, `auditOutput()` in `ops/publish.mjs`, refuses at P0 a `.map` file, a `.src.js` file or a `sourceMappingURL` line anywhere in `public/`; the maps go to `release-maps/<version>/`, which git ignores and Netlify never serves. The build step then prints one more line, **a stack trace resolves through the private maps**: it finds a known string in the minified `app.js`, turns its position into a trace and requires `node ops/publish.mjs --resolve` to name the line of source that holds it. That line is part of the build step, not a new gate, and it runs only when the build did. `ops/cal_publish.mjs` gained four breaks — a map beside a script, a readable script, a directive in a script and one in a stylesheet — and a resolve of a made-up release; it held 24 of 24 that day in a copy outside the synced folder. *In the synced folder itself it reported clean output as dirty, because the Documents sync had left copies named "… 2" of the previous build inside `public/`; that is the folder, not the audit.*

**What tier 1 does not prove**, and must be named as unproven when it matters: accessibility beyond
contrast on primary controls · spacing rhythm · anything requiring real keyboard input · that a
write survives a reload · the published path as opposed to the folded preview · that a locked account opens again
after fifteen minutes — `ops/p1_lockout.mjs` was the only check of it, and it was archived on 20 October 2026
(`archive/tests-20261020/`). *Restored 13 November 2026 (C-40): the file is back at `ops/p1_lockout.mjs` and
runs as the first and last stages of the scheduled run (below), the home that spans its fifteen-minute
window. Tier 1 still does not prove it; the scheduled run does, on its rhythm.*

**And what none of it proves: the taxonomy production actually holds.** Every check here runs against
the categories the code ships as a DEFAULT, and a default only ever answers a store that has never been
written to. The live site's categories were made in the browser and took their ids from their labels,
and on 25 August 2026 that difference showed "No training is booked yet" on a page with five sessions
in the diary. `ops/suite_taxonomy.mjs` (tier 2) is the only thing that seeds a live-shaped taxonomy
through the real action and drives that path.

## The checks that refuse instead of reporting

**Four things in this build refuse instead of reporting, in three files.** Two of them are in
`.githooks/pre-commit`, which is the only place that refuses **a commit**; the third is
`.githooks/pre-push`, below; the fourth is the `.calbak` marker on the runners, below that. Install
both hooks once per clone:

```bash
git config core.hooksPath .githooks
```

- **`gates/norevert.mjs --staged`** — refuses a commit that takes a file back to an older version.
  Installed 15 August 2026, after a session committed a copy of `app.js` taken before another
  session's Home commit landed and the Home page silently went back a version.
- **`tools/precommit_check.py`** — refuses a commit carrying a real `@wisc.edu` address, a
  password column or a non-fictional demo account. Wired to the hook on 18 August 2026; before that
  it was maintained but never fired, so the previews at the repository root were behind no net.
  **No flag: the staged set is its default**, and `--all` is what walks the whole tree for a run by
  hand. *This line said `--staged` until 16 September 2026 (CONT-15b). That flag has never existed
  — the script reads argv for `--all` and nothing else — so it would have been accepted in silence
  and changed nothing, and a reader checking what the guard covers would have been checking the
  wrong thing.*

`git commit --no-verify` skips both. Say why in the message.

**Neither is skipped when its tool is missing, from 16 September 2026.** Both guards used to
`exit 0` with one line if `node` or `python3` was not on the PATH — a fresh clone, a different
shell, a container built without one — so on those machines every commit passed, including the two
these exist to stop. They refuse now, the way `.githooks/pre-push` already did. Calibrated by
running the hook with each tool taken off the PATH:

```
pre-commit: node not found, so the revert check could not run. Commit stopped.     exit 1
pre-commit: python3 not found, so the leak check could not run. Commit stopped.    exit 1
```

**The third refusal is on a push, and it is a second file.** `.githooks/pre-push` rebuilds `MAP.md`
and **refuses the push if that changed anything** — "PUSH STOPPED. The code map did not match the
tree." Commit the rebuilt map and push again. It refuses on a missing `python3` too, for the same
reason. *Named here from 16 September 2026 (CONT-15a): neither this section nor `CLAUDE.md`
mentioned it, so a successor who ran `git config core.hooksPath .githooks` got a push guard no
document had told them about and met it for the first time when a push was stopped.*

**The fourth refusal is on neither, and it is on the runners.** `ops/check.mjs` and
`ops/audit.mjs` both stop before doing anything if a `.calbak` marker is anywhere under `repo/`,
`gates/`, `ops/` or `netlify/` — see `gates/_calbak.mjs`. A marker means a source file on disk is a
deliberate break a calibration has not put back yet. A calibration that is running right now is
exempt, by an environment variable it sets and its children inherit; when it dies the variable dies
with it, so a leftover marker still stops the next person.

`ops/commit_scope.mjs` is the other half, and it does not refuse — it reports. Name the files the
session set out to change; anything else that came back different is reported as **UNEXPECTED**,
which is what a whole-repo copy-back looks like from the laptop. It prints the `git add` line and
stages nothing itself.

```bash
node ops/commit_scope.mjs repo/assets/js/app.js gates/registry.mjs
```

**And it is the only thing that can see the case git has no copy of.** Every check here anchors on
HEAD, so all of them are blind to one event: another session's *uncommitted* file, overwritten with
a copy that matches HEAD. That file stops differing, drops out of every list, and nothing records
that the edit existed — measured 15 August, present in one run and absent from the next. So the
snapshot is taken **before** the write-back and read after it:

```bash
node ops/commit_scope.mjs --snapshot                        # before you write anything back
node ops/commit_scope.mjs --before <the files you changed>  # after
```

`--before` reports, under **OVERWRITTEN**, any file that stopped being different. Its remedy is not
the stale-copy remedy: `git show HEAD:<file>` cannot help, because git never held the work. The only
copy is in the session that wrote it. **A diff-based check can only see a difference that still
exists.**

`docs/PORT-SAFETY-PROMPT.md` is this procedure as a paste-in for a session already mid-port.

**Neither `norevert.mjs` nor `commit_scope.mjs` runs in the session container** — there is no `.git`
there. `norevert.mjs` deliberately prints no findings line in that case, so `ops/audit.mjs` reports
it as DID NOT RUN under its own name rather than green. A check that cannot answer must not read as
an answer.

## What was removed on 18 August 2026, and how it was decided

The registry held **143 rows**. It held **33** that day; `MAP.md` prints today's count.

**101 of the removed rows were the `probe` dimension** — one-off drives written to prove a single
shipped change. They were not removed on taste. Twenty-four were sampled by running them through
`ops/audit.mjs` one at a time: **sixteen reported DID NOT RUN and the other eight produced no report
line at all. None came back clean.** In the same container in the same hour, six of the seven tier-1
gates ran clean including the browser gate. Opening `_probe_wave1` showed the mechanism: it asserts a
string at `repo/modules/registry.json:15` that now reads `undefined`, because the round it was
written for shipped and the data moved on.

That is what a one-off probe becomes. It proves its change landed once, and after that it either
fails against a screen that has legitimately changed or stops reporting. A hundred and one rows of
that is not coverage — it is a report in which a real failure is one red line among a hundred that
were already red.

Six more went for stated reasons: `verify_v8` (164 KB, dies on an uncaught exception before its
first assertion), `states` (every finding it can produce, `integrity` already produces), `spacing`,
`titlecase` and `vocab` (style, not user-visible breakage), `routelist` (a lister, not a check).

Every one is in git history at `38ee886`.

**The lesson worth keeping:** two of those "one-off probes" were load-bearing —
`ops/suite_areaimport.mjs` and `ops/suite_search.mjs` are run by `ops/check.mjs`. They were named
`_probe_*` and were nearly swept up with the rest. They are renamed so that the next sweep cannot
make the same mistake. **Name a file for what runs it, not for the round that produced it.**

## Two deliberate differences between the demo and the live site

DEF-10, written here 6 October 2026 from QUEUE.md's record (11 August 2026; not re-measured since). **These are
deliberate.** They are written down so a later session does not rediscover one and repair it into a regression,
and so nobody quotes a browser gate as proof of what the server does — **a browser gate run on the demo is
quoting the Mock.**

- **N-18 — assigned training.** The Mock's `allDefs()` includes every shipped built-in, so `compliance` resolves
  as assigned to everyone in the preview. The server returns nothing until a director creates a `training_plan`
  row. The preview therefore shows more assigned training than the live site does, and always has.
- **N-3 — three notice probes.** Three notice probes were already failing before the run that found them, on
  C5-2's base-sha rule; two implementers measured the pristine tree on the same server and got byte-identical
  behaviour. Not caused by a later run, and never reported as clean.

The third difference that used to sit with these — the Mock skipping the image size check — is closed.

