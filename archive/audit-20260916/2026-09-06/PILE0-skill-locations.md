# Pile 0 — where the live skill files are

Run on Nicholas's Mac in Claude Code, 5–6 September 2026, at repository HEAD `a574c9f`. Nothing
outside `docs/audit/2026-09-06/` was changed. Decisions taken from this are in
`DECISIONS-overnight.md` §Pile 0.

## Answer

**This runtime reads and can write `~/.claude/skills/<name>/SKILL.md`.** It is a real directory
tree, owner-writable, not a symlink, not under git, with no sync marker. **It is also stale:** the
eight skills pile 1 must edit were last written there on 25–26 Aug, while the account library
changed them between 28 Aug and 5 Sep. Three other copies exist on this Mac; none is read by this
runtime and none can push to the account.

| Copy | Skills | Newest file | Read by | Writable from here | Reaches the account |
|---|---:|---|---|---|---|
| `~/.claude/skills/` | 33 | 26 Aug 22:18 | **Claude Code (this run)** | yes | no |
| `~/Library/Application Support/Claude/local-agent-mode-sessions/skills-plugin/<session>/<session>/skills/` | 79 | 5 Sep 01:31 | Cowork, one session's download | on disk yes, in effect no — rewritten per session | no |
| `~/Downloads/skills-export-20260904/skills/` | 75 | 4 Sep 01:16 | nobody (a package for ChatGPT) | yes | no |
| `~/.agents/skills/` | 75 | 4 Sep 02:11 | Codex CLI | yes | no |

The account library itself (claude.ai / Cowork) is the copy of record. Its sync manifest
(`_source/claude-sync-manifest.json` in the export) lists 75 skills with `skillId`s and `updatedAt`
stamps and no local path; it is written only by uploading a skill in the app.

## The three handoff commands

```
$ ls -la ~/.claude/skills/ | head
total 0
drwxr-xr-x  35 nicholassinn  staff  1120 Aug 26 01:27 .
drwxr-xr-x@ 26 nicholassinn  staff   832 Sep  5 01:32 ..
drwxr-xr-x   4 nicholassinn  staff   128 Aug 25 23:18 audit-rig
drwxr-xr-x   4 nicholassinn  staff   128 Aug 25 23:18 badger-directorate-page
drwxr-xr-x   5 nicholassinn  staff   160 Aug 25 23:18 badger-drive-images
drwxr-xr-x   4 nicholassinn  staff   128 Aug 25 23:18 badger-intranet-design
drwxr-xr-x   5 nicholassinn  staff   160 Aug 25 23:18 badger-intranet-framework
drwxr-xr-x   6 nicholassinn  staff   192 Aug 25 23:18 badger-motion-gifs
drwxr-xr-x   4 nicholassinn  staff   128 Aug 25 23:18 bss-intranet-copy

$ find ~/.claude -maxdepth 3 -name SKILL.md | head -5
/Users/nicholassinn/.claude/skills/planning-with-files/SKILL.md
/Users/nicholassinn/.claude/skills/overnight-fix/SKILL.md
/Users/nicholassinn/.claude/skills/edit-layer/SKILL.md
/Users/nicholassinn/.claude/skills/skill-audit/SKILL.md
/Users/nicholassinn/.claude/skills/badger-intranet-framework/SKILL.md

$ grep -rl 'name: badger-intranet-framework' ~/.claude
/Users/nicholassinn/.claude/projects/-Users-nicholassinn-Documents-Claude-Projects-Badger-Supports--2--BSS-Intranet-Transfer-v23/2287695f-0579-4ad4-aec5-ccbee63a193c.jsonl
/Users/nicholassinn/.claude/projects/-Users-nicholassinn/04e908bb-2cfd-4c47-a15e-feda42a23700.jsonl
/Users/nicholassinn/.claude/skills/badger-intranet-framework/SKILL.md
```

## Why `~/.claude/skills` is the copy this runtime reads

The skill list this session was started with names exactly these 33 and no others (plus `fold` and
`gates` from `.claude/commands/`). Skills that exist only in the account copies — `algorithmic-art`,
`audit-grade-workbooks`, `project-instructions-writer`, 42 in all — are absent from it.

