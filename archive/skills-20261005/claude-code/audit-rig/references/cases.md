# Cases — the evidence behind the laws

Read when a rule in SKILL.md looks like overhead and you want to know what it cost to learn, or
when writing the calibration for a check the rule governs. Every case is headed by the principle it
proves. Figures carry their date or their machine where one was recorded.

## Contents

1. [Rule 0 · Three failures that produced this skill](#1--rule-0--three-failures-that-produced-this-skill)
2. [A summary line the parser does not match](#2--a-summary-line-the-parser-does-not-match)
3. [Prove the break landed before you trust the red](#3--prove-the-break-landed-before-you-trust-the-red)
4. [Weaken the guard; do not delete the feature](#4--weaken-the-guard-do-not-delete-the-feature)
5. [Calibrate per guard, not per defect](#5--calibrate-per-guard-not-per-defect)
6. [A failure the reader can do nothing about must not reach the verdict](#6--a-failure-the-reader-can-do-nothing-about-must-not-reach-the-verdict)
7. [A baseline is two identical runs on an unedited tree](#7--a-baseline-is-two-identical-runs-on-an-unedited-tree)
8. [A calibration that writes to the repo is a writer](#8--a-calibration-that-writes-to-the-repo-is-a-writer)
9. [A harness fed a truncated copy of the tree fails like a real regression](#9--a-harness-fed-a-truncated-copy-of-the-tree-fails-like-a-real-regression)
10. [A content scan proves nothing about strings it never read](#10--a-content-scan-proves-nothing-about-strings-it-never-read)
11. [Partition before you report a count as a finding](#11--partition-before-you-report-a-count-as-a-finding)
12. [Strip by blanking, never by deleting](#12--strip-by-blanking-never-by-deleting)
13. [Every percentage is a claim about a denominator](#13--every-percentage-is-a-claim-about-a-denominator)
14. [A syntax check is not a scope check](#14--a-syntax-check-is-not-a-scope-check)
15. [A round trip cannot see a field the export drops](#15--a-round-trip-cannot-see-a-field-the-export-drops)
16. [Any per-item work touching a whole-collection structure is one bug](#16--any-per-item-work-touching-a-whole-collection-structure-is-one-bug)
17. [A green preview proves the mock, not the backend](#17--a-green-preview-proves-the-mock-not-the-backend)
18. [A component reading tokens it does not declare depends on its ancestor](#18--a-component-reading-tokens-it-does-not-declare-depends-on-its-ancestor)
19. [Eyes catch meaning; scripts catch rules](#19--eyes-catch-meaning-scripts-catch-rules)
20. [Newly visible is not new damage](#20--newly-visible-is-not-new-damage)
21. [Three rules that lose their teeth quietly](#21--three-rules-that-lose-their-teeth-quietly)
22. [A calibration read the gate's own verdict lines as findings](#22--a-calibration-read-the-gates-own-verdict-lines-as-findings)
23. [A control tree at the reporter's revision separates the runner from the code](#23--a-control-tree-at-the-reporters-revision-separates-the-runner-from-the-code)
24. [Two environments disagreeing about a gate is the finding](#24--two-environments-disagreeing-about-a-gate-is-the-finding)
25. [Reproduce the defect, then count its instances](#25--reproduce-the-defect-then-count-its-instances)
26. [A tab-stop count is two numbers, and the probe is calibrated against an existing measurement](#26--a-tab-stop-count-is-two-numbers-and-the-probe-is-calibrated-against-an-existing-measurement)
27. [Auditing a site you did not build](#27--auditing-a-site-you-did-not-build)

## 1 · Rule 0 · Three failures that produced this skill

**Principle: a check that did not run reads exactly like a check that found nothing.** Read these
before designing any check. Each was found late, by accident, after weeks of green.

- **`node a.mjs b.mjs c.mjs` runs `a.mjs` and hands the rest to it as arguments.** Five gates were
  documented as that one line. One ran. Four read as clean for months.
- **A runner's root path was one directory too high.** One `check.mjs` resolved its gate directory
  as "one level above the project root" — correct under a folder layout removed weeks earlier. Every
  gate file was missing, and the surrounding `catch` folded the spawn error into an empty output
  string, so zero findings scored as **ok — clean**. Five gates reported ok on a run that never
  started them. It surfaced only when a sixth gate was added and failed alone.
- **A calibration recorded as 3/3 was actually 2/3** — one check had silently stopped firing. A
  second, recorded 5/5, was 2/5. No gate caught either.

**None of these is a bug in a check. All three are the absence of a mechanism** — ship the mechanisms
in SKILL.md §1 or the same class recurs. Five gates had reported clean without ever executing. A third
shape is worth naming beside them: **a helper that swallows** — any `try { … } catch { out = "" }` around a
subprocess turns "did not start" into "found nothing".

The cheapest audit of an existing suite you will ever get: **when you add a check to a runner, run
the runner before and after.** A new check failing on its own is the signal that sent one session to
look at why the other five were green.

## 2 · A summary line the parser does not match

**Principle: a gate must print a positive signal in the shape its runner actually parses.**

A coverage gate printed `50 P1 — …` on one line while the runner counted `^P1 ` per line. It
reported clean while fifty over its baseline. Nothing was broken, nothing threw, and the number was
right there in the output.

So the positive signal (findings line, tally or verdict) is not enough on its own: the runner's
parse of it is part of the check, and it gets its own calibration — print a known count and require
the runner to report that count.

## 3 · Prove the break landed before you trust the red

**Principle: grep for what you removed and confirm it is gone.**

- Renaming `option-count` to `option-countX` left a **substring** search still matching, so the
  break was never a break and green said nothing.
- `String.replace` took the **first** of two identical anchors, so the file still carried the
  original at the second occurrence. Counting occurrences — not checking for presence — would have
  shown one still standing.

**When a calibration passes where it should fail, suspect the check first.** A search term that also
matches a neighbouring guard is the usual cause, and the fix is to name the subject
(`toString.call(q.answer)`, not `[object Array]`).

**A check that picks its own negative input must assert the input was negative.** One gate clicked
option 0 to prove a wrong answer is rejected — on the one lesson whose correct answer sits at index
0. It must report `unreachable` rather than pass.

**Select the subject by the identifier the test created it with, never by position.**
`Object.values(store.users)[0]` sent a session hunting a save-path bug that did not exist.

## 4 · Weaken the guard; do not delete the feature

**Principle: a probe that stays green through a one-word weakening is not a probe.**

To prove an access check works, change the one declaration that grants access — a route's tier from
`user` to `public` — rebuild, re-run the probe, and require it to name the leak. Deleting the
feature and watching the probe go quiet proves only that the probe needs the feature. Weakening the
guard proves it watches the property you care about.

## 5 · Calibrate per guard, not per defect

**Principle: "every new check calibrated against a known-bad input" is not enough when a defect is
closed in more than one place.**

Measured: two independent guards each prevented the same symptom, so removing either one alone left
the behaviour test at a **clean 69/69**. The test could not say which guard was still present, and
the calibration would have been recorded as "both caught" purely because the original tree had
neither.

- Break each guard **separately** and confirm a failure named for that guard. If a single break
  stays green, the guards are mutually masking: add an assertion that names each one, or record in
  writing that only their conjunction is tested.
- Check the fixture actually **reaches** the guard under test. One attempt still passed because a
  cheaper rule earlier in the same function answered it first.
- Redundant guards are worth keeping *and* worth testing individually — the day one is deleted as
  dead code is the day the other is the only thing left, and nothing will have gone red.

## 6 · A failure the reader can do nothing about must not reach the verdict

**Principle: signal is what survives being ignored.**

Two permanently-red checks trained a reader to scroll past them, and a genuine tier mismatch arrived
in the same output. Any check that can fail for an environmental reason attributes the failure to a
cause and prints that class separately: count network failures per host and score only the subject's
own; have a check locate its subject rather than hardcode a path into a half that is being deleted.

**A sandbox where Node has egress and Chromium has none is the common case.** Serve the built site
locally and forward its API calls through Node rather than dropping the browser tier — the page, its
JavaScript and the backend all stay real. Dropping that tier is how 22 green backend assertions
shipped an unusable site.

## 7 · A baseline is two identical runs on an unedited tree

**Principle: a first run is a setup step wearing a measurement's clothes.**

It creates what the working copy lacks, so one run measures the tree and its own side effects
together, and every later comparison is against both. Until a second, unedited run agrees with the
first, a red is not a pre-existing failure and a green is not a clean start.

This sits beside "compare against a pristine copy, not a recorded baseline" and covers the case that
rule does not: not a stale baseline, but a fresh one contaminated at birth.

## 8 · A calibration that writes to the repo is a writer

**Principle: a writer with no exit path corrupts on interruption.**

A killed `cal_rules` left members' welcome sentence replaced by "Compliance training, slide 37", and
the next run adopted it as pristine — a backup taken unconditionally converts the previous run's
damage into this run's baseline.

Any calibration that breaks real files ships three things:

1. **Signal handlers** — `SIGINT`, `SIGTERM`, `SIGHUP`, `uncaughtException` — that restore before
   exiting.
2. **A startup refusal**: search each file for its own case's break string and exit non-zero rather
   than baselining it, naming the file and the string.
3. **A closing line in the output** — `tree restored to where it started: yes`.

## 9 · A harness fed a truncated copy of the tree fails like a real regression

**Principle: assert the arrival before any gate runs.**

The copy step is `tar --exclude=node_modules --exclude=.git --exclude=public` and nothing else —
never trim by file type for speed. Adding `--exclude='*.png' --exclude='*.jpg'` dropped all 81
images and produced: an empty `img-manifest.js` that was a commit candidate; a leak audit over 54
files instead of 135 that read as success; and 18 P0 console findings on routes the change never
touched. A fourteen-minute run whose every consequence read as a defect in the change under test.

The arrival assertion: re-fold and require the regenerated `img-manifest.js` and `copy-index.js` to
match the committed copies **byte for byte** on an unmodified tree. A generated file that regenerates
differently on a tree nobody has edited is proof the copy is incomplete, and it costs one command.

## 10 · A content scan proves nothing about strings it never read

**Principle: enumerate the corpus and print its size.**

One tone battery built its corpus **per item** and therefore never saw the shared UI block — where
the worst string in the document lived, printed on ten callouts. A human found it by eye.

Two more from the same class:

- One `includes('paused')` check passed against a string in an **inline script** on a folded
  single-file build. Its negation could never have passed, so the check could only ever return a
  false positive.
- A reason-detection regex matching only connectives began flagging correct copy the moment
  rationale moved into its own sentence, and would have pushed the writing back. **When a check
  encodes one way of satisfying a rule and the content legitimately finds another, widen it** — then
  re-calibrate against known-bad to confirm it can still fail.

## 11 · Partition before you report a count as a finding

**Principle: a grep finds a shape; only the partition finds a defect.**

A regex over 215 titles returned 46 conversational headings. **30 of them were quiz stems**, where
conversational framing is what makes retrieval practice work — rewriting them would have damaged the
training while satisfying the request.

Report the partition, and name the sub-populations where the pattern is correct behaviour. An
unpartitioned number carries authority the interpretation has not earned.

## 12 · Strip by blanking, never by deleting

**Principle: any preprocessing before a scan is a coordinate transform, and a finding is a
coordinate.**

Deleting comments to scan source moves every line number after them, so the file and the finding
stop agreeing. Blank instead:

```js
s.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " "))
```

The file keeps its shape, so a reported line number is still a promise. **Calibrate it** by putting
a finding after a long block comment and requiring the reported number to be the real one.

## 13 · Every percentage is a claim about a denominator

**Principle: in any runner with a parallel lane, the sum of check durations is not the pass.**

Summed work divided by wall-clock produced **61 %** for a change worth **18 %**, and reversed a
recommendation the owner had already approved.

Report check-time saved and critical path as two numbers, or report only the one that is true. Where
a figure will drive a priority put to the owner, derive it from the **critical path** before it goes
into the question.

## 14 · A syntax check is not a scope check

**Principle: a script that edits code asserts the property it depends on, not the shape.**

- A script that inserts a declaration must assert the **brace depth** of its insertion point.
  `node --check` parses and does not resolve, so it passed a declaration inserted inside the wrong
  block — and `downloadRosterCsv()` shipped twice with a green parse.
- A substring count is not an idempotence guard. A script guarding on `count(src) == 0 and
  count(dst) >= 1` must first test the **containment relationship**: an insertion keeps its own
  anchor and applies twice; a deletion reports "already" on a tree it has not touched; an empty
  destination side is refused at declaration time.

**Prove idempotence by applying twice and comparing bytes, never by reading the log.**

`badger-drive-images` §7 records only the insertion half — "anchor idempotency to a mark, never to
the anchor" — and that half alone was what shipped the duplicate.

## 15 · A round trip cannot see a field the export drops

**Principle: where the consumer treats absent as "leave alone", a round trip proves acceptance, not
completeness.**

Removing `pronouns` from the export left the round trip **green**: a missing column is a blank cell,
and a blank cell is a no-op to an importer, a PATCH, a merge or a config overlay.

Pair every round-trip assertion with a **completeness assertion on the artefact itself**: enumerate
the fields from the registry that declares them and require each to be present and equal to what was
seeded. Seed with already-normalised values so the normaliser's own work is not read as loss.

## 16 · Any per-item work touching a whole-collection structure is one bug

**Principle: the shape of the curve is a different check from the budget per route.**

One build's page took **15.5 seconds** to open. The cause was not that page: an edit layer wrote its
whole context map to browser storage **once per stamped element**, from inside the loop that walked
them. A page with 934 of them serialised a growing map 934 times.

Every page paid it on every route change; that page was only where it became unbearable. **Every
other route was comfortably under any reasonable budget for weeks.** One line moved: 15.5 s → 0.40 s,
and every other page got faster too.

Generalise it: a 10× input costing 10× is fine; costing 100× is a defect however fast the small case was.

## 17 · A green preview proves the mock, not the backend

**Principle: a mock seeded only with well-formed data cannot catch a malformed-data defect.**

Two screenshots of the same card. In the preview, every row carried an action button and a real
icon. On the live site the same card rendered **no button at all** and a dashed-square placeholder
icon.

One cause, two symptoms: the row's linked record was not resolving, so the icon fell back to a
placeholder and the button — rendered from the resolved destination — was never emitted. The
preview's rows came from a hand-written mock seed carrying valid ids; the live rows were typed by a
human into an admin panel.

The seed must carry at least one row of **every shape the real data actually holds**, including the
degenerate ones a person types into a form.

## 18 · A component reading tokens it does not declare depends on its ancestor

**Principle: reusing it outside that ancestor is a defect until the tokens are re-declared at the
new root.**

**When lifting any component into a dialog, overlay or portal**, list the custom properties its rules
read and confirm each is declared at or above the new mount point. One build reused a training
player's step-dot rail inside a dialog. Its rules resolve `--acc-ink`
and `--acc-tint` from an inline accent on the module header; in a dialog with no header, the CURRENT
dot rendered white on an invalid background and vanished — the one dot that must be visible was the
only invisible one. Every source gate was green and the probe passed. The 390 px screenshot is what
showed it.

## 19 · Eyes catch meaning; scripts catch rules

**Principle: read the screenshots every iteration, do not only capture them.**

Screenshots have caught a scroll arrow rendering in the middle of a hero photo, a contact card's
action link sitting beside a name instead of above it, 250 px of dead space in a stretched card, and
a crop that changed a photo's subject — none of which any assertion found.

## 20 · Newly visible is not new damage

**Principle: a red check has three causes and the report names which.**

A twenty-minute parity check found **seven mis-tiered handlers on its first run**, none introduced
that day. A new check's first run is an audit of everything that came before it; schedule time to
fix what it reports, not only to write it.

The third cause is *deliberately changed*: before running any suite after a behaviour change, grep
the checks for assertions naming the behaviour you changed and invert or retire them in the same
edit. An inverted check keeps its slot and gains a dated comment saying what it used to assert.
Unlabelled, all three read as regression.

## 21 · Three rules that lose their teeth quietly

**Principle: an escape hatch inside a check is the failure the check exists to prevent.**

- **A ratchet's escape hatch.** Where a recorded baseline is the design, a phase that raises its own
  baseline has turned the check into a formality — the escape hatch the ratchet offers is exactly the
  failure it exists to prevent. When a change adds the thing the baseline counts, remove it or fix it
  properly; re-baselining is a third option and it is not one.
- **A comment that asserts a check exists.** *A comment claiming some gate compares them is worth
  less than nothing: it reads as coverage, and it was false.* Verify the check exists, or make it
  true in the same edit.
- **A probe left un-wired.** Choosing not to wire a check into the routine runner is often correct —
  and it leaves a gap that looks exactly like coverage, so the exclusion and its reason go in the
  state record beside the fix.

Beside them, the three causes of a red, spelled out: *new damage* — the change broke it; *newly
visible* — the check is new; *deliberately changed* — the behaviour moved and the assertion did not.

## 22 · A calibration read the gate's own verdict lines as findings

**27 August 2026, `gates/cal_skeleton.mjs`.** It reported 6/7 with all six breaks working. The SK2 case printed
`P2 [SK2] SKEL_SHAPE key "ledger"` in its own `got:` line and was still recorded MISSED. The convention splits a
gate's stdout on a lookahead for `P0/P1/P2` and keeps the blocks containing `[<id>]`. Every gate in the package prints
its findings and THEN its verdict lines, and the verdict lines carry the same assertion ids in square brackets. The
tail has no severity prefix, so it never starts a new block; it glues onto the LAST finding block. The clean control
run therefore appeared to already report SK2, the "did this case add a finding" test was false, and the case fell
through to MISSED while the gate was catching the break perfectly. The same shape was live in
`cal_route_manifest.mjs` and every calibration copied from it.

**Fix:** slice the output at the first line starting with a bracketed capital before splitting, and say why beside
it. A parser that over-reads does not fail — it agrees with itself in the wrong direction, and "the clean tree
already says this" is the one verdict that silently disables a case.

## 23 · A control tree at the reporter's revision separates the runner from the code

**4 Sep 2026, Badger Supports intranet.** An external audit anchored at `304b270` reported `gates/editing.mjs`
72 passed / 5 failed. Driven at `c9cab4b` it gave 77/0 — which reads as a fix until the same gate is driven at
`304b270` itself, in the same environment, and also gives 77/0. 72 + 5 = 77, so the same cases ran. The five
failures (copy/paste, cut, undo, rich formatting, stored rich override) are clipboard and `execCommand`
semantics that vary by headless build. The same control tree proved the opposite for `gates/roundtrip.mjs`: 4
findings at `304b270`, 5 at `c9cab4b` — a real regression. One test separated three findings.

## 24 · Two environments disagreeing about a gate is the finding

**5 Sep 2026.** `gates/editing.mjs` returned 72/5 for the external reviewer, 77/0 for the reply to him, 72/5 for
the internal verification of that reply, and 77/0 three times on Linux `arm64` with Playwright 1.62.1 and
Chromium 151.0.7922.34 — the same two version numbers the verification named. Four measurements, two to two.
The reply had asked the auditor to lower the finding's severity on the strength of its own half of that split,
which is asking the other party to discount their own reproduction. A green run is evidence about the runner
as much as the code, and a passing result feels like proof in a way a failing one does not.

## 25 · Reproduce the defect, then count its instances

**5 Sep 2026.** H-07 — a SPILL flag computed before the team was assigned — reproduced in
`ops/suite_taxonomy.mjs` every run, was accepted, fixed and deployed as `1ebeaa7`. A read-only count against
production afterwards: 26 events, 5 touching SPILL or the training team, **zero** carrying the contradiction. All
five were saved through routes the defect does not sit on — an explicit tick returns at rung 1 of
`normaliseSpill()` before the team rung, and the import path writes the field directly. The failing case was a
new event saved through taxonomy inference, which nobody had done while the bug was live. Severity was argued, a
fix built and a deploy spent before anyone asked how many stored rows carried it.

## 26 · A tab-stop count is two numbers, and the probe is calibrated against an existing measurement

**5 Sep 2026.** The reply to the external review rebutted M-14 with a table headed "signed in, every disclosure
closed", giving `#/admin/links` 610 tab stops at `304b270`. On a pristine tree that screen is **85** stops as it
paints and **610** with its seventy-five disclosures open; `MEASURE-batch6.md`, written the day before, already
said so in words and named the review's figure as the second kind. The reply inverted its own measurement and
used it to tell the auditor he had the attribution backwards, when he did not; two more rows (`#/admin/notice`
113 → 80, `#/admin/contacts` 155 → 22) matched neither count under either rule. The same day, a probe written to
reproduce M-14 excluded every focusable element inside a closed `<details>` as `el.closest('details')` — which for
a `<summary>` returns its own parent — and reported 10 stops where the earlier measurement said 85; the gap was
exactly the 75 summaries. Judging a summary by its ANCESTOR fold reproduced all ten prior figures across two
revisions. It was caught only because an independent measurement existed to compare against.

## 27 · Auditing a site you did not build

**4 Sep 2026, `thebadgerspill.com`.** Asked to reverse-engineer the site from its HTML and CSS: parsing the built
output gave the framework, the Tailwind version and a Cloudflare worker URL. One search returned
`github.com/Badger-Spill/badger-spill.github.io`, public and AGPL-3.0, plus `badger-spill-api` holding the whole
backend — 58 commits, every contributor, unminified sources, the deploy workflow, and a `terms-of-use.astro`
page not linked from the live site. `git log --all --diff-filter=A --name-only` listed four files no longer
present (`server.js`, `Dockerfile`, `docker-compose.yml`, `package-lock.json`); `git show <deleting-commit>^:
server.js` recovered a self-hosted Express service mailing spills through a Gmail app password, which explained
the leftover reverse-proxy setting, a `/status` endpoint that no longer exists and a fully merged `slack`
branch. The 278 px horizontal overflow at 390 px measured by rendering was already the repository's issue #2,
opened 11 January 2024 by the developer who wrote the navigation, still open across two maintainer handovers.
Playwright could not reach the host (`net::ERR_CONNECTION_RESET`, the egress proxy) while `curl` could; the
fetched HTML, its one stylesheet and two images placed under their real `/_astro/` paths and served with
`python3 -m http.server` gave a page Chromium could load, which produced every measurement that mattered.

### The four rules, in full

- **Look for the source before reverse-engineering the build.** One search for the domain plus "github", a look
  at `github.com/<org>`, and the response headers (`server: GitHub.com` on a custom domain means a `*.github.io`
  repo exists) — a public clone returned history, contributors, unminified sources, the deploy workflow and an
  unlinked page that forty minutes on the built output could not.
- **What was removed is the record of why the rest is shaped as it is.** On any repository being analysed rather
  than edited: `git log --all --pretty=format: --name-only --diff-filter=A | sort -u` diffed against `git
  ls-files`, recover with `git show <deleting-commit>^:<path>` (the caret — the file is gone at the deleting
  commit), then `git branch -r` and `git tag` for what the default clone hid.
- **Check whether the project already knows, and make the age of the knowledge the finding.** Search the
  tracker, the TODO comments and the project's own record before writing a defect up; report the match — number,
  date, author, state — and shift the claim from the defect to how long it has survived.
- **A blocked browser is a routing problem, not a reason to stop rendering.** Where headless Chromium cannot
  reach a host that `curl` can, rebuild the fetched pages as a local tree — directory per route with
  `index.html`, assets at their original absolute paths — serve it on `127.0.0.1`, fetch the real images, abort
  font, analytics and captcha requests, and say in the finding that webfonts were absent.
