---
name: audit-rig
description: "Build and run a tiered QA audit for a website or web app — user experience, navigation, admin and permission testing, edge cases, accessibility, copy scans for AI-writing tells, per-page asset uniqueness and structure checks, perceived speed on route changes and the back button, a full-page screenshot suite at three breakpoints plus no-JS and reduced-motion runs, and proving that nothing internal leaks into the published output or browser developer tools. Use whenever someone asks to audit, QA, check or test a site or app — 'audit the site', 'QA the build', 'run the checks', 'check the copy for AI tells', 'screenshot every page'; before any deploy or delivery of a web build; when a test suite is too slow to be run; when a check 'passed' and the defect shipped anyway; when a page or a click feels slow; when hardening what a published build exposes to View Source or DevTools; and when designing what to test at all. Supersedes the older mechanical site-audit harness, whose scans it now carries."
---

# Audit Rig

**Created by Nicholas Sinn / Badger Supports.** Licence: CC BY 4.0.

A QA system that a small team will actually run: four automated tiers with **enforced time budgets**, nine
coverage dimensions, and a meta-gate that audits the gates. On load, check `skill-observations/log.md` for
OPEN observations tagged to this skill and apply them. The whole thing exists to prevent one failure: **a
check that did not run reads exactly like a check that found nothing.** Every rule below is downstream of
that.

Reference files, one level deep, read when the work reaches them: **`references/cases.md`** (the evidence
behind every law) · **`references/content-scans.md`** (copy, constraint, asset, structure, motif and layout
scans, and the screenshot suite) · **`references/runner-mechanics.md`** (laws 4 and 5 in full) ·
**`references/program.md`** (risk register, canary, visual-regression policy) ·
**`references/leak-battery.md`** (~90 leak assertions, the verified minifier facts) ·
**`references/heuristics.md`** (charters, attack values, the permission matrix, manual accessibility checks) ·
**`references/feels-fast.md`** (§8b in full — the back/forward battery, INP and long-task thresholds).

## Rule 0 — four failures that produced this skill

Read `references/cases.md` §1–2 before designing any check — four failures found late after weeks of green,
none a bug in a check: an argv-swallowing runner, a root path one directory too high, two miscounted
calibrations, a summary line the parser did not match. All four are the absence of a mechanism, and **the
runner's parse of a check's signal is part of the check and gets its own calibration.**

**Require a positive signal.** A gate prints a findings line, a tally or a verdict, and its absence is a
failure named for that gate — never folded into the pass column. Derive paths from what exists on disk,
never a remembered layout; any `try { … } catch { out = "" }` around a subprocess turns "did not start" into
"found nothing". **When you add a check to a runner, run the runner before and after** — a new check failing
alone is the cheapest audit of the old ones you will ever get.

## §1 · The seven laws

Enforce these in the runner, not in a document. A rule is advisory; a script that fails is not.

1. **A check prints its corpus size, always.** *"0 comments in 1 file, 41,203 bytes scanned"* is a claim a
   reader can check; *"0 findings"* is what a check that never ran also prints. **The runner treats a
   missing corpus line as a failure under the check's own name.**
