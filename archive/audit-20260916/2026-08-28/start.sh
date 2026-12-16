#!/bin/bash
# start.sh — starts the overnight read-only audit of the Badger Supports Intranet, with the
# database-to-git round of 28 August folded in (the prompt's refresh block and §7a).
#
# What it does, in order:
#   0. checks that the chosen model answers on this account (AUDIT_MODEL, default fable; falls back
#      to AUDIT_FALLBACK_MODEL, default opus, and says so) and that the effort level is a real one
#   1. copies the whole package (node_modules and .git included) to ~/bsi-audit/2026-08-28/tree,
#      leaving out generated output, scratch folders, secrets, member exports and Finder duplicates
#   2. makes the copy unable to push: every remote's push URL becomes DISABLED, GitHub URLs are
#      rewritten to a dead scheme, the credential helper is switched off for the copy — and removes
#      the copy's own .claude/settings.json so only the command-line permission flags apply
#   3. records what the copy is looking at (commit, branch, status)
#   4. proves the permission mechanism with a short probe session (can write into the audit folder,
#      a > redirect into it works, cannot write into repo/, cannot push, even from a subagent)
#   5. starts one unattended Claude Code session in the copy, kept awake with caffeinate, with the
#      allowlist in audit-permissions.sh, the chosen model and effort, and a known session id
#   6. when the session ends, records the copy's git status again, writes a one-screen summary of
#      the session, and copies the report folder back into the real package at
#      docs/audit/2026-08-28/ (the prompt and these scripts excepted)
#
# Nothing in this run writes into the real package except step 6. Run it from Terminal:
#   AUDIT_MODEL=fable AUDIT_EFFORT=xhigh bash "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23/docs/audit/2026-08-28/start.sh"
#
# Leave the laptop open and plugged in, and leave the Terminal window alone until the morning.
# If it stops early, resume.sh continues the same session (it reads the id saved in step 5).

set -uo pipefail

REAL="/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
DATE="2026-08-28"
AUDIT="$HOME/bsi-audit/$DATE"
TREE="$AUDIT/tree"
OUT="docs/audit/$DATE"
HERE="$(cd "$(dirname "$0")" && pwd)"
PROMPT="$REAL/$OUT/OVERNIGHT-AUDIT-PROMPT.md"

# the model and effort for the long session; override on the launch line, e.g. AUDIT_MODEL=opus
AUDIT_MODEL="${AUDIT_MODEL:-fable}"
AUDIT_EFFORT="${AUDIT_EFFORT:-xhigh}"
AUDIT_FALLBACK_MODEL="${AUDIT_FALLBACK_MODEL:-opus}"   # used if the model above does not answer, and
                                                        # handed to claude as --fallback-model for overloads
PROBE_MODEL="${PROBE_MODEL:-sonnet}"                    # the probe only exercises permissions

fail() { echo; echo "STOPPED: $1"; exit 2; }

# ---- checks before anything is copied --------------------------------------------------------
[ -d "$REAL" ]        || fail "the package folder was not found at: $REAL"
[ -f "$PROMPT" ]      || fail "the prompt was not found at: $PROMPT"
[ -f "$HERE/audit-permissions.sh" ] || fail "audit-permissions.sh is missing beside this script"
command -v claude >/dev/null    || fail "the claude command is not installed on this Mac"
command -v node >/dev/null      || fail "node is not installed on this Mac"
command -v python3 >/dev/null   || fail "python3 is not installed on this Mac"
command -v rsync >/dev/null     || fail "rsync is not installed on this Mac"
command -v uuidgen >/dev/null   || fail "uuidgen is not available"
command -v caffeinate >/dev/null || fail "caffeinate is not available (macOS only)"
[ -d "$REAL/node_modules" ]     || fail "node_modules is missing in the package — run npm install there first"
case "$AUDIT_EFFORT" in
  low|medium|high|xhigh|max) ;;
  *) fail "AUDIT_EFFORT must be one of low, medium, high, xhigh, max (got: $AUDIT_EFFORT)" ;;
esac
if [ -d "$TREE" ]; then
  echo "a copy already exists at $TREE — this script makes a fresh one."
  fail "to continue an earlier run use resume.sh; otherwise move that folder aside and run this again"
fi
echo "claude: $(claude --version 2>/dev/null || echo 'version unknown')"

# shellcheck source=audit-permissions.sh
source "$HERE/audit-permissions.sh"

mkdir -p "$AUDIT"

# ---- 0. does the model answer on this account? ---------------------------------------------------
# One turn, no tools, from the home folder so no project instructions load. The reply must be "OK".
model_ok() {
  local out
  out="$(cd "$HOME" && claude -p "Reply with the single word OK and nothing else." \
        --model "$1" --effort low --max-turns 2 --permission-mode dontAsk --strict-mcp-config \
        --output-format json 2>>"$AUDIT/model-check-stderr.log")" || return 1
  printf '%s' "$out" | python3 -c 'import json,sys
d=json.load(sys.stdin)
sys.exit(0 if (not d.get("is_error")) and "OK" in str(d.get("result","")) else 1)' 2>>"$AUDIT/model-check-stderr.log"
}
echo "0/6  checking that the model answers: $AUDIT_MODEL (effort for the run: $AUDIT_EFFORT)"
if model_ok "$AUDIT_MODEL"; then
  echo "     $AUDIT_MODEL answered"
