#!/bin/bash
# resume.sh — continues an overnight audit that stopped early (crash, sleep, closed Terminal, or the
# subscription's usage window running out — the stderr log says "hit your ... limit" in that case;
# run this once the window has reset).
# It copies nothing again: it reopens the audit session in the copy by the id start.sh saved, on the
# same model and effort (override with AUDIT_MODEL / AUDIT_EFFORT on the launch line), and tells it
# to pick up from docs/audit/2026-08-28/00-progress.md under the same permissions as start.sh. When
# the session ends it copies the report folder back into the real package, like start.sh does.
#
#   bash "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23/docs/audit/2026-08-28/resume.sh"

set -uo pipefail

REAL="/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
DATE="2026-08-28"
AUDIT="$HOME/bsi-audit/$DATE"
TREE="$AUDIT/tree"
OUT="docs/audit/$DATE"
HERE="$(cd "$(dirname "$0")" && pwd)"
STAMP="$(date +%H%M)"

fail() { echo; echo "STOPPED: $1"; exit 2; }
[ -d "$TREE" ] || fail "no copy at $TREE — run start.sh first"
[ -f "$HERE/audit-permissions.sh" ] || fail "audit-permissions.sh is missing beside this script"
command -v claude >/dev/null || fail "the claude command is not installed on this Mac"
# shellcheck source=audit-permissions.sh
source "$HERE/audit-permissions.sh"

# the model, effort and session id start.sh recorded; the launch line may override the first two
cfg() { sed -n "s/^$1=//p" "$AUDIT/run-config.txt" 2>/dev/null | head -1; }
AUDIT_MODEL="${AUDIT_MODEL:-$(cfg model)}";   AUDIT_MODEL="${AUDIT_MODEL:-opus}"
AUDIT_EFFORT="${AUDIT_EFFORT:-$(cfg effort)}"; AUDIT_EFFORT="${AUDIT_EFFORT:-high}"
AUDIT_FALLBACK_MODEL="${AUDIT_FALLBACK_MODEL:-$(cfg fallback)}"; AUDIT_FALLBACK_MODEL="${AUDIT_FALLBACK_MODEL:-opus}"
FALLBACK_ARGS=()
[ "$AUDIT_FALLBACK_MODEL" != "$AUDIT_MODEL" ] && FALLBACK_ARGS=(--fallback-model "$AUDIT_FALLBACK_MODEL")
SID="$(cat "$AUDIT/session-id.txt" 2>/dev/null || true)"
RESUME_ARGS=(--continue)
[ -n "$SID" ] && RESUME_ARGS=(--resume "$SID")

# a local rig server left running by the earlier session would block the next one; these three
# ports belong to the package's own scripts (dev.mjs 8888, check.mjs 8899, audit.mjs 8901)
for port in 8888 8899 8901; do
  for pid in $(lsof -ti tcp:$port 2>/dev/null); do
    kill "$pid" 2>/dev/null && echo "stopped a leftover server on port $port (pid $pid)"
  done
done

cd "$TREE" || fail "could not enter the copy"
date >> "$AUDIT/resumed-at.txt"
echo "resuming the audit in $TREE on $AUDIT_MODEL at effort $AUDIT_EFFORT (${RESUME_ARGS[*]}) — this line stays here until it finishes"

caffeinate -dims claude -p \
  "You are resuming the overnight read-only audit. Re-read docs/audit/2026-08-28/OVERNIGHT-AUDIT-PROMPT.md and docs/audit/2026-08-28/00-progress.md, then continue from the phase and the 'next' line recorded there. Nothing you did before is lost — the report files are on disk. Do not repeat finished phases; do verify that any rig run you were in the middle of actually finished (its log under docs/audit/2026-08-28/logs/ ends with a verdict line), and rerun it if not. Every rule in the prompt still applies, including the read-only contract." \
  "${RESUME_ARGS[@]}" \
  --model "$AUDIT_MODEL" --effort "$AUDIT_EFFORT" ${FALLBACK_ARGS[@]+"${FALLBACK_ARGS[@]}"} \
  --permission-mode dontAsk \
  --strict-mcp-config \
  --output-format json \
  --allowedTools "${ALLOWED[@]}" \
  --disallowedTools "${DISALLOWED[@]}" \
  > "$AUDIT/session-result-resume-$STAMP.json" 2>> "$AUDIT/session-stderr.log"
echo "     the session ended with exit code $?" | tee -a "$AUDIT/session-stderr.log"

git -C "$TREE" status --porcelain > "$AUDIT/status-at-end.txt"
git -C "$TREE" diff --stat > "$AUDIT/diff-at-end.txt"
date > "$AUDIT/finished-at.txt"
mkdir -p "$REAL/$OUT"
rsync -a \
  --exclude OVERNIGHT-AUDIT-PROMPT.md --exclude start.sh --exclude resume.sh --exclude audit-permissions.sh \
  --exclude HANDOFF-20260828.md \
  "$TREE/$OUT/" "$REAL/$OUT/" && echo "     the report is in: $REAL/$OUT"
echo "done. Open: $REAL/$OUT/00-executive-summary.md"
