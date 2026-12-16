#!/usr/bin/env bash
# PHASE 1 ACCEPTANCE — prove the build produces the same artifact wherever it runs.
#
# Run this from the package root in Claude Code on the laptop. It compares against reference
# values measured in the Cowork container on 29 July 2026, which is what every figure in
# docs/PHASE0-TIMING-20260729.md was measured against.
#
#   bash tools/parity_check.sh              # fold + validate + cycle timing  (~30 s)
#   bash tools/parity_check.sh --full       # the above plus verify_v8        (~10 min)
#
# If any of the three parity assertions fails, STOP. The master prompt is explicit: do not
# carry a broken migration forward.
#
# OFF SWITCH: a standalone script. Nothing calls it; nothing depends on it.
# HONEST LIMIT: it proves the FOLD and the CONTENT VALIDATOR are environment-independent, and
# with --full that the gate count holds. It does not prove the gates find the same THINGS —
# only that they run the same number of checks. Wall clock will differ between machines and
# that is expected, not a failure.

set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO="$ROOT/repo"
PREVIEW="$ROOT/preview/Badger_Supports_Intranet_PREVIEW.html"
FULL=0; [ "${1:-}" = "--full" ] && FULL=1

# ---- reference values, Cowork container, 29 July 2026, package v21 ----------------------
REF_SHA="4a4192db5c3b1d5eec2df63cec61e196709e5514e0430b5ba6a8505829b862c5"
REF_BYTES=6064671
REF_IMAGES=77
REF_CHECKS=455
REF_CYCLE_WARM="0.20"     # seconds, edit + refold, warm
REF_FOLD="0.24-0.35"      # seconds, fold alone, 3 runs
# -----------------------------------------------------------------------------------------

fail=0
say () { printf '%s\n' "$*"; }
chk () { # chk <label> <condition-result 0/1> <detail>
  if [ "$2" = "0" ]; then say "  PASS  $1${3:+  — $3}"; else say "  FAIL  $1${3:+  — $3}"; fail=1; fi
}

say "PARITY CHECK — $(date -u '+%F %T') UTC"
say "root: $ROOT"
say "node: $(node -v 2>/dev/null || echo MISSING)   python: $(python3 -V 2>&1 || echo MISSING)"
say ""

# --- 1. the fold is byte-identical --------------------------------------------------------
say "1. Refold and compare"
foldout=$(python3 "$REPO/scripts/fold_preview.py" "$REPO" "$PREVIEW" 2>&1) || { say "  FATAL: fold failed"; say "$foldout"; exit 1; }
say "     $foldout"
sha=$(sha256sum "$PREVIEW" | cut -d' ' -f1)
bytes=$(wc -c < "$PREVIEW" | tr -d ' ')
imgs=$(printf '%s' "$foldout" | grep -oE '[0-9]+ images' | grep -oE '[0-9]+' || echo 0)
[ "$sha" = "$REF_SHA" ]; chk "preview byte-identical to the Cowork reference" $? "${sha:0:16} vs ${REF_SHA:0:16}"
[ "$bytes" = "$REF_BYTES" ]; chk "preview size" $? "$bytes bytes"
[ "$imgs" = "$REF_IMAGES" ]; chk "images inlined" $? "$imgs (confirm in the fold output, never in a browser tab)"
say ""

# --- 2. the content validator is clean ----------------------------------------------------
say "2. Content validator"
vout=$(cd "$REPO" && python3 tools/validate_content.py 2>&1); vrc=$?
say "     $(printf '%s' "$vout" | tail -1)"
[ $vrc -eq 0 ]; chk "validate_content.py exits clean" $?
printf '%s' "$vout" | tail -1 | grep -q '^0 P1'; chk "validate_content.py reports 0 P1" $?
say ""

# --- 3. an edit actually propagates, and reverting restores the byte-identical file --------
say "3. Edit-and-refold cycle (the thing every iteration pays)"
TARGET="$REPO/modules/links.json"
[ -f "$TARGET" ] || TARGET=$(ls "$REPO"/modules/*.json | head -1)
cp "$TARGET" "$TARGET.parity-bak"
MARK="__PARITY_$$__"
python3 - "$TARGET" "$MARK" <<'PY'
import io, json, sys
p, mark = sys.argv[1], sys.argv[2]
d = json.load(io.open(p, encoding="utf-8"))
def stamp(o):
    if isinstance(o, dict):
        for k, v in o.items():
            if isinstance(v, str) and len(v) > 3: o[k] = v + mark; return True
            if stamp(v): return True
    elif isinstance(o, list):
        for v in o:
            if stamp(v): return True
    return False
stamp(d)
json.dump(d, io.open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
PY
t0=$(date +%s.%N)
python3 "$REPO/scripts/fold_preview.py" "$REPO" "$PREVIEW" > /dev/null 2>&1
t1=$(date +%s.%N)
grep -q "$MARK" "$PREVIEW"; chk "a repo edit reaches the folded preview" $? "the generator rule, proven not assumed"
say "     edit + refold: $(printf '%.2f' "$(echo "$t1-$t0" | bc)") s   (Cowork reference: ${REF_CYCLE_WARM} s warm, fold alone ${REF_FOLD} s)"

mv "$TARGET.parity-bak" "$TARGET"
python3 "$REPO/scripts/fold_preview.py" "$REPO" "$PREVIEW" > /dev/null 2>&1
sha2=$(sha256sum "$PREVIEW" | cut -d' ' -f1)
[ "$sha2" = "$REF_SHA" ]; chk "reverting restores the byte-identical preview" $? "${sha2:0:16}"
grep -q "$MARK" "$PREVIEW" && { chk "no parity marker left behind" 1 "MARKER STILL PRESENT — the revert did not take"; } || chk "no parity marker left behind" 0
say ""

# --- 4. the gate count holds (--full) -----------------------------------------------------
if [ $FULL -eq 1 ]; then
  say "4. verify_v8 (about 10 minutes)"
  gs=$(date +%s.%N)
  vout=$(BSI_ROOT="$ROOT" node "$ROOT/gates/verify_v8.mjs" 2>&1);
  ge=$(date +%s.%N)
  line=$(printf '%s' "$vout" | grep -oE '[0-9]+/[0-9]+ passed' | tail -1)
  say "     $line   in $(printf '%.1f' "$(echo "$ge-$gs" | bc)") s   (Cowork reference: $REF_CHECKS/$REF_CHECKS in 581.6 s)"
  printf '%s' "$line" | grep -q "^$REF_CHECKS/$REF_CHECKS"; chk "same check count as Cowork" $? "a lower total means a mid-suite exception truncated the run"
else
  say "4. verify_v8 — SKIPPED. Re-run with --full before calling parity proven."
  fail=1
fi

say ""
if [ $fail -eq 0 ]; then
  say "PARITY PROVEN. Timings may differ between machines; the artifacts may not."
else
  say "PARITY NOT PROVEN — do not carry the migration forward until every line above passes."
fi
exit $fail