2. **A check that has never failed is not evidence.** Every check ships its calibration in the same edit —
   a deliberate break it must catch **naming the real cause**, because a red that does not name its cause
   sends the next person to the wrong place with confidence. The runner records each calibration's date and
   **flags any calibration older than the check's own source file**. Evidence: `references/cases.md` §3–5.

   - **Prove the break landed before you trust the red** — grep and **count occurrences**, not presence
     (`option-count` → `option-countX` still substring-matched).
   - **When a calibration passes where it should fail, suspect the check first**, and name the subject
     (`toString.call(q.answer)`), not a shape a neighbouring guard also matches.
   - **A check that picks its own negative input must assert the input was negative**, reporting
     `unreachable` rather than pass; **select the subject by the identifier the test created it with, never
     by position** (`Object.values(store.users)[0]` cost a session).
   - **Weaken the guard; do not delete the feature.** Flip one declaration — a route's tier from `user` to
     `public` — and require the probe to name the leak.
   - **A calibration that parses its subject's stdout cuts the verdict tail off FIRST.** Every gate prints
     findings and then verdict lines carrying the same `[ids]`; a splitter that keys on the `P0/P1/P2`
     prefix glues the tail onto the last finding, the clean control run then appears to already report
     the case, and a working break is filed MISSED. **A MISSED whose own `got:` line contains the expected
     finding is a defect in the calibration, not the gate.** `references/cases.md` §22.
   - **Calibrate a pattern-matching check on the shape it is WEAKEST on, and assert the POPULATION it
     matched.** A nav-duplicate rule required a literal `, nav:` after the title; three of twenty-three
     panes declare theirs on the next line, so those three were silently compared by title — and its
     calibration passed, because the break used a pane whose nav sits on the same line. `13 of 13 nav
     labels captured` breaks loudly when a file drifts; `no duplicates found` is a claim a broken
     pattern satisfies perfectly. **Every static check owes two numbers: what it found, and how many
     there were to find.**
   - **A defect the codebase has already written a paragraph about is the one most worth a mechanical
     check, not the one least worth it** — the paragraph proves somebody understood it, only the check
     proves the next person did. A source file carried its own note on "two menu entries, one label,
     different screens" and did not stop the second occurrence five weeks later. **Grep the tree for its
     own prose about a defect class and convert each paragraph into an assertion or delete it.**
   - **Calibrate per guard, not per defect.** Break each guard **separately** and require a failure named
     for it; a single break that stays green means the guards are mutually masking (measured: a clean 69/69
     with either one removed). Check the fixture **reaches** the guard, and keep *and* test redundant guards
     individually.
   - **Print a raw sample beside every summary, and read the sample.** A count answers the question you
     thought to ask; the sample is where the questions you did not think to ask are visible. Measured: a
     calibration printed four counts, all green and all correct, plus one raw record — and that record
     carried two design defects no count could have shown.
   - **Count the categories a classifier CAN emit against the ones it did** — a count of what IS there
     cannot say what is not. Subtract the emitted kinds from the emittable ones and, for each remainder,
     name a case that should have triggered it or state that none exists: **zero is a claim and needs a
     witness**. Measured: six of fourteen kinds absent, five genuinely clean, one a defect hiding a known
     instance; and a 206-row approval plan, correctly sorted and right line by line, carrying one stage
     where its generator emits three. Assert it on the file, not by reading it — for a plan a human signs,
     they can only review what reached the page.

3. **One verdict sentence, plain English, and the exit code agrees with it.** No tier may print findings and
   exit 0. The reporter owns the verdict; checks return structured findings and never decide it.

   **A failure the reader can do nothing about must not reach the verdict.** Any check that can fail for an
   environmental reason attributes the failure to a cause and prints that class separately — count network
   failures per host and score only the subject's own; have a check locate its subject rather than hardcode
   a path into a half being deleted. Two permanently-red checks trained a reader to scroll past a genuine
   tier mismatch. **Signal is what survives being ignored.** Where Node has egress and Chromium has none,
   serve the built site locally and forward its API calls through Node rather than dropping the browser
   tier — dropping it is how 22 green backend assertions shipped an unusable site.
4. **No hard waits.** See §4/§5 and `references/runner-mechanics.md`.
5. **Mutable state per worker, immutable state shared.** Same place.
6. **Every finding names the rule it came from**, so it can be argued with: `{ id, tier, dimension, rule,
   file, evidence, fix }`. A finding without a `fix` is an observation, and observations go in another list.
7. **The rig is checked by the rig.** One meta-gate asserts laws 1–6 across every check, plus: every check
   declares a tier and a dimension · every route appears in every gate's route list · each suite's claimed
   check count matches what it ran · **no state document states a figure that contradicts a measured one.**
   Build this first; it cannot be added convincingly afterwards.

## §2 · Four tiers, and the split is the point

Budgets are **enforced by the runner**, not aspirational. A tier that runs over fails. That is what stops a
5-minute suite becoming a 35-minute one: creeping is a red line, not a drift.

