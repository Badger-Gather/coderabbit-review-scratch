#!/usr/bin/env python3
"""
Job 2 — sort the package root's untracked pile. Three bins, per the 27 August run file:
  RECORD   → docs/history/<date>/   moved there in the main folder. Not tracked: the run file's
             three bins say only "still used" gets tracked, and the repository's own archive rule
             (archive/INDEX.md, 18 August) keeps history in git, not in folders. These were never
             committed, so whether the small text records should enter git once is Nicholas's
             call, put to him in the report.
  SCRATCH  → _to_delete/            moved in the main folder. Nothing is deleted: that is his.
  USED     → tracked                 copied into the worktree and committed; the main-folder copy
             stays where it is (identical bytes, so a later merge sees nothing to resolve).

    python3 _run/job2_sort.py --main "<main folder>"            # dry run: prints every move
    python3 _run/job2_sort.py --main "<main folder>" --apply

Every path is named here on purpose. A pattern would sort the next pile without anybody deciding.
"""
import shutil
import subprocess
import sys
from pathlib import Path

WT = Path(__file__).resolve().parent.parent
args = sys.argv[1:]
MAIN = Path(args[args.index('--main') + 1]).resolve() if '--main' in args else None
APPLY = '--apply' in args
if not MAIN or not (MAIN / '.git').exists():
    print('name the main folder with --main'); sys.exit(1)
HIST = 'docs/history/20260825'   # the date of the pile: every file in it is 24–26 August

# ---- the sort ----------------------------------------------------------------------------
RECORD = [
    # documents: round reports, specs, handoffs, the cleanup plan, the master prompt
    'CLEANUP-PLAN-20260825.md', 'CONSOLIDATION-20260825.md', 'GATE-AUDIT-20260825.md', 'HANDOFF-20260825.md',
    'MASTER-PROMPT-How-I-Work.md', 'SOY-FIX.md', 'SOY-QUEUE.md', 'SOY-RUN.md', 'SOY-SPEC.md',
    # the implementer reports the SDD loop wrote (ops/sdd/ holds the tracked evidence beside them)
    'ops/sdd/RES1FIX-report.yml', 'ops/sdd/RES2-report.yml',
]
COMMIT_DRAFTS = [
    # commit-message drafts: every commit landed (36 of 38 under the same first line; SOY-1 and
    # SOY-2 under other subjects), so git log already holds these words — scratch, not record
    'CHECKBLIND-COMMIT.txt', 'COMMIT-ANN-LINK.txt', 'COMMIT-AUG25-FIXES.txt', 'COMMIT-CALRULES.txt',
    'COMMIT-CALSIX.txt', 'COMMIT-CONSOLIDATION.txt', 'COMMIT-CSSTOKENS-20260829.txt', 'COMMIT-DEAD-GATES.txt',
    'COMMIT-EVENTS-20260828.txt', 'COMMIT-EVLINK.txt', 'COMMIT-EVMOD-20260828.txt', 'COMMIT-EXPORT-20260828.txt',
    'COMMIT-FIELDKIND-20260829.txt', 'COMMIT-LKUSED-20260829.txt', 'COMMIT-MARKUPKEY-20260829.txt',
    'COMMIT-MERGE-20260828.txt', 'COMMIT-ONELIST-20260829.txt', 'COMMIT-OURCOPY-20260829.txt',
    'COMMIT-QUIZ-COPY.txt', 'COMMIT-QUIZ-FIX.txt', 'COMMIT-ROSTERCOLS-20260829.txt', 'COMMIT-ROWLINES.txt',
    'COMMIT-RULES-FIX.txt', 'COMMIT-STAMPS-20260827.txt', 'COMMIT-TEMPLATES-20260829.txt',
    'COMMIT-UX3-ONEWALK.txt', 'COMMIT-UX3-WAIT.txt',
    'FIX1-COMMIT.txt', 'FIX2-COMMIT.txt', 'FIX3-COMMIT.txt', 'FIX4-COMMIT.txt', 'FIX5-COMMIT.txt',
    'SOY1-COMMIT.txt', 'SOY2-COMMIT.txt', 'SOY3-COMMIT.txt', 'SOY4-COMMIT.txt', 'SOY5-COMMIT.txt', 'SOY6-COMMIT.txt',
]
RECORD += [
    # one-round build scripts and their proofs: finished rounds, kept the way _history-20260825 keeps
    # the rounds before them (his 18 August ruling: one history folder inside the project)
    'ADD-ACCOUNT-WIZARD-BLOCK.js', 'ANN-LINK-BUILD.py', 'AUG25-CALRULES-BUILD.py', 'AUG25-DEADTRAINING-BUILD.py',
    'AUG25-DEMOAREA-BUILD.py', 'AUG25-EVLINK-NOTE-BUILD.py', 'AUG25-FIXES-BUILD.py', 'AUG25-PROGRAMS-TILES-BUILD.py',
    'AUG25-QUIZ-COPY-BUILD.py', 'AUG25-SELFNOTE-BUILD.py', 'CHECKBLIND-BUILD.py', 'CONSOLIDATE-BUILD.py',
    'FIX-DEAD-GATES-BUILD.py', 'FIX1-BUILD.py', 'FIX2-BUILD.py', 'FIX3-BUILD.py', 'FIX4-BUILD.py', 'FIX5-BUILD.py',
    'QUIZ-FIX-BUILD.py', 'RULES-FIX-BUILD.py', 'SOY1-BUILD.py', 'SOY2-BUILD.py', 'SOY3-BUILD.py', 'SOY4-BUILD.py',
    'SOY5-BUILD.py', 'SOY6-BUILD.py', 'UX3-ONEWALK-BUILD.py', 'UX3-WAIT-BUILD.py',
    'FIX1-VERIFY.mjs', 'FIX2345-VERIFY.mjs', 'SOY1-VERIFY.mjs', 'SOY2-VERIFY.mjs', 'SOY3-VERIFY.mjs',
    'SOY4-VERIFY.mjs', 'SOY5-VERIFY.mjs', 'SOY6-VERIFY.mjs',
    'clean-folder.sh', 'restore-dead-gates.sh',
    # design previews of the directorate pages (docs/DECISIONS.md and docs/directorates/*.md cite them)
    'tools/bd_preview', 'tools/eng_preview', 'tools/exec_preview', 'tools/look_preview', 'tools/nav_preview', 'tools/prog_preview',
    # one-off probes and reproductions from 21–26 August, each with its date in its header
    'ops/_probe_bootstrap.mjs', 'ops/_probe_contrastcheck.mjs', 'ops/_probe_empty.mjs', 'ops/_probe_evcells.mjs',
    'ops/_probe_prefs.mjs', 'ops/_probe_removekey.mjs', 'ops/_probe_rsxwidth.mjs', 'ops/_probe_signinfoot.mjs',
    'ops/_probe_sitesearch.mjs', 'ops/_probe_sitesearch_live.mjs', 'ops/_probe_skiplink.mjs', 'ops/_probe_soy.mjs',
    'ops/_probe_subnav.mjs', 'ops/_probe_trnbuttons.mjs', 'ops/_repro_compliance_badge.mjs', 'ops/_repro_mock_walk.mjs',
    'ops/_repro_published_walk.mjs', 'ops/_repro_skills_badge.mjs', 'ops/_repro_walk_completes.mjs', 'ops/_shot_training.mjs',
    # the editability pass's own scripts and probes (the editability-pass skill's rig, copied in on 26 August)
    'scripts',
    # the events port's working folder and its zip: the port landed on 18 August
    'events-port',
    # the compliance email project: not the site's, but a record of work done from this folder
    'email-compliance-aug31',
]
SCRATCH = COMMIT_DRAFTS + [
    'events-port.zip',            # a zip of the events-port folder beside it
    'skill-ledger.md',            # empty since 3 August
    'area-spill.png',             # byte-identical to the tracked repo/assets/img/photos/area-spill.png
    '_skel/cal-report.json',      # regenerated by gates/cal_skeleton.mjs on every run
]
USED = [
    # design records in the folder docs_budget declares as source; docs/DECISIONS.md, intranet.css
    # and app.js cite them by name
    'docs/directorates/business.md', 'docs/directorates/engagement-images.md', 'docs/directorates/engagement-port-plan.md',
    'docs/directorates/engagement.md', 'docs/directorates/wellness.md',
    # .gitignore names it as the tool that rebuilds MAP-VIZ.html
    'tools/make_map_viz.py',
]
# _run/ is this run's and is committed by it; node_modules is a link in the worktree only.

