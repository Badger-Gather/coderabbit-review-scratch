# Delegated decisions — overnight run, night of 5–6 September 2026

Runtime: Claude Code on Nicholas's Mac, in this repository. Base commit `a574c9f`. Each pile appends
its own section as it runs. Format from `HANDOFF-OVERNIGHT-20260905.md` §5: one line, a basis, a
reversal. An entry with no reversal line is a stop-rule item and does not belong here.

Later piles read this file first and inherit every decision below.

---

## Pile 0 — where the live skill files are

Evidence for every claim in this section: `docs/audit/2026-09-06/PILE0-skill-locations.md`.

### The copy this runtime reads and can write is `~/.claude/skills/<name>/`; pile 1 edits there
Basis: handoff §3 ("Establish where the live skill files are before touching pile 1"). The
session's own skill list is exactly the 33 directories in `~/.claude/skills` plus the two
`.claude/commands` files; none of the 42 skills that exist only in the account library appears in
it. The 33 are real directories, owner-writable, no symlinks, no git and no sync marker.
Reverse: nothing to undo — this is a finding. Pile 1's edits are reversed by the backup in the
next decision.

### `~/.claude/skills` is a stale fork of the account library; pile 1 refreshes the eight target skills from the account mirror BEFORE distilling, after backing them up
Basis: the account library (claude.ai / Cowork) updated the eight skills between 28 Aug and 5 Sep;
the Claude Code copies date from 25–26 Aug. Every Claude-Code-only line examined is text the
account copy superseded, not local work: `RUN.md`/`BUILD-LOCK.md`/`BUILD-STATE.md` rules (gone,
per the 3 Sep check), the `spacing`/`states` gates (gone 28 Aug), Executive red `#B60000` (ruled
`#a40000` 28 Aug), an inline `measure_library.py` block that `scripts/measure.py` replaced. The
handoff requires FOLDED entries to "quote the covering line verbatim from the live file"; quoting
a stale file would mis-close observations, and ACTIONED edits on the stale base would have to be
re-merged by hand into eight already-diverged files. This is a newer revision of the same lineage
replacing an older one, not a merge of two wordings, so it is not stop rule 2. Caveat the refresh
inherits: the mirror is a per-session download last written 5 Sep 01:31; anything he changed in the
app after that is not on this Mac.
Freshest mirror: `~/Library/Application Support/Claude/local-agent-mode-sessions/skills-plugin/df65dfaa-99ba-40ac-a250-da9803b636ac/e74b726f-ea0e-484c-991f-1758c080046f/skills/`
(the 4 Sep Downloads export is the same library but older for two of the eight).
Commands (pile 1 runs these first; not run in pile 0):
```bash
S=~/.claude/skills
C="$HOME/Library/Application Support/Claude/local-agent-mode-sessions/skills-plugin/df65dfaa-99ba-40ac-a250-da9803b636ac/e74b726f-ea0e-484c-991f-1758c080046f/skills"
T="badger-intranet-framework master-prompt-writer unattended-run-protocol audit-rig bss-intranet-copy skill-loop netlify-backend-local-first badger-intranet-design"
(cd "$S" && tar -czf ~/.claude/skills-backup-20260906-pile0base.tgz $T)      # 688K on disk
for d in $T; do rsync -a --delete "$C/$d/" "$S/$d/"; done
```
Reverse:
```bash
cd ~/.claude/skills && rm -rf badger-intranet-framework master-prompt-writer unattended-run-protocol audit-rig bss-intranet-copy skill-loop netlify-backend-local-first badger-intranet-design && tar -xzf ~/.claude/skills-backup-20260906-pile0base.tgz
```

### The account library is the copy of record and cannot be written from this Mac; pile 1's changed skill folders are the deliverable Nicholas uploads, and no `DISTIL-<skill>.md` files are written
Basis: handoff §3 makes DISTIL files the fallback only "if the live, writable copy cannot be
identified". It was identified. The account copy is reached only by uploading a skill in the app;
the Cowork folder above is a session cache (one session id, rewritten per session), so writing
there changes nothing upstream. The export README: "75 skills from Nicholas Sinn's Claude account
library".
Reverse: if he prefers DISTIL files, they are produced without redoing the work:
`diff -ru <(tar -xzOf ~/.claude/skills-backup-20260906-pile0base.tgz <skill>/SKILL.md) ~/.claude/skills/<skill>/SKILL.md`
per skill, after the refresh has been separated from the distillation by the pile 1 commit
boundary.

