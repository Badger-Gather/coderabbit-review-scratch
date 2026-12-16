#!/bin/bash
# Batch 3 + lanes 4/5a/5b/6 + the review fixes — apply, record, publish.
# Rebased onto 4b25af8 (the phishing port). One command; stops on the first error.
set -e
cd "$(dirname "$0")/../../.."                       # the package root
HERE="docs/audit/2026-09-04/batch3plus"
echo "== where we are =="
git rev-parse --abbrev-ref HEAD | grep -qx main || { echo "REFUSED: not on main"; exit 1; }
git fetch origin
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "REFUSED: main and origin/main differ — nothing applied"; git status -sb | head -1; exit 1; }
[ "$(git rev-parse --short HEAD)" = "4b25af8" ] || { echo "REFUSED: these patches were built on 4b25af8, HEAD is $(git rev-parse --short HEAD)"; exit 1; }
echo "== applying 54 commits =="
git am "$HERE"/patches/*.patch
echo "== regenerating the map and recording the batch =="
python3 tools/make_map.py --html
git add -A "$HERE" MAP.md
git commit -q -m "Batch 3 and the four lanes: the patches, five build reports, the adversarial review and the close-out verification; MAP.md regenerated

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01TLbxsKrMXvUtWDCMnAr4oQ"
echo "== what is about to publish =="
git log --oneline 4b25af8..HEAD | wc -l | xargs echo "commits:"
git show --stat HEAD | tail -3
echo "== publishing (paid build) =="
git push origin HEAD:main
echo
echo "DONE. Netlify is building. Open home.badgersupports.org when it is ready:"
echo "  press Tab once on Home            -> Skip To Content"
echo "  Admin > Contacts, press Save      -> it saves (it refused before today)"
echo "  Admin > Announcements, press the sparkle -> the step-by-step opens"
