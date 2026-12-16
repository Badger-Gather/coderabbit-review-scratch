# Pile 2 — the observation-log fork: evidence

Run on Nicholas's Mac, Claude Code, base commit `59a809b` (pile 1's commit). Every claim in the
pile 2 section of `DECISIONS-overnight.md` sits above the output that proves it here. Commands were run
against the tree as committed by this pile; the "before" figures come from the backup tarball taken
before any edit.

## 1 · Entries per log, before and after — the pile's own check

Before, from the backup taken before any edit; after, from the files as committed.

```
$ for each live log: grep -c "^### Observation"  (before = backup tarball, after = on disk)
before 261  after 261  BSS Intranet Transfer v23/skill-observations/log.md
before 178  after 178  Admin/skill-observations/log.md

$ everything from "### Observation 1:" to end of file, before vs after, byte compare
identical  3318 lines  BSS Intranet Transfer v23/skill-observations/log.md
identical  2526 lines  Admin/skill-observations/log.md
```

Neither log lost an entry. Only the header above Observation 1 changed in each.

## 2 · The eight logs, measured: numbers, titles, lineage

```
$ python3: parse "### Observation N: title" from every log; compare title sets
titles shared by INT and ADM: 0
ADM numbers used twice: [153]
INT      entries= 261 range=1-261  same-number-same-title-as-INT= 261 as-ADM=   0 in-neither=0
ADM      entries= 178 range=1-177  same-number-same-title-as-INT=   0 as-ADM= 178 in-neither=0
copy     entries= 190 range=1-190  same-number-same-title-as-INT= 190 as-ADM=   0 in-neither=0
copy2    entries= 194 range=1-194  same-number-same-title-as-INT= 194 as-ADM=   0 in-neither=0
copy3    entries= 201 range=1-201  same-number-same-title-as-INT= 201 as-ADM=   0 in-neither=0
copy4    entries= 225 range=1-225  same-number-same-title-as-INT= 225 as-ADM=   0 in-neither=0
rp-main  entries=  31 range=1-31   same-number-same-title-as-INT=  31 as-ADM=   0 in-neither=0
rp-base  entries=  31 range=1-31   same-number-same-title-as-INT=  31 as-ADM=   0 in-neither=0
```

Every one of the six copies is a strict prefix of the live `INT-` log by number and title, including the
two under `Admin/`, and none of them holds an entry the live log lacks. The two live logs share zero titles.

## 3 · Where each log lives and whether git covers it

```
$ per folder: git rev-parse --short HEAD; git status --porcelain | wc -l
BSS Intranet Transfer v23            HEAD=59a809b dirty=53
Admin                                HEAD=fatal: not a git repository (or any of the parent directories): .git dirty=0
BSS Intranet Transfer v23 copy       HEAD=e4ee755 dirty=77
BSS Intranet Transfer v23 copy 2     HEAD=e77aa4d dirty=109
BSS Intranet Transfer v23 copy 3     HEAD=ae98da1 dirty=126
BSS Intranet Transfer v23 copy 4     HEAD=983b927 dirty=36
Admin/_rp-main                       HEAD=fatal: not a git repository: /sessions/rcw-01ws8mcgrupgfvhqz6h5scqz/mnt/BSS Intranet Transfer v23/.git/worktrees/_rp-main dirty=0
Admin/_rp-base                       HEAD=fatal: not a git repository: /sessions/rcw-01ws8mcgrupgfvhqz6h5scqz/mnt/BSS Intranet Transfer v23/.git/worktrees/_rp-base dirty=0
```

`Admin/` is not a git repository, so its `skill-observations/` folder was backed up before editing; its `README.md` did not exist before this pile:

```
$ tar -tzvf ~/.claude/observation-logs-backup-20260906-pile2base.tgz   (size, path)
      0 Admin/skill-observations/
 363814 Admin/skill-observations/log.md
  13688 Admin/skill-observations/cross-cutting-principles.md
     11 Admin/skill-observations/last-review-date.txt
    174 Admin/skill-observations/skill-usage.tsv
      0 BSS Intranet Transfer v23/skill-observations/
 501917 BSS Intranet Transfer v23/skill-observations/log.md
   1182 BSS Intranet Transfer v23/skill-observations/skill-usage.tsv
```

## 4 · What changed

- `skill-observations/log.md` (INT): the 22-line header replaced by a 23-line one that declares `INT-`,
  names the `ADM-` log and the six snapshots, and records in one line the 9 Aug note it supersedes.
- `Admin/skill-observations/log.md` (ADM): title gains `(prefix ADM-)`; one paragraph added inside the
  existing closed-log note. The closed note itself is untouched.
- `skill-observations/README.md` and `Admin/skill-observations/README.md`: new, one screen each, the
  same table of eight logs; each says which one it sits beside.
- `MAP.md`, `MAP.html`: regenerated; the folder's file count moved from 2 to 3. Only `MAP.md` is tracked.

**Removed:** the 9 Aug standing instruction to renumber this log into the other one, which had been
sitting at the top of the live log for four weeks after the ruling that made it wrong.

## 5 · `npm run check`

```
  ok   named grants, and what they do not reach  — 22 passed, 0 failed
  ok   the resource file round trip and its history  — 38 passed, 0 failed
  ok   the events file, the training file, and rolling the site back  — 38 passed, 0 failed
  ok   progress held on the device, and one boot request  — 27 passed, 0 failed
  ok   the roster upload and the directorate assignment  — 44 passed, 0 failed
  ok   the privacy notice: what may be stored, what is served  — 29 passed, 0 failed
  ok   the roster export, and uploading it again  — 18 passed, 0 failed
  ok   the safety refusals — who may do what, and what may be stored  — 181 passed, 0 failed
  ok   every action, every tier of caller  — 1200 passed, 0 failed
  ok   the file against the database, for the three editable lists  — 218 passed, 0 failed
  ok   the peer support group's lead and Wellness & Support contact  — 50 passed, 0 failed
  ok   a copy of the whole intranet, taken and put back  — 96 passed, 0 failed

everything passed — this is worth a deploy


```