### Pile 1's "known defect" — master-prompt-writer's mandatory time estimate — is already cut in the account copy; after the refresh pile 1 verifies with grep and reports it, and does not write a second wording
Basis: the account mirror's `master-prompt-writer/SKILL.md` line 31 reads "**NO TIME ESTIMATES, of
any kind, anywhere in the prompt.** Reversed 14 August 2026 and re-confirmed 28 August 2026" and its
checklist line 412 says "No time estimate anywhere". CLAUDE.md rule 3: one copy of any fact.
Reverse: n/a — nothing written.

### `~/.agents/skills` (Codex's copy) and `~/Downloads/skills-export-20260904/` are left untouched
Basis: both are snapshots of the account library taken 4 Sep for ChatGPT/Codex (export README,
Route 1); neither is read by this runtime. Handoff §2: prefer editing what exists, add nothing the
pile does not need.
Reverse: nothing to undo.

---

## Pile 1 — 47 OPEN observations, distilled

Evidence for every claim in this section: `docs/audit/2026-09-06/PILE1-distillation.md`. The refresh and
backup commands pile 0 specified ran first, exactly as written; the eight `~/.claude/skills` folders were
identical to the Cowork mirror before any distillation edit.

### The distillation was done by this session reading each live skill file in full, not by subagent readers
Basis: `skill-loop/references/distil.md` describes batch readers, but the run prompt says pile 3 is the
only pile with a fresh-context reviewer, and the handoff's over-engineering rule says use what exists. Every
FOLDED quote was checked with a grep against the live file before the closure line was written.
Reverse: n/a — a method choice; the dispositions are each one line and can be re-argued from the log.

### PyYAML was installed to the user site so the pile's own check could run
Basis: handoff §4 pile 1, "every skill file still parses — `python3 scripts/quick_validate.py <skill-dir>`";
pile 0 measured that the script imports `yaml` and the only Python on this Mac lacked it.
Reverse: `python3 -m pip uninstall -y pyyaml`

### Closure lines are dated 2026-09-06 and written at the END of each entry, following this log's own convention rather than distil.md's "immediately under the status"
Basis: every existing closure in `skill-observations/log.md` (entries 1, 209, 210 …) sits after the
Principle line; matching the file beats matching the method note. The date is the run's identity (the
`docs/audit/2026-09-06/` folder, the `skills-backup-20260906` tarball).
Reverse: a `sed` over `^\*\*Resolved 2026-09-06` moves or re-dates all 47 lines; the entry count is 261
before and after, so nothing else moved.

### Observations 216, 245, 246, 247 and 248 were routed out of `unrouted` — 216 to the framework, the four reconnaissance entries to `audit-rig` as a new §12c
Basis: distil.md, "Never build a skill to hold one finding — that is a line in an existing skill";
audit-rig's description already claims "audit, QA, check or test a site or app". The `**Skill:**` line on
each entry was left as written (the log is append-only); the closure line names the destination.
Reverse: delete §12c from `audit-rig/SKILL.md` and §27 from its cases, and the rule-2 sentence in the
framework; set the five entries back to OPEN.

### Observation 222's 28 Aug half-ruling ("concrete estimates go in the chat reply") is treated as superseded by the later account-wide rule
Basis: later beats earlier (handoff §4). `master-prompt-writer` line 31, refreshed from the account on
this run, reads "NO TIME ESTIMATES, of any kind, anywhere … re-confirmed 28 August 2026; it is now
Nicholas's account preference", and `CLAUDE.md` says "No time estimates of any kind". Nothing was written
that says estimates may go anywhere.
Reverse: if he wants the reply-only carve-out back, it is one sentence under master-prompt-writer's
"Why this exists" item 3, and entry 222 goes back to OPEN.

### Observations 249 and 254 were ACTIONED into `audit-rig` although the framework already held the intranet instance of each
Basis: both entries are tagged `audit-rig`, and that skill fires on any site's audit, where the
framework does not; one general line each, both naming the framework as holding the instance.
Reverse: delete the two §16 bullets and cases §23/§25; mark the entries FOLDED against the framework
lines quoted in their closure text.