| Tier | Budget | Browser | Runs |
|---|---|---|---|
| **T0 · Reflex** | ≤ 10 s | no | after every edit, unasked |
| **T1 · Check** | ≤ 90 s | no | before showing the owner anything, unasked |
| **T2 · Audit** | ≤ 5 min | yes | before any deploy or delivery |
| **T3 · Sweep** | on demand | yes | when asked, and before launch |
| **H · The hour** | 45 min, human | — | quarterly and before launch |
| **C · Canary** | 60 s | yes | after every deploy, then on a schedule |

**T0, T1 and C run without asking. T2 runs before a deploy and is named in the reply. T3 is offered in one
sentence and waited on** — *"Want me to run the deep sweep? About twenty minutes."* **Anything the
expensive tier did not cover is reported untested, never as passing.** Draw the T1/T2 line from real
failure history, not from what happens to be fast — per test, *did this ever catch a defect the cheaper
tier would have missed?* A fast tier chosen by speed catches nothing, and you find that out after shipping
a regression.

## §3 · The nine dimensions

Every check declares exactly one. The reporter groups by them. Coverage gaps show up as an empty group,
which is the point.

| # | Dimension | The question |
|---|---|---|
| 1 | **Honest** | Do the checks themselves work? |
| 2 | **Works** | Does every mechanism round-trip? |
| 3 | **Navigates** | Can a person get where they are going? |
| 4 | **Admin** | Can the wrong person see or do the wrong thing? |
| 5 | **Experience** | Is it usable by everyone, keyboard and screen-reader included? |
| 6 | **Feels fast** | Does clicking around, and going back, stay quick? |
| 7 | **Edges** | Does it survive hostile, extreme and unlucky input? |
| 8 | **Leaks** | What can the browser see that it should not? |
| 9 | **Live** | Did the right thing actually ship, and does it match the preview? |

**A round trip cannot see a field the export drops.** Where the consumer treats absent as "leave alone" —
an importer, a PATCH, a merge, a config overlay — a round trip proves only that what arrived was accepted,
never that everything was sent. Pair every round-trip assertion with a **completeness assertion on the
artefact itself**: enumerate the fields from the registry that declares them, require each present and
equal to what was seeded, and seed with already-normalised values so the normaliser's own work is not read
as loss. `references/cases.md` §15 — dropping `pronouns` kept the round trip green, because a missing
column is a blank cell and a blank cell is a no-op.

Where the weight goes, for a small app: a **thick integration layer** calling the real handler against a
real local database, a **thin browser layer** of persona journeys, and unit tests only where the logic is
genuinely tricky. A browser test that fails for the same reason an integration test fails is pure cost.
Delete rather than port: a test that has never failed for a real reason is not an asset. And **prefer a
constraint to a test** — a `UNIQUE` index kills double-submit permanently and replaces a dozen negative
tests; `NOT NULL`, `CHECK` on enums, foreign keys and an `updated_at` for optimistic concurrency each
protect paths nobody tested. One migration plus one test per constraint replaces several times its own
weight in test code.

## §4 · No hard waits, and §5 · parallelism

Both in full — the sleep-to-assertion table, `page.clock`, the three ways to disable animation, per-worker
fixtures, `parallelIndex`, retries and quarantine expiry — are in **`references/runner-mechanics.md`**:

- **The driver already waits** for visible, stable, receives-events and enabled, and defines *stable* as the
  same bounding box for two consecutive animation frames. Almost every sleep is redundant; replace it with a
  web-first assertion, and **sleep past a debounce with `page.clock`**. **The one legitimate exception** is
  proving something does *not* happen — fast-forward the clock, or one bounded sleep, in one place, with a
  comment saying why.
- **Change the helper once, not the call sites.** If the app has no quiescence signal to wait on, **add
  one** — a `data-busy` attribute is a smaller change than N test edits, and it makes the tests honest.
- **Fix the waits before tuning concurrency.** Sleeping processes cost no CPU, so a sleep-bound suite makes
  ten workers look free, and they are slower once the work is real. **Profile before budgeting the win**: if
  a helper's sleep arithmetic does not match its measured share of the suite, it is doing something besides
  sleeping.
