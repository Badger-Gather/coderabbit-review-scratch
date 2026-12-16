#!/bin/bash
# ---------------------------------------------------------------------------
# Batch 3 + lanes + the review fixes + your DATA-009 work — 92 commits on 4b25af8.
#
# WHAT IT DOES: refuses unless the tree is clean, no other session is writing,
# and origin/main is still 4b25af8; saves your current main as a branch AND a
# bundle; moves main onto the series; records the batch; regenerates the map.
# IT DOES NOT PUSH. The last thing it prints is the push command, for you.
#
# WHY IT REFUSES ON A DIRTY TREE: the previous version ran `git reset --hard`
# after saving a BRANCH. A branch saves commits, not uncommitted work, and this
# repository had 859 uncommitted lines in five tracked files. That would have
# been permanent loss, not a rewind. Nicholas caught it before running it.
# Those five files' unique work is now IN the series — see PORT-REPORT.md.
# ---------------------------------------------------------------------------
set -e
cd "$(dirname "$0")/../../../../.."
HERE="docs/audit/2026-09-04/_final/batch3plus-final"
BASE="4b25af8"
[ -d "$HERE/patches" ] || { echo "REFUSED: cannot find $HERE/patches from $(pwd)"; exit 1; }

echo "== checks that must all pass before anything is touched =="
git rev-parse --abbrev-ref HEAD | grep -qx main \
  || { echo "REFUSED: not on main (on $(git rev-parse --abbrev-ref HEAD)). Nothing touched."; exit 1; }

DIRTY=$(git status --porcelain | grep -vE '^\?\?' || true)
if [ -n "$DIRTY" ]; then
  echo "REFUSED: tracked files are modified and are in no commit. Nothing was touched."
  echo "$DIRTY" | sed 's/^/    /'
  echo
  echo "  Everything unique in those files is already in this series (PORT-REPORT.md),"
  echo "  so committing them is only to keep your own copy. Either works:"
  echo "    git add -A && git commit -m 'work in progress'"
  echo "    git stash push -u -m 'before batch3plus-final'"
  echo "  Then run this again."
  exit 1
fi

RECENT=$(find repo netlify ops gates tools -type f -newermt '-10 minutes' 2>/dev/null | grep -v '\.DS_Store' | head -5 || true)
if [ -n "$RECENT" ]; then
  echo "REFUSED: another session wrote these inside the last ten minutes. Nothing was touched."
  echo "$RECENT" | sed 's/^/    /'
  exit 1
fi

git fetch origin
[ "$(git rev-parse --short origin/main)" = "$BASE" ] \
  || { echo "REFUSED: origin/main is $(git rev-parse --short origin/main); cut on $BASE. Nothing touched."; exit 1; }
echo "  on main · tree clean · no recent writer · origin/main is $BASE"

echo
echo "== saving what you have, two ways =="
BK="held-$(date +%Y%m%d-%H%M)"
git branch "$BK"
mkdir -p _xfer/rescue
git bundle create "_xfer/rescue/$BK.bundle" --all >/dev/null 2>&1
echo "  branch $BK  ·  bundle _xfer/rescue/$BK.bundle"

echo
echo "== applying the series =="
git reset --hard origin/main
git am "$HERE"/patches/*.patch

echo
echo "== recording the batch, then the map =="
git add -A "$HERE"
python3 tools/make_map.py --html
git add MAP.md
git commit -q -m "Batch 3, the lanes, the preflight fixes and the ported DATA-009 work: 92 commits, the reports, the shared contract, the collision note and the comparison; MAP.md regenerated

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01TLbxsKrMXvUtWDCMnAr4oQ"

echo
echo "== applied, NOT pushed =="
git log --oneline "$BASE"..HEAD | wc -l | xargs echo "  commits ready:"
echo "  held version: branch $BK and _xfer/rescue/$BK.bundle"
echo
echo "  One database migration, 013_alias_acceptance. It only ADDS rows to an"
echo "  append-only table, so leaving it is harmless — but it runs against live"
echo "  Neon on publish and has no down-step. Netlify snapshots on publish."
echo
echo "  When you want it live:    git push origin HEAD:main"
echo "  To undo before that:      git reset --hard $BK"