### No `references/cases.md` was created for `master-prompt-writer`; its four hooks stay inline, in that file's own style
Basis: handoff §2, "No new script, gate, hook or file unless the pile cannot be done without one"; the
skill has no `references/` folder and every existing rule in it carries its case inline.
Reverse: move the four dated sentences into a new `references/cases.md` if he wants the split.

### `bss-intranet-copy`'s framework version (2.1.0) was not bumped
Basis: its own rule scopes the bump to "When he corrects something"; pile 1's edits are tool-rot
corrections and one session-found rule (237), none of them his correction.
Reverse: change the header to 2.2.0 if he counts entry 237 as a new rule.

### The two skill files at the 500-line cap were not split, and `master-prompt-writer` at 544 lines is PARKED
Basis: skill-loop's Prune says "A body over 500 lines. Split one level deep"; the refresh brought
master-prompt-writer from 498 to 533 before this pile touched it, and the pile's own edits net +11 after
removing the 32-line rotten profile. A split is a Prune action with a real fork (which sections move) and
is not distillation; audit-rig (498) and badger-intranet-design (499) are under the cap.
Reverse: nothing to undo — parked, named in the report.

### Two pre-existing inconsistencies were noticed and left alone
Basis: outside the 47 entries and the pile's scope (handoff §2, "a fix that has grown past the defect is
the wrong fix"): (1) `badger-intranet-framework`'s Design tokens paragraph still says Executive red is
`#B60000` while `badger-intranet-design` rules `#a40000` (28 Aug); (2) `tools/export_copy_review.py`
writes a ten-column sheet with `Keep / Change / Cut` and `Your rewrite` while `tools/import_copy_review.py`'s
docstring reads `New text` / `Delete?` — whether the two halves still round-trip is a repo question, and the
copy skill now says to stop and ask if they disagree on the day.
Reverse: nothing to undo.

### The changed skills are delivered as `_skills-20260906/` (untracked, the 28 Aug precedent) plus a committed read-only diff against the pre-run backup
Basis: pile 0's decision that the account library is the copy of record and the changed folders are what
Nicholas uploads; observation 256 (a patch file is a live command with no owner), so the diff is named as
evidence and is not applyable — its left side is a backup that lives outside the repo.
Reverse: `rm -rf _skills-20260906` and `git rm docs/audit/2026-09-06/PILE1-skill-changes.diff`; the
tarball `~/.claude/skills-backup-20260906-pile0base.tgz` restores the pre-run state of `~/.claude/skills`.

### No phone notification was sent at the end of this pile
Basis: the framework's Rule 0 says to notify when intranet work finishes and that "routine progress inside a
run stays silent"; this is pile 1 of a four-pile overnight run whose finish is the morning report in pile 4.
Reverse: one PushNotification call from pile 4, or from him reading `MORNING-20260906.md`.

---

## Pile 2 — the observation-log fork

Evidence for every claim in this section: `docs/audit/2026-09-06/PILE2-observation-log-fork.md`.

### The handoff's "two live logs" is corrected to one live and one closed; the prefixes are applied anyway
Basis: `Admin/skill-observations/log.md` opens with "**THIS LOG IS CLOSED — 26 August 2026.** … the live
log is `BSS Intranet Transfer v23/skill-observations/log.md` … **Do not append here.**" That header is
later than the handoff's table and is the file's own word. The prefix is still owed because the closed
log stays the file of record for its 178 entries, and a bare number still names two findings; `ADM-`
marks it as citable, not as appendable. Its `skill-usage.tsv` was written on 3 Sep, so the Admin
workstream is live even though its log is not.
Reverse: nothing to undo — a finding, recorded in both READMEs.

### Neither log is renumbered; each declares its prefix in its own header, and the `### Observation N:` headings are untouched
Basis: handoff §4 pile 2, "The reversible move is **not** to renumber either file … Numbers once used stay
used"; `skill-loop/references/capture.md` greps `^### Observation N:` literally to find the next number, so
a prefix inside the headings would break capture.
Reverse: `git checkout HEAD~1 -- skill-observations/log.md` for the live log; for the Admin log, which is
outside git, `tar -xzf ~/.claude/observation-logs-backup-20260906-pile2base.tgz -C "$HOME/Documents/Claude/Projects/Badger Supports (2)" Admin/skill-observations/log.md`.