- **Lanes may share a machine; they may never share a mutable root.** Anything a test writes, that test
  creates. Key per-worker state on `parallelIndex`, never `workerIndex`.
- **Retries are a measurement tool, not a fix.** `retries: 0` locally; `--fail-on-flaky-tests` so flaky is
  not a silently tolerated third state; delete anything quarantined over 30 days.

## §6 · Scope the corpus, then size-check it

**A content scan proves nothing about strings it never read.** Evidence: `references/cases.md` §10 — a tone
battery built its corpus per item and never saw the shared UI block, where the worst string in the document
lived, printed on ten callouts. A human found it by eye.

- **Enumerate the corpus and print its size.** *"576 strings, 6,108 words"* is checkable. *"No hits"* is not.
  (This is Law 1, and it is the single highest-yield rule in the skill.)
- **Strip `<script>` and `<style>` before building any text corpus, and never scan
  `document.body.textContent` on a single-file build.** Folding puts the whole application source inside
  `<body>`, so a body-wide text assertion tests the code, not the UI.
- **Strip by blanking, never by deleting.** Any preprocessing before a scan is a coordinate transform and a
  finding is a coordinate — `s.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " "))` keeps the
  file's shape, so a reported line number is still a promise. Calibrate it by putting a finding after a long
  block comment and requiring the reported number to be the real one.
- **Rank by render count** — a string on every item is scanned first; a bad choice there costs most and is
  re-read least. **Widen a check a legitimate alternative defeats, then re-calibrate on known-bad.**
- **Partition before you report a count as a finding.** A regex over 215 titles returned 46 conversational
  headings; 30 were quiz stems, where conversational framing is what makes retrieval practice work. Report
  the partition and name the sub-populations where the pattern is correct behaviour — a grep finds a shape,
  only the partition finds a defect.

## §6b · Content, constraint, asset and motif scans

The mechanical half of a site audit, absorbed from the retired harness skill. Full regex lists, allowance
lists and per-group rules: **`references/content-scans.md`**. In one line each:

- **AI-tell scan** over visible text only — the "isn't just X" family, fragment chains, AI vocabulary,
  significance inflation, stock phrases, false ranges — plus a **per-page em-dash budget** with an explicit
  allowance list for locked verbatim quotes.
- **Constraint scan** — required exact phrases and banned strings, **one verbatim grep per constraint**, so
  a failure names which constraint failed.
- **Asset uniqueness** — every image on exactly one page, no missing files, no shipped-but-unused files.
- **Structure** — links resolve · one `<h1>` per page · alt on every `<img>` · nav/footer links in budget.
- **Motif scans, per page group** — flat-section, signature-presence, register-boundary; each flag repaired
  or exempted in writing (crisis and legal pages are exempt by design).

Strip `<script>`, `<style>` and then tags before any copy scan: a `placeholder=` attribute once
false-positived a "no placeholder language" check.

## §7 · Layout and motion — four defects every content check passes

Every assertion, with the figures each one cost, is in `references/content-scans.md` §9.

1. **Fixed-chrome clearance, reserved exactly once** — it is one number at the **end of the document**, and
   reserved per-container it multiplies: 130 px + 84 px left ~260 px of dead page under all 40 pages,
   reported as *"the scrolling feels weird."* Measure **in document coordinates**.
2. **Hover on the hit area** — `translateY(-2px)` on the hover target oscillates the card and is invisible
   to CLS, which excludes shifts within 500 ms of input. Grep `transition: all` and any `:hover` rule
   touching height, margin, padding, border-width, top, left or width.
3. **`scroll-behavior: smooth` on the root** outruns a keyboard user — 20 of 69 tab stops landed below the
   fold on one build. Zero stops may be fully unreachable (WCAG 2.4.11), sampled on the **visible** box only.
4. **Scroll containers under fixed chrome** — a fixed `max-height` cannot know where the list starts, so
   58 px sat under the bar. Constrain the container, flex the list inside it.

