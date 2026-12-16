#!/usr/bin/env bash
# verify_deploy.sh — prove a change did not alter what is deployed.
#
# It fingerprints BOTH halves of the deploy: the static bundle Netlify serves from public/, and the
# function bundle Netlify builds from netlify/functions/api.mjs. A hash only covers what it hashes,
# and the first version of this test covered only the first half — which is half a guarantee.
#
#   tools/verify_deploy.sh                 print the fingerprint of the working tree
#   tools/verify_deploy.sh --save FILE     print it and write it to FILE
#   tools/verify_deploy.sh --against FILE  compare against a saved fingerprint; exit 1 if it differs
#
# UNLIKE EVERY OTHER CHECK HERE, THIS ONE USES ITS EXIT CODE, because it is meant to sit inside
# `set -e` scripts and stop them. It still prints its result.
set -euo pipefail
cd "$(dirname "$0")/.."

MODE=""; FILE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --save)    MODE=save;    FILE="${2:?--save needs a path}"; shift 2 ;;
    --against) MODE=against; FILE="${2:?--against needs a path}"; shift 2 ;;
    *) echo "verify_deploy: unknown argument $1" >&2; exit 2 ;;
  esac
done

command -v node >/dev/null || { echo "verify_deploy: node not found — cannot verify"; exit 2; }
[ -d node_modules ] || { echo "verify_deploy: run npm install first"; exit 2; }

rm -rf public
node ops/build_public.mjs > /tmp/verify_build.log 2>&1 || {
  echo "verify_deploy: FAIL — the publishing build did not complete"; tail -20 /tmp/verify_build.log; exit 1; }

FE=$(find public -type f | sort | xargs shasum -a 256 | shasum -a 256 | cut -d' ' -f1)
N=$(find public -type f | wc -l | tr -d ' ')

ESB=./node_modules/.bin/esbuild
[ -x "$ESB" ] || ESB="npx --yes esbuild"
$ESB netlify/functions/api.mjs --bundle --platform=node --format=esm --target=node20 \
     --outfile=/tmp/verify_fn.mjs --external:@netlify/* --log-level=error
BE=$(shasum -a 256 /tmp/verify_fn.mjs | cut -d' ' -f1)

ACT=$(node --input-type=module -e \
  'import {ROUTES_TIER_REPORT} from "./netlify/functions/api.mjs";console.log(ROUTES_TIER_REPORT.total)' \
  2>/dev/null | tail -1)
[ -n "$ACT" ] || { echo "verify_deploy: FAIL — the function did not load"; exit 1; }

OUT="frontend $FE
backend  $BE
files    $N
actions  $ACT"
echo "$OUT"

case "$MODE" in
  save)    printf '%s\n' "$OUT" > "$FILE"; echo "verify_deploy: saved to $FILE" ;;
  against)
    [ -f "$FILE" ] || { echo "verify_deploy: FAIL — no saved fingerprint at $FILE"; exit 1; }
    if diff -q <(printf '%s\n' "$OUT") "$FILE" >/dev/null; then
      echo "verify_deploy: OK — both halves byte-identical to $FILE"
    else
      echo "verify_deploy: FAIL — the deploy changed"; diff "$FILE" <(printf '%s\n' "$OUT") || true; exit 1
    fi ;;
esac
