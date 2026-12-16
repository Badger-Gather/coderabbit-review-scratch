# Lane F4 — a crash is a failure, and a log nobody can forge

**Tree:** `/home/claude/f4`, branch `lane-f4`.
**Base commit: `828e302` — "Base: integration tip 1b527e4".** The brief names `1b527e4` as the
base; that object does not exist in this clone (`git cat-file -t 1b527e4` -> *Not a valid object
name*), and the branch's root commit is `828e302`, whose subject records `1b527e4` as the
integration tip it was cut from. Every patch was therefore cut with
`git format-patch 828e302..HEAD`, which is the same range under the name this tree holds.

**Three commits, in brief order.**

| | commit | item |
|---|---|---|
| 1 | `718c6a4` A director reading a green audit line can trust that the check behind it actually ran. | finding 4 |
| 2 | `221caa4` An operator reading the function log sees one entry per policy report, and nobody on the internet can write a line that looks like one. | finding 19 |
| 3 | `00e408c` When a check goes red, the runner now says which of the three things went wrong, so nobody chases the site over a check that could not start. | brief item 3 |

Patches: `out/f4/patches/` — 3 files.
No site file changed. `repo/` was not touched at all, nothing was refolded, nothing was rebuilt,
and no generated file is in any commit. `MAP.md` was regenerated locally and left uncommitted, as
the brief requires (`MAP OK — wrote MAP.md: 450 tracked files`).

---

## Item 1 — a crash in `gates/rules.mjs` was classified `ok` (finding 4)

### Reproduced, before anything was changed

`gates/rules.mjs` throws inside its own `try` when the folded preview is not where it expects it,
which is the same shape as the finding's own example (a renamed sign-in input, a missing
Chromium, an overlay it has not learned to dismiss). Pointing `BSI_ROOT` at a package root whose
`preview/` is empty produces exactly that:

```
$ BSI_ROOT=<a root with no folded preview> node gates/rules.mjs
the run did not finish — 0 surface(s) had been read when it threw
P1 [crashed] the gate threw while walking the site and stopped early  — "page.goto: net::ERR_FILE_NOT_FOUND …  at /home/claude/f4/gates/rules.mjs:133:12"

1 findings (1 P1, 0 P2)
$ echo $?
0
```

and the runner, on that same tree:

```
$ BSI_ROOT=<same root> node ops/audit.mjs --id=rules
CONTENT  — …
  ok   rules                             983 ms  1 findings (1 P1, 0 P2)
==============================================================================
  1.0 s · 1 clean · 0 with findings · 0 did not run · 0 skipped as broken
1 check ran clean of P0 but printed findings — read the table, not this line: rules (1 findings (1 P1, 0 P2))
$ echo $?
0
```

`ok`, and exit 0, for a gate that had read zero surfaces. None of the content-policy assertions
ran — not the AUDIT/CITE/AI_LABEL scans over every route, not the self-reported-requirement
honesty check, not the way-to-finish rule.

### Fixed

The defect was never in `rules.mjs`. `classify()` in `ops/audit.mjs` is what all 39 registered
rows are reported through, so one bug covered every one of them, and the same hole was open in
`ops/check.mjs`, which runs on every change: `p0 === 0` is true of a crash, and so is
`t.fail === 0`.

- **`gates/_crash.mjs` (new)** — one predicate, `crashOf(out, code)`, and the reasoning for it.
  Two crash shapes, because neither is detectable by the other's evidence: **escaped** (node's own
  uncaught-exception report — a stack frame at exactly four spaces, which no echo in this package
  produces; every runner here indents child output by 5, 6, 8, 11 or 12) and **filed** (the check
  caught its own throw and reported it under the code `[crashed]`, which is the convention
  `rules.mjs` already used; `[crash]` and `[threw]` are heard as the same statement).
- **The exit code is deliberately not a trigger.** `ops/check.mjs`'s own comment (RIG-DEAD-2)
  records that its source checks "set their exit code only when their own tally is non-zero", so
  a non-zero exit there means a check that ran and FAILED. Treating that as a crash would misname
  a real finding, and a word that cries wolf stops being read. Every crash worth catching
  announces itself in the output, and the output is the result.
