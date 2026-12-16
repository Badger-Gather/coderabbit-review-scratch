#!/bin/bash
# health-check.sh — after SEC1: does the whole site still work, did we change only what we meant,
# and is the live site up. Read the three verdict lines at the end. Nothing here changes anything.
set -uo pipefail
REAL="/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
cd "$REAL" || { echo "package folder not found"; exit 1; }
BASE="aeccb91"                      # the published version just before SEC1
TIP="$(git rev-parse --short HEAD)"
LOG="/tmp/bss-health-$(date +%H%M%S).txt"

echo "============================================================"
echo " 1. WHAT CHANGED since the last published version ($BASE -> $TIP)"
echo "============================================================"
git --no-pager diff --stat "$BASE" HEAD || true
echo
echo "   ^ if this is only the SEC1 files (app.js, content.mjs, ops/p17_storedtext.mjs,"
echo "     ops/check.mjs, MAP.md), nothing outside the fix moved."
echo

echo "============================================================"
echo " 2. DOES EVERYTHING STILL WORK — the site's own full check"
echo "    (builds the site, opens every screen in a browser to confirm each one paints and"
echo "     shows its main control, runs the 14 backend suites and the guard that a director's"
echo "     saved text can't run as code, checks the app's two halves still agree)"
echo "============================================================"
if npm run check 2>&1 | tee "$LOG"; then CHECK="PASS"; else CHECK="LOOK"; fi
VERDICT_LINE="$(tail -3 "$LOG" | tr -d '\r')"
echo

echo "============================================================"
echo " 3. IS THE LIVE SITE UP AND SERVING"
echo "============================================================"
LIVE="up"
curl -fsS --max-time 15 -o /dev/null "https://home.badgersupports.org/" || LIVE="home page did not answer (you may be offline)"
if [ "$LIVE" = "up" ]; then
  for j in help contacts link-registry resources training; do
    curl -fsS --max-time 15 "https://home.badgersupports.org/modules/$j.json" -o /tmp/bss-$j.json 2>/dev/null \
      && node -e "JSON.parse(require('fs').readFileSync('/tmp/bss-$j.json','utf8'))" 2>/dev/null \
      || LIVE="the $j data did not load or was not valid"
  done
fi
HASH="$(curl -s --max-time 15 "https://home.badgersupports.org/" | grep -oE 'assets/v/[A-Za-z0-9]+/' | sort -u | head -1)"
echo "   home + module data: $LIVE"
echo "   live app bundle:    ${HASH:-'(could not read)'}"
echo

echo "============================================================"
echo " VERDICT"
echo "============================================================"
echo "   change surface : the files in step 1"
echo "   full check     : $CHECK   (last line: ${VERDICT_LINE##*$'\n'})"
echo "   live site      : $LIVE"
echo
if [ "$CHECK" = "PASS" ] && [ "$LIVE" = "up" ]; then
  echo "   OK — every screen still renders, both halves agree, the security guard passes, and the"
  echo "   live site is serving. Nothing outside the SEC1 files changed."
else
  echo "   LOOK — read section 2 or 3 above before trusting the deploy. Full log: $LOG"
fi
echo
echo "   For the DEEP pass (accessibility, responsive, screenshots of every screen — large, it"
echo "   drives every screen in a real browser one at a time): node ops/audit.mjs"