Give every image `width`/`height` or an `aspect-ratio` box and assert the proportion that reserve their
space; one build shipped 1 of 75. **A geometric assertion is written from the failure mode, not the
intuition** — "do the icon and the heading share a line" is **horizontal**, never vertical overlap, because a
`display:block` icon shares the heading's first line box. **When a check disagrees with a screenshot,
suspect the check first.** `references/content-scans.md` §10.

## §8 · Flags that suppress behaviour

A boolean that turns *off* scrolling, focus movement or announcements is invisible when wrong, because
everything still renders and every content check passes. One build's `firstPaint` flag stayed armed past
initialization, so the visitor's **first** click was treated as the landing render: the page opened, the URL
updated, the content was correct, and focus stayed on `<body>` with nothing announced.

- Assert every suppression flag is cleared, **by name**, at the end of init.
- Test **every** entry point into the same destination, not one. Five routes reached the same page there;
  exactly one was broken, and it was the one with no check.
- Assert what should have **moved** — `document.activeElement`, scroll position, live-region text — not only
  what rendered.
- Where a module has more than one boot path (inline data vs fetched, folded vs served), assert side-effect
  registration on **all** of them. A listener registered below an early return that the folded build always
  takes was dead in the delivered artifact while the source read correctly. **Register above every early
  return, and check the built file.**

## §8b · Feels fast — route changes and the back button

Two assertions, and the second catches the real thing. **(a) A budget per route**, recorded in a dated
baseline with its machine, failed on regression, ratcheted *down* only, measured with `performance.mark()`
— never by sleeping or wall-clocking the test. **(b) The shape of the curve** — render a route at two
element counts and assert the ratio is **linear, not quadratic**. (b) is a different check, not an
optimisation of (a): one page took **15.5 s** to open under a budget every route had passed for weeks
(`references/cases.md` §16).

**Back and forward are a different code path from a link click, and usually the untested one** — a hash
router handles clicks and `hashchange`, the browser's back arrow fires `popstate`, and the two diverge
silently. Drive `goBack()` and `goForward()` on **every** route, not one. **Back is where users are least
patient, because they believe it is free.** The twelve assertions that follow, the INP and long-task
thresholds and the same-machine rule: `references/feels-fast.md`.

## §9 · Admin and permissions — the matrix

The highest-value dimension and usually the weakest. **Every action × every principal, declared and
asserted**, table-driven, no browser, seconds to run — the escalation techniques it must cover are in
`references/heuristics.md` §7, the matrix's own three skipped rules in §7b. In short: principals include two
peers at the same level · **`allow-own-only` with a foreign id returns 403/404** · **a new action with no
matrix row fails the build**, with the action list derived from the router · **the client-side simulator and
the server agree cell for cell**, asserted at the source where a mock gates by position rather than tier.
**One UI assertion, labelled as such:** a member does not see admin navigation — a usability check, not a
security one. **Hiding a control is presentation; the server check is the gate.**

## §10 · Leaks — what the browser can see

**The browser gets the file, not the page.** `display:none`, `aria-hidden`, an unlinked route, a tab that
only renders for admins — all of those are *sent*. The only thing not leaked is the thing not in the deploy.

The full battery — ~90 mechanical assertions in eight groups, plus four minifier facts otherwise got
wrong, verified by running the tools rather than reading their docs
(`html-minifier-terser`'s `ignoreCustomComments` default leaving `<!--!` and `<!-- #` comments in, terser
needing `toplevel: true` or unreferenced top-level functions **and their strings** survive, esbuild's
`legalComments` defaulting to `eof` when bundling so `/*! INTERNAL */` moves to the last line, and
`const log = console.log` surviving every drop-console flag) — is in `references/leak-battery.md`. **Read it
when building the leak gate, not before.** The standing consequence of the last: the check is "no
`console.` anywhere in shipped JS", never "we set the flag."

**Allowlist, do not blocklist, wherever the domain is closed** — "every extension is on this list of nine"
catches channels nobody has thought of; "no file matches these forty patterns" catches forty. And **never
write an example personal value anywhere, including in a comment explaining a check**: use
`REDACTED@example.invalid` and the reserved `555-01xx` range, because a content-scanning gate scans its own
source and one correctly flagged its own explanatory comment for naming the address it existed to find.
Name the shape, never the value.