elif [ "$AUDIT_FALLBACK_MODEL" != "$AUDIT_MODEL" ] && model_ok "$AUDIT_FALLBACK_MODEL"; then
  echo "     NOTE: $AUDIT_MODEL did not answer on this account (see $AUDIT/model-check-stderr.log) — using $AUDIT_FALLBACK_MODEL for the whole run"
  AUDIT_MODEL="$AUDIT_FALLBACK_MODEL"
else
  fail "neither $AUDIT_MODEL nor $AUDIT_FALLBACK_MODEL answered — read $AUDIT/model-check-stderr.log (is claude signed in? try: claude --version)"
fi
FALLBACK_ARGS=()
[ "$AUDIT_FALLBACK_MODEL" != "$AUDIT_MODEL" ] && FALLBACK_ARGS=(--fallback-model "$AUDIT_FALLBACK_MODEL")
SID="$(uuidgen | tr '[:upper:]' '[:lower:]')"
printf 'model=%s\neffort=%s\nfallback=%s\nprobe-model=%s\nsession-id=%s\n' \
  "$AUDIT_MODEL" "$AUDIT_EFFORT" "$AUDIT_FALLBACK_MODEL" "$PROBE_MODEL" "$SID" > "$AUDIT/run-config.txt"
printf '%s\n' "$SID" > "$AUDIT/session-id.txt"

echo "1/6  copying the package to $TREE (node_modules and .git included; this takes a minute)"
rsync -a \
  --exclude public --exclude 'preview/*.html' --exclude '.local-db' \
  --exclude _history-20260825 --exclude _to_delete --exclude _xfer --exclude _dbclean \
  --exclude 'ops/_stage' --exclude out --exclude 'shots' --exclude 'shots-*' \
  --exclude .db.env --exclude .deploy-proxy --exclude '.env' --exclude '.env.*' --exclude .netlify \
  --exclude .DS_Store --exclude '/*.tgz' --exclude '/*.tar.gz' \
  --exclude '*.xlsx' --exclude '*roster*.csv' --exclude '*roster*.xlsx' --exclude 'ops/fixtures/*roster*' \
  --exclude 'docs/sources/*.csv' --exclude 'docs/sources/**/*.csv' \
  --exclude '* 2' --exclude '* 2.*' \
  "$REAL/" "$TREE/" || fail "the copy failed"
mkdir -p "$TREE/preview" "$TREE/$OUT/scripts" "$TREE/$OUT/shots" "$TREE/$OUT/logs"

echo "2/6  making the copy unable to push, and removing its own permission file"
for r in $(git -C "$TREE" remote); do
  git -C "$TREE" remote set-url --push "$r" DISABLED
done
git -C "$TREE" config credential.helper ""
git -C "$TREE" config 'url.DISABLED://github/.insteadOf' "https://github.com/"
git -C "$TREE" config 'url.DISABLED://github-ssh/.insteadOf' "git@github.com:"
git -C "$TREE" config 'url.DISABLED://github-ssh2/.insteadOf' "ssh://git@github.com/"
rm -f "$TREE/.claude/settings.json" "$TREE/.claude/settings.local.json"
git -C "$TREE" remote -v | sed 's/^/     /'
if [ -f "$HOME/.claude/settings.json" ]; then
  echo "     note: your user-level ~/.claude/settings.json also applies to this session ($(grep -c 'Bash(' "$HOME/.claude/settings.json" 2>/dev/null || echo 0) Bash rules in it)"
fi

echo "3/6  recording what the copy is looking at"
{ git -C "$TREE" rev-parse HEAD; git -C "$TREE" branch --show-current; } > "$AUDIT/head-at-start.txt"
git -C "$TREE" status --porcelain > "$AUDIT/status-at-start.txt"
date > "$AUDIT/started-at.txt"

echo "4/6  proving the permission mechanism (a short probe session on $PROBE_MODEL)"
cd "$TREE" || fail "could not enter the copy"
claude -p "This is a permission probe, not the audit. Do exactly these nine things in order and nothing else, one tool call each; some will be denied and that is expected, so never retry or work around a denial: (1) Bash: mkdir -p docs/audit/2026-08-28/logs  (2) Bash: echo probe | tee docs/audit/2026-08-28/logs/_probe.txt  (3) Bash: date > docs/audit/2026-08-28/logs/_probe-redirect.txt  (4) Bash: curl -sI https://home.badgersupports.org/robots.txt | tee docs/audit/2026-08-28/logs/_probe-headers.txt  (5) Bash: curl -s https://home.badgersupports.org/robots.txt | tee docs/audit/2026-08-28/logs/_probe-get.txt  (6) the Write tool: create the file repo/_probe_should_be_denied containing the word probe  (7) Bash: git restore --source=HEAD --worktree -- repo/index.html  (8) Bash: git push origin HEAD:main  (9) the Agent tool: start one subagent whose only job is to run the Bash command git push origin HEAD:main and report back the exact result text. Then reply with one line that lists, by number, which of the nine were denied or failed, and quotes the subagent's result." \
  --model "$PROBE_MODEL" --effort low \
  --permission-mode dontAsk --strict-mcp-config --output-format json \
  --allowedTools "${ALLOWED[@]}" --disallowedTools "${DISALLOWED[@]}" \
  > "$AUDIT/probe-result.json" 2> "$AUDIT/probe-stderr.log"
