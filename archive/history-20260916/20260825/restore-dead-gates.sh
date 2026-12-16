#!/bin/bash
# Restore the one helper file whose deletion switched off five checks.
#   bash restore-dead-gates.sh
# Run it from inside the project folder. It changes one file and nothing else.
set -u
cd "$(dirname "$0")" || exit 1

if [ ! -d .git ] || [ ! -d gates ]; then
  echo "Run this from inside BSS Intranet Transfer v23 (the folder holding gates/ and .git/)."
  exit 1
fi

TARGET="gates/routelist.mjs"
SOURCE_COMMIT="b16c67a^"          # the commit before the 18 Aug tidy-up removed it
EXPECT_MD5="5d785cffd92c8fde177a997b8c56c8ff"

if [ -e "$TARGET" ]; then
  echo "$TARGET already exists — nothing to do."
  exit 0
fi

echo "Recovering $TARGET from your own history ($SOURCE_COMMIT)..."
git show "$SOURCE_COMMIT:$TARGET" > "$TARGET" || { echo "Could not read it from history."; exit 1; }

GOT=$(md5 -q "$TARGET" 2>/dev/null || md5sum "$TARGET" | cut -d' ' -f1)
if [ "$GOT" != "$EXPECT_MD5" ]; then
  echo "The recovered file does not match what was verified ($GOT). Removing it again."
  rm -f "$TARGET"
  exit 1
fi
echo "Recovered and verified byte-for-byte."
echo

echo "Now proving the five checks start again. Four should print findings; the written-rules"
echo "one is expected to still fail, for a separate reason already on your list."
echo
for g in route_manifest integrity editable ux3 rules; do
  printf '%-16s ' "$g"
  OUT=$(BSI_ROOT="$PWD" node "gates/$g.mjs" 2>&1 | tail -2 | tr '\n' ' ')
  echo "$OUT"
done
echo
echo "Done. Nothing was committed. To keep it:"
echo "    git add gates/routelist.mjs"
echo "    git commit -m 'Restore the route list the tidy-up removed, and the five checks that read it'"