```
$ ls ~/.claude/skills
audit-rig badger-directorate-page badger-drive-images badger-intranet-design badger-intranet-framework
badger-motion-gifs bss-intranet-copy bss-intranet-wizards co-writer content-extractor de-ai-design
decision-interview edit-layer editability-pass i-have-adhd import-memory master-prompt-writer
netlify-backend-local-first org-voice overnight-fix photo-compliance-scan planning-with-files
policy-gap-audit policy-map pptx preflight-auth-check self-contained-preview skill-audit skill-loop
static-site-kit theme-factory unattended-run-protocol web-design-system

$ for d in <the 8 target skills>; do [ -L ~/.claude/skills/$d ] && echo SYMLINK || echo "real dir, writable=$([ -w ~/.claude/skills/$d/SKILL.md ] && echo yes)"; done
badger-intranet-framework      real dir, SKILL.md writable=yes dir writable=yes
master-prompt-writer           real dir, SKILL.md writable=yes dir writable=yes
unattended-run-protocol        real dir, SKILL.md writable=yes dir writable=yes
audit-rig                      real dir, SKILL.md writable=yes dir writable=yes
bss-intranet-copy              real dir, SKILL.md writable=yes dir writable=yes
skill-loop                     real dir, SKILL.md writable=yes dir writable=yes
netlify-backend-local-first    real dir, SKILL.md writable=yes dir writable=yes
badger-intranet-design         real dir, SKILL.md writable=yes dir writable=yes

$ git -C ~/.claude/skills rev-parse --show-toplevel
fatal: not a git repository (or any of the parent directories): .git
```

## Why it is stale: the eight target skills against the account mirror

`cl` = `~/.claude/skills`; `ac` = the Cowork session folder, the freshest account mirror on this
Mac. "cl-only" and "ac-only" are `diff` line counts on `SKILL.md`; "files≠" is `diff -rq` over the
whole skill folder.

```
skill                           cl_ln  ac_ln  cl-only  ac-only   files≠
badger-intranet-framework         294    314       32       53        5
master-prompt-writer              498    533       42       78        1
unattended-run-protocol            33     35        1        3        2
audit-rig                         450    460        0       10        2
bss-intranet-copy                 345    345        0        0        0
skill-loop                        193    197        0        4        9
netlify-backend-local-first       207    207        0        0        0
badger-intranet-design            457    490        2       35        2
```

Account `updatedAt` from the sync manifest against the local mtime:

```
unattended-run-protocol        account updatedAt=2026-08-28T03:05:19Z  local ~/.claude mtime=2026-08-26T04:26:04Z
audit-rig                      account updatedAt=2026-08-28T03:05:05Z  local ~/.claude mtime=2026-08-26T04:51:12Z
badger-intranet-design         account updatedAt=2026-08-28T03:04:57Z  local ~/.claude mtime=2026-08-26T04:53:20Z
skill-loop                     account updatedAt=2026-08-28T03:34:26Z  local ~/.claude mtime=2026-08-26T05:37:02Z
badger-intranet-framework      account updatedAt=2026-09-03T06:24:03Z  local ~/.claude mtime=2026-08-26T09:08:10Z
master-prompt-writer           account updatedAt=2026-08-26T04:26:36Z  local ~/.claude mtime=2026-08-26T05:27:46Z
bss-intranet-copy              account updatedAt=2026-08-26T04:26:23Z  local ~/.claude mtime=2026-08-26T04:54:58Z
netlify-backend-local-first    account updatedAt=2026-08-26T04:26:17Z  local ~/.claude mtime=2026-08-26T09:09:42Z
```
(The manifest is dated 4 Sep 06:16Z. The Cowork mirror was rewritten after it — framework at 4 Sep
21:14 local, master-prompt-writer at 5 Sep 01:31 local — so the mirror is ahead of the manifest for
those two.)

Every line that exists only in the Claude Code copy is older text the account copy replaced. The
framework's, in full (`<` = Claude Code only, `>` = account only), abridged to the first 160
characters per line:

```
12,13c12,18
< **`RUN.md` at the package root outranks this file on process and on the queue.** Where they disagree, `RUN.md` and
< the source code win, and this file is corrected in the same session.
---
> **The package's own documents outrank this file on process and on the queue.** The map is `README.md`'s
> six-document table (...); the queue is `QUEUE.md`, one item in five parts
> (Why · Build · Accept · Files · Lane). **`RUN.md`, `BUILD-LOCK.md` and `BUILD-STATE.md` no longer exist** (checked against
> `git ls-files`, 3 Sep 2026) — a handoff, a rule or `QUEUE.md`'s own header citing any of them is stale; the state block
> lives in `docs/WORK.md`. ...
159c168
< 2. **Take `BUILD-LOCK.md`** — re-read it from disk first, never a copy from session start.
---
> 2. **There is no lock file.** `BUILD-LOCK.md` is gone; concurrency is the re-read-before-write rules below plus `node ops/commit_scope.mjs --snapshot` before
181c190
< `roundtrip`, `spacing`, `rules`, `integrity`, `states`, `editable`; offer it as one plain step, wait, and say plainly
---
> `roundtrip`, `rules`, `integrity`, `editable`, `skeleton` (`spacing` and `states` no longer exist, 28 Aug 2026); offer it as one plain step, wait, and say pla
231c243
< - **Adding a route means adding it to every gate's `ROUTES` list in the same edit** (`ux3`, `spacing`, `rules`, `editable`); `integrity.mjs` check 7c enforces
---
> - **Adding a route means adding it to every gate's `ROUTES` list in the same edit** (`ux3`, `rules`, `editable`; `spacing` is gone); `integrity.mjs` check 7c
```

