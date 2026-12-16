# Pile 1 — 47 OPEN observations, distilled

Run on Nicholas's Mac in Claude Code, night of 5–6 September 2026, base commit `9038fe9` (pile 0). Decisions
taken in this pile are in `DECISIONS-overnight.md` §Pile 1. Nothing under `repo/`, `ops/`, `netlify/` or
`package*.json` changed, so this pile triggers no paid build.

**The interpretation executed:** refresh the eight target skills in `~/.claude/skills` from the account mirror
(pile 0's decision), then dispose every OPEN entry in `skill-observations/log.md` against the live file it is
tagged to — quoting the covering line for a fold, editing the skill for an action — and deliver the changed skill
folders for upload.

## Counts

| | |
|---|---|
| OPEN entries at the start | **47** (of 261) |
| ACTIONED | **42** |
| FOLDED | **5** |
| DISCARDED | **0** |
| OPEN at the end | **0** |
| Log entries before / after | **261 / 261** (`grep -c '^### Observation'`) |
| Log bytes before / after | 485,402 / 501,917 — grew, never shrank |

The FOLDED share is low (5 of 47, not the third distil.md says to expect) for the reason distil.md names: most of
these entries date from 28 Aug–5 Sep and the account copies of the target skills were last written 26 Aug–3 Sep,
so the backlog was genuinely unheld rather than restated. The five that folded are the ones the 3 Sep and 5 Sep
sessions had already written into the framework body (234, 242, 252, 255) plus one whose conflict no longer
exists (222).

| tagged skill | entries | ACTIONED | FOLDED | DISCARDED | OPEN |
|---|---:|---:|---:|---:|---:|
| `badger-intranet-framework` | 20 | 17 | 3 | 0 | 0 |
| `unrouted` | 7 | 5 | 2 | 0 | 0 |
| `unattended-run-protocol` | 5 | 5 | 0 | 0 | 0 |
| `audit-rig` | 5 | 5 | 0 | 0 | 0 |
| `master-prompt-writer` | 4 | 4 | 0 | 0 | 0 |
| `bss-intranet-copy` | 3 | 3 | 0 | 0 | 0 |
| `netlify-backend-local-first` | 1 | 1 | 0 | 0 | 0 |
| `skill-loop` | 1 | 1 | 0 | 0 | 0 |
| `badger-intranet-design` | 1 | 1 | 0 | 0 | 0 |

## Every entry

| # | tagged skill | disposition | title |
|---:|---|---|---|
| 207 | `bss-intranet-copy` | ACTIONED | the copy skill's round-trip reference described an exporter that no longer exists |
| 208 | `bss-intranet-copy` | ACTIONED | a copy rewrite renamed headings and left every cross-reference to them standing |
| 213 | `badger-intranet-framework` | ACTIONED | a quiz field is a list on one track and a string on another, and the renderer accepts both |
| 214 | `badger-intranet-framework` | ACTIONED | a whole-list override hides every shipped row added after it, and no gate can see it |
| 215 | `netlify-backend-local-first` | ACTIONED | the live database is reachable from the session container over HTTPS, and memory said it was not |
| 216 | `unrouted` | ACTIONED | one sanitiser loop over three buckets destroyed the only bucket whose values are objects |
| 218 | `master-prompt-writer` | ACTIONED | the intranet profile inside master-prompt-writer describes a package that no longer exists |
| 219 | `unattended-run-protocol` | ACTIONED | for an unattended Claude Code run, the launch line is the read-only contract, and a probe proves it |
| 220 | `master-prompt-writer` | ACTIONED | an allowlist protects tools, a copy protects the tree, and conduct protects the rest — say which in the same sentence |
| 221 | `badger-intranet-framework` | ACTIONED | Finder duplicates named "* 2" are unreadable through the bridge, and a tar that dies on them ships nothing |
| 222 | `unrouted` | FOLDED | CLAUDE.md's "no time estimates" and the account preference for concrete estimates collided on one document |
| 223 | `master-prompt-writer` | ACTIONED | the tool a prompt names for reading a site must be tried once against that site before the prompt ships |
| 224 | `unattended-run-protocol` | ACTIONED | a `>` redirect is a file write to the permission system, so a "read-only" repair that redirects into the tree is refused |
| 225 | `skill-loop` | ACTIONED | account skills load into a headless run and a build skill's rules can shadow a read-only audit — deny the Skill tool when the prompt is the only instruction set |
| 226 | `unattended-run-protocol` | ACTIONED | `--fallback-model` switches on a safeguard refusal as well as on overload, silently — a security run's model is chosen per phase and read back afterwards |
| 227 | `unattended-run-protocol` | ACTIONED | `Bash(prefix:*)` is the prefix plus a space plus `*`, so a prefix that ends mid-path never matches the path that continues it |
| 229 | `badger-intranet-framework` | ACTIONED | a content sweep that verifies by digest equality counts a broken-on-screen value as correct — the Links note proved it |
| 230 | `badger-intranet-framework` | ACTIONED | a markup-in-content sweep must trace the data-flow into innerHTML, not grep file contents — my sweep missed a live stored-XSS the owner found |
| 231 | `unattended-run-protocol` | ACTIONED | a backgrounded launcher dies with the task group when the Cowork run is stopped — nohup did not protect it, and a killed status is not a lost run |
| 232 | `master-prompt-writer` | ACTIONED | a reworded commit sha is chased through the RECORDS, never string-substituted into the LOGS |
| 233 | `badger-intranet-framework` | ACTIONED | fix one helper in a family and check the whole family — edf shares edt's hole, and renderNotFound is inert only by a serialization accident |
| 234 | `badger-intranet-framework` | FOLDED | a report-only header with no reporting endpoint is a measurement with no reader — name the reader in the same line as the header |
| 235 | `badger-intranet-framework` | ACTIONED | the bundled Chromium is absent in the Cowork sandbox and needs one library it cannot install |
| 236 | `badger-intranet-design` | ACTIONED | a nowrap chip inside a grid card pushed every card 100px past a 390px container |
| 237 | `bss-intranet-copy` | ACTIONED | the native `required` attribute pre-empts the copy skill's error sentence |
| 238 | `badger-intranet-framework` | ACTIONED | the device VM runs the fold and the five fast gates — a preview no longer needs the tar-and-split transfer |
| 240 | `badger-intranet-framework` | ACTIONED | a subagent's `~` is not the orchestrator's `~`, so a brief that uses one names a different tree |
| 241 | `badger-intranet-framework` | ACTIONED | `git apply --check` on a patch series is a false negative, because it tests every patch against the same base |
| 242 | `badger-intranet-framework` | FOLDED | `grep -c` returning zero exits 1, which kills the `set -e` chain it was counting inside |
| 243 | `badger-intranet-framework` | ACTIONED | three delivered scripts in a row assumed their own depth below the repo root, and all three broke the same way |
| 245 | `unrouted` | ACTIONED | the site's own source repository was public, and forty minutes of minified-asset archaeology answered less than one `git clone` |
| 246 | `unrouted` | ACTIONED | the container's egress proxy blocks headless Chromium, and the fetched copy served locally answered every rendering question anyway |
| 247 | `unrouted` | ACTIONED | the defect found by rendering was already an open issue in the project's own tracker, filed twenty months earlier |
| 248 | `unrouted` | ACTIONED | the architecture the README describes is the current one; the architecture in the deleted files is the one that explains the current one |
| 249 | `audit-rig` | ACTIONED | a control tree at the audit's own revision separated three findings from the runner that produced them |
| 250 | `badger-intranet-framework` | ACTIONED | the biggest screen by DOM nodes had the fewest tab stops, again |
| 251 | `badger-intranet-framework` | ACTIONED | nothing survives a device-bridge call, and the build the framework says cannot run there does run |
| 252 | `badger-intranet-framework` | FOLDED | the build-skip rule watches paths, so a commit of pure comments buys a full paid build and an identical bundle |
| 253 | `badger-intranet-framework` | ACTIONED | a decision was put to the owner about a state that had already moved |
| 254 | `audit-rig` | ACTIONED | a defect that reproduced on every run had reached zero production rows, and counting took one read |
| 255 | `unrouted` | FOLDED | three sweeps for a secret all used a filename the filesystem does not use for the case that mattered |
| 256 | `badger-intranet-framework` | ACTIONED | a spent patch that still applies is indistinguishable from a live one |
| 257 | `badger-intranet-framework` | ACTIONED | a directory add is `git add -A` wearing a smaller costume, and the rule against one did not cover the other |
| 258 | `audit-rig` | ACTIONED | a tab-stop count is two numbers, and a one-column table silently picks one |
| 259 | `audit-rig` | ACTIONED | a `<summary>` is a tab stop of the fold it closes, and the obvious rule loses 75 of them |
| 260 | `badger-intranet-framework` | ACTIONED | `git status` through the device bridge leaves a lock the bridge cannot delete |
| 261 | `audit-rig` | ACTIONED | when two environments disagree about a gate, the disagreement is the finding |

## The refresh, as run

```
$ (cd ~/.claude/skills && tar -czf ~/.claude/skills-backup-20260906-pile0base.tgz <the eight>)
-rw-r--r--  1 nicholassinn  staff  228659 Sep  5 01:45 /Users/nicholassinn/.claude/skills-backup-20260906-pile0base.tgz
8            # SKILL.md files in the tarball
$ rsync -a --delete "$C/<skill>/" "$S/<skill>/"   # ×8
refreshed
all eight identical to mirror    # diff -rq, each of the eight
$ grep -n -i 'time estimate\|mandatory, no exceptions' ~/.claude/skills/master-prompt-writer/SKILL.md
31:   **NO TIME ESTIMATES, of any kind, anywhere in the prompt.** Reversed 14 August 2026 and
33:   "a time estimate is mandatory, no exceptions" instruction of 3 August 2026 that stood in this
412:- [ ] **No time estimate anywhere** — not in the header, not on a queue item, not in the closing
```

The "known defect" in handoff §4 — master-prompt-writer's mandatory time estimate — was cut by the refresh, as
pile 0 predicted; no second wording was written.

## The skill files, before and after

| skill | Claude Code copy before the run | after the refresh from the account mirror | after pile 1 |
|---|---:|---:|---:|
| `badger-intranet-framework` | 294 | 314 | 336 |
| `master-prompt-writer` | 498 | 533 | 544 |
| `unattended-run-protocol` | 33 | 35 | 45 |
| `audit-rig` | 450 | 460 | 498 |
| `bss-intranet-copy` | 345 | 345 | 352 |
| `skill-loop` | 193 | 197 | 197 |
| `netlify-backend-local-first` | 207 | 207 | 226 |
| `badger-intranet-design` | 457 | 490 | 499 |

`master-prompt-writer` is over skill-loop's 500-line body cap — it arrived over it from the account (533) and this
pile removed the 32-line rotten intranet profile and added four rules for a net +11. **Parked**, see below.
`audit-rig` (498) and `badger-intranet-design` (499) sit at the cap.

## The checks

Every skill file parses (`python3 ~/.claude/skills/skill-loop/scripts/quick_validate.py <dir>`, PyYAML installed to
the user site for it):

```
badger-intranet-framework      Skill is valid!
master-prompt-writer           Skill is valid!
unattended-run-protocol        Skill is valid!
audit-rig                      Skill is valid!
bss-intranet-copy              Skill is valid!
skill-loop                     Skill is valid!
netlify-backend-local-first    Skill is valid!
badger-intranet-design         Skill is valid!
```

`npm run check` on the tree after every edit in this pile (nothing under `repo/` changed; run as the standing tier-1
sanity check), last lines:

```
  ok   a copy of the whole intranet, taken and put back  — 96 passed, 0 failed

everything passed — this is worth a deploy


[exited with code 0]
```

## What was removed

- **`audit-rig/SKILL.md`**: a five-line bullet under Law 2 ("A calibration that parses its subject's stdout cuts
  the verdict tail off FIRST …") was present twice, verbatim, in the account copy. One copy deleted.
- **`master-prompt-writer/SKILL.md`**: the 32-line Badger Supports Intranet profile that restated the package's
  facts — `RUN.md` as governing document, `BUILD-STATE.md`'s state block, `TRANSFER.md`, `verify_v8` at 582 s,
  `ux3` at 855 s, `roundtrip` at 297 s, the `spacing` and `states` gates, `cal_spacing` 3/3 — every one stale
  against the tree. Replaced by three pointers and the two rules the package cannot state about itself.
- **`badger-intranet-framework/SKILL.md`**: the paragraph "THE DEVICE BRIDGE CANNOT RUN THIS BUILD. Copy the
  package into the session container …" — measured wrong on 3–4 Sep and replaced by the narrower limits.
- **`bss-intranet-copy`**: the eight-column schema and the two command lines (`--out out/copy-review/ # 14 CSVs`)
  that crash against the current exporter, in SKILL.md and at the top of `references/round-trip.md`.
- **`badger-intranet-design/SKILL.md`**: the sentence "`fonts.googleapis.com` is unreachable from the cloud
  sandbox", which has been false as often as true; replaced by "measure".

## What was parked

- **`master-prompt-writer` is 544 lines against a 500-line cap.** A split one level deep is skill-loop's Prune
  action, not distillation, and which sections move is a fork; it needs one decision from Nicholas (or a
  session told to take it).
- **Executive red disagrees between two skills**: the framework's Design tokens paragraph says `#B60000`, the
  design skill rules `#a40000` (28 Aug 2026). One line to fix once he confirms which skill is wrong.
- **The copy round trip's two halves may not read the same columns**: the exporter writes `Keep / Change / Cut`
  and `Your rewrite`; the importer's docstring reads `New text` / `Delete?`. Whether the importer still applies a
  sheet the current exporter writes is a repo question; the copy skill now says stop and ask if they disagree.

## Where the changed skills are

- **`_skills-20260906/`** at the repository root, untracked (the 28 Aug precedent): the eight folders exactly as
  `~/.claude/skills` now holds them, ready to upload to the account library. `~/.claude/skills` is what this
  runtime reads and was edited in place.
- **`docs/audit/2026-09-06/PILE1-skill-changes.diff`**: `diff -ru` from the Claude Code copy as it stood before the
  run (the pile-0 backup) to the folders above — so it shows the refresh AND the distillation together, 1,724
  lines. Read-only evidence; its left side lives outside the repo, so it is not an applyable patch.
- **Reverse everything in `~/.claude/skills`**: `cd ~/.claude/skills && rm -rf <the eight> && tar -xzf
  ~/.claude/skills-backup-20260906-pile0base.tgz`.
