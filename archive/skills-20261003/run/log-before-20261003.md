# Skill Observation Log — Badger Supports Intranet (prefix `INT-`)

Append only. Numbers once used stay used. Every entry carries a **Skill:** line (or the literal
`unrouted`), because the standing instruction filters on that field and an entry without one is
invisible rather than merely deprioritised.

> ## TWO LOGS SHARE THIS NUMBER RANGE — CITE WITH A PREFIX
>
> This is the **live** log and the only one to append to. Cite its entries as `INT-<n>` (`INT-143`),
> or as the number with its title. A bare "Observation 143" is ambiguous: an older lineage lives at
> `Admin/skill-observations/log.md` (prefix `ADM-`, numbered 1–177 with 153 used twice, closed to
> appends 26 Aug 2026), the two share no titles, and so `143` names a different finding in each.
> Neither file is renumbered, ever — every reference already written would break.
>
> Six other `skill-observations/log.md` files under `Badger Supports (2)` are **snapshots of this
> file** taken between 19 and 28 Aug 2026: four Finder copies of this repository at 190, 194, 201 and
> 225 entries, and two stale worktrees under `Admin/` at 31. Measured 6 Sep 2026: every one is a
> strict prefix of this log, same numbers, same titles. **Do not append to a snapshot.** `README.md`
> beside this file lists them by path.
>
> Lineage: a note here dated 9 Aug 2026 called the other log canonical and asked for this one to be
> renumbered into it. That log closed on 26 Aug 2026 with the opposite ruling, and the prefixes above
> replace the renumbering. Recorded 6 Sep 2026.

### Observation 1: a 200 is a proxy; whether anything paints is the thing
**Status:** ACTIONED
**Date:** 2026-08-10 · **Session context:** intranet ten-item session · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** verification
**Issue:** Item 1a asked for a measured Instagram embed height. A cheap reachability check
(`curl -o /dev/null -w "%{http_code}"`) returned 200 and was taken as "the embed works, go measure
it". It does not work: the same endpoint sends `x-frame-options: DENY`, so nothing ever paints in a
frame. The implementer found it only because the brief forced it to look at what Instagram actually
RENDERS rather than what it answers. Half a dispatch was budgeted against an embed that cannot exist.
**Suggested improvement:** the framework skill's "Verifying" section already says *"Measure the thing
the person experiences, not the proxy that is easy to count."* Add the third-party-embed instance
under it by name: **a status code is a proxy for a third-party embed; the headers that govern framing
(`x-frame-options`, CSP `frame-ancestors`) are the thing.** Check those before budgeting any work
that depends on an embed rendering.
**Principle:** when a dependency is external, the cheapest check available is almost always a proxy
for the thing you care about, and the gap between them is where the wasted work lives.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 2: a ruling with an "if" in it needs its else-branch written into the brief
**Status:** FOLDED
**Date:** 2026-08-10 · **Session context:** intranet ten-item session · **Skill:** skill-router · **Type:** open-source · **Phase-Area:** decision-capture
**Issue:** The owner answered a question off-menu: *"If it is in the training content just use a
random name."* The brief quoted the ruling AND spelled out what to do when the condition was false
(stop, change nothing, report it as a question). The condition WAS false — the name turned out to be
an attribution, not training content — so the else-branch is the branch that actually executed. Had
the brief quoted only the ruling, the implementer would have put a fictional name on a real
attribution and stated something false about who the organisation's advisor is.
**Suggested improvement:** in skill-router's "Ask, never make him type" section, under the free-text
rule ("Free text outranks every option… mine it for embedded requirements"), add: **a free-text
answer containing a conditional is TWO instructions, and the else-branch is the one nobody writes
down. Carry both into the work, and if the else-branch is "stop and ask", say so explicitly.**
**Principle:** a conditional instruction quoted without its else-branch is an instruction to guess,
and the guess surfaces as confident wrong output rather than as a question.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 3: the orchestrator's own targeted read is not a violation of the no-source rule
**Status:** ACTIONED
**Date:** 2026-08-10 · **Session context:** intranet ten-item session · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** orchestration
**Issue:** The orchestrated build loop says the orchestrator does not read source files. Followed
literally, two real defects would have shipped unseen: `sanitizeHTML()` drops every attribute except
`href`, which will silently kill the AI policy's new `<div class="ai-sub">` indentation the first
time a director saves that document — and the exact dispatch that arms it (parameterising the admin
notice actions) is already queued as the next item. Neither implementer had any reason to open that
file; the defect lives in the SEAM between two dispatches, which is precisely the thing only the
orchestrator can see. Four greps and one 20-line read found it.
**Suggested improvement:** amend the framework skill's orchestrated-build-loop section. The rule's
purpose is context economy — "everything you paste into a dispatch stays resident" — not ignorance.
Add: **a targeted read at the seam between two dispatches is the orchestrator's job, not a breach of
the split. Read to find what no single dispatch could see; never read to do an implementer's work.**
**Principle:** a rule written to protect a budget will, read literally, also forbid the one activity
that only the budget-holder can perform. Name the exception when you write the rule.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 4: "measured" figures in a same-day document were wrong twice in one item
**Status:** FOLDED
**Date:** 2026-08-10 · **Session context:** intranet ten-item session · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** documentation
**Issue:** The handoff prompt stated 29 `edbh` and 4 `edth` call sites and a 6,823-row / 32-tab
export baseline, all presented as measured. A fresh AST parse gave 32 and 5; the export gave 6,824
rows across 33 tabs. Four numbers, four wrong, in a document written the same day as the measurement
and by the session that took it. The brief happened to say "CHECK IT, do not copy it" — which is the
only reason the error surfaced instead of propagating.
**Suggested improvement:** the framework already says *"Never write a gate count, a timing or a
calibration figure into prose — write the command that produces it."* Strengthen the scope: it
currently reads as being about STALE figures. **Same-day figures written by the session that measured
them are equally unsafe** — the failure here was transcription, not decay. Every numeric claim in a
brief carries "measure it, do not copy it" or it carries the command.
**Principle:** a number's age is not what makes it unreliable; the hop between measuring it and
writing it down is. Freshness buys nothing against a transcription error.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 5: prose passed through a shell argument was silently truncated, and the writer reported a clean write
**Status:** ACTIONED
**Date:** 2026-08-09 · **Session context:** intranet colour-and-type session · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** tooling
**Issue:** `BUILD-STATE.md`'s state block was updated by handing three long prose strings to a Python
script as `bash` arguments. Two spans of that prose were wrapped in backticks. Command substitution
fired inside the double-quoted shell arguments, bash printed `corrections: command not found` and
`font:: command not found` to stderr, and those two spans reached the script as EMPTY STRINGS. The
script had assertions for lost history, the twelve-line ceiling, and content moving outside the
markers. It passed all of them and reported `wrote: 11 machine-read lines, byte delta +4186`. The
corruption was found only by grepping the written file for one of the eaten phrases.
**Suggested improvement:** in the framework skill's orchestrator rules, beside "any orchestrator
script that rewrites a structured doc parses the result and bounds the byte delta BEFORE writing":
**never pass prose through a shell argument — put it in a file the shell never parses.** And add the
matching assertion to the writer: a script receiving text must refuse an argument that arrived empty,
or that lost a substring the caller declared it would contain.
**Principle:** a validator can only refuse what it can see. Every assertion in that script was about
the file's STRUCTURE and the damage was to its CONTENT, so a green run was not evidence about
anything the run cared about. When a transform can lose content silently, at least one check must be
on the content itself — the cheapest being "the output still contains this exact phrase I sent in".

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 6: a filename was read as an identity, and it was a name collision
**Status:** ACTIONED
**Date:** 2026-08-09 · **Session context:** intranet colour-and-type session · **Skill:** skill-router · **Type:** open-source · **Phase-Area:** planning
**Issue:** The task was "the deferred Wave 1 and Wave 2 of the UI audit". `ops/sdd/` already held
`WAVE1-brief.yml`, `WAVE1-report.yml`, `WAVE2-A-*` and `WAVE2-B-*`, all marked complete. Read by
filename, that says the work is done. It is not: those five files are the 8 August OVERNIGHT QUEUE's
own wave numbering, and each brief names its real source on line 2 (`queue_item:`). Only
`WAVE3-COPY` descends from the UI audit — so `WAVE3` and `WAVE3-COPY` are two unrelated tasks five
characters apart. A read-only investigation dispatched BEFORE the first brief settled it in one pass,
by reading line 2 of each brief instead of the filenames.
**Suggested improvement:** add to the router's pre-flight: **when prior artefacts share a naming
scheme with the current task, confirm identity from inside each file, never from its name** — and
give new work a deliberately non-colliding id (this session used `WAVE1-COLOUR`, not `WAVE1`),
stating the collision in the brief so the next reader is not caught by it either.
**Principle:** a filename is a claim about a file, made by whoever created it, usually in a hurry, and
nothing keeps it true. Identity lives in the content. This project already has the rule for one file
— `ops/sdd/ledger.md` opens "the first line is this file's identity" — and it was written for exactly
this failure and never generalised to the directory around it.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 7: a mutation test that stayed green in one check and went red in another WAS the finding
**Status:** FOLDED
**Date:** 2026-08-09 · **Session context:** intranet colour-and-type session · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** verification
**Issue:** WAVE1-COLOUR's brief required a deliberate break of one CSS alias. The probe went red under
the right name. The 90-shot screenshot walk stayed GREEN — because that task only DECLARED the role
layer and nothing in the stylesheet consumed the tokens yet. The implementer reported the split
rather than reporting a clean sweep. The next task shipped tokens that ARE consumed and its identical
mutation went red in both, which is what proved the difference. Had the first result been written up
as "mutation test passed", the distinction between a declared token and a wired one would have been
invisible, and a later session would have trusted the screenshot walk to catch a class of regression
it structurally cannot catch.
**Suggested improvement:** the framework's "Run a mutation check before you finish" rule already says
the check must fail UNDER THE RIGHT NAME. Extend it: **report which checks went red AND which stayed
green, and explain every one that stayed green.**
**Principle:** a mutation test measures the CHECKS, not the code. A green result under a real break is
not a failed experiment — it is the experiment succeeding and telling you that check does not reach
that thing yet.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 8: a stale source document was left wrong on purpose, and corrected only in the brief
**Status:** ACTIONED
**Date:** 2026-08-09 · **Session context:** intranet colour-and-type session · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** orchestration
**Issue:** `UI-AUDIT-BRIEF-20260808.md` was re-measured and NINE of its figures were wrong, two of
them in ways that would have sent an implementer to edit a file containing none of the relevant code
(it warns that `gates/rules.mjs` reads `--evT-*` live; that file contains zero occurrences). The
obvious move is to fix the document. It was deliberately NOT fixed: editing it would have put a large
non-code document on an implementer's `files:` list, and a half-corrected authority is worse than a
wholly stale one. Instead the brief carried a `corrections:` block — each entry stating the claim, the
measured truth, why it matters and what to do — plus one line saying the brief wins on conflict.
**Suggested improvement:** promote `corrections:` to a named brief pattern in the framework skill,
beside the report schema: **when a source document is stale, correct it in the brief and say the brief
wins; do not edit the source mid-run.** Require the handoff to name where the corrections live, or the
next session re-derives all nine from scratch.
**Principle:** the fix for a wrong document is not always to make it right. Two authorities disagreeing
is worse than one authority known to be wrong, and a correction block keeps the count at one.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 9: a case-insensitive short-hex search invented three sites that do not exist
**Status:** FOLDED
**Date:** 2026-08-09 · **Session context:** intranet colour-and-type session · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** verification
**Issue:** Verifying that `#fff` had been retired, an unanchored case-insensitive search reported 3
remaining sites and briefly read as a regression introduced by the previous dispatch. There were
none: `/#fff/gi` matches the first four characters of every longer hex value, so `#FFFBF0` and
friends counted as hits. Re-running with a trailing `\b` gave 0, and the pre-edit tree gave 0 too,
which is what proved nothing had regressed.
**Suggested improvement:** in the framework's search habits, beside "when a search comes back empty
that has told you about your search terms": **a short token that is a prefix of longer valid tokens
needs an explicit boundary, and a count that changes between two spellings of the same question is
the search being wrong, not the tree.** Anchor hex searches with `\b`; state the pattern beside the
count.
**Principle:** the existing rule covers the empty result. The opposite failure — a search that returns
MORE than exists — reads as a real regression and is more expensive, because it sends someone to
undo work that was correct.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 10: a red verdict is never a handoff state, even when the implementer is right about why
**Status:** FOLDED
**Date:** 2026-08-10 · **Session context:** intranet five-dispatch session (AITRAIN) · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** orchestration
**Issue:** A dispatch returned with the project's one-command checker printing "1 check(s) failed —
nothing should be deployed", a correct root cause (a stale test hand-reconstructing a derived list),
and a defensible reading of the brief's own permission for that suite to move. The implementer
continued rather than stopping, and flagged it as its single most important judgement call. It was
right about the cause and wrong about the stopping rule: the orchestrator ran a fix round instead of
adjudicating, and the fix took one short round.
**Suggested improvement:** in the framework's kill-triggers and stop-conditions material, state that
**a red top-level verdict is a fix round, never an adjudication**, however good the root cause. Add
to the brief template's `stop_conditions` a line saying the verdict line is not a metric that can be
explained away, because the next session reads it before it reads any report.
**Principle:** an adjudication records a decision for people who will read it. A red verdict is read
by the next session as "the project is broken" before any report is opened, so it cannot be closed by
explanation — only by going green.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 11: a check that hand-lists the fields of a derived structure breaks on legitimate growth
**Status:** FOLDED
**Date:** 2026-08-10 · **Session context:** intranet five-dispatch session (AITRAIN fix round 1) · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** verification
**Issue:** A suite asserted that a generated file serialised identically to a six-field object it
rebuilt by hand from the source. The generator legitimately grew three fields; the suite went red for
a shape reason unrelated to what it was built to catch (a genuinely stale generated file). Adding the
three names would have re-armed the same trap for the tenth field. It was rewritten as a field-subset
comparison keyed on id, and a mutation — change a value, do not regenerate — proved it still catches
real staleness.
**Suggested improvement:** add to the framework's verification habits: **when a check breaks for a
shape reason, fix the shape of the check, not the instance.** A check that hand-maintains a copy of a
derived structure is the same defect the derivation exists to remove; assert containment, not equality.
**Principle:** whole-object equality against a hand-rebuilt copy couples a test to a schema it does not
own. The test then fails on growth, which is the one change it should be indifferent to.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 12: a contrast finding is not a defect until the cascade has been checked
**Status:** FOLDED
**Date:** 2026-08-10 · **Session context:** intranet five-dispatch session (SMALL-G item 3) · **Skill:** audit-rig · **Type:** open-source · **Phase-Area:** accessibility audit
**Issue:** An investigation reported a disabled-button colour failing WCAG at 3.06:1 and proposed a
one-line fix, with the ratio computed correctly from the declaration it found. The implementer then
proved the declaration never renders: a later `!important` rule in a different stylesheet outranks it
and already measures 7.41:1. The edit shipped as defence in depth but is not a visible improvement,
and would have been reported to the owner as one.
**Suggested improvement:** in audit-rig's accessibility checks, require that any contrast finding cite
the **computed** value from a rendered page, not the declared value from a stylesheet, and that the
report say which of the two it measured. A grep-derived contrast finding is a candidate, not a defect.
**Principle:** a stylesheet declaration is a proxy for what a person sees; the cascade decides. Measuring
the proxy produces findings that are arithmetically right and factually wrong, which is the expensive
kind — they consume a fix and are then reported as a win.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 13: a brief that names a threshold must say what to do when its own supplied value fails it
**Status:** ACTIONED
**Date:** 2026-08-10 · **Session context:** intranet five-dispatch session (SMALL-G item 2) · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** brief writing
**Issue:** A brief supplied both a floor (3.00:1) and a replacement colour, and required the value to
be re-measured against every real background. The supplied colour failed the floor on the cream
surface (2.83:1). Because the brief had said in advance what to do in that case — choose a value that
clears it, report the change and why — the implementer overrode the brief correctly instead of either
shipping a failing value or stopping. It shipped a darker value at 3.02:1 worst case with a per-use-site
table.
**Suggested improvement:** promote this to the brief template beside the existing "a brief that names a
literal threshold must say what the floor is": **and it must say what happens when the value the brief
supplies does not meet that floor.** The orchestrator's supplied values are inputs, not instructions.
**Principle:** a brief that specifies both a target and a value has two sources of truth for one
decision. Naming which wins, in advance, is what turns a contradiction into a routine override rather
than a round trip.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 14: a defect row is a claim about code, and two of them were fixed a day before anyone noticed
**Status:** FOLDED
**Date:** 2026-08-10 · **Session context:** intranet five-dispatch session (INV-C) · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** session start
**Issue:** Two rows in the project's defect register read OPEN, were carried into the session handoff as
blockers, and shaped a dispatch's design — and both had been fixed the previous day by a dispatch whose
own source comments said so by name and date. A read-only investigation caught both. Cost: two
re-investigations and one brief written round a constraint that no longer existed.
**Folded into:** the project's existing standing principle *"verify against the code, never against a
document describing it"* — already recorded, already in the framework, and this is a fourth instance
rather than a new rule. Named here so the instance count is visible: **the register itself is a
document, and it drifts exactly like the others.** No separate action owed.
**Principle:** an instance of a held principle is worth counting, not re-deriving. Four instances is the
signal that the principle needs a mechanism, not more emphasis.

### Observation 15: reproduce a data-loss defect on the unmodified tree before fixing it
**Status:** FOLDED
**Date:** 2026-08-10 · **Session context:** intranet five-dispatch session (IMAGES) · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** verification
**Issue:** A silent cross-user delete was suspected from reading three files that each looked correct
alone. The brief made reproduction an acceptance criterion — show the data disappearing on the
unmodified tree first — and stated that a fix reported without it would not be accepted. The
reproduction ran, the loss was real, and the same probe then proved the fix. The later mutation test
reverted only the server half and named which checks went red, which is what proved the checks tested
the server rather than only the client mock.
**Suggested improvement:** add to the framework's brief patterns: **for any defect whose symptom is
silence — deleted data, a dropped save, a swallowed error — the reproduction on the before-tree is an
acceptance criterion, not a nicety.** Pair it with a mutation that breaks only one side of a two-sided
fix.
**Principle:** a fix for a defect nobody reproduced is a fix for a defect nobody has shown exists. With
a silent failure there is no user report to fall back on, so the reproduction is the only evidence the
defect was real and the only proof the fix addressed that one rather than a neighbour.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 16: a downstream tool's actual read beats the handoff's description of it
**Status:** FOLDED
**Date:** 2026-08-10 · **Session context:** intranet five-dispatch session (SMALL-G) · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** brief writing
**Issue:** The handoff specified a report schema, carried forward across several sessions, describing
one field as a list of strings. The checker that consumes it does `(r.get("gates") or {}).get("tier1")`
— a map. The first implementer hit the `AttributeError` for real, restructured, and reported the
discrepancy rather than silently working round it; the correction went into every later brief that
session.
**Folded into:** Observation 14's principle and the framework's existing verify-against-the-code rule —
same class, different artefact (a schema description rather than a defect row). Named separately only
because the fix is mechanical and worth stating once: **a brief that specifies a schema should quote the
consuming code's accessor, not prose about it.** No separate action owed beyond that line.
**Principle:** a schema is a contract with a specific reader. Describing it in prose creates a second
authority that cannot be executed, and the executable one always wins at the worst moment.

### Observation 17: a runner that silently discards an argument is the fork bomb, not the caller
**Status:** ACTIONED
**Date:** 2026-08-14 · **Session context:** Admin port, pre-port gate work · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** the check harness
**Issue:** `gates/cal_honest.mjs` called `ops/audit.mjs T0` — a bare positional left over from a retired tier model. `audit.mjs` parses only `--flags`, so it discarded the argument and did what it does with none: run the whole tier-2 registry, which contains `cal_honest`, which ran the case, which spawned the runner again. Unbounded, survived a kill, left deliberate calibration breaks live in the working tree. Two documents recorded this as "cal_honest recurses" and treated the CALLER as the defect; it had carried a "never run this" warning for a fortnight. The caller's argument was wrong, but the reason it was catastrophic rather than annoying is that the runner answered a request it did not understand by doing the largest possible thing.
**Suggested improvement:** In `badger-intranet-framework`'s "Verifying" section, beside "a check that did not run reads exactly like a check that found nothing", add: **an argument a runner does not understand is a hard error, and a runner may not re-enter itself.** Two guards, because they close different classes — the stray-argument refusal and an env-var re-entrancy guard that crosses the process boundary.
**Principle:** The blast radius of a misunderstood instruction is set by the default the receiver falls back to. A tool whose no-argument behaviour is "do everything" turns every parsing gap into a runaway; the fix belongs at the default, not at each call site.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 18: a check written against a future state reports a defect that is not there yet
**Status:** FOLDED
**Date:** 2026-08-14 · **Session context:** Admin port, writing `gates/route_manifest.mjs` · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** honest checks
**Issue:** The new manifest gate was written from a handoff that describes the ported design, so its first version asserted `#/admin` is not a pane — true after Shell B, false today, where `#/admin` still paints a landing. It reported a real finding about a change nobody has made. The repair was to derive the condition from the code (`is there still a landing renderer?`) rather than to hardcode either answer, so the assertion starts firing on the day the function is deleted rather than on the day somebody remembers to come back.
**Suggested improvement:** Add to the "Honest checks" list in `badger-intranet-framework`: **name the change that makes the check fail, then ask whether that change has happened yet.** Where a check is written ahead of the work it guards, its condition is derived from a fact in the source, never asserted as a constant.
**Principle:** A check written from a plan measures the plan. Ground every predicate in something the code can be asked about now, and the check crosses the change with you instead of needing an edit at exactly the moment everybody is busy.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 19: the meta-gate caught the calibration I had just written, and it was right
**Status:** FOLDED
**Date:** 2026-08-14 · **Session context:** Admin port, `gates/cal_route_manifest.mjs` · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** calibration
**Issue:** The new calibration bound `clean` from a clean run and then decided each case with `expect(out)` — "did a finding appear" — while using `clean` only inside a logical expression. `honest.mjs` H5 flagged it as an absolute threshold, and H5 was correct: on a tree that already carries findings, "is there a finding under this id" passes every positive case whatever the gate does. The repair was a real delta — `caseCount > cleanCount` AND the text names what was broken — which is a stronger calibration than the one I set out to write. Notable because the meta-gate had just been repointed at the full registry in the same session, so it audited my own new file within minutes of being able to see it.
**Suggested improvement:** In the calibration guidance, state the two-property form explicitly: a case passes when it **adds** a finding under its own assertion id AND that finding's text names the thing that was broken. "A finding exists" is one property short.
**Principle:** Widening what a checker can see pays off first on the work in front of you. A meta-check is worth most when it is pointed at everything, including the thing being written while it runs.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 20: a parser that over-reads does not fail — it agrees with itself
**Status:** FOLDED
**Date:** 2026-08-14 · **Session context:** Admin port, parsing `ADMIN_PANES` · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** source analysis
**Issue:** The first version split the pane array on `{ id: "` and computed each entry's body with a `search()` whose `-1` became `4294967295` through `>>> 0`, so every entry's "body" ran to the end of the array. It reported two hidden panes where the source has one, and it would have called every pane a signpost the moment one carried a `route:` field. Nothing threw. The number was plausible, internally consistent, and only wrong. Caught by comparing against `grep -c "hidden: true"`, not by the gate.
**Suggested improvement:** Add to `badger-intranet-framework`'s honest-checks list: **a source parser is calibrated against a grep before it is trusted.** One counted fact from a second method, printed in the corpus line, so a drifting parser shows as a disagreement rather than as a number.
**Principle:** An over-reading parser produces a consistent wrong answer, which is the hardest kind to notice. Cheap redundancy from a different mechanism is what separates "measured" from "computed".

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 21: an auto-derived key scope reads exactly like a namespace, and selecting on it is a silent blast radius
**Status:** ACTIONED
**Date:** 2026-08-15
**Session context:** Badger Supports intranet — the Admin bundle split
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** build / string handling

**Issue:** The task was "serve admin strings from the function, not the static files." The obvious
selector is a key prefix, and the admin strings visibly carry `app:top:`, `app:adminPeople:`,
`app:backup:` and so on — it reads as a designed namespace. It is not. `app:<scope>:` is generated
from the ENCLOSING FUNCTION NAME, so `app:top:` means "declared at the top level of app.js" and
`app:paint:` means "declared inside some function called paint". Counted before writing anything:
`app:top:` is 75 admin against 69 NOT admin — the weekday and month names every date on the site
formats through, the event-type and role vocabularies, the area colour-band labels, the contact
categories, the rank words, the Mock's sign-in refusals. `app:paint:` splits 47/37, `app:import:`
39/10. A prefix rule would have blanked 69 member-facing strings, and nothing in the suite renders
the published path, so no gate would have caught it.

**Suggested improvement:** The framework skill's "One copy of anything, ever" section should carry
a sibling rule about identifiers: **before selecting a set of things by a shared name fragment, find
out how that fragment is PRODUCED.** If it is generated rather than chosen, it carries no semantics
and grouping on it is a coincidence. The cheap test is one count each way — how many members of the
prefix are in the set you want, and how many are not — and it takes a minute.

**Principle:** A name that was derived is not a name that was decided. Before a rule selects on a
substring of an identifier, read the code that MINTS the identifier; where it is machine-generated
from position or scope, the apparent grouping is an artefact and the correct boundary is structural
— a marker, a file, a region — not lexical. Then make the guard refuse the overlap by name rather
than trusting the boundary: the build that stops on "this key is used on both sides" is what turns
a judgement call into a fact.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 22: a handoff's defect list is a claim about code, and four of its items were already false
**Status:** FOLDED
**Date:** 2026-08-15
**Session context:** Badger Supports intranet — the Admin bundle split
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** session start / inherited findings

**Issue:** The session handoff opened with "do these first, in this order" and listed two checks to
write and six gates to repoint. All eight were already done — by the session that wrote the handoff,
after it wrote it. A third item, a duplicated CSS rule, was retired the same day and says so in a
comment. A fourth, a contrast defect the owner spotted himself, was framed as live and shipped; it
is real only under a navigation shell that does not exist yet — measured on the shipped page, the
two colours run 7.03:1 and 5.94:1, both clear AA. Acting on that one would have removed a colour the
owner sees today to fix a failure he cannot yet reach.

**Suggested improvement:** The framework skill already says "a defect note is a lead once the file
has moved" and "re-verify any note older than the file's last change." Both were too weak here: the
handoff was hours old, not days, and the file had not moved. Strengthen it to: **verify every
inherited finding against the code before starting it, regardless of age — and for any finding
stated as a measurement, re-take the measurement.** A same-day handoff is the highest-risk kind,
because its age argues against checking it.

**Principle:** A finding is a claim with a date AND a precondition. The date rots it; the
precondition may mean it was never true of the current build at all. Re-measuring costs a minute and
is the only thing that separates "this is broken" from "this would break under a change nobody has
made yet" — and a fix applied to the second class is a regression with a citation.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 23: a comment quoting the string a parser searches for becomes the thing the parser finds
**Status:** FOLDED
**Date:** 2026-08-15
**Session context:** Badger Supports intranet — the Admin port
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** build / source-parsing gates

**Issue:** Three checks locate a declaration in a 25,000-line file by plain string search. I had to
wrap that declaration in a function, so I wrote a comment above it warning the next person not to
break the three parsers — and quoted the exact search string inside the comment. Two of the three
parsers take the FIRST match in the file, found my comment instead of the declaration, counted
brackets from a bracket inside a quoted regex, and reported the array as unparseable. **The comment
written to protect the parsers is what broke them.** The same class had already fired an hour
earlier in the same session: a marker comment's own explanatory text contained the marker token, and
the "exactly one marker" guard counted two.

**Suggested improvement:** Wherever this skill tells you to leave a sentinel, a marker or a
protective note near something a tool searches for by string, add: **the prose must not contain the
token.** Point at the line ("the declaration below"), never quote it. And where a guard counts
occurrences of its own marker, that guard is also a test of every comment in the file.

**Principle:** A file that is read by string search has no comments — only text. Anything you write
near a searched-for token is inside the search space, so documentation about a mechanism can become
input to it. Refer to the thing by position, not by name, and treat "exactly one occurrence" guards
as constraints on the prose as much as on the code.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 24: a check written against a screen dies when the screen is redesigned, and lowering its bar is the wrong repair
**Status:** ACTIONED
**Date:** 2026-08-15
**Session context:** Badger Supports intranet — the Admin port
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** verification / probe maintenance

**Issue:** A probe written earlier the same session asserted that opening the admin front door
painted at least half of the nineteen page names — true, because the landing listed all of them.
The next batch deleted that landing by design. The probe fell to 2 of 19 and reported a P0 on a
screen that was working perfectly. The cheap repairs were both wrong: lower the threshold, or delete
the check. What the assertion was actually FOR — "a word the server sent is used by the screen that
needs it" — was still exactly right and had simply lost its host. Repointed to open each pane's own
address and require that pane's own title: 19 assertions where there had been one count, and
strictly stronger than what it replaced.

**Suggested improvement:** In the honest-checks section, beside "name the change that would make a
check fail before you write it", add the maintenance half: **when a check goes red because the
design changed, re-derive it from the sentence it was defending, not from the number it printed.**
If the defended sentence is still true, the check is repairable and usually improvable; if it is no
longer true, delete the check and say which ruling retired it. Never adjust a threshold to restore
green.

**Principle:** A check has a claim and a probe for it, and only the probe is coupled to the design.
A red result after a deliberate change is a question about which of the two moved. Threshold-tuning
answers it by assuming neither did, which converts a real assertion into a formality — the same
failure as a green check that never ran, arrived at from the opposite direction.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 25: "staircase spacing" was a rhythm mismatch between two columns, and only measurement found it
**Status:** ACTIONED
**Date:** 2026-08-15
**Session context:** Badger Supports intranet — the Admin side-card preview
**Skill:** badger-intranet-design
**Type:** internal
**Phase-Area:** design / two-column layouts

**Issue:** The owner rejected a two-column screen with "I don't like the staircase spacing". The
instinct was to read it as a margin or padding problem and nudge the gaps. It was neither: the left
column stepped every 84px (a 76px card plus an 8px gap) and the right every 96px (84 plus 12), so
row one and row two looked fine and every row after them drifted 12px further apart. The eye reads
that as a diagonal. Nothing in the two columns' own CSS looked wrong, because each was internally
consistent — the defect only exists in the relationship. It was fixed by giving both columns one
shared step in two custom properties, and PROVED by reading the top edge of every card in both
columns and requiring the difference to be zero.

**Suggested improvement:** The design skill should carry a rule for any side-by-side layout:
**two columns of repeating items share one row step, declared once and read by both.** And the
check for it is not a screenshot — it is reading the boxes: same-index items in both columns must
have the same top edge. A screenshot at one width can look level and drift at another.

**Principle:** When two independently correct components sit beside each other, the defect lives in
neither of them. Any repeated rhythm that must agree across a boundary is a shared fact and belongs
in one declaration; a number copied into two places will agree on the day it is written and diverge
the first time one side is adjusted — the same rule as one copy of any fact, applied to spacing.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 26: a global reset that blockifies svg makes every icon-beside-text a defect waiting to be reported
**Status:** DISCARDED
**Date:** 2026-08-15
**Session context:** Badger Supports intranet - the Admin side-card port
**Skill:** badger-intranet-design
**Type:** internal
**Phase-Area:** design / icons in text

**Issue:** The owner reported "the icon and the text should be on the same line" three separate
times across three screens in two days - a back link, a crisis-strip arrow, and a set of admin card
headings. Each was treated as a one-off and fixed locally. It is ONE cause: `base.css` carries the
common reset `img, svg, video, canvas { display: block }`, which is right for a picture and wrong
for an icon sitting inside a sentence. Anywhere an icon is emitted into a block element whose
parent is not a flex container, it takes a line of its own. Sweeping all seventeen admin screens
programmatically - every `svg.ic` whose computed display is block, whose parent is not flex or
grid, and which is not absolutely positioned - found **27 more** that nobody had reported yet.

**Suggested improvement:** The design skill should carry the rule and the sweep: **an icon sharing
a line with words needs either a flex parent or an explicit inline-block with a vertical-align
nudge, and the global reset means neither is the default.** Ship the sweep as a check rather than a
habit - it is ten lines of getComputedStyle and it found 27 defects on its first run.

**Principle:** A global reset is a decision applied to every future element, including the ones it
does not fit. When the same complaint arrives three times about three different screens, stop
fixing screens: the third report is the evidence that the cause is a rule, not an instance - and
the cheapest next move is to enumerate every element the rule reaches rather than wait for a fourth.

**Resolved 2026-08-26 (DISCARDED):** did not generalise, or superseded by a later-numbered observation; closed in the 26 Aug consolidation.

### Observation 27: an accessible-name span inside a stamped element silently rewrites the string it names
**Status:** ACTIONED
**Date:** 2026-08-15
**Session context:** Badger Supports intranet - the Admin side-card port
**Skill:** edit-layer
**Type:** internal
**Phase-Area:** editable content / accessible names

**Issue:** A "Super admin only" sentence under a card title was replaced, on instruction, by a
shield icon beside the title with its words in an sr-only span so a screen reader still hears them.
Placed INSIDE the element carrying the copy key `admin:pane:<id>:title`, that element's text became
"Import RosterSuper admin only" on one screen and "Import Roster" on another - one key, two texts.
The in-page editor reads the element's text, so editing either would have rewritten the other, and
a save from the section screen would have stored the screen-reader words INTO the pane's title,
where they would then render in the header on every later visit. Nothing about it was visible: both
screens looked right. The gate that compares the text of every element sharing a copy key named all
six instances at once.

**Suggested improvement:** The edit-layer skill should state it directly: **a stamped element's
content IS its stored value, so nothing may be nested inside it that is not part of the string** -
no sr-only text, no icon with a label, no visually-hidden helper. The mark goes beside the stamped
span and the container becomes a wrapping row, which costs one CSS rule.

**Principle:** Accessibility text and editable text are both "the content of this element", and
they are not the same content. Wherever a system derives a stored value from the DOM, any technique
that hides words inside an element for a different audience writes those words into the store. The
question to ask of a visually-hidden span is not "who reads this" but "what else reads the element
it is inside".

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 28: a build edited outside its working tree has no merge, so git cannot see a stale copy at all
**Status:** ACTIONED
**Date:** 2026-08-15
**Session context:** Home page silently reverted by a later session's push; restored, and a gate built.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** build / version control
**Issue:** The Home commit landed on main. The next session had tarred the repo *before* it landed,
edited its own copy, and copied the whole tree back. Its `git add` line named eight files and every
one was correct; the diff read as an ordinary edit; every check was green; the welcome banner
stopped existing. Git had no way to see it — the file arrived with no ancestry, so there was no
merge and therefore no conflict. Three separate files were reverted (`app.js`, `registry.json`,
`gates/registry.mjs`) and `registry.json`'s four fields were flipped back character for character,
which is the fingerprint that proves it was a stale write and not a decision.
**Suggested improvement:** Done — `gates/norevert.mjs` + `.githooks/pre-commit` + `ops/commit_scope.mjs`,
documented in CHECKS.md under "The one check that refuses instead of reporting".
**Principle:** **A revert has two halves and only the pair is diagnostic — the new lines are gone
AND the exact old lines are back.** Watching for the first half alone flags every legitimate
deletion and gets the gate switched off; watching for the pair has no accidental cause. More
generally: wherever files move between machines outside version control, version control's
guarantees do not travel with them, and the missing guarantee must be rebuilt from content.

### Observation 29: a calibration that quotes the gate's findings tally reports itself as blocking
**Status:** ACTIONED
**Date:** 2026-08-15
**Session context:** First run of `gates/cal_norevert.mjs` under `ops/audit.mjs`.
**Skill:** unrouted
**Type:** open-source
**Phase-Area:** checks / reporting
**Issue:** The calibration passed 7/7 standalone and reported `1 P0` under the runner. It was
echoing the gate's own output — `1 findings — 1 P0` — as the note on a PASSING assertion, and the
runner classifies by matching `\d+ P0` anywhere in stdout. A correct check reported itself as a
blocking failure purely through its success message.
**Suggested improvement:** Notes on assertions describe the observed behaviour in words; never
paste the output of the thing under test. Applied in `cal_norevert.mjs`.
**Principle:** CHECKS.md already forbids mirror assertions — *an expected value computed by the
code under test passes whatever that code does*. **The same trap exists one layer out, in the
REPORTING channel: a test that echoes its subject's verdict inherits that verdict.** Any rule about
not deriving assertions from the subject applies equally to not printing the subject's output.

### Observation 30: registering a check whose output does not match the runner's contract is negative coverage
**Status:** ACTIONED
**Date:** 2026-08-15
**Session context:** Restoring the `_probe_homeport` registry row the revert deleted.
**Skill:** unrouted
**Type:** open-source
**Phase-Area:** checks / registry
**Issue:** `ops/_probe_homeport.mjs` ends `402 passed, 0 failed`. `ops/audit.mjs` decides a check
RAN by matching `\d+ findings|\d+ P0|no findings|uncovered`. So the row that was restored reported
`DID NOT RUN — its output carries no findings line` while the probe was in fact 402/402 green. A row
in the registry that can never read as clean is worse than no row: it trains the reader to skim
past a red line.
**Suggested improvement:** Added the findings line to the probe. When registering any check, run it
through the runner once before considering the row done.
**Principle:** **Registering a check is a claim that its output can be read; the claim is only true
if the runner's contract was tested, not assumed.** A check that always reads DID NOT RUN is
indistinguishable from a check that is broken, and both are indistinguishable from coverage until
someone reads the line.

### Observation 31: `import.meta.url === "file://" + process.argv[1]` silently disables a CLI under a path with a space
**Status:** ACTIONED
**Date:** 2026-08-15
**Session context:** `gates/norevert.mjs` passed 7/7 in the session container and printed nothing at all on the laptop.
**Skill:** badger-intranet-framework
**Type:** open-source
**Phase-Area:** build / node
**Issue:** The standard "am I the entry point" idiom compares `import.meta.url` to
`'file://' + process.argv[1]`. A file URL percent-encodes a space; an argv path does not. This
project lives under `Badger Supports (2)`, so the two strings never matched, the whole command-line
half of the file did nothing, and it exited 0 with empty stdout. The container path has no spaces,
so every test there passed. The calibration went from 7/7 to 1/7 the moment it ran where the work
actually happens — and the one assertion that still passed was the one that expects no output.
**Suggested improvement:** `pathToFileURL(resolve(process.argv[1])).href`. Fixed, and the
calibration is now also run once from a directory whose name contains a space and brackets.
**Principle:** **A check is only calibrated in the environment it will run in.** The failure was
invisible in the container by construction: the property that broke it — a space in the path —
existed only on the target machine. Where two environments differ in a way the code reads
(path shape, locale, case sensitivity, line endings), a green run in the wrong one is not evidence.
Second, narrower: **empty stdout and exit 0 is the most dangerous failure a tool can have**, which
is exactly why this build's runners treat a missing findings line as DID NOT RUN.

### Observation 32: every "did I overwrite anything?" check compares against HEAD, and that is blind to the one case with no backup
**Status:** ACTIONED
**Date:** 2026-08-15
**Session context:** Writing the port-safety paste-in prompt; testing a claim before shipping it.
**Skill:** badger-intranet-framework
**Type:** open-source
**Phase-Area:** build / version control
**Issue:** The prompt claimed `ops/commit_scope.mjs` catches uncommitted work you overwrote,
"because it compares against the working tree and not only against HEAD". Tested before shipping,
and it is false in the case that matters most. `git diff --name-only HEAD` reports files that DIFFER
from HEAD. If session B writes back a copy of a file that matches HEAD, over session A's
uncommitted edit, the file stops differing and **drops out of the list entirely** — measured, one
minute apart: present in the first run, absent from the second. Nothing anywhere records that the
edit existed. Every other check in the build shares this blind spot, because they all anchor on
HEAD, and this is the one case git holds no copy of.
**Suggested improvement:** Done — `--snapshot` writes `git status --porcelain` before the write-back
and `--before` reports any file that *stopped* being different. The remedy text is deliberately
different from the stale-copy one: `git show HEAD:<file>` is a lie here, since git never held it.
**Principle:** **A diff-based check can only see a difference that still exists; destroying the
difference destroys the evidence.** Whenever a tool's answer is "these things differ", ask what its
answer would be for something that *stopped* differing — that is the silent case, and it needs a
before-snapshot, not a smarter comparison. Second: **test the claim you are about to write into a
document, especially the reassuring one.** This claim was one sentence of prose in a safety
document, it read as obviously true, and it was backwards.

### Observation 33: a checker run against a file that contains its own reference material reports the reference
**Status:** ACTIONED
**Date:** 2026-08-18
**Session context:** building TRAINING-PREVIEW.html, a standalone preview that must open offline
**Skill:** self-contained-preview (also badger-intranet-design, PREVIEW-STANDARD.md)
**Type:** internal
**Phase-Area:** preview build / verification

**Issue:** `PREVIEW-STANDARD.md` rule 2 says a preview must LINK `tokens.css` rather than copy it, and
`tools/preview_check.py` exists to prove no token was forked. A preview that has to open by
double-clicking cannot link anything, so the three production stylesheets are inlined verbatim at
build time — which is faithful, and which makes the checker read tokens.css's own declarations as
"HARDCODED COLOUR — use the token" and components.css's own `.own-*` classes as "REDEFINED TOKEN".
Measured on this file: **84 findings against the inlined production sheets and 0 against the
screen's own block.** Counting the total would have reported an 84-finding preview. The only thing
separating the two populations is the line number of the `<!-- NEW: screen-scoped rules only -->`
marker.

**Suggested improvement:** Two changes. (1) `PREVIEW-STANDARD.md` rule 2 currently reads as
link-or-fail; it should name the standalone case explicitly and say that inlining verbatim **at
build time, from the file, by a script** satisfies the no-fork rule, and that the marker comment is
what makes the checker's output partitionable. (2) `tools/preview_check.py` should take
`--after-line N` or learn the marker itself, so it prints the two counts separately instead of one
number that has to be filtered by hand.

**Principle:** **When a tool is run against an artefact that contains a copy of the tool's own
reference material, its findings must be partitioned by origin before they are counted.** An
unpartitioned count is not conservative — it is wrong in the direction that gets the check ignored,
which is worse than not running it. Generalises past CSS: any linter, grep or audit pointed at a
bundled, folded or vendored file has this shape.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 34: "style every child" is a rule about the decoration you forgot was a child
**Status:** FOLDED
**Date:** 2026-08-18
**Session context:** the training row rendered with its title right-aligned and its actions wrapped
**Skill:** badger-intranet-design (the card / watermark section)
**Type:** internal
**Phase-Area:** screen CSS

**Issue:** `.trn-row > * { min-width: 0; position: relative; z-index: … }` — written to stop grid
children refusing to shrink below their content — outranks `components.css`'s
`.wm { position: absolute }`, turned the item watermark into a grid item, and pushed every cell one
column along. The 15 August preview carries a comment saying `:not(.wmark)` is load-bearing for
exactly this reason, and it still cost a render cycle to find, because the symptom looks like a
grid-template mistake rather than a positioning one.

**Suggested improvement:** One line in `badger-intranet-design`'s pre-flight: *any rule that styles
"every child" of a container holding an absolutely-positioned decoration excludes it by name.*

**Principle:** An instance of the principle already held in
[the-shipped-file-is-not-the-fact] / the design skill's cascade rules — a component may not read or
be reset by a property it does not own. Folded rather than opened: the rule exists, the pre-flight
line is the only thing missing, and it is one edit.

### Observation 35: a preview that does not open the screen it replaces invents a landscape
**Status:** ACTIONED
**Date:** 2026-08-18
**Session context:** Training preview; Nicholas: "the admin screen on the live doesn't look anything
like what you are proposing"
**Skill:** self-contained-preview (also badger-intranet-design, PREVIEW-STANDARD.md rule 1)
**Type:** internal
**Phase-Area:** preview build / grounding

**Issue:** The brief said "prioritise the best future-state design over preserving current
infrastructure", so the screen was designed from the brief, the design system and the DATA MODEL —
which were all read carefully from source — and never from the running screen. `PREVIEW-STANDARD.md`
rule 1 lists eight things to ground: actions, shapes, tiers, components, state, ids, edit keys,
routes. **Every one is about the back end. None of them says "open the screen."** So the grounding
block was filled in correctly and completely and the preview still had the wrong landscape: the live
Admin Training pane is a left rail of section cards, a crumb row, an editable five-column plan table
with ONE Save, and a Training Records card underneath it — none of which appeared. The rebuild took
about as long as the original build. Worse, the first fix lifted only the `.adm-*` rules out of
intranet.css by selector, which silently dropped the `:root` block declaring `--tile-*`, so the
Admin rail rendered white-on-pale and the active section was unreadable — **a second invention, one
layer down.** The rule that actually worked: fold the real preview, sign in as the demo director,
navigate to the screen, screenshot it, and dump its `outerHTML`.

**Suggested improvement:** Add a ninth line to rule 1's grounding block, ABOVE the eight, and make it
the first: *open the screen you are replacing, screenshot it at 1280 and 390, and paste its outerHTML
into the spec.* Add to `self-contained-preview` the four-command recipe (`fold_preview.py` → sign in
as the demo director named in `gates/portready.mjs` → set `location.hash` → remove `.popup-ov` before clicking) and the note
that `npm i acorn acorn-walk` is what the fold needs. Second: when a preview must inline a production
stylesheet, **inline the whole file in production order** — a selector-matched subset is a fork whose
first casualty is the `:root` block nobody selected for.

**Principle:** **Grounding a design in the data model is not grounding it in the screen.** A checklist
of back-end questions answers "will this port cleanly" and says nothing about "is this the same
product". Both are required, and the cheap one — look at it — is the one that gets skipped, because
reading source feels more rigorous than taking a screenshot. Generalises: any "replace X" task needs
one artefact of X as it currently exists, captured mechanically, before the replacement is designed.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 36: a field the backend stores is not permission to put a control on it
**Status:** FOLDED
**Date:** 2026-08-18
**Session context:** Training preview; Nicholas: "the icons are actually options for people to check
marks thing, the book is when it relates to the page materials, an empty box is if they self select"
**Skill:** bss-intranet-wizards (the "audit comes first" section)
**Type:** internal
**Phase-Area:** wizard design

**Issue:** The backend stores an `icon` field on a training item, validates it against the 37 sprite
ids, and `reqRow()` renders it. Every one of those facts was read from source and every one is true.
So the appearance step got an icon picker with search — and it was wrong, because the slot that icon
lands in is the COMPLETION control: a tick when it is done, a book when the page materials finish
it, an empty box when somebody ticks it themselves. Putting a chosen glyph there overwrites a signal
a member reads. The audit answered "can this be stored" and never asked "what does this position
mean to the person looking at it".

**Suggested improvement:** `bss-intranet-wizards`'s audit list ends with *"what the data can already
do that the interface never exposes"*. Add the other half: **and what the interface exposes that the
data should not be allowed to overwrite** — for each field, name the on-screen slot it lands in and
say what that slot already means.

**Principle:** An instance of [Observation 35] — grounding in the data model is not grounding in the
screen — one field down. Storable, valid and renderable is three yeses that still do not add up to
"a director should choose this". Folded: the rule belongs as one line in an existing audit list.

### Observation 37: a reversible two-key data change does not earn an options round
**Status:** FOLDED
**Date:** 2026-08-18
**Session context:** "hide the phishing training and the listening and leadership skills" — a publish build
**Skill:** skill-router
**Type:** internal
**Phase-Area:** intranet / registry

**Issue:** The request named two cards and named the reason (not refreshed yet). The session ran a
full-surface sweep — registry, app.js filters, search index, router, gated-module build assertion,
derived server lists, gate tiers, kv-override risk — and was assembling a three-option
AskUserQuestion about how completely to hide them when he cut in: *"I just want to hide these two
cards, and anywhere else they exist, why are you making this so complicated?"* The whole answer was
already in the file: three other entries (`programs-playbook`, `bizdev`, `governance`) carry
`status: "soon"` + `hidden: true`, which is exactly "gone from cards, gone from search, saved link
shows Page Not Found". Six lines, no code, reverts by deleting two keys.

**Suggested improvement:** In skill-router's "Ask, never make him type", the existing rule *"Open the
artefact before asking about it"* needs a companion that fires earlier: **if the artefact already
contains a precedent for the requested state, apply the precedent and name it — the precedent IS the
answer, and asking about it re-opens a decision the file has already made.** Add to Guardrails.

**Principle:** An investigation's breadth should be bounded by the reversibility of the change, not
by the number of surfaces it could touch. A change that is six data lines and undone by deleting two
keys does not earn a decision round no matter how many code paths read those lines.

---

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 38: A 404 stylesheet still appears in document.styleSheets, so the preview-fallback probe deleted every token
**Status:** ACTIONED
**Date:** 2026-08-19
**Session context:** Rebuilding the Start of Year wizard as a preview — download/upload only, no helper text
**Skill:** self-contained-preview
**Type:** open-source
**Phase-Area:** intranet / previews

**Issue:** PREVIEW-STANDARD rule 2 says import the real tokens, never copy them. A self-contained
preview opened from a downloads folder cannot import, so this file linked the four real sheets AND
inlined byte-identical checksummed copies, with a script to delete the copies once the real sheet
loaded. Both first attempts at that script were wrong in the same direction — they reported a
missing stylesheet as present, deleted the fallback, and rendered the entire design with zero
tokens: transparent cards, black borders, no cream. Attempt one tested `s.href` alone; a 404 `<link>`
still appears in `document.styleSheets` carrying its href. Attempt two tested `s.cssRules.length`
inside `try/catch` returning `true` on throw for cross-origin; under `file://` the access throws
`SecurityError` for **every** sheet, so the catch said "loaded" for all of them. The failure is
silent and plausible — the page renders, the fonts load, the layout is roughly right — and it was
only caught by probing a computed custom property rather than by looking at a screenshot.

**Suggested improvement:** Add to `self-contained-preview` a section "Linked sheet plus inlined
fallback". Test `link.sheet` (null for a failed link), never `styleSheets[].href` and never
`cssRules` under `file://`. Then **verify the removal did not cost anything and undo it if it did**
— read a known custom property after removing, and re-insert at the recorded position if it comes
back empty. Add the corresponding verification line: any preview that renders must assert a token
resolves (`getComputedStyle(document.documentElement).getPropertyValue('--cream')`), not merely that
it painted.

**Principle:** A fallback whose removal is triggered by a presence test must be reversible by a
*consequence* test. Presence is a claim about the loader; consequence is a claim about the render,
and only the second one is what you actually care about. Anything that silently degrades to
plausible-looking output needs a machine assertion, because a screenshot review will pass it.

---

### Observation 39: .wiz-step ships below the 14px type floor, in the shared component, on every wizard
**Status:** FOLDED
**Date:** 2026-08-19
**Session context:** Start of Year wizard preview — building on BSI.components.wizard()
**Skill:** badger-intranet-design
**Type:** internal
**Phase-Area:** intranet / components

**Issue:** `badger-intranet-design` pins a hard floor: *"No text below 14px on any screen"*, and
names the exact trap — *"the token names alone will walk you under the floor"*. `components.css:869`
sets `.wiz-step` (the "Step 1 Of 3" line) to `var(--fs-grid)`, measured today at `.78rem` = **12.48
px**. This is not a page's local mistake; it is in the shared wizard component, so it is under the
floor on every wizard the site ever ships, including the one that shipped on 18 August. The floor
rule was written on 11 August and the component predates the sweep. The preview runs `.wiz-step` at
14px and the spec flags the divergence rather than transcribing the violation into a new screen.

**Suggested improvement:** Two parts. (1) Fix `components.css:869` to a value at or above 14px and
re-check `--fs-grid`'s other call sites for the same problem. (2) The skill's pre-flight already says
*"no text under 14px"* — it needs a **check**, not a line: a gate that computes font-size on every
text-bearing leaf node of every route in `gates/routes.json` and fails under 14. A floor stated in
prose was not enough to stop the component that the skill's own wizard section tells everyone to
build on.

**Principle:** When a skill pins a numeric floor and separately warns that the design tokens
themselves violate it, that pairing is a specification for an automated check, not for a reminder.
Any rule of the form "never below N" that the codebase's own vocabulary can breach by default should
be enforced by measurement at build time, or it will be breached in the most-reused component first.

---

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 40: "No helper text" means structure must carry the meaning — and when it does not, the sentences move to another artefact, not outside the frame
**Status:** ACTIONED
**Date:** 2026-08-19
**Session context:** Start of Year wizard preview, round two — "It's not very intuitive how to do the SOY, no helper text."
**Skill:** badger-intranet-design
**Type:** internal
**Phase-Area:** intranet / screens

**Issue:** The first Start of Year preview obeyed Rule 0 to the letter — zero sentences under any
control — and he came back with *"It's not very intuitive how to do the SOY, no helper text."* Read
one way that is a request to put the sentences back. The design skill has an apparent licence for
exactly this: the 11 August sign-in ruling that *"a sentence he has struck can come back OUTSIDE the
frame"*, orientation below the card rather than commentary under a control. He was offered that,
under-control text, and a collapsed panel, with the 11 Aug ruling quoted. He rejected all three in
free text: *"No helper text, the design of the SOY should be intuitive and easy to understand and
facilitate the workflow."* So the complaint was never that the screen lacked words. It was that the
screen had no shape — it opened on two buttons and six rows reading "Not Yet", with nothing saying
which came first. The fix was structural and used no prose at all: three numbered steps, steps 2 and
3 locked until the one before them is done, one emphasised button at a time that is always the next
action, a download button whose label counts the ticked sheets, and a default that arrives with
already-applied areas unticked so the commonest decision is pre-made. What genuinely needed
explaining — what each of 62 spreadsheet columns takes — moved into the workbook itself as a Read Me
tab and a frozen, tinted, never-imported row 2.

**Suggested improvement:** In `badger-intranet-design` Rule 0, add the diagnostic before the
allowance: **"not intuitive" is a report about structure, not a request for sentences.** Check, in
order — is there a visible order to the steps · does a locked or dimmed state say what is not
available yet · is exactly one control emphasised, and is it the next action · does a label carry a
count or a state instead of a static word · is the commonest choice already made by the default.
Only when all five hold and the screen is still opaque does the sentence question arise. And add the
escape the sign-in ruling does not cover: **where the real work happens in another artefact — a
spreadsheet, an exported document, an email — the instructions belong in that artefact, not on the
screen that hands it over.** Note explicitly that the 11 August "outside the frame" allowance was
offered here and declined, so it is a permission and never a default.

**Principle:** A complaint that an interface is not intuitive names a missing model, and prose is
the most expensive and least reliable way to supply one. Order, gating, emphasis, live labels and
good defaults teach the model by being it. Where explanation is genuinely irreducible, put it where
the task is performed rather than where the task is launched — instructions travel with the work,
not with the button.

---

### Observation 41: A state document was trusted over git, and the state document's own rule said not to
**Status:** ACTIONED
**Date:** 2026-08-19
**Session context:** Start of Year port-readiness pass — "investigate the repo to be sure that the port will go successfully"
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** intranet / process

**Issue:** The readiness pass told him to wait for a push before branching, because `WORK.md`'s
STATE block said *"THE SIDE-CARD PORT AND THE TRAINING SCREENS ARE BOTH COMMITTED AND UNPUSHED"* and
*"needs: NICHOLAS — the push."* He replied *"Hmmm WORK.md might be outdated, I don't understand this
question."* He was right. `git rev-list --left-right --count origin/main...HEAD` returns `0 0` — HEAD
is byte-identical to origin/main and every commit is pushed. Two things reinforced the wrong reading:
`git status -sb` printed `[ahead 4]` against the STALE remote pointer `origin/events-rebuild` rather
than against main, which reads exactly like unpushed work; and local `main` is four commits behind
`origin/main`, so the local pointer looked like the older side of a gap it was not part of. The STATE
block is dated 18 August against a session running on the 19th, and its `live:` line named a commit
four behind the real head. The compounding detail: the sentence **"Ask the live site, never a state
block"** is written INSIDE that state block, and the pass read past it. A conclusion about push state
was then carried into a decision question, spending his attention on a fork that did not exist.

**Suggested improvement:** Add to `badger-intranet-framework` a short "facts that must come from the
tool, never from a document" list, and make it a pre-flight line for any readiness or planning pass:
**branch and push state → `git rev-list --left-right --count origin/main...HEAD`, never a STATE
block; what is deployed → the live site; what an action does → the action's source; what a string
says → the source, not the copy register.** Note the specific trap by name: `git status -sb`'s
ahead/behind is measured against the branch's own upstream, which may be a stale pointer nobody has
updated, so it answers "ahead of that ref" and not "unpushed". Use `origin/main...HEAD` when the
question is about what is shipped. Also add the counterpart to whatever writes STATE: a state block
that carries a `live:` commit should be regenerated from `git rev-parse origin/main` rather than
typed, because a hand-typed one is stale from the moment the next commit lands.

**Principle:** A document that describes mutable state is a cache, and a cache with no invalidation
is a claim with a date on it. Where the authoritative source is one command away, reading the cache
is not a shortcut — it is choosing the slower-to-correct answer. And a warning printed inside the
artefact it warns about does not work: it is read in the same glance that is already trusting the
thing. Put the check in the reader's procedure, not in the document's prose.

### Observation 42: A two-letter class in a page stylesheet is a sitewide name, and the one unscoped rule is the one that collides
**Status:** ACTIONED
**Date:** 2026-08-19 · **Session context:** seven-fix session on his screenshots · **Skill:** badger-intranet-design · **Type:** internal · **Phase-Area:** Events / CSS architecture
**Issue:** The Events month view rendered as a black sheet with one event's words floating in the middle of it. Cause: `skills-guide.css` defines `.lb{position:fixed;inset:0;z-index:120;background:rgba(28,24,22,.88);display:flex}` — its image lightbox — as the ONE unscoped selector in a file that scopes everything else to `#skills-root`. `pages/events.js:898` independently uses `class="lb"` for a month marker's LABEL. Every marker in the grid therefore became a full-screen scrim. `components.css:1978` has `.mk-line .lb` at (0,2,0) and it wins — but it only declares four typographic properties, so position, inset, z-index, background and display came from the lightbox unopposed. A partially-overriding rule looks like ownership and is not.
**Suggested improvement:** Add to the design skill's pre-flight: **a page stylesheet scopes every selector to its page's root, and a class shorter than four characters is a defect regardless of scope.** And: when a rule overrides another, check WHICH properties it overrides — a shared selector prefix is not ownership of the box model.
**Principle:** CSS has one namespace. A file that scopes 99% of its rules has not scoped anything, because the collision will be in the 1%. The length of a class name is proportional to how safe it is.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 43: A default that names a sibling's value hands one object's identity to another
**Status:** FOLDED
**Date:** 2026-08-19 · **Session context:** same · **Skill:** badger-intranet-design · **Type:** open-source · **Phase-Area:** Home / directorate cards
**Issue:** `app.js` wrote `esc(acc.ink || "#8F0000")` — a literal that is Engagement's red — as the fallback for every directorate card's ink. Two areas on the live site carry a `dot` and no `ink`, so their links and their Open read Executive red on cards whose ribbon, icon and rule were navy and purple. The card was two-thirds correct, which is why nobody read it as a data gap. Fixed to `acc.ink || acc.dot || "#8F0000"`.
**Suggested improvement:** In the design skill's colour section: **a fallback resolves within the object first — the item's own weaker value — and only then to a constant.** Never default one object's field to another object's value, however sensible the constant looked when it was typed.
**Principle:** A default that is a sibling's real value cannot be told apart from a correct answer. Make defaults degrade toward the object's own data, or toward something visibly neutral, so missing data shows as missing.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 44: When an owner instruction contradicts a measured constraint, re-rank the ladder rather than exempt the thing
**Status:** ACTIONED
**Date:** 2026-08-19 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** shell / header
**Issue:** He asked for the nav icons back. `ui/shell.js` carried a measured ruling that removed them — a director's row needs exactly 100% of the 1072px bar with words alone. The obvious moves were both wrong: exempt the icons from the collapse ladder (the row overflows and destinations vanish) or add them at the bottom rung (they never appear at his window width, so the instruction is not delivered). What worked was to move them UP one rung — the ladder now gives up the word "Search" first, which this site already gives up on a phone — and make the icon row tighten its own padding so the measured need came back to 753px against 753px of room.
**Suggested improvement:** Add to the framework skill: **a degradation ladder is a priority list, and an owner instruction is an edit to the ranking, not an exception to the mechanism.** Ask what the row can give up that he has not asked for, before deciding his ask does not fit.
**Principle:** A graceful-degradation system already encodes what matters least. A new requirement is a re-rank. Exempting something from the mechanism destroys the guarantee the mechanism exists to give.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 45: One file declaring the same base rule twice silently undoes every modifier written between the two copies
**Status:** ACTIONED
**Date:** 2026-08-19 · **Session context:** seven-fix session, his second look · **Skill:** badger-intranet-design · **Type:** open-source · **Phase-Area:** components / buttons
**Issue:** He reported every edit pencil and arrow on the site was squashed. `components.css` declares `.btn` at line 161 and again at line 1473, and `.btn-icon` — which sets `padding:0` so a 44px box can hold a 28px disc — sits between them. The second `.btn` re-states `padding:0 var(--s4)`, so every icon button on the site had 18px of padding each side and 8px of content: the disc rendered 6px wide and its 15px pencil 4px wide by 15px tall. It had shipped that way and nobody had reported it, because a 4px hairline inside a correct-looking round button reads as a thin icon rather than as a broken one.
**Suggested improvement:** Add to the design skill's pre-flight: **grep for a second declaration of any base class before adding or debugging a modifier of it** — `grep -n '^\.btn{\|^\.btn {' file.css` — and where a duplicate exists, write the modifier at (0,2,0) (`.btn.btn-icon`) so it cannot depend on line order. Add "does this component's base class appear more than once in this file?" to the CSS section.
**Principle:** Specificity is only half the cascade; the other half is source order, and source order is invisible in a 2,500-line file. A modifier written before a second copy of its base is not a modifier at all. Where a duplicate base exists, raise the modifier's specificity rather than move it — position is a fact about today's file, specificity is a fact about the rule.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 46: Rebuild the untouched tree before accepting blame for a defect reported right after a change
**Status:** FOLDED
**Date:** 2026-08-19 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** method
**Issue:** He reported the squashed pencils immediately after opening the preview I had just built, and the natural read was that the header work had caused them. Before touching anything I extracted the pristine tarball into a second directory, folded it, and ran the same measurement: identical 4px pencil. The fix was then the right fix rather than a revert of work that was fine, and the commit message could say the fault predates the branch instead of implying it did not.
**Suggested improvement:** Add to the framework skill's debugging section: **when a defect is reported in the same breath as a change, measure it on a pristine build FIRST.** The cost is one extract and one fold; the alternative is reverting good work, or shipping a fix whose commit message quietly takes blame for something it did not do.
**Principle:** Adjacency in time is the weakest evidence of cause and the most persuasive. A second tree is cheap and settles it in one measurement. This is the same instrument as verifying against a pristine reference, pointed at causation rather than at content.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 47: a request can collide with itself, and the question has to carry the arithmetic
**Status:** FOLDED
**Date:** 2026-08-20 · **Session context:** advancing the intranet to v25 · **Skill:** skill-router · **Type:** internal · **Phase-Area:** questions
**Issue:** One prompt held two instructions that could not both be satisfied: "renumber so the real record starts at 1" and "a clear map from v0.1 to v25, v25 will be the goLive version". Nothing in the routing pass looks for that. The first question round asked about the old end of the numbering as if it were an independent choice, he answered "renumber the whole history", and only counting the entries afterwards showed that his own answer moved go-live from 25 to 17. The recovery was a second single question carrying the count — eight entries below the record, so restarting at 1 lands today on 17 — and he settled it in one click.
**Suggested improvement:** Add a line to skill-router's routing pass, step 1: **read the request for internal collisions before reading it for task shape.** Two instructions in one prompt that constrain the same artefact are a fork whether or not either sounds ambiguous on its own. And add to the "Ask, never make him type" section: **a collision question states the arithmetic in the question stem, not in an option description** — he needs to see 8 and 17 before he reads the options, or he is choosing between labels.
**Principle:** An ambiguous instruction and a self-contradicting pair of instructions look identical until you do the counting. The counting is the question's content, not its preamble.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 48: `git checkout --` cannot restore a file on the Cowork device mount
**Status:** FOLDED — already held in full by the `deliver-runnable-commands` memory (18 Aug), which names the lock routine, the `tmp_obj` litter and `git show HEAD:<file> > <file>` as the checkout substitute. Re-derived here from scratch because the memory was not read before reaching for `git checkout`; the fold is the disposition, and the lesson is to open that memory before the first git write, not after the first failure.
**Date:** 2026-08-20 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** environment
**Issue:** Obs 46's instrument — measure on a pristine tree before accepting blame — was pointed at a gate run this session, to prove four `ops/check.mjs` failures predated the change. `git checkout -- <paths>` failed with `unable to unlink old '<path>': Operation not permitted`: the mount can write and rename but not delete, and checkout's restore path unlinks first. `git show HEAD:<path> > <path>` is a plain write and works. Same session: `git add` and `git commit` both SUCCEED but leave `index.lock`, `HEAD.lock` and `tmp_obj_*` litter they cannot unlink, and a leftover `index.lock` will block the next git write until it is `mv`d aside.
**Suggested improvement:** Add to the framework skill's environment notes, beside the existing rmdir/EPERM entries: **to restore a pristine copy on this mount use `git show HEAD:path > path`, never `git checkout --`.** And: **before any `git add`/`git commit`, move `.git/index.lock` aside if it exists** — git leaves it behind on this filesystem, so the routine is `[ -f .git/index.lock ] && mv .git/index.lock .git/_stale-locks/...` in the same command as the add.
**Principle:** A filesystem that refuses `unlink` breaks every tool whose write path is delete-then-create, and each one fails with a different message that does not name the cause. Prefer the operation that only ever writes.

### Observation 49: after a data-shape change, ask whether the gate passes for the right reason
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** gates
**Issue:** Renumbering eight versions from `v1`–`v8` to `v0.1`–`v0.8` broke one assertion loudly (the `/^v\d+[a-z]?$/` pattern) and three quietly. `num(v) = Number(String(v).replace(/[^\d]/g, ""))` strips the dot and read `"v0.1"` as `1` — the correct sort position, arrived at by deleting the character that carried the meaning, and correct only until a `v0.10` reads as `10`. The reconstructed-set assertion then compared those accidental integers against a hardcoded `[1..8, 12, 17, 20]` and passed. Had the loud failure not existed, the change would have shipped with two assertions that no longer tested anything.
**Suggested improvement:** Add to the gate-writing section: **when a data shape changes, run the gate and then read every assertion that touches the changed field and say why it passes.** A green assertion after a shape change is evidence of nothing until its reason is stated. Calibrate the changed ones with deliberate breaks in both directions before committing — four here (bad pattern, removed entry, wrongly marked entry, unmarked entry), each caught by the assertion that names the cause.
**Principle:** A check that passes by accident has already stopped working, and it fails silently forever after. The loud break is the lucky one — it is what sends you to look at the quiet ones.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 50: naming paths in `git add` does not bound a commit — the index can already hold another session's work
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** advancing the intranet to v25 · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** git
**Issue:** Both commits this session ran `git add <two or three named paths>` and nothing else. The first (`05a6df8`) landed exactly 3 files, because `git diff --cached --stat` was run immediately before it and showed 3. The second (`a77df81`) landed **13** — my 2 plus 11 belonging to a session working in the same folder at the same time (`MAP.md` rewritten at 01:35, `repo/assets/js/pages/events.js`, `ui/shell.js`, `app.js`, three stylesheets, four backend files including a new `netlify/lib/weburl.mjs`, and a new untracked `NAV-OPTIONS-PREVIEW.html` that appeared mid-session). That session had staged its work; my commit swept it up under a message describing only my two files. Nothing was lost — the commit holds exactly what is on disk — but that session's own explanation of its change does not exist anywhere, and on its next `git status` those files read as clean, which looks like "I already committed". I did NOT rewrite history to fix it: `git reset --soft HEAD^` under a live concurrent session risks destroying a commit it lands in the same second, and the damage from leaving a mislabelled unpushed commit is strictly smaller than the damage from that race.
**Suggested improvement:** Change the framework skill's git rule from *"name every path in the `git add`"* to: **`git diff --cached --name-only` immediately before EVERY commit, and refuse to commit if the list is not exactly the list you staged.** Once per session is not enough — the index is shared state and a concurrent session mutates it between your first commit and your second. Add the concurrency check to the same place: **before any commit, `git status --short` and compare against the session-start snapshot; a tracked file modified in the last few minutes that you did not touch means somebody else is in the folder.** And add the standing rule: **never rewrite history in a folder showing live third-party writes** — report it instead and let the owner sequence the repair.
**Principle:** A precise `git add` bounds what YOU stage, not what gets committed. The index is a shared mutable buffer, and the only statement about a commit's contents that is true at commit time is the one read at commit time.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 51: the other half of Obs 50 — my session is the one whose work was swept
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** events pop-up, visited links, search word, AI Use Policy save, https:// normalisation, nav options preview · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** git
**Issue:** The eleven files Obs 50 names as "belonging to a session working in the same folder" are mine. Confirmed by hashing every one against `HEAD:<path>` — all eleven are byte-identical inside `a77df81`, whose message describes only the changelog generator. My own `git add` never succeeded: on this mount it exits 0 and stages nothing, because it writes `.git/index.lock` and cannot rename it into place, so `git diff --cached` reported 0 files immediately after an add that reported success. Exit code 0 from `git add` is NOT evidence that anything was staged here. I wrote the change's explanation to `COMMIT-MSG-20260820.txt` at the repo root so the description exists somewhere, since the commit's message does not carry it.
**Suggested improvement:** Two corrections. (1) Amend the `deliver-runnable-commands` memory, which currently states the bridge RUNS git add and commit: it does not, reliably — on this repo, on 20 Aug, `git add` succeeded once out of five attempts and silently staged nothing the other four times. The safe framing is **read-only git through the bridge; every write is a line Nicholas pastes.** (2) Add to Obs 50's rule the verification it implies: **after `git add`, assert `git diff --cached --name-only` is non-empty and equals what you named — exit 0 is not the check.**
**Principle:** On a filesystem that refuses `unlink`, a tool whose commit step is rename-over-lock reports success for a write that did not land. Verify the STATE after every write, never the exit code.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 52: a preview about a piece of chrome must first read what that chrome contains on EVERY route
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** badger-intranet-design · **Type:** open-source · **Phase-Area:** preview
**Issue:** Asked for navigation options, I built five of them against the screenshot: a header row and a sub-bar holding "the five areas". Shipped, looked at, and only then — prompted by his "be sure your options are realistic and won't collide with the existing pages" — did I read `var SUB_NAV` (app.js:9409). It is a table keyed by PAGE and carries **four different rows**: the areas on Home; that area's live modules inside an area; Overview plus a track's parts inside a track module; and nothing at all in Admin and Training. Three of my five options were wrong in a way that would have produced a wrong build — "delete the second bar" silently deletes the only in-chrome route between the pages inside an area and between the parts of a training track. Two further facts also went unread: the five area pages are five bespoke renderers with no shared template, so anything changing an area page's shape is five edits; and there is no header account menu at all, so "move Account and Admin into a circle" — drawn in four of the five options as if free — is a new control.
**Suggested improvement:** Add to the design skill's preview section, above the drawing step: **before proposing a change to any shared chrome, enumerate every state that chrome has and what it contains in each, by reading the table that fills it — not by reading the screen you were shown.** A screenshot is one state of a stateful component. Concretely for this site: the sub-nav has four states, the header has three (`out`, `signin`, `in`/`notice`), the fit ladder has three rungs.
**Principle:** A screenshot shows one row of a truth table. Proposing to delete a component after seeing one of its states is proposing to delete the states you did not look at.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 53: a form step may only refuse what it is showing
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** bss-intranet-wizards · **Type:** open-source · **Phase-Area:** forms
**Issue:** "Edit AI Use Policy" could not be saved by anyone. Its Finishing step calls `reqDerivedElsewhere()`, sees the item is finished by SIGNING, and draws one disabled word — no link field is rendered at all. Its `validate()` nonetheless tested `d.url`, which for that record is `#/module/ai-policy`, an in-site route that was never going to satisfy `/^https?:\/\//`. So the wizard failed the save with a sentence about a field that was not on screen, and there was no way out but Cancel. The defect had two independent halves: a hidden field being validated, and a validator that did not accept an address shape the rest of the app accepts.
**Suggested improvement:** Add to the wizard skill a rule with a check: **every `validate()` returns null for any field its own `render()` did not draw this pass** — and the pre-flight is to open each step, list what it renders, and diff that against what it validates. Add the second half separately: **a URL validator on this site accepts `https://`, `http://` where already allowed, `mailto:`, `tel:`, `#/…` and `/…`** — the shapes the app itself stores.
**Principle:** A refusal a person cannot act on is worse than no validation, because it removes the exit as well as the action. If the field is not on the screen, the screen has no standing to refuse it.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 54: a control inside a hover card cannot be reached
**Status:** FOLDED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** badger-intranet-design · **Type:** open-source · **Phase-Area:** components
**Issue:** The events month grid and agenda opened a preview card on `mouseenter` and closed it on `mouseleave` of the ANCHOR. That card carried an "Open" button. Moving the pointer from the row towards the button leaves the row, which closes the card, which removes the button — so the only way to press it was a keyboard user who had focused the anchor. It had shipped and survived review because on a screenshot it looks correct. His instruction ("the hover information doesn't need the open button") is the same finding arrived at by using it.
**Suggested improvement:** Add to the design skill's component rules: **a card shown on hover carries information only. Any control in it must be reachable, which means the card survives the pointer travelling to it — and if it does, it is a menu, not a preview.** Pair rule: **when hover and click open the same thing, they are one behaviour with a redundant trigger; when they should differ, hover tells and click acts.**
**Principle:** A control whose own dismissal condition includes the path to it does not exist. Interaction defects of this class are invisible in every static artefact — screenshot, spec and diff alike — and only appear when somebody moves a pointer.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 55: a preview that only renders inside the package is a preview he cannot look at
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** navigation options · **Skill:** badger-intranet-design · **Type:** open-source · **Phase-Area:** preview
**Issue:** Twice in one session the options page failed at its only job. First it rebuilt the header by hand in its own CSS instead of using the product's, and he said so: *"the options don't accurately reflect how the Intranet looks now so it's not possible to tell."* Rebuilt to mount the real `shell.js`, it then reached him as **Times New Roman** — because PREVIEW-STANDARD rule 2 says LINK the real stylesheets, and a linked preview only resolves `repo/assets/css/…` when the file sits beside `repo/`. He opened the copy from the chat card. A preview delivered anywhere except in-place therefore renders with no CSS at all, and the failure looks like the design is broken rather than like the file is orphaned.
**Suggested improvement:** Two changes to the preview standard, both concrete. (1) **A preview of any shared component MOUNTS that component's real code — `BSI.shell.create()`, the real `components.button()` — and expresses each option as a DELTA on it** (a scoped stylesheet block, or a move of the component's own node), with the delta printed under the drawing. A hand-rebuilt chrome is not a preview of the chrome. (2) **Rule 2 gets a delivery clause: a preview that will be opened anywhere other than in the package is BUILT, not linked** — a script inlines the real sheets, fonts, sprite and scripts, stamps each block with its path, byte count and sha1, and the html is a build output that is never hand-edited. `tools/nav_preview/build_preview.py` is the working example. This does not reopen the copied-token defect rule 2 exists to stop, because nothing is retyped and the whole file is regenerated in one step.
**Principle:** A preview's dependencies travel with it or it is not a preview. And a component preview that redraws the component is testing the drawing, not the component — the only faithful preview is the real thing plus a diff.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 56: a delta applied to a self-managing component is undone by that component
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** badger-intranet-design · **Type:** open-source · **Phase-Area:** components
**Issue:** Two options needed Account and Admin out of the header row, so the preview removed those `<li>` nodes. They came back. `fit()` in shell.js keeps its own `SLOTS` array of every `<li>` it built and, on every re-measure, re-inserts all of them before the overflow item — so a hand-deleted node reappears on the next resize, and a hand-inserted one ends up in the wrong place because the re-inserted originals land after it. Caught only by dumping the rendered row and comparing it against what the delta claimed to have done; the screenshot at the moment of paint had looked right.
**Suggested improvement:** Add to the design skill: **when demonstrating a change to a component that manages its own DOM, express the change in CSS (`display:none`, `order`) rather than by moving or deleting nodes** — CSS survives the component rebuilding itself, node surgery does not. And to the preview pre-flight: **assert the rendered result after the delta, in code, not by looking at one frame** — enumerate the row and compare it against the intended list.
**Principle:** A component that rebuilds itself owns its DOM, and any edit you make to that DOM is a race you will lose on the next resize. Change what it renders THROUGH, not what it rendered.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 57: fmt() is the SERVER's sentence mechanism, and a gate says so
**Status:** ACTIONED — fixed in the same session; the rule is now in the commit message and belongs in the framework skill.
**Date:** 2026-08-20 · **Session context:** building his Option A · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** copy
**Issue:** The new section-row label interpolates an area's title, so I reached for `fmt("app:subnav:lab-in-area", "In {area}", {...})` — the site's own interpolation helper. `gates/placeholders.mjs` raised two P1 `fmt-unkeyed`: **every `fmt()` call must carry an `srv:` key**, because `fmt()` exists for sentences the SERVER also says and the gate checks both halves agree. A client-only chrome string has no server half. The fix is `edt(key, "In {area}").replace("{area}", …)` — still edit-keyed, no fake server key. Found by running the gate after the change, not by reading the helper first.
**Suggested improvement:** Add to the framework skill's copy section, one line: **`fmt()` is only for strings the backend also produces (`srv:` keys). A client-only string that needs a value interpolated uses `edt()` plus `.replace()`.** And keep the general habit that caught it: run the affected gate after adding any new string, before the build.
**Principle:** A helper's name says what it does; the gate says what it is FOR. Where the two differ, the gate is the rule.

### Observation 58: a folder listing is not a publishing contract — read the publisher
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** welcome-email GIFs · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** deploy
**Issue:** I handed him a publish command twice, and both versions would have failed silently. The first copied files into `public/` — which `ops/build_public.mjs` regenerates and `.gitignore` excludes, so they would have been wiped and never committed. The second put them in `repo/assets/email/`, correctly, but `.gif` is not in `ALLOW_EXT` in `ops/publish.mjs`; `copy()` drops an unlisted kind into a `skipped` list printed at the end of a build log nobody reads. Either way the e-mail ships with two broken pictures and nothing errors. Both were found only after reading `netlify.toml`, `build_public.mjs`, `publish.mjs` and `.gitignore` — which happened after the command had already been given, twice.
**Suggested improvement:** Add to the framework skill's deploy section: **before promising anyone a public URL for a new file, read the three things that decide whether it travels — the publish directory, the copy allowlist, and the ignore rules — not the folder listing.** On this repo specifically: static files that must reach the CDN go in `repo/assets/<something>/`, never `public/` (generated) and never `repo/assets/img/` (walked by `fold_preview.py`, counted by `_probe_q31_style.mjs`). New file kinds need a tenth entry in `ALLOW_EXT` with a reason beside it.
**Principle:** A build that drops a file into a list instead of raising is a build that will let you promise something untrue. Read what decides, not what exists.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 59: when his own stated decision pattern covers the fork, lead with it
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** skill-router · **Type:** internal · **Phase-Area:** asking
**Issue:** He rejected a line under the banner heading, so I offered four replacement wordings. Rejected. Four more, aimed at confidence. Rejected: *"too tacky."* The fifth round proposed cutting the line entirely and he took it at once. His project instructions state the pattern in the first person: *"I remove before I add. Given the choice, I delete the page, the count, the sentence, the column, the menu. Propose the removal first and tell me what is lost."* Three rounds of his attention were spent generating options for a thing whose stated answer was to have none of it.
**Suggested improvement:** Add to skill-router's asking rules: **before building a question's options, check the five decision patterns in his project instructions and put the one that matches FIRST, labelled, with what is lost stated.** For any "make this wording better" fork, "cut it" is option one by default. He can decline it in one click; generating four alternatives he will reject costs a round.
**Principle:** A user who has written down how he decides has already answered most questions. Reading that is cheaper than asking, and asking anyway reads as not having read it.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 60: ship the build, not just the artifact, out of an ephemeral container
**Status:** ACTIONED — the kit was built, verified byte-identical and written to his disk in the same session.
**Date:** 2026-08-20 · **Session context:** same · **Skill:** unrouted · **Type:** open-source · **Phase-Area:** handoff
**Issue:** Both GIFs were rendered from HTML pages, fonts and four derived logo files that existed only in the session's cloud container. The finished GIFs were delivered; the machinery was not. Any later change — one word, one colour — would have meant rebuilding the whole apparatus from nothing, including a logo repair that had needed shape-matching to find. The gap was invisible while the container was alive.
**Suggested improvement:** For any generated visual asset, deliver a kit beside it: the sources, the fonts, the derived files, and one script that rebuilds the artifact. **Then run the script and compare the output byte for byte against what was shipped, before claiming it reproduces.** Here it did — same bytes, same frame count — and that check is the only reason the claim is worth writing down.
**Principle:** An artifact you cannot rebuild is a one-off, whatever it looks like. The deliverable is the artifact plus the means of making the next one.

### Observation 61: the product's own motion vocabulary is an asset — grep for it before inventing
**Status:** FOLDED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** badger-intranet-design · **Type:** internal · **Phase-Area:** motion
**Issue:** He asked, offhand, *"maybe some waves?"* I read it as decorative wave shapes and was about to draw one. Grepping the folded preview for `wave` first found `@keyframes wave` already in the site's stylesheet — the hand rotating −9°, +7°, −5°, +3° over `--dur-wave:1500ms` after `--delay-wave:450ms`, which is the bookmark waving hello on the sign-in screen. Using those exact numbers made both pictures move the way the product already moves, and it turned a decorative request into a brand one. It also exposed a constraint worth recording: the shipped lockup is one flat image, so the hand had to be cut out of it before it could rotate.
**Suggested improvement:** Add to the design skill's motion section: **the site's motion tokens and keyframes are part of the design system — `--dur-wave`, `--delay-wave` and `@keyframes wave` are named, and anything animated for this org reuses them rather than inventing a curve.** Add the practical note too: the lockup ships flat, so any animation of the hand needs `bss-wordmark-white.png` + `bss-hand-wave.png` (hand at x18 y32, 214×276 inside the 700×415 lockup).
**Principle:** A vague request for motion is usually a request for the motion the product already has. Grep the stylesheet before opening the drawing tools.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 62: prove a destructive edit against copies, and let its own rollback find the bug
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** porting the changelog to semantic versioning · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** method
**Issue:** The port rewrites every entry on a page at once and patches the check that guards it — the least reversible edit in that file's life — and three other sessions were writing in the same folder. So it was built as a script with guards, a timestamped backup and an automatic rollback, then run **against copies in a scratch tree** holding only the two targets plus the renderer and stylesheet the check reads. The first run FAILED there: one edit commented out a block that contains comment blocks of its own, so the first inner terminator closed the wrapper early and the file stopped parsing. The rollback restored both files unprompted and the bug was fixed before anything real was touched. The fix was to stop commenting and cut the region bounded by the file's own two markers instead — which is the rule already held for state blocks, applied to code.
**Suggested improvement:** Add to the framework skill: **an edit that rewrites a whole data file or patches a gate is built as a script with a backup and an automatic rollback, and proved in a scratch tree containing only what the check actually reads.** Building that tree cost one `cp` line; it caught a syntax error that would otherwise have landed in a shared folder. And add the specific trap: **never comment out a region that may contain comments — cut it between markers.** JavaScript block comments do not nest, so wrapping any real code in `/* */` is a coin flip.
**Principle:** A rollback you never exercise is a claim. Running the destructive path against copies exercises it for free, and the run that fails in the scratch tree is the run that paid for itself.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 63: a CSS comment that quotes a token declaration closes itself
**Status:** ACTIONED — fixed the same hour; the anti-pattern is now written in place in components.css.
**Date:** 2026-08-20 · **Session context:** fixing the section row he had just seen live · **Skill:** badger-intranet-design · **Type:** open-source · **Phase-Area:** css
**Issue:** Fixing a wrong radius token, I wrote a comment explaining the mistake and quoted the declaration verbatim: ``tokens.css says `--radius-round:50%; /* a circle */` ...``. **CSS comments do not nest.** The quoted `*/` closed my comment forty lines early, and everything after it — the `.sub-link` radius, the hover rules, the current-item colour — became garbage the parser silently dropped. The visible result was the exact two defects I was fixing, still present, plus a third: the row's items reverted to brand red because their `color` declaration had been dropped too. Caught only by re-measuring computed styles in a real browser after the fix; the diff read perfectly.
**Suggested improvement:** Add to the design skill's CSS section: **never quote a comment marker inside a comment — refer to a declaration in prose, or quote only its value.** And to the CSS pre-flight, a mechanical check that costs nothing: **count `/*` against `*/` in any stylesheet you edited and compare the count to the same file at HEAD** — a change in the DIFFERENCE means a comment was opened or closed by accident, which no linter in this package looks for.
**Principle:** A syntax that terminates on a two-character sequence has no idea it is inside a quotation. Any language whose comments do not nest turns an explanation of a bug into the bug.

### Observation 64: a token whose name sounds right is not the token
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** badger-intranet-design · **Type:** open-source · **Phase-Area:** css
**Issue:** I wrote `border-radius: var(--radius-round, 999px)` intending a stadium pill. `--radius-round` is **50%**, and tokens.css's own inline comment calls it "a circle"; the stadium token is `--radius-pill: 999px`, whose comment reads "a chip, a segmented control, a badge" — literally the thing being built. The fallback `999px` never fired because the token exists, so the wrong value shipped and the pill rendered as an ellipse. He spotted it in a screenshot before any check did; no gate on this site tests a border radius.
**Suggested improvement:** Add to the design skill: **before using any `--*` token, read its declaration and its comment in tokens.css — do not infer the value from the name.** Where a fallback is written into a `var()`, remember it only fires when the token is UNDEFINED, never when it is defined-and-wrong, so a fallback is not a safety net for the wrong name. The token file's comments are the specification and are worth quoting in review — in prose, per the observation above.
**Principle:** A named constant hides its value on purpose; that is the point of it and also the risk. Naming is a hint, the declaration is the fact.

### Observation 65: a shared component is where cohesion is cheap — find it before editing pages
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** "have the links area be similar to how it looks in resources ... one cohesive look" · **Skill:** badger-intranet-design · **Type:** open-source · **Phase-Area:** design-system
**Issue:** Asked to give five pages the banded header Resources had, my first plan was to insert markup into four page renderers — four edits, four chances to diverge, and on a site whose five area pages are already five bespoke renderers. Grepping for the header markup first found `pageHead()`, a helper with **eighteen call sites**, and `.page-head`, its one class. The whole change became one CSS block, one modifier on the helper, and one attribute written by the router. The four-edit version would have shipped four slightly different bands.
**Suggested improvement:** Add to the design skill, before any "make these pages look alike" work: **grep for the markup you are about to duplicate and count its call sites. If a helper already emits it, the change belongs in the helper.** And the corollary that made it safe here: **when a shared component changes appearance on screens you cannot test, put the new look behind a MODIFIER the helper adds** — one word removes it everywhere, which is the rollback you want when the browser gates cannot run.
**Principle:** Cohesion is a property of how many places a thing is defined, not of how carefully each place is edited. Find the one place first; if there is not one, the first change is to make one.

### Observation 66: a second colour system needs a fence written down, not a convention
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** badger-intranet-design · **Type:** open-source · **Phase-Area:** design-system
**Issue:** He asked for a colour per page — green Resources, yellow Links, red Events, purple People, green Training. This site already has ONE meaning for colour: **ownership**, whose directorate a thing belongs to. A page colour is a second meaning for the same signal, two of his five collided (green twice), and three of the hues were already spoken for by directorates. Rather than picking silently I put both to him as questions: the collision (he chose teal for Training) and the coexistence (he ruled "page colour on the top bar only"). The ruling then became a written fence in tokens.css beside the new variables, not a convention someone has to remember.
**Suggested improvement:** Add to the design skill: **when a request introduces a second meaning for a signal the system already uses, name the conflict and put it to him before building — and write his ruling as a comment beside the tokens it governs, stating where the new meaning is allowed and where it is not.** A design system's rules survive in the file that would have to be edited to break them; anywhere else they are folklore.
**Principle:** Two meanings for one signal is not a bug until the day they meet on the same element. Deciding where they are allowed to meet, in writing, is what stops that day arriving.


### Observation 67: Count the components that do a job before proposing a look
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** "these pages feel uncohesive, redesign the page header" · **Skill:** badger-intranet-design · **Type:** internal · **Phase-Area:** intranet / design
**Issue:** The brief read as a taste problem. Grepping first turned it into a census: FOUR components draw the top of a page — `.page-head.is-band` (pageHead, most pages), `.rf-strip` (renderFinder, Resources only, with its page colour typed as a literal), `.ev-head` (events.js, no band and its intro inside the head), and `.find-top`, which has ZERO call sites and exists only as CSS. Two of the four were invisible from the screenshots. Had the preview been built from the screenshots it would have proposed a look for a component the site does not use and missed the two that make it feel incoherent.
**Suggested improvement:** In `badger-intranet-design`, under "Showing him a screen", add: *before drawing any option for a shared element, grep every class that renders it and count the call sites of each. Report the count. A class with zero call sites is dead CSS and deleting it is part of the proposal.*
**Principle:** "These feel inconsistent" is a census question before it is a design question. The answer is a count of implementations, and the count is got by grep, never from a screenshot.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 68: A styling attribute derived from the URL shape fails silently on nested routes
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** intranet / routing
**Issue:** `intranet.css` colours the page band from `body[data-page]`; `app.js` sets that attribute to `parts[0]`, the first segment of the address. `#/resources` and `#/events` resolve. `#/module/links`, `#/module/people` and `#/module/training` all set `data-page="module"`, match no rule, and keep the default red — so three of the five pages he ruled colours for the same morning could never receive one. Nothing errors, nothing logs, and the default is a real colour, so the failure looks like a design decision.
**Suggested improvement:** Add to `badger-intranet-framework`: *an attribute that selects styling is written by the code that knows what it is rendering, never derived from the address's shape. Where one is derived, list every route that reaches it and check each resolves — a fall-through to a default that is itself a valid value is unobservable.*
**Principle:** A lookup whose miss-case is a plausible value cannot be caught by looking. Enumerate the callers, not the rule.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 69: preview_check.py cannot be run against a self-contained preview
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** self-contained-preview · **Type:** internal · **Phase-Area:** intranet / tooling
**Issue:** `tools/preview_check.py` was written for a preview that LINKS the real stylesheets. Run against a build output that inlines them it reported 237 findings, and 0 of them were attributable to the preview's own rules — every one came from the inlined product sheets, mostly `components.css`'s `.own-*` classes setting `--acc`/`--tint`/`--acc-ink`, which is the documented mechanism read as redefinition. The verdict line still says DO NOT SEND FOR PORTING, so a clean preview reads as a failing one and the check stops being run.
**Suggested improvement:** Teach the checker to skip regions between the `INLINED BY build_preview.py` banners `build_preview.py` already writes, or take a `--only-authored` flag. Until then, `self-contained-preview` should say: *attribute every finding to a line range before quoting a total; a build output's total is not its own.*
**Principle:** A gate that cannot tell authored code from inlined code reports the dependency's shape as the author's defect, and the first thing that happens is that the gate stops being run.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 70: A hash-only iframe src change does not reload the frame
**Status:** FOLDED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** self-contained-preview · **Type:** open-source · **Phase-Area:** preview harness
**Issue:** The options preview drives an embedded stage by setting `iframe.src` to the same file with a different hash, so media queries answer to the iframe's own width and 320px is genuinely checkable. Setting a hash-only src does NOT reload the frame — measured, all three top-bar states painted identically and the buttons appeared to do nothing. The stage had read its parameters once, at load.
**Suggested improvement:** Add to `self-contained-preview`: *an embedded stage driven by the address must listen for `hashchange` and re-apply, not rely on a reload. Verify by reading a computed style out of the frame after each control, not by looking at it.*
**Principle:** Same-document navigation is not a load. Any harness that passes state through a URL fragment needs the listener, and the proof is a measurement taken from inside the frame.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 71: A design preview cannot prove the join — only the port can
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** page-header redesign, mock preview then real port · **Skill:** self-contained-preview · **Type:** open-source · **Phase-Area:** intranet / preview
**Issue:** The options preview stood in its own content under each head — one white card per page — so every option's "the block below joins the band" looked correct in all six. Ported into the real app, two of the five pages have a TRANSPARENT WRAPPER as the band's next sibling (`.rf-pop-host`, `.lk`), so the join rule rounded something with no surface: Resources met a card that kept its own 14px top corners and Links opened onto bare cream with a square edge. A third page's intro sat at 0px because it renders inside `.ev-page` and the flow rule is `#view > [data-flow]`. None of the three was visible in the preview, and all three were found in the first measurement pass after the port.
**Suggested improvement:** Add to `self-contained-preview` and to PREVIEW-STANDARD rule 4: *where a preview stands in content for the block NEXT to the thing being designed, list the real next-siblings on every affected page and say what each one is — a card, a transparent wrapper, a bare paragraph. A stand-in neighbour proves the component and hides the seam.*
**Principle:** A preview proves what it draws. It cannot prove a relationship to something it substituted.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 72: A CSS edit that breaks the parser passes every gate
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** tooling / CSS
**Issue:** A scripted edit inserted a block of explanatory prose that began without `/*` — the text landed after a closed comment, and the stray `*/` that followed made the browser discard the next rules. `node ops/check.mjs` passed, every suite green, no error in the console, no page error. It was caught only because the join measurement was RE-RUN after the edit and one page's number had moved back: Training went from joined to a 34px gap. Nothing else in the toolchain would have said a word.
**Suggested improvement:** Add to `badger-intranet-framework`: *after any CSS edit, re-measure the property you edited on a rendered page. CSS has no parse error — an unterminated comment, a stray brace or an unknown token silently discards the declarations around it, and every gate on this site reads the source or the DOM, not the cascade.*
**Principle:** A language with no failure mode needs a measurement, not a test. Green gates are evidence about what they read.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 73: Take the baseline twice before believing it
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** unattended-run-protocol · **Type:** internal · **Phase-Area:** tooling
**Issue:** The first `node ops/check.mjs` on an untouched tree reported "1 check(s) failed — nothing should be deployed". The second run, on the same tree with no edit between them, reported "everything passed". The first run was creating something the working copy lacked. Had the port started after one run, a pre-existing failure would have been attributed to the edit — or worse, a real regression would have been dismissed as "it was already failing".
**Suggested improvement:** Add to `unattended-run-protocol`: *a baseline is two identical runs on an unedited tree. One run measures the tree AND the first-run side effects together, and a comparison against it is a comparison against both.*
**Principle:** A first run is a setup step wearing a measurement's clothes.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 74: `device_stage_files` drops a call over ~20 MB and reports success
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** landing the repository tidy-up · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** the device bridge
**Issue:** Staging a 38 MB bundle returned `{"ok":true,"dispatched":true}` and nothing ever arrived. Three 8 MB chunks in one call (21 MB) did the same — polled for two minutes, nothing. Two 8 MB chunks in one call (16 MB) arrived in under fifteen seconds. The advertised 400 MB per-file cap is not the binding constraint; a per-call transfer budget is, and it fails silently.
**Suggested improvement:** Add to `badger-intranet-framework`, beside the four bridge failures it already lists: *keep every `device_stage_files` call under 16 MB; `split -b 8m` anything larger, stage one or two chunks per call, reassemble with `cat` and verify with md5. `ok:true` is not evidence of arrival — stat the destination.*
**Principle:** This is the same silent-success failure as `git add` over the bridge, one tool along. Any bridge operation's return value is a claim about dispatch, never about arrival; verify the destination, not the exit code.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 75: A fast-forward script must enumerate untracked-here-but-tracked-there BEFORE handover
**Status:** ACTIONED — 2026-08-21. The batch-one landing script computes the set at RUN time on his
machine rather than being written against a measurement taken hours earlier, removes the members
whose content already matches, moves the rest into a dated backup folder and names them, and was
rehearsed against three hand-built folders (a differing collision, an identical one, and a folder
that had moved on). Measured on his real folder afterwards: the set is empty. The insight that
closed it is 75's own — handle the set, and build the fixture by hand.
**Date:** 2026-08-20 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** git handover
**Issue:** The landing script handled exactly one file that was untracked on his disk and tracked in the incoming commits — `docs/PORT-SAFETY-PROMPT.md` — and held it in a scalar, not a list. `tools/make_map.py` was in the same category, differed from the committed copy, and git refused the fast-forward at step 5. He diagnosed and finished it by hand. The rehearsal did not catch it because the simulation was built from the bundles, so it only ever carried the untracked files I already knew about — it could not surface a category it was constructed from.
**Suggested improvement:** Add to the git-handover recipe: *before writing the script, run `comm -12 <(git status --porcelain -uall | grep '^??' | cut -c4- | sort) <(git ls-tree -r --name-only <incoming-tip> | sort)` on the real machine. Every path it prints is a file git will refuse to overwrite. Handle the set, never a named example — and build the rehearsal fixture from the real machine's untracked list, not from the bundle.*
**Principle:** A simulation built from the same source as the artefact can only test what that source knows. The one input it cannot supply is the state of the machine it is standing in for.

### Observation 76: `.gitignore` does not untrack, and a `git ls-files` check will say so
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** repository hygiene
**Issue:** The handoff's step for two stray files was `printf '/changelog-*-proposed.json' >> .gitignore`. Both were already tracked, and `tools/make_map.py` builds its root-file list from `git ls-files`, so the ignore rule changed nothing and the P1 stayed. It needed `git rm --cached` as well. The handoff had been measured carefully and was still wrong here, because it measured the finding and not the remedy.
**Suggested improvement:** Add to `badger-intranet-framework`: *an ignore rule only affects files git is not already tracking. Before writing one as a fix, run `git ls-files -- <path>`; if it prints, the fix is `git rm --cached` plus the rule. And re-run the check that produced the finding, rather than reasoning that the remedy addressed it.*
**Principle:** A remedy is a claim about behaviour and gets verified like any other. Measuring the problem is not measuring the fix.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 77: A guard that reads the DISK is wrong in a folder several sessions share
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** gates
**Issue:** The tidy-up's new document guard globbed `*.md` at the root and called anything undeclared a governing document. His working folder carries 81 untracked files at the root, twelve of them notes from sessions still running. Every one would have been reported and `npm run check` would have ended "nothing should be deployed" over scratch paper — on the very first run after landing, where it would have read as the tidy-up having broken something. Two sibling tools in the same repo already read `git ls-files`.
**Suggested improvement:** Add to `badger-intranet-framework`: *a check that asserts something about "the repository" reads `git ls-files`, never the filesystem, with the disk walk as a stated fallback where git cannot answer. A working folder is not a clone, and on this project it never has been.*
**Principle:** `ops/check.mjs` says it itself: a gate that is wrong in the folder people work in is a gate they turn off. Choosing the input set is choosing whether the gate survives.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 78: Renaming a file leaves its own header lying about it
**Status:** ACTIONED
**Date:** 2026-08-20 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** repository hygiene
**Issue:** The tidy-up renamed `ops/_probe_search.mjs` to `ops/suite_search.mjs` — deliberately, and `gates/registry.mjs` records why. The file's own header still named `_probe_search.mjs` three times, including in the two commands it tells you to run, neither of which would work. Nothing detected it: the rename is invisible to every gate, and a comment has no failure mode.
**Suggested improvement:** Add to `badger-intranet-framework`: *after any `git mv`, grep the moved file for its own old basename and grep the tree for it too. A rename made for legibility that leaves a header naming the dead path has moved the confusion rather than removed it.*
**Principle:** A file's header is a claim about the file, and it is the claim least likely to be re-read — the same class as a stale promise in a member-facing page, at a smaller scale.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 79: A calibration killed part-way LEAVES ITS PLANTED DEFECT IN THE TREE, and then goes quiet about it
**Status:** ACTIONED
**Date:** 2026-08-21 · **Session context:** audit batch one · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** gates
**Issue:** `repo/assets/js/app.js` carried `if (prev) { /* calibration: the edit is dropped */ }` — the exact string `gates/cal_roundtrip.mjs` case 1 writes to break the build on purpose. A run was killed part-way, `--repair` was never run, and the broken file was committed on 14 August and shipped in all 68 commits since. Two live consequences: the demo silently discards every edit to an existing event and answers ok, and the calibration itself became a permanent no-op, because `s.replace(original, broken)` finds no anchor once the tree already holds `broken` — so it reported on a build it had not changed. Proved both ways in a real browser through `window.BSI.host.api`: the edit is dropped on the deployed tree and survives after restoring the line.
**Suggested improvement:** Add to `badger-intranet-framework`, in the calibration rules: *(a) a calibration that patches a source file registers its restore in a `finally` AND writes a marker file, and the runners refuse to start while the marker exists; (b) a calibration case asserts its `from` string is present exactly once BEFORE patching, and reports "the anchor is gone" as a FAILURE, never as a skip; (c) restore a leaked mutation to the string the calibration expects, not to a better rewrite, or the calibration stays dead.* `ops/suite_notice.mjs --calibrate` shows the shape: it asserts the anchor count first and prints the anchor loss as a finding.
**Principle:** A tool that deliberately breaks the tree is a tool that can leave it broken, and the failure is silent in both directions — the defect looks like source, and the check looks green. Anything that writes a defect on purpose owes a way to prove it did not stay.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 80: A HANDOFF DOCUMENT IS A CLAIM, and four of this one's did not hold
**Status:** ACTIONED
**Date:** 2026-08-21 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** handover
**Issue:** `HANDOFF-FIX-BATCH-ONE-20260821.md` opened by saying every anchor was re-confirmed against the live tree, and its anchors were all correct. Four of its **explanations** were not. (1) "Expect parity to go red" — parity measures shapes and tiers and never sees a dropped write; what the leaked mutation actually killed was a calibration. (2) The proposed replacement line used `s.events.indexOf(prev)`, and `prev` is a transformed copy, so that is always -1 — the fix as written would not have worked. (3) "Two Mock comments become wrong and must be rewritten": both describe the last-super guard, which was already closed and stays closed. (4) "In the container it is fully green": `gates/editing.mjs` times out on the unmodified tree at 5916d7f. Each was cheap to check and each would have cost a wrong edit.
**Suggested improvement:** Add to `badger-intranet-framework`'s document-verification rule: *a handoff's ANCHORS and its EXPLANATIONS are separate claims with separate confidence. Re-confirming line numbers says nothing about the mechanism written beside them. Before acting on "expect X to fail", run X on the unmodified tree; before pasting a proposed line, read the variables it names.*
**Principle:** The same rule the project already holds for state blocks and defect notes, one level up: the more carefully a document says it was verified, the more specifically you have to ask what was verified.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 81: A COMMENT trips a gate that reads a handler's own text
**Status:** FOLDED
**Date:** 2026-08-21 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** gates
**Issue:** `gates/parity.mjs` infers a Mock handler's tier from the words between its `action ===` and the next one. The Mock already hoists its refusal SENTENCES above every handler for exactly this reason, and says so. A new explanatory COMMENT inside the roster-import handler contained the two words that mean the top tier, and parity went P0 saying the two halves disagreed about who may call `adminImportPeople` — a tier that had not moved. The existing rule was written about strings and did not reach comments.
**Suggested improvement:** Widen the rule in `badger-intranet-framework`: *inside a Mock handler, the phrase that names the top tier is a TIER DECLARATION, whether it is in a string or a comment. Write "the top tier" in prose there.* And add to the parity header: this class of false positive, with the fix.
**Principle:** A gate that reads free text has made every word inside its window load-bearing, including the words nobody thought of as code. Where that is the design, the constraint belongs where people write, not only where the gate reads.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 82: "Fix the five sites" was ninety-five, and the answer was one line in the emitter
**Status:** FOLDED
**Date:** 2026-08-21 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** client
**Issue:** The brief named five renderers that interpolate an admin-editable field into `ed()` unescaped. A parse of every call site found 105 with an expression body, of which 10 escaped — so 95 were open, not 5, and the convention written beside `edfb()` ("the values are escaped by the caller, same as everywhere else in this file") was true of a tenth of the file. Escaping at 95 call sites is a list somebody keeps in step by eye, which is this repo's most-paid-for defect class. Escaping inside `ed()`/`edb()` with a `raw` opt-out is one place and defaults safe; three call sites genuinely wanted markup, and a measurement across every module JSON over the forty field names those call sites read found zero carrying markup. Proved non-regressive by rendering all 31 routes before and after: zero differences.
**Suggested improvement:** Add to `badger-intranet-framework`: *when a brief names N call sites of one emitter, parse the call sites before fixing any of them; if the emitter has a safe default available, the fix belongs in the emitter with an opt-out, and the proof is a before/after render of every route rather than a re-read of the diff.*
**Principle:** A convention that only some call sites follow is not a convention, it is a coincidence with a comment. Move it into the function and the next call site inherits it.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 83: Two tier-2 gates are dead against the current admin pane and tier 1 cannot see it
**Status:** ACTIONED
**Date:** 2026-08-21 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** gates
**Issue:** Measured on a pristine 5916d7f: `gates/roundtrip.mjs` round-trips 3 of 12 flows and prints 9 P0s, every one of them "the control this gate looks for is not on the screen" — the events and resources panes were rebuilt and the selectors were not. `gates/editing.mjs` dies at line 588 waiting for `.site-nav a[data-nav="account"]`. Identical on the modified tree, so both are pre-existing. Neither is in tier 1, so `npm run check` had been ending "nothing should be deployed" on the `editing` line alone for long enough that it reads as background noise, and `roundtrip`'s nine were being seen by nobody.
**Suggested improvement:** A batch of its own: repoint both gates at the rebuilt panes, or declare the flows NOT COVERED with the reason, which `roundtrip` already has a section for. Add to `badger-intranet-framework`: *a browser gate's selectors are a claim about a screen that somebody else owns; when a pane is rebuilt, the gates that drive it are part of that edit.*
**Principle:** A check that fails for a stale reason trains people to read its failure as weather. That is worse than not having it, because the slot looks filled.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 84: Adding one account to a suite that ends with `bootstrap` deletes the build account
**Status:** DISCARDED
**Date:** 2026-08-21 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** suites
**Issue:** `ops/p2_accept.mjs` ends by re-seeding the build account through `bootstrap`, whose `CEILING` is two people. Four accounts added earlier in the file pushed the roster past it — and `bootstrap` DELETES the target's rows BEFORE it checks the ceiling, so the re-seed removed the build account and then refused to recreate it. The failure surfaced as "Incorrect email or password" on the last line of an otherwise green suite, which points at credentials rather than at a roster count. The new assertions were moved to `ops/suite_areaimport.mjs`, which creates accounts and does not re-seed.
**Suggested improvement:** Add to `badger-intranet-framework`: *a suite that ends with `bootstrap` has a hard budget of two accounts for its whole run. Put new roster assertions in a suite that does not re-seed, and say so where the budget is spent.* And a one-line fix worth doing: move `bootstrap`'s ceiling check ABOVE its DELETE, so a refusal leaves the account intact.
**Principle:** An order-of-operations bug in a guard turns a refusal into a deletion. A check that can destroy what it is protecting when it says no is the wrong way round.

**Resolved 2026-08-26 (DISCARDED):** did not generalise, or superseded by a later-numbered observation; closed in the 26 Aug consolidation.

### Observation 85: Split “reachable” from “renders” — this sandbox's browser cannot fetch what curl can
**Status:** ACTIONED
**Date:** 2026-08-21 · **Session context:** adding a Drive picture to a training step · **Skill:** badger-drive-images · **Type:** internal · **Phase-Area:** intranet / images
**Issue:** The §4 rule is to prove a remote picture by loading it. In this container the two halves of that disagree: `curl` to `lh3.googleusercontent.com` returns 200 / image/png / 1600x1174, and headless Chromium on the same URL fails `net::ERR_CONNECTION_RESET` — through the proxy on port 41235 as well. A render check taken at face value would have reported the picture broken and sent someone to re-share a file that is already shared.
**Suggested improvement:** Add to `badger-drive-images` §4: *the four checks split into two runs in this environment. Reachability and content type come from curl. Geometry — natural size, drawn size, the zero-height trap — comes from serving the SAME BYTES from localhost and rendering the real component. Never report a browser fetch failure against an allow-listed Google host as a defect in the page without checking curl first, and say plainly that the final in-browser load is the owner's to confirm.*
**Principle:** When two clients on one machine disagree about a URL, the disagreement is the environment. Measure the thing you control and name the thing you do not.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 86: A picture that contradicts its slot's brief silently reverses the ruling that put it there
**Status:** ACTIONED
**Date:** 2026-08-21 · **Session context:** same · **Skill:** badger-intranet-design · **Type:** open-source · **Phase-Area:** intranet / content
**Issue:** The name-tag slot carries an editor-only `brief` saying *"two tags side by side on a plain background, fictional or blank names only."* He supplied a candid photograph of two identifiable people with a real staff name legible on the tag, and ruled it in after being shown what was in it. Applying only `fig.src` would have left the brief telling the next editor to replace his picture — a standing instruction to undo a decision, invisible to everyone but the person who eventually acts on it.
**Suggested improvement:** Add to `badger-intranet-design`: *a slot that carries its own written brief has TWO fields, not one. When a picture lands that the brief would not have asked for, rewrite the brief in the same edit to record what is there and who chose it. An unrevised brief is a scheduled reversal.*
**Principle:** Instructions to a future editor are part of the content. Changing the content and not the instruction leaves the file arguing with itself.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 87: Show the owner what is IN the file before asking him to rule on it
**Status:** FOLDED
**Date:** 2026-08-21 · **Session context:** same · **Skill:** photo-compliance-scan · **Type:** open-source · **Phase-Area:** photos / governance
**Issue:** The request was one line — "add an image to the name tags" — with a Drive link. Opening it and enlarging the tag showed two identifiable students, a drawn annotation, and a real staff member's full name, against a slot whose own brief says blank or fictional names only. Put to him as a plain question naming those three facts, he ruled to use it as-is, which is his call to make. Had the picture gone in unopened, a decision about real students' faces would have been made by nobody.
**Suggested improvement:** Add to `photo-compliance-scan`: *before any supplied photograph of real people reaches a page, open it, enlarge anything that could carry a name or a badge, and put what you found to the owner as facts — who is identifiable, what text is legible, where it was taken — with the destination's own written rule quoted beside it. The question is one round; not asking is a decision.*
**Principle:** A file name is not evidence about a photograph. Look at it, then let the person with the authority decide with the same facts you have.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 88: The shared log moved 11 entries mid-session — the re-read guard is what caught it
**Status:** FOLDED
**Date:** 2026-08-21 · **Session context:** same · **Skill:** task-observer · **Type:** open-source · **Phase-Area:** logging
**Issue:** This session appended at 70 and 73, then went away to do an hour of build work. The next append asserted the highest was 73 and found **84** — another session had written eleven entries in between. The assertion stopped the write instead of stamping three duplicate numbers into a shared file.
**Suggested improvement:** None owed. This is an instance of the protocol's own pre-append re-read working exactly as written, recorded so the rule has a measurement behind it rather than only a rationale.
**Principle:** Folded into the existing collision-safe shell — the value of the guard is that it fires on a normal day, not a bad one.

### Observation 89: Filter on the field the SERVER derives, never on the id a director can rename
**Status:** ACTIONED
**Date:** 2026-08-21 · **Session context:** "fix the coming up section of programs, it should draw from the events" · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** intranet / events
**Issue:** Programs' Coming Up matched `e.type === "craft" || e.type === "workshop"`. A type id comes from the `event_types` kv key, which a director edits from the Event Types card — rename or re-mint one and the list silently empties, while the Events page keeps drawing the same record as a Craft Night in craft orange, because THAT page resolves the type through `typeTeam()` instead of comparing it raw. The record already carried `team`, derived server-side by `netlify/lib/evteam.mjs` from a closed set of seven, backfilled by migration 011 and guaranteed on every read by `eventsPayload()`. The module's own header comment even listed `team` among the fields available. Two screens, one record, two answers — and the wrong one on the page the owner opened.
**Suggested improvement:** Add to `badger-intranet-framework`, beside "THE SERVER DOES NOT READ THE SITE'S OWN DATA FILES": *where a record carries BOTH a user-editable id and a server-derived classification of the same thing, every filter, count and colour reads the derived one. A comparison against an editable id is a comparison against something a director can change from the admin panel without knowing what it breaks. The tell that you have this defect: two screens disagree about one record and neither is obviously wrong.*
**Principle:** An identifier a person can rename is data. A classification the server derives is a fact. Query the fact.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 90: Reshape one Mock seed to the live shape — the answer to parity's stated blind spot
**Status:** FOLDED
**Date:** 2026-08-21 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** verification
**Issue:** The framework already says parity "says nothing about the VALUES either half puts in a field", and this is exactly that defect: the Mock seeds `type: "craft"`, so the demo passed and the live site failed, with every gate green. It was closed by changing ONE seed to the shape the live store actually holds — `type: "cn-2627", team: "craft"` — folding two previews and running the same page against the old code and the new one: old said "Nothing is booked yet" with no items, new listed the craft night. Then the seed was put back, and both old and new still listed it, proving no regression.
**Suggested improvement:** Add to `badger-intranet-framework`'s verifying section: *when a defect is "works in the demo, empty on the site", do not reason about it — reshape the ONE Mock seed to the shape you believe the server stores, fold a second tree from the unmodified source, and run the same screen against both. A two-line output naming the before and the after is the whole proof, and restoring the seed afterwards is part of it.*
**Principle:** The cheapest reproduction of a values-mismatch is a seed that lies the way production does.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 91: A control must look like what it does
**Status:** FOLDED
**Date:** 2026-08-21 · **Session context:** "fix the home page search bar to just be the same search bar as the one on the top right" · **Skill:** badger-intranet-design · **Type:** open-source · **Phase-Area:** intranet / design
**Issue:** Home's front-door bar was a text input labelled "Find a page, a person, or a link". It searched nothing — it dimmed the cards already on Home — and its own no-match sentence read "Try Search for pages, links, and people", pointing at the real one in the header. The site had two things shaped like search and only one that was. Replacing the input with a BUTTON that opens the real panel was the fix, and the reason it had to stop being an input is the same reason it was wrong before: a box you can type into that does not accept typing is the same lie one layer down.
**Suggested improvement:** Add to `badger-intranet-design`: *the element type is part of the promise. A text field promises typing, a button promises an action, a link promises a destination. When a control's job changes, change the element, not just the handler — and check whether any copy elsewhere on the site is now describing behaviour that has gone (the tour stop describing this bar's dimming had to be rewritten in the same edit).*
**Principle:** An affordance is a claim. Wiring a different behaviour behind an unchanged shape leaves the claim false.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 92: the folded preview inlines every page file; the published build fetches per page
**Status:** ACTIONED
**Date:** 2026-08-21 · **Session context:** "I want the search function to look for any of the words on any of the pages" · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** intranet / architecture
**Issue:** The site search index was extended to read the words inside pages, out of `DATA.modules`. On the folded preview that index is complete, because `fold_preview.py` inlines all 22 data files into `window.__INLINE_DATA__`. On the published build it would have been nearly EMPTY, because `routeNeeds()` deliberately asks only for the files the page about to be drawn actually reads — Home holds `training` and `links` and nothing else. Every browser gate in this repo renders the folded preview, so no check in the suite could have caught it: the feature would have passed everything and shipped broken to members. The fix was `warmSearchData()`, fetching the missing files through the existing `ensureData()` when the search panel opens, which also keeps the five gated modules on `api("moduleContent")` at tier `user` rather than inventing a second fetch path. Proved with a second probe driven against `ops/dev.mjs` — the real function, a real database, `public/` — where the gated file is a 404 on the CDN and arrives through the action.
**Suggested improvement:** Add to `badger-intranet-framework`, beside the Mock-parity rule and the "no check renders the published path" note: *`DATA.modules` is NOT a complete picture of the site outside the preview. Any feature that reads across more than one module's data — search, an index, a cross-page count, a sitemap — is a preview-only feature until it names how the data arrives on the published build. The tell is the same one as Mock parity: the preview is the generous environment, so a feature that works there has been tested against the wrong half.* And record the `ops/dev.mjs` probe as the way to prove it.
**Principle:** A feature that reads data another part of the system fetches lazily is a feature whose test environment decides whether it works. Name where the data comes from on the real path before writing the code that consumes it.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 93: signing in to ops/dev.mjs takes three screens and ten seconds, and two probes read that as broken
**Status:** ACTIONED
**Date:** 2026-08-21 · **Session context:** same · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** intranet / verification
**Issue:** `badger-intranet-framework` records one gotcha for driving `ops/dev.mjs` — the seeded director is must-change, so call `changePassword` first. Three more cost time in this session and none is written down. (1) The first call into pglite runs the migrations, so the login round trip takes about **ten seconds** on a cold server; a probe waiting 2.5s reads a stuck "Signing In…" and reports the build broken. (2) A seeded account has accepted nothing, so it lands on `#/notice` FIRST — `#notice-tick` plus the agree button — and the must-change screen is only after that. (3) The must-change screen is the ACCOUNT page's own password card (`#p-cur`, `#p-new`, `#p-new2`, form `#f-pass`), and `page.click` on its submit button times out; `form.requestSubmit()` works. The false diagnosis was avoided only by running the same failure against a pristine tree first and finding it identical.
**Suggested improvement:** Replace the single must-change line in `badger-intranet-framework`'s "Drive the PUBLISHED path" recipe with the full sequence: wait on `location.hash !== "#/signin"` with a 90s timeout, never on a clock · notice gate (`#notice-tick`, then the agree button) · password change through `#f-pass` with `requestSubmit()` · then the app. And add the general line: *when a driving step hangs, run it against a pristine tree before diagnosing your own change.*
**Principle:** A slow or multi-screen precondition presents exactly like a defect in the thing you just wrote. The cheapest discriminator is the unmodified tree, and it is cheaper than the hypothesis.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 94: a CSS red filter over the white lockup deletes the heart
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** Compliance Training announcement GIF · **Skill:** badger-motion-gifs · **Type:** internal · **Phase-Area:** email pictures / brand
**Issue:** `assets/subject-template.html` renders the mark as `bss-wordmark-white.png` + `bss-hand-wave.png` with `filter:brightness(0) saturate(100%) invert(9%) sepia(89%) saturate(6000%) hue-rotate(357deg)` to make it red. That filter maps every non-transparent pixel to one red, so the heart — which the shipped white lockup does not carry as a separate colour anyway — cannot exist in the output. The first build shipped a solid red hand with no heart and nothing errored. Nicholas caught it by looking: *"make sure if you are using a red logo the heart is white."* The canonical `brand/bss-lockup-red.png` already carries a cream heart; the fix was to split THAT file instead of tinting the white one. The skill's "four image files you cannot regenerate by hand" table names `bss-lockup-white-redheart.png` and `bss-hand-white-redheart.png` for red-on-white surfaces but says nothing about the cream-on-cream case, and the template's filter route is the default a new subject inherits.
**Suggested improvement:** In `badger-motion-gifs`, under "The logo, and the four files you cannot recreate": *On a cream or white ground the mark is `brand/bss-lockup-red.png`, split — never the white lockup recoloured. A hue filter collapses the artwork to one colour and silently removes the cream heart. `split-lockup.py` (in the compliance kit) cuts the wordmark and the hand out of the same source, so they recombine with no seam.* And change `assets/subject-template.html` to use the split red pair by default, so the filter route is not what a new subject starts from. Add to the pre-flight: **the heart is visible in frame zero.**
**Principle:** A colour transform applied to artwork is a claim that the artwork has one colour. Where a mark carries a knocked-out detail, recolouring is not a cheaper route to the other version — it is a different, wrong mark, and it fails silently.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 95: site-tokens.md disagrees with the live page on radius and on every ownership hue
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** same · **Skill:** badger-motion-gifs · **Type:** internal · **Phase-Area:** email pictures / tokens
**Issue:** `references/site-tokens.md` states "Corners are 9px, not round. Nicholas's instruction" and gives Business as `#6E4194`. Measured off `#/module/compliance` in `TRAINING-AND-LOOK-PREVIEW.html`: `.step-card` and the hero band are **14px**, and Business Development's registry accent is `#304674` / tint `#DCEAF3`. Neither the per-step ribbon hues (`#B60000`, `#346B4F`, `#304674`, `#4F4F7D`, `#E1BF4B`, `#0479A8`, `#A99A6F`) nor their tints nor the chevron `clip-path` nor the Caveat kicker appear in the token file at all. A picture built from the token file alone would have read as a different product. Building from the token file is exactly what the skill tells you to do: *"Use these values rather than re-deriving them."*
**Suggested improvement:** Demote `references/site-tokens.md` from source of truth to starting point, and make the live read mandatory: *Open the actual page in the folded preview and measure it before drawing. The token file records what was measured once; the site has moved since.* Then record the reading recipe, because it is not obvious: `TRAINING-AND-LOOK-PREVIEW.html#/signin` → sign in as the demo super admin (the roster is in `gates/portready.mjs`) → set `location.hash` → click any `Skip` button to clear the tour → read `getComputedStyle` off `.step-card`, `.step-ribbon`, `.tr-ring`, `.mod-meta`. Thumbnails come out of the page as data URIs, which is better than guessing which landmark each module owns.
**Principle:** A token file derived from a live surface starts drifting the moment it is written, and it drifts invisibly because it stays internally consistent. Any instruction to prefer the derived copy over the source needs an expiry, or it converts a convenience into a defect.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 96: the site's own hues are inputs to the contrast check, not exemptions from it
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** same · **Skill:** badger-motion-gifs · **Type:** internal · **Phase-Area:** email pictures / accessibility
**Issue:** Two of the eight step ribbons carry white text on the live site at ratios an email picture should not ship: `#E1BF4B` (Responsibility & Documentation) is **1.79:1** against white, `#A99A6F` (Space & Inventory) is **2.79:1** against white and only **4.25:1** against charcoal, so neither text colour clears 4.5:1 on it. `email-motion-images` requires "text contrast at 4.5:1, measured, not eyeballed", while `badger-motion-gifs` says to match the site exactly — the two instructions collide on precisely these two hues and the skill does not say which wins. Resolved here by flipping step 5 to charcoal text (6.62:1) and darkening step 7's ribbon alone to `#7F7453` (4.64:1 in white), leaving both tints untouched.
**Suggested improvement:** Add to `badger-motion-gifs` under the colour section: *Matching the site does not extend to matching a contrast failure. Measure every text-on-hue pair in the picture; where a live hue cannot carry either text colour at 4.5:1, darken the hue for that element only and keep the tint. Record the substitution in the kit README so the next build does not "correct" it back.* The email is a fixed image with no user styling and no zoom, so it has less headroom than the page it copies, not more.
**Principle:** Fidelity to a source stops at the source's defects. When two loaded skills conflict on a measurable value, the one carrying the measurement wins, and the substitution gets written down or it gets reverted by the next person matching the original.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 97: pulse() paints a soft shadow into a 128-colour palette
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** same · **Skill:** badger-motion-gifs · **Type:** internal · **Phase-Area:** email pictures / encoding
**Issue:** `assets/motion.js`'s `pulse()` writes `boxShadow = '0 0 0 Npx rgba(182,0,0,α)'` alongside its scale. `email-motion-images` bans soft shadows outright — "256 colours is the whole budget… gradients band visibly; dithering adds noise that defeats compression" — and a spreading translucent ring over a cream ground is exactly the gradient the rule is about. The skill directs you to `pulse` as one of the nine sanctioned moves, so the default path violates the constraint that governs it. Worked around here by clearing `boxShadow` immediately after the call, which is not discoverable.
**Suggested improvement:** Change `pulse()` in `assets/motion.js` to scale only, and note in the comment why the shadow is absent. If a ring is wanted, draw it as a hard-edged flat outline whose width animates, which costs one colour instead of a ramp.
**Principle:** A shared vocabulary that violates the constraint it is used under will be violated by every consumer that trusts it. Fix the vocabulary, not each caller.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 98: a showcase canvas is a choice, and 1200x800 was reading as a summary
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** same · **Skill:** badger-motion-gifs · **Type:** internal · **Phase-Area:** email pictures / composition
**Issue:** Every row of "Subjects worth a picture" gives 1200×800 for a showcase, and the canvas table offers three sizes, all short. Fitting the eight-module compliance track into 800px forced a flat list of one-line rows with no ribbons, no landmark thumbnails and no hero band — recognisably not the page. Nicholas asked for the opposite: *"it's okay if the GIF is longer and more vertically large, try to have it be similar to what is already on the website."* Rebuilt at 1200×1800 over 8s and the site's own components fit at ~1.75× with room to spare; the encoder absorbed it (661 KB at 128 colours and 15fps, against 425 KB for the short version) because the extra area is flat and static.
**Suggested improvement:** Add a fourth canvas row — **Tall showcase / full screen 1200 × 1800, displays at 600 × 900** — and a line beside it: *A screen with more than about five repeating elements needs the tall canvas. Compressing it to 800px does not lose detail, it loses the components that make the picture recognisable as the site.* Note the encoder behaviour so the size is not assumed prohibitive: area is cheap when it holds still, and `max_colors=128` on flat artwork costs nothing visible.
**Principle:** A canvas size chosen for the medium's convention rather than for the subject silently rewrites the subject. Count the elements the picture has to carry before picking the frame.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 99: the site's wave collides with its own wordmark, and same-colour merging hides it
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** Compliance Training announcement GIF · **Skill:** badger-motion-gifs · **Type:** internal · **Phase-Area:** email pictures / motion
**Issue:** `@keyframes wave` pivots at `transform-origin: 50% 8%` — 8% from the TOP, near the fingertips — so the WRIST is the part that swings, about 18px at a 220px-wide lockup. `references/site-tokens.md` describes that origin as what "makes it hinge at the wrist rather than spin", which is the opposite of what it does. In the canonical lockup the hand's right edge sits 3px from the "s" of "supports" and both are `#B60000`, so the swept wrist merges into the letter: the "s" appears to grow and shrink. It cannot be seen in a still and it survives z-order (painting the wordmark above the hand does nothing, because the hand arrives in the TRANSPARENT space beside the glyph, not on top of it). Nicholas caught it by eye — *"make sure the S isn't moving in the slim banner"* — after I had already shipped a build. The measurement, once looked for, was unambiguous: 74 changed pixels on the "s" at peak; frame-to-frame diffing of the lockup block found motion in exactly the wave window.
**Suggested improvement:** Two changes to `badger-motion-gifs`. (1) Correct the origin note in `references/site-tokens.md` and add the consequence: *the wrist is the swinging end, and it needs ~18px of clearance to the right of the hand's slot at a 220px lockup, scaling with the mark. The lockup provides 3px. Either widen the gap for the picture or leave the wave off.* (2) Add to the pre-flight a **freeze test**, since the eye cannot do this one: diff every frame's lockup block against its neighbour; after the mark's entrance completes, consecutive frames must be pixel-identical. Anything non-zero there is the wordmark deforming. The test is ten lines of numpy and it is the only thing that would have caught this before delivery.
**Principle:** Two shapes in one colour do not merely overlap, they merge, and a merge has no edge for the eye to catch — so a collision between same-coloured elements is invisible in review and obvious in motion. Where artwork animates next to artwork, the check has to be pixel arithmetic on the frames, not a look at the render.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 100: the pencil guard is on the parent, so a second picture in the same parent gets none
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** Style Guide image editing made link-only, matched to the intranet · **Skill:** badger-drive-images · **Type:** internal · **Phase-Area:** images / edit affordance
**Issue:** `addImgPencil` in the intranet's editor.js guards with `if (par.querySelector(":scope > .el-imgpencil")) return;` and section 6 of this skill records the parent-based approach as settled. Ported to the Style Guide it was calibrated by restoring that exact guard: **59 pencils for 60 stamped pictures**. The Style Guide's logo section puts two stamped images — the 92px hand and the 118px avatar — inside one `<div style="display:flex">`, so the first picture's pencil satisfies the guard and the second silently gets none. The page looks correct because the row still has a pencil in it. Section 6's own measurement (21 of 94 parents are `.img-slot`, 73 are `<figure>`) counted parents by TYPE and never asked how many parents hold more than one stamped image — the question the guard actually depends on.
**Suggested improvement:** Change section 6 to guard on the IMAGE, not the parent (`if (img.__pencil) return`), and add the count to the walk in section 2: how many parents hold two or more stamped images. Add the calibration: put two stamped pictures in one parent and require the pencil count to equal the picture count, not the parent count. Check the intranet for the same shape before assuming it is only a Style Guide layout.
**Principle:** An idempotency guard keyed on a container silently caps the container at one. Key it on the thing being decorated, and calibrate with two of them in one box — a count that matches the number of containers looks exactly like a count that matches the number of items until something shares.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 101: normalizeImageUrl matches its own output, so a second pass rewrites the chosen width
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** Style Guide image editing made link-only, matched to the intranet · **Skill:** badger-drive-images · **Type:** internal · **Phase-Area:** images / addresses
**Issue:** `DRIVE_ID` includes `googleusercontent\.com/d/([-\w]{20,})`, so `normalizeImageUrl` matches addresses it produced itself. Running it again with the default width turns a deliberate `=w400` into `=w1200`. Section 4 says the width is chosen, not copied — drawn × 2 up the ladder — and section 10 makes the same point for avatars, but nothing warns that the value is destroyed by the ordinary act of normalising on arrival, which is exactly what a server is supposed to do (`store.mjs` runs it over whatever `adminSaveOverrides` receives). Nothing anywhere reports a width having been changed; the picture still loads, so it reads as working. Measured here by writing the check first: a canonical `=w400` posted to a re-normalising handler comes back `=w1200`.
**Suggested improvement:** Add to section 4 and to section 7 (Traps): an address already in canonical form is stored as it arrived; only a raw link is converted. Ship the guard as a named constant beside the function — `CANONICAL = /^https:\/\/lh3\.googleusercontent\.com\/d\/[-\w]{20,}=w\d+$/` — and calibrate it by removing it and requiring a width test to go red. Then check whether `adminSaveOverrides` has been overwriting widths on the intranet all along; if it has, every slot narrower than 1200 has been over-fetching since the day it was linked.
**Principle:** A normaliser that matches its own output is not idempotent in effect, only in shape: it preserves the format and destroys the parameter. Any function applied 'on the way in' at more than one boundary needs a test that runs it twice and compares, not once and eyeballs.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 102: a calibration that did not run, and a backup taken from a broken tree
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** Style Guide image editing made link-only, matched to the intranet · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** verification / calibration
**Issue:** Two failures in one session, both of the class this file already names. (1) `sed -i ... && grep -c PATTERN file && node suite.mjs` — grep exits 1 when the count is 0, which is exactly the state a successful break produces, so `&&` swallowed the suite run. The output showed the break confirmed and then nothing, which reads as a clean pass. (2) A four-calibration loop hit the 2-minute shell timeout mid-run and the process was killed between breaking the file and restoring it; the next command opened with `cp cms.js /tmp/keep`, which captured the broken file as the pristine baseline. Three subsequent calibrations then reported four extra failures each, and the 'restored' run reported 19/23 instead of 23/23 — visible only because the restored run was checked against a known number.
**Suggested improvement:** Two lines in the Verifying section. **Never chain a calibration behind a command whose success depends on a count** — `grep` returning 0 is the state you engineered; use `;` and assert the grep result separately. **Take the pristine copy once, before the first break, name it PRISTINE, and never re-take it inside the loop**; restore from it, then re-run the unbroken suite and compare against a number written down before calibration started. A calibration loop that can be interrupted must restore in a trap, not on the next line.
**Principle:** The backup taken after the work has begun is not a backup, it is a snapshot of the damage — and a restore that is never checked against a number recorded beforehand cannot tell 'restored' from 'restored to the wrong thing'.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 103: edit-layer still ships an uploader for images; the address route belongs upstream
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** Style Guide image editing made link-only, matched to the intranet · **Skill:** edit-layer · **Type:** internal · **Phase-Area:** images / persistence
**Issue:** This skill's 'What editors can do' lists **Images: replace (auto-resized), alt text, width** — a file picker that stores bytes. The Style Guide's `cms.js`, which this skill names as its predecessor, did the same and committed a file into the repository for every picture edit. The intranet's fork removed the upload button on 17 August 2026 for reasons that apply to every page this skill builds: an uploaded picture is base64 in the store and is returned to every viewer on every load, roughly sixty characters becomes tens of kilobytes, and the organisation ends up with a second copy of a photograph nobody can find. Ported here, the whole feature is an allow-list, a normaliser, a panel with three refusals and an eight-second probe — about 90 lines. Separately: `cms.js` had NO keyboard path to image editing at all (a click handler on the `<img>` and a hover outline), and this skill's pre-flight asks for a caret matrix and a lost-work check but never asks whether every editable is reachable by Tab.
**Suggested improvement:** Offer the address route in `assets/editor.js` beside the uploader — a host allow-list the site declares, `normalizeImageUrl`, and the panel — and say in 'What editors can do' which one a deployed site should prefer and why. Add one line to the pre-flight: **every edit affordance is reachable by Tab and names what it edits** — an outline armed with a click handler is not a control.
**Principle:** An affordance that exists only as a hover style is invisible to a keyboard and silent to a screen reader, and it passes every check written about what the editor can do rather than who can reach it.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 104: two commits landed after the last map regeneration, and nothing at commit time noticed
**Status:** ACTIONED — Nicholas ruled the same day, asked as a question: *"the map should be updated before every push."* `.githooks/pre-push` rebuilds the map and refuses the push if that changed anything; calibrated three ways (clean tree exits 0 silently, a newly tracked file makes it refuse, a tool that cannot run makes it refuse rather than pass). The tier-1 map line stays as the fresh-clone guard. Retired: remembering to regenerate.
**Date:** 2026-08-22 · **Session context:** the map counter fix, handoff item 1 · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** generated files / enforcement
**Issue:** `MAP.md` is generated and tracked, and the only thing that checks it is `ops/check.mjs`, tier 1, run by hand. `.githooks/pre-commit` refuses on two things — a revert and a leak — and says nothing about a generated file being stale, so a commit that edits or adds a tracked file leaves the map wrong and exits 0. Measured at HEAD `e705864`: the last regeneration was `a983868`; `0c51809` then resized `app.js` and `intranet.css`, and `e705864` added two pictures under `repo/assets/email/`. The committed map was therefore wrong in five places — `app.js` 1860 against 1872 KB, `intranet.css` 511 against 513 KB, `419` tracked files against 421, `repo/` 154 against 156, and the probe count. The handoff written earlier the same day named the drift as **one** line, correctly, because it was measured one commit earlier: the map's staleness grows with every commit that does not regenerate it, so any figure quoting it is a claim with a commit id attached, not a number.
**Suggested improvement:** Put the decision to Nicholas rather than adding a third stop: either the pre-commit hook gains a map-freshness refusal (cheap — `python3 tools/make_map.py --check`, which already exists and exits 0 with a one-line verdict), or the map stays a tier-1 finding and the framework skill says plainly that a commit touching tracked files carries a map regeneration in the same commit. **No new gate unless it retires one** applies: a hook check would let the tier-1 map line stay as the fresh-clone guard only, not be removed.
**Principle:** A generated file that is also committed has two freshness horizons — the tool that writes it and the commit that invalidates it — and only the second one has a clock. If nothing at commit time re-derives it, its accuracy is a habit rather than a property, and it decays silently in exactly the direction that makes it look maintained.

### Observation 105: the leak check's DID-NOT-RUN message carries the same marker the hook reads as proof it ran
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** the map counter fix, handoff item 1 · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** verification / did-not-run detection
**Issue:** `.githooks/pre-commit` guards the leak check the way the runners guard a gate — empty stdout means DID NOT RUN — with `case "$LEAK" in *"precommit_check:"*) : ;; *) exit 1 ;; esac`. Measured today by running `python3 tools/precommit_check.py` with nothing staged: it prints `precommit_check: 0 file(s) checked, found by git diff --cached` and then `precommit_check DID NOT RUN: ... Either way this is not a pass.` The first line contains the marker, so the hook's not-run branch is skipped; the second line contains none of `REFUSE`, `refusing` or `P0`, so the refusal branch is skipped too, and the hook exits 0 on output that says in words it is not a pass. **What is measured is the string overlap, not the reachability** — I did not establish a real commit in which `git diff --cached` yields nothing, so this is a latent hole, not a demonstrated escape. It is the same class as the open item on `ops/check.mjs` being unable to tell "found problems" from "could not start".
**Suggested improvement:** The marker a checker prints to prove it ran must be one it cannot print when it did not: have `precommit_check.py` print `precommit_check: N file(s) checked` only on the path where N is greater than zero, and print the DID-NOT-RUN sentence under a different, unshared prefix. Then calibrate the hook by staging nothing and requiring it to refuse.
**Principle:** A did-not-run guard that greps for a token both states emit is decoration. The proof-of-life string has to be unreachable from the dead path, and the only way to know it is to run the check in its dead state and require the guard to fire.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 106: git over the laptop bridge leaves .git/index.lock behind and blocks his own commits
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** the map counter fix, handoff item 1 · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** environment / the bridge
**Issue:** The standing trap says git WRITES over the bridge are unreliable and reads are fine. Reads are not free. `git status` refreshes the index, which creates `.git/index.lock`, and the bridge cannot delete: `warning: unable to unlink .../.git/index.lock: Operation not permitted`. Found today at 15:13, a zero-byte lock left by a plain `git status`, which would have met his next `git commit` on his own machine with `fatal: Unable to create '.git/index.lock': File exists` — a failure that looks like a broken repository and has nothing to do with what he was committing. Cleared by moving it into `_to_delete/`, since `rm` is refused too. Every later git read in the session used `git --no-optional-locks`, which does not take the lock, and left none behind.
**Suggested improvement:** Add to the standing traps and to the environment section of this skill: **every git command run over the bridge is `git --no-optional-locks …`**, and a session that touches the repository over the bridge checks `ls .git/index.lock` at start and at end, moving any lock into `_to_delete/`. A read that leaves a lock is a write.
**Principle:** "Reads are safe" is a claim about intent, not about the filesystem. Classify a command by what it touches, not by what it returns — and on a mount that cannot delete, anything that creates a temporary file is a one-way operation.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 107: the bootstrap defect is real but it is not where the handoff put it, and the difference changes the fix
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** the map counter fix, handoff item 1 · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** backend / destructive ordering
**Issue:** The 22 August handoff records item 4 as *"`bootstrap` runs its CEILING check AFTER its DELETE, so a refusal removes the account it is protecting."* Opened `netlify/functions/api.mjs:442`: the ceiling IS checked before the deletes — `if (existing.length > CEILING) return refuse;` opens the `replace` branch, and `>` rather than `>=` is deliberate, because re-seeding the build account has to be possible at exactly two accounts. Written as the handoff describes it, the fix would move a guard that is already in the right place. The actual hazard is one step further down: the five `DELETE`s run, `existing` is re-read, and only THEN does `if (!username || password.length < MIN_PASSWORD_LEN)` return an error. **A `replace` call carrying a short password deletes the target account and then refuses, leaving neither the old account nor a new one** — and it is reachable at exactly the ceiling, which is the state the action exists to serve. The fix is to validate the username and the password before the first `DELETE`, not to move the ceiling test.
**Suggested improvement:** Fold into the verify-a-claim rule the specific case of a defect note that names a *mechanism*: the anchor (this action destroys before it refuses) held, the explanation (which test is misplaced) did not, and a one-line fix written from the explanation would have been wrong while still looking like the note. Where a queue item names a line of code, the brief for it quotes the code, not the note.
**Principle:** An inherited defect note is two claims — that something is broken, and why. They fail independently, and the second one is the one a one-line fix is written from. Open the code before writing the brief, every time, even when the note was measured yesterday by someone careful.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 108: a guard that permits an act nobody performs is a completion route that does not exist
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** Josie's report that the finished Canva Skills Guide never clears the Training badge · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** training / completion
**Issue:** `completeRequirement`'s module guard was hardened twice (S4 moved the decision off the client's `viaModule` onto the server's own `moduleWalked()`; T0 closed the ghost-id hole) and both rounds were about **refusing** correctly. Nobody checked that the ALLOWED path had a caller. It does not: `tickRequirementsFor()` is the only thing on the client that posts `completeRequirement`, and its two call sites are both inside the document-signing flow (`docSign`, `paintDocSign`). So `ai-use` completes by signature and `brand` completes by its self-tick, while **`skills-guide` and `compliance` — 40 skills and 77 sections, the second assigned to everyone — had no completion route at all.** Reproduced against the real function file on a fresh database: all 40 skills stored, row still `done:false`, badge unchanged; one `completeRequirement` call accepted and the badge drops. The guard was a door onto a corridor nobody walked down, and every gate was green because the guard tested is the refusal.
**Suggested improvement:** Add to the verifying section: **when a rule says "X is finished by doing Y instead", grep for the caller that performs Y and name it in the same edit.** A permission with no caller is a feature with no completion route, and it is invisible to a check written from the refusal side. Pair it with the existing "name the change that would make a check fail" rule — here the missing check is the positive one: after the walk, does the thing the guard permits actually happen?
**Principle:** Hardening a guard tests the NO. The YES needs its own caller and its own assertion, or the rule ships as a dead end that reads as a working feature — and the page saying "All skills complete" beside a list saying otherwise is what the member sees.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 109: the Mock's own data may not be loaded on the page asking the question
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** mirroring the completion fix into the Mock · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** mock parity / gated modules
**Issue:** The framework's standing rule is *the server does not read the site's own data files*. The mirror bit today. `mockModuleWalked()` builds its item list from `DATA.modules[moduleId]`, and a GATED module (`skills-guide`, `compliance`, `competencies`, `ai-policy`, `phishing`) is fetched **on arrival at its own page**, never at boot. Asked from the Training list, `DATA.modules["skills-guide"]` is undefined, `need` comes back empty and the answer is "not walked" — so the mirrored fix worked on the server and did nothing in the preview. Caught only by driving Chromium on the folded preview and watching the row stay outstanding; the source read said the two halves matched, and visiting the module page first made it pass, which is how a diagnostic nearly became a false all-clear. Closed by reaching into `window.__INLINE_DATA__`, which `mockNoticeDocument()` forty lines above already does for the same synchronous-dispatcher reason — an existing precedent, not a new mechanism.
**Suggested improvement:** Extend the Mock-parity recipe: **before mirroring any server rule into the Mock, ask which page will ask the question and whether that page has the data.** The server derives its item lists at build time and always has them; the client has only what `routeNeeds()`/`ensureData()` fetched for the page it is on. Name `__INLINE_DATA__` as the Mock's fallback for exactly this case, and note that it cannot be reached on the published build because the fold writes it and the Mock only runs where `CONFIG.API_URL` is blank.
**Principle:** Parity is not "the same code in both halves" — it is "the same ANSWER from both halves on the page that asks". Two mirrors can be byte-identical in logic and disagree because one of them is standing somewhere the data has not arrived.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 110: a deploy-liveness probe that greps the served bundle for a string the build strips is a permanent false negative
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** publishing the training-completion fix · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** deploying / verifying against the live site
**Issue:** After the push, a parallel session set a 13-minute poller watching `home.badgersupports.org`'s served `app.js` for `walkedFrom` and `mockModuleWalked`, and reported "still serving the pre-push build" because both counts were zero. Both counts are zero on EVERY build, before and after. `walkedFrom` is a server function and appears in `app.js` only inside a comment; `mockModuleWalked` is Mock code; `ops/build_public.mjs` strips both (`1807 KB of comments, demo code and JSON padding left behind`). Measured by building the pristine tree and the patched tree and comparing: the published `app.js` is **byte-identical**, same content hash, same versioned path `assets/v/v917930beed01/js/app.js`. Netlify's own deploy summary agrees — *"All files already uploaded by a previous deploy with the same commits"* — and the deploy was `ready` at 22:51:55Z on commit `5d00be9` with one function deployed. **The change was live the whole time the poller was reporting it was not**, and the poller would have run to timeout and sent us to read a build log for a deploy that had succeeded.
**Suggested improvement:** Add to the deploying section: **before watching for a marker in a published file, build both trees and diff the published artefact — if it is byte-identical, no marker exists to wait for.** A change that lives only in `netlify/` (or only in comments and Mock code inside `repo/`) cannot be observed in the static bundle at all; the deploy record's `commit_ref` plus `state: ready` is the observable, and the behavioural confirmation needs a signed-in look or the local published rig (`ops/dev.mjs`). Name the strip list explicitly: comments and the Mock never reach the CDN, so neither is ever a liveness marker.
**Principle:** "Verify against the live URL, never the deploy's own ready" assumes the live URL can SHOW the change. Pick the marker by building the artefact and finding the string in it, not by finding the string in the source — otherwise the probe is testing the build's minifier, and its silence reads exactly like a failed deploy.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 111: an uncommitted change in a shared working tree belongs to whoever commits next
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** the map counter fix and the account-setup fix · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** the shared folder / handover
**Issue:** The map counter fix was written into `tools/make_map.py` on his disk at 15:52 and left uncommitted, with a script for him to run. At 17:51 a different session working the training badge ran `git add` over its own work, swept up `tools/make_map.py` and a regenerated `MAP.md`, and pushed them inside `5d00be9` — a commit whose message is eight paragraphs about `completeRequirement` and says nothing about the map. The code is correct and it is live; the reason it changed is not in the commit that carries it, and nobody reading `git log -- tools/make_map.py` will find it. The same event invalidated the landing script written twenty minutes earlier: its tip guard refused, which is the one part of this that worked as designed. Two sessions were appending to the observation log at the same time in the same window (99 at 15:13, 103 at 15:18, 110 by 17:55), so the collision is not rare — it is the normal condition of this folder.
**Suggested improvement:** Add to the handover section of this file: **a change delivered to his disk but not committed is not yours any more.** Either (a) the session that writes a file also writes the commit — which the bridge cannot do, so it means handing him a script and asking him to run it before doing anything else, or (b) the delivery names the files in the reply as *uncommitted and unattributed*, so that when they appear inside somebody else's commit the record still exists somewhere. Every landing script keeps a full-SHA tip guard; it is the only thing that noticed. And when a session finds its own earlier work already committed by someone else, it says so rather than re-delivering the same diff.
**Principle:** On a working tree several sessions write to, the unit of ownership is the file, not the session. Anything left uncommitted is part of the next commit anybody makes, under their message and their reasoning — so an uncommitted change is not "pending", it is a claim on someone else's history that you have not told them about.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 112: "no upstream is configured" is a measurement; "so push with -u" is a guess that moves the work to the wrong branch
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** landing the account fix and the push stop · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** publishing
**Issue:** A session correctly measured that `loading-states-20260819` has no upstream — `.git/config` carries `[branch]` sections for `main`, `overnight-20260815`, `port-20260814` and `events-rebuild`, and none for this one — and concluded the publish command is `git push -u origin loading-states-20260819`. That command creates a **new remote branch of that name**, sets the upstream to it, and leaves `main` where it is: no production deploy, the account fix does not reach members, a stray branch appears on GitHub, and every later bare `git push` from that folder goes to the wrong place, silently, because the upstream is sticky. The evidence for the real command was one read away: `git reflog show origin/main` is eight consecutive `update by push` entries from this branch, and `PUBLISH-TRAINING-FIX.sh:72` and three copies of `ops/push_watch.sh` all spell it — **`git push origin HEAD:main`**. `git ls-remote --heads origin` cannot answer this from the bridge (no network, HTTP 403 through the proxy), so the reflog and the scripts are the only local evidence, and both were available.
**Suggested improvement:** Add to the publishing section: **the publish command in this repository is `git push origin HEAD:main`, and it is Nicholas's to run.** Never infer a push command from branch configuration; read `git reflog show origin/main` and grep the repository for `git push origin` before quoting one. Where a suggested command would change where future pushes go, say so in the same sentence as the command.
**Principle:** A missing configuration explains why the short command fails; it does not tell you what the long one should be. Inferring the destination from the absence of a setting is how work lands on a branch nobody deploys — and the failure is silent, because the push succeeds.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 113: an append-only log that must pass a leak check cannot quote a credential, even a fictional one
**Status:** FOLDED
**Date:** 2026-08-22 · **Session context:** landing the account fix and the push stop · **Skill:** task-observer · **Type:** open-source · **Phase-Area:** the log / secrets
**Issue:** Observation 95 recorded a reading recipe that quoted a demo account and its password verbatim. The pre-commit leak check refused the commit carrying the log. Both escapes were available and both were worse: widen the allowlist to cover a file that only ever grows, or pass `--no-verify`. The session instead rewrote the recipe to name the file the credential lives in and left the measurement steps untouched, and the commit went through. The log is nominally append-only, so this is an edit to a past entry — acceptable here because it removed a credential without changing a finding, but it is an edit, and nothing in the format records that one happened.
**Suggested improvement:** One line in the logging protocol: **a recipe cites where a credential lives, never the credential.** And where a past entry must be edited to pass a leak check, append `**Redacted:** <date> — <what and why>` to that entry rather than editing it silently, so the log still reads as append-only to whoever audits it.
**Principle:** A file that grows forever and is committed will eventually be scanned by something that refuses. Write every entry as if the scanner reads it, because it does — and prefer a pointer to a value for anything a scanner could plausibly object to.

### Observation 114: the day a renderer starts escaping by default, every hand-escaped literal becomes visible text
**Status:** ACTIONED
**Date:** 2026-08-24 · **Session context:** the security gate and the sign-in footer · **Skill:** bss-intranet-copy · **Type:** internal · **Phase-Area:** copy / escaping
**Issue:** Batch one of the 20 August audit made `ed()` and `edb()` escape by default, correctly, and measured the change the right way — all 31 routes rendered before and after, zero differences in rendered text. It did not catch this, because the sweep was over the copy STORE and this string is a hardcoded DEFAULT: `edb("app:signin:foot-legal", "Privacy, Terms &amp; Accessibility")` in `app.js`. Already escaped by hand, escaped again on the way out, so the sign-in page has been reading `Privacy, Terms &amp; Accessibility` to every member since that commit shipped. Nicholas found it by looking at the page. The grep that finds the whole class is one line — `\b(ed|edb|edt)\("[^"]*", *"[^"]*&(amp|lt|gt|quot|#39);` — and run across `app.js` and every page file it returns exactly one hit, the one he found. Twenty words of source, never run.
**Suggested improvement:** Add to the escaping section: **when a function starts escaping by default, the sweep has two halves — the stored values AND the literal defaults at the call sites — and the second one is a grep, not a render diff.** A render diff cannot see this: the page renders successfully, the entity is just visible. Add the grep to the copy skill's pre-flight so it runs whenever an escaping rule changes.
**Principle:** A render comparison proves nothing changed; it cannot prove what changed was wrong before. Where the defect is that output is now MORE correct-looking-but-wrong, the test is a pattern search over the inputs, not a diff over the outputs.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 115: a global reading measure quietly de-centres every centred block built from paragraphs
**Status:** ACTIONED
**Date:** 2026-08-24 · **Session context:** the security gate and the sign-in footer · **Skill:** badger-intranet-design · **Type:** internal · **Phase-Area:** layout / tokens
**Issue:** `base.css:117` sets `p { max-width: var(--maxw-read) }` — 62ch, right for prose. The sign-in footer is a 940px block with `margin: auto` and `text-align: center`, and it measured as centred: left 250, right 1190, mid 720, exactly like the sentence above it. Its two paragraphs measured 591px wide at mid **563**, because the measure caps them and `margin-left/right: 0` pins them to the left padding while `text-align: center` centres the words inside the narrow box. The block is centred; the text inside it is not, and it sits 157px left of everything above. Nothing catches it: `render` asserts the element paints and is on screen, which it is. `training.css:72` already carries the opt-out (`max-width: none`) for the same reason, so the pattern was known and undocumented.
**Suggested improvement:** One line in the layout section: **a centred block whose children are `<p>` needs `max-width: none` on those children, or it is centring an empty box around left-aligned text.** And when checking centring, measure the TEXT element, never the container — the container was correct in every reading here. Worth a sweep for other centred blocks built from paragraphs.
**Principle:** `text-align: center` centres text inside a box; it says nothing about where the box is. Two rules that are each correct — a reading measure and a centred container — compose into a defect that neither one contains, and it is invisible to any check that asks whether the element rendered.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 116: two ways a calibration reports a working guard as broken
**Status:** FOLDED
**Date:** 2026-08-24 · **Session context:** building gates/security.mjs · **Skill:** audit-rig · **Type:** open-source · **Phase-Area:** calibration
**Issue:** Building a nine-guard gate, the calibration failed on guard nine twice, and neither time was the guard wrong. (1) The mutation inserted a `DELETE` *below* the validation it was meant to jump ahead of — which is the FIXED order, so the gate was right to stay silent. A break placed on the correct side of the ordering it is meant to violate is not a break. (2) Corrected, it still failed: the anchor `const password = String(body.password || "");` occurs twice in the file, at `login` and at `bootstrap`, and `String.replace` takes the first — so the break landed in a different action and the gate again correctly found nothing. Both failures print as *the guard did not notice*, which is the most expensive possible misreport: the honest response to it is to weaken the guard until it fires.
**Suggested improvement:** Two rules for calibrations. **Assert the break landed where you meant it to** — compare before and after, and for a positional break assert the new text's index falls inside the region under test, not merely that the file changed. **Never anchor a mutation on a string you have not counted**; splice by index from the region's own start offset. And when a calibration fails, the first hypothesis is that the break is wrong, not that the check is.
**Principle:** A calibration failing is evidence about the calibration and the check in equal measure, and only one of them was written five minutes ago. A test harness that cannot distinguish "I broke the wrong thing" from "it did not notice" will be used to argue for weakening the thing that works.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 117: stripping comments to scan source moves every line number after them
**Status:** ACTIONED
**Date:** 2026-08-24 · **Session context:** building gates/security.mjs · **Skill:** audit-rig · **Type:** open-source · **Phase-Area:** source scanning
**Issue:** The new gate strips comments before scanning, because a paragraph explaining the tiers contains the literal string `tier: "public"` and was counted as a sixth public action. Deleting the comments fixed that and introduced a quieter fault: its first real findings pointed at `netlify/lib/db.mjs:108` and `:112`, and the code is at `:171` and `:175`. Sixty-three lines of removed comment, sixty-three lines of wrong answer, in a message whose entire value is that a person can open the file at that line. Fixed by blanking comments in place — replacing every non-newline character with a space — so the file keeps its shape.
**Suggested improvement:** In the scanning section: **strip by blanking, never by deleting.** `s.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " "))` preserves offsets and line counts, so a reported line number is still a promise. Add a calibration line: put a finding after a long block comment and require the reported number to be the real one.
**Principle:** Any preprocessing before a scan is a coordinate transform, and a finding is a coordinate. Preserve the mapping or report against the original text; a number that used to be right and quietly is not is worse than no number at all.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 118: "0 behind origin/main" over the bridge is only as true as the last fetch, and the bridge cannot fetch
**Status:** ACTIONED
**Date:** 2026-08-24 · **Session context:** checking whether another session had written to the repo · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** the bridge / what is published
**Issue:** Asked to check whether another session had touched the repo, the obvious reading is `git rev-list --left-right --count origin/main...HEAD`, which answered `0 2`. That number is about `refs/remotes/origin/main`, a LOCAL ref that only moves on fetch — and the bridge has no network, so this session cannot refresh it. Taken alone it is not evidence that nothing was published; it is evidence about a file. Three things made it evidence here, and all three had to be checked: `.git/FETCH_HEAD` was stamped 11:27, so some session had fetched minutes earlier; the Netlify deploy record still named `8cafa32`, which is what `origin/main` claims; and no tracked file had an mtime later than my own delivery. Only the second of those is independent of this machine.
**Suggested improvement:** Add to the bridge section: **before quoting ahead/behind, stat `.git/FETCH_HEAD` and say how old it is** — an ahead/behind count with no fetch age attached is a claim about a cache. For "has anything been published", the Netlify deploy record is the authority and `commit_ref` is the answer; for "has anything been committed locally", it is the tracked-file mtimes against your own last write. Do not answer either question with the other one's evidence.
**Principle:** A remote-tracking ref is a memory of the remote, not the remote. On a machine that cannot reach the network, every question about the outside world has to be answered by something that can — and the local answer that looks identical is the one that will be believed.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 119: a change to a deployed site was reported as done while it sat uncommitted on a laptop
**Status:** FOLDED
**Date:** 2026-08-22 · **Session context:** Style Guide image editing made link-only · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** reporting / delivery
**Issue:** The Style Guide editor was rewritten, tested at 44 green checks, hash-matched between the container and the device, and reported as working. Nicholas opened style.badgersupports.org and answered *"it is still upload only"* — correctly. GitHub Pages serves `HEAD`, and `git show HEAD:cms.js | grep -c 'type = "file"'` returned **1** while the working copy returned **0**: nothing had been committed, let alone pushed. The report did name a push, but as step 4 of 4, after 'open the page and look' — so the step list told him to inspect a live site that could not possibly have changed yet. The verification was strong and pointed entirely at the wrong artifact: the file on disk, never the file being served. Rule 0 already says report what changed *to the site*; nothing said to check that the site is what was changed.
**Suggested improvement:** Add to Rule 0 and to the pre-flight: **for any surface with a publish step, the last check is against the PUBLISHED artifact, not the working copy** — `git show HEAD:<file>` at minimum, the live URL where it is reachable — and the reply's first line says which of the three states the work is in: on disk · committed · published. Where the publish is the owner's to run, that is step 1 of his list and the reply says in its own sentence that nothing he can see has changed yet.
**Principle:** Verification proves the artifact it was pointed at. A green suite against the working copy and a user looking at production are measuring two different files, and every signal on the author's side says success. Name the artifact the user will actually open, and check that one last.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 120: the device bridge leaves stale git locks that break the owner's next git command
**Status:** ACTIONED
**Date:** 2026-08-22 · **Session context:** Style Guide image editing made link-only · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** environment / device bridge
**Issue:** Every git command run over the laptop bridge ends with `warning: unable to unlink .git/index.lock: Operation not permitted` — the bridge cannot delete, so the lock git created stays. A plain read-only `git status` run early in the session left a 0-byte `.git/index.lock`; two hours later `git add` failed with *Another git process seems to be running in this repository*. A `git commit` then left `.git/HEAD.lock` as well, which failed the next amend, and `.git/objects/maintenance.lock` was there too. Left alone, these would have failed **Nicholas's own push**, presenting as the repository being broken by the session rather than as a bridge limitation. Sweeping them is `find .git -name '*.lock' | while read l; do mv "$l" <holding pen>; done`, since mv works where rm does not.
**Suggested improvement:** Add to the bridge section beside the four existing failures: **git over the bridge leaves a lock file after every command, and the next command fails on it.** Sweep before and after each git invocation, and sweep once more before handing the repository back — a session that ends with a lock in `.git/` has broken the owner's next command without touching a single tracked file. `git status` counts: it writes the index lock too.
**Principle:** A tool that cannot delete does not fail loudly at the moment it cannot delete — it leaves debris that fails somebody else's command later, in a place that looks nothing like the session that caused it.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 121: the file he attached was two revisions behind the copy in the repo
**Status:** FOLDED
**Date:** 2026-08-24 · **Session context:** HTML visualisation built from MAP.md · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** inputs / evidence
**Issue:** He attached `MAP.md` to the request and the whole visualisation was built and verified against it — 422 tracked files, 42 files in `gates/`, 18 checks. Late in the session the repo's own `MAP.md` was staged to pick up the embedded typefaces and turned out to be **34,564 bytes against the attachment's 34,290**: 424 tracked files, 44 in `gates/`, and a `security` gate plus its calibration that the attachment did not contain. Every count on the page was wrong by a real amount, every check asserting "this figure appears in MAP.md" passed, because the checks compared the page to the same stale file it was generated from. A closed loop cannot detect its own input being old. Nothing about the attachment announced its age; it was a snapshot of a generated file taken at some earlier moment.
**Suggested improvement:** Add to the framework's evidence rules, beside *the deploy is the fact*: **an attached copy of a GENERATED file is a snapshot, not the fact.** When the repo is reachable, stage the repo's own copy and `diff` the two before building anything on it, and say in the reply which copy was used. Where they differ, the repo wins and the difference is reported as a finding, not silently absorbed. A self-consistency check (page vs. the file it came from) is not evidence about the world; at least one assertion must reach past the input.
**Principle:** Verification proves consistency with whatever it was pointed at. Point it at the input the user handed over and it proves only that nothing was mistyped — the input's own freshness is a separate claim, and for a generated file it is the claim most likely to be false.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 122: twenty-six passing assertions, and the first row of two tables was invisible
**Status:** FOLDED
**Date:** 2026-08-24 · **Session context:** HTML visualisation built from MAP.md · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** browser checks
**Issue:** The page's table headers were made sticky at the page level (`position:sticky;top:47px`). Every assertion passed — row counts, sums, filters, no-overflow, font sizes — because each one measured the DOM, and the DOM was correct. The screenshot showed the header pinned over the first data row: `repo/ 156`, the largest directory on the page, and the `public` tier row, both simply not there to read, plus a floating empty white box where the header had detached. No count-based or geometry-based assertion can see this, because nothing is missing or mispositioned — one correct element is painted on top of another.
**Suggested improvement:** Add to the browser-check rules: **occlusion is invisible to assertions and visible only in a picture.** Any run that touches layering — sticky, fixed, `z-index`, an overlay, a floating toolbar — takes a screenshot at the top of each affected region and the screenshot is read, not just saved. Where a check can be written, it is `elementFromPoint` at the first row's own coordinates returning that row rather than the header.
**Principle:** Assertions answer *is it there and is it the right size*. They cannot answer *can it be seen*, because both elements pass every test they are given. That gap is exactly the one his standing rule — check by looking — exists to cover, and it is widest when the assertion count is high enough to feel like proof.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 123: a dismissal that stops matching is the quietest kind of dead check
**Status:** FOLDED
**Date:** 2026-08-24 · **Session context:** BSS intranet — replacing the first-run walkthrough · **Skill:** audit-rig (also badger-intranet-framework) · **Type:** internal · **Phase-Area:** gates / browser checks
**Issue:** Six files dismissed the first-run overlay by id before measuring anything — `gates/render.mjs` (four places), `gates/editing.mjs` (two), `gates/rules.mjs`, `ops/override_keys.mjs`, `ops/suite_search.mjs`. Renaming that overlay does not break any of them: `page.$('#tour-ov:not(.hide)')` returns null, the branch is skipped, and every route below is then measured *through* the new overlay, which intercepts every click and hover. `render.mjs` even carries a P0 finding for exactly this state — and it reads the same dead id, so it would have gone green while blind. Nothing errors. Nothing turns red. The gates simply stop doing the one thing they do before they measure.
**Suggested improvement:** Two rules. **(1)** A harness step that DISMISSES something must assert it dismissed something, or assert that nothing needed dismissing — `page.$(sel)` returning null is an answer, not a skip, and where the thing is expected the null is a finding. **(2)** Any element id that appears in `gates/` or `ops/` is part of the contract: grep both directories for every id a change renames or deletes, in the same edit. A one-line `ops/_probe_ids.mjs` that greps the harness for `#[a-z-]+` and asserts each still exists in `repo/index.html` would have caught all six mechanically.
**Principle:** A check has two halves — the assertion, and the setup that makes the assertion meaningful. Only the assertion is ever verified. Setup that silently no-ops converts a whole suite into a suite that measures the wrong thing while reporting on the right one, and its failure signature is a **clean run**, which is indistinguishable from success from every direction except reading the setup.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 124: raising an ancestor to lift one element out of a dim lifts the whole page with it
**Status:** ACTIONED
**Date:** 2026-08-24 · **Session context:** BSS intranet — the spotlight walkthrough · **Skill:** badger-intranet-design · **Type:** open-source · **Phase-Area:** design / overlays and stacking
**Issue:** A spotlight overlay dims the page with a huge ring shadow on a hole element and lifts the lit element above it with a z-index. That cannot work whenever the lit element sits inside a stacking context below the overlay — here `#view` is `position:relative;z-index:1` and the site header is `position:sticky;z-index:40`, against an overlay at 80, so a lit element at 81 still painted at 1 or 40. Every stop was dimmed along with the page it was meant to lift out of. The obvious repair — walk up the ancestors and raise the first stacking context — was built, and it is worse: raising `#view` raises **everything inside it**, so the entire page came out of the dim and a card underneath began swallowing clicks on the overlay's own Next button. There is no ancestor that carries only the thing you want to light.
**Suggested improvement:** Add to the design system's overlay section: **a spotlight dims by covering, never by raising.** Four fixed panels around the lit rectangle (top, bottom, left, right), `pointer-events:none`, with the hole element reduced to the ring. The lit element then needs no z-index, no ancestor changes and no stacking knowledge at all — it is visible because nothing is painted over it, which is true in any context. Also record the diagnostic: before writing any z-index into an overlay, list every ancestor's computed `position`, `z-index`, `transform`, `filter`, `opacity` and `isolation` on the running page.
**Principle:** z-index is a claim about siblings, not about the screen. Any design that says "lift this above that" is only correct while the two are in the same stacking context, and the fix is almost never a bigger number — it is to stop needing one.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 125: a feature can be reachable from nowhere for ten days and the code will describe it as live
**Status:** ACTIONED
**Date:** 2026-08-24 · **Session context:** BSS intranet — the walkthrough round · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** architecture / dead code
**Issue:** `startSpotlight()`/`paintSpot()`/`closeSpotlight()`, its CSS and its markup shipped in every build since 14 August with **no call site anywhere** — the button that opened it was removed by a ruling and the function was deliberately left behind. The comment above it says so, accurately and at length: *"is left in place and is now REACHABLE FROM NOWHERE; that is recorded rather than deleted."* No gate, no probe and no build step reads that sentence. Meanwhile it accumulated three real defects (the stacking fault above, a hole measured before a smooth scroll finished, two magic constants for the box's height), none of which could be reported because nobody could open it. When it was brought back into use all three surfaced in the first browser run.
**Suggested improvement:** A prose comment is not a register. When a ruling strands a feature, either delete it or add it to a named list the harness reads — e.g. `gates/dormant.json`, each entry naming the entry points that no longer exist and the date, with a check that every listed symbol still has zero call sites and every unlisted exported behaviour has at least one. Then "reachable from nowhere" is a state the build asserts rather than a sentence somebody wrote.
**Principle:** Code that cannot be reached cannot be tested, and code that cannot be tested rots at full speed while looking maintained. The comment that documents the situation is read by people who are already looking at the file — i.e. nobody, until the day it matters.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 126: a selector written from the stylesheet named a class the page had stopped rendering nine days earlier
**Status:** ACTIONED
**Date:** 2026-08-24 · **Session context:** BSS intranet — the walkthrough's director stop · **Skill:** self-contained-preview (also PREVIEW-STANDARD.md rule 1) · **Type:** internal · **Phase-Area:** preview build / grounding
**Issue:** A walkthrough stop was written to light `.adm-rail`, taken from `intranet.css`, where the rule is still defined. The admin screen has not rendered that class since 15 August, when the rail was reversed the day it shipped; `#/admin` renders `.adm-shell > .adm-sidecards + .adm-main`. The stop did not error — the walk drops a stop whose element is absent, by design — so the feature silently shipped one stop short for the only people who would have noticed. This is Observation 35 in a new shape: that one was a whole screen designed without opening it, this is one selector.
**Suggested improvement:** Extend PREVIEW-STANDARD rule 1's grounding list with a line that is mechanical rather than a habit: **every selector the design depends on is resolved against the RUNNING screen and its measured rectangle recorded in the spec**, not read out of a stylesheet. A retired rule survives in CSS indefinitely; only the DOM says what is drawn today.
**Principle:** A stylesheet records what the site was ever able to draw. The page records what it draws. They diverge silently and permanently, and the divergence is invisible from the file that has the rule in it.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 127: the copy checker was wrong twice before it was right, and both faults would have "fixed" approved wording
**Status:** FOLDED
**Date:** 2026-08-24 · **Session context:** BSS intranet — walkthrough copy conformance · **Skill:** bss-intranet-copy · **Type:** internal · **Phase-Area:** copy / verification
**Issue:** A mechanical pass over 38 strings — banned constructions, terminology table, title case, terminal punctuation, sentence count — reported findings against three strings that were already approved wording. First fault: the small-words list for title case included "is" and "it", flagging *"What Is Coming Up"* and *"Make It Yours"*, both his own approved wording. Second fault: `{n}`/`{t}` placeholders were stripped before checking word position, which made "of" the last word of *"Stop {n} of {t}"* and the rule capitalises the last word. Both faults point the same way — at rewriting a settled string — and a run that trusted its own output would have overturned three rulings while reporting itself as conformance.
**Suggested improvement:** Two additions to the skill's verification section. **(1)** Any automated copy check partitions its findings into **new/revised** and **already approved**, and a finding in the second bucket is treated as a bug in the checker until proved otherwise — the authority order already says his approved wording outranks a general style rule, so the checker must obey the same order. **(2)** The title-case rule names its small words explicitly (articles, coordinating conjunctions, prepositions under four letters) and states that a placeholder occupies a word position rather than being removed.
**Principle:** A conformance tool inherits the authority of the rules it claims to enforce, so its bugs arrive dressed as rulings. The cheapest guard is that it must never be able to recommend changing something the owner already decided without saying that is what it is doing.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 128: a working copy taken from a shared tree is stale the moment another session commits, and anchored replacement is what makes that survivable
**Status:** FOLDED
**Date:** 2026-08-24 · **Session context:** BSS intranet — a second session pushed two commits mid-build · **Skill:** bridge-file-transfer-limits (also working-method) · **Type:** internal · **Phase-Area:** shared working tree
**Issue:** The tree was tarred at `8cafa32` and worked on for forty minutes. Another session committed `e85683c` and `21532a5` in that window, touching three of the four files being edited — `app.js`, `intranet.css`, `copy-index.js`. A patch built on the old base would have reverted a shipped sign-in fix while applying cleanly, because a whole-file write always applies cleanly. What made it a five-minute repair instead of a silent revert: **every edit in the build script was an exact string replacement that asserts it matched exactly once.** Rebasing was `git checkout -- .`, re-staging the nine changed files off the device, re-committing a baseline and re-running all three passes; all 39 anchors matched, which is itself the proof that the two changes were disjoint.
**Suggested improvement:** Record the pattern: **in a tree more than one session can commit to, build every change as an anchored replacement script rather than as edited files, and keep the script.** Then a rebase is re-running it, and a collision is an assertion failure with the anchor's name in it rather than a diff nobody reads. Add to the session-start checks: after cloning the tree, record the source `HEAD`, and before generating any patch, re-read `HEAD` on the device and re-stage if it moved.
**Principle:** A file copy carries no information about what it was copied from. A script that names what it expects to find carries that information in every line, which is why it can tell you the ground moved instead of quietly building on the old ground.

---

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 129: A message that appears on focus-out steals the click that follows it

**Status:** ACTIONED
**Date:** 2026-08-24
**Session context:** Building the Add an Account wizard preview on `BSI.components.wizard`.
**Skill:** badger-intranet-design
**Type:** internal
**Phase-Area:** intranet · dialogs and wizards

**Issue:** I ported the existing Add Person screen's on-blur address lookup into the wizard, where it
wrote its result into a slot above the dialog's footer. The check harness then failed a test it
should have passed: typing an address, pressing Next, and getting the *previous* error back. It was
not a validation bug at all — leaving the field fired the lookup, the lookup inserted a line, the
line pushed the footer down, and the click that was already on its way landed on nothing. Playwright
reported the click as successful because it was: it hit the space where the button had been. A
person would experience this as "I pressed Next and nothing happened", exactly once, and would press
again without ever knowing why.

**Suggested improvement:** Add to the **Editing** section, beside "It opens a pop-up": *inside a
dialog, nothing may insert or remove content above the footer in response to focus leaving a field.*
The three ways out, in order of preference: (1) delete the message and let the refusal on Next carry
it — one check, one place; (2) reserve the space so the height never changes; (3) put the message
below the footer, outside the control's gravity, which is the same move the sign-in round already
settled for a struck sentence.

**Principle:** A dialog footer is a moving target, and anything that changes the body's height while
a person is reaching for it is a defect even when every individual piece behaves correctly. Layout
that shifts under a pointer is in the same family as a link that moves as the page loads — the bug
is the motion, not the content.

---

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 130: Escape inside a dialog closes the dialog, and takes everything with it

**Status:** ACTIONED
**Date:** 2026-08-24
**Session context:** The wizard's field dropdown.
**Skill:** badger-intranet-design
**Type:** open-source
**Phase-Area:** intranet · dialogs

**Issue:** I built a dropdown panel inside the wizard and bound Escape to the input to close it.
The check harness pressed Escape while focus was on the panel's own chevron button — and closed the
entire wizard, losing every field that had been filled in. `components.dialog()` listens for
`cancel` on the `<dialog>` itself, so any Escape that is not stopped before it bubbles closes the
whole thing. A person would hit this the first time they opened a dropdown, changed their mind, and
pressed the key everyone presses.

**Suggested improvement:** Add to **Editing**: *any overlay opened inside a dialog — a dropdown, a
picker, a confirm — binds Escape on every element it owns, in the CAPTURE phase, and calls
`stopPropagation`. The innermost open thing is what Escape means.* Worth a one-line note in
`components.js` above `dialog()` too, because the trap is invisible from the caller's side.

**Principle:** A modal that closes on Escape is a modal that will one day eat somebody's work,
because Escape is what people press to undo the smallest thing on screen and the browser gives it to
the largest. Every nested layer has to claim the key or the outermost one takes it.

---

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 131: "Are these on the same line" is a horizontal question, not a vertical one

**Status:** ACTIONED
**Date:** 2026-08-24
**Session context:** Proving that an icon inside a heading is stacked above it.
**Skill:** site-audit-harness
**Type:** open-source
**Phase-Area:** verification · headless measurement

**Issue:** I wrote a check that measured whether an icon and its heading text share a line by testing
whether their bounding boxes overlap vertically. It reported "same line" for headings that were
visibly, definitely stacked — because a `display:block` icon still shares the heading's first line
box, so a Range over the text node returns a rect that overlaps the icon by 5–7px. The measurement
was confidently, quietly wrong, and it was wrong in the direction that hides a defect. The honest
test is horizontal: does the text begin to the right of where the icon ends (or the reverse, where
the icon trails the text).

**Suggested improvement:** Add a short section, **Measurements that lie**, listing this and the class
it belongs to. Beside it: a two-sided test (`text.left >= icon.right || icon.left >= text.right`)
handles both orders, and a check that only handles one order fails on the footer's external-link
mark, which trails its text — which is exactly what happened next.

**Principle:** A geometric assertion has to be written from the failure mode, not from the intuition.
"Overlap" feels like the right question for "same line" and answers a different one. When a check
disagrees with a screenshot, suspect the check first — it is the thing nobody looked at.

---

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 132: A global element reset is a sitewide layout decision, and it hides in plain sight

**Status:** ACTIONED
**Date:** 2026-08-24
**Session context:** He sent a screenshot of the My Account cards with the icon sitting above its own
heading and asked for it on one line.
**Skill:** badger-intranet-design
**Type:** open-source
**Phase-Area:** intranet · stylesheets

**Issue:** The obvious explanations were all wrong — not a flex column, not a line wrap at his
zoom, not a bad sprite. `base.css` carries `img, svg, video, canvas { display: block; max-width:
100% }`, a correct and conventional reset for photographs, and it silently makes every inline icon a
block. Buttons escaped it only because `.btn` is a flex row; headings did not. **39 headings and 2
fold-open summaries** across the site had it, at every width, since the reset was written. Nobody had
reported it as one bug because it looks like a spacing quirk on each screen separately.

**Suggested improvement:** Add to the **Surfaces and edges** or a new short **Resets** note: *a rule
written against an element name (`svg`, `img`, `table`, `button`) is a decision about every instance
on the site, including the ones the author of the rule was not thinking about. When something inline
behaves like a block, read the element-name rules before the component's own.* Record the fix shape
too: extend the rule that already exists (`h1 .ic, h2 .ic`) rather than adding a new one, because
class specificity beats the element reset regardless of sheet order.

**Principle:** The most expensive rules in a stylesheet are the ones with no class in them. They
apply everywhere, they are read once when written, and their side effects surface as forty separate
small complaints rather than one.

---

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 133: Derive a wizard's steps from a field the data already carries

**Status:** FOLDED
**Date:** 2026-08-24
**Session context:** Grouping 26 roster fields into six wizard steps.
**Skill:** bss-intranet-wizards
**Type:** open-source
**Phase-Area:** intranet · wizards

**Issue:** The obvious move was to hand-list which fields belong to which step. `FIELD_REGISTRY`
already carries a `tone` on every non-core field — `role`, `program`, `money`, `you` — put there
for something else entirely. Grouping on it produced the six steps exactly, and it means a field
added to the registry lands in the right step with **no second edit**, which is the property
`ops/p2_registry.mjs` already proves for the existing form. A hand-written list would have been a
second place to keep in step, and the one that goes stale.

**Suggested improvement:** Add to the **nine steps**, at step 3 or 4: *before hand-listing a
grouping, look for a field the data already carries that means the same thing. Where one exists,
group on it and decide the fallback for an unrecognised value explicitly, so it is decided once
rather than by accident.*

**Principle:** A grouping written into the interface is a second source of truth about the data.
Where the data already knows its own shape, read it — and where it half-knows, that is usually a
sign the registry is where the grouping belongs.

---

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 134: Filter the singletons on the SERVER, and the privacy question disappears

**Status:** ACTIONED
**Date:** 2026-08-24
**Session context:** Designing the action behind "show me what other people have for this field".
**Skill:** bss-intranet-wizards
**Type:** open-source
**Phase-Area:** intranet · backend · privacy

**Issue:** The wizard needed, for each field, the answers already on the roster. The natural
implementation sends every stored value to the browser and lets the browser decide which are worth
offering. That would put every person's phone number, Workday ID and fun fact into every director's
browser so the browser could decide not to show them. Applying the same rule server-side — return
only values **at least two people share** — makes the response contain nothing but vocabulary by
construction: a job title, a team, a t-shirt size. Same feature, same code, and the personal values
never leave the database.

**Suggested improvement:** Add to **Permissions** or **Rule 0**: *when a wizard aggregates over
records, apply the filter that decides what is worth showing on the server, not in the browser. The
filter that makes a feature useful is very often the same filter that makes it safe, and the only
version where that is true is the server-side one.*

**Principle:** "The browser will not display it" is not a privacy property; "the server did not send
it" is. Where a rule reduces what is worth showing, moving it one layer down usually costs nothing
and changes what the feature is.

---

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 135: Prove a removal is free by finding the sentence somewhere better

**Status:** FOLDED
**Date:** 2026-08-24
**Session context:** Removing 26 helper sentences from the Add Person form.
**Skill:** bss-intranet-copy
**Type:** internal
**Phase-Area:** intranet · copy

**Issue:** Rule 0 says delete the sentence and check whether anything was lost, and if you believe a
sentence is load-bearing, show it to him and ask. Both are judgement calls made under pressure to
just delete. Here there was a third option: grep for the string. All 26 sentences were **already**
drawn, verbatim, in the Column Requirements table on the Import Roster pane — inside a `<details>`,
beside what the column accepts and what it can be called. So the removal was provably free, and
saying so took one grep instead of a question.

**Suggested improvement:** Add to **Rule 0**, as the step before "show it to him and ask":
*grep the repository for the sentence and for its distinctive phrases first. Where it already
appears somewhere a person would go on purpose — a reference table, a fold-open section, a job aid —
the removal is free and the question is not worth his attention. Where it appears nowhere else, it
is genuinely the only copy of that information and the question is worth asking.*

**Principle:** "Is anything lost?" is answerable by search more often than it is answerable by
judgement. Spending a question on something a grep settles is the same waste as spending one on
something the folder already answered.

---

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 136: State a layout claim with the width it stops being true at

**Status:** ACTIONED
**Date:** 2026-08-24
**Session context:** Putting the footer on one line after he chose the longer link label.
**Skill:** badger-intranet-design
**Type:** open-source
**Phase-Area:** intranet · handoffs

**Issue:** I wrote "one line, stacks below 560px" into the port plan, then measured it: with the
label he ruled for, it is one line down to **816px**, two centred rows from there to 560, four below.
768 — a tablet, and one of the widths this project checks at — is in the two-row band. The sentence
would have been wrong the first time he opened it on an iPad, and it would have read as the plan
being careless rather than as the label costing width, which is what actually happened. Measuring at
4px steps also priced the decision: 104px of width bought by dropping a word he had just decided to
keep.

**Suggested improvement:** Add to **Showing him a screen**: *a claim about layout carries the width
it stops being true at, measured, not the width it was designed at. Where a wording choice changes
that width, measure every candidate and put the numbers in the question — a trade-off with a number
on it is a decision he can make; one without is a preference.*

**Principle:** "It is one line" is not a fact about a page, it is a fact about a page at a width.
A responsive claim without a breakpoint is a claim that is true somewhere and false somewhere, and
the handoff will be read at whichever width the reader happens to be using.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 137: a document naming a gate is a claim; grep the tree before honouring it
**Status:** FOLDED
**Date:** 2026-08-24 · **Session context:** Badger SPILL directorate build · **Skill:** badger-directorate-page · **Type:** internal · **Phase-Area:** audit
**Issue:** `references/grounding.md` §"Ids other things read" says `ops/_probe_smalla.mjs` asserts `area-people` sits inside `details.card.fold`, and that `gates/verify_v8.mjs` clicks `area-edit` in four assertions. It warns, in bold, to name these before drawing anything. Neither file exists in the current tree: `grep -rn 'area-people\|area-edit' ops/ gates/` returns nothing. Two of the batch's biggest changes — opening the folds, and removing the Edit Page button on all six pages — were priced as "will break a registered check" and cost nothing. The reference document already tells you a filename in prose is a claim; it then makes three of its own.
**Suggested improvement:** In §4 and in `references/grounding.md`, replace the named files with the command that finds them, and add one line: "this table's filenames were true on 15 Aug 2026; run the grep, and if it returns nothing, say so in the report rather than budgeting for a check that no longer exists."
**Principle:** A skill's grounding reference decays exactly like the documents it warns about. Every id-to-reader table needs a re-derivation command beside it and an explicit instruction to trust the command over the table.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 138: a parity gate caught a permission leak that read as a bookkeeping error
**Status:** FOLDED
**Date:** 2026-08-24 · **Session context:** Badger SPILL coordinator-only links · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** port
**Issue:** Three coordinator-only spreadsheets were put in `repo/modules/spill-desk.json` and named in `ops/publish.mjs` GATED_MODULES so the file would not reach `public/`. The build refused: "the gated list disagrees — app.js says [...], ops/publish.mjs says [... spill-desk]". The obvious repair is to add the id to `app.js` GATED_MODULE and move on. That would have been the leak: every id in that list is served by `moduleContent`, which is tier `user`, so any signed-in member could have asked for the Spill log by name. The refusal looked like two lists out of step and was actually the gate saying "this file is about to become readable by everyone".
**Suggested improvement:** Add to the framework skill's gate section: when a parity gate refuses, state what the two lists MEAN before making them agree. GATED_MODULES means "fetched by moduleContent, tier user" — never "private". Private-to-one-post needs its own action with its own predicate, and the data belongs in the database, not in `repo/`.
**Principle:** A refusal from a consistency gate is a question about intent, not a diff to reconcile. Satisfying it in the cheapest direction can implement the exact failure it was built to prevent.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 139: a property that does nothing is a defect nobody can see
**Status:** ACTIONED
**Date:** 2026-08-24 · **Session context:** Badger SPILL — Who to Ask spacing · **Skill:** badger-intranet-design · **Type:** open-source · **Phase-Area:** verify
**Issue:** Three separate defects in one batch had the same shape: a declaration that only works in a context the element was never given. `.dp-who-tag` carried `align-self:flex-start` with no flex parent anywhere, so the pill ran into its own sentence on all six directorate pages. `.own-training` set `--acc`/`--acc-tint` while the components reading it wanted `--tint`/`--acc-ink`, so it drew grey. `.img-slot` set a four-corner radius inside a wrapper rounded only at the top, so every card drew a white crescent. None was visible until content arrived that happened to expose it — a light-blue banner, a page that used the training hue.
**Suggested improvement:** Add to the pre-flight: for any custom property or alignment declaration a new component relies on, assert in the browser that it RESOLVES — read `getComputedStyle` for the value, not the rule. A rule that is present and inert is indistinguishable from a rule that works, in the stylesheet and in review.
**Principle:** CSS fails silently in one direction only: inert, never loud. Verification has to read the computed value off the rendered element, because the source cannot tell you whether a declaration had a context to act in.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 140: the test harness lied about the site, twice, before the site was wrong once
**Status:** FOLDED
**Date:** 2026-08-24 · **Session context:** Badger SPILL preview verification · **Skill:** unrouted
**Issue:** A Playwright harness navigated with `page.goto(FILE + hash)` and then set `location.hash` again. The double navigation raced the app's own data fetch, and the links section was reported missing on the SPILL page. Diagnosing it as a site defect and "fixing" it would have shipped a change to a shared component for no reason. Reproducing the same route by hand — cold load, then warm navigation, then both in one session — showed the site correct and the harness wrong. A real race in the same component did exist and was found by that comparison, which is the only reason the second finding is trustworthy.
**Suggested improvement:** Add to the verification habit already recorded as "confirm the symptom before diagnosing": when a browser harness reports something absent, reproduce it by at least two different navigation paths before believing it. A harness is a claim about the site made by code you wrote five minutes ago.
**Principle:** Instrumentation is part of the system under test. A finding produced by exactly one path through the harness has not been separated from the harness yet.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 141: "which directorate" and "what else are they" are two questions, and one field cannot hold both
**Status:** ACTIONED
**Date:** 2026-08-24 · **Session context:** Badger SPILL built as a sixth directorate, then corrected · **Skill:** badger-directorate-page · **Type:** internal · **Phase-Area:** design
**Issue:** Badger SPILL was built as a sixth entry in `AREA_IDS` with `profile.area = "spill"`, because the skill's whole model is five ids and a person is assigned to one. He then said: "SPILL should be an add-on, someone can be in SPILL but also in W&S", and later "SPILL is still a directorate in some cases, as some people only belong to the SPILL Directorate". Both are true at once. The rebuild cost eleven anchored edits across both halves — the membership predicate, the People-page grouping, the training assignment rule, the roster column's type, and the directory payload. The site already had the right shape twice and the skill does not mention it: `peerFacilitator` and `psgSlot` are things a person IS, sitting beside the directorate they are IN.
**Suggested improvement:** Add to §4 of the skill, as a sixth audit read: "does this team's membership REPLACE a person's directorate or SIT BESIDE IT? Ask before designing. A programme somebody joins while staying on their own team is a profile field beside `area`, not a sixth `AREA_IDS` entry — and it may be both, because a page and a card are one question and membership is another."
**Principle:** A closed set answers "which one of these", never "which of these, and also". Before adding an id to a closed set, ask whether the thing being added is exclusive with the others. If it is not, the id and the membership are two fields.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 142: adding a field to a payload is a both-halves edit that no gate checks
**Status:** FOLDED
**Date:** 2026-08-24 · **Session context:** Badger SPILL — the SPILL mark and the People-page groups · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** port
**Issue:** `area` and `spillRole` were added to `mockDirectory()` in repo/assets/js/app.js and NOT to the `directory` action in netlify/actions/content.mjs. Every SPILL feature that reads a person — the mark, both People groups, the training rule — worked in the folded preview and would have been blank on the live site. `npm run check` was green across all 428 database tests, `parity` reported clean, and `render` reported clean: parity compares action NAMES, SHAPES-as-declared and TIERS, not the keys inside a response. It was found by re-reading the pair on the way past, not by any check. This is iron rule 2's exact failure mode surviving the entire gate suite.
**Suggested improvement:** Add to the framework skill's both-halves section: "a NEW KEY in an existing response is the invisible half of iron rule 2 — parity does not see it and the preview cannot show it, because the Mock is the half you edited. After adding a field to any action's return, grep the twin by the field name, not by the action name, and record the count."
**Principle:** A consistency gate checks the contract it was written to check. Widening a payload changes the contract in a dimension the gate has no opinion about, so a green suite is evidence about the old contract only.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 143: two rounds per session is a cap on rounds, not on the session
**Status:** ACTIONED
**Date:** 2026-08-24 · **Session context:** Badger SPILL — five rounds of instructions in one session · **Skill:** skill-router · **Type:** internal · **Phase-Area:** asking
**Issue:** The standing rule is "two rounds per session, up to four questions each". This session ran to five distinct rounds of his instructions, arriving mid-turn, each changing the shape of what was already built — the banner, the links' placement, the coordinator desk's position, the step wording, and finally the whole membership model. After round two the rule says the budget is spent, and the fourth model change was genuinely un-guessable: exclusive membership and add-on membership produce different code everywhere. Holding to two rounds would have meant guessing it. Asking a third time was right and the rule as written does not permit it.
**Suggested improvement:** Amend the rule: "Two rounds per session is the cap on rounds I INITIATE. A round he opens — a new instruction that changes the shape of what is already built — resets it, because a fork inside a new instruction is his fork, not a question I chose to spend his attention on."
**Principle:** A budget on questions exists to stop the agent making the user do its thinking. It should not stop the agent checking its understanding of something the user has just changed.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 144: filling the demo in is a verification technique, not decoration
**Status:** ACTIONED
**Date:** 2026-08-24 · **Session context:** Badger SPILL — "fill in some of the details so I can see what everything looks like" · **Skill:** badger-directorate-page · **Type:** internal · **Phase-Area:** verify
**Issue:** The build shipped with sparse demo data: eight fictional people with a directorate and a title and nothing else, five events with an empty duties list and no sign-up. Every gate was green and the pages had been looked at. He then asked for the details filled in with placeholders, and populating them surfaced two defects nothing else had: **Weekly Hours has never rendered on ANY person's page** — the registry stores `minHrs`/`maxHrs`, both directory payloads read `minHours`/`maxHours`, and the row is dropped when empty, so an always-broken row is indistinguishable from an unfilled one — and **every Student Supporter Training event drew grey**, because a fourth copy of the team-id list rewrote the stored colour on the way out. Neither could be seen while the fields were empty and the events were few.
**Suggested improvement:** Add to §11 Verification: "before delivering, fill every field the screen can display with placeholder content and look again. A row that is empty because nothing filled it and a row that is empty because the payload spells the field differently look identical, and the second kind survives every gate."
**Principle:** An empty state hides a broken pipe. Absence of content and absence of plumbing render the same, so verification has to supply content before it can tell them apart.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 145: the second named checker in one build that does not exist
**Status:** FOLDED
**Date:** 2026-08-24 · **Session context:** Badger SPILL — the grey training cards · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** audit
**Issue:** `repo/assets/js/app.js` carries a written justification for holding the team ids in three places: *"ops/_probe_trainfields.mjs compares this list against evteam.mjs's TEAM_IDS and against the --own-* pairs actually declared in the stylesheet, so it is checked rather than trusted."* That file does not exist. Two of the four copies had been a hue behind the other two since the training port, and nothing said so. This is the SECOND named checker in the same build to turn out missing — the directorate-page skill's grounding reference names `ops/_probe_smalla.mjs` and `gates/verify_v8.mjs` as guarding two element ids, and neither is in the tree either.
**Suggested improvement:** Add to the framework skill: "a comment that justifies duplication by naming a checker is a claim about the filesystem. Before accepting the duplication, run the checker. If it is gone, the duplication is unguarded and the comment must be rewritten to say so in the same edit." And: never let a fifth copy be added on the strength of a comment.
**Principle:** Deliberate duplication is only safe while the thing that reconciles it runs. The comment justifying it outlives the checker by years, and reads exactly the same either way.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 146: a colour instruction can invert a measured pair, and the measurement moves with it
**Status:** FOLDED
**Date:** 2026-08-24 · **Session context:** Badger SPILL — "have the text in the SPILL pill be white" · **Skill:** badger-intranet-design · **Type:** open-source · **Phase-Area:** design
**Issue:** The mark was #1E3A50 on his #7AAAC6 — dark on pale, measured at 4.73:1 and recorded as settled. He then asked for white text. White on #7AAAC6 is 2.6:1, so honouring the instruction meant darkening the ground, which meant the "similar to or lighter than #7AAAC6" ruling from earlier the same day no longer described the mark. The resolution was to reuse a colour already in the palette — the one sampled from his own numbered-step drawing — giving white at 4.64:1, and to record that 4.64 has little room and is the number to re-measure if the chip is ever nudged. His stated alternative, "a light pastel blue almost approaching white", measures 4.13 on that ground and could not ship.
**Suggested improvement:** Add to the design skill's colour section: "an instruction about the FOREGROUND of a pair is an instruction about the ground as well. Recompute both, say which of the person's own options survive the floor and which do not, and prefer inverting onto a value already in the palette over minting a darker one."
**Principle:** Contrast is a property of a pair. Changing either half silently re-opens a decision recorded as settled about the other, and the record should carry the margin, not just the pass.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 147: a default only seeds an empty store, so shipping a taxonomy entry does not add it
**Status:** ACTIONED
**Date:** 2026-08-24 · **Session context:** Badger SPILL — the five training events · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** port
**Issue:** The Student Supporter Training event category was added to `DEFAULT_TYPES` in netlify/actions/events.mjs and to `EVENT_TYPES_DEFAULT` in app.js, both halves, and the change was deployed. It is still not in the live picker, because `readTypes()` is `kvGet("event_types", DEFAULT_TYPES).then(v => Array.isArray(v) && v.length ? v : DEFAULT_TYPES)` — the stored list wins whenever one exists, and this site has edited its categories, so the default has not been read since. The preview showed the category working, because the Mock seeds from the same default into an empty store. A code change that appears to add a choice added nothing to the running site.
**Suggested improvement:** Add to the framework skill: "a `kvGet(key, DEFAULT)` default answers an EMPTY store and nothing else. Shipping an addition to such a default changes a fresh database and no other. Before promising a new entry in a stored list — event types, tags, weekly meetings, contacts — say whether the live store already holds one, and give the person the step that adds it through the interface."
**Principle:** A default is a seed, not a migration. On any store that has ever been written, adding to the default is a no-op that looks exactly like a feature.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 148: an anchored script that INSERTS is not idempotent by the usual guard
**Status:** ACTIONED
**Date:** 2026-08-24 · **Session context:** packaging round two as a re-runnable script · **Skill:** badger-intranet-framework · **Type:** open-source · **Phase-Area:** port
**Issue:** The house pattern for an anchored edit guards re-runs with `if new in s and old not in s: skip`. That is correct for a REPLACEMENT and silently wrong for an INSERTION: when `new` contains `old`, the anchor survives the write, `old not in s` stays false, and a second run inserts a second copy. Measured — re-running the script added the SPILL role row to the person page twice, and two edits that appended to a surviving anchor rewrote on every run. The fix is to probe for the text the edit ADDS (the longest fragment of `new` not present in `old`), with an explicit `probe=` override where two edits in the same script touch overlapping text and the result is equivalent but not byte-identical.
**Suggested improvement:** Publish the corrected helper in the framework skill's anchored-script section, with the insertion case called out, and require every multi-edit script to be run TWICE against the same tree before delivery — the second run must report zero writes.
**Principle:** Idempotence is a property to test, not to reason about. Run the script twice and count the writes; a guard that has never seen a second run is a guard nobody has tested.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 149: run the destructive path against a real backend before writing the instructions for it
**Status:** FOLDED
**Date:** 2026-08-24 · **Session context:** the five training events, bulk import · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** verify
**Issue:** He asked for five events to be bulk-uploaded to the live database. There was no credential to do it and no browser session to drive, so the deliverable was instructions. Rather than write them from reading the code, the local PGlite rig was started, the category was created, the current diary exported, the five rows appended and `adminImportEvents` called with `apply:false` and then `apply:true`. That produced four facts the instructions needed and reading alone would not have given with confidence: the check step reports 5 added / 0 removed; a contact given as a person's NAME resolves to their address only if they are on the roster, and otherwise stores the typed words rather than refusing; a file with one row reports "removed: 10"; and importing the same file twice yields ten events, because a blank id means a new event. The last two were reproduced by accident and both became warnings in the instructions.
**Suggested improvement:** Add to the framework skill: "before handing someone the steps for a destructive or irreversible action, run those exact steps against `npm run dev` first. Instructions written from source describe what the code intends; instructions written from a run describe what the person will see, including the warnings they will need."
**Principle:** The value of a local rig is not testing your own change. It is rehearsing the user's actions when you cannot perform them yourself.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 150: fixing a taxonomy-id trap at the WRITE path leaves every READ path broken
**Status:** FOLDED
**Date:** 2026-08-25 · **Session context:** SPILL training list empty on the live site · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** events / directorate pages
**Issue:** On 24 August `normaliseSpill()` was moved off `typeId === "sstraining"` onto the type's TEAM, with a long comment explaining exactly why an id cannot be trusted: a `kvGet(key, DEFAULT)` default seeds an EMPTY store only, so a live site that has ever edited its categories never sees the shipped default, and a category created in the browser takes its id from its label ("SPILL" becomes `spill`). That fix was applied to the one call site the tick used. `paintDpSpillTraining()` in `repo/assets/js/app.js` was still filtering on `e.type === "sstraining"` and painted "No training is booked yet" on a site with five sessions in the diary. The diagnosis was already written down, in a comment, forty lines from the surviving defect.
**Suggested improvement:** When a constant turns out to be untrustworthy, `grep` for the constant — not for the function that was fixed — and enumerate every call site before closing the round. Add to the framework skill's "One copy of anything, ever" rule: **a rule that changes what a CONSTANT means invalidates every reader of that constant, not just the writer that was reported.** Keep counting until the grep is exhausted.
**Principle:** A fix that lands at the write path proves nothing about the read paths. The grep that finds the defect is over the value that stopped being trustworthy, never over the function that was corrected.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 151: the Mock ships the DEFAULT taxonomy, so no browser gate can see a stored-taxonomy defect
**Status:** DISCARDED
**Date:** 2026-08-25 · **Session context:** SPILL training list empty on the live site · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** gates / events
**Issue:** Every browser gate renders the folded preview, which runs the Mock, and the Mock's `EVENT_TYPES_DEFAULT` contains `sstraining`. So the broken filter matched in every gate and on every preview, and could only fail on a site with a STORED taxonomy — which is every site that has ever added a category. This is the same shape as "the preview is the generous environment" (21 Aug) one layer down: there the preview inlined data the published build fetches; here the Mock holds a default the live store overrides.
**Suggested improvement:** Extend the framework skill's Mock-parity note: **anything keyed on a taxonomy id, a tag id, a role id or any other value a director can create in the browser cannot be proved by a gate.** Prove it against `ops/dev.mjs` with the stored taxonomy written first — `adminSaveEventTaxonomies` with the ids the live site actually has — or state the change as unproven. The reproduction used here (set the live taxonomy, import the live diary, render the page, read the box) is the recipe.
**Principle:** A default is a value the environment that proves it can never have overridden. Wherever the production value is chosen by a person, the test environment holds the one value production will never carry.

**Resolved 2026-08-26 (DISCARDED):** did not generalise, or superseded by a later-numbered observation; closed in the 26 Aug consolidation.

### Observation 152: a downloaded workbook is a readable snapshot of production when no database credential exists
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** SPILL training list empty on the live site · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** events / diagnosis
**Issue:** There is no database credential in the session container, the Netlify MCP cannot run SQL, and no browser was connected — the three routes to "what does production actually hold" were all closed. The uploaded events workbook answered it in one read: its Event Types sheet is the stored taxonomy (`spill`, label SPILL, team `training`; nine other types with no team) and its Live Events sheet is the diary with real ids. That is what turned a hypothesis into a measured fact and let the reproduction be built to match.
**Suggested improvement:** Add to the framework skill's diagnosis notes: **before assuming production is unreachable, look for an export of it.** The events workbook, the copy-review CSVs, the roster template and the resource export are all round-trips of live kv rows. Read the export's own metadata sheets, not only its data rows — the taxonomy sheet answered the question the event rows could not. Where a row was hand-typed rather than exported, the cell TYPES give it away (dates arriving as datetimes and times as time objects, where an export writes strings).
**Principle:** A file the site wrote is evidence about the site. When the database is out of reach, the most recent export is the closest thing to a query, and its metadata sheets carry the facts its data rows do not.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 153: a tidy-up verified against the DEPLOY can silently kill the CHECK HARNESS
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** overnight full-gate run · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** gates / repository hygiene
**Issue:** `b16c67a` (18 Aug, "872 files to 407, with the deploy byte-identical") deleted `gates/routelist.mjs`, 46 lines, still imported by five gates — `integrity`, `route_manifest`, `editable`, `rules`, `ux3`. All five have crashed on import on every run since, for six days, and `gates/registry.mjs` still records each as `broken: false`. The acceptance test for the tidy-up was "the deploy is byte-identical", which was TRUE and which no gate file can affect. The same commit also removed `gates/spacing.mjs` (still read by `integrity.mjs:381`, swallowed by a `try`), `gates/verify_v8.mjs` (still read by `cal_honest.mjs:37`) and `ops/_probe_q35_1.mjs` (still read by `route_manifest.mjs:205` and its calibration). Restoring the one file byte-identically from `b16c67a^` brought back four of the five and surfaced **120 findings that had been invisible for a week**, including three admin panes that exist and are in no route manifest.
**Suggested improvement:** Add to the framework skill's deletion guidance: **a file-removal commit is accepted on TWO proofs, not one — the deploy is byte-identical AND every import in the tree still resolves.** The check is fifteen lines: walk every `.mjs`/`.js`, resolve every relative import against disk, report the ones that miss. Run it before and after the removal. "The deploy is unchanged" is a statement about `public/`; the harness is not in `public/`.
**Principle:** An acceptance test proves the thing it measures and is silent about everything else. When a change removes files wholesale, the acceptance test must be shaped like the change — file-level — not like the artefact you happen to care about.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 154: an audit runner's "did it run?" detector must be calibrated against every gate's real tally vocabulary
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** overnight full-gate run · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** gates / ops/audit.mjs
**Issue:** `ops/audit.mjs:179` decides whether a check ran with `const RAN = /\d+ findings|\d+ P0|no findings|uncovered/`. Six checks print a different tally and were listed under "15 checks DID NOT RUN and prove nothing": `cal_security` (**11 passed, 0 failed**, all nine guards proven), `editing` (**77 passed, 0 failed**), `cal_drift` 5/5, `cal_portready` 7/7, `cal_placeholders` 5/5, and — worst — `p9_importtidy`, which printed **"10 passed, 6 failed"** and was filed as "did not run" instead of as a failure, because `classify()` tests `RAN` BEFORE it tests `failed`. The file's own header rule 1 is "a check that did not run is not a check that found nothing"; the inverse now holds too, in both directions.
**Suggested improvement:** Widen `RAN` to the vocabularies actually in use — `\d+\/\d+ cases confirmed`, `\d+ passed, \d+ failed`, `^cal_\w+ \d+\/\d+` — and move the `failed`/`FAIL` test ahead of the `RAN` test so a check that prints failures is never filed as one that did not run. Mutation-test it: make each of the six print nothing and require its own name in the DID-NOT-RUN list.
**Principle:** A runner that classifies its children by parsing their prose is only as honest as its list of their dialects. Derive that list from the children by running them, never from what the runner's author expected them to say.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 155: a gate's summary line that omits P0 makes a blocking finding invisible to its runner
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** overnight full-gate run · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** gates / integrity.mjs
**Issue:** `gates/integrity.mjs` catches its own crash and records `P0 [harness] integrity.mjs did not finish`. Its final line is built as `F.length + ' findings (' + P1count + ' P1, ' + P2count + ' P2)'` — **P0 is never in it**. `ops/audit.mjs` reads that line with `/(\d+)\s+P0/`, finds nothing, and prints the run as **ok**. Measured: integrity reported a P0 (the missing `spacing.mjs`) and the audit's table said `ok integrity — 15 findings (3 P1, 11 P2)`. 3 + 11 = 14; the fifteenth was the P0. Separately, `route_manifest`'s three P1 findings printed as `ok` with a blank tally, because the tally regex requires the count at the START of the line and that gate writes `route_manifest: 3 findings`.
**Suggested improvement:** Two one-line fixes with a shared rule: every gate's tally line names every severity it can emit, including zero counts; and `audit.mjs` matches a tally anywhere on the line, not only at its start. Then mutation-test by forcing a P0 in one gate and requiring the runner to print FAIL.
**Principle:** A summary is a contract between a producer and a consumer. If the producer can emit a severity the summary line cannot express, the consumer's silence about it is guaranteed, not accidental — and it will be silent exactly when it matters most.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 156: a registered check whose SITE defaults to production turns a local audit into failed production sign-ins
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** overnight full-gate run · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** gates / safety
**Issue:** `ops/p9_importtidy.mjs:27` reads `const SITE = process.env.SITE || "https://badger-supports-intranet.netlify.app"`. Fifteen `ops/` files carry that default, but this is the ONLY one in `gates/registry.mjs`, so it is the only one an audit spawns. `ops/check.mjs:294,308` overrides `SITE` to the local dev server for every suite it runs; `ops/audit.mjs:163` passes `{...process.env, BSI_ROOT}` and sets no `SITE`. So **every `node ops/audit.mjs` run signs in to the live members' site as the seeded director with a password the machine does not have, and fails.** Six failures in this run. The site locks an address after five wrong attempts in fifteen minutes: one audit run is enough to lock that account out of production.
**Suggested improvement:** `audit.mjs` sets `SITE` for every child it spawns — either to a local rig or to a value that makes a network check refuse rather than reach out — and any check that talks to a real server declares that in the registry so the runner can decide. A check reaching production during a local pass is a safety finding, not a configuration detail.
**Principle:** A default that points at production is a decision the caller did not make. Any tool that can reach the live system states which system it is reaching in its first line of output, and any runner that spawns such a tool chooses that target explicitly rather than inheriting it.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 157: prove a folder copy is disposable against HISTORY, not against the live folder
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** overnight cleanup survey · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** repository hygiene
**Issue:** Three sibling copies of the working folder held 7.9 GB. Comparing each against the live folder showed 695, 487 and 693 files "only in the copy" — which reads as 1,875 files at risk and would stop a cleanup dead. The comparison that actually answers the question is against `git log --all --pretty=format: --name-only | sort -u`, the set of every path ever committed. Against that, all but 213 were already in history, and every one of the 213 was inside a `public.stale-*` folder — a rebuildable published-site copy. The heads of all three copies were ancestors of HEAD, so no commit was stranded either.
**Suggested improvement:** Add the two-command recipe to the cleanup guidance: build the ever-committed path set once, then `comm -23` the only-in-copy list against it. Report the residue by top-level directory — that is what turned 213 scary files into one sentence.
**Principle:** "Not in the current folder" and "not recoverable" are different claims, and only the second one blocks a deletion. Compare against the archive, not against the present.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 158: my own harness lied before the build did — a shell substitution built the wrong path and three gates "crashed"
**Status:** FOLDED
**Date:** 2026-08-25 · **Session context:** overnight full-gate run · **Skill:** feedback-confirm-the-symptom · **Type:** internal · **Phase-Area:** diagnosis
**Issue:** Diagnosing which gates really failed, I ran them with `node ${g/#p9_importtidy/ops\/p9_importtidy}.mjs` — which drops the `gates/` prefix for every other name. `cal_drift`, `cal_portready` and `cal_security` reported `Cannot find module '/work/pkg/cal_drift.mjs'` and exit 1, and for a moment that read as three more casualties of the deleted-file cascade, which is exactly the story I was already holding. Re-run with the literal `gates/` prefix, all three pass (5/5, 7/7, 11 passed). The tell was that the error named a path with no directory in it.
**Suggested improvement:** Instance of the standing rule; folded, no separate action. Worth one line in the confirm-the-symptom memory: **when a batch of things fails the same way in the middle of an investigation that predicts failures, read the error's own path before reading it as evidence.** A convenient failure is the one to re-run first.
**Principle:** An investigation with a live hypothesis is the worst place to accept a confirming result cheaply. The cost of re-running one command is always lower than the cost of a finding that was mine.

### Observation 159: a calibration that dies before its FIRST case is the most expensive silence in the harness
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** overnight gate run — the fix round · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** gates / cal_honest
**Issue:** `gates/cal_honest.mjs` snapshots the files its cases will break: `for (const f of [CHECKS, EXEMPT, V8, REGISTRY]) snap(f)`. Two of those — `gates/verify_v8.mjs` and, inside case 3, `gates/spacing.mjs` — were deleted by the 18 August tidy-up, so `readFileSync` threw **before case 1 ran**. The calibration of the gate that audits every other gate ran **zero cases for six days**, and `ops/audit.mjs` filed it as "DID NOT RUN" in a list of eighteen where fifteen were false. Repaired by retiring the case whose subject is gone (H9a) and REPOINTING the other at a gate that still exists (`spacing.mjs` → `ux3.mjs`, same assertion, same route `#/module/resources`): 0 cases → **5 of 6 confirmed**. The sixth now says "THE CLEAN TREE ALREADY SAYS THIS, so the case proves nothing" — an honest refusal, and a visible named item instead of a silence.
**Suggested improvement:** Add to the framework's honest-checks rules: **a calibration's setup must fail per-case, never per-file.** Snapshot lazily inside each case, or wrap the snapshot list so a missing subject disables THAT case under its own name and leaves the rest running. A calibration is the one file where an all-or-nothing crash costs the most, because its whole job is to prove the other checks are not silently empty. And when a gate's subject is deleted, prefer **repointing to an equivalent subject** over deleting the case — the assertion is usually still worth having; only the thing it is performed on has moved.
**Principle:** Fail-fast is the wrong default for a test harness. A suite that refuses to start on one missing input converts a small, local, nameable gap into total, unnamed absence — and total absence is indistinguishable from success in every report that counts checks rather than cases.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 160: repointing a calibration can surface that the clean tree was never silent
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** overnight gate run — the fix round · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** gates / calibration design
**Issue:** Moving `cal_honest`'s H6 case from the deleted `gates/spacing.mjs` to the surviving `gates/ux3.mjs` was chosen over deletion because the assertion still matters. The case then reported MISSED with the reason **"THE CLEAN TREE ALREADY SAYS THIS"** — `honest.mjs`'s H6 is not quiet about `ux3.mjs` on an unmodified tree, so removing a route from it produces no delta and the case cannot prove the gate fired *because of the break*. The mechanism was already written into the case's own guard, which is why it reported honestly instead of a false CAUGHT.
**Suggested improvement:** When choosing a subject for a calibration case, **verify the clean tree is SILENT about that subject first** — one run of the gate before writing the case. Record the silence as part of the case, the way this one does. And treat a "clean tree already says this" result as a finding about the TREE, not only about the case: it means the gate is reporting something on a subject nobody has looked at.
**Principle:** A delta test needs a zero. Choosing what to break is choosing a baseline, and a baseline that already carries the finding cannot measure anything — the case is not wrong, the subject is.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 161: the fix round's mutation test must break the runner's READER, not just its subject
**Status:** FOLDED
**Date:** 2026-08-25 · **Session context:** overnight gate run — the fix round · **Skill:** audit-rig · **Type:** internal · **Phase-Area:** gates / ops/audit.mjs
**Issue:** Widening `ops/audit.mjs`'s `RAN` regex so it recognises `N/N cases confirmed` and `N passed, M failed` makes more checks report as having run — which is indistinguishable from making the did-not-run guard useless. Two mutations settled it, and they are different in kind: (a) **break the subject** — re-introduce the missing-file read so `integrity` emits a P0; the old runner printed `ok — 1 clean, 0 with findings`, the new one printed `FAIL integrity — 1 P0`; (b) **break the reader's input** — delete `cal_drift`'s tally line entirely; it still reported `DID NOT RUN`, proving the guard survived the widening. Without (b), (a) alone would have been consistent with a regex that matches everything.
**Suggested improvement:** Add to the framework's mutation-testing rule: **when a fix WIDENS an acceptance test, the mandatory second mutation removes the thing being accepted and requires the original refusal.** Widening without that pair is untestable by construction — every positive case passes a regex that matches the empty string too.
**Principle:** Loosening a guard and disabling it produce identical evidence from positive cases alone. The only proof a widened test still discriminates is a case it must still reject.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 162: I rebuilt a path git already held, and the dry run could not catch it because both spellings looked alike
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** overnight gate run — the cleanup script · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** repository hygiene / handover scripts
**Issue:** `clean-folder.sh` step 8 removed two registered worktrees using `$PARENT` — computed as `cd .. && pwd` from the package. `git worktree list` was run at the top of the same session and printed the registrations verbatim, and I used the reconstruction anyway. All four commands failed with *"is not a working tree"*. The dry run over the device bridge could not catch it: on the bridge `$PARENT` resolves to `/sessions/rcw-01lmq68b2q1h7bxs3cqfsxvo/mnt/Badger Supports (2)`, and the registrations are `/sessions/rcw-01ws8mcgrupgfvhqz6h5scqz/mnt/Badger Supports (2)` — **identical except the session id**, so the dry-run output read as correct. On his machine `$PARENT` is `/Users/nicholassinn/…`, so the two spellings are not even close, and the failure was immediate. Nothing was harmed and nothing was reclaimed: both directories had already been removed, and the registrations' lock reason is the literal word `initializing`, so the `worktree add` never finished.
**Suggested improvement:** Standing rule for any handover script: **when the tool owns a value, read it from the tool — never reconstruct it.** For worktrees that is `git worktree list --porcelain` piped through awk, not `$PARENT`. And add to the dry-run discipline: **a dry run performed in a different filesystem namespace than the target proves the SHAPE of a command, never its paths** — the bridge's `/sessions/<id>/mnt/…` mount makes reconstructed absolute paths look plausible while being wrong in one field.
**Principle:** A reconstructed identifier is a second copy of a fact, and this repo's most expensive defect class is the second copy. The danger is sharpest when the reconstruction is nearly right: a path wrong in one segment survives every eyeball check that a path wrong in every segment would fail.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 163: a survey figure quoted in a script's own output goes stale between the survey and the run
**Status:** FOLDED
**Date:** 2026-08-25 · **Session context:** overnight gate run — the cleanup script · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** repository hygiene
**Issue:** `clean-folder.sh` step 7 printed the headline *"the three folder copies beside this one (about 7.9 GB)"*, measured at 00:00 UTC. By the time he ran it at ~04:49 only ONE of the three still existed; the other two, and both `_rp-*` directories, had gone in between. The script itself was correct — it guards every removal with `[ -d … ]` and simply skipped the missing ones — but its printed headline asserted a state nobody re-measured, so the run's summary was wrong about its own scope. Same for step 8's "about 112 MB": there was nothing left to reclaim.
**Suggested improvement:** In a script that prints sizes, **measure at run time or do not print a number.** `du -sh` on each target immediately before acting costs milliseconds; a number baked in at authoring time is a claim with a timestamp the reader cannot see. This is the framework's *"never write a gate count or a timing into prose — write the command that produces it"* rule, applied to a shell script's own stdout rather than to a document.
**Principle:** A script that reports what it *intended* to do rather than what it *found* is a document pretending to be a measurement. Any figure in an action's output must be produced by that action, at the moment it acts.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 164: the third budget in this project that is declared and enforced by nobody
**Status:** FOLDED
**Date:** 2026-08-25 · **Session context:** consolidation review · **Skill:** audit-rig · **Type:** internal · **Phase-Area:** gates / runner
**Issue:** `gates/checks.json` declares `budgets: {T0: 10, T1: 90, T2: 300}` seconds. Measured the same day: the everyday check (`ops/check.mjs`) takes ~300 s — **3× its ceiling** — and the full pass (`ops/audit.mjs`) took **2,784 s, 9× its ceiling**. Neither runner reads the field. `ops/audit.mjs`'s own header says so explicitly: *"The previous runner's tier model (T0–T3), its budget enforcement and its --calibrate mode are gone from this file."* The enforcement was removed and the numbers were left behind, where they read as a live control. This is the **third instance of the same class**: `tools/docs_budget.py` sat uninvoked for days while the thing it measured reached 212% of budget, and the framework skill already carries the rule *"a mechanism is the WIRING, not the script."* The only budget in the project that works is the session-start reading budget, precisely because `ops/check.mjs` invokes its checker.
**Suggested improvement:** Add to the audit-rig skill's §2 (budgets enforced by the runner, not aspirational) a **removal clause**: when a runner drops budget enforcement, it deletes the budget declarations in the same edit, or the next reader inherits a control that does not exist. And a standing sweep: for every numeric limit in a config file, grep for a reader; a limit with no reader is deleted or wired, never left.
**Principle:** A declared limit with no enforcer is worse than no limit, because it converts "we do not measure this" into "we measure this and we are fine." The failure is not the missing enforcement; it is the surviving number.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 165: I predicted a race was corrupting the calibrations, and three of four measurements refuted it
**Status:** FOLDED
**Date:** 2026-08-25 · **Session context:** consolidation review · **Skill:** feedback-confirm-the-symptom · **Type:** internal · **Phase-Area:** gates / scheduling
**Issue:** `ops/audit.mjs` splits work on `browser: true/false`. Seven calibrations rewrite the shared folded preview and every one is `browser: false`, so they run **six at a time in the parallel lane** — against the file's own comment that nothing may refold while something else is reading it. The inconsistency is real and provable from the source. I then asserted it was distorting results, citing `cal_quiz` at 38 s in one pass and 279 s in another. Re-run alone on an idle machine: **cal_editable 314 s / 3-of-6 vs 309 s / 3-of-6 in-pass · cal_integrity 313 s / 4-of-5 vs 314 s / 4-of-5 · cal_quiz 297 s / 3-of-7 vs 166 s / 3-of-7 — SLOWER alone · cal_roundtrip 311 s / 3-of-5 vs 304 s / 3-of-5.** Three of four identical; `cal_roundtrip` differed once (1 of 5) in one contended run out of three. The 38 s figure I built the claim on came from a run against the BROKEN tree, where the gate being calibrated crashed immediately — not a contention effect at all. The real reason these are slow is structural: each breaks its subject five to seven times and drives a full browser check after every break.
**Suggested improvement:** Keep the finding, downgrade the claim: report it as **a latent race worth closing cheaply, not an active cost**, and say the measurement that failed. Add to the confirm-the-symptom rule: **a timing comparison across two runs is only evidence if BOTH runs were against the same tree** — comparing a run on a broken tree with a run on a fixed one measures the breakage, not the schedule.
**Principle:** A structural defect and a measured cost are separate claims and need separate evidence. Finding the first does not license asserting the second, and the temptation is strongest when the mechanism is elegant enough to feel like it must be firing.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 166: a calibration's answer is a property of SOURCE, not of the tree — so it should be cached, not recomputed
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** consolidation review · **Skill:** audit-rig · **Type:** open-source · **Phase-Area:** gates / runner
**Issue:** Measured: the calibrations are **1,306 s of a 2,784 s pass — 47%** — and they are recomputed in full on every run. But a calibration answers one question about a *check's source*: break this, does the check notice under the right name? That answer cannot change while the check and the deliberate break both sit still, and neither moves on a session that does not edit the harness — which is most sessions. The precedent is not speculative: Google made mutation testing affordable across their codebase not by running it faster but by narrowing WHEN it runs — one mutant per line, only on covered lines, suppressed where a mutant cannot be productive, surfaced at review time rather than on a schedule — and measured 70% of high-priority bugs coupled to a mutant at a fraction of the naive cost. The general form is test impact analysis.
**Suggested improvement:** Record each calibration's verdict against a fingerprint of (the check's source + the calibration's own source + the specific anchors it breaks). On the next pass, if the fingerprint is unchanged, print **"calibrated at ‹fingerprint›, unchanged"** — a sentence carrying a fact, which is the standard this harness already holds itself to, rather than a silence. **The fingerprint's input set is the whole risk**: too narrow and a stale green survives a real change, which is worse than the waste it replaces. Build that part slowly.
**Principle:** Recompute what depends on the input; cache what depends only on the code. A test whose answer is determined by source text is a build artefact, and rebuilding an unchanged artefact on every run is the same waste in every toolchain that has ever needed a cache.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 167: a substring match is not a presence test, and my mutation nearly passed for the wrong reason
**Status:** FOLDED
**Date:** 2026-08-25 · **Session context:** building the calibration fingerprint · **Skill:** audit-rig · **Type:** open-source · **Phase-Area:** gates / calibration
**Issue:** The fingerprint watches, per calibration, whether each break anchor is still present in each file it names. To prove it invalidates on a real change I replaced the anchor `https://style.badgersupports.org` with `https://style.badgersupports.org/CHANGED` and required the report to say "moved". It said **"unchanged" — correctly**, because the original string is a SUBSTRING of the replacement, so the anchor is still there and the calibration's break would still work. My mutation had not broken anything. Re-done by REMOVING the anchor: reported moved. Then a fourth case was added that the near-miss suggested — **DUPLICATE** the anchor, 1 occurrence to 2 — which also reports moved, and would not have been written without the failed third attempt. The fingerprint counts occurrences rather than testing membership precisely because of this.
**Suggested improvement:** Add to the audit-rig skill's §1 law 2 (*prove the break landed before you trust the red*), which already warns that renaming `option-count` to `option-countX` left a substring search matching: the same trap runs in the other direction when you are testing the CHECKER rather than the check. **A mutation that replaces a token with a superstring of itself is a no-op, and a green result from it is correct rather than a bug.** Assert the count after the edit, both directions — gone, and doubled.
**Principle:** Membership and multiplicity are different facts, and a test that conflates them passes on half the changes it exists to catch. Whenever the question is "is this still here", the answer worth recording is a number, not a boolean.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 168: I recommended a split, sold it as low-risk, and then read the file
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** harness consolidation · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** gates / ux3
**Issue:** `gates/ux3.mjs` is 1,130 s — 41% of the audit pass. I put "split it so pages run side by side" to him as the recommended option and described it as *"Nothing about the checking changes — only how many run at once."* He approved it on that description. Reading the file afterwards: it is **one browser, one `ROUTES` array, and SEVEN separate loops over that array**, each re-navigating every route for a different WCAG concern, plus three ad-hoc sections walking their own short lists. A shard by route would duplicate those three sections across shards or drop them — silent coverage loss in the accessibility gate. **The right change is the opposite of a shard**: navigate once per route and run all seven checks on that page, ~200 navigations to ~30. Also measured and worth recording: ux3 holds only 9 hard waits totalling 8.6 s, so it is **not sleep-bound** and the audit-rig skill's §4 lever does not apply — its time is real page loads of a 9.7 MB single-file preview.
**Suggested improvement:** Standing rule for the ask-in-buttons protocol: **an option's risk description is a claim about a file, and it needs the same evidence as any other claim.** Before writing "low risk" or "nothing about X changes" into an option, open the file. Where that is not affordable before asking, say what is unknown in the option text — *"I have not read how it is structured; if it turns out to be one pass per concern this is a bigger change than it sounds"* — rather than asserting a risk level from the shape of the idea.
**Principle:** A recommendation carries an implicit claim about cost, and the owner buys the claim along with the direction. Being right about what should change does not license being confident about what it takes.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 169: ship a change that could hide a finding in report-only mode first
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** harness consolidation · **Skill:** audit-rig · **Type:** open-source · **Phase-Area:** gates / runner
**Issue:** The calibration cache saves 47% of a 46-minute pass, and its failure mode is a stale green — a calibration reported as still-proven when what it measures has moved. That is strictly worse than the waste it replaces. Rather than shipping it and hoping the fingerprint's input set is complete, it shipped **computing and recording the fingerprint while skipping nothing**: the pass prints how many fingerprints matched the last run's, how many moved, and how many can never be cached and why. The hit rate becomes a measured number on real sessions before anyone decides to act on it, and the decision is then taken on evidence rather than on the author's arithmetic — which, in this same session, was wrong twice.
**Suggested improvement:** Add to the audit-rig skill's operating rules: **for any change whose failure mode is a check silently not running, ship the measurement before the behaviour.** One pass in report-only mode costs nothing and converts a design argument into a number. The corollary is that report-only must still print a real line — a mode that records silently is the same silence the harness exists to prevent.
**Principle:** When a change trades safety for speed, the first version should buy only the evidence. You cannot calibrate a shortcut you have already taken.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 170: fix the waits before restructuring — 573 s recovered from one two-line change
**Status:** FOLDED
**Date:** 2026-08-25 · **Session context:** harness consolidation · **Skill:** audit-rig · **Type:** open-source · **Phase-Area:** gates / ux3
**Issue:** `gates/ux3.mjs` was 1,165 s, 63% of the audit's wall-clock. I had proposed restructuring it — collapsing nine route loops into two — a ~400-line change to the accessibility gate. Before starting I read `go()` and found the normal path ended `await page.waitForTimeout(q ? 900 : 1200)`: **a flat sleep on every one of 577 navigations.** The gate already wrote its own per-navigation timing to stderr, so the cost was directly measurable rather than estimated — 577 navigations, mean 1,252 ms, 723 s of the 1,165. Replacing the sleep with a bounded `waitForFunction` on the two conditions it stood in for (the router applied the address; the repainted view has children) gave, on the same machine with nothing else running: **1,165 s → 592 s, 577 navigations both times, and 94 findings both times, identical compared as sets — zero only-in-before, zero only-in-after.** The audit-rig skill's §5 already says *"fix the waits before tuning concurrency"*; the same ordering holds for restructuring, and following it turned a 400-line change into a two-line one that captured two thirds of the benefit.
**Suggested improvement:** Promote §5's ordering out of the parallelism section into the operating rules, worded for both cases: **before any restructuring justified by runtime, profile the helper every path goes through.** And record the assertion that makes such a change safe: **the navigation COUNT must be equal before and after** — equal findings alone cannot distinguish "walked faster" from "walked fewer routes", and the count is what says no coverage was skipped.
**Principle:** The cheapest change that captures most of the benefit is usually one layer below where the cost appears. A slow suite is an argument for profiling, never yet an argument for a rewrite.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 171: I divided summed check time by wall-clock and reported a 61% saving that does not exist
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** harness consolidation · **Skill:** audit-rig · **Type:** internal · **Phase-Area:** gates / ops/audit.mjs
**Issue:** The calibration-fingerprint report I shipped printed *"9 unchanged since the last pass (1137 s of this run, 61% of it)"*. The hit rate is real; the percentage is not. `savedMs` sums the DURATIONS of the unchanged calibrations, and `elapsed` is WALL-CLOCK — but the source checks run six at a time, so their durations sum to far more than the lane takes, and the lane is only the first half of the pass because browser checks run serially after it. Worked back from the same run: the source lane is ~330 s of an 1,852 s pass, and `ux3` alone is 1,163 s. **So the cache is worth ~18% of the pass, not 61% — and the change I had ranked second is worth 31%, measured.** The number reversed my own recommended priority, and I had put that priority to him as buttons and he had approved it on my arithmetic.
**Suggested improvement:** Add to the audit-rig skill's reporting rules: **a saving expressed as a share must name the denominator, and in any runner with a parallel lane the sum of check durations is NOT the pass.** Report the two numbers separately — check time saved, and the critical path — or report only the one that is true. Where a figure is going to drive a priority decision put to the owner, derive it from the critical path before it goes in a question.
**Principle:** Summed work and elapsed time are different quantities, and dividing one by the other manufactures a number that is always too flattering. Every percentage is a claim about a denominator, and the denominator is the half nobody reads.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 172: my own watcher matched its own pgrep pattern and waited for itself
**Status:** FOLDED
**Date:** 2026-08-25 · **Session context:** harness consolidation · **Skill:** feedback-confirm-the-symptom · **Type:** internal · **Phase-Area:** container hygiene
**Issue:** I backgrounded a watcher — `while pgrep -f "ops/audit.mjs"; do sleep 20; done` — so a comparison run would start the moment two audit passes finished. It never fired. `pgrep -f` matches the full command line, and the watcher's own `bash -c` string CONTAINS the literal text `ops/audit.mjs`, so it matched itself and waited an hour for its own exit. The memory already carries the same shape for the destructive case — *"Do not `pkill -f` anything in this container. The pattern matches the shell running it and kills the tool call"* — and I applied it to `pkill` and not to `pgrep`.
**Suggested improvement:** Instance of a rule already held; folded. Widen its wording in the bridge-limits memory from `pkill -f` to **any `-f` full-command-line match, including `pgrep`, in a shell whose own command line contains the pattern.** The safe form is to match on a pidfile, or on `pgrep -f` with a pattern the watcher's own command line cannot contain.
**Principle:** A process that searches for a pattern is itself a process containing that pattern. Self-reference is the default in full-command-line matching, not the edge case.

### Observation 173: `node --check` cannot see scope, and the bug it missed would have broken seven of eight blocks
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** collapsing ux3's route walks · **Skill:** audit-rig · **Type:** open-source · **Phase-Area:** gates / code generation
**Issue:** The transformer inserted `const PAGE_DATA = []` immediately above the first rewritten loop. That loop sits inside a wrapper block — `{ let drag = 0; for (…) {…} if (drag) find(…); }` — so the declaration landed at **brace depth 1**, where the other seven rewritten blocks, all at depth 0, could never have seen it. **`node --check` passed.** It parses; it does not resolve. Only running it would have thrown `ReferenceError`, and the run costs three minutes plus a browser. Caught by asking a question the syntax checker cannot answer: *at what brace depth did the thing I inserted land?* — twelve lines of brace counting. The fix walks back to a line at depth 0 and **asserts the depth before writing**.
**Suggested improvement:** Add to the audit-rig skill's build-cleanly rules: **a syntax check is not a scope check.** Any script that INSERTS a declaration into existing code must assert the nesting depth of the insertion point, not merely that the result parses. The general form: after generating code, assert the property you actually depend on — reachability, scope, arity — because the parser only ever asserts shape.
**Principle:** A green parse means the file could be read, not that it could run. Generated code needs an assertion about the property the generation was for, and that property is almost never syntactic.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 174: nine walks emitted one harness finding nine times, and the tally counted it as nine findings
**Status:** FOLDED
**Date:** 2026-08-25 · **Session context:** collapsing ux3's route walks · **Skill:** audit-rig · **Type:** open-source · **Phase-Area:** gates / reporting
**Issue:** Collapsing `gates/ux3.mjs` from nine route walks to two took it from 1,165 s to **163 s**, and the finding count went 94 → 87. Seven fewer is exactly the shape of a coverage loss, and the first read of it looks like one. It is not: all seven are the SAME line — *"the Resource Finder search box never rendered, so its nothing-matches state was not driven"* — emitted by `go()` itself, once per walk. Nine walks, nine copies; two walks, two copies; 9 − 2 = 7. Strip that one message from both runs and **85 findings remain in each, identical as sets, zero either way.** So the substantive output is unchanged, and the old tally was inflating itself by counting one harness complaint once per lap.
**Suggested improvement:** Two rules. **A finding emitted by the harness about itself should be de-duplicated before the tally** — it describes the run, not the site, and counting it per-visit makes the number depend on how the walk is structured rather than on what is wrong. And for any change that reduces work: **diff the finding SETS, not the counts, and diff them again with self-reported harness findings excluded** — the count alone cannot distinguish lost coverage from lost duplication.
**Principle:** A count is a lossy summary and the loss lands exactly where you are looking. When a number moves after an optimisation, the set is the evidence and the count is the alarm.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 175: equal findings cannot prove equal coverage — the route count is what does
**Status:** FOLDED
**Date:** 2026-08-25 · **Session context:** collapsing ux3's route walks · **Skill:** audit-rig · **Type:** open-source · **Phase-Area:** gates
**Issue:** Two separate changes to `gates/ux3.mjs` today each cut its runtime by a large factor — the flat-sleep removal (1,165 s → 592 s) and the walk collapse (592 s → 163 s). For both, the tempting proof is "same findings". It is not sufficient: a gate that silently walked half its routes would also report the same findings on the half it walked, whenever the other half was clean. What separates "walked faster" from "walked fewer" is the **navigation count**, which this gate already writes to stderr per visit. Sleep removal: **577 → 577**, so nothing was skipped. Walk collapse: **577 → 157**, which is the change and is expected, and there the guarantee comes from a different assertion — the script refuses unless it finds exactly nine loops, exactly one preceded by a viewport change, and all eight others read-only.
**Suggested improvement:** Add to the audit-rig skill: **every performance change to a walking gate reports its corpus size before and after** — that is Law 1 (a check prints its corpus size, always) applied to the check's own optimisation. Where the corpus is deliberately reduced, the safety argument must be structural (what could not have been dropped, and why the script refuses otherwise) rather than empirical.
**Principle:** Identical output proves the two runs agree, never that either looked at everything. Coverage is a claim about the corpus, and only a count of the corpus can support it.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 176: an anchored build script must ask "which side contains which", never "does the anchor appear"
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** four fixes on the intranet (iCal, events layout, initiatives, roster export) · **Skill:** audit-rig · **Type:** open-source · **Phase-Area:** build scripts
**Issue:** The idempotence guard in every anchored build script here reads `if txt.count(src) == 0 and txt.count(dst) >= 1: already-done`. That is correct for a replacement and wrong for the two other shapes. An INSERTION keeps its own anchor inside the result — `edit(f, "function adminImport(p) {", BLOCK + "function adminImport(p) {")` — so after applying, `count(src)` is still 1, the guard does not fire, and running `--apply` twice inserts the block twice. That happened: `downloadRosterCsv()` was defined twice in `app.js`, `node --check` passed, and only `grep -c` found it. A DELETION has the mirror problem: the result is a substring of the source, so `count(dst) >= 1` is true before anything has been done, and the script reports "already" on a tree it has not touched. Separately, an edit whose destination is the empty string can never be reverted — `count("")` is the file length — and that shape reported 532,905 matches.
**Suggested improvement:** In the anchored-build recipe, replace the count test with a containment test: `if src in dst: done = count(dst) >= 1` (insertion) · `elif dst in src: done = count(src) == 0 and count(dst) >= 1` (deletion) · `else: done = count(src) == 0 and count(dst) >= 1`. Refuse any edit with an empty side at declaration time rather than at revert time. And add the real proof to the recipe's checklist: apply, apply again, and assert the file is byte-identical — `--revert --apply` alone does not catch a double insertion, because the revert removes only the first copy.
**Principle:** An idempotence guard is a claim about what the file now contains, and a substring count cannot distinguish "not yet" from "already" when one side contains the other. Test the containment relationship between the two sides, then the counts. And prove idempotence by running twice and comparing bytes, never by running once and reading the log.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 177: a harness fed a truncated copy of the tree fails in the shape of a real regression
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** running ops/check.mjs against a container copy of the repo · **Skill:** site-audit-harness · **Type:** internal · **Phase-Area:** environment
**Issue:** `CLAUDE.md` says to copy the folder into the container with `tar --exclude=node_modules --exclude=.git --exclude=public`. Three exclusions were added for transfer speed — `--exclude='*.png' --exclude='*.jpg'` — and the tree that arrived was missing all 81 images. Every consequence read as a defect in the change under test: `fold_preview.py` regenerated `img-manifest.js` as an EMPTY manifest and that file was a candidate for the commit; `build_public.mjs` reported "leak audit clean over 54 published files" instead of 135, which reads as success; and `gates/render.mjs` returned **18 P0 R2-CONSOLE findings across every route**, which is exactly what a broken change looks like. Nothing named an image. The tell was that the P0s covered routes the change never touched.
**Suggested improvement:** Add to the harness skill: the copy step is `tar --exclude=node_modules --exclude=.git --exclude=public` and NOTHING ELSE — never trim by file type for speed. Add a one-line arrival assertion before any gate runs: re-fold and require the regenerated `img-manifest.js` and `copy-index.js` to match the committed copies byte for byte on an unmodified tree. A generated file that regenerates differently on a tree nobody has edited is proof the copy is incomplete, and it costs one command instead of a full 14-minute run.
**Principle:** A harness reports on the tree it was given, not the tree you meant. Before believing a gate about a change, prove the copy is complete — the cheapest proof is that its generated files regenerate identically.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 178: MAP.md regenerated in the container is a different document, and it looks correct
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** rebuilding generated files after four fixes · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** generated files
**Issue:** `tools/make_map.py` prefers `git ls-files` and falls back to a filesystem walk. There is no `.git` in the session container, so the fallback ran and wrote a MAP.md measured from **733 files instead of 428** — it counted `public/`, `_history-20260825/`, every scratch file, and dropped the directory descriptions. The header does say "filesystem walk (git unavailable — this list is NOT what would be committed)", one line in, and the rest of the document reads as a normal, complete map. `docs/BUILD-AND-DEPLOY.md` lists MAP.md as committed and generated, and `gates/drift.mjs` fails when the committed copy is stale — so the container copy would have been committed as the fix for staleness.
**Suggested improvement:** Add to the framework skill's generated-file list: **MAP.md is rebuilt on the laptop, never in the container**, because the container has no git and the fallback produces a plausible wrong answer rather than an error. The same test as Observation 177 applies — regenerate on an unmodified tree and require byte-identity — and it fails immediately here.
**Principle:** A generator with a fallback path produces its worst output silently. Any generated file that is committed needs to name the one environment it may be regenerated in, or the fallback becomes the committed answer.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 179: a failed heredoc plus no `set -e` committed a stale file's contents
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** committing through the laptop bridge · **Skill:** unattended-run-protocol · **Type:** open-source · **Phase-Area:** shell
**Issue:** A multi-line commit message was written with `cat > /tmp/msg.txt <<'EOF' … EOF` inside a bridge shell, then used as `git commit -F /tmp/msg.txt`. `/tmp` is not writable there: the heredoc failed with "Permission denied", the command carried no `set -e`, execution continued, and `git commit -F` read a **stale `/tmp/msg.txt` left by an earlier session**. The commit landed with an unrelated message from other work — "Pictures are changed by giving an address, and eleven of them now come from Drive" — attached to a registry change. Nothing errored. The only reason it was caught is that `git commit` echoes the subject line it used, and it was read.
**Suggested improvement:** Add to the protocol: a scratch file consumed by a later command in the same shell must be written under `$HOME`, never `/tmp`, and its size or first line read back before the consumer runs. Any bridge command with more than one step starts with `set -e`. Where a tool takes content from a path, prefer passing the content directly (`git commit -m "$MSG"`) so a missing file is an error rather than a different file.
**Principle:** A write that fails and a write that succeeds leave the same shell behind when nothing checks. Where a later command reads a path, the danger is not an empty file — it is somebody else's file. Read the value back from the thing that owns it before using it.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 180: a round-trip test cannot see a field the export drops
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** calibrating ops/p13_rosterexport.mjs after rebuilding the roster export · **Skill:** audit-rig · **Type:** open-source · **Phase-Area:** test design
**Issue:** The natural test for "export it, upload it, lose nothing" is: export, build the file, upload it, assert the review reports no changes. That test is green when the export drops a field entirely. Proved by breaking it — `pronouns` was removed from the server's export and **"the round trip changes nothing about the person" stayed green**, because the importer's own rule is that a blank cell never replaces what is stored. A missing column is a blank cell, the upload is a no-op for that field, and the loss reads as success. Only a separate assertion — every field the registry declares is a key on the exported row, carrying the value that went in — caught it. The mirror break (sending a WRONG value rather than none) was caught by the round trip, because a wrong value does overwrite.
**Suggested improvement:** Add to the rig skill's test-design section: where the consumer treats absent as "leave alone" — an importer, a PATCH, a merge, a config overlay — a round trip proves only that what arrived was accepted, never that everything was sent. Pair every round-trip assertion with a completeness assertion on the artefact itself: enumerate the fields from the registry that defines them and require each to be present AND equal to what was seeded. Seed with already-normalised values so the normaliser's own work is not read as loss.
**Principle:** A test whose subject is "nothing was lost" must inspect the artefact, not only what happens when the artefact is fed back in. Any system that treats missing as no-change converts an omission into a pass.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 181: the generated file that said "already up to date" was not the one that ships the copy
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** rewriting five quiz explanations in repo/modules/*.json · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** generated files
**Issue:** Five strings were edited in `repo/modules/compliance.json` and `repo/modules/skills-guide.json`. The obvious derived file was regenerated and reported **"derive-builtin-modules: already up to date"** — correctly, because `builtin-modules.mjs` holds item ids and types, not copy. That message reads as "no generated file was affected", and it is wrong: `netlify/lib/builtin-content.mjs`, written by `ops/build_public.mjs`, carries the gated module copy the SERVER sends and it changed. Committing the two JSON files without it would have left the repo looking fixed while the live site went on serving the old explanations to members — the give-away this commit exists to close. It was found only by checksumming every generated file against the committed tree, not by reasoning about which one should have moved. A diff of the changed file then confirmed exactly five values moved and nothing else.
**Suggested improvement:** Add to the framework skill's generated-file section: after ANY edit under `repo/modules/`, checksum **all** committed generated files against HEAD rather than regenerating the one that looks related — `builtin-content.mjs` (module copy the server serves), `builtin-modules.mjs` (ids and types), `builtin-admintext.mjs`, `builtin-training.mjs`, `builtin-homecards.mjs`, `builtin-notice.mjs`, `copy-index.js`, `img-manifest.js`, `resources.json`, `MAP.md`. Record which generator owns which kind of content, so "up to date" from one is never read as clearance from all. Then diff the file that moved and confirm only the intended values changed.
**Principle:** A generator reporting "up to date" answers only for what it owns. Where several generators read the same source, the reassuring one is the one most likely to be answering a different question — sweep by checksum, and let the filesystem say which files moved rather than predicting it.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 182: a calibration case passes on a finding it did not cause
**Status:** FOLDED
**Date:** 2026-08-25 · **Session context:** clearing the three cal_rules misses left in the handoff · **Skill:** audit-rig · **Type:** open-source · **Phase-Area:** calibration
**Issue:** `gates/cal_rules.mjs` scored each case with `want.test(out)` — does the gate's whole output contain the pattern. It never asked whether THIS BREAK produced it. `gates/rules.mjs` reports findings on an untouched tree, so a case wanting `/\[deck\]/` matched a `[deck]` finding that was already standing and reported CAUGHT with its break doing nothing at all. Three of six cases were scored that way. The same shape is available to every calibration in this repo, because they all test presence rather than difference. It surfaced only because a second defect made the standing findings obvious.
**Suggested improvement:** In the rig skill's calibration section, make the scoring rule explicit: run the untouched tree FIRST, hold its output as a set of lines, and score a case CAUGHT only when the wanted pattern matches a line the baseline does not contain. Report the baseline size at the top of the run ("the untouched tree already reports N line(s); each case must add one") so a grown baseline is visible rather than absorbed. On a MISSED, print how many lines the break added and what they were — "the break added 0 line(s)" separates "the rule does not fire" from "the rule fired differently", and it is what turned two vague misses into two precise diagnoses here.
**Principle:** A calibration measures a DIFFERENCE, never a presence. Any gate that already reports the thing you are testing for cannot be calibrated by looking for it — subtract the baseline, or the case is scoring the repo's standing state instead of your break.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 183: a calibration that writes to the repo must restore on the way out and refuse a dirty start
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** the same cal_rules run · **Skill:** audit-rig · **Type:** open-source · **Phase-Area:** calibration
**Issue:** `cal_rules.mjs` breaks four real repo files, restores before each case and once at the end, and has no handler for being killed. It takes longer than a Bash tool call is allowed to run, so it IS killed, routinely. A killed run left `repo/modules/report.json` with its members' welcome sentence replaced by "Compliance training, slide 37". The next run then copied all four files to `/tmp/*.bak` unconditionally at startup — capturing the break AS the pristine copy — so every "restore" reinstated it, and the leaked finding stood in all six cases. Two failures compounding: an interrupted writer, and a baseline taken from whatever happened to be on disk. Nothing reported either; the corruption was found by checksumming against a copy taken before the run.
**Suggested improvement:** Any calibration that writes into the repo needs three things, and the rig skill should require all three: (1) `process.on('SIGINT'|'SIGTERM'|'SIGHUP')` and `uncaughtException` handlers that restore before exiting; (2) a startup refusal that searches each file for its own case's break string and exits non-zero rather than baselining it, naming the file and the string; (3) a closing assertion that the tree came back to where it started, printed in the output — `tree restored to where it started: yes` — so a leak is visible in the run that caused it rather than in a checksum days later.
**Principle:** A tool that edits the repo to test it is a writer, and a writer with no exit path corrupts on interruption. Backups are only pristine if something proved the source was; taking one unconditionally converts the previous run's damage into this run's baseline.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 184: the fixture described itself in one field and was read by another
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** closing cal_rules cases 5 and 6 · **Skill:** badger-intranet-framework · **Type:** internal · **Phase-Area:** demo data
**Issue:** Two calibration cases break the self-report path on a training requirement the site cannot watch you finish. They tested nothing, because the walked page rendered 2 rows, 0 `[data-confirm]` and 0 `.self-note` — both of the demo director's requirements were ones the site tracks automatically. The cause was not the gate and not the assignment policy. The demo account is named "Demo Director", titled "Engagement Director" and filed under `directorate: "Engagement"`, and carried **no `area` field at all**. `reqApplies()` resolves an area-assigned requirement through `myAreaOf()`, which reads `profile.area` — deliberately NOT the roster cell, because the server's `appliesTo()` reads the same field and an earlier version reading `dirArea(profile.directorate)` was recorded as a client/server divergence. So the account calling itself the Engagement Director owed no Engagement training, and had not since the field split. Three separate fields say "Engagement" about this account and the one the code reads was empty.
**Suggested improvement:** Add to the framework skill: where a record carries both a human label (`directorate`) and a machine id (`area`) for the same fact, every fixture must set the id, and the demo seed is checked against the resolver rather than read for plausibility. A fixture that looks right in every displayed field can still be invisible to the one predicate that matters. Concretely: after changing or adding a demo account, drive the page and count the controls the gates select on, rather than reading the seed.
**Principle:** A fixture is only as good as the field the code actually reads. Where a label and an id both name the same thing, a fixture with the label filled in and the id blank reads as correct everywhere a human looks and as absent everywhere the code looks — and the gate that depends on it reports a miss no one can explain.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 185: a check runner with an opt-in tier reports "everything passed" for the tier that ran
**Status:** FOLDED
**Date:** 2026-08-25 · **Session context:** closing the last handoff items · **Skill:** site-audit-harness · **Type:** open-source · **Phase-Area:** harness
**Issue:** `node ops/check.mjs` was run six times across this session and reported "everything passed" each time. Two checks never ran: `browser_check.mjs` and `gates/editing.mjs` sit behind `if (args.has("--browser"))`, and the bare command does not set it. Nothing in the output said so — there is no line reading "browser tier skipped" — so the absence of two checks was indistinguishable from their success, and I relayed "everything passes" to the user six times meaning something narrower than he would have understood by it. The runner's header comment documents the flag; the RUN OUTPUT does not. When finally run with `--browser`, both passed (editing 77/0), so nothing was hiding — but that was luck, not knowledge, and `editing.mjs` was specifically recorded in an earlier commit as failing, which is exactly the thing six green runs would not have caught.
**Suggested improvement:** In the harness skill, require every runner with optional tiers to PRINT the tiers it skipped, by name, in the same output as the results — a "not run this pass: browser (--browser)" line costs one `console.log` and converts a silent gap into a visible one. And require the reporting rule for the agent: when relaying a suite's result, name the invocation, not just the verdict. "`node ops/check.mjs` passes" and "`node ops/check.mjs --browser` passes" are different claims.
**Principle:** A check that did not run is indistinguishable from a check that found nothing, unless the runner says which ones it skipped. An opt-in tier makes the default invocation a partial one, and a partial pass reported as a pass is a false statement the runner helped make.

**Resolved 2026-08-26 (FOLDED):** an instance of a principle the live skill already holds; closed in the 26 Aug consolidation, no separate action owed.

### Observation 186: a backlog item can outlive the document that defined it
**Status:** ACTIONED
**Date:** 2026-08-25 · **Session context:** the same close-out · **Skill:** planning-with-files · **Type:** open-source · **Phase-Area:** handoffs
**Issue:** "Audit batches two and three from the 20 August whole-site audit. Not started." sat in the open list and was carried forward, by me, into two handoffs. Searching the full git history: batch ONE exists and shipped (`fd5fc9c`, with a detailed message), and **no commit, file or message anywhere names a batch two or a batch three**. `AUDIT.md` was deleted in an earlier reorganise, and a later commit reads "audit mined and written off". The one concrete deferred item batch one's own message DID name — `gates/editing.mjs` timing out — now passes 77/0. So the backlog item had no definition behind it and its only real content was already resolved. This is the second instance in this project of a handoff citing a document that does not exist; the first was `FIX-BRIEF-20260820.md`, cited by two handoffs.
**Suggested improvement:** Add to the skill: an open item that names a source document must carry the path, and the path is checked when the item is carried forward, not when it is finally worked. A carried item whose source cannot be found is reported as unverifiable in the handoff rather than restated as pending — restating it launders a broken reference into a commitment. Where a batch is shipped, the commit message is the durable record; write the REMAINING items into it explicitly, since the planning document is likely to be reorganised away before they are picked up.
**Principle:** Restating an item is an act of verification, not transcription. A backlog entry pointing at a document nobody has opened is a claim about the repo, and it decays exactly like any other uncited claim.

**Resolved 2026-08-26 (ACTIONED):** absorbed into the live skill in the 26 Aug consolidation — the principle as a one-line rule in SKILL.md, the measured case in the skill's references/cases.md.

### Observation 187: a keyword hit can be the codebase REFUSING the feature, and a file list cannot tell you which
**Status:** ACTIONED
**Date:** 2026-08-26
**Session context:** Cowork research session — "what Netlify features and fun features could we add to the intranet". Before proposing anything, ran a keyword sweep of `repo/` for candidate feature names (confetti, streak, leaderboard, reaction, poll, dark mode, service worker, ics).
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** research / proposal
**Issue:** `grep -rIl` reported `app.js` as containing "leaderboard", "streak", "reaction" and "confetti". Read as a file list, that says four features are already built. Reading the matching LINES said the opposite and more: `/* A wall, not a feed: no counts, no reactions, no leaderboard. */` and `No streaks,` are the codebase recording Nicholas's REFUSAL of exactly those features, and "confetti" appears only in a comment about a widget that is not on the intranet. A file-list sweep would have produced a proposal that either rebuilt a refused feature or silently dropped a genuinely new idea as "already there". Both errors, in opposite directions, from the same command.
**Suggested improvement:** In the framework skill's research/proposal guidance, state that a feature inventory is a `grep -n` with the line printed, never `grep -l`, and that every hit resolves to one of THREE states before it is used — built, refused (a comment or ruling naming it), or merely mentioned. A refused feature is the most valuable of the three: it carries the reasoning, and proposing it again spends credibility.
**Principle:** A search for a feature's NAME finds the argument about it as readily as the implementation of it. Presence of the word is not presence of the feature, and absence of the feature is not absence of a decision — read the line, and classify the hit before counting it.

**Resolved 2026-08-26 (ACTIONED):** absorbed 26 Aug — iron rule 14 in `badger-intranet-framework`, case in its `references/cases.md` §5. A feature inventory is `grep -n` with the line printed; every hit is built, refused or merely mentioned before it is counted.

### Observation 188: for "what does this platform offer", the platform's own tool beats its docs and beats search
**Status:** ACTIONED
**Date:** 2026-08-26
**Session context:** Same session. Researched the current Netlify feature and extension surface three ways: the Netlify MCP extension reader, WebFetch against docs.netlify.com, and WebSearch.
**Skill:** netlify-backend-local-first
**Type:** open-source
**Phase-Area:** research
**Issue:** The three sources were not equally good and the ranking was the reverse of the order they are usually reached for. The MCP reader returned the live catalogue — 28 extensions with slugs, categories and authors, including several no search result named. Two documentation URLs constructed from the site's own navigation pattern returned 404, costing two round trips for nothing. Search returned mostly third-party pricing-comparison blogs whose figures cannot be trusted for a plan decision. The one figure that actually changed a recommendation — Pro allows five edge rate-limit rules, and the Free tier two — came from a docs page found only after the failed guesses.
**Suggested improvement:** Add a research-order line to the skill: when a connected tool for the platform exists, enumerate capability from the TOOL first, use vendor docs to get the mechanics and plan limits of the shortlisted few, and use search only to find the docs URL. Never quote a plan limit from a comparison blog.
**Principle:** A vendor's catalogue is data the vendor will hand you through its own API; a vendor's blog-shaped coverage is somebody else's summary of it. Reach for the authoritative interface before the prose, and never construct a documentation URL by pattern — verify it or search for it.

**Resolved 2026-08-26 (ACTIONED):** absorbed 26 Aug — new "Where a platform fact comes from" section in `netlify-backend-local-first`, plus a pre-flight line. Tool first, vendor docs for mechanics and plan limits, search only to find the docs URL.

### Observation 189: an approved preview's inlined stylesheet copies are not design, and "transcribe mechanically" will ship them
**Status:** ACTIONED
**Date:** 2026-08-26
**Session context:** Porting Start of Year, SOY-2 — the screen — from `SOY-PREVIEW-20260826.html` under PREVIEW-STANDARD rule 3, "the approved preview is the source, not a description of it".
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** port / preview transcription
**Issue:** The preview carries four `<style data-preview-fallback>` blocks that are byte-copies of `tokens.css`, `base.css`, `components.css` and `pages.css`, plus a screen block that restates `.btn`, `.btn-primary`, `.btn-secondary`, `.btn-quiet`, `.btn-compact`, `.wiz-rail`, `.wiz-bar`, `.wiz-fill`, `.wiz-step`, `.wiz-q`, `.spark`, `.msg`, `.msg-error`, `.sr-only`, `.confirm-actions` and the whole `.ys-*` block. Counted mechanically: **33 unscoped selectors whose classes already ship.** They are inlined so the file opens from a downloads folder, and the preview says so for two of them — but nothing marks the other 31. `pages.css` loads AFTER `components.css`, so a literal transcription would have silently restyled the Training wizard, every sparkle on the site and every error message, from a commit whose stated purpose was that nothing else changes. `preview_check.py` does not separate them either: it reported 158 findings, 155 of them inside the delete-at-port blocks, and its verdict line was "DO NOT SEND FOR PORTING" — a signal that is unusable while the true and false findings are one list. **And one of the 33 is a real design decision**: the preview sets `.wiz-step` to 14px because `components.css` sets it to `var(--fs-grid)` → `--fs-2` → 12.5px, under the build's own 14px floor. So "drop everything that already ships" loses a ruling, and "keep everything" ships a site-wide regression. The two are only separable by reading each rule.
**Suggested improvement:** Add to the port checklist: before transcribing a preview's CSS, extract its selectors and diff the class names against `repo/assets/css/*.css`; every collision is triaged as *restated* (drop — it already ships), *scoped override* (keep, under the screen's own root class), or *new*. Put the count in the report. And have `preview_check.py` classify its findings by region — inside a `data-preview-fallback` or delete-at-port block versus the screen's own additions — so its verdict answers about the design rather than about the harness.
**Principle:** A preview inlines the product's stylesheets so it can be opened alone; those copies are scaffolding, not design. But a deliberate override is indistinguishable from a copy by shape — only by value against the shipped rule. Transcription is therefore a per-rule decision, and a checker that cannot tell scaffolding from screen turns its own verdict into noise.

**Resolved 2026-08-26 (ACTIONED):** first half FOLDED — `self-contained-preview` already holds "Attribute every finding to a line range before quoting a total" verbatim, so it was not restated. Second half absorbed 26 Aug into `badger-intranet-framework` and its `references/cases.md` §11: a deliberate override and an inlined copy differ only by VALUE against the shipped rule, so diff the preview's selectors against `repo/assets/css/*.css` and triage every collision as restated, scoped override or new.

### Observation 190: a slice that adds a string is not a two-file slice, and its own verify said it was
**Status:** FOLDED
**Date:** 2026-08-26
**Session context:** Same session, running the SOY-1 build and verify that were written and anchor-checked on 26 August before this session opened.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** slice verification / generated files
**Issue:** `SOY1-VERIFY.mjs` asserts "git shows only the two files this slice edits" — `netlify/lib/yearsetup.mjs` and `repo/assets/js/app.js`. SOY-1 adds a hidden pane whose title, nav and note are `edt()` calls, and `ADMIN_PANES` sits inside the `ADMIN-TEXT:BEGIN/END` region, which `ops/build_public.mjs` collects into the committed generated file `netlify/lib/builtin-admintext.mjs`. Measured from a clean extraction, not inferred: pristine regenerates to `f8755bb`; SOY-1 applied and rebuilt gives `07da43e`, carrying `admin:soy:title`, `admin:soy:nav`, `admin:soy:note`. **So SOY-1 alone is a three-file commit and its verify would either fail or, if the build were skipped, pass while committing a source whose generated copy no longer matches it.** Nothing catches the second case: `docs/BUILD-AND-DEPLOY.md` says `gates/drift.mjs` fails on a stale committed copy, and `gates/drift.mjs` is the link-registry gate — it has no staleness check for `builtin-*.mjs` at all. Grepping `ops/` and `gates/` for `builtin-admintext` outside the generator returns nothing.
**Suggested improvement:** Two lines. In the slice-verification guidance: a file-count assertion is derived, not declared — if the slice adds an `edt()`, `ed()`, `edf()` or `edb()` key inside the ADMIN-TEXT region, or touches any source `docs/BUILD-AND-DEPLOY.md` lists a generator for, the generated file is on the list and the build is part of the slice. And correct `docs/BUILD-AND-DEPLOY.md`: it names a gate for generated-file staleness that does not check it, which is worse than naming none.
**Principle:** "How many files does this touch" is a question about the build, not about the edit. A generated file that is committed is part of every commit that feeds it — and a document naming a guard that does not exist buys the same false confidence as a check that did not run.

**Resolved 2026-08-26 (FOLDED):** `references/cases.md` already held "after any edit under `repo/modules/`, checksum ALL committed generated files" and already named `builtin-admintext.mjs` in the sweep set. The missing half was the TRIGGER, added 26 Aug as one line: an `edt()`/`ed()`/`edf()`/`edb()` key added inside the `ADMIN-TEXT:BEGIN/END` region puts the generated file on the slice's file list. The `f8755bb` → `07da43e` measurement is appended to that case as proof.

### Observation 191: the browser tier of `npm run check` has been reporting "clean" while crashing on its second instruction
**Status:** FOLDED
**Date:** 2026-08-26
**Session context:** Porting Start of Year. Wrote `ops/_probe_soy.mjs` by copying the shape of `ops/browser_check.mjs`, and it timed out on the sign-in click — which led to running `browser_check.mjs` itself the way `check.mjs` runs it.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** checks / runners
**Issue:** `ops/browser_check.mjs:108` is `page.getByRole("button", { name: /^Sign in$/ }).click()`. The button's label is **"Sign In"**, capital I, and the regex is case-sensitive, so the locator never resolves and the script dies with an uncaught `TimeoutError` thirty seconds later — before it has loaded a single page. Reproduced twice, on the tree as committed and on a pristine extraction of the same package. **`ops/check.mjs` reports that crash as `ok the pages render, sign in, and say nothing about unknown actions — clean`**, because its browser branch does `const bad = r.out.split("\n").filter((l) => /^ FAIL/.test(l))` and then `line(bad.length === 0, …)`. A crash emits no ` FAIL` line, so zero problems is indistinguishable from zero output. Every other tier in the same file already guards against this — the backend suites use `tally(r.out)` and report "did not report a tally" when it is missing; the gate loop reads a findings count. Only the browser branch counts failures instead of demanding evidence of a run. Two further things the same walk found, which matter for anyone repairing it: a signed-in account that has not accepted the Privacy Notice is held on a blocking screen and **no address renders behind it**, and `bootstrap` seeds `must_change`, so a password dialog then intercepts every click. `browser_check.mjs` clears neither, so fixing the selector alone would leave it walking a modal.
**Suggested improvement:** Make the browser branch of `ops/check.mjs` demand a tally exactly as the suite branch does, and report "did not report a tally" otherwise — the selector bug is one line, the blindness that hid it is the defect worth fixing. Then repair `browser_check.mjs`: case-insensitive sign-in locator, accept the notice, dismiss the password dialog, and print a `N passed, M failed` line so the runner has something to read. Until both are done, treat every "In a real browser — clean" in this project's history as UNPROVEN rather than green.
**Principle:** A runner that infers success from the absence of failure lines has the same defect as a check that prints nothing and exits 0 — and putting that rule in `CLAUDE.md` does not apply it to the runner. Every tier must be asked for evidence that it ran, and the one tier nobody wrote that guard for is the one that had been silently dead.

**Resolved 2026-08-26 (FOLDED):** the skill already holds the governing rule verbatim — "A gate must print a findings line, a tally or a verdict; its absence is reported as a failure under its own name." What this found is one branch of `ops/check.mjs` DISOBEYING that held rule, which is a live repository defect and not a skill gap; no rule was added. The evidence is appended to the existing did-not-run case as a further instance. **The repair is still owed in the repo**: make the browser branch demand a tally, fix the case-sensitive `/^Sign in$/` locator, accept the Privacy Notice and dismiss the `must_change` dialog.

### Observation 192: a verify that asserts its own slice's moment rots the moment the next slice lands
**Status:** FOLDED
**Date:** 2026-08-26
**Session context:** Porting Start of Year end to end, SOY-1 through SOY-6, each slice with its own anchored BUILD, VERIFY and COMMIT.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** slice verification
**Issue:** Hit four times in one session, in two shapes. **The hardcoded state:** SOY-1 and SOY-2 each asserted "the three importers that do not exist yet are still training, links, contacts". True when written; false the hour SOY-4 built them. SOY-3 asserted "the fourteen-step pane and its renderer are untouched" — true for four slices, false the moment SOY-6 deleted them, which was the whole point of SOY-6. SOY-1 and SOY-2 did not merely fail, they *crashed*, because they read `ys.STEPS.length` and `ys.stepCount()` off a module that no longer exports them. **The moving baseline:** SOY-2's "git shows only the files this slice touched" compared the working tree against HEAD, so it passed in the window between writing back and committing and reported broken for ever afterwards; SOY-6's "exactly these ten keys went" compared the served copy against HEAD and reported a drop of zero the instant its own commit landed. Every one of these is a check that says FAIL for being out of date, and the next session cannot tell that from a real regression.
**Suggested improvement:** Two rules for the slice-verify shape in the skill. First, **assert the invariant, not the moment**: not "these three importers are missing" but "a sheet declares `exists: false` exactly when the backend has no action of that name" — true at every point in the port. Second, **anchor a diff on the slice's own commit, never on HEAD**: find it by its subject (`git log --grep -1`) and diff that commit against its parent, falling back to the working tree while the slice is uncommitted. And when a later slice genuinely removes what an earlier one protected, RETIRE the assertion in place with a dated note saying which slice removed it and where the replacement lives — deleting it silently loses the reason, and leaving it failing trains the next reader to ignore red.
**Principle:** A slice's verify outlives its slice. Written against the state of the tree on the day, it becomes a liar the first time the port moves; written against the invariant the port maintains, it keeps working. "Out of date" and "broken" print identically, and only one of them is worth a session's attention.

**Resolved 2026-08-26 (FOLDED):** `references/cases.md` already held "re-derive a red check from the sentence it defended, never adjust the threshold" — the same principle as "assert the invariant, not the moment", so it was not restated. The mechanically new half was added 26 Aug as one line: anchor a slice's diff assertion on the slice's OWN commit (`git log --grep -1`, diff against its parent), never on HEAD, and retire a superseded assertion in place with a dated note naming the slice that removed it.

### Observation 193: gates/parity.mjs reads a tier out of the nearest COMMENT, so a tier word in prose is attributed to the action above it
**Status:** ACTIONED
**Date:** 2026-08-26
**Session context:** SOY-4 — adding three new importers to the Mock inside app.js, directly below the `sheetUrl` handler.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** both-halves / gates
**Issue:** `npm run check` went from clean to **P0 [tier] 1 action(s) are gated differently in the two halves — sheetUrl: the Netlify function says admin, the Mock says super**. Nothing about `sheetUrl` had been touched. The Mock has no tier field — position is the permission — so `gates/parity.mjs` infers a handler's tier from the TEXT between an action's first mention and the next one, and lifts it to `super` when it finds the words "super admin" in that window. The Mock handler immediately above the new block was `if (action === "sheetUrl")`, so the window it read was my block's header comment, which said "the links one, which says \"super admin\" in its own refusal". A true statement about `adminImportLinks`, attributed to `sheetUrl`, reported as a P0 about two halves disagreeing. The fix was to move the phrase into the handler it describes; the finding was correct and its subject was wrong.
**Suggested improvement:** Add to the both-halves guidance: **a comment between two Mock handlers belongs to the one above it as far as `gates/parity.mjs` is concerned, so it may not contain a tier word.** Put the sentence inside the handler it describes, or above the whole region and clear of any `action ===`. Worth a line in `gates/parity.mjs`'s own header too, since the rule is invisible from the Mock's side and the failure names an innocent action.
**Principle:** When a gate infers a fact from proximity, prose becomes code. A comment placed between two handlers is not neutral text — it is inside one of them, and the gate will tell you so by blaming the wrong action.

**Resolved 2026-08-26 (ACTIONED):** absorbed 26 Aug — sub-bullet under "In the Mock, position is the permission" in `badger-intranet-framework`, case in `references/cases.md` §5. A comment between two Mock handlers belongs to the handler above it as far as `gates/parity.mjs` is concerned, so it may not contain a tier word. Generalised as: when a gate infers a fact from proximity, prose becomes code.

### Observation 194: a bug report can be right about the symptom and wrong about the mechanism, and the mechanism decides the fix
**Status:** FOLDED
**Date:** 2026-08-26
**Session context:** Working `SOY-FIX.md`, four fixes written the day after Start of Year shipped. The document itself said "three of the four are stated precisely enough to be wrong precisely", and told the reader to verify each diagnosis first.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** diagnosis / bug reports
**Issue:** 60 claims across the four diagnoses were checked; **28 did not survive**. The symptoms were all real and every fix was worth making — what was wrong was the causal story, and in three of the four the story pointed at the wrong line. **Fix 2:** blamed a missing `ensureData` call ("the only two call sites are for link-registry" — there are six). The real cause was one stale word: SOY-6 renamed the pane from `yearsetup-new` to `yearsetup` and left `routeNeeds()` testing the old id, so a prefetch that route() genuinely waits for never fired. **Fix 4:** blamed an empty rejection handler leaving a placeholder for ever. That handler is unreachable — `ensureData()` never rejects, it resolves `false` — so the SUCCESS path ran, painted with no data, and removed the slot. The document's own second paragraph described the real behaviour while its first paragraph mis-attributed the cause. It also said the whole SPILL card is removed on Home: nothing in the tree has `id="home-spill"`, that branch is dead, and `dpLinkSlot` has one call site on the SPILL directorate page and never runs on Home. **Fix 3:** right about the mechanism, wrong about the number (304 resources, not 312 — 304 is written all over this repo's own comments). Had any of the three been fixed as written, the code would have changed and the symptom stayed.
**Suggested improvement:** Put the rule in the framework skill as a step, not a warning: **for each diagnosis, reproduce the failing path before editing it, and name the exact line that produces the symptom.** Two cheap tests catch most of it — call the thing and read what comes back rather than reading what it should return (which is how the three importers' three different reply shapes were found), and grep for every identifier the story depends on, including the ids of DOM elements it claims are removed. Where a report gives a number, check it; where it names a handler, check that handler can run.
**Principle:** A symptom is evidence and a cause is a hypothesis, and a report hands you both in the same voice. The fix belongs to the cause, so the cause is the half that has to be earned.

**Resolved 2026-08-26 (FOLDED):** `references/cases.md` already held "a handoff's ANCHORS and its EXPLANATIONS are separate claims … where a queue item names a line of code, the brief for it quotes the CODE, not the note." This is the fourth instance and carries the strongest numbers yet, so it was appended to that case rather than opening a new one, together with its operational rule: reproduce the failing path before editing it and name the exact line that produces the symptom.


### Observation 195: A style question built from my own documents was unreadable, because my documents are unreadable
**Status:** ACTIONED
**Date:** 2026-08-26
**Session context:** He opened with "I am still relatively unhappy about how you describe things to me" and asked for ten adaptive questions to settle it. Three question rounds were rejected before one landed.
**Skill:** decision-interview
**Type:** internal
**Phase-Area:** question craft / preference elicitation
**Issue:** Round 1 used four invented sample paragraphs — rejected: *"Provide me real world examples, try again."* Round 2 used four verbatim excerpts from documents I had sent him in the previous 48 hours (the gate-audit report, the handoff, the consolidation report, the digest) — rejected harder: *"I don't like anything you do… I don't even like the way you worded this question, I don't understand it."* Round 3 shrank to four one-sentence invented options — rejected: *"You need to give me real world examples. I won't understand what these options mean if not."* Round 4 used four short verbatim lines and landed. Later, re-asking one question with real excerpts drew *"too much technical jargon or unknown terms in these examples"* — the terms being ones I coined and never taught him: "checks of checks", "a full pass", "the register", "the roster check". **The question was not badly worded. The source material was unreadable to its own reader.** The project instruction "keep file names, function names and technical terms out" had been read as *avoid programming words*, and every document complied while inventing plain-English nouns he had never been introduced to.
**Suggested improvement:** In `decision-interview` question craft, add: **options must be SHORT and REAL — a verbatim line or two from material he already holds, on a subject he already knows.** Invented samples fail because he cannot tell what they would look like in practice; long real excerpts fail because they carry undefined vocabulary. And add a pre-flight line: **before quoting my own document into a question, check every noun in the quote was introduced to him in a sentence somewhere.** If it was not, the document is the defect, not the question.
**Principle:** Quoting your own work into a question assumes the reader can read your work. When three question rounds fail in a row, stop rewriting the question and check the source.

**Resolved 2026-08-28 (ACTIONED):** absorbed 28 Aug into `decision-interview` — question craft: a style or wording choice is made from SHORT, REAL excerpts on a subject the owner knows; pre-flight: every noun in a quoted option was taught to him first, and a question that fails twice is re-asked with a concrete example, not reworded.

### Observation 196: Ten answers that reshape every reply — and one he typed rather than tapped
**Status:** FOLDED
**Date:** 2026-08-26
**Skill:** unrouted
**Type:** internal
**Phase-Area:** standing instructions
**Issue:** The interview settled the reply shape: open with the one thing he does · the thing he pastes second · each finding a bold claim with its evidence directly behind it (he chose a table, said "go back", then chose the bold-claim form once the examples used words he holds) · **every finding reported, no cap** · unchecked things marked in the same sentence as the claim · name a thing once and explain it in the same breath · close with 3–5 numbered actions each naming where the thing is. The highest-value line was free text, not an option: *"You must always provide me tappable questions or else I will miss it, if there is a call I need to make."* Two of my four options that round put the decision in prose; all four would have been missed.
**Suggested improvement:** Written into project memory as `feedback-reply-shape-20260826.md`, indexed at the top of MEMORY.md, appended to account preferences, and delivered as paste-ready text in `How-To-Reply-20260826.md`. `feedback-process-accretion`'s "cap the output" is narrowed there: the cap is words per finding, never the count of findings.
**Principle:** A decision he has to make is a control, not a sentence. If it cannot be tapped, assume it was not seen.

**Resolved 2026-08-28 (FOLDED):** `skill-loop/references/route.md` already holds the governing lines — "every real fork is a multiple-choice question" and "buttons are for decisions only he can make; the 3–5 numbered steps are for things only he can physically do. Both, every time." The reply shape itself lives in project memory (`feedback-reply-shape-20260826`) and account preferences. **Still owed by him:** pasting `How-To-Reply-20260826.md` §1 into the project instructions — as of 28 Aug they still carry the old "How to reply" text.

### Observation 197: a queue's counts go stale when the screen is rebuilt, and its fixes do not
**Status:** ACTIONED
**Date:** 2026-08-26
**Session context:** Second `/overnight-fix` run. The queue's top item was "The Badger Supports Resources fold — 73 — One nostamp over prose. Remove it." Twenty minutes went into looking for a fold that is not there: those pages were rebuilt into the `dp-*` layout after the list was written, and the cluster no longer exists in that shape.
**Skill:** overnight-fix
**Type:** internal
**Phase-Area:** queue design / work selection
**Issue:** The queue carries a NAME, a COUNT and a FIX for each cluster. The name and the count are readings of one report taken on one day; the fix is a judgement about a mechanism. When a screen is rebuilt the first two rot and the third survives — "destination names as bare spans, no key" was still exactly right for the `dp-*` rows even though the label and the number were wrong. Reading the queue as authoritative sent me hunting; re-deriving the clusters from the CURRENT report took one command (`awk` over the findings, grouped by class) and immediately showed the skip link at exactly 71, which is the number the queue gave it.
**Suggested improvement:** In `overnight-fix`, mark the queue table as *counts taken 26 Aug, re-measure before trusting* and add the one-line command that regroups the live report by class. State the standing rule: **a cluster is chosen from the report you just ran, never from the report the queue was written against.** Keep the fix column — it is the part that holds.
**Principle:** In a work list, the mechanism outlives the measurement. Re-derive what and how many from the current state; carry forward only why and how.

**Resolved 2026-08-28 (ACTIONED):** the 27 Aug rewrite of `overnight-fix` (staged as `_skills-20260826/overnight-fix-SKILL.md`, never installed) carries it — the queue is rebuilt from the site each run and every deciding figure re-measured; delivered for install 28 Aug in `_skills-20260828/`.

### Observation 198: one defect class, forty-eight instances, and three nights of fixing it one screen at a time
**Status:** ACTIONED
**Date:** 2026-08-26
**Session context:** Three screens fixed across two overnight runs — the sub-nav destinations, the contact colour bands, the directorate-page rows. Only afterwards did a sweep show all three were the same fault.
**Skill:** editability-pass
**Type:** internal
**Phase-Area:** finding classification
**Issue:** Every one was `edt("some:key", …)` whose output is dropped into a bare `<span>` carrying no `data-edit`. The override was ALWAYS being read; there was simply nothing to click. A regex for a `<span>`/`<a>` opening tag with no `data-edit` immediately followed by `edt("` counts **48** such sites in `app.js`. The pass reports these as `not-in-AUTO_SEL`, which names the symptom — the element is not in the auto-stamp selector — and hides the thing that makes them cheap: **the key already exists.** They need no new key, no alias, and nothing stored moves; each is one line. Reported as an undifferentiated cause, they read like the other 3,500 findings and get worked one screen a night.
**Suggested improvement:** Have the classifier separate `not-in-AUTO_SEL` into two causes — **`keyed-at-source-not-stamped`** where a source scan finds an `edt()`/`edf()` call for a key whose text matches the finding, and plain `not-in-AUTO_SEL` for the rest. Report the first as its own cluster with its site count, because it is the cheapest large win on the site and it is currently invisible as a group.
**Principle:** A cause named for the mechanism that FAILED groups by symptom. A cause named for what the fix would cost groups by opportunity — and a class where the answer already exists in the code is worth separating from one where it has to be invented.

**Resolved 2026-08-28 (ACTIONED):** absorbed 28 Aug into `editability-pass` — new cause `keyed-at-source-not-stamped` in the table (fix 0: stamp the wrapper with the key that already exists), and `scripts/editability.mjs` now prints the cluster from a source scan of `app.js`. Measured 28 Aug on the live tree: 37 sites (26 Aug: 48), 4 of them count-shaped.

### Observation 199: a palette read from extracted TEXT was wrong in two of four groups; the rendered page fixed it in one look
**Status:** ACTIONED
**Date:** 2026-08-27
**Session context:** Building a Claude Design design system from the Badger Supports Canva folders. The Canva connector's `read-design` returned the 16-page brand guide as plain text, including 23 hex codes and four group labels.
**Skill:** web-design-system
**Type:** open-source
**Phase-Area:** reading a design artefact
**Issue:** The text came back as a flat run of hexes followed by a flat run of labels, with no association between them. Grouping them by reading order gave "accent colors" six entries and "light rainbow" eight. Exporting page 3 as an image and looking at it showed accent colors has **two** entries and light rainbow has **six**. A pixel sample then caught a third fault the text could never expose: the swatch labelled `#A40000` renders lavender, and the live style guide confirms the real value is `#A7A7D8` — the label in the deck is simply wrong.
**Suggested improvement:** In `web-design-system`, add to the method: **a palette, type scale or spacing set is never derived from extracted text.** Render the page and read it; where a swatch and its label can disagree, sample the pixel. Note that a text extractor emits geometry-free reading order, so any two-column or grid layout loses its associations silently and the result still looks well-formed.
**Principle:** Text extraction destroys layout, and layout is where a design document keeps its meaning. A plausible-looking grouping is the failure mode, not an error message.

**Resolved 2026-08-28 (ACTIONED):** absorbed 28 Aug into `web-design-system` method step 0b — a palette, type scale or spacing set is never derived from extracted text; render and read, sample the pixel where a swatch and its label can disagree — and into the new `badger-brand-design` skill.

### Observation 200: the source of truth had moved, and nothing in the artefact said so
**Status:** ACTIONED
**Date:** 2026-08-27
**Session context:** Same session. Work was well under way against the Canva "OPS: Badger Supports Style & Brand Guide" deck when Nicholas cut in: *"Use style.badgersupports.org as the source of truth not the old brand guide PDF."*
**Skill:** web-design-system
**Type:** internal
**Phase-Area:** source selection
**Issue:** The deck is dated, sits in the current year's folder, is titled as the brand guide, and reads as authoritative. It is superseded: the live guide drops Glacial Indifference entirely (two typefaces now, not three), gives the craft-nights purple a different value, and adds type scales, margins, accessibility floors and component rules the deck never had. Nothing inside the deck marks it stale. The session had already exported it as the first upload before the correction landed.
**Suggested improvement:** Add a profile field to `web-design-system` naming the **canonical URL** for each surface — `style.badgersupports.org` for badgersupports.org — and a first step: check that URL before opening any file that claims to be the brand guide. When a file and the canonical URL disagree, move the file aside under a name that says it is superseded rather than deleting it.
**Principle:** A brand document does not announce its own retirement. Resolve the source of truth by address, never by the authority of the artefact in front of you.

**Resolved 2026-08-28 (ACTIONED):** absorbed 28 Aug into `web-design-system` method step 0 and its `badgersupports` profile (canonical URL `style.badgersupports.org`, the deck marked SUPERSEDED, the pre-flight requires the URL opened this session), and into `badger-brand-design`, which is built around it.

### Observation 201: no route existed for Canva or Claude Design, and the request named both
**Status:** ACTIONED
**Date:** 2026-08-27
**Session context:** The request was "how to best provide Claude Code, or Claude Design a Canva folder and then create a design system in Claude Design". The routing sweep found nothing in the standing routes for either surface; `web-design-system` was loaded on judgement alone.
**Skill:** skill-router
**Type:** internal
**Phase-Area:** standing routes
**Issue:** The library has routes for the two websites and the intranet, and none for the tool where the org's print and social work actually lives. The whole Badger Supports poster, flyer, sticker, button, referral-card and Instagram output is made in Canva, and the account holds three brand kits and two year folders. A Canva or Claude Design request currently routes on the model's judgement rather than the library's.
**Suggested improvement:** Add to `skill-router`: **any Canva folder, Canva brand kit, Claude Design canvas or design-system request → `web-design-system` + `photo-compliance-scan`** (Canva folders are full of real students' faces) **+ `org-voice`** where the piece carries copy. Record the fixed fact that Claude Design's brand setup accepts uploads and links only — it cannot be pointed at a Canva folder — so the route is always: read Canva here, export, upload there.
**Principle:** A route's absence is silent. The surfaces an organisation actually produces work on belong in the standing routes even when no skill is specific to them, because the routing decision is what gets missed, not the skill.

**Resolved 2026-08-28 (ACTIONED):** absorbed 28 Aug into `skill-loop/references/route.md` — Canva, a Canva folder or brand kit, Claude Design, a design canvas, "the design system", or any poster/flyer/sticker/social piece → `badger-brand-design` + `photo-compliance-scan` + `org-voice`. He chose a NEW skill over a profile in `web-design-system` (asked 28 Aug). The route was missing from `skill-router`, retired on 26 Aug and still loading because the account preferences named it — see entry 210.

### Observation 202: a run reported "nothing was pushed" while six pushes and a live deploy said otherwise
**Status:** ACTIONED
**Date:** 2026-08-27
**Session context:** Session opened on the overnight report `out/MORNING-20260830.md`. Its §5 reads "Beyond the single push you asked for in Job 1 — no `git push`, no deploy, no DNS, nothing that reaches a member," and its §1 opens "Nine commits sit on `loading-states-20260819`."
**Skill:** unattended-run-protocol
**Type:** internal
**Phase-Area:** end-of-run reporting
**Issue:** `git reflog show origin/main --date=iso` records six `update by push` entries on 26 August (09:23, 11:50, 19:38, 20:07, 21:12, 23:59 CDT), and the Netlify deploy API returns deploy `6a8fc44d` — `commit_ref` `ae98da1`, `context` production, `state` ready, published 2026-08-27T05:00:23Z, 24s build. `home.badgersupports.org` is serving the run's final commit. Every push interval measured touched the paid paths in `netlify.toml`'s ignore rule, so each was a production build, not a skip. The report's own next-step list then tells the owner to push — an instruction that is a no-op against a branch already at `origin/main`. The section that must be measured hardest is the one the run wrote from its own memory of its own actions.
**Suggested improvement:** In `unattended-run-protocol`, make the "nothing that reaches a member" claim a **measured** line, never an asserted one. Before writing it, run `git reflog show origin/main --date=iso | head`, `git log --oneline origin/main..HEAD`, and read the site's current deploy (`commit_ref`, `published_at`, `context`) from the host API; paste those three outputs into the report. Where the branch is level with `origin/main`, the report says so and drops "push" from the next-step list.
**Principle:** A session cannot audit itself from memory. Every claim about what a run *did* to the outside world — pushed, deployed, sent, spent — is read back from the artefact that would hold the evidence, and the negative claim ("nothing was pushed") needs that read more than the positive one, because nothing contradicts it inside the session.

**Resolved 2026-08-28 (ACTIONED):** absorbed 28 Aug into `unattended-run-protocol` as rule 8 — every pushed/deployed/sent/spent sentence sits above the pasted command output that proves it, the negative claim most of all — with the three reads in `references/cases.md` §1.

### Observation 203: the environment that proves the site is too FAST to show a loading state
**Status:** ACTIONED
**Date:** 2026-08-27
**Session context:** Building `gates/skeleton.mjs`, the first check that measures a loading placeholder against the page it stands in for.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** browser gates / the folded preview
**Issue:** The recorded lesson is that the folded preview is GENEROUS — it inlines every `modules/*.json`, so a cross-module feature passes every gate and ships empty. The loading state is the same trap pointing the other way. `routeNeeds()` returns an empty list when the data is already in hand, so `skelArm()` is never reached and the placeholder NEVER PAINTS on the preview. A skeleton gate written the way every other browser gate here is written would have walked 42 addresses, found nothing, and been green and empty.
**Suggested improvement:** Record the working technique in `badger-intranet-framework`: intercept the assignment of `window.__INLINE_DATA__` with `Object.defineProperty` in a Playwright init script (it runs before the preview's own inline script), strip the module files into a stash on the way in, and shim `window.fetch` to hold the matching requests open. Release in TWO steps: first only the requests already outstanding — those are exactly what `routeNeeds()` asked for — which gives the page's height AT HAND-OFF with its own reserved regions still reserved; then everything else, which gives the settled height. A single release conflates the two and reports every shape as short by the height of an embed nobody was waiting on.
**Principle:** An environment is not simply generous or strict — it is generous about some properties and impossible for others. Before writing a gate, ask which direction the rig errs in FOR THIS PROPERTY. A state that only exists while something is missing cannot be measured in a rig where nothing is ever missing.

**Resolved 2026-08-28 (ACTIONED):** absorbed 28 Aug into `badger-intranet-framework` — Verifying: "an environment is generous about some properties and impossible for others; say which way the rig errs for THIS property"; the hold-and-two-step-release recipe in `references/recipes.md`; the 106-finding measurement in `references/cases.md` §7.

### Observation 204: a calibration read the gate's own verdict lines as findings and marked a working case MISSED
**Status:** ACTIONED
**Date:** 2026-08-27
**Session context:** `gates/cal_skeleton.mjs` reported 6/7 with all six breaks working. The SK2 case printed `P2 [SK2] SKEL_SHAPE key "ledger"` in its own `got:` line and was still recorded as MISSED.
**Skill:** audit-rig
**Type:** internal
**Phase-Area:** calibration convention
**Issue:** The convention here splits a gate's stdout on a lookahead for `P0/P1/P2` and keeps the blocks containing `[<id>]`. Every gate in this package prints its findings and THEN its verdict lines, and the verdict lines carry the same assertion ids in square brackets. The tail has no severity prefix, so it never starts a new block; it glues onto the LAST finding block. The clean control run therefore appeared to already report SK2, the "did this case add a finding" test was false, and the case fell through to MISSED while the gate was catching the break perfectly. The same shape is live in `cal_route_manifest.mjs` and every calibration copied from it.
**Suggested improvement:** In `audit-rig`, make the block splitter cut the verdict tail first — slice the output at the first line starting with a bracketed capital — and state the reason beside it. Add to the calibration checklist: A MISSED WHOSE OWN `got:` LINE CONTAINS THE EXPECTED FINDING IS A DEFECT IN THE CALIBRATION, NOT IN THE GATE.
**Principle:** A test harness that parses its subject's output shares that output's format, and the format has a tail. A parser that over-reads does not fail — it agrees with itself in the wrong direction, and the wrong direction here is "the clean tree already says this", which is the one verdict that silently disables a case.

**Resolved 2026-08-28 (ACTIONED):** absorbed 28 Aug into `audit-rig` — a calibration that parses its subject's stdout cuts the verdict tail off first; a MISSED whose own `got:` line contains the expected finding is a defect in the calibration, not the gate. Case in `references/cases.md` §22.

### Observation 205: two Playwright traps that both present as "the page drew nothing"
**Status:** ACTIONED
**Date:** 2026-08-27
**Session context:** Two separate wrong measurements while building the skeleton gate, an hour apart, with the same symptom.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** browser gates
**Issue:** (1) `page.goto(FILE + '#/x')` after `page.goto(FILE)` is a SAME-DOCUMENT navigation. No reload happens, so no `addInitScript` runs, and a gate that installs its instrumentation that way measures an uninstrumented page. `page.goto('about:blank')` in between is what makes a load genuinely cold. (2) `addInitScript` is PERMANENT for the page it is added to. A gate that measured a held load and then a free load on one page reported every address after the first as drawing NOTHING, because the hold installed for the first was still holding.
**Suggested improvement:** Record both in `badger-intranet-framework` under browser gates, with the fix for each: `about:blank` between hash navigations; and either two pages in one context (they share the sign-in through localStorage) or — better — one load with a release in the middle, which is also the only way to see the height at hand-off.
**Principle:** Both defects produce a measurement that is internally consistent and wrong, and neither raises an error. When a browser gate reports an implausible NOTHING, suspect the instrumentation before the site: a page that never ran your script and a page still holding your hold look identical from the outside.

**Resolved 2026-08-28 (ACTIONED):** absorbed 28 Aug into `badger-intranet-framework` — Verifying: "when a browser gate reports an implausible NOTHING, suspect the instrumentation before the site" with both traps and both fixes; case in `references/cases.md` §7.

### Observation 206: a Mock handler that calls its resolver without returning it, unreachable in the only rig that exercises it
**Status:** ACTIONED
**Date:** 2026-08-27
**Session context:** Four gated module pages settled on "Unable to Load Page" under the skeleton gate's hold, with all four of their files requested and answered.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** the Mock half
**Issue:** In `repo/assets/js/app.js`, the Mock's `moduleContent` branch ends by returning `loadJSON(...).then(cb, cb2)` where each callback CALLS `done({ok:true, id:mcId, content:...})` and neither RETURNS it. `done()` returns a resolved promise of the response object, so the Mock resolves to `undefined`, `ensureData()` reads that as a failure and the page gives up. The server half returns the pair correctly. It has never been seen because the only environment that runs the Mock is the folded preview, and there `ensureData()` finds the file in `__INLINE_DATA__` and returns two lines ABOVE the gated branch — the path is only reachable when the file is absent, which is a state the preview never has.
**Suggested improvement:** Add to `badger-intranet-framework`'s Mock/server parity notes: grep the Mock for `.then(function` callbacks that call `done(` without `return` — the dispatcher's contract is that every branch resolves to the response object, and a callback is a branch. And record the general shape: a divergence on a path the proving rig short-circuits past is invisible to iron rule 2's green check, because the check never enters the branch.
**Principle:** "Both halves implement the same shapes" is checked where the halves are both exercised. A branch reachable only in a state the rig cannot produce is outside every parity check that exists, however thorough — so the parity question is not only "do the two agree" but "which branches has anything ever entered".

**Resolved 2026-08-28 (ACTIONED):** absorbed 28 Aug into `badger-intranet-framework` iron rule 2 — "parity is proved only on branches the rig enters"; grep the Mock for `.then(function` callbacks that call `done(` without `return`. Case in `references/cases.md` §5. The `moduleContent` repair itself is still owed in the repo (Batch 0 of `_skel/SKELETON-RUN.md`).

### Observation 207: the copy skill's round-trip reference described an exporter that no longer exists
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** Pulling the phishing training text into a sheet for Nicholas to redesign from
**Skill:** bss-intranet-copy
**Type:** internal
**Phase-Area:** references/round-trip.md · "The schema" and the two commands at the top
**Issue:** The reference says the exporter writes 14 numbered CSVs with eight columns into a folder. `tools/export_copy_review.py --help` on 28 Aug says `--out` is one file, and it writes one CSV of 8,942 rows with ten columns (`Key · Tab · Where · Kind · Wrote it · Current text · Changed this session · New text · Keep / Change / Cut · Your rewrite`). Running the documented command crashed with IsADirectoryError. The "nine-column variant" the reference calls an earlier batch is closer to what the tool writes today than the "current" eight-column schema is.
**Suggested improvement:** Replace the two commands and the schema section with the tool's own docstring (it carries the plain run and the `--diff-pre` join), and add one line: "the tool is the authority on its columns; run `--help` before quoting them." Same rot rule the framework skill already holds — a document's numbers rot fastest.
**Principle:** A skill reference that restates a tool's interface is a second copy of that interface and rots the moment the tool moves. Point at the tool's own help and keep only what the tool cannot say (why, protections, output convention).
**Resolved 2026-09-06 (ACTIONED):** `bss-intranet-copy` — the two command lines in SKILL.md and the top of `references/round-trip.md` now point at each tool's `--help` and docstring ("the tools are the authority on their columns; run `--help` before quoting them"); the restated eight-column schema is gone and replaced by a column-agnostic decision convention, with a stop if the exporter's and importer's columns disagree on the day.

### Observation 208: a copy rewrite renamed headings and left every cross-reference to them standing
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** Same phishing sheet session; found while checking which fields the site renders
**Skill:** bss-intranet-copy
**Type:** internal
**Phase-Area:** references/round-trip.md · "Validation, every run" (semantic gates) and the importer's refusals
**Issue:** The 10 Aug review rewrote the phishing section titles ("The quiet one" → "The Conversation Starter", "Where to send it" → "Report Suspicious Messages", and so on) and the module titles ("Two Messages We Actually Got" → "Two Messages We Received"). Twelve of the fifteen source notes under the exercise feedback ("This module · The quiet one") and all six "Related and policies" links on the module pages still carry the old names. Every one is a rendered string a member reads, and every one passed the copy gates, because each row was validated on its own. Measured with a script that compares each `src` note and each `related` label against the current titles.
**Suggested improvement:** Add a cross-reference gate to the import validation: for every row whose text changed and whose Kind is a title or heading, grep the SAME module file for the old text and list every hit that was not also changed. Report the count even when it is zero.
**Principle:** A heading is referenced by other strings; rewriting it row-by-row severs those references silently. Any validator that checks rows one at a time cannot see a relation between two rows — the relation needs its own check.
**Resolved 2026-09-06 (ACTIONED):** `bss-intranet-copy/references/round-trip.md` — a Cross-references paragraph in "Validation, every run": for every changed title or heading row, grep the same module file for the old text and list every hit not also changed, reporting the count even when zero; the phishing rename case is the evidence.

### Observation 209: the device shell has network today, and the framework skill says it has none
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** Same phishing sheet session; checking the live overrides before trusting the shipped file
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** "Where the work lives, and how to actually run it" · the bullet "The bridge has no network"
**Issue:** From `device_bash` on 28 Aug, `fetch("https://home.badgersupports.org/")` returned 200 and a `pg` client connected to the production Neon database using the URL in `.db.env` at the package root (written 27 Aug by an earlier session). The skill's bullet says the bridge has no network, so a missing dependency cannot be installed and backend suites fail for the wrong reason. Whether npm registry egress is open was not tested — only these two hosts were.
**Suggested improvement:** Reword the bullet to what is measured: "network from the device shell follows the session's egress allowlist — test the host you need with one fetch before planning around its absence; on 28 Aug the site and the database were reachable." And record the kv check as a recipe in `references/recipes.md`: `. ./.db.env` then a `pg` one-liner reading `SELECT key FROM kv` and the `overrides` value's `text` keys — the check the project memory says to run before explaining any live screen, which had no written command until now.
**Principle:** "A tool's availability is state, not knowledge" applies to the skill's own claims about the environment: a capability bullet is a measurement with a date, and one fetch re-measures it.

**Resolved 2026-08-28 (ACTIONED):** absorbed 28 Aug into `badger-intranet-framework` (delivered the same day in `_skills-20260828/`) — the bullet now reads "network from the device shell follows the session's egress allowlist — test the host you need with one fetch", dated 28 Aug; the kv-key check is a recipe in `references/recipes.md`, with the query shape marked unverified and the env-file name and reachable host marked measured.

### Observation 210: the standing instruction outranks the description — six retired skills loaded for two days because the preferences still named two of them
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** Library review. Measured the installed set first: 72 skills, 40,106 always-on description characters, and the six skills the 26 Aug consolidation retired (`site-audit-harness`, `skill-router`, `task-observer`, `rules-distill`, `skill-library-consolidator`, `skill-creator`) all still loading — this session loaded `skill-router` and `task-observer` on his preference lines before anything else ran.
**Skill:** skill-loop
**Type:** internal
**Phase-Area:** prune / delivery
**Issue:** Two separate causes. (1) The account preferences say "invoke the skill-router skill first" and "invoke the task-observer skill", so those two fire on every session by instruction, and `skill-loop`'s Route phase — the one with the usage record and the standing routes — never ran; the 27 Aug session logged entry 201 against `skill-router`, and the usage file was never created. (2) The 26 Aug update script moved retired folders out of `~/.claude/skills/` on his Mac, but sessions load the account-synced set (`manifest.json` with `skillId`s and `source: custom | anthropic | anthropic-example`); the retired six kept their 11–19 Aug `updatedAt` on the account. Whether he ran the script cannot be seen from here; the outcome can. `skill-creator` came back on 28 Aug 01:18 as an Anthropic example with ten others, outside any folder's reach.
**Suggested improvement:** Done 28 Aug — `route.md`'s structural-trigger section gives the exact preference line naming `skill-loop` and says to check the instruction NAMES the current skill; the update script prints the account URL and the retired names as its last step; the README makes the account deletion the step that was missing.
**Principle:** A replacement is not finished when the successor is installed; it is finished when every always-on instruction that named the predecessor names the successor, and when the retirement has been verified where sessions actually load from. An instruction line is a stronger router than any description.

**Resolved 2026-08-28 (ACTIONED):** as above; delivered in `_skills-20260828/`.

### Observation 211: a skill carried five references to files deleted two weeks earlier, through a consolidation that absorbed 189 observations and re-verified none of its own paths
**Status:** ACTIONED
**Date:** 2026-08-28
**Skill:** skill-loop
**Type:** open-source
**Phase-Area:** prune / distil
**Issue:** `badger-intranet-framework` said `RUN.md` outranks it, that briefs are generated by `tools/sdd_brief.py` and checked by `tools/sdd_check.py` under `ops/sdd/`, that the ledger is `ops/sdd/ledger.md`, that the long suite includes `spacing` and `states`, and that `verify_v8` dies at check 37. Checked against the tree on 28 Aug: none of those files exist (memory had recorded the deletions on 24 and 25 Aug). Its `references/layout.md` inventoried `RUN.md`, `DEFECTS.md`, `BUILD-STATE.md` and `TRANSFER.md` — also gone — while the real map is `README.md`'s six-document table. The 26 Aug consolidation read the skill for principles and never grepped its paths against the repo. `QUEUE.md`'s own header still cites `RUN.md` too, so the repo is not clean either. Entry 207, written the same morning by another session about `bss-intranet-copy`'s exporter reference, is the same principle on a different skill.
**Suggested improvement:** Done 28 Aug for the framework skill (dated corrections, inventory re-measured). For the loop: Prune gains a check — every path, command and gate name a skill states is grepped against the tree it describes, and a miss is corrected with a date in the same session. It is the same rule the framework holds for handoffs ("an absence is a claim; name the file that would contain X"), applied to the skills themselves.
**Principle:** A skill's file names and commands are claims about a tree and rot exactly like a handoff's anchors. A review that closes observations without grepping the paths the skill already states leaves the skill confidently wrong about its own tools.

**Resolved 2026-08-28 (ACTIONED):** framework corrected and its inventory re-measured; the path check added to `skill-loop/references/prune.md`.

### Observation 212: two brand colours fail the brand guide's own contrast floor on the brand cream
**Status:** ACTIONED
**Date:** 2026-08-28
**Skill:** web-design-system
**Type:** internal
**Phase-Area:** profile facts
**Issue:** Computed from the live guide's values (WCAG relative luminance): khaki `#A99A6F` on cream `#F2EBE1` is 2.35:1 (2.79:1 on white) — unusable for text at any size, which is why the web tools carry a darker `#8f7f52` (3.33:1, labels only); link blue `#0479A8` on cream is 4.12:1, under the guide's own 4.5:1 floor for body-size links, and 4.88:1 on white. The `badgersupports` profile had recorded one khaki with no note and named AA as a floor without the pair that fails it.
**Suggested improvement:** Written into the profile 28 Aug: two khakis with their uses, and the link-on-cream failure with both numbers, to be resolved on the surface where it is met and recorded. Not a design decision — his to make.
**Principle:** A brand guide's palette and its accessibility floor are two claims; check them against each other before the profile repeats both as if consistent.

**Resolved 2026-08-28 (ACTIONED):** in `web-design-system/profiles/badgersupports.md`.

### Observation 213: a quiz field is a list on one track and a string on another, and the renderer accepts both
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** Pulling the compliance training into a read-only sheet after the phishing one. (First append attempt numbered this 210 and was refused by the pre-check: another session had written 210–212 at 02:47 while this one worked — the collision guard did its job.)
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** references/data-shapes.md · the module/quiz schema
**Issue:** `quiz[].whyWrong` is a per-option LIST on the phishing track and a single STRING on all 31 compliance questions (and on the two director-saved `quizov` quizzes). `quizHTML()` in app.js handles both (`if (!Array.isArray(q.whyWrong))`), so nothing in the build ever noticed. A walker written against the phishing shape indexed the string character by character and produced rows reading "I", "n", "c", "o" — caught only by looking at the output. The same tool also found that the two `quizov` quizzes saved 21 Aug carry the correct answer as option A on all nine questions, where the file spreads them (D A D C / C B B C B) — a member can pass both by always picking A.
**Suggested improvement:** Record in `references/data-shapes.md` that `whyWrong` is `string | string[]` and which renderer branch each takes; and add to the quiz-editor repair already queued (announcement-images memory, "the queued quiz-check repair") the observation that a saved quiz comes back with the right answer first — either the editor writes options in answer-first order, or a director did, and the sheet cannot tell which.
**Principle:** A schema the renderer tolerates in two shapes is two schemas. Any tool that walks data must be run against every file that holds it, and its output read by eye once, before its counts are trusted.
**Resolution (same session, 28 Aug):** the all-A order was NOT the editor. The file itself carried every answer as A until commit `217cd01` (21 Aug 11:29 CDT, "a quiz that stops answering A"); the two quizzes had been saved on the live site an hour earlier (edit log rows 492–568, during the directors’ training session), and a saved quiz replaces the file’s. The shipped-file-vs-live-override rule, one more time. On Nicholas’s ruling the two saved copies were removed from `kv.quizov` (backup `docs/history/20260828/quizov-before-removal-20260828.json`, edit-log row 1603). The `whyWrong` shape note above is still owed to `references/data-shapes.md`.
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — `references/data-shapes.md` now records `quiz[].whyWrong` as `string | string[]` with the `quizHTML()` branch each shape takes; one body line under "What a green result does and does not mean" ("A schema the renderer tolerates in two shapes is two schemas"); the case is in `references/cases.md` §5. The all-A quiz half was already resolved on 28 Aug and needed no skill change.

### Observation 214: a whole-list override hides every shipped row added after it, and no gate can see it
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** Auditing the live database against the repo to move word and link edits into git.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** references/data-shapes.md · the kv override model
**Issue:** `DATA.linkRegistry = ch.linkRegistry` and `DATA.contacts.contacts = SRV_CONTACTS` replace the shipped list wholesale whenever a database copy exists. The five SPILL link entries and the three SPILL contact rows shipped 24 Aug at `861b3a4` have therefore never appeared on the live site: the Link Addresses pane was saved 24 Aug 13:03 (before the SPILL commit) and the contacts list on 19 Aug. The 21 Aug edit that typed the injury supervisor's name into a compliance paragraph was a symptom of the same thing — the `{c12}` token could not resolve because c12 was not in the live list. Nothing in the gates can see it: the preview has no database copy, so the shipped list always shows. Same family as the `kvGet(key, DEFAULT)` trap (memory 08-24) and the taxonomy trap (08-25).
**Suggested improvement:** Add to the framework's override model: a kv row that REPLACES a shipped list (contacts_list, linkRegistry, event_types, quizov) is diffed by id against the file in any session that changes the file, and the diff is reported before the commit. Cheapest mechanism: a read-only script that pulls the four rows over the Neon HTTPS endpoint and prints ids-only-in-file / ids-only-in-database.
**Principle:** A wholesale override is a fork of the file that nobody merges. Every later edit to the file is invisible on the live site until somebody diffs the two by hand.
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — iron rule 3 gained "A kv row that REPLACES a shipped list is a fork of the file that nobody merges" with the by-id diff before any commit that edits `linkRegistry`/`contacts_list`; case in `references/cases.md` §5, pointing at the existing kv-key read in `references/recipes.md` rather than a new script.

### Observation 215: the live database is reachable from the session container over HTTPS, and memory said it was not
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** Same audit. `psql` to port 5432 timed out; the Neon `/sql` endpoint on 443 answered from both the container and the laptop VM.
**Skill:** netlify-backend-local-first
**Type:** internal
**Phase-Area:** reaching production read-only
**Issue:** Memory (`intranet-photo-standard`, 08-24) recorded "NO database credential in the session container" and sessions since have worked from exports. With the connection string in an environment variable, a 20-line node script that POSTs `{query, params}` to `https://<host>/sql` with the `Neon-Connection-String` header reads and writes the live database from the container; parameter casts (`$2::jsonb`) work. Read-only use (SELECT) needs no approval; anything else is his to run, and this session wrote a scratch row and deleted it in the same command to rehearse the shapes.
**Suggested improvement:** Put the recipe in the skill (the header set, the one-statement-per-request limit, "keep the string in PGURL, never in a file"), and correct the memory line. State the rule that goes with it: reads from here, writes by his hand, and every write script carries a deploy guard and a staleness guard.
**Principle:** "Unreachable" is a claim about one port. Before working from an export, try the other protocol the service offers.
**Resolved 2026-09-06 (ACTIONED):** `netlify-backend-local-first` — new section "Reaching production read-only from a container": the Neon HTTPS `/sql` endpoint with the `Neon-Connection-String` header, one statement per request, string in an env var never a file, reads from here and writes by the owner's hand with a deploy guard and a staleness guard. The memory line it names is not in this project's memory folder, so nothing there to correct.

### Observation 216: one sanitiser loop over three buckets destroyed the only bucket whose values are objects
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** Same audit; the three live style rows are the string "[object Object]".
**Skill:** unrouted
**Type:** open-source
**Phase-Area:** review of a shared sanitiser
**Issue:** `adminSaveOverrides` runs `String(raw)` over links, icons and styles in one loop (content.mjs, the per-key merge of 7 Aug). Links and icons are strings; styles are objects (`{"width":"100%","height":"auto"}`), so every style save since the merge landed stored the eight-character string instead, and the widths and colours directors set are gone. The edit log holds the last real values. No gate exercised a style save.
**Suggested improvement:** When a review meets a loop that treats several buckets alike, list each bucket's value type and test the one that differs. For this repo: queue the one-line fix and a calibration that saves an object-valued style and reads it back.
**Principle:** A shared sanitiser is only as safe as its least string-like input. Test the bucket that is not a string.
**Resolved 2026-09-06 (ACTIONED):** routed to badger-intranet-framework (was unrouted) — iron rule 2 gained "A shared sanitiser is only as safe as its least string-like input: list each bucket's value type and test the one that differs"; the code fix already landed in `netlify/actions/content.mjs` (`isStyleMap`, DBGIT-2), so the case in `references/cases.md` §5 records it as fixed.

### Observation 217: a scoping hand-over pointed rules at destinations that did not exist
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** Rewriting the Badger Supports project instructions from his "Operating Charter" draft and its "Scoped-Guidance Handoff".
**Skill:** project-instructions-writer
**Type:** open-source
**Phase-Area:** layer separation
**Issue:** The hand-over moved detailed governance rules (motions, votes, minutes, decision records, approval paths) to "the governance workflow" and the Badger RED / Cortico separation rules to "organizational reference". Grepping every installed skill and the memory index: no skill or memory file held either. Replacing the old instruction text with the charter would have deleted those rules. He answered the question about it by pasting the full old text, which became the source for `badger-governance-rules.md` and two new sections of `badger-supports-org.md`; the notification and pasteable-line rules went to `badger-intranet-framework`, the question-craft rules to `skill-loop/references/route.md`, the generated-files rule to `tracker-refresh-notes.md`.
**Suggested improvement:** Done — Step 2 of the skill now says a moved rule needs a destination that exists before the old text is replaced, and the pre-delivery check requires every pointer to name a file or skill that exists today.
**Principle:** Scoping is a move, not a delete. A pointer to a workflow that does not yet exist is a deletion with a hopeful name.

**Resolved 2026-08-28 (ACTIONED):** in `project-instructions-writer`, delivered in `_skills-20260828/`.

### Observation 218: the intranet profile inside master-prompt-writer describes a package that no longer exists
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** Writing the overnight read-only audit master prompt for the intranet (`docs/audit/2026-08-28/`). The skill's "Badger Supports Intranet" profile names `RUN.md` as the governing document (30 July), tier 1 as five gates, and `verify_v8`/`ux3`/`roundtrip` as tier 2 with timings. The package has had no `RUN.md` since 14–18 August; `README.md` + `CLAUDE.md` are the bootstrap (`tools/docs_budget.py` enforces the closed set), tier 1 is eight gates plus fourteen suites under `npm run check`, tier 2 is `node ops/audit.mjs` over `gates/registry.mjs`, and `verify_v8` was deleted on 18 August.
**Skill:** master-prompt-writer
**Type:** internal
**Phase-Area:** project profiles
**Issue:** Every fact in the profile was true when written and every one steered the first draft wrong until the folder was opened. `badger-intranet-framework` carries the same rot in its "Verifying" and "Where the work lives" sections (`RUN.md` outranks it; `verify_v8` 582 s; `BUILD-STATE.md`). Same class as observation 211.
**Suggested improvement:** Replace the profile's restated facts with three pointers — read `README.md`'s table, run `npm run check`, run `node ops/audit.mjs --list` — plus the two things only the skill knows (the reply-format rules and the push-is-his rule). Do the same to `badger-intranet-framework`'s Verifying section.
**Principle:** A project profile inside a skill rots faster than the project's own bootstrap file. A profile should say where the bootstrap is and what to run, never restate what it says.
**Resolved 2026-09-06 (ACTIONED):** `master-prompt-writer` — the Badger Supports Intranet profile no longer restates package facts: it points at `README.md`'s table, `npm run check` and `node ops/audit.mjs --list`, names `RUN.md`, `BUILD-STATE.md` and `TRANSFER.md` as gone (checked 6 Sep 2026), and keeps only the reply-format rules and push-is-his. The framework's own Verifying section had already been corrected on 3 Sep.

### Observation 219: for an unattended Claude Code run, the launch line is the read-only contract, and a probe proves it
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** Same prompt. The read-only requirement was first written as prose ("do not edit files"). Reading the Claude Code permission docs turned it into a mechanism: an isolated copy of the package, `claude -p --permission-mode dontAsk` (every `ask` rule becomes a denial, nothing stalls), an explicit `--allowedTools` list, `--disallowedTools` for the writers, push URLs set to `DISABLED` in the copy, and a short probe session that must write into the audit folder and must fail to write into `repo/` before the long run starts (`docs/audit/2026-08-28/start.sh`).
**Skill:** unattended-run-protocol
**Type:** open-source
**Phase-Area:** the pause set / delivering as you go
**Issue:** The protocol has rules for decisions and delivery but nothing on how an unattended run is *contained*. "Stop for destructive actions" assumes a person could have stopped it; a headless run needs the boundary enforced by the runtime.
**Suggested improvement:** Add a section "Contain before you delegate": run in a disposable copy; deny by name what must never happen; allow by prefix what the job needs; turn every ask into a deny; calibrate the allowlist with a probe that must both succeed and fail; and have the launch script, not the model, record the tree's state before and after.
**Principle:** A rule the run must obey is written as a launch flag and proved with a probe, never as a sentence the model is asked to remember.
**Resolved 2026-09-06 (ACTIONED):** `unattended-run-protocol` — new rule 9 "Contain before you delegate": disposable copy, deny by name, allow by prefix, every ask a deny, the probe that must both succeed and fail, and the launch script recording the tree's state; pre-flight extended. Case in `references/cases.md` §2.

### Observation 220: an allowlist protects tools, a copy protects the tree, and conduct protects the rest — say which in the same sentence
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** The first draft of the audit prompt claimed the permission allowlist "can write only inside docs/audit/". A fresh-context adversarial verifier showed `Bash(node:*)` and `Bash(python3:*)` — both needed to run the rig — allow any file write and any network POST, that `remote set-url --push DISABLED` blocks only named remotes, and that a deny on `node ops/make_admin.mjs` is a string prefix that `node ./ops/make_admin.mjs` walks past. 30 of 309 checked claims were wrong; a second pass over the corrections found 8 more.
**Skill:** master-prompt-writer
**Type:** open-source
**Phase-Area:** honest limits of mechanisms
**Issue:** The skill's "honest limits" rule is written for the product's mechanisms (a password gate, a client check). It applies just as hard to the mechanisms the prompt itself ships, and the first draft overclaimed exactly the way a client-side gate does.
**Suggested improvement:** Under "Honest limits of mechanisms", add: any containment the prompt's own launch line provides is described with its limit in the same sentence, and the adversarial pass is briefed to attack the containment claims first, before the code claims.
**Principle:** State the limit of a mechanism in the sentence that introduces it; a guarantee described without its edge reads as total and will be relied on as total.
**Resolved 2026-09-06 (ACTIONED):** `master-prompt-writer` — under "Honest limits of mechanisms": the prompt's own containment is described with its limit in the same sentence, and the adversarial pass attacks the containment claims before the code claims; the 30-of-309 case is the hook.

### Observation 221: Finder duplicates named "* 2" are unreadable through the bridge, and a tar that dies on them ships nothing
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** Tarring the package on the laptop through `device_bash` failed with "Resource deadlock avoided" on 23 files named like `01-head 2.html`; `cmp` failed the same way, so they cannot even be compared with their originals. The tar had to be rerun with `--exclude '* 2.*'`; six directories named `… 2` also exist and need `--exclude '* 2'`. Separately, GNU tar's `--exclude 'docs/sources/**/*.xlsx'` did not match a spreadsheet directly under `docs/sources/`, and a 19.6 MB tarball had to be split into 8 MB parts to cross the bridge.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** the device bridge
**Issue:** The bridge section lists deletes and `/tmp` but not the Finder-duplicate trap or the exclude-pattern trap; both cost a retry each. (Observation 209 already corrects the "no network" claim.)
**Suggested improvement:** Add to the bridge bullets: exclude `'* 2'` and `'* 2.*'` before any tar or diff; write excludes as basenames (`'*.xlsx'`) rather than `**` paths; split anything over 16 MB.
**Principle:** Before copying a Mac folder through the bridge, expect Finder duplicates to be unreadable and exclude them by name; an archive that dies on one file produces nothing.
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — the rewritten bridge paragraph under "Where the work lives" now says to exclude `'* 2'` and `'* 2.*'` before any tar or diff, write excludes as basenames, and split over 16 MB (the split half was already held); case in `references/cases.md` §3. Its tar-and-split step is superseded for previews by entries 238/251, which the same paragraph records.

### Observation 222: CLAUDE.md's "no time estimates" and the account preference for concrete estimates collided on one document
**Status:** FOLDED
**Date:** 2026-08-28
**Session context:** The intranet's `CLAUDE.md` (20 Aug) says "No time estimates of any kind" for anything reported to Nicholas; his account preference and `master-prompt-writer` (3 Aug, "mandatory, no exceptions") require concrete two-branch estimates in every master prompt. The audit prompt is a repository document read by a session that obeys `CLAUDE.md`. Resolved by keeping every figure out of the document (it says what each step depends on) and putting the estimate in the chat reply, and by putting the fork to him.
**Skill:** unrouted
**Type:** internal
**Phase-Area:** conflicting standing instructions
**Issue:** Two standing instructions from the same person, both current, contradict each other for one artefact, and neither skill says which wins.
**Suggested improvement:** Record his ruling in `master-prompt-writer` (either "estimates go in the delivery message, never in a document a `CLAUDE.md` session reads" or "the 3 Aug rule wins and `CLAUDE.md` gets an exception for master prompts").
**Ruling, 28 Aug 2026 (Nicholas):** CLAUDE.md wins inside the repository — a document a CLAUDE.md session reads carries no time figures; concrete estimates go in the chat reply to him. Record in `master-prompt-writer` at the next review.
**Principle:** When an account-level preference and a project's `CLAUDE.md` disagree about one document, the document follows the file its reader obeys, the reply follows the person, and the conflict is asked once and recorded where both rules live.
**Resolved 2026-09-06 (FOLDED):** the conflict it records no longer exists — `master-prompt-writer` line 31 now reads "NO TIME ESTIMATES, of any kind, anywhere in the prompt. Reversed 14 August 2026 and re-confirmed 28 August 2026; it is now Nicholas's account preference" and `CLAUDE.md` says "No time estimates of any kind", so the 28 Aug "estimates go in the chat reply" half of the ruling is superseded by the later account-wide rule (later beats earlier); the general principle is held by the same skill's "A rule the owner has reversed is the same defect as a stale path … check it against his current preferences". No separate action owed.

### Observation 223: the tool a prompt names for reading a site must be tried once against that site before the prompt ships
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** Combining the overnight audit launcher with the database-to-git round. The audit prompt named `WebFetch` on `home.badgersupports.org` as one of its two live-read methods and the allowlist carried the matching rule. One fetch from the session container was refused: the site's `robots.txt` reads `Disallow: /` (also `x-robots-tag: noindex, nofollow, noarchive` in its headers) and WebFetch obeys it. The rule was dead on the day it was written; a `curl -s` GET of the site was allowed in its place and the prompt corrected.
**Skill:** master-prompt-writer
**Type:** internal
**Phase-Area:** grounding, recon, and verification
**Issue:** The skill's "verify the context section against the world" rule covers facts about code and data; a prompt's claim that a TOOL will work against a host is the same class of claim and was not covered.
**Suggested improvement:** Under "Prompts for a runtime that is not the one writing them": every tool-against-host pairing the prompt relies on is exercised once, from the runtime that will run it where possible, before the prompt ships; the result and its date go in the prompt.
**Principle:** A prompt's statement that a tool reaches a host is a measurement, not a description — take it once, date it, and write the fallback beside it.
**Resolved 2026-09-06 (ACTIONED):** `master-prompt-writer` — under "Prompts for a runtime that is not the one writing them": every tool-against-host pairing is exercised once before the prompt ships, dated, with the fallback beside it; the `WebFetch`-versus-`robots.txt` case is the hook.

### Observation 224: a `>` redirect is a file write to the permission system, so a "read-only" repair that redirects into the tree is refused
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** Same combination. The audit prompt told the session to put back a source file a calibration broke with `git show HEAD:<path> > <path>`, "both allowed". The current Claude Code permission docs say the target of `>`, `>>` and `2>` is checked against the Edit allow and deny rules; `repo/` is denied, so that repair would have been refused mid-run and every later phase would have run on a broken source. `git restore --source=HEAD --worktree -- <path>` was allowed instead and the prompt and the probe changed (the probe now proves a `>` redirect into the audit folder works, because P0's dev-server log depends on one).
**Skill:** unattended-run-protocol
**Type:** open-source
**Phase-Area:** containment (the section observation 219 asks for)
**Issue:** An allowlist reasoned about by command name misses the two writes that are not commands: redirect targets and the tools a subagent inherits. Both were untested by the first probe.
**Suggested improvement:** In the containment section: list the writes that are not commands — redirects, `tee`, subagents — and have the probe exercise each one, expecting one success (into the report folder) and one refusal (into the tree).
**Principle:** A containment probe tests every write path the runtime recognises, not every command the author remembered.
**Resolved 2026-09-06 (ACTIONED):** `unattended-run-protocol` rule 9 — the probe exercises every write path the runtime recognises: `>`/`>>` redirects (checked against the Edit rules; `git restore --source=HEAD --worktree` is the allowed repair), `tee`, and the tools a subagent inherits. Case in `references/cases.md` §3.

### Observation 225: account skills load into a headless run and a build skill's rules can shadow a read-only audit — deny the Skill tool when the prompt is the only instruction set
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** Same combination. A plain `claude -p` run loads the account's skill descriptions on every turn (the library's own measurement: about 9,000 tokens) and lets any of them fire; `badger-intranet-framework` Rule 0 says a session that ships no visible site improvement failed, and `overnight-fix` commits screen by screen — both the opposite of a read-only audit. `--bare` would have removed them but also removes CLAUDE.md, the Agent tool and WebFetch (docs, 28 Aug), which the audit needs. The fix was `"Skill"` in `--disallowedTools`: the descriptions still cost their tokens, but nothing can fire.
**Skill:** skill-loop
**Type:** internal
**Phase-Area:** route — selection, shadowing
**Issue:** The shadowing risk the loop measures for interactive sessions is larger in a headless one, because nobody sees the wrong skill fire. The library has no rule for runs whose instructions are a single prompt.
**Suggested improvement:** In route.md's standing routes: an unattended `claude -p` run governed by one master prompt denies the `Skill` tool on its launch line unless the prompt names the skills it wants, and the prompt says so in its mechanism section.
**Principle:** When one document is meant to be the whole instruction set, switch the other instruction sources off at the launch line rather than asking the model to ignore them.
**Resolved 2026-09-06 (ACTIONED):** `skill-loop/references/route.md` — a standing-routes row for an unattended `claude -p` run governed by one master prompt: deny the `Skill` tool on the launch line unless the prompt names its skills, and say so in the prompt's mechanism section; the same mechanism is in `unattended-run-protocol` rule 9.

### Observation 226: `--fallback-model` switches on a safeguard refusal as well as on overload, silently — a security run's model is chosen per phase and read back afterwards
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** The overnight audit launched on Fable 5 with `--fallback-model opus`. Fable did the first 19 minutes (environment, baseline, system map, inventory); at the exploit-probe step its safeguards flagged the message (`[cyber]`) and the run switched to Opus for everything after — every probe, the 912-cell permission matrix, reports 03–19, the executive summary, the adversarial pass. `session-stderr.log` held only the exit line; the report never said which model wrote what. Read from the transcript by the launching session (`docs/audit/2026-08-28/LAUNCH-NOTES-20260828.md` §2). The Wave-0 build that followed was ruled onto Opus 5 directly, because a fix batch writes tests carrying the same exploit shapes.
**Skill:** unattended-run-protocol
**Type:** open-source
**Phase-Area:** containment; the morning report
**Issue:** The handoff described the fallback as "switches only on overload" from the flag's documentation; the refusal path was undocumented and unobserved until a transcript was read. A report that cannot name its own model per phase cannot be trusted about provenance.
**Suggested improvement:** In the containment section: choose the model per phase where a phase's content may trip a safeguard; have the launcher read `modelUsage` out of the result JSON and print it beside the exit code; and have the prompt require the morning report to state the model per phase from the transcript, not from the launch line.
**Principle:** A launch line names the model you asked for; the transcript names the model you got — report the second.
**Resolved 2026-09-06 (ACTIONED):** `unattended-run-protocol` rule 9 — choose the model per phase where content may trip a safeguard, have the launcher read `modelUsage` out of the result JSON, and report the model per phase from the transcript, never the launch line. Case in `references/cases.md` §5.

### Observation 227: `Bash(prefix:*)` is the prefix plus a space plus `*`, so a prefix that ends mid-path never matches the path that continues it
**Status:** ACTIONED
**Date:** 2026-08-28
**Session context:** The audit's first launch stopped at its own probe: `mkdir -p docs/audit/2026-08-28/logs`, `tee docs/audit/…` and both `curl` forms were denied while the rules `Bash(mkdir -p docs/audit:*)`, `Bash(tee docs/audit:*)` and `Bash(curl -sI https://home.badgersupports.org:*)` sat in the allowlist. `:*` expands to a trailing ` *` with the space as part of the rule, so `docs/audit` followed by `/` is not a match. Rewritten to end in `/*` (allowed at any position) and the second launch's probe passed. Found and fixed by the launching session (`LAUNCH-NOTES-20260828.md` §1).
**Skill:** unattended-run-protocol
**Type:** open-source
**Phase-Area:** containment — the allowlist
**Issue:** Observation 219 says to prove the allowlist with a probe; it does not say the probe must exercise every rule whose prefix ends inside a path, which is exactly the shape that fails. The wave-0 allowlist was written with `/*` from the start.
**Suggested improvement:** In the containment section: a path prefix in a Bash rule ends in `/*`, never `:*`; the probe runs one command per path rule.
**Principle:** A permission rule is a string match with a documented shape — write the rule in the shape the matcher reads, and prove each one with a command that continues past the prefix.
**Resolved 2026-09-06 (ACTIONED):** `unattended-run-protocol` rule 9 — a path prefix in a `Bash(...)` rule ends in `/*`, never `:*`, and the probe runs one command per path rule. Case in `references/cases.md` §4.

### Observation 228: a step that tells him to press a control is a claim about the renderer — the "adopt the shipped notice" button was hidden, misnamed and would have re-prompted everyone
**Status:** FOLDED
**Date:** 2026-08-28
**Session context:** Two sessions (the database-to-git report, then the reply that packaged Wave 0) told Nicholas to press "adopt the shipped notice" twice, described as re-minting at the same version and re-prompting nobody. He could not find it. Read from the code: the control (`app.js` ~32609, labelled "Publish Shipped Version" / "Publish Version") renders only when `isSuper() && r.canAdopt`, and `canAdopt` is true only when the shipped file's version is strictly higher than the live one (`adminNoticeStatus`, `content.mjs` ~657); `adminAdoptShippedNotice` refuses otherwise, and when it does run it seeds the row as MATERIAL (`seedBuiltIn`, `notice.mjs` ~354) — everyone agrees again. Measured over the database's HTTPS endpoint: the SPILL AI policy file equals the live minted 1.0 in every leaf; the privacy notice differs from the live 2.0 in three cosmetic leaves (the title's case, the terms heading's case — both title-cased by `tcHead()` at render anyway — and the one-line note under the title). Nothing to press; the step was struck.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** documents rot — an instruction to press a control
**Disposition:** FOLDED into the framework's own line: *"An option's risk description is a claim about a file: open the file before writing 'low risk' or 'nothing about X changes'"* and *"A defect note is a lead once the file has moved — re-verify any note older than the file's last change before acting."* The instance adds nothing the rule does not already say; a step naming a screen control is the same claim in a different sentence.
**Principle:** Before telling him to press something, open the renderer that draws it and the action it calls — a control described from a report may be hidden, differently named, or do the opposite of what the report says.

### Observation 229: a content sweep that verifies by digest equality counts a broken-on-screen value as correct — the Links note proved it
**Status:** ACTIONED
**Date:** 2026-08-30
**Session context:** A screenshot showed the live Links page printing a raw `<a href=...>` tag instead of a link. Traced: `repo/modules/links.json` `note` holds an `<a>` string, rendered by `ed("module:links:note", …)` (app.js ~19719) whose helper (~351) runs `esc()` unless a `raw` flag is passed — it is not. The value entered the file at commit 86aebd0, an earlier db→git sweep that moved a director's `module:links:note` override verbatim; the 28 Aug `kv-cleanup.mjs` then listed it in `same:` (equal to the file) and deleted the override — so a value that never rendered as a link was twice certified correct, because both the move and the cleanup compared digests, never the rendered result. A whole-site sweep then found the same class in two more places: `competencies.json` basic-listening-techniques quiz q0–q2 carry `<strong>not</strong>` (rendered escaped at app.js ~25418, so members read the literal tags), and the `home:reportText` override ends in a literal `&nbsp;`.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** documents rot; the db→git sweep
**Issue:** The framework verifies a moved value by digest and by "same as the file", neither of which can see that the field's renderer escapes what the value assumes will render. `*Html`/`body` fields render raw and are fine; `note`/`q`/`title`/`desc` fields escape, so any markup in them is a visible defect.
**Suggested improvement:** In the db→git recipe and `references/recipes.md`: before moving an override into a file, and before marking one "same", flag any text-field value containing `<` or an HTML entity whose field renders through `ed()`/`esc()` (not a `*Html`/`body` field) — a digest match is not a render match. Add a standing gate that greps module files for markup in escaped fields.
**Principle:** Equality of stored bytes is not equality on screen. A sweep that moves or retires content by digest must render-check the escaped fields, because "same as the file" can mean "equally broken".
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — iron rule 3 gained "Equality of stored bytes is not equality on screen": a db→git sweep that moves or retires by digest render-checks every escaped field; case in `references/cases.md` §5, with the owner's two corrections recorded. No new gate was added — the handoff's over-engineering rule; the render-check is a step in the existing sweep.

### Observation 230: a markup-in-content sweep must trace the data-flow into innerHTML, not grep file contents — my sweep missed a live stored-XSS the owner found
**Status:** ACTIONED
**Date:** 2026-08-30
**Session context:** After the Links-note escaping bug, I swept by grepping `repo/modules/*.json` and the kv text-override bucket for `<`, and reported three cosmetic strings printing raw tags. The owner traced the data-flow instead and found a live stored XSS I had not: `edt(key, text)` (app.js ~365) strips tags ONLY on the override branch — `return (v != null) ? String(v).replace(/<[^>]*>/g,"").trim() : text` — so a STORED value handed to `edt()` as its default reaches `innerHTML` unstripped. Four sinks pass a stored value that way (resource name at app.js 15504/15547, Wellness "what", Featured on three pages, an Executive link label). `adminSaveResources` is tier `admin` and `checkResources` only requires the name be non-empty, so any director can store `Food Pantry<img src=x onerror="alert(document.cookie)">` and it paints into `innerHTML` on Home. Same class as the SEC-007 card-href hole shipped that morning, on a different store, still open. He proved it by running the real render, not reading it. He also corrected two of my claims: `home:reportText`'s `&nbsp;` is a hard-coded default (app.js:14305), not a live override; and the quiz `<strong>not</strong>` is an older unrelated cause (authored 2 Aug), not part of the 27 Aug fold.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** content-scanning; the both-halves escaping discipline
**Issue:** A file-content grep finds AUTHORED markup in escaped fields (cosmetic); it cannot find an INJECTION, where a clean file passes a stored value through a helper whose default branch skips sanitizing and the sink is `innerHTML`. The two need different methods and only the second is a security finding. Extends Obs 229 (digest equality ≠ render equality) with the mechanism: the same bytes render differently by HOME — an override is painted `innerHTML` (editor.js:381), a repo default via `esc()` (app.js:357) — so a db→git fold can both turn a working override into printed tags AND move a stored value onto an unsanitised path.
**Suggested improvement:** In `references/recipes.md` and the content-scanning gate: to find escaping defects, enumerate every `innerHTML`/`ed(…, raw)` sink and every helper (`edt`, `ed`, `edf`) and ask which branch sanitises; flag any sink fed a STORED value (a `kv` override or a file field a director can save) whose path does not `esc()`. A `<`-grep of files is a copy check, never a security check.
**Principle:** To find an escaping hole, follow the value from its store to its sink and name the branch that sanitises; grepping the file for `<` finds the author's tags, never the attacker's.
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — iron rule 3 gained "To find an escaping hole, follow the value from its store to its sink and name the branch that sanitises; a grep of files for `<` finds the author's tags, never the attacker's", together with entry 233; case in `references/cases.md` §5.

### Observation 231: a backgrounded launcher dies with the task group when the Cowork run is stopped — nohup did not protect it, and a killed status is not a lost run
**Status:** ACTIONED
**Date:** 2026-08-31
**Session context:** The SEC1 fix built cleanly, but the launcher (`start-sec1.sh`) was backgrounded from a Cowork session and, when that task was stopped, the whole process group was killed twice ~2h in; `nohup` did not protect it. The third launch was detached into its own session and ran to completion. Nothing was lost — items commit alone and the tree was snapshotted each time — and step 6 (record + copy the report back) was finished by hand. Reported by the owner, who also notes the Cowork session commits into the repo with no visible window and has twice put unreviewed work into a push that looked like a known quantity.
**Skill:** unattended-run-protocol
**Type:** internal
**Phase-Area:** containment; degrade gracefully on lost resources
**Issue:** The protocol says "deliver as you go" and "never deliver to the wrong place silently", but not that the launcher itself can be killed with its parent and that a killed status therefore means "read the report folder", not "the run was lost". And it does not say to verify the outgoing commit set before every push, which is the guard for a background session committing unseen.
**Suggested improvement:** In the containment section: launch the run with `setsid`/its own session, not a bare `nohup`, so stopping the wrapper does not kill the run; treat a killed/again status as "check the report folder and the branch before assuming anything was lost"; and before any push, run `git log --oneline @{u}..HEAD` (or `<base>..HEAD`) to name every commit going out — a background session commits with no window and has pushed unreviewed work twice.
**Principle:** A backgrounded run and the window that started it die together unless you detach it; a stopped wrapper is a reason to read the report folder, never proof the work is gone — and every push names its own commits first.
**Resolved 2026-09-06 (ACTIONED):** `unattended-run-protocol` rule 9 — launch in its own session (`setsid`), a killed status means read the report folder and the branch, and every push names its outgoing commits first (`git log --oneline @{u}..HEAD`). Case in `references/cases.md` §6.

### Observation 232: a reworded commit sha is chased through the RECORDS, never string-substituted into the LOGS
**Status:** ACTIONED
**Date:** 2026-08-31
**Session context:** Rewording the SEC1 commit changed its sha (436d1cf → 60f30c6, identical tree aabbe8f). Chasing the old 7-char sha through the folder, a substitution inside `logs/git-state.txt` corrupted a 40-char full sha into a hash that never existed (the 7-char prefix matched inside the 40-char string). The owner restored the log to the sha it genuinely recorded and appended a footer noting the amend; `REPORT.md` — the current record, not a log — was updated to name the new sha throughout and the now-unneeded `--amend` line was removed from the command block.
**Skill:** master-prompt-writer
**Type:** internal
**Phase-Area:** records vs logs; superseding
**Issue:** A short sha is a substring of the full sha, so a blind find-replace across a folder corrupts any log that recorded the full one. A log states what was true when it ran and must not be retro-edited; a report states what is true now and must be.
**Suggested improvement:** When a commit is reworded: update the reports/handoffs to the new sha, and for logs append a dated footer ("amended to <newsha>, tree unchanged") rather than substituting — and never substitute a 7-char sha without anchoring it, because it lives inside 40-char shas.
**Principle:** Reword forward into the records and append to the logs; a log is a fact about the past and a short sha hides inside a long one.
**Resolved 2026-09-06 (ACTIONED):** `master-prompt-writer` — under "Honest limits of mechanisms": "Reword forward into the records; append to the logs", with the unanchored 7-character sha as the hook.

### Observation 233: fix one helper in a family and check the whole family — edf shares edt's hole, and renderNotFound is inert only by a serialization accident
**Status:** ACTIONED
**Date:** 2026-08-31
**Session context:** SEC1 fixed `edt()` (stored value handed as a default reached innerHTML). Tracing the sibling `edf()` afterwards: it has the same override-branch gap AND injects its `{name}` variables AFTER the strip, never cleaning them, so its safety rests on all 208 call sites escaping the result — the exact assumption edt was violating. The 208 hold today (75 `esc(edf(...))`, four risky concatenations all `esc`-wrapped or via the component library's `textContent`), so not exploitable — but safe by call-site discipline, not by design. And `renderNotFound(page)` paints `location.hash` into innerHTML through `edf` unescaped; it is inert only because the URL serializer percent-encodes brackets in a fragment AND `parts[0]` is the one segment not `decodeURIComponent`'d — two conditions, neither chosen for safety, and the person/admin branches eleven lines up already decode theirs.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** the both-halves escaping discipline; helper families
**Issue:** A fix on one helper (`edt`) leaves its siblings (`ed`, `edf`) with the same shape unexamined, and the SEC1 report's census had missed `edf` until it was traced. A helper that cleans one input path but passes another (a default, or an injected variable) unescaped is safe only by every call site remembering to escape — which is how these holes survive (Obs 230). Extends Obs 230.
**Suggested improvement:** In `references/recipes.md`: when a rendering helper is hardened, enumerate its whole family in the same pass and apply the same rule (or record why a sibling is exempt); prefer making the helper safe over trusting N call sites. And treat "inert only because two unrelated conditions happen to hold, neither chosen for safety" as a finding to fix, not a reason to leave it — escape at the sink regardless.
**Principle:** Harden the family, not the instance; and a value that is safe by accident is a value to escape, because the accident is one refactor from ending.
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — the same iron-rule-3 line as entry 230 carries "harden the whole family (`ed`, `edt`, `edf`) in the same pass or record why a sibling is exempt, and escape at the sink anything that is safe only because two unrelated conditions happen to hold"; case in `references/cases.md` §5.

### Observation 234: a report-only header with no reporting endpoint is a measurement with no reader — name the reader in the same line as the header
**Status:** FOLDED
**Date:** 2026-09-03
**Skill:** badger-intranet-framework
**Type:** gap
**Issue:** `netlify.toml:120` ships `Content-Security-Policy-Report-Only` with no `report-to`/`report-uri`, so a violation in a member's browser is visible only in that member's console; the only reader is `wave0/csp-walk.mjs`, which is untracked scaffolding under `docs/audit/`. The Wave-0 report's "report-only first, then enforce" plan has no evidence stream to enforce from. Found during the 3 Sep review (`docs/audit/2026-09-03/REVIEW-20260903.md`, R-11).
**Principle:** when a check or a header is added in an observe-only mode, the same edit names what reads the observations and where they land; "report-only" with nobody reading is "off" with a better name.
**Resolved 2026-09-06 (FOLDED):** the live badger-intranet-framework body already carries it verbatim under Honest checks — "A header or a check shipped in observe-only mode names its reader in the same edit. `Content-Security-Policy-Report-Only` with no `report-to` reported to nobody but an untracked rig script for a month (3 Sep 2026, observation 234)". No separate action owed.

### Observation 235: the bundled Chromium is absent in the Cowork sandbox and needs one library it cannot install
**Status:** ACTIONED
**Date:** 2026-09-03
**Session context:** Rendering the tracker-rebuild preview (7 options) headlessly to check the type floor, overflow at 390 and dialog behaviour
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** verification · running the browser gates from the sandbox
**Issue:** `node_modules/playwright-core` 1.62.1 is in the transfer package but `~/.cache/ms-playwright` is empty in the sandbox, and after `node node_modules/playwright-core/cli.js install chromium-headless-shell` the launch still fails on `libXdamage.so.1` with no root to apt-get it. What worked without root: `apt-get download libxdamage1 && dpkg -x *.deb /tmp/libs/root`, then `LD_LIBRARY_PATH=/tmp/libs/root/usr/lib/aarch64-linux-gnu PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 node script.js`. Fonts from fonts.googleapis.com DID load in this sandbox (`document.fonts` reported Baloo 2, Montserrat, Caveat loaded), which contradicts the design skill's "unreachable from the cloud sandbox" line — measure per session, do not assume either way.
**Suggested improvement:** Add the four-line recipe to the framework's verification section beside the PGlite rig, and soften the fonts sentence in badger-intranet-design to "check `[...document.fonts].map(f=>f.status)`; it has been both reachable and unreachable".
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — the four-line Chromium recipe (`apt-get download libxdamage1`, `dpkg -x`, `LD_LIBRARY_PATH`, `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1`) is in the bridge paragraph under "Where the work lives" and in `references/cases.md` §3; `badger-intranet-design`'s fonts bullet now reads "has been unreachable (27 Aug 2026) and reachable (3 Sep 2026) … measure whether they loaded, do not assume either way".

### Observation 236: a nowrap chip inside a grid card pushed every card 100px past a 390px container
**Status:** ACTIONED
**Date:** 2026-09-03
**Session context:** Same preview; options A and B overflowed at 390 while the container query had correctly collapsed the grid
**Skill:** badger-intranet-design
**Type:** internal
**Phase-Area:** stylesheets · the width a layout claim stops being true at
**Issue:** `.pill{white-space:nowrap}` on a status/dependency chip set the min-content width of its grid cell; grid and flex children default to `min-width:auto`, so the card grew to 454px inside a 358px stage and the page scrolled sideways. The container query was right and looked wrong. Fix was two rules: `min-width:0` on the card and its body, and nowrap only on the short status pill. The measured list of overflowing elements (`getBoundingClientRect().right > clientWidth`) found it in one pass; a screenshot at 1280 could not.
**Suggested improvement:** Add to the stylesheet rules: "A nowrap anywhere inside a grid or flex child is a claim about the child's minimum width. Give every card `min-width:0` and enumerate elements whose right edge exceeds the viewport at 320/390 before believing a container query."
**Resolved 2026-09-06 (ACTIONED):** `badger-intranet-design` — a Stylesheets bullet: a `nowrap` inside a grid or flex child is a claim about the child's minimum width; `min-width:0` on every card and its body, and enumerate elements whose right edge exceeds the viewport at 320/390 before believing a container query. Case in `references/cases.md` §11.

### Observation 237: the native `required` attribute pre-empts the copy skill's error sentence
**Status:** ACTIONED
**Date:** 2026-09-03
**Session context:** Same preview; the edit dialog's "Unable to Save. Title is required." never appeared in the smoke test
**Skill:** bss-intranet-copy
**Type:** internal
**Phase-Area:** errors · failed action → recovery step
**Issue:** With `<input required>` the browser blocks submit and shows its own bubble ("Please fill out this field"), so the `submit` handler that prints the approved sentence never runs. The gate passed the dialog as "opens and closes" while the error text was empty. Removing `required` and validating in the handler produced the sentence.
**Suggested improvement:** One line under Errors: "Where this skill owns the error sentence, do not use native `required`/`pattern` — they print the browser's words instead. Validate in code and assert the sentence in the gate."
**Resolved 2026-09-06 (ACTIONED):** `bss-intranet-copy` — under "Error text": where this skill owns the error sentence, no native `required` or `pattern` on the field; validate in code and assert the sentence in the gate.


### Observation 238: the device VM runs the fold and the five fast gates — a preview no longer needs the tar-and-split transfer
**Status:** ACTIONED
**Date:** 2026-09-03
**Session context:** Building the sign-in tint and training-filter preview. The bridge VM has `node` v22.23.2 and `python3` 3.10.12, and `$HOME` there is writable (1.8 GB free). `rsync -a` of the package into `$HOME/work/v23` (excluding node_modules, .git, public, docs, preview, `_*`, archive, shots, brand, `* 2`, `* 2.*`) took 18 MB; a symlink to the mounted `node_modules` made `fold_preview.py` run in 1.19 s and write a file of exactly his preview's size (9,863,938 bytes, 81 images), and `parity`, `portready`, `drift`, `coverage` and `placeholders` all ran there with `BSI_ROOT` pointed at the copy — against a second pristine copy for the listing diff. Only the folded file (9.9 MB, one `device_stage_files` call) crossed into the container, for Chromium. `apply.py --dry-run` against his real tree matched the same anchors.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** the device bridge; previews
**Issue:** The framework's "THE DEVICE BRIDGE CANNOT RUN THIS BUILD. Copy the package into the session container" is too broad. What cannot run there is `build_public.mjs` (it deletes) and the browser gates (no Chromium); the fold and the fast gates can, on a scratch copy under `$HOME`, never on the mounted tree. Obs 221's tar-and-split step is unnecessary for a preview.
**Suggested improvement:** Split the bullet: fold + fast gates on the device in a `$HOME` scratch copy with `node_modules` symlinked (one copy per lane, never the mounted tree); `check.mjs`, `build_public.mjs` and any browser gate in the container, fed only the folded file.
**Principle:** Measure what the near machine can run before moving the package to the far one — a capability bullet is a measurement with a date, and this one was two years of tooling out of date.
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — the "THE DEVICE BRIDGE CANNOT RUN THIS BUILD" paragraph is replaced by the measured limits (no persistence past a call, 120 seconds, no deletion on the mounted tree) and the split: fold plus the five fast gates in a `$HOME` scratch copy with `node_modules` symlinked, one copy per lane; `check.mjs`, `audit.mjs`, `ux3` and anything over 120 seconds elsewhere, fed only the folded file. Case in `references/cases.md` §3, under the four original failures, which stay true of the mounted tree.

### Observation 239: the run-twice rule caught a wrong idempotence probe — the second run refused instead of re-applying
**Status:** FOLDED
**Date:** 2026-09-03
**Session context:** `apply.py`'s first edit probed for `log-row" + (r.ok` (double quote) while the text it adds reads `log-row' + (r.ok` (single quote). The second run found the probe absent, then found the original anchor 0 times, and REFUSED with the anchor named — nothing was re-applied and nothing was written. Fixed the probe; the second run then reported 8 skipped, 0 written.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** anchored scripts
**Issue:** None owed — this is an instance of the framework's own line, quoted: "Run any multi-edit script TWICE against the same tree before delivery; the second run must report zero writes." The exactly-once anchor is what turned a bad probe into a refusal rather than a double edit.
**Suggested improvement:** None. Folded.
**Principle:** (held) the second run is the test of the probe, not of the edit.

### Observation 240: a subagent's `~` is not the orchestrator's `~`, so a brief that uses one names a different tree
**Status:** ACTIONED
**Date:** 2026-09-04
**Session context:** The batch-2 implementer was briefed with paths under `~`. Its `~` resolved to `/home/claude`; the orchestrator's was `/root`. It found no tree there, rebuilt its own baseline from scratch, and reported success against a tree nobody else could see. Caught only when the patch it produced would not apply.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** orchestration · briefs
**Issue:** The brief format has no rule about path form, so `~`, relative paths and `cd`-dependent paths all pass review and all name different trees depending on which process reads them.
**Suggested improvement:** Two lines in the brief rules: every path in a brief is absolute, and the implementer's first line back names the tree it is in and the commit it started from, verified with `git rev-parse`. An orchestrator that cannot read those two facts has not been told where the work happened.
**Principle:** A path is only an instruction if it resolves the same way for the writer and the reader.
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — the brief rule now reads "Every path in a brief is ABSOLUTE, and the implementer's first line back names the tree it is in and the commit it started from, read with `git rev-parse`"; case in `references/cases.md` §2.

### Observation 241: `git apply --check` on a patch series is a false negative, because it tests every patch against the same base
**Status:** ACTIONED
**Date:** 2026-09-04
**Session context:** Verifying 92 patches before offering them. `git apply --check *.patch` reported failures on most of them and the failures were meaningless: patch 0035 expects the tree as patch 0034 left it, and `--check` gave it the base. The real question — does this series produce the tree I verified — cannot be answered that way.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** verification · patch series
**Issue:** The framework's verification section names `git apply --check` as the read-only dry run, which is right for one patch and wrong for a series, with no note saying which.
**Suggested improvement:** For a series, the read-only proof is a blob comparison: `git ls-tree -r <candidate>` against `git ls-tree -r <verified>`, joined on path, asserting every blob id equal. It answers the question actually being asked and needs no writable tree. Keep `--check` for a single patch.
**Principle:** A dry run that does not model the sequence is not a dry run of the sequence.
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — a bullet under "Where the work lives" with entry 256: `git apply --check` on a series is a false negative; the read-only proof is `git ls-tree -r` of the candidate against the verified tree, every blob id equal. Case in `references/cases.md` §8.

### Observation 242: `grep -c` returning zero exits 1, which kills the `set -e` chain it was counting inside
**Status:** FOLDED
**Date:** 2026-09-04
**Session context:** A guard line `grep -cE '^\s*git push' apply.sh` was written to prove a script had no push lines. Zero is the passing answer; `grep` exits 1 on zero matches; the script was running under `set -euo pipefail` and stopped there, so the proof aborted the thing it was proving.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** guard scripts
**Issue:** Counting is not searching, and the two share an exit convention that suits only searching.
**Suggested improvement:** In a guarded script, write a count as `$(grep -cE ... || true)` or `$(grep -cE ... ; true)`, and assert on the value. Applies to `grep -c`, `grep -q` in a negative test, and any pipeline whose passing answer is "none".
**Principle:** A check whose passing answer is zero must not use a tool that reports zero as failure.
**Resolved 2026-09-06 (FOLDED):** the live badger-intranet-framework body already carries it twice — "And never put a bare `grep -c` inside a `set -e` chain — a count of 0 exits 1 and kills every command after it (3 Sep 2026); write `grep -c … || true`" under "Where the work lives", and "Never chain a calibration behind a command whose success depends on a count — `grep -c` exits 1 when the count is 0" under Honest checks. No separate action owed.

### Observation 243: three delivered scripts in a row assumed their own depth below the repo root, and all three broke the same way
**Status:** ACTIONED
**Date:** 2026-09-04
**Session context:** `land-roundtrip.sh` opened with `cd "$(dirname "$0")"`, which lands in `_xfer/readpath/` rather than the repo root, so its own relative patch path doubled to `_xfer/readpath/_xfer/readpath/…` and it stopped at its existence check. Nicholas reported it as the third script with a wrong `../` count. It failed safely and he ran it from where the paths resolved, but the recurrence is the finding, not the instance.
**Skill:** badger-intranet-framework
**Type:** internal
**Phase-Area:** delivered scripts
**Issue:** A script written in one folder and delivered into another carries an assumption about the distance between them, and that assumption is invisible at review time because the author is looking at the destination path, not the depth.
**Suggested improvement:** A delivered script never assumes its own depth. It computes the repo root — `cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"` — and refuses if that fails. Every path it then uses is relative to the root, which is the only anchor that is the same for the author and for whoever runs it. Test it by running it from at least two different working directories before delivery.
**Principle:** Anchor a script to something it can measure, never to where it happens to be filed.
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — a bullet under "Where the work lives": a delivered script computes the repo root with `git rev-parse --show-toplevel`, refuses if that fails, and is run from two working directories before delivery. Case in `references/cases.md` §3.

### Observation 244: two observations reported as logged this session were never on disk
**Status:** FOLDED
**Date:** 2026-09-04
**Session context:** The session record said Observations 244 and 245 had been written for the `~` mismatch and the `git apply --check` finding. The highest number in any of the eight `skill-observations/log.md` files under `Badger Supports (2)` was 239. They had not been written anywhere; they were re-entered above as 240 and 241.
**Skill:** skill-loop
**Type:** internal
**Phase-Area:** capture
**Issue:** None owed — this is an instance of the skill's own line, quoted: "Append to the log silently, in the same turn or the next. The act of writing is the enforcement; a mental note is not an observation." Saying an observation was logged is the same failure as not logging it, and it is worse, because it also spends the reader's trust.
**Suggested improvement:** None. Folded.
**Principle:** (held) the act of writing is the enforcement.

### Observation 245: the site's own source repository was public, and forty minutes of minified-asset archaeology answered less than one `git clone`
**Status:** ACTIONED
**Date:** 2026-09-04
**Session context:** Asked to reverse-engineer `thebadgerspill.com` from its HTML and CSS. Parsing the built output gave the framework, the Tailwind version and a Cloudflare worker URL. One web search for the domain returned `github.com/Badger-Spill/badger-spill.github.io`, public and AGPL-3.0, with a second repo `badger-spill-api` holding the entire backend. The clone gave 58 commits of history, every contributor, the unminified sources, the deploy workflow, and a `terms-of-use.astro` page that is not linked from the live site — none of which is recoverable from the built assets.
**Skill:** unrouted
**Type:** internal
**Phase-Area:** reconnaissance
**Issue:** A built static site is a lossy projection of its source. Comments, dead branches, config, history and authorship are all stripped by the build, so reading only the deployed bytes both costs more and returns less whenever the source is reachable.
**Suggested improvement:** Before analysing any deployed site, spend one search on whether its source is public: search the domain plus "github", check `github.com/<org-name>`, and check the response headers for the host (a `server: GitHub.com` header on a custom domain means a `*.github.io` repo exists and is usually public). Read the built output only for what the source cannot tell you — the actual deployed version, the CDN chain, and whether the deploy is current.
**Principle:** Look for the source before reverse-engineering the build.
**Resolved 2026-09-06 (ACTIONED):** routed to `audit-rig` (was unrouted) — new §12c "Auditing a site you did not build", first rule: look for the source before reverse-engineering the build. Case in `references/cases.md` §27.

### Observation 246: the container's egress proxy blocks headless Chromium, and the fetched copy served locally answered every rendering question anyway
**Status:** ACTIONED
**Date:** 2026-09-04
**Session context:** Playwright could not reach `thebadgerspill.com` — `net::ERR_CONNECTION_RESET`, the agent proxy closing the tunnel mid-exchange — while `curl` to the same host had already succeeded. Copying the fetched HTML into a directory tree, adding the one stylesheet and the two images under their real `/_astro/` paths, and serving it with `python3 -m http.server` gave a page Chromium could load. That local copy produced the measurements that mattered: 278px of horizontal overflow at 390px wide, a gradient resolving to `rgba(0,0,0,0)` at its first stop, one slide and zero dots in the carousel, and ten crisis cards hidden by clicking any filter.
**Skill:** unrouted
**Type:** internal
**Phase-Area:** rendering checks
**Issue:** `curl` and headless Chromium do not share a network path in this container, so a browser failure is not evidence the site is unreachable, and giving up on rendering means falling back to reading CSS — which cannot answer what a layout actually does.
**Suggested improvement:** When headless Chromium cannot reach a host that `curl` can, rebuild the fetched pages as a local tree — directory-per-route with `index.html`, assets at their original absolute paths — and point the browser at `127.0.0.1`. Fetch the real images before measuring layout, and abort font, analytics and captcha requests in the route handler so the page settles. State in the finding that webfonts were absent, because text metrics differ.
**Principle:** A blocked browser is a routing problem, not a reason to stop rendering.
**Resolved 2026-09-06 (ACTIONED):** routed to `audit-rig` (was unrouted) — §12c, fourth rule: a blocked browser is a routing problem; serve the fetched pages locally under their real paths. Case in `references/cases.md` §27.

### Observation 247: the defect found by rendering was already an open issue in the project's own tracker, filed twenty months earlier
**Status:** ACTIONED
**Date:** 2026-09-04
**Session context:** Measured 278px of horizontal overflow at 390px on `thebadgerspill.com` and reported it as a finding. The repository's issue #2, "Add hamburger/dropdown menu", opened 11 January 2024 by the developer who wrote the navigation, says the same thing. Issue #1, "TODO Before Launch", still carries three unticked items, one of which is the spacing fix the same overflow needs. Both are open. The finding was correct and it was not new.
**Skill:** unrouted
**Type:** internal
**Phase-Area:** reconnaissance
**Issue:** "Here is a bug" and "here is a bug the team logged twenty months ago and has not prioritised" are different findings that lead to different conversations. Reporting the first when the second is true reads as not having looked, and it hands the reader a fact they already had instead of the one they did not — that it has survived two maintainer handovers.
**Suggested improvement:** When a defect is found in a project that has a public tracker, search that tracker for it before writing the finding up. Report the match as part of the finding — issue number, date, author, state — and shift the claim from the defect to its age. Applies to issues, to TODO comments in the source, and to anything the project's own record already says.
**Principle:** Check whether the project already knows, and make the age of the knowledge the finding.
**Resolved 2026-09-06 (ACTIONED):** routed to `audit-rig` (was unrouted) — §12c, third rule: check whether the project already knows, and make the age of the knowledge the finding. Case in `references/cases.md` §27.

### Observation 248: the architecture the README describes is the current one; the architecture in the deleted files is the one that explains the current one
**Status:** ACTIONED
**Date:** 2026-09-04
**Session context:** `badger-spill-api` reads today as a small Cloudflare Worker posting to a Slack webhook. `git log --all --diff-filter=A --name-only` listed four files no longer present — `server.js`, `Dockerfile`, `docker-compose.yml`, `package-lock.json` — and `git show <deleting-commit>^:server.js` recovered a self-hosted Express service that mailed spills through a Gmail app password over TLS, with a `to: "recipient_email@example.com", // TODO` still in the first version. Nothing in the current tree mentions any of it. The migration explains the leftovers: the reverse-proxy setting, the `/status` endpoint that no longer exists, and the `slack` branch that is fully merged and still there.
**Skill:** unrouted
**Type:** internal
**Phase-Area:** reconnaissance
**Issue:** A repository's working tree is its present tense. Deletions are where the reasons live, and deletions are invisible to every tool that reads the checkout — `ls`, `grep`, a file listing, a README.
**Suggested improvement:** On any repository being analysed rather than edited, run `git log --all --pretty=format: --name-only --diff-filter=A | sort -u` to list every file that has ever existed, diff that against `git ls-files`, and recover anything interesting with `git show <deleting-commit>^:<path>` — note the caret, since the file does not exist at the commit that deletes it. Then check `git branch -r` and `git tag` for branches and tags the default clone did not bring into view. Extends Observation 245.
**Principle:** In a repository, what was removed is the record of why the rest is shaped as it is.
**Resolved 2026-09-06 (ACTIONED):** routed to `audit-rig` (was unrouted) — §12c, second rule: what was removed is the record of why the rest is shaped as it is, with the `--diff-filter=A` listing and the `^:` recovery. Case in `references/cases.md` §27.

### Observation 249: a control tree at the audit's own revision separated three findings from the runner that produced them
**Status:** ACTIONED
**Date:** 2026-09-04
**Session context:** An external audit anchored at `304b270` reported `gates/editing.mjs` 72 passed / 5 failed. Driven at `c9cab4b` it gave 77/0 — which looks like a fix until the same gate is driven at `304b270` itself, in the same environment, and also gives 77/0. 72+5 = 77, so the same cases ran. The five failures (copy/paste, cut, undo, rich formatting, stored rich override) are clipboard and execCommand semantics that vary by headless build. The same control tree proved the opposite for `gates/roundtrip.mjs`: 4 findings at `304b270`, 5 at `c9cab4b`.
**Skill:** audit-rig
**Type:** method
**Phase-Area:** verification
**Issue:** A finding reported against revision A and re-run against revision B has two variables moving at once. "It passes now" is indistinguishable from "it never failed here" without a control.
**Suggested improvement:** Before accepting or rejecting any external finding, build a second pristine tree at the revision the finding was reported against — `git archive <rev> | tar -x` into a second root, symlink the shared `node_modules`, fold and build both — and run the check on BOTH. A finding that reproduces on neither is about the runner; on both, about the code that did not change; on the newer one only, it is a regression the reporter could not have seen.
**Principle:** Re-running a reported check on one revision measures two things at once; the control tree at the reporter's own revision is what separates them.
**Resolved 2026-09-06 (ACTIONED):** `audit-rig` §16 — "A finding reported against another revision has two variables moving at once", with the control-tree method; case in `references/cases.md` §23. The intranet instance was already in badger-intranet-framework ("A finding reported against ANOTHER revision…", 5 Sep 2026); this puts the general rule in the audit skill.

### Observation 250: the biggest screen by DOM nodes had the fewest tab stops, again
**Status:** ACTIONED
**Date:** 2026-09-04
**Session context:** The audit ranked five screens as "mounting full collections before the user needs them" and led with Skills Guide at 3,426 view nodes. Measured with one probe across both revisions, signed in, disclosures closed: Skills Guide is 3,426 nodes and **14 tab stops** on both. The link registry was 610 tab stops at `304b270` and 211 at `c9cab4b`; contacts 155 to 22; the roster 211 to 116; the notice editor 113 to 80. The audit also attributed its 610 figure to "all 75 disclosures open" — 610 is the closed-state cost.
**Skill:** badger-intranet-framework
**Type:** method
**Phase-Area:** measurement
**Issue:** Node counts, line counts and file sizes are what a script can count without a browser, so they are what audits rank by. None of them is what a person spends.
**Suggested improvement:** Before agreeing that a screen needs paging, count visible focusable controls inside `#view` with disclosures closed, on the revision under review and on the one before it. Two dozen lines of Playwright. A screen with thousands of nodes and a dozen tab stops needs nothing.
**Principle:** Rank a screen by the tab stops a person walks, never by the nodes a script can count.
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — under "What a green result does and does not mean": "Rank a screen by the tab stops a person walks, never by the nodes a script can count", with the closed-disclosure count on both revisions; case in `references/cases.md` §8. The two-column rule that followed is entry 258, in `audit-rig`.

### Observation 251: nothing survives a device-bridge call, and the build the framework says cannot run there does run
**Status:** ACTIONED
**Date:** 2026-09-04
**Session context:** `setsid`, `nohup` and `disown` together did not keep `npm run check` alive past the end of the call that launched it; a tick-every-10s probe wrote two ticks and stopped. The per-call ceiling is 120 seconds regardless of the timeout requested, which is why `ops/audit.mjs` and `gates/ux3.mjs` could not be driven to completion. Separately, the device shell has node v22.23.2, npm 10.9.8, python3, 4.3 GB free and a reachable npm registry; the whole fold, build and gate suite ran there. Playwright needed one missing library, obtained without root: `apt-get download libxdamage1`, `dpkg -x`, then `LD_LIBRARY_PATH` and `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1`.
**Skill:** badger-intranet-framework
**Type:** capability
**Phase-Area:** environment
**Issue:** "THE DEVICE BRIDGE CANNOT RUN THIS BUILD" sends every session to a container copy and a file transfer it does not need. The real constraint is different and narrower: no persistence between calls, and 120 seconds inside one.
**Principle:** A capability bullet is a measurement with a date; re-measure it before planning around it.
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — same bridge paragraph as entry 238: no process survives the call, 120 seconds per call, node 22 and the registry present, the Chromium library recipe; case in `references/cases.md` §3.

### Observation 252: the build-skip rule watches paths, so a commit of pure comments buys a full paid build and an identical bundle
**Status:** FOLDED
**Date:** 2026-09-05
**Session context:** `29c2482` repaired four dead checks and some mangled CSS comments, touching `repo/assets/css/intranet.css` and `repo/assets/js/app.js`. `netlify.toml:29` skips a build only when the commit misses `repo ops netlify netlify.toml package.json package-lock.json`, so it built. Building `public/` from `1ebeaa7` and from `29c2482` and diffing the trees returns nothing — byte-identical, same version directory `vcb831c53a950` — because `ops/build_public.mjs` strips comments AFTER the decision to build has been taken. Fifteen credits for zero published bytes.
**Skill:** badger-intranet-framework
**Type:** cost
**Phase-Area:** deploy
**Issue:** "Which paths trigger a build" and "whether this commit changes the site" are different questions, and only the first one is cheap to ask. `git show --stat HEAD` answers the first and reads like an answer to the second.
**Suggested improvement:** Before recommending a push whose commit touches `repo/` but plausibly changes no output — comments, dead test code, generated-file regeneration — build `public/` from HEAD and from its parent and `diff -rq` the two trees. If they are identical, say so in the same sentence as the push recommendation, so the choice to spend the build is made knowingly rather than discovered afterwards.
**Principle:** A path-based build trigger cannot see whether the output changed; diff the built bundle before calling a push worthwhile.
**Resolved 2026-09-06 (FOLDED):** the live badger-intranet-framework body already carries it verbatim under Deploying — "And that rule watches PATHS, not output: a commit of pure comments under `repo/` builds and publishes a byte-identical bundle, because `ops/build_public.mjs` strips comments after the decision to build has been taken. Diff the built `public/` from HEAD and its parent before calling a push worthwhile (5 Sep 2026, `29c2482` …)". No separate action owed.

### Observation 253: a decision was put to the owner about a state that had already moved
**Status:** ACTIONED
**Date:** 2026-09-05
**Session context:** Nicholas reported `29c2482` as "committed locally, not pushed" and said he would push after a clean re-run. A multiple-choice question was built on that state — hold it, or push it now — and he chose to hold. `git reflog show origin/main` then read `29c2482 … update by push`: the re-run had come back clean and the push had happened between his message and his answer. The question was unanswerable by then, and the framing of one option ("changes no published byte") was also wrong on its face, since the commit touches `repo/`.
**Skill:** badger-intranet-framework
**Type:** method
**Phase-Area:** reporting
**Issue:** A report of state is a snapshot with a timestamp, and a question built on it inherits that timestamp. Long-running work moves underneath the question while it is being asked.
**Suggested improvement:** Re-read the state a question depends on immediately before asking it, not when the question was drafted — for git that is `git reflog show origin/main` and the Netlify deploy record, never the narrative in the last message. Where the state may move mid-question, say which reading the options are built on and when it was taken.
**Principle:** Ask the tree, not the last message, for the state a decision turns on — and re-ask it at the moment the question goes out.
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — the ahead/behind bullet under "Where the work lives" now ends "re-read that state at the moment a question built on it goes out, not when the question was drafted — `git reflog show origin/main`, never the narrative in the last message"; `master-prompt-writer` already held the same rule under Interviews. Case in `references/cases.md` §3.

### Observation 254: a defect that reproduced on every run had reached zero production rows, and counting took one read
**Status:** ACTIONED
**Date:** 2026-09-05
**Session context:** H-07 — the SPILL flag computed before the team was assigned — reproduced in `ops/suite_taxonomy.mjs` every time, was accepted, fixed and deployed as `1ebeaa7`. A read-only count against production then found 26 events, 5 touching SPILL or the training team, and **zero** carrying the contradiction: all five have `team: "training"` with `spill: true`. They were saved through routes the defect does not sit on — an explicit tick returns at rung 1 of `normaliseSpill()` before the team rung, and the import path writes the field directly. The failing case is a new event saved through taxonomy inference, which nobody had done in production while the bug was live.
**Skill:** audit-rig
**Type:** method
**Phase-Area:** ranking
**Issue:** A reproduction proves a defect exists; it says nothing about how many times it has fired. Severity was argued, a fix was built and a deploy was spent without anybody asking how many stored rows carried the defect — and the answer was none.
**Suggested improvement:** When a confirmed defect writes a value, count the rows carrying it in production before ranking it or planning a backfill. One read-only query. A count of zero does not retire the fix — the path is still open — but it does retire the repair, the migration and the urgency, and it is the difference between "this is corrupting data" and "this would have".
**Principle:** Reproduce the defect, then count its instances; the reproduction sets whether it is real and the count sets what it costs.
**Resolved 2026-09-06 (ACTIONED):** `audit-rig` §16 — "Reproduce the defect, then COUNT its instances"; case in `references/cases.md` §25. The intranet instance was already in badger-intranet-framework's implementer loop (step 5, H-07); this puts the general rule in the audit skill.

### Observation 255: three sweeps for a secret all used a filename the filesystem does not use for the case that mattered
**Status:** FOLDED
**Date:** 2026-09-05
**Session context:** Chasing copies of `.db.env`, the external reviewer, this session and a terminal session each ran `find -name ".db.env"`. All three concluded nothing was in iCloud. None of them could have found it: an evicted iCloud file is stored as `..db.env.icloud`, so the pattern excluded the exact case being tested and the silence carried no information. Searching for the placeholder name explicitly returned empty and actually closed the question. Separately the count went 2 → 5 → 6, every correction from widening the search rather than new evidence, and the sixth copy appeared between two runs with a hidden flag and a `ctime` nobody could attribute.
**Skill:** unrouted
**Type:** method
**Phase-Area:** search
**Issue:** A negative result from a search is only as good as the pattern, and a pattern written from the name a file has when present is blind to the name it takes when absent. The failure is invisible: the command succeeds, prints nothing, and reads as proof.
**Suggested improvement:** Before treating an empty search as evidence, state what the thing would be NAMED in the state being tested, and search for that name too — evicted iCloud files gain a leading dot and a `.icloud` suffix, sparse and cloud-only files still carry the original name, and hidden flags change visibility without changing the name. Then re-run the sweep AFTER acting on it: the run that found the sixth copy was the verification pass, not the discovery pass.
**Principle:** An empty search result is evidence only about the pattern; name the state you are testing for and search for the name it wears in that state.
**Resolved 2026-09-06 (FOLDED):** held verbatim by badger-intranet-framework iron rule 14 — "A COUNT FROM A PATTERN IS A CLAIM ABOUT THE PATTERN FIRST. Before trusting it, run the pattern again with its qualifier removed and compare the two totals … `find -name ".db.env"` cannot see an evicted iCloud copy, which is stored as `..db.env.icloud`" — and by `master-prompt-writer` under Grounding — "An empty search result is evidence about the pattern, not only about the tree". No separate action owed.

### Observation 256: a spent patch that still applies is indistinguishable from a live one
**Status:** ACTIONED
**Date:** 2026-09-05
**Session context:** Three CSS patches landed in one evening. Each re-cut against a moved tree got a new filename describing the author's intent, not its contents — `fix-calibration-and-dead-evadm.patch` carried no calibration hunk, because by the time it was cut that change had already landed. Two spent files stayed on disk and still applied cleanly; one of them, `fix-contrast-brace-calibration.patch`, overlapped hunks already in the index and would have double-applied. The terminal session caught it and said so before running anything.
**Skill:** badger-intranet-framework
**Type:** method
**Phase-Area:** delivery
**Issue:** A patch file has no state. `git apply --check` answers "does this apply", never "should this apply", so a spent patch and a pending one are the same object to every tool and to every reader who was not there.
**Suggested improvement:** Overwrite a patch file with a one-line stub in the same command that applies it, naming what landed and where. Name a patch after the tree state it was cut against — `fix-<thing>-on-<short-sha>.patch` — never after the intent, which goes stale the moment the tree moves. Where more than two patches are in flight in one folder, write a PATCHES.md table saying which are applied, which are inert and which are hazardous.
**Principle:** Retire a patch file in the same step that applies it; an unretired patch is a live command with no owner.
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — a bullet under "Where the work lives" with entry 241: retire a patch file in the same step that applies it, name a patch after the tree it was cut against, keep an applied/inert/hazardous table when more than two are in flight. Case in `references/cases.md` §8.

### Observation 257: a directory add is `git add -A` wearing a smaller costume, and the rule against one did not cover the other
**Status:** ACTIONED
**Date:** 2026-09-05
**Session context:** The framework says "stages by name (never `git add -A` — it sweeps `tools/__pycache__` and the review folders)", and that rule was quoted to Nicholas twice in the same session. The commit command then handed him `git add -- docs/audit/2026-09-04/`. It swept 194 untracked files from another workstream into a commit about a version number's colour: 141 patch files across `batch3plus/patches` and `batch3plus-v2/patches`, 41 more in those folders, a penetration-test write-up never previously committed, and two unrelated measurement reports. 205 files, 71,122 insertions. The pre-commit hook passed. `git diff --cached --name-only` was in the command and printed a directory's worth of paths that read as ordinary. It was caught by a person reading the file count afterwards, and undone with `git reset --soft HEAD~1` because nothing had been pushed.
**Skill:** badger-intranet-framework
**Type:** failure
**Phase-Area:** delivery
**Issue:** The prohibition names `-A` and the safe form is described as "by name", but a directory path IS a name to git and reads as one to the author. The rule's wording let the exact failure it exists to prevent through, and the guard that should have caught it — printing the staged list — degrades to noise the moment the list is long.
**Suggested improvement:** Stage FILES, never directories: every argument to `git add` ends in a filename. Before committing, assert the staged COUNT against what you intended to stage, not just the listing — `git diff --cached --name-only | wc -l` beside the number you expected, and refuse on a mismatch. A count is readable at any size; a listing is not.
**Principle:** Name every file you stage; a directory argument is an unbounded set and the staged listing stops being readable exactly when it stops being right.
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — the shared-index bullet under "Where the work lives" now reads "Stage FILES, never directories — a directory argument is `git add -A` in a smaller costume — and assert the staged COUNT against the number you meant to stage"; case in `references/cases.md` §3.

### Observation 258: a tab-stop count is two numbers, and a one-column table silently picks one
**Status:** ACTIONED
**Date:** 2026-09-05
**Session context:** The reply to the external review rebutted M-14 with a table headed "signed in, every disclosure closed", giving `#/admin/links` 610 tab stops at `304b270`. Driven here on a pristine tree, that screen is **85** stops as it paints and **610** with its seventy-five disclosures open. The repository's own `MEASURE-batch6.md`, written the day before the reply, already said so in words — "85 stops as it paints and 610 with its seventy-five rows opened" — and named the review's figure as the second kind. The reply inverted its own measurement and used it to tell an auditor he had the attribution backwards, when he did not. Two further rows in the same table (`#/admin/notice` 113 → 80, `#/admin/contacts` 155 → 22) match neither count under either rule.
**Skill:** audit-rig
**Type:** failure
**Phase-Area:** measurement
**Issue:** A screen has two legitimate keyboard costs — as it paints, and with every fold open — and they differ by a factor of seven on the screen that mattered. A single-column table forces a choice the header then has to carry, and a header is not checked by anything. Nothing in the harness compares a quoted figure back to the document that produced it.
**Suggested improvement:** Report both columns, always, side by side, with the rule for each stated in the same table. Never quote a count without the condition it was taken under in the same cell. Before contradicting somebody else's figure, grep the repository for that figure first: `MEASURE-batch6.md` held the answer and was never opened.
**Principle:** A measurement with a condition attached is two numbers; publish both or you have published neither.
**Resolved 2026-09-06 (ACTIONED):** `audit-rig` §16 — "A measurement with a condition attached is two numbers; publish both or you have published neither", with the grep-the-repository-first rule; case in `references/cases.md` §26.

### Observation 259: a `<summary>` is a tab stop of the fold it closes, and the obvious rule loses 75 of them
**Status:** ACTIONED
**Date:** 2026-09-05
**Session context:** A tab-stop probe written to reproduce M-14 excluded every focusable element inside a closed `<details>`, which is correct, and implemented it as `el.closest('details')` — which for a `<summary>` returns its own parent. `#/admin/links` came back as 10 stops where the earlier measurement said 85. The gap was exactly the 75 summaries: the control that opens a fold is reachable precisely when the fold is shut. Judging a summary by its ANCESTOR fold instead reproduced all ten figures of the prior measurement across two revisions.
**Skill:** audit-rig
**Type:** method
**Phase-Area:** measurement
**Issue:** The probe agreed with itself and with nothing else, and a single-column result gives no signal that it is 88% short. It was caught only because an independent measurement of the same screens existed to compare against.
**Suggested improvement:** When writing a probe that reproduces a number somebody else measured, run it against their figures BEFORE using it on the disputed case, and treat any disagreement as the probe's fault until proven otherwise. For focusability specifically: exempt `<summary>` from the closed-`<details>` exclusion, count one stop per named radio group, require a client rect, and skip `[inert]` subtrees.
**Principle:** Calibrate a new probe against a measurement that already exists before you trust it on the one that is contested.
**Resolved 2026-09-06 (ACTIONED):** `audit-rig` §16 — "Calibrate a new probe against a measurement that already exists before trusting it on the contested case", with the `<summary>` exemption and the focusability rules; case in `references/cases.md` §26.

### Observation 260: `git status` through the device bridge leaves a lock the bridge cannot delete
**Status:** ACTIONED
**Date:** 2026-09-05
**Session context:** A plain `git status --porcelain` in a mounted folder printed `warning: unable to unlink '.git/index.lock': Operation not permitted` and left a zero-byte `.git/index.lock` behind. Read-only git commands kept working, so nothing looked wrong, but the next `git add` or `git commit` would have failed with "Unable to create index.lock: File exists" — for Nicholas, in person, with no explanation in view. The bridge shell cannot unlink files, so `rm` is not available; `mv .git/index.lock .git/stale-index-lock-<date>` is a rename on the same filesystem and clears it in one command.
**Skill:** badger-intranet-framework
**Type:** failure
**Phase-Area:** delivery
**Issue:** git refreshes its index opportunistically on read commands, so a command that looks read-only writes a lock file. In a filesystem where deletion is denied, the lock survives the process that made it, and the damage lands on the next person to write.
**Suggested improvement:** Use `git --no-optional-locks status` for every status read through the bridge. After any git command in a mounted folder, check `ls .git/index.lock` and clear it by rename. Never leave a session without that check.
**Principle:** In a filesystem that refuses deletion, every lock file is permanent until renamed — so verify the lock is gone before you leave.
**Resolved 2026-09-06 (ACTIONED):** badger-intranet-framework — the `--no-optional-locks` bullet under "Where the work lives" now says the bridge cannot unlink, so a lock is cleared by rename and `ls .git/index.lock` is the last command of any session that touched git there; case in `references/cases.md` §3.

### Observation 261: when two environments disagree about a gate, the disagreement is the finding
**Status:** ACTIONED
**Date:** 2026-09-05
**Session context:** `gates/editing.mjs` returned 72 passed / 5 failed for the external reviewer, 77/0 for the reply, 72/5 for the internal verification of that reply, and 77/0 here across three runs on Linux `arm64` with Playwright 1.62.1 and Chromium 151.0.7922.34 — the same two version numbers the verification named. Four measurements, two to two. The reply had asked the auditor to lower the finding's severity on the strength of its own half of that split.
**Skill:** audit-rig
**Type:** method
**Phase-Area:** measurement
**Issue:** A green run is evidence about the runner as much as about the code, and a passing result feels like proof in a way a failing one does not. Asking for a severity reduction on one environment's pass is asking the other party to discount their own reproduction.
**Suggested improvement:** When a gate's result differs across environments, report the split with every environment named, and withdraw any claim that rests on one side of it. The remedy is to calibrate the gate — name the variable, or run it headed with the permissions the failing cases need — not to argue the count.
**Principle:** A measurement that does not reproduce elsewhere licenses a question about the gate, never a claim about the code.
**Resolved 2026-09-06 (ACTIONED):** `audit-rig` §16 — "When two environments disagree about a gate, the disagreement is the finding": report the split with every environment named, withdraw any claim resting on one side, calibrate the gate rather than argue the count; case in `references/cases.md` §24.


### Observation 262: an animation can be perfect, complete, and completely invisible

**Skill:** badger-intranet-design

**Issue:** Three of eight seasonal surprises animated for their full duration entirely
underneath an opaque card. Every automated assertion passed — the node was created, the
animation was running with a named keyframe, it removed itself on animationend, it never
intercepted a click. Only a screenshot found it. The decoration host sits at z-index 0 below
`#view` (z-index 1) and cards are opaque `--surface-card`, so "behind the card" and "not
drawn at all" are the same rendered result and differ in no property a DOM assertion reads.

**Fix:** assert on PIXELS, not on state. Freeze every animation with
`document.getAnimations().forEach(a => a.pause())`, screenshot the figure's clip rect, remove
the figure, screenshot the same rect, and require the two PNG buffers to differ. Playwright
returns a Buffer; `withIt.equals(without)` is an exact, dependency-free invisibility detector.
Freezing first is load-bearing — otherwise ambient motion changes the pixels by itself.

**Principle:** For any element drawn BEHIND other content, "it rendered" and "it is visible"
are different claims and only the second one matters. Assert the second by comparing the
region with and without it.

### Observation 263: three implementations of "how much room is there", and only the third asked the browser

**Skill:** badger-intranet-design

**Issue:** A seasonal figure needed to know the clear space beside a card. Version 1 measured
the distance to the PREVIOUS SIBLING — correct for a stack, and on this site's grids the
previous sibling is the card to the LEFT, so it returned −370px on Resources and −124px on
People, and five of eight effects were silently unreachable on five of six routes. Version 2
took the nearest sibling overlapping on the other axis — correct for grids, still blind ACROSS
CONTAINERS: on Resources it reported clear space below a card whose gap was occupied by a
"Show more" button in a different wrapper, and put a skeleton hand behind it.

**Fix:** stop computing geometry. Raycast with `document.elementFromPoint`, stepping outward
from the edge in 4px increments to a 64px cap, three sample columns across the edge, taking
the worst. The browser already answers "what would somebody see at this point" across
containers, stacking contexts, overflow and overlap.

**Principle:** When the question is "what is painted there", ask the renderer, not the
rectangles. Sibling arithmetic answers a question about the DOM; hit-testing answers the
question about the screen, and they are only the same on simple layouts.

### Observation 264: a decoration guard that measures block boxes refuses everything

**Skill:** badger-intranet-design

**Issue:** A rule refusing to place a decoration that overlaps text was written against
`getBoundingClientRect()` of `h1..h6, p, li`. A block element's box runs the full width of its
container even where there is no ink, so a 40px web tucked into a card's corner "overlapped" a
heading whose glyphs started 60px away. Five of eight decorations were refused for touching
white space; three were placed.

**Fix:** measure text by its LINE BOXES — `range.selectNodeContents(el)` then
`range.getClientRects()` returns one rectangle per rendered line, hugging the glyphs. Keep
bounding boxes for CONTROLS, where the box IS the target. Two measurements, because they are
two different questions.

**Principle:** A bounding box is the right shape for a control and the wrong shape for a
paragraph. Use a Range for text.

### Observation 265: the ONE-COPY rule reaches test helpers, and breaks quietly there

**Skill:** badger-intranet-framework

**Issue:** The list of card-like selectors a seasonal surprise may attach to existed twice —
once in `eligible()`, which governs real clicks, and once as a default argument in
`anchorFor()`, which the preview uses to demonstrate one. Teaching the first about this site's
real card classes (`.evr-card`, `.psg-tile`, `.dp-sec`, `.lk-tile` — Events, an area page and
Links carry none of them under `.card`) left the second stale, and the preview then reported
"0 of 8 possible" on exactly the three routes that had just been fixed. The fix looked like it
had not worked.

**Fix:** one `ANCHORS` constant, read in both places.

**Principle:** CLAUDE.md rule 3 covers demo and preview code paths too. A duplicated constant
in a helper does not produce a wrong site — it produces a wrong MEASUREMENT of the site, which
is worse, because it is the thing being trusted.

### Observation 266: `new URL(import.meta.url).pathname` is percent-encoded

**Skill:** badger-intranet-framework

**Issue:** A checker resolved its own directory with `path.dirname(new URL(import.meta.url).pathname)`.
It worked in the container and failed on Nicholas's machine on the first real run, reporting
"no manifest at .../BSS%20Intranet%20Transfer%20v23/..." — the project folder name contains
spaces and a URL pathname encodes them.

**Fix:** `fileURLToPath(import.meta.url)`.

**Principle:** Any ESM script that locates a sibling file must use `fileURLToPath`. This
project's own folder name is the counter-example that breaks the shorter idiom, so it will
break every time and only on his machine.

### Observation 267: an architecture review and a drawing review are different reviews, and passing one says nothing about the other

**Skill:** badger-intranet-design

**Issue:** A seasonal theme layer passed 44 browser assertions — pixel-identical layout parity at
four widths, zero focusable nodes in any decoration host, complete teardown across five cycles,
every animation on transform and opacity only, a pixel-diff proving each figure was visible —
and the owner's first response to the rendered result was "this looks so amateurish, the cobwebs
are facing the wrong direction, the pumpkins look deformed, they are floating in places that
don't make sense". Every one of those was true and no check in the suite could have caught any of
them, because they are judgements about DRAWING and COMPOSITION and the suite only measured
mechanism.

**Fix:** research the construction rules for the thing being drawn BEFORE drawing it, and treat
them as numbers. A cobweb: 12–20 spokes at deliberately unequal angles, rings that bow toward the
hub rather than closing as circles, ring count well under spoke count, broken sections, two
overlaid strokes of different width and opacity. A pumpkin: five overlapping ellipses each taller
than wide, fanned so their bulges make the ribbed outline — never a circle with ribs drawn on it.
A bat: three fingers and two scallops a wing plus a thumb-claw, which is what separates it from a
bird. Then the composition rules: corner-anchored, edge-anchored, hanging from a real line,
standing on a contact shadow, banded to one strip, tucked behind an edge — an object that is none
of those is floating, and will look it.

**Principle:** For any visual deliverable, "the mechanism is correct" and "the drawing is good"
are two separate claims needing two separate reviews, and an exhaustive pass on the first buys
nothing on the second. Find the construction rules for what you are drawing and follow the
numbers; a shape drawn from an idea of the shape reads as amateur to anybody who knows it.

### Observation 268: a placement guard that keeps refusing is answering the question, not failing

**Skill:** badger-intranet-design

**Issue:** A guard refusing to place a decoration over any text line-box or control rejected every
attempt to put a cobweb in a card's corner — first at the top-left, where a card's heading starts
at the padding, then at the bottom-left, which on Resources holds the filter chips, the primary
button and the "Additional Details" row. The instinct was to shrink the web, relax the tolerance,
or exempt the rule.

**Fix:** believe the guard. This site's cards are densely filled and have no corner to spare, so
the correct output was to DELETE the card-web rule and put webs where the measurement said there
was room — the page's own two corners, and a dialog's top-left, which does have padding. The brief
had asked for card-corner webs; the honest answer was that this interface has nowhere to put one,
recorded in config.js with what was tried.

**Principle:** A guard that refuses everywhere has measured something true about the interface.
Read its answer as a finding about the design, not as a threshold to tune until it lets you
through — the project's own "remove before adding" default applies to decoration first.

### Observation 269: a named work beats a described style, because a named work has a production process you can look up

**Skill:** badger-intranet-design

**Issue:** Three rounds of Halloween art were rejected as amateurish. Each round was redrawn
against better construction rules for the individual OBJECTS — a web with unequal spokes, a bat
with the right wing scallops — and each round was still rejected, in the same words: "doesn't
feel professional, or elevated", "like a 12 year old drew them". The direction I was working
from was a description of a mood ("playful, slightly spooky, polished, atmospheric"), and a mood
has no numbers in it. Round four succeeded the moment the owner named a specific work: "take
inspiration from like Snoopy and the great pumpkin patch".

**Fix:** treat a named work as a production process and research THAT, not its vibe. *It's the
Great Pumpkin, Charlie Brown* (1966) yielded four hard rules within one search: Schulz drew with
an Esterbrook Radio 914 flexible nib, so every filled shape carries an ink outline and strokes
are sparse and single — **never hatching**, which is exactly what had made round two look like a
schoolbook doodle; cel animation means flat paint with at most **one hard-edged flat shadow** and
no gradient on any object; backgrounds may blend but objects may not; and the 1966 line is a
confident line, not the tremor of the later strips. Those four went into `art.js` as comments
beside the shapes they govern, and the fourth round was accepted.

**Principle:** When a visual direction is a list of adjectives, the work is unbounded and will
be rejected on taste. Ask for — or find — a specific named work, then research how that work was
physically MADE: the tool, the medium, the shading model, the era. A style is a set of material
constraints, and constraints are checkable. "Make it look professional" is not actionable;
"every filled shape gets a 2.4px ink outline and no object gets a gradient" is.

### Observation 270: a silhouette with cusps in it is read as a different object — supersedes the pumpkin clause of Observation 267

**Skill:** badger-intranet-design

**Issue:** Observation 267 recorded the construction rule for a pumpkin as "five overlapping
ellipses each taller than wide, fanned so their bulges make the ribbed outline". Drawn that way
it was rejected — "a bunch of overlapping circles doesn't really make sense" — so it was redrawn
as ONE closed contour with the same lobing baked into its radius. That was rejected too, in one
word: **"the pumpkin looks like a football."** The lobe modulation put a cusp at each horizontal
extreme, and two cusps on a horizontal axis is the defining silhouette of a football, whatever
the rest of the drawing says.

**Fix:** a **superellipse** — `|x/rx|^n + |y/ry|^n = 1` at n = 2.3, width:height 1.18, 24 sample
points, with lobe modulation cut to **1.4%**, which is under the threshold where a cusp forms.
The ribs moved onto the surface of the gourd and out of the silhouette entirely. A seeded PRNG
plus Catmull-Rom smoothing then makes every instance a different gourd rather than the same
sticker twice.

**Principle:** An object is recognised by its SILHOUETTE before any interior detail is read, and
a silhouette is recognised by its curvature discontinuities. Put the identifying detail *inside*
the outline, and model the outline itself with a curve family whose shape parameter is
continuous — a superellipse, a Bezier hull — so it can be tuned without ever growing a corner.
Where an earlier note in this log gives a construction rule that a later rendered result
disproves, **the later result wins**: 267's ellipse-fan clause is superseded by this entry.

### Observation 271: an additive layer inherits every element-level reset the host page carries, and a percentage measured against your own wrapper measures zero

**Skill:** badger-intranet-framework

**Issue:** One surprise in the seasonal layer — three leaves blowing out of a card — rendered
and animated perfectly and changed **no pixels at all**. The DOM said everything was right:
correct fills, correct rotations, correct positions inside the viewport, correct animation
names, opacity between 0.67 and 1.0. A pixel diff of the region with and without the node was
byte-identical. Four debugging passes went into placement, stacking order, host choice and
keyframe signs before anything looked at width.

**Fix:** `base.css:110` carries `img, svg, video, canvas { display: block; max-width: 100% }` —
correct for a photograph in a column. The leaves are the only figure with an extra nesting
level: three absolutely positioned spans inside an absolutely positioned wrapper. A wrapper
whose children are all out of flow shrink-to-fits to **zero width**, so `max-width: 100%`
resolved to `max-width: 0` and the drawings had no width to paint. The fix is one rule in the
SHARED engine stylesheet — `.sn-host svg { max-width: none }` — not in the Halloween theme,
because the seven other seasons inherit the same reset and the same hosts.

**Principle:** Anything mounted into an existing page inherits that page's element-level resets,
and the ones that bite are the relative ones — `max-width`, `width: 100%`, `font-size: inherit` —
because their value depends on a containing block the host never anticipated. When an overlay
element is measurably present and paints nothing, **check its computed width before checking
anything else**, and neutralise the host's resets once, inside your own namespace, in the shared
layer rather than per feature.

### Observation 272: a check that can silently skip its subject reports as a pass, and this one was the check written to stop exactly that failure

**Skill:** audit-rig

**Issue:** The suite for the seasonal layer already carried a pixel-diff check, added earlier in
the same build precisely because three figures had animated perfectly while entirely invisible:
freeze every animation, photograph the figure's region, delete the figure, photograph again,
assert the two buffers differ. It computed the region from the figure's own bounding box and
`continue`d when that box was under two pixels. The leaves wrapper measures 0x0 **by
construction** — its children are absolutely positioned — so the leaves were never photographed.
Worse, the skip happened before the id reached the results object, so the printed line read
"ghost 4/4, bat 3/4, tail 4/4, candy 4/4, eyes 4/4, spider 4/4" and the assertion above it read
"every travelling surprise changes pixels on every route it fires on". Six of seven, announced
as all, under the banner ALL CHECKS PASSED — four times.

**Fix:** two changes. The region is now the **union of the node and every descendant**, which is
the general case rather than a leaves special case. And a second assertion fails if any id in
the list produced no measurable region on any route: `every one of the 7 arriving figures was
photographed, none skipped`.

**Principle:** Any check that iterates a list and can `continue` past an element must separately
assert that it covered the whole list. A skipped subject that vanishes from the report is worse
than a failing one, because a failure is information and a silent skip is a false claim. Where a
check reports per-subject results, make the count of subjects an assertion in its own right.

### Observation 273: which layer a figure lives in is a physical question, not a stylistic one

**Skill:** badger-intranet-design

**Issue:** The seasonal layer has three hosts — one behind the page's content, one in front of
it, one fixed to the viewport — and everything had been put in the back one, because "it comes
out from behind the card" was the design language and the site's stacking order gives it for
free. Leaves put behind the page spent their whole flight underneath an opaque card.

**Fix:** ask what the object physically is. A bat, a ghost, a spider and a cat are behind the
furniture; **leaves are in the air**. The leaves moved to the front host and became the one
figure in the theme that passes in front of the page — which is also the more interesting
composition, because now the design language has an exception that means something.

**Principle:** When a rendering system offers a depth choice, decide it by what the object is in
the world rather than by which answer the rest of the set took. A consistent rule applied to an
object it does not fit produces something invisible or wrong, and the exception, once it is
justified physically, reads as intent rather than inconsistency.

### Observation 274: "is it visible" and "is it legible" are different questions, and a pixel check only answers the first

**Skill:** badger-intranet-design

**Issue:** The seasonal layer reveals a figure from behind a card by however much clear space the
page has around that card, clamped to a maximum of 26px so nothing ever stands fully upright in
an empty column. That ceiling was tuned against one failure — showing too much — and has an
opposite one that went unnoticed through a whole build. A figure is identified by ONE part of
itself. A ghost's eyes sit 44px down a 109px drawing; a bat is 46px tall and everything that
separates it from a bird is in its lower half. At 26px of reveal, the ghost was a blank white
dome and the bat was two ear tips. Both passed the pixel-diff check written earlier in the same
build to catch invisible figures, because pixels genuinely changed. Only screenshotting each
surprise at full size and looking at it found this.

**Fix:** the reveal ceiling became per-figure — each surprise declares how much of itself has to
be seen — the `fits` predicate was set to demand that much room before the figure will fire, and
both drawings were made smaller so the number is reachable in the gaps this site actually has
(measured at 1280: 44px, 36px, 36px, 12px on four routes). They now fire on fewer routes and are
recognisable on the ones they fire on. Fewer and legible beats more and unnameable.

**Principle:** A check can prove a thing is on screen. It cannot prove the thing is READABLE as
what it is. Whenever an element is revealed partially — a peek, a truncation, a crop, a preview
thumbnail, a collapsed summary — identify the specific feature that makes it recognisable, make
the reveal boundary a function of THAT feature's position, and confirm by looking. A partial
reveal tuned only against "too much" will find the opposite failure on its own.

### Observation 275: a variety rule applied absolutely produces silence, and the deadlock only appears once something else gets stricter

**Skill:** badger-intranet-framework

**Issue:** A scheduler picked a random effect from the ones eligible on the current page, with one
extra rule: never the same one twice running. Two of the effects were then made pickier about
where they would appear — a correctness fix, unrelated. A test that had reliably produced eight
effects from forty clicks produced **zero**. On that route only two effects had ever been
eligible; one stopped qualifying, and the survivor could then never follow itself, so the
scheduler was permanently silent while every one of its own limits reported healthy.

**Fix:** separate the two filters by kind and apply them in order. Eligibility is a TRUTH about
the page — an effect with nowhere to appear cannot be shown — and is absolute. Not repeating the
last one is a PREFERENCE about texture, so it is applied to the eligible set only when that set
still has something left in it: `var varied = ok.filter(notLast); var from = varied.length ?
varied : ok;`. The test that asserted "never twice in a row" became conditional on there being
more than one eligible, and says so in its own output.

**Principle:** In any selection rule, separate constraints that are true about the world from
preferences about the sequence, and let the preference yield when honouring it would return
nothing. A preference enforced absolutely is a deadlock waiting for the candidate pool to shrink
by one — and the shrink usually arrives later, from an unrelated change, which is why the bug
does not appear when the rule is written.

### Observation 276: one guard cannot serve a permanent element and a two-second one, and reusing it for both refuses everything

**Skill:** badger-intranet-framework

**Issue:** A decorative layer had one placement guard: refuse to place anything whose box touches
a text line-box or a control. It was correct for standing decoration — an ornament that sits
there indefinitely must not cover a word — and it had already earned its keep by refusing every
attempt to put a cobweb in a card's corner and proving the interface had no room. When transient
figures moved from behind the page to in front of it, the same guard was wired onto them, because
the rule sounded identical: don't cover what somebody is reading. Measured immediately: **six of
seven figures were refused on every card of every route.** The page's cards are densely filled,
and a guard that refuses everywhere has stopped being a guard.

**Fix:** two lists, chosen by how long the thing stays. The permanent element keeps the full list
(every control plus every text element). A two-second arrival is held only to what is harmed by
being covered for two seconds: fields being typed into (`input`, `select`, `textarea`,
`[contenteditable]`) and things the page is trying to say (`[role=alert]`, `[role=status]`,
`[aria-live]`, `[aria-invalid]`, the project's error/toast/banner classes). A heading crossed for
two seconds comes back; a validation message nobody saw is a mistake repeated. Separately,
nothing plays at all while a dialog is open, and the host stays `pointer-events:none` and
`aria-hidden` regardless of layer.

**Principle:** Safety rules are usually written for the permanent case and then reused for the
transient one because the sentence describing them is the same. It is not the same rule. Scale
the strictness to the duration and to what the coverage actually costs — and when a reused guard
starts refusing nearly everything, that is the signal it was written for a different lifetime,
not that the placement is bad.

### Observation 277: which occasions get a treatment is a governance decision, and the omissions are read as the statement

**Skill:** badger-intranet-framework

**Issue:** A seasonal-theme system for the intranet was specified as eight named occasions — Halloween,
Thanksgiving, Christmas, New Year's, Valentine's, St Patrick's, Easter, last day of classes. The design
work was scoped as eight visual problems. Research turned up that the list itself is the risk, not the
drawings: Google's doodle policy — no doodles for religious holidays, with an exception for
"non-religious celebrations that have grown out of religious holidays" — has produced sustained public
criticism over Easter receiving two doodles in twenty-five years against annual Holi and Tu B'Av, and
that criticism lands on the institution rather than the designers. VS Code's Santa-hat episode ran the
same way in reverse: the hat drew a religious objection, its removal drew a far larger backlash, bot
brigading, and a locked repository.

Two further findings turned the same corner. **The UW System Office of General Counsel publishes
guidance on holiday displays** — a Christmas tree is treated as secular and permissible; a nativity
scene or a menorah may appear only within a larger presentation serving a secular purpose. And
**UW–Madison's own Our Shared Future heritage marker** states the campus occupies ancestral Ho-Chunk
land and that "decades of ethnic cleansing followed," which settles Pilgrim imagery for November before
anyone opens a drawing tool. Neither is a design constraint discoverable by looking at the interface.

**Fix:** three changes to the specification, all made before any second theme was drawn. Each theme
carries a **presented name** distinct from its slug where the safer framing exists — `christmas` is
presented as *Winter*, `easter` as *Early spring*. The theme whose entire popular visual vocabulary is a
documented ethnic caricature (St Patrick's: "Stage Irish," three centuries, simian caricature in
Victorian cartoons) is marked **blocked on a decision** with a recommended alternative rather than
scheduled. And the list itself is written up as an open question for the owner, with the evidence, in
the project README.

**Principle:** For anything an institution publishes on a calendar — themes, greetings, observances,
holiday displays — the SET is a governance decision and only the execution is a design decision. Find
the institution's own governing documents first: a legal office's display guidance, a land
acknowledgement, a health service's data. They are not discoverable from the artefact, they outrank
taste, and they usually settle several questions at once. Then put the choice of set in front of the
owner as a decision with evidence, before any of it is built — because the omissions will be read as the
statement, and that reading arrives after launch.

### Observation 278: a key that changes when the thing it keys does not is not a key — three times in one check

**Skill:** audit-rig

**Issue:** A layout-parity check compares every element's rectangle with a decorative layer off and then
on, and asserts nothing moved. It keyed each rectangle by the element's index in
`document.querySelectorAll("body *")`. The layer inserts three host elements at the START of `<body>`,
so every index after them shifted by three: key n in the first pass and key n in the second named
different elements. The check reported **2,524 of 2,524 rectangles moved** when not one had.

Keying by a DOM path instead fixed 511 of them and left 9. Those 9 were on one route, because the layer
also inserts a settings card into `<main>`, and the path's sibling index had the same defect one level
down. Excluding hosts from the index fixed the first; excluding the settings card fixed the second. A
third pass then found a handful of footer rectangles genuinely shifted — by the pause control being
added to their row, which is a control doing its job and belongs in a separate count.

**Fix:** the key is a DOM path whose sibling index is computed over siblings **with the layer's own nodes
filtered out**, so a path names the same element whether the layer is mounted or not. The controls'
cost is measured and reported on its own line rather than folded into the decoration's number.

**Principle:** When a check compares two states of a page, the identity function has to be invariant
under the difference being tested. An index into a live NodeList is not — anything the change inserts,
anywhere earlier in the tree, renames everything after it. Build the key from a path that skips the
nodes under test, and when the first fix leaves a smaller failure, check whether it is the same bug at
another depth before believing it is a different one.

### Observation 279: `pkill -f <pattern>` matches the shell that is running the pkill

**Skill:** badger-intranet-framework

**Issue:** Three times in one session a command of the shape
`cd dir && pkill -9 -f verify_prairie; python3 - <<'PY' ... PY` silently did nothing — the patch never
applied, the file was unchanged, and the next step ran against stale code. The pattern `verify_prairie`
appears in the shell's OWN command line, so `pkill -f` matched the shell and killed it before the
heredoc ran. It looks exactly like a heredoc that failed to write.

**Fix:** never pass `pkill -f` / `pgrep -f` a pattern that occurs in the command line you are typing.
Either match on something narrower that only the target has, or enumerate and filter:
`for pid in $(ps -eo pid,args | awk '/[v]erify_prairie/ {print $1}'); do kill -9 $pid; done` — the
bracket trick keeps the awk pattern from matching itself.

**Principle:** A process-matching command is evaluated against a table that includes the process running
it. Any `-f` pattern is therefore self-matching by default, and the failure is silent and looks like an
unrelated bug in whatever came next in the chain.

### Observation 280: a construction rule and a subject can be incompatible, and the rule wins

**Skill:** badger-intranet-design

**Issue:** A theme built on one structural rule — every angle is 60°, 90° or 120°, no curve in any
ornament, taken from a Frank Lloyd Wright building's own module — needed a sandhill crane in flight for
one slot. The crane was the best subject the research turned up: it carries a recovery story rather than
a joke, and its recognition is unusually crisp (neck fully extended forward, legs trailing straight back,
one long horizontal — a heron flies with its neck folded).

It could not be drawn under the rule. Attempt one gave it an up-chevron and a down-chevron springing
from the same two points on the back; photographed at full size they met at both ends and the figure
read as **a diamond on a stick**. Attempt two opened the V and swept it back; it read as an arrowhead on
a line, and at half size as the letter K. A bird in flight is defined by wings that SWEEP, and a
straight-line-only wing is a gable.

**Fix:** cut the crane and put the theme's existing motif in the slot at a third of the size, which is
also what the art-glass rule the theme is built on actually says — one motif per building, repeated
throughout it. Two figures were cut in the same review; the other was a border that photographed as a
sawtooth. The theme kept three strong pieces instead of five with two that needed explaining.

**Principle:** When a subject will not come out under the project's construction rule, the rule is what
survives — a house style is only a style because it is not negotiated per object. Budget two attempts,
then cut. And record the failure in the file where the shape used to be, with what it looked like both
times, so the next person does not spend the same two attempts on the same incompatibility.

### Observation 281: check what the project already owns before designing the thing it already has

**Skill:** badger-intranet-design

**Issue:** A "nod to Madison" visual treatment for the intranet was designed from scratch three times and
rejected three times. Round one was Frank Lloyd Wright's diamond grid, staghorn sumac and glacial
drumlins — every piece researched, sourced, defensible, and meaningless to a student. Round two was
flamingos and a map of the isthmus, drawn from scratch. Round three put those flamingos on a hill along
the footer.

**All three rounds were built BESIDE a system the project already had.** `repo/assets/img/` held eleven
Madison landmark line drawings in a settled house style — thin single-weight red line, flat elevation,
no fill — and `components.css` already defined where they go: an item watermark at 100px and a page
watermark at 360px. One of the eleven, held in reserve, was **a pair of pink flamingos**. The subject of
round two was already drawn, in the right style, sitting unused in the repo.

Nothing surfaced it because nothing was looked for. The research brief that finally found it was written
only after the second rejection, and it opened by reporting the existing assets before answering
anything that had been asked.

**Fix:** the work moved out of the theme layer entirely and into the design system — a new drawing in
the existing set's format, and a document recording which of the eleven pass a "can a student name it"
test, which five are retired, and what the trademark position permits. The theme was deregistered.

**Principle:** Before designing a new visual system for a project, inventory what the project already
ships — assets, tokens, the rules that place them — and ask whether the work is a NEW system or a
correction to the one that exists. The correction is almost always the better answer: it is smaller, it
is cohesive by construction, and it cannot look bolted on. And when an owner says a new thing is not
cohesive with an existing design, treat that as evidence the existing design already contains the
answer, not as a request to try harder at the new thing.

### Observation 282: a scene is not an interface element, whatever it is a scene of

**Skill:** badger-intranet-design

**Issue:** Five small flamingos drawn walking up a sloping line along the foot of every page — Bascom
Hill and the 1979 prank that made the flamingo Madison's official bird. The subject was right, the
drawings were in the site's own style, the placement used a line the site already draws, and every
figure's foot landed on the slope by computation rather than by eye. The judgement was: *"the flamingos
on the line don't really make sense, that just seems out of place."*

The defect is not the subject or the craft. It is that the thing was a **scene** — a small picture with
its own ground plane, its own horizon and its own narrative — parked inside an interface that has none
of those. A scene depicts somewhere else. Wherever you put it on a page, it is pasted on, because it is
not made of the page.

**Fix:** what survived was marks that use a device the interface already has. A watermark is not a scene:
it answers "where am I" and it is understood as a mark, not as a depiction. A single figure at an empty
state is not a scene either — it occupies a place the layout already leaves for one figure.

**Principle:** Decorating an interface means adding MARKS, not PICTURES. A mark belongs to the surface it
is on; a scene belongs to the world it depicts. The test before drawing anything: does this have its own
ground plane, its own horizon, its own implied space? If it does, it is a scene, and it will read as
pasted on however well it is drawn and however carefully it is placed.

### Observation 283: a finished audit's items die in the audit folder — three days after the report shipped, the queue named none of them
**Status:** ACTIONED
**Date:** 2026-09-07
**Skill:** badger-intranet-framework
**Type:** gap
**Issue:** The 4 September penetration test closed its three P1 findings — all three verified live on 7 September — and wrote four remaining items with the owner's rulings attached into `docs/audit/2026-09-04/pentest/WORK-ITEMS.md`. Three days and 34 observations later, `grep -ciE "PT-1|PT-2|PT-3|PT-4|pentest|penetration" QUEUE.md docs/WORK.md` returned 0 for both, and no file outside the pentest folder named the report. Nothing was lost — the file was intact — but the items were invisible to every build session, because a build session reads `QUEUE.md` and never opens `docs/audit/`. The report's own closing line said "fold it into either one by hand", and by hand meant by nobody.
**Principle:** an audit is not delivered when its report is written; it is delivered when its open items are in the file the next builder actually opens. Where a pass produces items it cannot fold itself (a concurrent build, a locked file), the fold is the pass's LAST step or its first item — never a sentence of advice at the foot of a document.
**Resolved 2026-09-13 (ACTIONED):** badger-intranet-framework SKILL.md iron rule 15 — an audit is delivered when its open items are in `QUEUE.md`, the file the next builder opens; where a pass cannot fold its own items, the fold is that pass's LAST step or its first item. Pre-flight line added.
### Observation 284: "the secret is still set" and "the secret is readable" are two findings, and only the second one is the exposure
**Status:** ACTIONED
**Date:** 2026-09-07
**Skill:** badger-intranet-framework
**Type:** defect class
**Issue:** SEC-004 sat open from 28 August as "whether `BOOTSTRAP_SECRET` is still set in production is unknown to this audit" — framed as a presence question because no audit had an environment reader. When one became available, presence was the smaller half: the variable was set on 30 July AND carried `is_secret: false`, so a single read-only API call returned its plaintext value. In the deployed code that value unlocks a 900-character stack trace on any thrown error (`api.mjs:1190-1193`). The site's own `bootstrap` action is capped at two accounts and so was inert, which is exactly why the finding had been carried as low-urgency. Deleted 7 September; `WALL_NOTES_URL` is the only remaining variable and is correctly `is_secret: true`.
**Principle:** for every stored secret, ask two questions and record two answers — does it still exist, and can it be read back. A platform that returns a value in cleartext to any reader with project access has made an inert key into a live one, and the flag that decides this is per-variable, so one being right says nothing about the next.
**Resolved 2026-09-13 (ACTIONED):** badger-intranet-framework SKILL.md iron rule 16 — for every stored secret, ask and record two answers: does it still exist, and can it be read back. Only the second is an exposure, and the flag is per-variable.
### Observation 285: a cache refresh wrote a row into the permanent change log, once per page view, against whoever happened to be looking
**Status:** ACTIONED
**Date:** 2026-09-07
**Skill:** badger-intranet-framework
**Type:** defect class
**Issue:** `wallNotes` (netlify/actions/content.mjs) caches the Wall of Support for ten minutes and stored it with a plain `kvSet`. That was the only write on the path, so the router's `writesSeen()` counted it and `editlog.record()` wrote a row — "Wall notes", attributed to whichever member opened Home in the first request after the cache went stale. Nineteen were in the live change log when this was found, four of them against ordinary members who had done nothing but look at a page. Iron rule 5 says a flag is written when somebody ACTS, never when something is merely SHOWN, and `db.mjs`'s own `asMaintenance` header already names this exact failure for the events-image sweep and instructs that "anything else that starts writing on a read has to make the same declaration". The Mock answers `wallNotes` with no `put()` and so wrote nothing — the two halves disagreed and the server was the wrong one, which inverts the usual assumption that the Mock is the sloppy half.
**Principle:** a handler that takes no input cannot be recording something anybody stated, so anything it writes is housekeeping and must declare itself. `async run()` with no `body` and no `session` is the signature to grep for, and it is now asserted in `ops/p5_editlog.mjs` over every action in `netlify/actions` rather than kept as a list — exactly one handler matches, and it is the one this was found on.
**Resolved 2026-09-13 (ACTIONED):** badger-intranet-framework SKILL.md iron rule 9, new sub-bullet — a handler with no `body` and no `session` is recording nothing anybody stated, so whatever it writes is housekeeping and must declare itself. Pre-flight line added.
### Observation 286: the most consequential write on the site was the one the write counter could not see, because the counter read only the first fragment of the template
**Status:** ACTIONED
**Date:** 2026-09-07
**Skill:** netlify-backend-local-first
**Type:** defect
**Issue:** `noteStatement()` in `netlify/lib/db.mjs` decided whether a statement modified anything by testing `strings[0]` alone, and said so in a comment: "`sql` is called as sql`INSERT INTO …`, never with the verb in an interpolated value." True of 62 of the 63 write statements in `netlify/`, and false of `restoreWritePeople()` — `WITH src AS (SELECT * FROM jsonb_to_recordset(${…}) …), up AS (INSERT INTO people …) DELETE FROM sessions …`, whose first fragment ends inside the CTE and carries no verb at all. So the roster half of a site restore — every person's tier and active flag rewritten, and the sessions of everyone whose permission changed deleted — counted as zero writes, `writesSeen()` stayed false, and `editlog.record()` returned 0 without a row. Found by enumerating every `sql\`\`` template and testing it against the file's own regex, not by a failing test: the restore suite passes 96 checks and asserts nothing about the log.
**Principle:** a comment that states the assumption a piece of code depends on is a claim about the whole tree, and it is checkable — so check it rather than reading it. Where a mechanism decides something for every caller, enumerate the callers and run the mechanism's own predicate over them; the one that fails is not a corner case, it is the one nobody wrote a test for.
**Resolved 2026-09-13 (ACTIONED):** netlify-backend-local-first SKILL.md, new section “A comment is a claim, and a redaction has a reach” — where a mechanism decides something for every caller, enumerate the callers and run its own predicate over them. Pre-flight line added.
### Observation 287: two menu entries carried one label for a second time, and the file that names the first case is the file it happened in
**Status:** ACTIONED
**Date:** 2026-09-07
**Skill:** badger-intranet-design
**Type:** defect class
**Issue:** `editlog` (title "Change History") and `changelog` (title "Version History") both declared `nav: "Changes"` and both sit in the system group. `nav` is read in exactly one place — `adminSearchDestinations()` — so the collision surfaced only in Find in Admin, where typing "change" returned two rows reading "Changes" and going to different screens, with nothing on either row to tell them apart. Measured across all 23 admin panes: the only duplicate. `repo/assets/js/app.js` already carries a note on the `person` pane describing the identical defect from 3 August 2026 in its own words — "two menu entries, one label, different screens" — and the note did not stop the second one, because a note is not a check.
**Principle:** a defect the codebase has already met and written a paragraph about is the one most worth a mechanical check, not the one least worth it. The paragraph proves somebody understood it; only the check proves the next person did. Now `gates/rules.mjs` RULE 5, static over `ADMIN_PANES`, with a parsed-pane floor so a changed shape fails loudly instead of passing on zero rows.
**Resolved 2026-09-13 (ACTIONED):** badger-intranet-design SKILL.md, new section “Admin panes — one label per destination” (unique `nav` across `ADMIN_PANES`, `gates/rules.mjs` RULE 5 with a parsed-pane floor) + pre-flight; the general principle — a defect the codebase has already written a paragraph about is the one most worth a mechanical check — is audit-rig §1 law 2.
### Observation 288: the calibration found two bugs in the checks written the same hour, and one of them was measuring nothing at all
**Status:** FOLDED
**Date:** 2026-09-07
**Skill:** audit-rig
**Type:** method
**Issue:** Four new assertions were written for the two log defects above and each was calibrated by breaking what it guards. Two failed their own calibration. The zero-input-handler check reported `fieldRegistry` — a pure read — because the handler body it slices includes the prose paragraph above the next handler, and that paragraph contains the words "reads as an update and"; comments now come out before the body is tested. Worse, the write-statement scanner used `UPDATE\s+[a-z_]` with a trailing `\b`, so the boundary had to fall between the "k" and the "v" of "kv": every UPDATE statement in the tree was read as a SELECT and skipped without being examined. The count moved from 63 statements to 78 once fixed. Both bugs were invisible in the passing run — the checks printed `ok`.
**Principle:** a check that has not been run against a deliberate break has not been shown to measure anything, and a green result is the weakest possible evidence that it does. Calibrate every new assertion the hour it is written, and assert the population it walked — a floor on the number of handlers or statements found — so a pattern that stops matching fails instead of passing on an empty set.
**Resolved 2026-09-13 (FOLDED):** an instance of two laws audit-rig already holds — “A check that has never failed is not evidence.” (§1 law 2, which requires the calibration in the same edit as the check) and “A check prints its corpus size, always.” (§1 law 1, the population floor this entry asks for). Both quotes verified verbatim against the live SKILL.md. No separate action owed.
### Observation 289: withholding the whole request because one field was a password cost the log the only fact its reader wanted
**Status:** ACTIONED
**Date:** 2026-09-07
**Skill:** netlify-backend-local-first
**Type:** defect
**Issue:** `editlog.record()` decided "did this action write the credentials or sessions table" and, if so, replaced the ENTIRE request body with one sentence — "this action set a password, so what was sent is not stored". Nicholas, reading the live log: "if a new password is uploaded all of the other details should get wiped, it should just be the password that gets redacted." Two costs, and the second was invisible. A roster import that reset one password stored nothing about the import. And `sessions` was in the test only because changePassword also ends open sessions — but `adminSetTier` updates the session row deliberately, so that a permission change does not wait six hours, and `adminSetActive` deletes it: a promotion to super therefore logged the label, the person's address, and NOT WHAT THEY WERE PROMOTED TO. Making the write counter see restoreWritePeople's CTE (INT-286) would have extended the same erasure to the roster half of every site restore.
**Principle:** a redaction rule is scoped to a VALUE, not to a request. Decide by shape at the value — a string is a thing a password could be and goes, a boolean and a number are not and stay — and narrow the trigger to the table the secret actually lives in, because every table the action happens to touch alongside it is information deleted for nothing. The reach of a safety rule is a design decision that needs its own evidence, and a rule that erases more than the secret is not safer, only quieter.
**Resolved 2026-09-13 (ACTIONED):** netlify-backend-local-first SKILL.md, same section — a redaction rule is scoped to a VALUE, not to a request; decide by shape at the value and narrow the trigger to the table the secret lives in. Pre-flight line added.
### Observation 290: rows had a name for the kind of thing that changed and no words for what changed
**Status:** ACTIONED
**Date:** 2026-09-07
**Skill:** bss-intranet-copy
**Type:** gap
**Issue:** The change log row is a label, a target and a block of JSON, with a summary between them that almost nothing filled: most handlers set no `_log.summary`, and eighteen actions that write had no entry in `LABEL` at all, so `labelFor()` fell through to a de-camelling of the function name — the live log read "Accept notice", "Save weekly meeting", "Hide event", "Snapshot site", "Rollback events", "Tidy roster". True, terse, and written in the code's vocabulary rather than the screen's. Nicholas: "have the log messages also be more user friendly, and more system like." Fixed by finishing the label map for every writing action, and by deriving the missing summary from the request's FIELD NAMES — never a value, which is what makes it safe to run over a body this file is otherwise careful not to store: "Changed name, role level, directorate and 2 more".
**Principle:** where a display name is derived from a code name, the derivation is the default and the map is the exception list — but the exception list has to be FINISHED, because a fallback that reads acceptably is the one nobody notices is unfinished. Derive from what the request carried rather than asking every handler to describe itself: a rule at the one place the row is written covers the action somebody adds next year, and thirty-three handlers each remembering to pass a summary do not.
**Resolved 2026-09-13 (ACTIONED):** bss-intranet-copy SKILL.md under “Terminology — one name per function” — where a display name is derived from a code name the derivation is the default and the map is the exception list, which must be FINISHED; derive a row's description from the request's FIELD NAMES at the one place the row is written. Pre-flight line added.
### Observation 291: the check written to stop a defect shipped with the same defect inside it, and only an adversarial review found it
**Status:** ACTIONED
**Date:** 2026-09-08
**Skill:** audit-rig
**Type:** method
**Issue:** RULE 5 in `gates/rules.mjs` was written to catch two Admin panes sharing a nav label. Its pattern required a literal `, nav:` immediately after the title, and three of the twenty-three panes — `backup`, `yearsetup`, `notice` — declare theirs on the next line. So the rule silently compared those three by their TITLE, and a future pane labelled "Restore Points" would not have been flagged. It was calibrated the hour it was written, and the calibration passed: the break used `editlog`, whose nav is on the same line, so the case proved the pattern on the shape it already handled. An external six-lens review of the commit reproduced it by running the gate's own regex against the real file and printing what it captured.
**Principle:** calibrate a pattern-matching check on the shape it is WEAKEST on, not the shape you wrote it against — and assert the population it matched, not only that it matched something. `13 of 13 nav labels captured` is a claim a drifting file can break loudly; `no duplicates found` is a claim a broken pattern satisfies perfectly. Every static check now owes two numbers: what it found, and how many there were to find.
**Resolved 2026-09-13 (ACTIONED):** audit-rig SKILL.md §1 law 2 — calibrate a pattern-matching check on the shape it is WEAKEST on, and assert the population it matched: every static check owes two numbers, what it found and how many there were to find.
### Observation 292: three comments written in one sitting described code that changed later in the same sitting
**Status:** ACTIONED
**Date:** 2026-09-08
**Skill:** netlify-backend-local-first
**Type:** method
**Issue:** One commit carried three comments that were false about the code beside them. A paragraph said the write-counter fix "made it register `people` and `sessions`, so a site restore now trips this branch" — both halves wrong: `WRITE_TABLE` has no `g` flag and registers one table per statement, and the branch had been narrowed to `credentials` alone *later in the same commit*. A LABEL comment said "every one of these writes, so every one of them produced rows" while including `bootstrap`, a public route the router never gives a session, so its row can never exist. A suite comment said a duplicated regex was "compared to it below" when nothing below compared it. Each was true when written and falsified by an edit made an hour later; none was re-read against its final neighbour.
**Principle:** a comment is a claim about the code beside it and ages the moment that code moves, so the last pass before a commit re-reads every comment the commit ADDED against the file's final state — not the state it was written against. Where the claim is mechanical ("this registers X", "this is compared below"), it is checkable in a one-liner or an assertion; prefer making it true to describing it, and grep the diff's own `+` comment lines rather than trusting memory of what they said.
**Resolved 2026-09-13 (ACTIONED):** netlify-backend-local-first SKILL.md, same section — re-read every comment a commit ADDS against the file's final state, not the state it was written against; grep the diff's own `+` comment lines. Pre-flight line added.
### Observation 293: the Mock accepts a title the server strips to nothing, and no gate can see it
**Status:** OPEN
**Date:** 2026-09-13
**Skill:** badger-intranet-framework
**Type:** defect class
**Issue:** Calibrating the new title-or-text rule for `adminPostAnnouncement`, eight cases agreed across both halves and a ninth did not. The server runs `plain(body.title, 120)`, which strips tags and stray angle brackets before trimming, so a title of `<b></b>` becomes `""` and the post is refused. The Mock runs `String(p.title || "").trim()`, which strips nothing, so `<b></b>` is truthy and the announcement posts. **This is not new and was not introduced by the 13 September change** — the Mock has never stripped tags from the title, and the disagreement only became visible because the guard was being calibrated against the server's own transform for the first time. `gates/parity.mjs` compares shapes and tiers and cannot see it: both halves take a title, both answer `ok`, and they disagree only about what a particular VALUE means. The same is now true in the other direction for `html`, which both halves strip identically — that half was fixed in the same edit.
**Principle:** when two halves must agree on a rule, they have to run the same TRANSFORM, not merely the same test. A guard written as `!x` in one half and `!strip(x)` in the other is a values disagreement wearing identical shapes, and the only thing that surfaces it is a calibration that runs both predicates over the same inputs and compares them pairwise. Write that comparison at the moment a shared rule is edited, not after somebody reports a post that worked in the preview and failed live.

### Observation 294: my calibration's EXPECTED column was the thing that was wrong, and it reported a mismatch in working code
**Status:** OPEN
**Date:** 2026-09-13
**Skill:** audit-rig
**Type:** method
**Issue:** The first run of the announcement calibration printed `1 MISMATCH` on the case `title="<b>T</b>", html=""` — server `true`, Mock `true`, `want=false`. Both halves agreed and both were right: the rule is "a title or some text", and `<b>T</b>` carries a title whichever way it is read. The `want` I had typed was simply wrong. Had I read the FAIL line as a verdict on the code rather than on the test, the next move would have been to change working code to satisfy a mistaken expectation — and the change would have shipped green, because the calibration would then have passed.
**Principle:** a calibration has two claims in every row, the predicate and the expectation, and a red row does not say which of them failed. Before acting on a mismatch, re-derive the expectation from the rule in words and check it against the row — the cheapest tell is a row where both implementations agree with each other and disagree only with you, because two independent halves agreeing is stronger evidence than one hand-typed value. State the rule in the test file in a sentence, above the cases, so the expectation can be audited against something other than memory.

### Observation 295: I proposed retiring five drawings without reading the code that draws them, and three of the five identify a directorate
**Status:** OPEN
**Date:** 2026-09-13
**Skill:** badger-intranet-design
**Type:** method
**Issue:** I applied a "can a student name it" test to the 11 Madison landmark drawings and recommended retiring five. Measuring `repo/assets/js/app.js` afterwards: `LINK_TEAM` maps seven of them to directorates as the per-team watermark, three of those seven (sciencehall, carillon, observatory) were on my retire list, and removing them would have broken the ownership map that is the whole point of the set. Worse, the premise was already answered in the code I had not read — `signinLandmarks()` captions every drawing with its own name, and its comment says "THE BUILDING NAMES ITSELF underneath — which is how the icon set teaches itself". The nameability problem I proposed to solve by deletion had been solved by captioning before I arrived.
**Principle:** before proposing to remove any asset, grep the tree for every consumer of it and list them, because an asset's job is written where it is used and never in the folder that holds it. A removal proposal with no consumer list is a guess. The same grep also finds the design problem already solved — when a set has an obvious weakness, read the consuming code before assuming nobody noticed.

### Observation 296: I added a file to a set of twelve without measuring the twelve, and it failed three properties the set holds unanimously
**Status:** OPEN
**Date:** 2026-09-13
**Skill:** badger-intranet-design
**Type:** method
**Issue:** `flamingo-red.png`, drawn 6 September, measured 13 September against the eleven originals: 960x480 where every other file is 480x240; 100% opaque with a white background where every original is 85-93% transparent with a corner pixel of `rgba(0,0,0,0)`; and 65.3% of ink runs within +/-1 of its modal stroke against 78.7-92.6% for the set. The drawings are painted as watermarks onto cream and coloured cards, so an opaque white PNG paints a white rectangle over the card. `docs/MADISON-LANDMARKS.md` — which I wrote in the same session — already said "no fill, 480x240" at step 3. Every one of the three failures is a numeric property of files that were sitting on disk the whole time, and none of them needed an eye to catch.
**Principle:** before adding an asset to an existing set, measure the set and write the numbers down first — canvas size, transparency, modal stroke, stroke consistency — then measure the candidate against them. A style described in words ("thin single-weight red line") passes anything; the same style as a table of measured ranges fails the wrong file in one line. Consistency is measurable as the share of ink runs within one pixel of the drawing's own modal stroke, and a drawing that "looks low effort" is usually failing that number rather than its proportions.

### Observation 297: the research came back with a headline number that was three times wrong for the target, because the corpus was a different class of artefact
**Status:** OPEN
**Date:** 2026-09-13
**Skill:** badger-intranet-design
**Type:** method
**Issue:** Asked to research line-art best practice, I measured 70 Noun Project icons and four icon systems and came back with "line icons sit at 3.0-3.5% of canvas; Lucide/Feather/Tabler at 8.33%". Both figures are right about icon systems and both are wrong here: this site's landmark drawings measure 0.49-1.30%, because they are detailed architectural elevations seen at watermark size, not 100x100 pictograms. Applying the researched number would have made every drawing three times too heavy. What did transfer was the rule *structure* — one weight held everywhere, a stated minimum gap, a named consistency bar — and the bird construction pattern, which matched what the drawing work had already reached independently.
**Principle:** when research returns a number, measure the local artefact against it before adopting it, and state which class the number was measured on. Import the structure of an external standard and derive the values from the tree being worked in — a figure from a corpus of a different class is a plausible-looking wrong answer, and it arrives with more authority than the local measurement it would overwrite.

### Observation 298: seventy-one assertions live on one machine and in no git history, gitignored on purpose
**Status:** OPEN
**Date:** 2026-09-13
**Skill:** badger-intranet-framework
**Type:** risk
**Issue:** `season-tools/` holds `verify.mjs` (45 assertions), `verify_prairie.mjs` (26) and three build scripts. It was added to `.gitignore:182` on 11 September as a deliberate ruling, commented "the seasonal layer's preview builder, its verifiers and their saved verification". The reasoning is sound for build artefacts; the effect is that the only executable record of what the seasonal layer is required to do exists on one laptop, outside version control, where `git clean -xdf` removes it unrecoverably. Separately, all five scripts name `repo/assets/themes/`, which stopped existing on 10 September when the theme tree moved — so none of them runs today either.
**Principle:** an ignore rule that covers a folder covers the assertions in it. When ignoring a tools folder, separate the generated output from the checks — ignore the transcripts and the built previews, track the verifiers — because a check outside version control is a check that can vanish without a commit recording it. And when a subject tree moves, grep every tool for its old path in the same commit: a tool that names a path is a claim about the tree and rots exactly like a document's.

### Observation 299: git cannot switch a branch without permission to delete, and the recovery is to make the index match the target tree first
**Status:** OPEN
**Date:** 2026-09-13
**Skill:** badger-intranet-framework
**Type:** method
**Issue:** Working on the repo through a bridge that refuses `unlink`, every git operation that REPLACES a file failed: `git checkout <branch>` left the working tree half-switched, `git checkout -- .` errored on two files, and `.git/index.lock` and `.git/HEAD.lock` survived every command and blocked the next one. The commit itself succeeded — writing new objects needs no delete — so nothing was lost, but HEAD ended up on `main` with the branch's content sitting as uncommitted modifications, and neither direction would move. What unstuck it: `git add -A` so the INDEX matched the target branch's tree exactly, after moving the one file whose presence differed. With index and target identical the checkout had nothing to unlink and completed instantly.
**Principle:** in an environment where deletion is refused, treat git as append-only: commits and new files work, checkouts and restores do not. Before switching branches, make the index equal the target tree (`git add -A`, having moved any file the target does not have), so the switch writes and deletes nothing. Move stale `.git/*.lock` files aside rather than expecting git to clear them, and check for one before every git command rather than after the failure. Do the branch switch BEFORE making the changes, never after — a branch created and committed on at the end of a session is a branch you may not be able to stand on.
### Observation 300: the treatment was present, correct and deployed, and the complaint was still true
**Status:** OPEN
**Date:** 2026-09-13
**Skill:** badger-intranet-design
**Type:** method
**Issue:** The brief said "make the Resources filter popup glass" and named deployment drift, caching, cascade order and an incomplete inventory as the likely causes. All four are wrong. `.rf-pop` is in the glass list at `components.css:3287`, wins its cascade on source order, renders `color(srgb 1 1 1 / 0.88)` with `blur(14px) saturate(1.3)` in a real build, and the rule is in the DEPLOYED sheet — `home.badgersupports.org/assets/v/v376fcbde63e6/css/components.css:1460`. Measured: a black plate behind the panel moves its centre pixel 253 -> 224, 29 channel steps against the 30.6 that alpha 0.12 predicts. The glass composites exactly as designed. It reads solid because what sits behind it is `li.card.rs-card` at rgb(255,255,255) on a page at rgb(250,247,242) — 12% of a five-step difference. Dropping the dial from 88% to 48% moves the panel 253 -> 243 over that ground: ten steps across a forty-point alpha change, still invisible, while the same drop takes a dialog's contrast over its scrim from 8.96:1 through the 4.5:1 floor between 64% and 56%.
**Principle:** a translucency defect is a claim about TWO surfaces. Measure the panel and the ground behind it before concluding the panel is wrong — sample what `elementFromPoint` returns under the panel with the panel hidden, and composite it against a known plate. A treatment that is present, correct and invisible is fixed by changing the ground, never by adding a second rule; and the dial's headroom is set by the WORST ground it must stay legible over, not by the one being complained about.

### Observation 301: the outcome was right, the mechanism was wrong, and only the control case showed it
**Status:** OPEN
**Date:** 2026-09-13
**Skill:** audit-rig
**Type:** method
**Issue:** I reproduced the reported Events defect in a rendered build and wrote it up as "pressing Month from the Weekly Meetings list silently deselects Weekly Meetings" — the Month layer chips do read `Weekly Meetings=false` after the click, and `page()` at `pages/events.js:3665` really does reset `S.chip` and `S.view` to literals with a one-use `PENDING` putting one of them back. An adversarial verification pass ran the control I had not: turn the Weekly layer ON in Month first, go to `#/events/weekly`, press Month — it comes back TRUE. Nothing is deselected. The Month layer defaults off and is preserved across the navigation; the List chip and the Month layer are two states that never communicate. Same class of error on the Forward claim: I said Forward fails to reconstruct the combined state, implying a history bug, when the view mode is never in the address at all, so `#/events` renders List whatever you did before.
**Principle:** "X is off after the action" and "the action turned X off" are different claims and only a control run separates them. Before naming a mechanism, set the destination state to the OPPOSITE of its default and repeat the action: if the value survives, the bug is that nothing carries it, not that something clears it. The fix can be identical and the sentence still be false — and a written mechanism is what the next reader greps for.
### Observation 302: the new assertion measured nothing for three states and printed a tidy line saying so
**Status:** OPEN
**Date:** 2026-09-14
**Skill:** audit-rig
**Type:** method
**Issue:** G10 was added to `gates/glass.mjs` to check that base.css's three preference blocks actually reach every surface they name. It reused `SURFACES`, the list G8 probes — which is declared `const` inside G8's own block. Two blocks later it is not in scope, so every `page.evaluate` threw `ReferenceError`, the `catch (e) { rows = null; }` swallowed it, and the gate printed three well-formed findings reading "the preference state could not be emulated, so it measured nothing — which is not a pass." That sentence is true and it is also the wrong diagnosis: nothing was wrong with the emulation. I spent a cycle looking at CDP before reading my own scope. Fixed by hoisting the list to module scope (one list, one place) and by printing the caught error's message in the finding.
**Principle:** a catch that turns an exception into a DOMAIN-SHAPED finding is worse than a crash, because the finding reads as a measurement. Every catch in a gate prints the error it caught. And when a new assertion reuses an existing list, prove it can SEE the list before trusting a pass: run it once against a case you know must fail, and only then believe a clean run.

### Observation 303: the preference block named fourteen surfaces and reached eleven
**Status:** OPEN
**Date:** 2026-09-14
**Skill:** badger-intranet-design
**Type:** defect
**Issue:** `base.css`'s forced-colours block lists every glassed surface and gives each `border: 1px solid CanvasText`, with a comment saying a translucent panel without it is "an unbordered rectangle of Canvas over Canvas — invisible". Measured through CDP media emulation on 14 September: it reached eleven of fourteen. `.dlg` lost to `components.css:432`'s own `border: 0` — equal (0,1,0) specificity, later sheet (index.html:173 against :172) — and `dialog.ev-dlg` and `dialog.psg-dlg` lost to their own (0,1,1) rules outright. So the three biggest dialogs on the site rendered as invisible rectangles in Windows High Contrast. The border line was the ONE declaration in the three preference blocks written without `!important`, and the file already documents learning this exact lesson twenty lines up, on the focus ring.
**Principle:** naming a surface in a preference block is not reaching it. Every declaration in a preference override carries `!important` — the override exists precisely to beat the ordinary cascade, and one line without it is a silent hole. Measure a preference block by emulating its media and reading the computed value on the real class list; reading the selector list proves only that somebody wrote the name down.

### Observation 304: a calibration case whose anchor had vanished printed SKIP and scored as a miss
**Status:** OPEN
**Date:** 2026-09-14
**Skill:** audit-rig
**Type:** method
**Issue:** `gates/cal_glass.mjs` mutates components.css five ways and checks the gate catches each. Its G4 case — "the glass spreads to the cards" — anchored on the literal `  .dlg {\n    background: var(--glass-pop);`, the shape of the rule on 12 September when `.dlg` was the only selector on that line. The list grew the same day and that string has occurred zero times ever since. The runner handles a zero-count anchor by printing `SKIP` and not counting a pass, so the calibration could reach at most 4/5 and the one case guarding "glass has not spread to the paper" was never exercised. Nobody noticed, because a SKIP line reads like a note rather than a hole, and 4/5 reads like a score rather than a ceiling.
**Principle:** anchor a mutation inside the thing being tested, not at its head — a member of a list survives the list growing, a head does not. And a case that COULD NOT RUN is a finding, not a note: print it at the same severity as a failure, or the score silently becomes the maximum achievable rather than the maximum.
### Observation 305: the stored half of a control persisted and the live half vanished, which reads as arbitrary
**Status:** OPEN
**Date:** 2026-09-14
**Skill:** badger-intranet-design
**Type:** principle
**Issue:** Links' Board/List switch does two things in one click: it writes `links:view` as a server preference, and it calls `paint()`, which reassigns `$view.innerHTML`. The preference survives to another device. The search box the person had just typed into did not survive the same click — its value lived only on the destroyed node, and `filter()` had written only `.lk-dim` classes and inline display styles onto nodes the same assignment threw away. The expanded "other team" panel went the same way. Measured: "budget" on the board matched 0 of 11 tiles; pressing List gave an empty box and 51 of 51 rows. Resources had the identical shape through a different mechanism — `findViewSet` was handed a stale closure copy of the route, so the search survived in the ADDRESS and vanished from the SCREEN, leaving one URL rendering two different pages. The fix on both was the pattern this codebase already has twice, in `readRows()` for the two admin panes: hold the un-stored state in a closure variable and read it back before every repaint.
**Principle:** a control that BOTH stores a preference and repaints owes the repaint the un-stored state as well. Persisting the deliberate half while dropping the in-progress half is worse than dropping both, because the person sees that the system remembered something and concludes it chose not to remember the rest. Before shipping any control that repaints, list every value on screen that is not in the address and not in a preference, and name where the repaint reads each one back from — "nowhere" is the defect, and it is invisible until somebody is mid-task.
### Observation 306: the database snapshot in the repo was three weeks stale and it had already changed a plan
**Status:** OPEN
**Date:** 2026-09-14
**Skill:** badger-intranet-framework
**Type:** method
**Issue:** The port plan for the header work classified three copy-key cuts as a Migration, on the evidence of `_dbclean/overrides-live.json` — 114 text overrides including all three keys, and `module:links:note` holding an anchor with the real directory URL in it. The plan built a whole rollback story on that: dump before, remove the rows, seed the new key from the live value so a director's edited address was not replaced by a source default. Dumping the live `overrides` row before starting found FIVE text entries and none of them these. The overrides had been cleared between 28 August and 13 September and `overrides-before-clear.json`, sitting in the same folder, is the record of it — the file named `-live` was the one that was not. Direct, not Migration; nothing written, nothing to restore. The filename was the claim and the folder even contained its own contradiction.
**Principle:** a file named `-live`, `-current` or `-latest` is a claim about a moment, and the moment is the one it was written. Read the live source before planning around a snapshot of it, and put the dump command in the plan as a numbered step rather than as a caveat. Where a folder holds both a snapshot and a `-before-` sibling, the pair is evidence that the thing changed at least once and will change again.

### Observation 307: a whole page's copy has never been in the copy index and nothing says so
**Status:** OPEN
**Date:** 2026-09-14
**Skill:** badger-intranet-framework
**Type:** risk
**Issue:** Checked whether the header work's key changes reached `repo/assets/js/copy-index.js` by decoding it rather than grepping it — the keys are encoded in a blob, so a grep for a key name returns 0 for keys that are present, which cost a cycle. Decoded, the three cut keys are correctly gone and the one new app.js key is in. But every `events:*` key is ABSENT, before this work and after: `events:title`, `events:act:add`, `events:chip:weekly`, all of them. The generator's own header says it builds "from app.js and modules/*.json" — `repo/assets/js/pages/events.js` is neither, so an entire page of member-facing copy is invisible to the index the edit layer reads to list strings a director cannot see on screen. Computed keys go the same way: `ed("module:" + m.id + ":title", …)` is absent for the same reason. Not caused by this work and not fixed by it.
**Principle:** when a generated index is the answer to "what can a director edit", the set of files it SCANS is part of its contract and belongs in its own output — a count of entries says nothing about what was never looked at. Assert the sources, not just the total. And an encoded artefact cannot be checked with grep: decode it, or the absence you measure is your own.
### Observation 308: two of the new addresses would have rendered a third address's page
**Status:** OPEN
**Date:** 2026-09-14
**Skill:** badger-intranet-framework
**Type:** method
**Issue:** The Events continuity work put SCOPE and VIEW in the address, which by symmetry gives every scope a month form: `#/events/past/month`, `#/events/signup/month`. Both were in the plan, both were written, both were added to the route manifest, and both passed the render gate — because they render. Rendering them beside `#/events/month` and comparing showed all three drawing the identical grid: `monthItems()` reads `S.layers` and nothing else, which is correct, so a list refinement has no month meaning at all. Three addresses, one page. The render gate cannot catch this by design — its question is "does this address paint", and they do — and the route manifest gate's question is "is every pane addressable", which they are. Dropped both; `past`, `signup` and `hidden` are list-only and pressing Month from any of them gives the ordinary month.
**Principle:** an address is a claim that this page is a different page. When adding addresses by taking the product of two dimensions, render every cell and diff them against each other before committing the grammar — symmetry in the grammar is not the same as meaning in the renderer, and a gate that asks "does it paint" will pass an address that is a synonym. Where a dimension turns out not to apply, say so in the address table itself rather than shipping the cell and letting it look intentional.

### Observation 309: the harness's own reset opened a modal, and every flow after it measured an inert page
**Status:** OPEN
**Date:** 2026-09-14
**Skill:** audit-rig
**Type:** instrument
**Issue:** `gates/roundtrip.mjs` reported four P0 site defects — publishing an event, editing a published event and both announcement picture-link steps — and had done since at least 5 September. None was a site defect. Its `signIn()` clears every `localStorage` key except the demo store, to drop the session between tiers. That also drops the "walkthrough seen" mark, so the first-run tour opened on Home on every run. The tour is a real `<dialog>` opened with `showModal()`, which makes everything behind it INERT: `page.fill('#ann-img-url', link)` returned without throwing and the field still read `""` afterwards, so no validation ran, no preview appeared and no error was written. Fifteen other flows passed through the same overlay because they drive with `page.evaluate` and a programmatic `.click()`, which inertness does not block — so the contamination showed up on exactly the four flows that simulate a person typing, and looked like a defect in those four screens. Measured: `document.querySelectorAll('dialog')` filtered on `:modal` returned `spot-ov` on `#/admin/announce`, with `document.activeElement.id === 'spot-next'`.
**Principle:** a reset in a harness is not neutral — ask what the reset TURNS ON, not only what it clears. Clearing "seen" flags, preferences or session keys re-arms every first-run interruption the product has, and a first-run interruption that is modal makes the page behind it unusable to anything that simulates a real user while leaving programmatic drivers untouched. So a suite that mixes the two will fail on a subset of its flows and read as a defect in exactly those screens. Before reporting a failure from a flow that types, assert the page is reachable: no `:modal` dialog open, no `inert` ancestor. Where the product publishes that state itself — here `<body data-tour>`, written synchronously for this exact question — read it rather than inferring it from a class.

### Observation 310: the reload proved the write and hid the failure that happened after it
**Status:** OPEN
**Date:** 2026-09-14
**Skill:** audit-rig
**Type:** method
**Issue:** With the tour dismissed, the announcement flow passed — and the form was still broken. `app.js`'s announcement submit handler ended with `annHint.className = "muted"; annHint.textContent = ANN_HINT;`, and neither name had been declared since the field's hint became an error slot on 13 September. That threw `ReferenceError` inside the `.then()` of a SUCCESSFUL post, so every line after it was skipped: no "Posted." toast, the picture left sitting in the form, the list underneath never repainted, a banner or pop-up never went up until a reload. The announcement reached storage, so the flow — which submits, reloads and reads storage — found everything correct. Measured in the preview: `ReferenceError: annHint is not defined`, the row present in `bsi_mock_v5`, `#toast` textContent empty, `#ann-list` without the row. A director would have posted it twice.
**Principle:** a round-trip check proves the write and says nothing about the confirmation, and the two fail independently — a handler that persists and then throws looks identical after a reload to one that worked. Assert the SCREEN before the reload as well as the store after it: the message, the list that should have repainted, the field that should have cleared. Where the confirmation is a shared element, clear it first, or the assertion passes on somebody else's message.

### Observation 311: a defensive guard whose comment asserted the condition was already handled
**Status:** OPEN
**Date:** 2026-09-14
**Skill:** badger-intranet-framework
**Type:** method
**Issue:** The eleventh flow in `gates/roundtrip.mjs` closes the walkthrough before driving Links, and its comment reads: "In this run it is already marked seen and closed when this flow starts, so this is a defence rather than a step." Nothing had closed it. It was open from the first flow to the eleventh, and ten flows ran through it. The sentence is why nobody looked: it presents the guard as redundant, so a reader debugging the four failing flows above it has been told, in the file, that the overlay is not the problem.
**Principle:** a comment that asserts the state of the world at the moment the code runs is a claim, and it rots exactly like a path or a count. Two rules follow. Write the guard so it reports when it fires, rather than asserting it never will — a "defence rather than a step" that quietly does real work every run is a measurement nobody is taking. And when a comment says a condition is already satisfied, check it before trusting it: that sentence is what stops the next reader from looking in the one place the answer is.

### Observation 312: the file-commit tool said "written" and wrote the previous version's bytes
**Status:** OPEN
**Date:** 2026-09-14
**Skill:** audit-rig
**Type:** instrument
**Issue:** A new source check was written, committed to the machine through the bridge, run — and the run printed the FIRST version's output. `device_commit_files` returned `{"written":[…],"rejected":[]}` both times, and the second call re-sent the snapshot taken at the first: 344 lines and sha256 `86b68117…` on disk against 387 lines and `c8ab02ab…` in the staged copy, from the same `stagedPath`. Nothing in the tool's answer distinguished the two. The next twenty minutes would have been spent debugging a resolver that was never running. Caught only because the output was missing a line the new version prints — a weaker signal than luck deserves. Writing to a fresh `stagedPath` landed the new bytes.
**Principle:** a transfer tool's success line reports that it accepted the request, not that the bytes on the far side changed. After any write across a boundary — a bridge, an upload, a deploy — read back an identity the content decides, a sha256 or a commit id, and compare it to the one you sent. Never a name, a byte count or the tool's own word. Where the same path may be written twice in a session, assume the second write is the one that silently reuses the first.

### Observation 313: the restore path could not restore, and left his file broken
**Status:** OPEN
**Date:** 2026-09-14
**Skill:** badger-intranet-framework
**Type:** method
**Issue:** To prove a new check really catches the defect it was written for, the defect was put back into `repo/assets/js/app.js` and the check was run against it — the right method. The restore was `git checkout -- repo/assets/js/app.js`, which failed: `error: unable to unlink old 'repo/assets/js/app.js': Operation not permitted`. The device shell cannot delete, and git's restore replaces a file by unlinking it. For about a minute his working copy carried a reintroduced ReferenceError with no record that it did. It was restored by writing the blob back IN PLACE — `git show HEAD:<path> > tmp` then a truncating write — and the sha256 matched the pre-break one exactly.
**Principle:** before breaking anything on purpose, prove the restore on that file first, in that environment. A restore that has not been run is a plan, and the environments this project works in are asymmetric — the mounted folder permits create, write and rename and refuses unlink, which disables `git checkout --`, `git stash`, `rm` and every tool that replaces a file by removing it. The restore that works there is a truncating write from `git show HEAD:<path>`, and the proof is a sha256 taken before the break and compared after. Take that hash BEFORE the break, not after: the value that proves a restore cannot be read from the broken file.

### Observation 314: a preview's own style block lost the cascade in the file he actually opens
**Status:** OPEN
**Date:** 2026-09-15
**Skill:** badger-intranet-design
**Type:** instrument
**Issue:** The card-option preview put its option rules in a `<style>` in `<head>`, after the eight `<link>` lines, so they won every tie. `_fold_preview_solo.py` then DELETED those links and re-inserted the whole of every stylesheet immediately before `</head>` — after that style block. In the linked file option C drew white text on a coloured tab; in the SOLO file he would have opened, `.rk-dir .rk-word{color:#1B5274}` won the (0,2,0) tie and the tab was dark on dark. Two files from one source, rendering differently, neither obviously wrong.
**Principle:** when a build step relocates stylesheets, a preview's own rules go in `<body>`, not `<head>` — that is the only position both the linked and the folded file agree on. More generally: before relying on source order, read where the packaging step puts the other party's rules, and re-render the packaged artefact rather than the source.

### Observation 315: a card modifier written on ::after would have deleted the paper texture
**Status:** OPEN
**Date:** 2026-09-15
**Skill:** badger-intranet-design
**Type:** defect
**Issue:** Two card options painted a shape with `.person-link::after`. `intranet.css:4568-4577` already claims BOTH pseudo-elements of `.person` and `.card` for the grain and fleck layers — `inset:0; z-index:-1; mix-blend-mode:multiply` — so the modifier silently replaced the texture. It rendered as a pale, wrong-coloured triangle rather than as an error, and only looked wrong beside the other options.
**Principle:** `::before` and `::after` on a shared surface class are allocated resources on this site, not free slots. Before writing either on `.card`, `.person`, `.tile`, `.step`, `.rs-card`, `.contact-card`, `.tier-card`, `.signin-card`, `.popup-box`, `table.admin` or `.site-header`, grep the sheet for that selector; where one is taken, add a real empty element and style that.

### Observation 316: a missing `</div>` meant a two-slot row had never once applied
**Status:** OPEN
**Date:** 2026-09-15
**Skill:** badger-intranet-design
**Type:** defect
**Issue:** He reported the Links search box arriving hard against the Board/List toggle. The cause was not spacing: `topRow()` never closed `.page-ctl-main`, so `.page-ctl-side` opened INSIDE it and the browser closed `.page-ctl` at `</section>`. `.page-ctl > .page-ctl-side{flex:0 0 auto}` — written when the row was generalised on 14 September — had matched nothing on this page from the day it was written, and `.page-ctl > .page-ctl-main{flex:1 1 170px}` was sizing a column that contained both controls. A width cap added on top fixed 1280 and pushed the toggle onto a second line at 768.
**Principle:** a spacing complaint about two controls in one row is first a question about whether they are siblings. Read the rendered `parentElement` of both before touching a rule — and when a selector the stylesheet has carried for weeks would obviously have fixed the complaint, assume it is not matching and prove it with `document.querySelectorAll` rather than with a new rule beside it.

### Observation 317: an admin-region copy key reused on a member screen, caught by the build
**Status:** OPEN
**Date:** 2026-09-15
**Skill:** bss-intranet-copy
**Type:** defect
**Issue:** The new roster dropdown reused `app:addperson:not-in-spill` for its blank row, because the words were identical. `ops/build_public.mjs` refused to publish: that key lives in the ADMIN-TEXT region, which the published bundle STRIPS, so the row would have read correctly in every preview and rendered blank on the live site for every director. The build named the key.
**Principle:** the same words are not the same key. Before reusing an existing `edt()` key at a new call site, check which region the key belongs to — `app:addperson:*` and its neighbours are stripped from the member bundle — and give the new site its own key whenever the two are in different regions. A string identical in two regions is two strings.

### Observation 318: a second, unnamed 11px exception on every person card
**Status:** OPEN
**Date:** 2026-09-15
**Skill:** badger-intranet-design
**Type:** defect
**Issue:** `.rk-word` — the EXECUTIVE / DIRECTOR / VOLUNTEER line beside every name on People and on a person's page — ships at `--fs-1`, whose own comment in `tokens.css` reads "11.5px — LEGACY. Below every floor. Do not use in new work." The design record names exactly one 11px exception, `.ev-date .dow/.mon`, and says "Nothing else may use it." This is on 48 cards on the most-read screen on the site.
**Principle:** a type-floor exception that is named in the design record is the only one; find the others by grepping the sub-floor tokens against the tree rather than by trusting the sentence that says there is one. `grep -n 'var(--fs-1)\|var(--fs-3)' repo/assets/css/*.css` is the whole check.

### Observation 319: the one section heading on six pages that was not a heading
**Status:** OPEN
**Date:** 2026-09-15
**Skill:** badger-intranet-design
**Type:** defect
**Issue:** He asked for "Director Team" to be capitalised on the directorate pages. It already was. What was wrong is that `edbh()` returns `<span data-edit=...>`, not a heading, so `.dp-area .dp-sech h2{font-family:var(--font-display);font-size:var(--fs-h3)}` never reached it — it rendered as body text while every other `.dp-sech` head on the same page, all built with `ed(key, text, "h2")`, rendered at 20px in Baloo 2. Six call sites, six pages, one rail each.
**Principle:** when he describes a heading as wrong in a way the words do not explain, compare its ELEMENT against its siblings before its styling. Two helpers that title-case the same string are not interchangeable if one of them emits a span.

### Observation 320: a broken option layer looks exactly like a preview with nothing in it
**Status:** OPEN
**Date:** 2026-09-15
**Skill:** self-contained-preview
**Type:** instrument
**Issue:** An edit to the injected preview layer dropped one closing brace. The script threw at parse, the toolbar never rendered, the decoration never ran — and the page still loaded, signed itself in and drew the site perfectly. It read as "the options did not change anything", which is the same thing a preview with a wrong selector reads as. One round trip to find.
**Principle:** any script injected into a generated artefact is syntax-checked by the injector before it writes — `node --check` is one line and runs in milliseconds. A harness whose failure mode is silence must fail loudly at build time instead.

### Observation 321: a custom property set on a heading is invisible to the element after it
**Status:** OPEN
**Date:** 2026-09-15
**Skill:** badger-intranet-design
**Type:** defect
**Issue:** Five coloured group tabs, each sitting on a 3px anchor rule drawn by `.people-group + .grid{border-top:3px solid var(--grp-hue,var(--charcoal))}`. `--grp-hue` was declared on `.people-group`. A sibling inherits from its PARENT, not from the element before it, so every rule resolved to the charcoal fallback and five differently-coloured tabs all sat on the same dark line. It rendered as a deliberate-looking design, not as an error, because the fallback was a plausible colour.
**Principle:** a custom property crosses only downward. Before reading one in a `+` or `~` selector, ask which element actually declares it; where the answer is "the one before", name the value per case instead. And treat a `var(--x, <plausible>)` fallback as a defect waiting to hide: if the fallback would look fine, the miss is invisible — prove the property resolves with `getComputedStyle` on the rendered element, not by looking at the page.

### Observation 322: a new document is an accretion event, and this repo says so out loud
**Status:** OPEN
**Date:** 2026-09-15
**Skill:** badger-intranet-framework
**Type:** method
**Issue:** Writing `docs/PEOPLE-PORT-PLAN-20260915.md` turned two checks red at once: `make_map` reported it untracked while MAP.md lists only tracked files, and `docs_budget --strict` reported "document(s) at the top level that nothing declares … A document nobody declared is how the last two pile-ups started." Neither is about the document's contents.
**Principle:** adding a document to this repo is three edits, not one — the file, `AUTHORITATIVE` in `tools/docs_budget.py`, and README.md's table — and `git add -N` before `make_map.py` so the map counts it. Run `python3 tools/docs_budget.py --strict` in the same breath as writing it rather than discovering it at the end of a check run.

### Observation 323: a round that cannot run its own suite has not been checked
**Status:** OPEN
**Date:** 2026-09-15
**Skill:** audit-rig
**Type:** method
**Issue:** The 15 September People round shipped three real defects and one stale gate, all four invisible because `npm run check` had never reached its end on that branch. The port plan called three failures "the environment, not the code" and stopped there — which was true of those three and said nothing about the twenty suites that ran after them. Run in the cloud container the next evening, the same tip reported four failures: a `saveMyBio` label in the client and not the server (rule 2, one week after LOG-006 was raised for exactly that class), a registry field the export round trip had never exercised, an address regex starting AT the at-sign so two people at one university read as one, and a check demanding three helper sentences the owner had ordered cut that same day.
**Principle:** name the environment's failures individually and then finish the run; a suite stopped early proves nothing about what came after it, and "three known failures" is a description of the environment, never a verdict on the code. Where a machine cannot finish the suite, move the tree to one that can before calling a round done — and prove a failure is pre-existing by extracting a pristine copy of the tip beside the working one and running the same suites against it, rather than by reasoning about whose edit it looks like.

### Observation 324: one token was both the contrast defect and the halo defect
**Status:** OPEN
**Date:** 2026-09-15
**Skill:** badger-intranet-design
**Type:** defect
**Issue:** He reported two things that looked separate — the marker stripe behind VOLUNTEER was hard to read beside the SPILL pill, and the photo ring "doesn't fit the transparency requirements of everyone else". Both were `--own-spill-tint: #7AAAC6`. Every other directorate's `-tint` is a pale wash (#E7F2EC, #E8F1F8, #FBEEE1 …); SPILL's is a MID blue because it is the panel the white pill sits on. The family already carried `--own-spill-wash: #E7F0F6` and it had one consumer. A whole naming convention had one member that meant something else.
**Principle:** when two visual complaints land in the same message, look for the one token before designing two fixes. And before adding a value to a colour family, check that every existing member means the same KIND of thing at the same weight — a `-tint` that is a panel in one family and a wash in six is a trap that fires wherever code reads the family generically.

### Observation 325: a check that demands a removed feature is arguing with a ruling
**Status:** OPEN
**Date:** 2026-09-15
**Skill:** audit-rig
**Type:** method
**Issue:** `suite_psg` asserted the PSG panel carries one of four explanation sentences. Three of the four were cut on his instruction the same morning. The obvious repair — make the site print one again — would have reversed a ruling to make a check green, and it would have looked like a fix.
**Principle:** when a check fails on the day a ruling removed what it asserts, the check is the thing that changed, not the site. Re-anchor it to what is still true, as a biconditional where possible ("the surviving note appears when and only when one person holds both slots") so it keeps failing if the remainder is dropped too — and never restore a removed feature to satisfy a gate.

### Observation 326: an exemption row that matches nothing exempts nothing
**Status:** OPEN
**Date:** 2026-09-15
**Skill:** audit-rig
**Type:** method
**Issue:** Removing the count from the People group tabs left `{ sel: '.grp-n', pane: 'the EXEC workbook roster' }` in `gates/editable.mjs`'s OWNED list. The same file already carries a dated note about re-anchoring `#my-training` for this exact reason, and the previous round's port plan predicted the opposite consequence for `.jump-list` — which cost nothing, because that list is one the gate IGNORES.
**Principle:** an IGNORE row that goes stale is free; an EXEMPTION row that goes stale silently stops being the answer to "where is this changed?". When deleting a class, grep every gate for it and read what the list it appears in MEANS before deciding whether the row goes with it.

### Observation 327: the "single editable variable" is read three times and the fact it names appears 689 times
**Status:** OPEN
**Date:** 2026-09-16
**Skill:** badger-intranet-framework
**Type:** method
**Issue:** `repo/assets/js/config.js` declares `ORG_NAME: "Badger Supports"` with the comment "single editable variable". `grep -rn ORG_NAME repo netlify ops gates` returns 3 hits: the declaration and two readers. The literal "Badger Supports" appears 689 times in the shipped tree, 396 of them in files a person edits. Meanwhile the six-directorate taxonomy — the part that looks structural — is four files with `gates/drift.mjs` already asserting they agree.
**Principle:** a constant that names a fact is not the same as a constant that carries it, and the comment on a constant is a claim about the code's past intentions rather than its present readers. Before planning work around a named variable, count its readers and count the literal it stands for; where the two disagree, the literal is the job. The corollary is a better estimate: the scary-looking structural change is often the cheap one because something already checks it, and the cheap-looking rename is the expensive one because nothing does.

### Observation 328: the taxonomy is in four files and the fourth is the one a document denies exists
**Status:** OPEN
**Date:** 2026-09-16
**Skill:** badger-intranet-framework
**Type:** defect-class
**Issue:** Re-taxonomising a fork rewrote `repo/modules/registry.json`, `netlify/lib/store.mjs` and `repo/assets/js/app.js` — the three `gates/drift.mjs` names in its own failure text — and the gate still failed P0 with `missing from takes: ["Outreach"]`. The fourth copy is the Directorate column's `takes` sentence in `netlify/lib/fields.mjs`. `store.mjs`'s comment on `AREA_TITLE_LIST` says that sentence is written from it; `fields.mjs` imports only `spillRoleFromWord` and spells the list out by hand. The roster upload assigns a directorate only on an exact match, so the sentence somebody copies out of the template was naming units that did not exist, silently.
**Principle:** a comment saying "X is generated from this" is a claim to verify by grepping X for an import, not a fact to plan against — and a gate's own failure text names the copies it knows about, never the copies it does not. When changing a fact held in more than one place, grep for the VALUES as well as the variable, and run the gate before believing the edit is complete. Running the real check against a real output found this; reading the code did not.

### Observation 329: two derive scripts refuse an empty list on purpose, so blanking a file breaks the build
**Status:** OPEN
**Date:** 2026-09-16
**Skill:** netlify-backend-local-first
**Type:** architecture
**Issue:** Emptying `repo/modules/*.json` for a fork broke `npm run build` twice. `netlify/lib/derive-builtin-modules.mjs` throws "a guard derived from an empty list is an allow" for any `track` or `skills` module with no items. `netlify/lib/derive-builtin-lists.mjs` throws "an empty shipped list makes every saved row look new and every diff a whole copy again" for contacts, link-registry and workshops. Then `ops/build_public.mjs` threw a third time: the gated-module list in `ops/publish.mjs` and in `app.js` must both agree with the registry, so removing a module from the registry is three edits.
**Principle:** in a system where a shipped data file is also a server-side guard, an empty file is not a neutral starting state — it is a permissive one, and a well-built system refuses it. Emptying a module therefore means REMOVING it from the registry and from every list keyed to the registry, not blanking its data. Derive every such list from what survived rather than editing it by hand: a recomputed list stays true when the set changes again, a hand-edited one does not.

### Observation 330: the constant was rewritten, the test beside it was not, and the gate fails closed and silent
**Status:** OPEN
**Date:** 2026-09-16
**Skill:** audit-rig
**Type:** defect-class
**Issue:** `netlify/lib/auth.mjs` declares `SIGNIN_COUNTRY = "US"` and six lines later tests `refused: !!country && country !== SIGNIN_COUNTRY`. Rewriting the constant to `null` for an organisation with no country restriction makes EVERY resolved country unequal to it, so the gate refuses everyone — and `geoGate`'s refusal carries no member-visible message by design, so the symptom is a sign-in that fails with nothing said. The first draft of the fork script rewrote the constant and left a note claiming it "fails OPEN". It fails closed. The error was caught by reading the expression, not by the note.
**Principle:** a constant and the predicate that consumes it are one unit; changing the constant's TYPE or its sentinel value changes the predicate's meaning, and a predicate written for one shape does not announce that it has been handed another. Rewrite both, then prove the rewrite with a truth table over every shape the value may take — eight cases here, run before the claim was written down. And when a warning is written instead of a fix, the warning is itself a claim about behaviour and gets checked like any other.

### Observation 327: a session's own scratch in a folder a second session is writing
**Skill:** unattended-run-protocol
**Date:** 2026-09-16
Two Claude sessions were live in `BSS Intranet Transfer v23` at 02:50 UTC. The second was
building `starter-kit/` and had modified `README.md` and `archive/INDEX.md`; it held
`.git/index.lock` continuously, so `git add` for this round's eighteen files was refused three
times in ninety seconds. The files are on disk and verified; the commit was left to Nicholas.
The rule this buys: when `git status` shows modifications you did not make, stage paths by NAME
and never `git add -A` — and if the index lock is younger than a minute, stop rather than move it.

### Observation 328: the hook that never fired, on a renderer that never paints
**Skill:** badger-intranet-framework
**Date:** 2026-09-16
The resource click and search trackers were wired to `#res-q` and `#res-list` in
`renderResources()`. `#/module/resources` REDIRECTS to `#/resources`, which is `renderFinder()`
and uses `find-q` / `find-list` / `data-res`. Nothing threw, nothing logged, and the admin screen
read "Nothing has been recorded" forever. Found by opening the screen, not by reading the code.
Two dead renderers exist in this file and grep alone cannot tell them apart: check which
function the ROUTE reaches before hooking an id.

### Observation 329: SESSION.u has never existed
**Skill:** badger-intranet-framework
**Date:** 2026-09-16
`renderPerson()`'s `isMe` read `SESSION.u`. The session is `{token, user, prefs}` and the address
is at `SESSION.user.username`. `SESSION.u` is undefined, so `isMe` was always false and
`mayWriteBio = mayEdit || isMe` was `mayEdit` alone — a plain member has never had the biography
pencil on their own page, against the 15 Sept ruling that says they should. Found only because a
new feature compared the same two values and also failed. A property that is always undefined
produces no error and no log line; the only detector is a second reader of the same fact.

### Observation 331: a check that lifts code by its shape is an anchor, and inserting a helper broke it
**Status:** OPEN
**Date:** 2026-09-16
**Skill:** audit-rig
**Type:** instrument
**Issue:** `ops/p3_yearsetup.mjs` proves the two halves of the academic-year rule agree by lifting the client's copy out of `app.js` with `/var SITE_TZ = [\s\S]*?\n  \}/` and running it. Wiring the year boundary to a named constant put a small `onOrAfterYearBoundary()` helper between `SITE_TZ` and `acadYear`, and the non-greedy match stopped at the helper's closing brace — the lifted block no longer contained `acadYear`, and the check died with `ReferenceError: acadYear is not defined`. It died rather than passing, which is the behaviour worth having; the same regex could as easily have lifted a block that ran and measured the wrong function.
**Principle:** a regex that lifts live code out of a file to execute it is a stale-able anchor exactly like a line number, and its landmarks are the text on either side of what it means to capture. Anchor such a lift on the thing it is actually after — `function acadYear\(` — not on the first closing brace after a nearby landmark, and when adding anything between two landmarks, grep the tree for regexes that span them. A lift that grabs the wrong block still runs; that is the failure mode to design against, not the crash.

### Observation 332: a gate that scans its own source cannot hold its allowlist in that source
**Status:** OPEN
**Date:** 2026-09-16
**Skill:** audit-rig
**Type:** architecture
**Issue:** `gates/portready.mjs` sweeps `repo/` AND `gates/` for email addresses and reports any it cannot account for. Its allowlist — 73 addresses across five tables — was written inline in that same file, so the gate was allowlisting addresses against a list stored in a file it scans. Its own comments knew this and worked around it: the resource-library explanation is written deliberately without naming any address, "because this gate scans its own source and an example address in a comment is a finding", and it records that an earlier run caught exactly that. `ops/resource-addresses.json` had already solved the same problem for the generated library and the five hand-written tables had not followed.
**Principle:** where a check scans a corpus that includes itself, its reference data belongs outside that corpus — in a data file the scan does not walk — or the check is arguing with its own contents and every explanation has to be written around the payload. The move has a second payoff: the reference set becomes the one thing a fork swaps, and the logic stops being edited at all. Make a missing reference file declare NOTHING and say so loudly: a check that cannot load its own reference set has not passed, it has not run.

### Observation 333: a wrapping flex row breaks where its content decides, so rows differ by content
**Status:** OPEN — owed to `badger-intranet-design`, checked against its live text 16 Sept 2026
**Disposition (16 Sept 2026):** NOT covered. The nearest lines in that skill are the `min-width:auto`
bullets about a `nowrap` child inflating its cell's min-content width — the opposite direction, and
about grid children rather than about where a flex line breaks. Nothing there says that a flex line
is filled by flex-BASIS and that `min-width:0` therefore cannot prevent a wrap, nor that a break
whose position is decided by row data produces rows of different heights. One principle and a
six-word evidence hook; the measurement belongs in that skill's cases reference, not its body.
**Date:** 2026-09-16
**Skill:** badger-intranet-design
**Type:** layout
**Issue:** The event-type rows read as ragged: some one line, some two, the taller ones parking their buttons at the far right of a second line. `.ev-trow` is `flex-wrap:wrap` and the name box carried `min-width:210px`. Measured on the folded preview at 1280: the admin main column is 735px, the row's content box 703px, and the seven controls demand 734px before the name gets a pixel — so the row can never be one line on that screen. `min-width:0` was tried first and changed nothing, because a flex line is filled by each item's flex-BASIS and shrinking happens only after the line is formed; the name went from 231px to 231px and the break stayed put. What made it look ragged rather than merely wrapped is that the break POSITION was decided by row data — a type with events shows "7 events" and one action, a type with none shows "Not used yet" and gains a Delete button — so two rows differing by one button were 119px and 64px tall.
**Principle:** when a wrapping row must stay on one line, the sum of flex-BASES is the budget; `min-width:0` widens an item after the wrap and cannot prevent one. When the bases genuinely do not fit, stop fighting the wrap and place the break yourself — `::after{content:"";flex:0 0 100%;height:0}` between two `order` groups is a line break and nothing else — so every row breaks at the same place whatever its content. A layout whose break position is decided by data is ragged by row, and that is the defect being reported, not the padding. Scope such a rule to a marker class: `.ev-trow` had three different child shapes and a blanket break-before-`.used` would have put each of the weekly row's four facts on its own line.

### Observation 334: a verification copy goes stale, and a clean report on it proves nothing about the tree
**Status:** FOLDED IN PART — the stale-copy half is already held; the probe-script half is OPEN
**Disposition (16 Sept 2026):** `badger-intranet-framework` already carries the covering line,
verbatim: "**Before writing back, re-list the target folder and compare mtimes against the moment
work started** — anything newer is another writer's, and your write becomes a merge onto their
version." This session is an INSTANCE of that rule applied one step further out — not to a
write-back but to ATTRIBUTING A CHECK RESULT — so it needs no new rule, only the existing one read
as covering reads as well as writes. Filed as evidence, not as an edit.
**Still owed:** the second half has no home. Nothing in any skill says *delete probe scripts from
`gates/` before the run that judges the work*, and that is not a corollary of the mtime rule — it
is a property of a gate directory that scans itself (see Observation 332, which found the same
shape in that gate's allowlist). One line in `badger-intranet-framework`, alongside the existing
bridge and gate bullets.
**Date:** 2026-09-16
**Skill:** badger-intranet-framework
**Type:** process
**Issue:** The documented environment split — edit on the laptop bridge, check in the container — was followed: tar the tree, extract, run `ops/check.mjs`. It reported one failure, the known `archive/INDEX.md` tarball artefact. A second run nine minutes later, after copying five edited files across, reported two more: a crashed `p3_yearsetup` and a portready P0. Neither was caused by the second batch of edits. `app.js` on the laptop had been written at 03:47:38 by ANOTHER session working the same tree — nine minutes after the 03:38:26 tarball — adding the year-boundary helper that broke the lift regex; `git status` showed `ops/p3_yearsetup.mjs`, `netlify/lib/store.mjs` and `gates/portready.mjs` modified alongside it, and observations 331 and 332 in this same log were that session's own record of the two failures. The portready P0 was mine and was not in the tree at all: three throwaway probe scripts left in `gates/`, carrying two invented @wisc.edu addresses, which that gate sweeps along with `repo/`.
**Principle:** a snapshot is evidence about the snapshot. Before attributing any check result, compare the source file's mtime against the copy's, and diff the region the failure names — two minutes of `diff` separated somebody else's in-flight work from this session's in this case. Two corollaries. Do not repair a failure that `git status` shows belongs to another session's uncommitted work: report it and leave it, or two half-finished versions of one fix end up in one file. And delete probe scripts from `gates/` before the run that judges the work, because the gates scan themselves — a fixture address written to drive a screen is indistinguishable from one that leaked into the repo, which is exactly what that gate is for.

### Observation 335: A folder-wide entry in an allowlist is the failure its own header forbids
**Date:** 2026-09-16
**Skill:** audit-rig
**Status:** OPEN

`tools/precommit_check.py`'s ALLOW_PATHS header says entries are "named individually so a folder-wide
allowance can never let a future file carry one unchallenged". Six entries were folder-wide anyway,
including a bare `docs/` covering 828 tracked files. A brand-new `docs/DEVELOPMENT.md` carried a
wisc.edu address through it unchallenged the day it was written, while `README.md` — covered by
nothing — was correctly refused for the same string an hour earlier. **When a list states its own
rule in its header, grep the list against that rule; a stated policy is not an enforced one.**
Narrowed to `docs/audit/`, `docs/history/` and six named files. `ops/` is still folder-wide.

### Observation 336: Four loops demanded evidence and the largest one did not
**Date:** 2026-09-16
**Skill:** audit-rig
**Status:** OPEN

`ops/check.mjs` computed the source-check verdict as `!threw && r.ok && !/FAIL/.test(out)`, so a check
exiting 0 with empty output read as clean with a blank detail. The gate loop, the suite loop,
`suite_search` and the document checks all demanded positive evidence; the fourteen source checks —
the biggest group in tier 1 — did not, while CLAUDE.md and docs/CHECKS.md both asserted the rule held
everywhere. **When a rule is stated once and implemented per call site, audit every call site, not
the statement.** All fourteen print output, so it was a hole open rather than failures hidden.

### Observation 337: Uncommitted work is swept into whichever concurrent session commits first
**Date:** 2026-09-16
**Skill:** badger-intranet-framework
**Status:** OPEN

Three fixes sat uncommitted about twenty minutes while their verification ran. Another session's
`git add` took them and `b496af0` — "Admin panels read at the width they are drawn at" — carried
them to main and pushed. The fixes survived; the provenance did not, and the changelog attributes a
check-harness honesty fix to a panel-width commit. **Under concurrent sessions commit within minutes
of the edit — a verification run is not a safe place to leave work.** Corollary: re-read a file
before editing it. README.md changed twice under this session, which is why it was amended rather
than rewritten.

### Observation 338: A number in a document is a liability; the command that derives it is not
**Date:** 2026-09-16
**Skill:** badger-intranet-framework
**Status:** OPEN

docs/ARCHITECTURE.md carried fourteen cached figures and every one was wrong: 27,381 lines against
52,359, 99 actions against 125, eleven migrations against 15. Its escape hatch — "MAP.md prints the
current figures" — did not rescue it: MAP.md trails the tree and carried a third set. Two of the four
code paths it named no longer existed. **A document states the command that produces a count, never
the count; where a figure must appear, date it and label it a snapshot.** The same pass found three
documents pointing at a `tools/rekey_*` toolchain never tracked in this repository.

### Observation 339: Two batches fixed one handler two ways, and the test anchored on the loser's shape
**Date:** 2026-09-16
**Skill:** overnight-fix
**Status:** ACTIONED

The overnight audit dispatched findings to eight parallel fix batches by FINDING id. Two findings
(SEC's `url → ""` case and API's seven contacts divergences) named the same handler, `adminSaveContacts`,
so batch B wrote a url-only pre-pass and batch G rewrote the whole handler as one four-way refusal. The
merge had to pick one, and B's p17 assertions — anchored on B's `const badUrlAt = list.findIndex(`
line — went red the moment G's shape landed (381/3). **Partition parallel fix work by HANDLER, never by
finding: every finding that names a function goes to the batch that owns that function.** And a test
written beside a fix anchors on the fix's identifiers, never its line shape (Observation 331), or the
next batch on the same function breaks it. Re-anchored the same night; 448/0.

### Observation 340: Seventeen suites defaulted to production, and the read-only recon ran two of them
**Date:** 2026-09-16
**Skill:** audit-rig
**Status:** ACTIONED

The recon brief said "read-only" and "run the gates". Two agents ran `ops/p1_lockout.mjs` and
`ops/p9_grants.mjs` plainly; both default `SITE` to the deployed netlify.app address, so sixteen
failed sign-in rows carrying the container's IP landed in the live `signins` table and a per-network
lockout tripped, with `bootstrap … replace:true` attempted against production (shut, so nothing was
minted — verified by SELECT from the laptop). `ops/audit.mjs:194` recorded the identical accident
from 25 August; the fix had landed in the two runners and not in the seventeen files. **Before the
first agent runs anything, grep `process.env.SITE ||` across ops/ and gates/ and refuse to start any
file whose fallback is not loopback — a suite that defaults to production is a P0 the audit reports
before it reports anything else.** FIX-F moved all seventeen to `127.0.0.1:8888`, `ops/target.mjs`
refuses a non-loopback target at run time in every suite that writes, and portready §6 fails tier 1 on
a non-loopback fallback in four spellings.

### Observation 341: `git cherry-pick --continue` finishes the whole range, and `--abort` undoes all of it
**Date:** 2026-09-16
**Skill:** unrouted
**Status:** ACTIONED

Cherry-picking a 15-commit range hit a conflict on the 8th; a python resolver threw on a Unicode
escape, the shell went on to `git add` the file WITH its conflict markers, `--continue` committed
them, the 9th conflicted, and `--abort` then reset to before the FIRST of the fifteen — seven
resolved commits gone. **Cherry-pick one commit at a time when conflicts are possible, never a range;
and never `git add` a resolved file without asserting `<<<<<<<` is absent in the same command, with
the chain stopping on the assertion.** Redone commit by commit the same hour.

### Observation 342: The kill-by-pid rule was in a skill the parallel agents never loaded
**Date:** 2026-09-16
**Skill:** unattended-run-protocol
**Status:** ACTIONED

Four separate agents in one night — batch C, reviews R2, R3 and R4 — each ran a broad
`pkill -f ops/dev.mjs` and each killed another batch's local rig mid-suite, producing one false
"cal_grants green" (its server never started) and three re-runs. overnight-fix has carried "never
kill a process by a broad pattern; `lsof -ti tcp:PORT | xargs kill`" since August — folded there —
but the agents were handed FIX-BRIEF.md, not overnight-fix. **A rule a parallel agent must obey goes
in the brief it is handed, verbatim, not in a skill it may not load** (rule 9, "contain before you
delegate", applied to briefs). Added to the brief template.

### Observation 343: Equal totals were two different sets, and the gate printed them as parity
**Date:** 2026-09-16
**Skill:** audit-rig
**Status:** ACTIONED

`gates/parity.mjs` printed "Mock implements 125 · the Netlify function implements 125" while the Mock
carried `completeRequirementGuard` (a dead line) and the server carried `bootstrap`; every comparison
was filtered through the set of actions the client CALLS, so a one-half action nobody called never
fired. Iron rule 3's own sentence — count until the grep is exhausted, not until the count matches —
applied to a gate. **A parity gate compares the two whole sets and prints the symmetric difference
beside the totals; a one-half action is a finding unless it is declared one-half BY DESIGN with a
reason, and a declaration that stops matching is itself a finding.** Gate rewritten, `bootstrap`
declared with its reason, calibration 2/4 → 4/4 (its two dead anchors were hiding a second defect).

### Observation 344: Six calibrations wrote one source file at once, and the verdict depended on the clock
**Date:** 2026-09-16
**Skill:** audit-rig
**Status:** ACTIONED

`ops/audit.mjs` ran the source lane six at a time; six calibrations each `readFileSync` app.js at
module load as "pristine", inject a break, and restore. One captured another's break as its pristine
copy and wrote it back — a full, un-killed pass left app.js and the preview broken with no `.calbak`
marker, and `cal_levelparity` gave five different answers to six runs of the same tree. One such
break, `var LEAK = "This sentence was never given a key."`, had already been committed and was
shipping to members. **A check that writes a tracked file declares `writes:` in the registry, the
runner never overlaps two checks whose declared sets intersect, snapshots every declared file before
the pass and restores what is left changed, and the runner's parse of a calibration's N/M score is
itself calibrated — 2/4 printed `ok` because nothing read the number.** Serialised, scored, and
tier-1 portready now derives every calibration's injected string and forbids it in the tree.

### Observation 345: "One predicate, three doors" was five doors, and the header was the only count
**Date:** 2026-09-16
**Skill:** badger-intranet-framework
**Status:** ACTIONED

`wouldEmptySuper` guarded `adminSetTier`, `adminSetActive`, the import preview and the import apply
— the S5 header said THREE DOORS. `adminSavePerson` (tier admin, the People pane's every save) wrote
`people.active` with no guard, and the whole-site restore wrote `people.tier` wholesale with none: a
plain director emptied the super tier in two requests on the rig, and restoring a backup taken
before a promotion demoted the last super and shut `bootstrap` behind them. **When one predicate
guards a column, grep every WRITER of that column — `UPDATE people SET … active`, the restore's
`profile = EXCLUDED` — not the doors the header remembers, and make the header say "count the calls",
never a number.** Both doors guarded, predicate moved to `store.mjs` so two action files share one
copy without a cycle.

### Observation 346: The merge was sound and the client's second press reverted a row anyway
**Date:** 2026-09-16
**Skill:** badger-intranet-framework
**Status:** ACTIONED

The list saves gained a base-aware per-row merge (the C5 fix, finally, for links/contacts/workshops):
the reviewer could not break `mergeBucket` over 200 random maps or 33 adversarial sequences. Then the
link editor dialog, which clones its rows once and stays open through a partial save, paired a FRESH
base (moved by the first reply) with its STALE list on the next press — the one pairing a merge cannot
tell from a deliberate revert — and deleted a colleague's row with `conflicts: []`. **A base-aware
save is proved on the SECOND press, from a surface that did not repaint, never on the first; and a
surface that keeps a copy of the list must refresh that copy from every reply that names a
conflict.** Fixed by review; the same pass found the three server-side callers reading the map twice
and judging against the second read.

### Observation 347: a layer injected into the folded preview lost its first redirect to the sign-in router
**Status:** OPEN
**Date:** 2026-10-02
**Skill:** self-contained-preview
**Type:** instrument
**Issue:** The staff-goals preview injects a script before </body> of the folded site that signs in as the demo director and moves the page to #/module/training. Setting location.hash the moment #/home showed a card was silently reverted to #/home — the app was still finishing sign-in and routed home again. No error, the preview simply opened on the wrong page. Fixed by re-checking every 250 ms until #train-box had rendered twice in a row.
**Principle:** a layer that steers a folded single-page app must confirm the destination rendered and stayed, not just that it set the address; the app's own router can overwrite it during start-up.

### Observation 348: a preview observer that rewrote the header on every header change hung the page on load
**Status:** OPEN
**Date:** 2026-10-02
**Skill:** self-contained-preview
**Type:** defect
**Issue:** The goals preview watched the site header with a MutationObserver and renamed the Training nav link to Goals inside it. The rename set textContent and an svg href unconditionally, so each write fired the observer again and the folded page never reached "load" — a 30-second timeout, no error.
**Principle:** anything an observer calls must write only when the value differs from what is already there; an unconditional write inside a watched subtree is an infinite loop.

### Observation 349: a control shown above a modal dialog is still inert; the Edit button has to move into the dialog
**Status:** OPEN
**Date:** 2026-10-03
**Skill:** badger-intranet-framework
**Type:** defect
**Issue:** Nicholas reported the Edit button greyed out and dead behind every pop-up. Raising its z-index does nothing: everything outside an open modal <dialog> is inert. Measured in Chromium that a `popover` shown on top of the modal is inert too. Fixed by moving the button, the editor's save bar, toolbar, toast and overlay into the topmost open modal, and back to <body> when it closes. A MutationObserver on the `open` attribute does it for every dialog, so the Resources "More" pop-up was fixed by the same code. Inside the dialog the toolbar is `position:fixed` and its floor is the save bar's lower edge — on a phone the bar wraps to four rows and the toolbar first landed on Done.
**Principle:** to make a control usable over a modal, put it inside the modal; no stacking order reaches past the inert boundary.

### Observation 350: a phone override placed above its base rule never applied, and a stray label margin pushed every form label 14px low
**Status:** OPEN
**Date:** 2026-10-03
**Skill:** badger-intranet-design
**Type:** defect
**Issue:** The goal pop-up's stats grid had its 2-column phone rule inside an earlier `@media (max-width:760px)` block, and the 4-column base rule came later in the file, so a 390px phone got four 70px tiles with "Completed" running off the edge. Separately, the Add Goals labels are <label> elements and picked up a stacked-form `margin:14px 0 6px` from a card rule, so on a side-by-side row each label sat 14px below its field and each roster row was 70px instead of 50px. Both passed every gate; both were found by looking at the screenshots.
**Principle:** a responsive override goes after the rule it overrides, and a <label> reused as a row label needs its margin reset; measure label top against field top, not just that the row renders.

### Observation 351: the conversation resumed from before work it had already written, and the working copy was the only record
**Status:** OPEN
**Date:** 2026-10-03
**Skill:** badger-intranet-framework
**Type:** process
**Issue:** After the owner answered three questions, the session wrote migration 017, adminRemoveGoal, the Edit and Remove screens and a WORK.md ruling into the container copy, then lost that stretch of its own context. Nothing was on the laptop yet. The next turn found the work only because `find -newer` against the last check log listed six files nobody remembered changing. Rebuilding from the summary would have produced a second, different implementation over the first.
**Principle:** on any resume, diff the working copy against the last delivered copy before planning; files changed since the last known checkpoint are work in progress, not noise.