The other two skills with Claude-Code-only lines:

```
--- badger-intranet-design
< | Red | `#B60000` | `#FBECEC` | Executive |
> | Red | `#a40000` | `#FBECEC` | Executive |
> ... **The Executive red is `#a40000` — a shade darker than the `#B60000` primary — ruled 28 Aug 2026 ...

--- unattended-run-protocol
> 8. **Every claim about what the run did to the outside world is read back from the artefact that holds the evidence — never from memory of the run.**
< Before the first deliverable goes out: interpretation stated · ...      (same line, re-wrapped)
> Before the first deliverable goes out: interpretation stated · ...
```

`skill-loop/references/prune.md` has 73 Claude-Code-only lines: an inline `measure_library.py`
script that the account copy replaced with `scripts/measure.py` (an account-only file) and one
command line.

## The Downloads export and the Codex copy

`~/Downloads/skills-export-20260904/README.md`: "75 skills from Nicholas Sinn's Claude account
library, packaged for ChatGPT. Every `SKILL.md` is byte-for-byte identical to the Claude original".
Its Route 1 is `cp -R skills/* ~/.agents/skills/`, and that is what `~/.agents/skills` is:

```
$ diff -rq ~/.agents/skills ~/Downloads/skills-export-20260904/skills
Only in /Users/nicholassinn/Downloads/skills-export-20260904/skills: .staging
```

Against the Cowork mirror, the export is identical for six of the eight targets and older for two:

```
badger-intranet-framework: 1 differing entries   (SKILL.md: export 305 lines, mirror 314)
master-prompt-writer: 1 differing entries        (SKILL.md: export 498 lines, mirror 533)
unattended-run-protocol: 0   audit-rig: 0   bss-intranet-copy: 0   skill-loop: 0
netlify-backend-local-first: 0   badger-intranet-design: 0
```

## Pile 1's "known defect" is already fixed in the account copy

```
$ grep -n -i 'time estimate\|mandatory, no exceptions' "<mirror>/master-prompt-writer/SKILL.md"
31:   **NO TIME ESTIMATES, of any kind, anywhere in the prompt.** Reversed 14 August 2026 and
33:   "a time estimate is mandatory, no exceptions" instruction of 3 August 2026 that stood in this
412:- [ ] **No time estimate anywhere** — not in the header, not on a queue item, not in the closing

$ grep -n -i 'mandatory' ~/.claude/skills/master-prompt-writer/SKILL.md
31:   **And a time estimate — mandatory, no exceptions.** A headline figure for the whole prompt, in
```

The Claude Code copy, the export and the Codex copy all still carry the 3 August wording at line 31.
After the refresh in `DECISIONS-overnight.md`, the Claude Code copy will not.

## Pile 1's check needs a module this Mac does not have

```
$ python3 ~/.claude/skills/skill-loop/scripts/quick_validate.py ~/.claude/skills/master-prompt-writer
Traceback (most recent call last):
  File ".../skill-loop/scripts/quick_validate.py", line 8, in <module>
    import yaml
ModuleNotFoundError: No module named 'yaml'

$ python3 --version; python3 -m pip --version
Python 3.9.6
pip 21.2.4 (python 3.9)
```

Only the system interpreter is present (no Homebrew or pyenv Python). `python3 -m pip install --user
pyyaml` is what pile 1 needs before its check can run; `python3 -m pip uninstall -y pyyaml` undoes
it. Pile 1 logs that decision when it takes it.

## Incidental

`python3 tools/make_map.py --help` does not print help; it regenerates `MAP.md`. It ran once during
this probe and produced no change to the tracked file:

```
$ python3 tools/make_map.py --help
MAP OK — wrote MAP.md: 1196 tracked files, 119 actions, 26 modules, 66 routes, 93 import edges
$ git --no-optional-locks status --porcelain | grep -v '^??'
(no output)
```

## Removed

Nothing. Pile 0 is a probe; it changed no skill file and no repository file outside this folder.
