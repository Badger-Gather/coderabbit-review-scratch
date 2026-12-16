#!/bin/bash
# ---------------------------------------------------------------------------
# Batch 3 + lanes + the fixes for the preflight review — 87 commits on 4b25af8.
#
# WHAT THIS DOES, AND WHAT IT DOES NOT.
#   It REFUSES unless the working tree is clean, no other session is writing,
#   and origin/main is still 4b25af8. It then saves your current main as a
#   branch AND as a bundle, moves main onto the re-cut series, records the
#   batch and regenerates the map.
#   IT DOES NOT PUSH. The last line it prints is the push command, for you.
#
# WHY IT REFUSES ON A DIRTY TREE. The previous version of this script ran
# `git reset --hard` after saving a BRANCH. A branch saves commits. It does
# not save uncommitted work, and this repository had 859 uncommitted lines in
# five tracked files at the time — the DATA-009 reorder fix, which exists in
# no commit and in none of the 87 patches. That reset would have been
# permanent loss, not a rewind. Nicholas caught it before running it.
# ---------------------------------------------------------------------------
set -e
cd "$(dirname "$0")/../../.."
HERE="docs/audit/2026-09-04/batch3plus-v2"
BASE="4b25af8"

echo "== checks that must all pass before anything is touched =="

git rev-parse --abbrev-ref HEAD | grep -qx main \
  || { echo "REFUSED: not on main (on $(git rev-parse --abbrev-ref HEAD))."; exit 1; }

DIRTY=$(git status --porcelain | grep -vE '^\?\?' || true)
if [ -n "$DIRTY" ]; then
  echo "REFUSED: tracked files are modified and are in no commit. Nothing was touched."
  echo "$DIRTY" | sed 's/^/    /'
  echo
  echo "  Save them first, either way works:"
  echo "    git add -A && git commit -m 'work in progress'    # keeps them in history"
  echo "    git stash push -u -m 'before batch3plus-v2'       # sets them aside"
  echo "  Then run this again."
  exit 1
fi

RECENT=$(find repo netlify ops gates tools -type f -newermt '-10 minutes' 2>/dev/null | grep -v '\.DS_Store' | head -5 || true)
if [ -n "$RECENT" ]; then
  echo "REFUSED: another session wrote these inside the last ten minutes. Nothing was touched."
  echo "$RECENT" | sed 's/^/    /'
  echo "  Let it finish, then run this again."
  exit 1
fi

git fetch origin
[ "$(git rev-parse --short origin/main)" = "$BASE" ] \
  || { echo "REFUSED: origin/main is $(git rev-parse --short origin/main); these patches are cut on $BASE."; exit 1; }

echo "  on main · tree clean · no recent writer · origin/main is $BASE"
echo
echo "== saving what you have, two ways =="
BK="held-$(date +%Y%m%d-%H%M)"
git branch "$BK"
mkdir -p _xfer
git bundle create "_xfer/$BK.bundle" --all >/dev/null 2>&1
echo "  branch $BK  ·  bundle _xfer/$BK.bundle (every commit, restorable with git clone)"
echo
echo "== applying the re-cut series =="
git reset --hard origin/main
git am "$HERE"/patches/*.patch
echo
echo "== recording the batch, then the map =="
git add -A "$HERE"
python3 tools/make_map.py --html
git add MAP.md
git commit -q -m "Batch 3, the lanes, and the fixes for the preflight review: 87 commits, the reports, the shared contract and the collision note; MAP.md regenerated

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01TLbxsKrMXvUtWDCMnAr4oQ"
echo
echo "== applied, NOT pushed =="
git log --oneline "$BASE"..HEAD | wc -l | xargs echo "  commits ready:"
echo "  held version: branch $BK and _xfer/$BK.bundle"
echo
echo "  This series carries ONE database migration, 013_alias_acceptance. It only ADDS"
echo "  rows to an append-only table, so leaving it in place is harmless — but it runs"
echo "  against live Neon on publish and there is no down-step. Netlify snapshots the"
echo "  database on publish."
echo
echo "  When you want it live:"
echo
echo "    git push origin HEAD:main"
echo
echo "  To undo before that:  git reset --hard $BK"