### The live log's 9 Aug fork note was replaced, not kept beside the new one
Basis: that note called the Admin log canonical and asked for this log to be renumbered into it "first
thing next session" — the opposite of the 26 Aug closure and of this pile's ruling. Later beats earlier
(handoff §4). Observation 256's principle: an instruction with no owner is a live command, and leaving it
would leave a standing order to renumber. One lineage line in the new note records that it existed and what
superseded it. The 261 entries below the header are byte-identical to the backup.
Reverse: the old 22-line header is in `git show HEAD~1:skill-observations/log.md | sed -n '1,22p'`.

### The Admin folder is not a git repository, so its log and new README were backed up to a tarball outside the repo before editing
Basis: `git rev-parse` in `Admin/` reports "not a git repository"; pile 0's precedent for un-versioned
edits was a tarball in `~/.claude/`. The tarball holds both live `skill-observations/` folders as they
stood before this pile.
Reverse: `tar -xzf ~/.claude/observation-logs-backup-20260906-pile2base.tgz -C "$HOME/Documents/Claude/Projects/Badger Supports (2)"` restores both; `rm ../Admin/skill-observations/README.md` removes the file that did not exist before.

### The six snapshot logs were measured and left untouched; the READMEs and both headers name them instead
Basis: measured 6 Sep, every one of the six is a strict prefix of the live log — same numbers, same titles,
zero entries the live log lacks — so nothing in them needs rescuing. The handoff asks that the snapshot
status be recorded "in both headers", not in the snapshots; four of the six are dirty git worktrees of this
repository and two are worktrees whose `.git` points at a dead Cowork session path, so an edit inside one
changes what it is a snapshot of and dirties a tree nobody is tending.
Reverse: nothing to undo. If he wants a stub note inside each snapshot, it is the ADM header's paragraph
pasted at the top of six files.

### The two `_rp-*` logs are recorded as INT-lineage snapshots, not Admin ones, although they sit under `Admin/`
Basis: their 31 entries match `INT-1` to `INT-31` by number and title and match none of the Admin log's;
their `.git` files name `BSS Intranet Transfer v23/.git/worktrees/_rp-main` and `_rp-base`. Location is not
lineage.
Reverse: nothing to undo — a finding.

### The repository README's document map was not edited; the generated `MAP.md` was rebuilt because a tracked file was added
Basis: CLAUDE.md rule 1 and the pre-push hook, which rebuilds `MAP.md` and refuses if it changed; the
folder's map line already reads "The skill-improvement log. Not part of the site." and only its file count
moved, 2 to 3. `README.md` at the root does not mention the folder and gains nothing from a line about
observation prefixes.
Reverse: `git rm skill-observations/README.md && python3 tools/make_map.py --html`.

### No phone notification was sent at the end of this pile
Basis: pile 1's decision of the same name; the run's finish is the morning report.
Reverse: as pile 1.

---

## Pile 3 — the code pile: the brace, and the .ev-adm comments

Evidence for every claim in this section: `docs/audit/2026-09-06/PILE3-brace-and-ev-adm.md`.

### The one-brace imbalance is closed by measurement, not by reading: Chromium lists the same 2,738 rules in `intranet.css` with and without it
Basis: handoff §4 pile 3, "diff the live rule listing, not the file … an unchanged count closes the item.
Record the number either way." The brace is the character between backticks in the 4 September note at
`intranet.css:2714` ("welded to the `{` below it"), prose inside a comment. It was replaced with the words
"opening brace" so the file's own count can be a check again.
Reverse: `git checkout HEAD -- repo/assets/css/intranet.css` before the commit; `git revert` after it.

### The same measurement found nine more comments from `e627c9d` that had swallowed fifteen rules; each was closed and its dead declarations deleted rather than restored
Basis: the brace that mattered on 4 September was never the unbalanced one — "harmless" was said about a
comment that had eaten a rule. A scan for comments containing a second `/*` and a declaration block found
ten in `intranet.css` (one a false hit on the text `/admin/*`) and none in the other seven sheets. The
4 September pass (29c2482) fixed four of the same accident in the card region and wrote the precedent
in the file: "Deleted rather than restored … rendered nowhere in repo/". Every class in the fifteen
blocks was checked against every `.js` and `.html` under `repo/`: `.ev-seg` is rendered and has a live,
newer rule in `components.css`; the other fifteen names (`.ev-is-past`, `.ev-kind-t`, `.ev-kind-team`,
`.ev-body`, `.ev-status`, `.ev-fullmsg`, `.ev-is-hl`, `.ev-actions`, `.ev-nope`, `.ev-mth`,
`.ev-gridwrap`, `.ev-grid`, `.ev-day-ov`, `.ev-iconset`, `.ev-iconpick`) are rendered nowhere. The
only near-match, `home-ev-body`, is a different class. Restoring any of them would add a rule for markup
that does not exist or a second, older copy of one that does (CLAUDE.md rule 3). Chromium's rule listing
is byte-identical before and after — 2,738 alone, 4,295 in the folded sheet — so nothing a member sees
moved. This is the reversible option: the deleted text is in git, and the note at each site names the
selector and the commit.
Reverse: `git revert <pile-3 commit>`; or, per site, the original selector and declarations are in
`git show e627c9d^:repo/assets/css/intranet.css`.