## §11 · Accessibility — automation caps at 57 %

A measured figure across 13,000+ pages, and it is 57 % of *issue volume*, not of success criteria. **The
remaining 43 % is a human's job** — the keyboard, screen-reader and no-tools passes are in
`references/heuristics.md` §9. Automate with axe scoped to standards tags (`wcag2a`, `wcag2aa`, `wcag22aa`) so you get criteria and not
best-practice noise, and **wait the page into the state you want before analysing** — scanning a loading
skeleton tests nothing. Record accepted issues as a **violation fingerprint** (rule id + selector), never a
full snapshot; full snapshots are unmaintainably fragile. Six failure types are 96 % of all detected errors
on the web and all six are automatable — contrast · missing alt · missing form labels · empty links · empty
buttons · missing document language — so cover those first. Then the WCAG 2.2 AA criteria no scanner covers,
which need real-browser assertions: focus not obscured (2.4.11) · target size 24×24 with the inline
exception (2.5.8) · accessible authentication, including allowing paste into password fields (3.3.8) ·
dragging alternatives (2.5.7) · consistent help in the same place on every page (3.2.6) · redundant entry
(3.3.7). Plus reflow at 320 px and zoom to 200 % with no horizontal scroll.

**A component whose CSS reads custom properties it does not declare carries an implicit dependency on its
ancestor.** Reusing it in a dialog, overlay or portal is a defect until the tokens are re-declared at the
new root. `references/cases.md` §18 — a step-dot rail's CURRENT dot went invisible in a dialog, past every
green source gate.

## §12 · The hour — what no tool can do

Timeboxed, chartered, debriefed. 45 minutes, one charter, one session sheet. Charter template: ***"Explore
[target] with [resources] to discover [information]."*** Start broad, then narrow, and record off-charter
findings separately — a high off-charter percentage means the charter was wrong. The session sheet, the
**PROOF** debrief (Past, Results, Obstacles, Outlook, **Feelings** — *"I felt rushed on the admin panel"* is
a coverage signal), the charter starters, the heuristic cards and the edge-case attack values are all in
`references/heuristics.md`.

**And read the screenshots every iteration.** Scripts catch rules; eyes catch meaning — what eyes have
caught and no assertion did is `references/cases.md` §19. **Know your verification tooling's failure modes
before you trust a bug it reports**: `fullPage: true` stitching paints sticky chrome mid-page, and
below-the-fold `loading="lazy"` images capture blank even as inline `data:` URIs. Both artifacts, with the
re-shoot procedure and the fix at source, are in `references/content-scans.md` §8.

## §12b · Live versus preview — the surfaces must match

A local preview, a staging surface and production are three or four renderings of the same page, and **they
diverge silently** — the owner usually notices, from a screenshot, weeks late. The failure that produced
this rule (an unresolved linked record showing as a missing button on live and a real button in the
preview) is `references/cases.md` §17.

> **A mock seeded only with well-formed data cannot catch a malformed-data defect.** Green against the mock
> proves the mock. The seed must carry at least one row of every shape the real data actually holds —
> **including the degenerate ones a person types into a form.**

Four assertions, and none of them is a screenshot diff:

1. **Same route, every surface, same interactive inventory** — diff the **set of interactive controls**, the
   role and accessible name of every button and link, across preview, local, staging and production.
   Structure diffs survive different data; pixel diffs do not.
2. **Zero fallback glyphs anywhere.** A placeholder square in production is the cheapest possible signal
   that a lookup failed, and usually the *second* symptom of a bug whose first symptom is invisible.
3. **Every row of a repeating list renders exactly one action.** Zero is a finding; two is a finding.
4. **Derive the mock seed from production's data *shapes*, not by hand** — field presence, never values, so
   no real personal data travels; when production grows a shape the seed lacks, the check fails and the
   seed is extended.

**State the structural limit in the operator doc, in one plain sentence: a green preview proves the mock,
not the backend.**

