# Overnight handoff — Badger Supports intranet, night of 5–6 September 2026

**Runtime: Claude Code, on Nicholas's Mac, in this repository.** Not a Cowork session and not the
device bridge. The bridge cannot push, its git writes report success for adds that never landed,
and every command there dies at 120 seconds — which is why `gates/ux3.mjs` is still unmeasured.

**The interpretation being executed, stated up front so it can be corrected in one glance:** clear
the four queues that are agent work, take the reversible option at every fork, commit each pile on
its own, push nothing, and leave a morning report whose every claim sits above the command output
that proves it.

Read `docs/audit/2026-09-05/HANDOFF-20260905.md` first for where the project stands. This file does
not restate it.

---

## 1 · The three stop rules

Stop dead, leave the tree clean at the last good commit, write the morning report:

1. **Anything that reaches a member, spends money, changes DNS, or deploys.** No `git push`, ever,
   in this run. Local commits are fine; publishing is Nicholas's, in person.
2. **A decision with no reversible option.** Deleting stored content, merging two things whose
   wording differs, changing a permission tier, rewriting pushed history. Park it, name it, carry on
   with what it does not block.
3. **`npm run check` fails twice, or two consecutive piles fail their own check.** Stop and write
   down what was tried.

Everything else: make the call, log it in one line, keep going.

## 2 · The guardrails, and why these and not more

Anthropic's published guidance for unattended runs reduces to four things, and this repository
already has three of them built. **Use what exists. Do not build a second one.**

| The practice | What it is here |
|---|---|
| **Give the agent a check it can run** — the difference between a session you watch and one you walk away from | `npm run check`, which must end `everything passed`; the pre-commit hook, which refuses rather than warns; the pre-push hook, which rebuilds MAP.md and refuses if it changed |
| **Show evidence, not assertions** | Every claim in the morning report sits above the pasted output of the command that proves it. The negative claim needs this more than the positive one — nothing inside a session contradicts "nothing was pushed" |
| **An adversarial reviewer in a fresh context** | Only for pile 3, the code pile. The reviewer sees the diff and the criteria, not the reasoning |
| **Manage context** | `/clear` between piles. They are unrelated; carrying pile 1 into pile 3 is the kitchen-sink failure |

**The over-engineering rule, and it is a real risk in exactly this shape of run.** Anthropic's own
warning: *"A reviewer prompted to find gaps will usually report some, even when the work is sound,
because that is what it was asked to do. Chasing every finding leads to over-engineering: extra
abstraction layers, defensive code, and tests for cases that can't happen."* So:

- **The reviewer is told to flag only gaps that affect correctness or a stated requirement.**
  Everything else is optional and gets left.
- **No new script, gate, hook or file unless the pile cannot be done without one.** Prefer editing
  what exists. Nicholas's standing rule is remove before adding, and a review that adds and removes
  nothing has not been run — name what came out.
- **A fix that has grown past the defect is the wrong fix.** Park it, write the one paragraph saying
  what it would take, move on.
- **Do not read `QUEUE.md` whole.** It is 148 KB. `grep -n '^## ' QUEUE.md` is the index.

Auto mode's classifier is a backstop, not a permission: Anthropic measures a 17% false-negative rate
and states plainly it is not a replacement for human review on high-stakes work. The three stop
rules above are what actually holds.

## 3 · Pile 0 — the probe that runs first, because two piles depend on it

**Establish where the live skill files are before touching pile 1.** Skill files synced from the
account are a read-only cache in some runtimes: editing them changes nothing and the run would spend
its night writing into a void.

```bash
ls -la ~/.claude/skills/ 2>/dev/null | head
find ~/.claude -maxdepth 3 -name SKILL.md 2>/dev/null | head -5
grep -rl 'name: badger-intranet-framework' ~/.claude 2>/dev/null
```

**If the live, writable copy cannot be identified, pile 1 stops there** and its distillation is
written to `docs/audit/2026-09-06/DISTIL-<skill>.md` instead — one file per skill, each holding the
exact lines to add and where. That is a deliverable Nicholas can apply; a silent no-op is not.