- **`ops/audit.mjs`** — `CRASHED` is a state of its own, sorted above `FAIL`, printed with its own
  word and its own summary sentence ("*N checks CRASHED — whatever they cover is UNTESTED, never
  passing*"), carrying the tally the check had printed beside the crash rather than instead of
  it, and counted in the exit code.
- **`ops/check.mjs`** — the same predicate at all four places that decided whether a child's
  output meant `ok`: the source-check loop, the gate loop (the tier-1 half of finding 4), the
  suite loop, and the `--browser` branches. The editing branch also read `bad.length === 0` — the
  absence of FAIL lines, which a gate that threw also has — and printed `ok … — no verdict line`
  when there was no tally at all; both are the same class and both are closed.

After, on the same tree as the reproduction:

```
CRASH  rules                            1168 ms  CRASHED — it caught its own exception and filed it under crashed —
       everything it had not reached yet went unchecked, so this is not a clean run  [it had printed: 1 findings (1 P1, 0 P2)]
       P1 [crashed] the gate threw while walking the site and stopped early — "page.goto: net::ERR_FILE_NOT_FOUND…"
==============================================================================
  1.2 s · 0 clean · 0 with findings · 1 crashed · 0 did not run · 0 skipped as broken
1 check CRASHED — whatever it covers is UNTESTED, never passing: rules
$ echo $?
1
```

### Proof — calibrated against every check in the registry, not just `rules`

`gates/cal_crash.mjs` (new, registered as `cal_crash`, dimension `honesty`, tier 2, source).
For **every one of the 39 rows** in `gates/registry.mjs` it puts a stand-in in the place of that
row's file inside a temporary package root, runs the **real** `ops/audit.mjs` at that row with
`--id=<id>`, and requires the verdict the runner prints **under that row's own name**, together
with an exit code that does not disagree with the word.

```
every row in gates/registry.mjs, through the real ops/audit.mjs, in 4 states
  39 rows x (4 verdicts + 3 against this row's own clean run + 1 that the three answers are three different words) = 312 cases

CAUGHT  parity                 healthy=ok silent=DID NOT RUN escaped=CRASHED filed=CRASHED
…
CAUGHT  cal_skeleton           healthy=ok silent=DID NOT RUN escaped=CRASHED filed=CRASHED

35.3 s
cal_crash 312/312 caught
```

The `filed` stand-in is **finding 4's output copied verbatim** from the reproduction above, not a
paraphrase — a stand-in that prints a tidier version proves the runner handles the tidier version.
Every red verdict is compared against the verdict that **same row** gives when its stand-in is
healthy, which is the comparison `gates/honest.mjs` H5 requires: a case that only ever asserts
"this went red" passes against a runner hardcoded to say red.

It touches no tracked file — everything happens in a `mkdtemp` root — so, alone among the
calibrations here, it can leave nothing broken behind if it is killed, and it writes no `.calbak`.
It still answers `--repair` (`repaired 0 file(s) …`), because `ops/audit.mjs` runs `--repair` on
any check it kills and a calibration that answers nothing there reads as one that could not be
repaired.

### Mutation-tested, in both directions

Against copies of the runner, never the real one:

| mutation | result |
|---|---|
| the crash branch deleted from `classify()` | `cal_crash 78/195`, naming every row: *wanted CRASHED and exit 1, got ok and exit 0* |
| `classify()` made to return CRASHED for everything | `cal_crash 78/195`, on the clean-run comparison: *wanted anything but the healthy verdict "CRASHED", got CRASHED* |

(Both were run before commit 3 added the fourth state; the totals are 195 rather than 312 for
that reason.)

And end to end against the real gate: the reproduction above **is** the mutation test for
`rules.mjs` — the same command, the same tree, `ok` before and `CRASHED` after.

### Both halves

Not applicable and worth saying so plainly: this item changes two runners and a helper. No
`netlify/actions/*.mjs` handler and no Mock is involved, so there is no second half to keep in
step. `gates/parity.mjs` is unchanged at 2 findings (0 P0, 0 P1, 2 P2).

---

## Item 2 — an unauthenticated caller could forge lines in the function log (finding 19)

### Reproduced, against the real running function

Not a lift — the actual local rig on port 8904, the actual `/api` endpoint, the actual function
log. Body: the review's own payload, a `blocked-uri` carrying a newline and a fake `csp:` prefix.

```
$ curl -H 'Content-Type: application/csp-report' --data-binary @forged.json http://127.0.0.1:8904/api
HTTP 204
```

what the function log gained:

```
20a4df csp: directive=script-src blocked=x
csp: directive=script-src blocked=https://evil.example page=https://home.badgersupports.org/ page=https://home.badgersupports.org/
```

**Two entries from one report**, and the second is indistinguishable from a genuine one. No
session, no Origin and no `Sec-Fetch-Site` were sent — `fromAnotherSite()` returns false when both
headers are absent, which is exactly the curl case, and the branch sits before any route or tier
lookup.

### Fixed — `netlify/functions/api.mjs`

Escaped **and** shaped, because they do different jobs.

- **Escaped.** Every C0 and C1 control character, DEL, and `U+2028`/`U+2029` become a visible
  `\n`, `\t` or `\uXXXX`. The two Unicode line separators are in there deliberately: they are line
  terminators to a JS parser and to some log viewers, and a source-level reading of "strip
  newlines" would miss them. Backslash and quote are escaped too, or the escaping itself could be
  escaped out of.
- **Shaped.** Each value is written as one quoted field — `directive="…" blocked="…" page="…"` —
  so text that reads like a log prefix is visibly *inside* a value.
- **Capped per field as well as per line**, 600 characters, and the cap is applied while the
  escaped text is being **built** rather than by slicing it afterwards: a slice can cut an escape
  in half and leave a dangling backslash that eats the closing quote. Iteration is by code point,
  so a surrogate pair is never split. Three fields plus labels and quotes is at most 1,831
  characters, which makes the pre-existing 2,048 line cap a backstop; it is kept, and the comment
  says why (the day somebody adds a fourth field is the day it stops being unreachable).

The same body, the same rig, after:

```
c67b51 csp: directive="script-src" blocked="x\ncsp: directive=script-src blocked=https://evil.example page=https://home.badgersupports.org/" page="https://home.badgersupports.org/"
```

One line. The forged prefix is inside a quoted value and cannot be mistaken for an entry.

### Proof — held by a check that runs on every change

`gates/security.mjs` gains a **tenth invariant, `log-forgery`**, and it is the one guard in that
gate that RUNS the code rather than reading it: it lifts the line builder out of `api.mjs` (the
`ops/p16`-`p18` idiom) and drives it with the review's payload plus a CRLF and a `U+2028`, then
asserts

- no control character survives into any line,
- every line matches `directive="…" blocked="…" page="…"` with no unescaped quote inside a field,
- a 60 KB `blocked-uri` cannot write a line over 2,048 characters,
- a 200-report body cannot write more than 5 lines.

The two ceilings are written down **in the gate, by hand, from the contract** — never read out of
the file under test, which would pass whatever that file says.

### Mutation-tested, under its own name

Pointed at the pre-fix `api.mjs` (the version at `828e302`), the gate reports:

```
P0 [log-forgery] a content-policy report from any unauthenticated caller can put a line ending into the function log
     — one POST becomes 6 log entries — "directive=a b c\td blocked=x\ncsp: directive=script-src blocked=https://evil.example…
P0 [log-forgery] a content-policy report's values are not each written as one quoted field, so a forged prefix cannot be told from a real entry

2 findings (2 P0, 0 P1, 0 P2)
```

and `gates/cal_security.mjs` gains the matching case, which breaks exactly the escaping and
nothing else:

```
  ok   log-forgery — the gate notices, under its own code
12 passed, 0 failed
SECURITY GATE OK — all ten guards fail under their own name, and only when broken
```

`ops/suite_safety.mjs`, which already drives this endpoint in both wire shapes, is **181 passed,
0 failed** against a rig on 8904.

### Both halves

**There is only one half, and that is the finding, not an omission.** `/api`'s content-policy
report branch has no Mock counterpart — the Mock inside `repo/assets/js/app.js` has no router and
no CSP branch (`grep -n "csp-report\|policyReport" repo/assets/js/app.js` returns nothing), so
there is no second copy to keep in step. `gates/parity.mjs` is unchanged at 2 findings
(0 P0, 0 P1, 2 P2).

I also read every other `console.*` in `api.mjs` for the same class. Three of them log
`body.action`, which looks body-derived and is not: `api.mjs:936` refuses anything that is not a
key of `ROUTES` before any of them is reached, so the value at those three call sites is always a
known action name. The rate-limiter catches log `e.message`, which is not caller-controlled. The
policy report branch was the only one.

---

## Item 3 — three states, three reports, and a calibration that fails if any two collapse

### What the re-read found

The "did not run" detector was not wrong; it had nowhere to put a crash. Before this lane there
were two states, so a crash could only be filed as one of them:

- an exception that **escaped** was reported as DID NOT RUN — red, and pointing at the wrong
  cause. That is how `rules.mjs` spent six days looking like a gate with nothing to say after the
  walkthrough shipped;
- one the check **caught** was reported as `ok`. That is finding 4.

Commit 1 gave the crash its own word. Commit 3 makes the separation something a calibration can
fail, which is what the brief asks for.

### Fixed

`gates/cal_crash.mjs` gains a fourth stand-in, **`silent`** — a check that prints nothing and
exits 0, which is the `ops/check.mjs` PKG bug where the gate directory resolved one level too high
and five gates printed "ok — clean" without executing. Four stand-ins, three answers, and every
row must now produce **three different words**: each broken state against that row's own clean
run, and silence against both crash shapes. The two crash shapes are allowed to agree with each
other, because they are the same fact.

### Proof and mutation

```
cal_crash 312/312 caught          (39 rows, 4 states, 35.3 s)
```

| collapse | result |
|---|---|
| CRASHED reported as DID NOT RUN | `195/312` — *a check that never started and a check that threw are being reported the same way* |
| silence reported as CRASHED | `234/312` — *got CRASHED / CRASHED / CRASHED* |

### Both halves

Not applicable — a calibration file and no server change.

---

## The final check

The closing message quotes the last three lines of `PORT=8904 node ops/check.mjs` verbatim.

`node ops/audit.mjs --list` behaves: **39 registered checks — 8 at tier 1, 31 at tier 2**, with
`cal_crash` listed under `honesty`.

Every source check in the registry was also run through the changed runner one at a time
(`node ops/audit.mjs --id=<id>`) to confirm the new state introduces no false red:

```
  ok   parity … 2 findings      ok   drift … 52 findings       ok   coverage … 502 uncovered
  ok   inplace … clean          ok   portready … clean         ok   security … clean
  ok   route_manifest … clean   ok   norevert … no findings    ok   honest … 37 findings (0 P0, 31 P1, 6 P2)
  ok   cal_coverage  cal_drift  cal_inplace  cal_norevert  cal_parity  cal_placeholders
       cal_portready  cal_security  cal_route_manifest  cal_crash        (all clean)
  ok   p9_importtidy … 16 passed, 0 failed
 FAIL  suite_taxonomy … 1 assertion failed        (pre-existing — see "Found, not fixed")
 FAIL  placeholders … DID NOT RUN                 (pre-existing — see "Found, not fixed")
```

`gates/honest.mjs` is unchanged at **37 findings (0 P0, 31 P1, 6 P2)**, and `coverage` and
`placeholders` P1 counts did not rise (502 uncovered / 2 P1, both unchanged).

---

## unverified

- **The published path.** Nothing in this lane touches `repo/`, so the published bundle is
  byte-identical, but I did not run `ops/build_public.mjs` for its own sake — `ops/check.mjs`
  runs it, and that run is the only evidence.
- **`gates/rules.mjs` crashing for the reasons the finding actually names.** I made it throw by
  removing the folded preview. A renamed `#in-user`, a missing Chromium, or a new overlay would
  each produce a *different* message inside the same `catch`, and I did not stage those three. The
  classification is driven by the shape of the output, not by the message, and every shape is
  calibrated — but "a timeout at `waitForSelector` is reported red" is inference from the shape,
  not something I ran.
- **The runner's "it needs a server and the rig would not start" branch.** `cal_crash` gives the
  two `server: true` rows a stand-in rig, so what happens when a real rig fails to start is not
  under calibration here. It is unchanged code.
- **A check that catches its own exception, prints neither a stack nor a `[crashed]` finding, and
  then prints a clean tally** still reads green. Nothing in its output distinguishes that from a
  clean run. The way that is closed is the convention (`gates/_crash.mjs` states it), not a
  guess — and no registered check does it today; `rules.mjs` is the only self-catching one and it
  files under `[crashed]`.
- **The tier-1 gate loop's crash branch has not been driven by a real crashing tier-1 gate.** It
  shares `crashOf` with the audit runner, which is calibrated over 39 rows and two crash shapes,
  and `cal_crash` asserts nothing about `ops/check.mjs`. What I have is the shared predicate and
  the reading of the four call sites.
- **Live behaviour of the CSP endpoint on Netlify.** Everything here is the local rig. The
  function log there is Netlify's, and I have not seen it.

---

## Decisions I made for you, and how to reverse each

1. **A crash is its own state, `CRASHED`, rather than being folded into `FAIL`.** I could have
   made a crash a FAIL and satisfied contract rule 9 with three fewer lines. I did not, because
   "the site is broken", "the check is broken" and "the check could not start" are three
   different things to do next, and the whole history of this class is two of them wearing one
   word. *Reverse:* in `ops/audit.mjs`, change the `crash` branch in `classify()` to return
   `state: 'FAIL'`, drop the `CRASHED` arms from the report and the `crashes` list, and remove
   the last case in each row of `gates/cal_crash.mjs`.
2. **The exit code is not evidence of a crash.** Stated above, with the reason. *Reverse:* add
   `code !== 0` as a third arm of `crashOf` — and expect `ops/check.mjs`'s source checks, which
   signal failure that way, to start reporting as crashes.
3. **`cal_crash` uses stand-ins, not the real check files.** Crashing all 39 real checks would
   mean 39 different breaks to write and maintain, several of them in browser gates that take
   minutes each, and none of them would exercise anything the stand-in does not: the runner cannot
   tell one node process from another, which is exactly why one `classify()` bug covered every
   row. The file says so in its own header rather than leaving the claim to be inferred.
   *Reverse:* delete `gates/cal_crash.mjs` and its registry row and write per-gate breaks instead.
4. **`gates/_crash.mjs` is declared in `gates/checks.json`'s `_notRegisteredAndWhy`.** A new
   `.mjs` under `gates/` that is not a check is a new `H1a` finding in `honest.mjs`, and I was not
   willing to raise a count while fixing a false green. The remedy I used is the one H1a's own
   text names. *Reverse:* delete that one entry and accept a 26th H1a finding.
5. **The security gate went from nine invariants to ten**, and the count is restated in
   `gates/registry.mjs`'s `safety` dimension and `ops/check.mjs`'s `safety` heading so the three
   do not drift. *Reverse:* delete the `log-forgery` block from `gates/security.mjs`, its case
   from `gates/cal_security.mjs` (and put `pass === 12` back to `11`), and put the word "nine"
   back in the three places.
6. **The policy report's log line changed shape**, from `directive=x blocked=y page=z` to
   `directive="x" blocked="y" page="z"`. Anybody with a saved grep over the function log will need
   to add the quotes. I judged that worth it: the quotes are what make a forged prefix visibly
   part of a value. *Reverse:* drop the quotes from `logValue`'s return and relax `SHAPE` in
   `gates/security.mjs` — the escaping would still hold, the shaping would not.
7. **I appended one row to `out/f4/CONTRACT.md`** for the 600-character per-field log cap, even
   though nothing inherits it. Reasoning and the row itself are at the end of this report.
8. **I fixed two adjacent false greens in `ops/check.mjs` that no finding named**: the `--browser`
   editing branch reported `ok … — no verdict line` when a gate printed no tally, and judged
   correctness by the absence of FAIL lines. It is the same class as finding 4 in the same file,
   and leaving it while fixing the rest would have read as unfinished. *Reverse:* restore
   `line(bad.length === 0, …)` in that branch.

---

## Found, not fixed

1. **`node ops/audit.mjs --id=placeholders` reports DID NOT RUN, and always has.**
   `gates/placeholders.mjs` ends with `2 P1, 0 P2`, which matches none of the alternatives in the
   runner's `RAN` pattern. Confirmed pre-existing by running the base runner (`828e302`) against
   the same gate: same verdict. It is invisible in normal use because `placeholders` is tier 1 and
   the audit pass never plans it; only `--id` reaches it. The fix is one alternative in `RAN`, or
   a tally line in the gate — but changing `RAN` moves the did-not-run detector for all 39 rows,
   which is precisely the thing this lane's item 3 was told to leave working, so I did not take it
   on the same pass as the classifier.
2. **`suite_taxonomy` fails one assertion**, as its own registry row already says: a defect in
   `netlify/actions/events.mjs` where the SPILL mark is computed one line before the team it reads
   is assigned. Not this lane's file.
3. **`gates/_calbak.mjs` and `gates/_calfp.mjs` are H1a findings in `honest.mjs`** for the same
   reason mine would have been — helper modules under `gates/` that are not checks. Two of the 25
   H1a findings would go away by adding two entries to `_notRegisteredAndWhy` beside the one I
   added. I did not, because it changes another check's numbers in a five-lane batch and the two
   files are not mine to speak for.
4. **`editing`, `ux3`, `p9_importtidy` and `suite_taxonomy` still declare no calibration** —
   `honest.mjs` H3d, unchanged. `cal_crash` calibrates the *runner's* verdict for those rows; it
   does not calibrate what they check.
5. **`docs/CHECKS.md` describes two outcomes for a check ("did not finish" / "found nothing") and
   the runners now report three.** Nothing it says is now false, but it does not mention
   `CRASHED`. `docs/` is not in this lane's ownership, so I left it; one sentence in the "three
   rules that decide whether green means anything" section would close it.
6. **Two lanes' `ops/dev.mjs --seed` rigs were left running on this machine** (cwd `/home/claude/f5`
   and `/home/claude/f2`) while this lane worked, and an earlier run of `ops/check.mjs` here on the
   default port 8899 had `ops/suite_safety.mjs` die on an undici socket error. Re-run alone on
   port 8904 it is 181 passed, 0 failed. Not a defect in the tree; worth knowing before anyone
   reads a red suite from a shared machine as a finding.

---

## The row appended to `CONTRACT.md`

```
Policy-report log field · 600 characters, escaped, per value (three values a line, five lines a
request, 2,048 characters a line) · `netlify/functions/api.mjs` (lane f4 · finding 19) ·
4 September 2026. It caps what an UNAUTHENTICATED body may write to the function log, not what
anybody may store, so no feature inherits it — the row is here because contract rule 10 is now
enforced by a tier-1 check (`gates/security.mjs`, guard 10, code `log-forgery`) and any other lane
that logs something off an unauthenticated body will meet that check rather than this sentence.
```

No limit already in `CONTRACT.md` was changed, raised or hit. The 1 MB request-body ceiling
applies to the policy-report branch as it did before (the branch sits below it), and the
anonymous-request limiter still counts this endpoint — `checkRate({ action: "cspReport" })` is
untouched.