## §12c · Auditing a site you did not build

**Look for the source before reverse-engineering the build** — one search for the domain plus "github",
and `server: GitHub.com` on a custom domain means a `*.github.io` repo exists. Then: what was REMOVED is
the record of why the rest is shaped as it is · check whether the project already knows, and make the AGE
of the knowledge the finding · a blocked browser is a routing problem, not a reason to stop rendering.
The four rules in full, with the commands and the measured case: `references/cases.md` §27.

## §13–§15 · The programme around the checks

Risk register, what to build with reclaimed suite time, and visual-regression policy, in full:
**`references/program.md`**. The principles:

- **One risk register page, fifteen rows, likelihood × impact.** Test the top band hard, the middle band
  once, the bottom band never — **and write down what you chose not to test and why.** An untested area with
  a written reason is a decision; without one it is an oversight. **Re-test after a change by RCRCRC** —
  Recent, Core, Risky, Configuration, Repaired, Chronic — sixty seconds, the cheapest such tool there is.
- **Reclaimed suite time buys a production canary first**, not more coverage: 200 with a known string · a
  synthetic account signs in · one read returns data · **one privileged action on the ordinary session
  returns 403** · zero critical accessibility violations. Then **a request id in every user-facing error**, a
  global `error`/`unhandledrejection` handler posting to the backend, and **an error budget as one sentence
  the owner owns**.
- **Visual regression is worth it on four to six pinned pages, one environment, non-blocking** — its value
  is showing the owner the before-and-after, not gating on a diff. **Generate baselines in the container or
  CI, never on a laptop**, and never auto-accept on green. Past about two months, a routine visual gate's
  false positives outnumber its true ones and people rubber-stamp it.

## §16 · Operating rules

Each rule's evidence is in `references/cases.md` at the section named.

- Run T0 after every edit, T1 before showing the owner anything, T2 before any deploy — **the full audit and
  screenshot suite on every iteration**, not just the last one, and deliver only on a clean pass at the tier
  the work requires. **A flagged item has exactly three exits: fixed, exempted with a written reason, or
  escalated.**
- **A red check has three causes and the report names which** — *new damage*, *newly visible* (a new check's
  first run audits everything before it: seven mis-tiered handlers, none introduced that day), and
  *deliberately changed* (invert or retire assertions naming the changed behaviour in the same edit, the
  slot kept and dated). Unlabelled, all three read as regression. §20.
- **A baseline is two identical runs on an unedited tree** — a first run creates what the working copy
  lacks, so it measures the tree and its own side effects together. §7. And **compare against a pristine
  copy, not a recorded baseline**: stale baselines blame whatever change is running.
- **Assert the tree you were handed before any gate runs** — the copy step is `tar --exclude=node_modules
  --exclude=.git --exclude=public` and nothing else, never a trim by file type, and every generated file
  regenerates byte-identical on an unmodified tree. §9.
- **A tool that edits the repo to test it is a writer, and a writer with no exit path corrupts on
  interruption** — signal handlers (`SIGINT`, `SIGTERM`, `SIGHUP`, `uncaughtException`) that restore before
  exiting, a startup refusal that finds its own break string rather than baselining it, and a closing line,
  `tree restored to where it started: yes`. §8.
- **A syntax check is not a scope check, and a substring count is not an idempotence guard** — assert the
  **brace depth** of an insertion point, because `node --check` parses and does not resolve; test the
  containment relationship before guarding on counts; **prove idempotence by applying twice and comparing
  bytes**, never by reading the log. §14.
- **For any change whose failure mode is a check silently not running, ship the measurement before the
  behaviour** — one pass that computes and prints the new signal while skipping nothing converts a design
  argument into a number. Report-only must still print a real line; a mode that records silently is the same
  silence the rig exists to prevent.
- **Every percentage is a claim about a denominator**, and with a parallel lane the sum of check durations
  is not the pass. Report check-time saved and critical path as two numbers, or only the one that is true; a
  figure driving a priority put to the owner comes off the critical path. §13.
