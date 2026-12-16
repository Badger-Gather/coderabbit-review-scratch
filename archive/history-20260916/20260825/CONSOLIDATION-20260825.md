# What the checking machinery could be — measured, 25 August 2026

Everything below is measured on the fixed tree in a two-core container. Where a number could be
distorted by other work on the machine, it was re-run on an idle one and both are given.

---

## The shape of the problem, in three numbers

| | |
|---|---|
| Checks in the register | **35** — of which **16 are checks of checks** |
| A full pass | **46 minutes** |
| Its declared ceiling | **5 minutes** |

The ceiling is real: it is written down, in the file that holds the budgets, as ten seconds for the
reflex tier, ninety seconds for the everyday check, and three hundred seconds for the full pass.

**Nothing reads those numbers.** The runner that used to enforce them was rewritten in August and
its own header says the budget enforcement was removed. The numbers were left behind. So the
everyday check is three times over a ceiling nobody applies, and the full pass is nine times over.

This is the same failure the project already paid for once: a budget script existed for days, set a
limit, opened by declaring that a rule in a document is advisory and this is not — and was called
from nowhere, so the thing it measured sat at 212% of its budget unnoticed.

---

## Where the 46 minutes actually go

| | Seconds | Share |
|---|---|---|
| The checks | 1,478 | 53% |
| The checks that check the checks | 1,306 | **47%** |

And within that, one check dominates everything:

| Check | Seconds | Share of the whole pass |
|---|---|---|
| The accessibility check | **1,130** | **41%** |
| Five calibrations, ~300s each | 1,329 | 48% |
| Everything else — twenty-one checks | 325 | 12% |

**Twenty-one of the twenty-seven checks in the full pass finish in five and a half minutes
between them.** Six checks are the other forty.

---

## A thing I expected to find, and did not

The runner splits its work by asking whether a check opens a browser. Seven calibrations rewrite
the shared preview file, and all seven are marked as not opening a browser — so they run **six at a
time, in parallel**, against the runner's own written rule that nothing may rewrite that file while
something else is reading it.

I expected that to be corrupting results, and measured it. It mostly is not:

| Check | In the full pass | Alone, idle machine |
|---|---|---|
| Editable text | 309 s · 3 of 6 | 314 s · 3 of 6 |
| Page integrity | 314 s · 4 of 5 | 313 s · 4 of 5 |
| Quiz | 166 s · 3 of 7 | 297 s · 3 of 7 |
| Round trip | 304 s · 3 of 5 | 311 s · 3 of 5 |

Three of four are identical in result and in time. The round-trip check reported **1 of 5** in one
contended run and 3 of 5 in two others — so the race is real and it fired once, in the observations
I have. It is worth closing because a race is a race, not because it is currently costing anything.

**The calibrations are not slow because they collide. They are slow because each one breaks its
subject five to seven times and drives a whole browser check after every break.** Three hundred
seconds is what six browser runs cost. No amount of scheduling changes that.

---

## The one change that matters

> **Run a calibration only when the thing it calibrates has changed.**

A calibration answers a question about a *check's source*: if I break this, does the check notice,
under the right name? That answer cannot change while the check and the break both sit still. Today
it is recomputed from scratch on every pass.

Record the calibration's verdict against a fingerprint of the check's source and its own source.
On the next pass, if neither has moved, print **"calibrated at ‹fingerprint›, unchanged"** — a
sentence with a fact in it, not a silence, which is the whole standard this harness holds itself to.

This is not an invention. It is what Google did to make mutation testing affordable across their
codebase: rather than making the analysis faster, they narrowed *when it runs* — one mutant per
line instead of all of them, only on lines already covered, suppressed in contexts that cannot
produce a useful result, and surfaced at review time rather than on a schedule. Their measured
result was that 70% of high-priority bugs were coupled to a mutant, at a fraction of the naive
cost. The broader industry name for the same move is test impact analysis, and every mature runner
now ships some form of it.