## 4 · The four piles, in order

Commit each pile separately. `/clear` between them.

### Pile 1 — 47 OPEN observations, distilled

`skill-observations/log.md`, 261 entries, 47 marked OPEN. By owning skill: 20
`badger-intranet-framework`, 7 `unrouted`, 5 `unattended-run-protocol`, 5 `audit-rig`, 4
`master-prompt-writer`, 3 `bss-intranet-copy`, 1 each `skill-loop`, `netlify-backend-local-first`,
`badger-intranet-design`.

Four dispositions, and closing must stay cheap: **ACTIONED** (a skill changed) · **FOLDED** (an
instance of a principle already held — quote the covering line verbatim from the live file, one
line, no edit owed) · **DISCARDED** (did not generalise, one line why) · **OPEN** (genuinely owed).
**Later beats earlier**: where two findings contradict, the higher-numbered one wins.

On a real backlog roughly a third closed as FOLDED. **Expect that, and do not manufacture edits to
avoid it** — a folded entry is the loop working, not the loop failing.

The principle goes in the SKILL.md body with a six-to-ten-word evidence hook; the case narrative
goes to that skill's `references/cases.md`. Nothing that reads as a changelog, a version note or a
maintainer note goes in a body.

**Check:** every OPEN entry is now one of the four dispositions, the counts are reported, and every
skill file still parses — `python3 scripts/quick_validate.py <skill-dir>` where that script exists.
**Known defect to fix in passing:** `master-prompt-writer`'s SKILL.md still says a time estimate is
*"mandatory, no exceptions"*, citing a 3 August instruction. Nicholas reversed that on 14 August and
re-confirmed it on 28 August, and it is now an account preference: **no time estimates, of any kind,
anywhere.** Cut that paragraph.

### Pile 2 — the observation-log fork

Eight `log.md` files under `Badger Supports (2)`. **Two are live and six are repository copies:**

| entries | file |
|---:|---|
| **261** | `BSS Intranet Transfer v23/skill-observations/log.md` — live, this repo |
| **178** | `Admin/skill-observations/log.md` — live, a different workstream |
| 225 | `BSS Intranet Transfer v23 copy 4/…` |
| 201 | `BSS Intranet Transfer v23 copy 3/…` |
| 194 | `BSS Intranet Transfer v23 copy 2/…` |
| 190 | `BSS Intranet Transfer v23 copy/…` |
| 31 | `Admin/_rp-main/…` and `Admin/_rp-base/…` |

**Measured, so the merge is not guessed: the two live logs share zero observation titles.** The
Admin log's highest number is 177, this one's is 261 — so numbers 1 through 177 name two different
findings, and a bare "Observation 143" is ambiguous today.

The reversible move is **not** to renumber either file. Renumbering breaks every reference already
written. Instead: give each log a prefix declared in its own header (`INT-` and `ADM-`), write a
one-screen `skill-observations/README.md` in each saying which log is which and that a bare number
is ambiguous, and record in both headers that the six copies are snapshots and not to be appended
to. **Numbers once used stay used.**

**Check:** neither live log lost an entry — compare `grep -c '^### Observation'` before and after,
in the report. Any log shorter than it started is a failure, not a tidy-up.

### Pile 3 — the code pile: the brace, and the .ev-adm comments

**The brace, measured here: `repo/assets/css/intranet.css` has 2,800 `{` against 2,799 `}` across
7,528 lines.** The reading in the handoff is that it is a brace inside a string or comment. That is
also what "harmless" meant about `components.css:2908`, which turned out to be suppressing a rule.

**Measure it the way that one was caught: diff the live rule listing, not the file.** Load the
folded preview in a real Chromium, walk `document.styleSheets` for `intranet.css`, count
`cssRules`, then compare against a copy with the suspect brace removed. A changed count is a
suppressed rule; an unchanged count closes the item. Record the number either way.