- **A passing probe establishes proven once, not guarded continuously.** Where a check is deliberately kept
  out of the routine runner — a browser guard that would blow a no-browser tier's budget — the exclusion and
  its reason go in the state record beside the fix, and the filename follows whatever convention signals
  "runs automatically". That gap looks exactly like coverage.
- **A ratchet moves one way, whatever it counts** — a count, a time budget, a byte size: it ratchets down
  when a change improves it, never up to make a red run green. When a change adds the thing the baseline
  counts, remove it or fix it; re-baselining is a third option and it is not one.
- **Never write a comment asserting that a check exists** — verify it does, or make it true in the same edit.
  Where a duplicated fact cannot be removed (a list living in a build script and again in browser JS, neither
  able to import the other) add a mechanical check at the moment it matters — the build throws when the two
  disagree — and prove it by breaking it. **Never quote a figure without its date.**
- **A finding reported against another revision has two variables moving at once.** Build a control tree at the
  reporter's own revision — `git archive <rev> | tar -x` into a second root, symlink `node_modules`, fold and
  build — and run the check on BOTH: reproducing on neither is the runner, on both is code that did not change,
  on the newer one only is a regression the reporter could not have seen. §23.
- **When two environments disagree about a gate, the disagreement is the finding.** Report the split with every
  environment named and withdraw any claim that rests on one side of it; the remedy is to calibrate the gate —
  name the variable, or run it headed with the permissions the failing cases need — never to argue the count.
  Four runs of one gate went two to two across Linux and macOS with the same Playwright and Chromium versions. §24.
- **Reproduce the defect, then COUNT its instances.** The reproduction sets whether it is real; a read-only count
  of the rows carrying it in production sets what it costs. Zero does not retire the fix — the path is open — but
  it retires the backfill, the migration and the urgency. A confirmed, deployed fix had reached 0 of 26 rows. §25.
- **A measurement with a condition attached is two numbers; publish both or you have published neither.** A
  screen's keyboard cost as it paints and with every fold open differed by a factor of seven (85 and 610) on the
  screen that mattered, and a one-column table headed with one condition carried the other's figure. Report both
  columns side by side with each rule in the table, never a count without its condition in the same cell, and
  grep the repository for a figure before contradicting somebody else's — the answer was already in
  `MEASURE-batch6.md`. §26.
- **Calibrate a new probe against a measurement that already exists before trusting it on the contested case.**
  A tab-stop probe that excluded everything inside a closed `<details>` via `el.closest('details')` also excluded
  every `<summary>` — the control that opens a fold is reachable precisely when the fold is shut — and came back
  88 % short while agreeing perfectly with itself. Focusability: exempt `<summary>` from the closed-`<details>`
  exclusion, one stop per named radio group, require a client rect, skip `[inert]` subtrees. §26.
- **Before adding a check, ask what it retires** — a protocol corrected twice is a candidate for deletion, not
  a third correction; the rig may not become a second workstream. **Keep the rig in the repo** (the `tools/audit.py` pattern).

## Pre-flight (mandatory before any delivery)

Laws 1–7 hold for every check touched this session · every new check **calibrated against a deliberate
break, one guard at a time, and the failure named the real cause** · **every check that reported clean
actually ran** (a findings line, a tally or a verdict — silence is a failure, not a pass) · every content
scan's corpus enumerated and its size printed and checked · **every finding kind the classifier can emit
checked against the kinds it did, with each absence either witnessed or declared clean, and a raw sample
read beside every summary** · the tier that ran is named, its duration inside
budget, and anything the un-run tiers cover is reported **untested** rather than passing · zero hard waits
added · no lane shared a mutable root · fixed-chrome clearance reserved exactly once · zero fully-obscured
focus stops · every route's navigation time inside its budget **and** the linearity check green · back and
forward driven on every route, not one · the screenshot suite current for this iteration and not a prior
one, with the no-JS and reduced-motion runs verified · the interactive inventory identical across every
surface, with zero fallback glyphs · key screenshots reviewed visually, not just captured · every exemption
written down · the verdict line's exit code agrees with its sentence.
