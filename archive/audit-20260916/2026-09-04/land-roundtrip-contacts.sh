#!/usr/bin/env bash
# Lands docs/audit/2026-09-04/fix-roundtrip-contacts.patch on gates/roundtrip.mjs.
# Refuses on a wrong branch, a wrong HEAD, or an unexpected modified tracked file.
# Stages by name. There is no push line in this file and there must never be one.
set -euo pipefail

# WRITES ONLY WITH --apply. Every check below runs either way, so this file can be run once to
# see what it would refuse and once to land it. Added 4 September 2026 after an unflagged run
# applied the patch during what was meant to be a refusal test.
APPLY=0
[ "${1:-}" = "--apply" ] && APPLY=1

ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)" || {
  echo "REFUSED: not inside a git working tree." >&2; exit 1; }
cd "$ROOT"

WANT_BRANCH="main"
WANT_HEAD="c9cab4bd15524802aa9b9cbed51334ff2bf5b3a9"
TARGET="gates/roundtrip.mjs"
PATCH="docs/audit/2026-09-04/fix-roundtrip-contacts.patch"
ALLOWED_DIRTY="skill-observations/log.md skill-observations/skill-usage.tsv"

BRANCH="$(git --no-optional-locks rev-parse --abbrev-ref HEAD)"
[ "$BRANCH" = "$WANT_BRANCH" ] || { echo "REFUSED: on branch '$BRANCH', expected '$WANT_BRANCH'." >&2; exit 1; }

HEAD_NOW="$(git --no-optional-locks rev-parse HEAD)"
[ "$HEAD_NOW" = "$WANT_HEAD" ] || {
  echo "REFUSED: HEAD is $HEAD_NOW, this patch was cut against $WANT_HEAD." >&2
  echo "         Re-cut it against the current HEAD rather than forcing this one." >&2; exit 1; }

DIRTY="$(git --no-optional-locks status --porcelain --untracked-files=no | awk '{print $2}')"
for f in $DIRTY; do
  keep=0
  for ok in $ALLOWED_DIRTY; do [ "$f" = "$ok" ] && keep=1; done
  [ "$f" = "$TARGET" ] && { echo "REFUSED: $TARGET is already modified. Resolve that first." >&2; exit 1; }
  [ "$keep" = "1" ] || { echo "REFUSED: unexpected modified tracked file '$f'." >&2; exit 1; }
done

[ -f "$PATCH" ] || { echo "REFUSED: $PATCH is missing." >&2; exit 1; }
git apply --check "$PATCH" || { echo "REFUSED: the patch does not apply cleanly." >&2; exit 1; }
if [ "$APPLY" = "0" ]; then
  echo "DRY RUN: every precondition passed and the patch applies cleanly."
  echo "Re-run with --apply to land it."
  exit 0
fi
git apply "$PATCH"

git add -- "$TARGET"
STAGED="$(git --no-optional-locks diff --cached --name-only)"
[ "$STAGED" = "$TARGET" ] || { echo "REFUSED: staged '$STAGED', expected exactly '$TARGET'." >&2; exit 1; }

echo "APPLIED and staged: $TARGET"
echo
echo "Drive it before committing:"
echo "  node gates/roundtrip.mjs      # expect: PASS editing a contact row, 8/12 flows, 4 findings"
echo
echo "Then commit. Nothing here pushes."