### Each closed comment carries a note in the 4 September style, and the sentence the rebuild cut short was completed from `e627c9d^` rather than invented
Basis: the file's own precedent at `intranet.css:2709` ("THE RULE THAT STOOD HERE IS GONE … Deleted
rather than restored on 4 September 2026"); handoff §4, the notes are reasoning, not history. The
restored sentence ends are his words from the pre-rebuild file. No brace character appears in any new
note, so the next count stays balanced. The regrettable cost: the file grows by 17 lines of comment for
33 lines of dead CSS removed. Comments do not reach the published output (the check's own line: "2228 KB
of comments … left behind").
Reverse: as above.

### The `.ev-adm` note at `components.css:2831` is confirmed accurate and the item is closed with no edit
Basis: handoff §4 pile 3, "Confirm that note is accurate and close the item; do not delete his quoted
notes." Measured: `ev-adm` followed by anything but `in` occurs once in `repo/`, `netlify/`, `ops/` and
`gates/` — the note itself. `ev-admin` is built at `repo/assets/js/pages/events.js:1414` and styled in
`components.css`. The two quoted notes below it describe `.ev-evrow`, which `events.js:2833` renders.
Reverse: nothing to undo.

### `MAP.md` was regenerated because the baseline check failed on it before this pile touched anything
Basis: the pre-edit `npm run check` at `7242c05` ended "1 check(s) failed — MAP.md is stale — 2 line(s)
differ"; pile 2 committed a file under `docs/` without rebuilding the map. CLAUDE.md rule 1 and the
pre-push hook make regeneration the only fix. This counts as one check failure under stop rule 3; it
is pre-existing and its cause is named.
Reverse: `git checkout HEAD -- MAP.md MAP.html` before the commit.

### `.adm-chrome`, `.ev-status`'s gate assertion, and the comma-stripped prose are noticed and left alone
Basis: handoff §2, "a fix that has grown past the defect is the wrong fix". (1) `e627c9d` also cut
`.adm-chrome` outright, not into a comment, and its long comment at `intranet.css:3172` now describes
a rule that does not exist; a comment that is merely stale is not a suppressed rule. (2) The pre-rebuild
comment said `gates/verify_v8.mjs` asserts on `.ev-fullmsg`; that gate is not in `npm run check` and the
class is rendered nowhere, so the assertion, if it still exists, was already false. (3) The same commit
stripped the space after every comma in this region of the file; cosmetic, untouched.
Reverse: nothing to undo.

### The two measurement scripts live in `/tmp`, not the repository
Basis: handoff §2, "No new script, gate, hook or file unless the pile cannot be done without one." The
rule-listing counter (`/tmp/cssrules.mjs`, 30 lines over the repo's own Playwright) and the welded-comment
scan are pasted in full in the evidence file so either can be re-run from it.
Reverse: nothing to undo.

### No phone notification was sent at the end of this pile
Basis: piles 1 and 2's decision of the same name.
Reverse: as pile 1.

### Pile 3's session ended before its own check reported; the launching session finished the pile rather than re-running it
Basis: the pile's `npm run check` was started as a background task at 02:27 and the print-mode session
ended its turn at 02:32 waiting for a notification that cannot reach it, exit 0, with the four files
staged and no commit. Handoff §4 pile 3 requires the check to end "everything passed" and a fresh-context
adversarial review of the diff before the commit. Both were done from the session that launched the
chain, on the same staged bytes: the check ended `everything passed — this is worth a deploy`, exit 0
(pasted in `PILE3-brace-and-ev-adm.md` §6), and the reviewer reported no correctness or requirement gap
(§7). Pile 4, which the chain had started on the dirty tree, was stopped after 90 seconds before it
wrote anything, so that pile 3 and pile 4 stay separate commits; it is relaunched alone after this commit.
Reverse: `git revert <pile-3 commit>`; the pile 4 relaunch is `~/bsi-overnight/20260905/pile4.sh`.

### The reviewer's two prose slips: one corrected in the evidence file, one left in the stylesheet comment
Basis: handoff §2, the reviewer flags only correctness or requirement gaps and "everything else is
optional and gets left"; the account rule to match counts exactly. "fourteen" → "fifteen" in
`PILE3-brace-and-ev-adm.md` §2 is a documentation count and costs nothing. The over-attribution in the
note at `intranet.css:2705` (`.ev-seg button` was cut outright by `e627c9d`, not commented) is a comment
that reaches no member; editing the stylesheet after the check would have required the check again.
Reverse: for the note, change "THE TWO RULES" wording at `intranet.css:2705` to say only `.ev-seg`'s
declarations sat inside a comment and `.ev-seg button` was removed outright; then `npm run check`.

---

## Pile 4 — H-03's four ux3 run identifiers

Evidence for every claim in this section: `docs/audit/2026-09-06/H-03-run-identifiers.md`.

### Each cited figure is re-driven on this Mac at the revision that produced it, with that revision's own copy of the gate, in a `git archive` tree outside the repository
Basis: handoff §4 pile 4, "Drive it to completion and record, for each figure … the revision, the
environment and the transcript" and its check, "the gate's own total pasted under each". Observation 249
(HANDOFF-20260905 §3): a finding reported against another revision has two variables moving at once, so
build a second tree at that revision and run the check on both. `29c2482` changed `gates/ux3.mjs` itself,
so 75 and 62 were produced by two different gates; measured with `git diff --stat`, the gate is
byte-identical across `c50f49c`, `304b270` and `1ebeaa7`, and across `29c2482`, `eb78487` and HEAD. The
trees are `~/bsi-overnight/20260905/ux3/<rev>/`, the repository's `node_modules` symlinked in, the
preview folded from each tree's own `repo/`. A fifth run at HEAD (`de75914`) gives the morning report its
"findings per gate" figure after pile 3's stylesheet edit.
Reverse: `rm -rf ~/bsi-overnight/20260905/ux3` — nothing in the repository depends on the trees.

### The 75 run is placed at `1ebeaa7`, the parent of `29c2482`, on the strength of that commit's own message
Basis: `29c2482`'s message, "75 findings -> 62, and nothing new appeared", describes the state before its
four repairs; `git rev-parse 29c2482^` is `1ebeaa7`. The three commits `1ebeaa7`, `29c2482` and `eb78487`
all carry the same `Claude-Session` trailer, so the 75 and 62 were measured in one cloud Claude Code
session on 4 September, not on this Mac and not through the bridge. That is recorded as the environment; no
transcript of that session exists in the repository, so the commit message and `HANDOFF-20260905.md` §2
are the transcripts named.
Reverse: nothing to undo — a finding; if a session transcript surfaces, the identifier file gains a line.

### The 76 and 77 transcripts are named by their path in the untracked `_review_materials_codex_2026-09-04/` folder, which is not committed by this pile
Basis: the two committed replies and the disposition already cite that folder by name in their first lines;
it is the external reviewer's material and whether it enters the repository is a records decision that has
stood untracked since 4 September. Handoff §2: no new file unless the pile cannot be done without one.
Reverse: `git add _review_materials_codex_2026-09-04` if he wants the transcripts versioned.

### Every transcript is pasted whole into the one identifier file rather than committed as five separate text files
Basis: handoff §2, "No new script, gate, hook or file unless the pile cannot be done without one"; §6, every
claim sits above the output that proves it. Five gate outputs of sixty to eighty lines fit one file.
Reverse: split the fenced blocks out into `docs/audit/2026-09-06/ux3-<rev>.txt` and link them.

### The six completed runs under `~/bsi-overnight/20260905/ux3/` are read, not repeated; this attempt runs everything in the foreground
Basis: the launcher's two facts — the previous attempt ended its session with a background task still
running (a print-mode session receives no notification when one ends), and the runs it designed are
complete, with `run.log` and `run2.log` holding archive time, gate sha, fold result and wall time for every
revision. Re-running would produce the same six transcripts from the same trees and prove nothing new.
Reverse: `bash ~/bsi-overnight/20260905/ux3/run.sh && bash ~/bsi-overnight/20260905/ux3/run2.sh` regenerates
every tree and transcript.

### 62 is recorded at `29c2482` and 58 at `eb78487`; neither number is adjusted, and the reply's sentence placing 62 at `eb78487` is corrected inside the new §7 paragraph rather than left standing beside it
Basis: `diff 29c2482/ux3.txt eb78487/ux3.txt` is exactly the four contrast lines (`v1.0.4`, `v1.0.3`, two
`·`) that `eb78487`'s own message says it fixed; the launcher's instruction to "report that as measured and
account for the difference from the transcripts, do not adjust either number to fit". The reply's stated
purpose is "to record where the review's evidence did not reproduce … ours included", and CLAUDE.md rule 3
(one copy of any fact) forbids a paragraph that names 58 sitting under a sentence that says 62 at the same
revision. The handoff asked for "one paragraph … replacing the sentence that says the identifiers are not
yet published"; the paragraph replaces that sentence and the one after it, and opens by saying so in
italics, so a reader of the pushed version sees what moved.
Reverse: `git revert <pile-4 commit>`; the two original sentences are in
`git show de75914:docs/audit/2026-09-05/REPLY-to-external-review-20260905-v2.md | sed -n 170,175p`.

### The known false positives are reported as 20 (ten `rf-arrow`, ten `#/area/*`), not the 22 the reply and handoff carry
Basis: `grep -c rf-arrow` is 10 in all six transcripts, from `c50f49c` to HEAD, and no run with twelve
exists on this Mac; `grep -c '#/area/'` is 10 in all six. HANDOFF-20260905 §3, observation 254: "Reproduce
the defect, then COUNT its instances", and the account rule that counts are re-derived, never carried.
The `app.js:25535` / `:25540` build site is confirmed as stated.
Reverse: nothing to undo — a finding; if a transcript with twelve `rf-arrow` lines surfaces, the identifier
file gains its name.

### `HANDOFF-20260905.md` §2's row — "62 findings" at `eb78487`, "12 of those P1s are rf-arrow" — is left as a dated record and not edited
Basis: pile 2's precedent, which corrected the same handoff's "two live logs" claim in the new files and
this log rather than by editing the handoff; the handoff is a snapshot addressed to the session that read
it, and the row's own next clause ("were real and are fixed") already points at 58. Handoff-overnight §2:
edit what exists in preference to adding, but a fix that has grown past the defect is the wrong fix; the
defect here is the unpublished identifiers, and the identifier file and the reply now hold the corrected
figures.
Reverse: change `62 findings (0 P0, 27 P1, 35 P2)` to `58 findings (0 P0, 23 P1, 35 P2)` and `12` to `10`
in that row.

### The reply is edited in a new commit; `7167f6d` is untouched
Basis: handoff §4 pile 4, "That reply has been pushed, so the edit is a new commit, never a rewrite of
`7167f6d`"; stop rule 2 names rewriting pushed history.
Reverse: `git revert <pile-4 commit>`.

### The morning report's tree-state section is captured with this pile's files staged, before its commit, and says so
Basis: handoff §6 asks for `status --porcelain`, `log @{u}..HEAD` and `reflog show origin/main` pasted under
the sentence that nothing was pushed, and the report itself lands in this pile's commit, so the commit's
own hash cannot appear inside it without amending; the reflog and the `@{u}..HEAD` list prove the negative
claim either way.
Reverse: nothing to undo; `git log --oneline @{u}..HEAD` after the commit shows the fifth line.

### The tier-1 check is run once more, in the foreground, on the staged tree, although this pile changes only `docs/` and `MAP.md`
Basis: handoff §7 lists `npm run check` as the tier-1 command that "must end everything passed", and pile 3
found the check failing at `7242c05` for a stale map after pile 2 added a file under `docs/` — the same
shape as this pile. Stop rule 3 counts check failures, so the count needs a fresh reading.
Reverse: nothing to undo.

### One phone notification is sent when this pile's commit exists, and none before
Basis: `badger-intranet-framework` Rule 0 — "Tell him on his phone when intranet work finishes … a build or
check finished, green or failed · a file is ready for him to open"; piles 1 and 2 each deferred theirs to
pile 4 as the run's finish. One line, under 200 characters, leading with what he acts on.
Reverse: nothing to undo — "Not sent" means he was already reading.