**The `.ev-adm` comments are already resolved and need reading before acting.**
`components.css:2831` carries a note dated 5 September saying the rules were removed because the
class was never in the markup — the screen is built with `.ev-admin` — and that the notes below stay
because the reasoning is about how All Events looks now. **Confirm that note is accurate and close
the item; do not delete his quoted notes.**

**Check:** `npm run check` ends `everything passed`, and the ratchets at `eb78487` do not rise —
coverage 267 P1, placeholders 2 P1, drift 15 P1, parity 0 P1 / 2 P2. Then an adversarial review of
the diff in a fresh subagent, told to flag only gaps affecting correctness or a stated requirement.

### Pile 4 — H-03's four ux3 run identifiers

`gates/ux3.mjs` walks 66 routes at four widths — 264 screen measurements — which is why it exceeded
the bridge's 105-second ceiling. On the Mac it has no ceiling.

Drive it to completion and record, for each figure the auditor reply cites — **76, 77, 75 and
62** — the revision, the environment and the transcript. The current figure at `eb78487` is 62
findings, of which 22 are known false positives: twelve `rf-arrow` items built
`tabindex="-1" aria-hidden="true"` at `app.js:25535` and `:25540`, and ten on `#/area/*` where the
gate misreads white-on-charcoal.

Write the result to `docs/audit/2026-09-06/H-03-run-identifiers.md` and add one paragraph to
`docs/audit/2026-09-05/REPLY-to-external-review-20260905-v2.md` §7 replacing the sentence that says
the identifiers are not yet published. **That reply has been pushed, so the edit is a new commit,
never a rewrite of `7167f6d`.**

**Check:** four figures, four named runs, and the gate's own total pasted under each.

## 5 · The delegated-decision log

Every question that would have been asked becomes three fields in
`docs/audit/2026-09-06/DECISIONS-overnight.md`, written as the run goes, not at the end:

```
### <the decision, one line>
Basis: <which document, prior ruling or precedent — quoted>
Reverse: <the exact command or edit that undoes it>
```

A decision with no reversal line is a stop-rule item, not a delegated decision.

## 6 · The morning report

`docs/audit/2026-09-06/MORNING-20260906.md`. Its shape:

- **The interpretation that was executed**, first line, so a wrong reading is caught in one glance.
- **Per pile: what now works, in one sentence, and the check output pasted under it.**
- **Counts, not adjectives.** Observations by disposition. Rule listings before and after. Entries
  per log before and after. Findings per gate.
- **What was removed.** Required, not optional. A pass that removed nothing did not happen.
- **What was parked**, each with the one line saying what it would take.
- **The state of the tree, read from the tree**: `git --no-optional-locks status --porcelain`,
  `git log --oneline @{u}..HEAD`, and `git reflog show origin/main | head -3` pasted verbatim under
  the sentence that says nothing was pushed.
- **Three to five numbered things for Nicholas**, each one thing he does and where it is.

No time estimates, anywhere, including in the report. Describe work by what it is and what it
depends on.

## 7 · The commands

```bash
cd "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
git rev-parse HEAD                  # stamp it; the working copy has been checked out twice mid-session before
npm run check                       # tier 1 — must end "everything passed"
node gates/ux3.mjs                  # pile 4; no ceiling on the Mac
node gates/roundtrip.mjs | tail -1  # expect 4/12 findings at HEAD's contact fix, read the line
grep -n '^## ' QUEUE.md             # the index; never read the file whole
git --no-optional-locks status --porcelain
```

**Two runtime facts worth carrying:** `git status` through the bridge leaves a `.git/index.lock`
that the bridge cannot delete — irrelevant on the Mac, relevant if any part of this run is handed
back to a Cowork session. And a commit touching only `docs/`, `MAP.md` or `skill-observations/`
triggers no paid build: `netlify.toml:29` watches `repo ops netlify netlify.toml package.json
package-lock.json` and nothing else.