moved = []


def act(what, src, dst=None):
    line = f'  {what:8} {src}' + (f'  →  {dst}' if dst else '')
    print(line)
    moved.append(line)


def mv(src: Path, dst: Path):
    if APPLY:
        dst.parent.mkdir(parents=True, exist_ok=True)
        if dst.exists():
            print(f'  REFUSED: {dst} already exists'); sys.exit(1)
        shutil.move(str(src), str(dst))


def cp(src: Path, dst: Path):
    if APPLY:
        dst.parent.mkdir(parents=True, exist_ok=True)
        if src.is_dir():
            shutil.copytree(src, dst, dirs_exist_ok=True)
        else:
            shutil.copy2(src, dst)


missing = [p for p in RECORD + SCRATCH + USED if not (MAIN / p).exists()]
if missing:
    print('not in the main folder (already sorted, or never there):', missing)

untracked = set(subprocess.run(['git', 'ls-files', '--others', '--exclude-standard'], cwd=MAIN, capture_output=True, text=True).stdout.split('\n'))
unsorted = sorted(u for u in untracked if u and not u.startswith(('_run/', 'node_modules')) and not any(u == p or u.startswith(p.rstrip('/') + '/') for p in RECORD + SCRATCH + USED))
if unsorted:
    print('UNTRACKED AND NOT IN THE SORT (decide these before applying):')
    for u in unsorted:
        print('   ', u)

print(f'\n{"APPLYING" if APPLY else "DRY RUN"} — {len(RECORD)} records, {len(SCRATCH)} scratch, {len(USED)} used')
for p in RECORD:
    src = MAIN / p
    if not src.exists():
        continue
    rel = Path(HIST) / p
    mv(src, MAIN / rel)
    act('record', p, rel)
for p in SCRATCH:
    src = MAIN / p
    if not src.exists():
        continue
    dst = MAIN / '_to_delete' / p
    mv(src, dst)
    act('scratch', p, f'_to_delete/{p}')
for p in USED:
    src = MAIN / p
    if not src.exists():
        continue
    cp(src, WT / p)
    act('used', p, '(tracked; main copy stays)')

if APPLY:
    (WT / '_run' / 'job2-moves.txt').write_text('\n'.join(moved) + '\n', encoding='utf-8')
    print('\nwritten: _run/job2-moves.txt — now `git add` docs/history/20260825 and the USED paths in the worktree')