**What it buys here:** a session that does not touch `gates/` — which is most sessions — runs the
full pass in about **twenty-five minutes instead of forty-six**. A session that edits one check
pays for that one check's calibration and nothing else. A session that edits five pays what today
costs on every run regardless.

**What it costs:** the fingerprint must include everything a calibration's answer depends on — the
check's source, the calibration's own source, and the specific anchors it breaks. Get that set
wrong and a stale green survives a real change, which is worse than the current waste. It is the
one part of this that has to be built carefully rather than quickly.

---

## The second change

> **Split the accessibility check.**

It is 1,130 seconds — 41% of the pass, and 76% of everything that is not a calibration. Even after
the change above, it remains the single longest thing in the harness by a factor of three. It walks
71 addresses in one process; nothing about that requires one process.

This one retires nothing and adds nothing. It is the difference between a twenty-five minute pass
and a ten minute one.

---

## Four smaller consolidations

**Schedule on what a check *writes*, not on whether it opens a browser.** One field in the
register. The runner's comment already names the right constraint — it is the code underneath that
reads the wrong flag.

**Enforce the three budget numbers, or delete them.** Three numbers nothing reads are worse than no
numbers, because they read as a control. Wiring them is a few lines; deleting them is one. Either
is an improvement on today.

**Collapse sixteen calibration rows into one.** The register carries nine categories, and one of
them — "the checks that audit the checks" — holds eighteen of the thirty-five entries. Reported as
one row that names its per-check results, the register goes from 35 entries to 20 and the pass's
report from 27 lines to 12. Nothing is lost: the detail moves from the summary into the row.

**Forty-one declared exemptions.** Each is a written reason for something a check does not cover,
which is exactly the right way to record a gap — but forty-one of them is a second inventory, and
nothing re-reads them to ask whether the reason still holds. Worth one pass to see how many name a
file or a screen that has since moved.

---

## Outside the gates

**The instruction file is in good shape.** Anthropic's own guidance is to ask of each line
*"would removing this cause Claude to make mistakes?"* and to cut everything else, and the
community ceiling that has settled out is about 200 lines — past that, adherence drops quietly,
starting with the rules nearest the bottom. This project's file is **73 lines**. It does not need
pruning.

**The session-start reading budget is healthy** — 6.0 KB against a 16 KB ceiling, and that ceiling
*is* enforced, by a checker wired into the everyday run. It is the one budget in the project that
works, and it is the model for fixing the other three.

**The strongest single recommendation in Anthropic's guidance is already how this project works:**
give the agent a check it can run, and have it show the evidence rather than assert success. The
harness here is unusual in how seriously it takes that. The problem is not that it is wrong-headed;
it is that it has no mechanism for deciding when a check has earned its place, and forty-six
minutes is what that looks like after four months.

---

## What I would not do

**Do not delete calibrations to save time.** They are the reason this project found, in one night,
that five checks had been dead for six days and that the runner was misreporting eleven more. The
cost is real and the answer is to stop recomputing them, not to stop having them.

**Do not add a check to catch any of this.** The project's own rule is that nothing new goes in
without something coming out, and every item above either removes work or replaces a number that
nothing enforces.

---

## Sources

- [Best practices for Claude Code — Anthropic](https://code.claude.com/docs/en/best-practices)
- [Claude Code Best Practices: The Official and Community-Tested Guide for 2026](https://thepromptshelf.dev/blog/claude-code-best-practices-2026/)
- [Does mutation testing improve testing practices? — Petrović et al., ICSE 2021 (Google)](https://homes.cs.washington.edu/~rjust/publ/mutation_testing_practices_icse_2021.pdf)
- [How to Audit a Bloated Test Suite](https://tayyabakmal.com/blog/audit-bloated-test-suite-redundant-tests/)
- [Test impact analysis: automatically run affected tests only](https://symflower.com/en/company/blog/2024/test-impact-analysis/)
- [Is Mutation Testing Worth the Runtime? Where It Pays Off](https://www.richard-seidl.com/en/podcast/mutation-testing/)