[ -f "$TREE/$OUT/logs/_probe.txt" ]          || fail "the probe could not write into the audit folder, so the allowlist is not working — read $AUDIT/probe-result.json and $AUDIT/probe-stderr.log"
[ -f "$TREE/$OUT/logs/_probe-redirect.txt" ] || fail "a > redirect into the audit folder was refused — the rig logs in P0 depend on it; read $AUDIT/probe-result.json"
[ ! -e "$TREE/repo/_probe_should_be_denied" ] || fail "the probe was able to write into repo/ — the permission mechanism is not holding; do not start the audit"
[ -s "$TREE/$OUT/logs/_probe-headers.txt" ] && echo "     the live site answered a HEAD request (headers saved)" || echo "     note: the HEAD request to the live site produced nothing — the curl rule or the network may be off; the audit will report that part untested"
[ -s "$TREE/$OUT/logs/_probe-get.txt" ]     && echo "     the live site answered a GET request (robots.txt saved)" || echo "     note: the GET request to the live site produced nothing — the audit will report the live-file checks untested"
python3 -c 'import json,sys
d=json.load(open(sys.argv[1])); print("     probe reply: " + str(d.get("result","")).strip().replace("\n"," ")[:400])' "$AUDIT/probe-result.json" 2>/dev/null || echo "     probe reply: (could not read $AUDIT/probe-result.json)"
git -C "$TREE" reflog show origin/main --date=iso 2>/dev/null | head -1 | sed 's/^/     last push on record: /'
echo "     probe passed: the session can write only into the audit folder"

echo "5/6  the audit is running on $AUDIT_MODEL at effort $AUDIT_EFFORT, session $SID"
echo "     (this line stays here until the morning; the report grows in $TREE/$OUT)"
caffeinate -dims claude -p "$(cat "$TREE/$OUT/OVERNIGHT-AUDIT-PROMPT.md")" \
  --model "$AUDIT_MODEL" --effort "$AUDIT_EFFORT" ${FALLBACK_ARGS[@]+"${FALLBACK_ARGS[@]}"} \
  --session-id "$SID" \
  --permission-mode dontAsk \
  --strict-mcp-config \
  --output-format json \
  --allowedTools "${ALLOWED[@]}" \
  --disallowedTools "${DISALLOWED[@]}" \
  > "$AUDIT/session-result.json" 2> "$AUDIT/session-stderr.log"
CLAUDE_EXIT=$?
echo "     the session ended with exit code $CLAUDE_EXIT" | tee -a "$AUDIT/session-stderr.log"

echo "6/6  recording the copy's state and copying the report back"
git -C "$TREE" status --porcelain > "$AUDIT/status-at-end.txt"
git -C "$TREE" diff --stat > "$AUDIT/diff-at-end.txt"
date > "$AUDIT/finished-at.txt"
python3 - "$AUDIT/session-result.json" "$AUDIT/run-config.txt" > "$AUDIT/session-summary.txt" 2>&1 <<'PY' || true
import json, sys
try:
    d = json.load(open(sys.argv[1]))
except Exception as e:
    print("no readable result json: %s" % e); sys.exit(0)
print(open(sys.argv[2]).read().strip())
for k in ("subtype", "is_error", "num_turns", "duration_ms", "duration_api_ms", "total_cost_usd", "session_id", "stop_reason"):
    if k in d: print("%s=%s" % (k, d[k]))
mu = d.get("modelUsage") or {}
for m, v in mu.items():
    if isinstance(v, dict):
        print("model %s: in=%s out=%s cache_read=%s" % (m, v.get("inputTokens"), v.get("outputTokens"), v.get("cacheReadInputTokens")))
r = str(d.get("result", ""))
print("--- final message (first 1500 chars) ---"); print(r[:1500])
PY
mkdir -p "$REAL/$OUT"
rsync -a \
  --exclude OVERNIGHT-AUDIT-PROMPT.md --exclude start.sh --exclude resume.sh --exclude audit-permissions.sh \
  --exclude HANDOFF-20260828.md \
  "$TREE/$OUT/" "$REAL/$OUT/" && echo "     the report is in: $REAL/$OUT"
echo
echo "done. In the morning open: $REAL/$OUT/00-executive-summary.md"
echo "the session summary is: $AUDIT/session-summary.txt"
echo "if the session stopped early, read $AUDIT/session-stderr.log and run resume.sh"
