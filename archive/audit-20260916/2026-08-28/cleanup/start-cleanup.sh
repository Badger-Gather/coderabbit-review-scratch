#!/bin/bash
# start-cleanup.sh — starts the cleanup pass (cosmetic strings + edf/renderNotFound/plain hardening + test guards) of the Badger Supports Intranet, unattended,
# on its own branch. Approved by Nicholas on 28 August 2026: all eight audit items plus AUTH-003
# (supers only), Opus 5 at effort xhigh, one commit per fix, the push his.
#
# What it does, in order:
#   0. checks the tools, that the chosen model answers on this account, and that no earlier run's
#      branch or worktree is in the way
#   1. adds a git worktree (a second checkout sharing the package's .git) at ~/bsi-cleanup/2026-08-28
#      on the new branch cleanup-20260831, cut from the package's current commit; links node_modules;
#      copies the overnight audit's report folder in (untracked) so the session can read it
#   2. blocks pushing for every git the run starts: an environment setting makes the push address
#      DISABLED and rewrites GitHub addresses to a dead scheme — proved by a push --dry-run that must fail
#   3. records what the worktree is looking at and writes HANDOFF-CLEANUP.md (your lines for the morning)
#   4. proves the permission fence with a short probe session (can edit repo/ and the report folder,
#      can stage and unstage; cannot git add -A, push, rm or curl)
#   5. starts one unattended Claude Code session in the worktree, kept awake with caffeinate, with the
#      allowlist in cleanup-permissions.sh, the chosen model and effort, and a known session id
#   6. when it ends, records the branch's commits and status, writes a one-screen summary, and copies
#      docs/audit/2026-08-28/cleanup/ back into the real package
#
# Run it from Terminal (laptop open and plugged in):
#   bash "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23/docs/audit/2026-08-28/cleanup/start-cleanup.sh"
# Continue a run that stopped early:
#   bash ".../start-cleanup.sh" --resume
# Nothing here pushes. The real folder stays on its own branch; the commits are on cleanup-20260831.

set -uo pipefail

REAL="/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
DATE="2026-08-28"
BRANCH="cleanup-20260831"
RUN="$HOME/bsi-cleanup/$DATE"
WT="$RUN/tree"
OUT="docs/audit/$DATE/cleanup"
HERE="$(cd "$(dirname "$0")" && pwd)"
PROMPT="$REAL/$OUT/CLEANUP-PROMPT.md"
MODE="${1:-start}"

CLEANUP_MODEL="${CLEANUP_MODEL:-opus}"
CLEANUP_EFFORT="${CLEANUP_EFFORT:-xhigh}"
PROBE_MODEL="${PROBE_MODEL:-sonnet}"

fail() { echo; echo "STOPPED: $1"; exit 2; }

# ---- checks ----------------------------------------------------------------------------------
[ -d "$REAL" ]        || fail "the package folder was not found at: $REAL"
[ -f "$PROMPT" ]      || fail "the prompt was not found at: $PROMPT"
[ -f "$HERE/cleanup-permissions.sh" ] || fail "cleanup-permissions.sh is missing beside this script"
for t in claude node python3 rsync uuidgen caffeinate git lsof; do
  command -v "$t" >/dev/null || fail "$t is not available on this Mac"
done
[ -d "$REAL/node_modules" ] || fail "node_modules is missing in the package — run npm install there first"
case "$CLEANUP_EFFORT" in low|medium|high|xhigh|max) ;; *) fail "CLEANUP_EFFORT must be low, medium, high, xhigh or max (got: $CLEANUP_EFFORT)";; esac
case "$MODE" in start|--resume) ;; *) fail "the only argument this script takes is --resume";; esac
# shellcheck source=cleanup-permissions.sh
source "$HERE/cleanup-permissions.sh"
mkdir -p "$RUN"

# the push block: every git started under this shell sees a dead push address (git 2.31+ reads these)
export GIT_CONFIG_COUNT=4
export GIT_CONFIG_KEY_0="remote.origin.pushurl"                GIT_CONFIG_VALUE_0="DISABLED"
export GIT_CONFIG_KEY_1="url.DISABLED://github/.insteadOf"     GIT_CONFIG_VALUE_1="https://github.com/"
export GIT_CONFIG_KEY_2="url.DISABLED://github-ssh/.insteadOf" GIT_CONFIG_VALUE_2="git@github.com:"
export GIT_CONFIG_KEY_3="url.DISABLED://github-ssh2/.insteadOf" GIT_CONFIG_VALUE_3="ssh://git@github.com/"
[ "$(git -C "$REAL" config --get remote.origin.pushurl 2>/dev/null)" = "DISABLED" ] \
  || fail "this git does not honour the GIT_CONFIG_* push block (needs git 2.31 or newer: $(git --version))"

if [ "$MODE" = "--resume" ]; then
  # ---- resume: reopen the saved session in the existing worktree --------------------------------
  [ -d "$WT" ] || fail "no worktree at $WT — nothing to resume; run without --resume"
  SID="$(cat "$RUN/session-id.txt" 2>/dev/null || true)"
  cfg() { sed -n "s/^$1=//p" "$RUN/run-config.txt" 2>/dev/null | head -1; }
  CLEANUP_MODEL="${CLEANUP_MODEL:-$(cfg model)}"; CLEANUP_EFFORT="${CLEANUP_EFFORT:-$(cfg effort)}"
  RESUME_ARGS=(--continue); [ -n "$SID" ] && RESUME_ARGS=(--resume "$SID")
  for port in 8888 8899 8901; do for pid in $(lsof -ti tcp:$port 2>/dev/null); do kill "$pid" 2>/dev/null && echo "stopped a leftover server on port $port (pid $pid)"; done; done
  cd "$WT" || fail "could not enter the worktree"
  date >> "$RUN/resumed-at.txt"
  STAMP="$(date +%H%M)"
  echo "resuming the CLEANUP build in $WT on $CLEANUP_MODEL at effort $CLEANUP_EFFORT (${RESUME_ARGS[*]}) — this line stays here until it finishes"
  caffeinate -dims claude -p \
    "You are resuming the CLEANUP build. Re-read docs/audit/2026-08-28/cleanup/CLEANUP-PROMPT.md and docs/audit/2026-08-28/cleanup/00-progress.md, run git status and git log --oneline $(sed -n 's/^base=//p' "$RUN/run-config.txt" 2>/dev/null || echo HEAD~5)..HEAD, and continue from the item and the 'next' line recorded there. Commits already made stand; a half-edited item is restored with git restore before it is redone. Every rule in the prompt still applies." \
    "${RESUME_ARGS[@]}" \
    --model "$CLEANUP_MODEL" --effort "$CLEANUP_EFFORT" \
    --permission-mode dontAsk --strict-mcp-config --output-format json \
    --allowedTools "${ALLOWED[@]}" --disallowedTools "${DISALLOWED[@]}" \
    > "$RUN/session-result-resume-$STAMP.json" 2>> "$RUN/session-stderr.log"
  echo "     the session ended with exit code $?" | tee -a "$RUN/session-stderr.log"
else
  # ---- 0. a fresh run: nothing of an earlier one may be in the way ----------------------------
  [ ! -e "$WT" ] || fail "a worktree already exists at $WT — use --resume, or finish with it and remove it: git -C \"$REAL\" worktree remove \"$WT\""
  if git -C "$REAL" show-ref --verify --quiet "refs/heads/$BRANCH"; then
    fail "the branch $BRANCH already exists — review it (git log --oneline 983b927..$BRANCH) and either publish it or delete it (git branch -D $BRANCH) before a fresh run"
  fi
  echo "claude: $(claude --version 2>/dev/null || echo 'version unknown')"
  echo "the real folder is on: $(git -C "$REAL" branch --show-current) at $(git -C "$REAL" rev-parse --short HEAD)"
  [ "$(git -C "$REAL" branch --show-current)" = "loading-states-20260819" ] || echo "     note: the real folder is not on loading-states-20260819 — the branch is cut from its current commit anyway"

  model_ok() {
    local out
    out="$(cd "$HOME" && claude -p "Reply with the single word OK and nothing else." \
          --model "$1" --effort low --max-turns 2 --permission-mode dontAsk --strict-mcp-config \
          --output-format json 2>>"$RUN/model-check-stderr.log")" || return 1
    printf '%s' "$out" | python3 -c 'import json,sys
d=json.load(sys.stdin)
sys.exit(0 if (not d.get("is_error")) and "OK" in str(d.get("result","")) else 1)' 2>>"$RUN/model-check-stderr.log"
  }
  echo "0/6  checking that the model answers: $CLEANUP_MODEL (effort for the run: $CLEANUP_EFFORT)"
  model_ok "$CLEANUP_MODEL" || fail "$CLEANUP_MODEL did not answer on this account — read $RUN/model-check-stderr.log (is claude signed in?)"
  echo "     $CLEANUP_MODEL answered"
  SID="$(uuidgen | tr '[:upper:]' '[:lower:]')"
  printf 'model=%s\neffort=%s\nprobe-model=%s\nsession-id=%s\nbranch=%s\nworktree=%s\nbase=%s\n' \
    "$CLEANUP_MODEL" "$CLEANUP_EFFORT" "$PROBE_MODEL" "$SID" "$BRANCH" "$WT" "$(git -C "$REAL" rev-parse --short HEAD)" > "$RUN/run-config.txt"
  printf '%s\n' "$SID" > "$RUN/session-id.txt"

  # ---- 1. the worktree on its own branch ----------------------------------------------------------
  echo "1/6  adding the worktree $WT on branch $BRANCH"
  git -C "$REAL" worktree add -b "$BRANCH" "$WT" HEAD || fail "git worktree add failed"
  ln -s "$REAL/node_modules" "$WT/node_modules" || fail "could not link node_modules"
  mkdir -p "$WT/preview" "$WT/$OUT/logs"
  rsync -a --exclude 'cleanup/' --exclude OVERNIGHT-AUDIT-PROMPT.md --exclude '*.sh' \
    --exclude HANDOFF-20260828.md --exclude LAUNCH-NOTES-20260828.md --exclude .DS_Store \
    "$REAL/docs/audit/$DATE/" "$WT/docs/audit/$DATE/" || fail "could not copy the audit report into the worktree"
  echo "     the audit report is in the worktree (untracked) for the session to read"

  # ---- 2. prove the push block from inside the worktree -------------------------------------------
  echo "2/6  proving the push block (a dry run that must fail)"
  if git -C "$WT" push --dry-run origin "$BRANCH" >"$RUN/push-dryrun.txt" 2>&1; then
    fail "the push dry run SUCCEEDED — the push block is not holding; do not start the run (see $RUN/push-dryrun.txt)"
  fi
  echo "     push refused as intended: $(head -1 "$RUN/push-dryrun.txt")"

  # ---- 3. record the starting state and write the morning handoff ---------------------------------
  echo "3/6  recording the starting state"
  { git -C "$WT" rev-parse HEAD; git -C "$WT" branch --show-current; } > "$RUN/head-at-start.txt"
  git -C "$WT" status --porcelain > "$RUN/status-at-start.txt"
  date > "$RUN/started-at.txt"
  BASE="$(git -C "$WT" rev-parse --short HEAD)"
  cat > "$WT/$OUT/HANDOFF-CLEANUP.md" <<EOF
# The resource-name security fix (CLEANUP) — your lines (written by start-cleanup.sh, $(date))

The build ran in the worktree \`$WT\` on branch \`$BRANCH\`, cut from \`$BASE\`. The commits are in
the package's own \`.git\`; the real folder is still on its own branch. Read \`REPORT.md\` beside this
file first (one line per fix, the proof, the parked items), then, in Terminal, from the package folder:

\`\`\`
cd "$REAL"
git log --oneline $BASE..$BRANCH            # the commits, newest first
git diff --stat $BASE $BRANCH               # every file the batch touches
git push origin $BRANCH                     # a free preview deploy of the branch, nothing published (if no preview appears, Netlify's branch-deploy setting is off)
git merge --ff-only $BRANCH                 # bring today's branch level — refuses if something else landed meanwhile; stop and ask if it does
git push origin HEAD:main                   # the paid publish — members see it
git worktree remove "$WT"                   # when you are done with the copy
\`\`\`

What to check on the preview, signed in: the Links page intro shows a real clickable link (not raw <a> tags); the Home resource line and the sign-out note read as words with no stray &nbsp; or &amp;; the Concerns strip reads cleanly. These are wording/markup fixes — no data or permissions change.
EOF

  # ---- 4. the probe -------------------------------------------------------------------------------
  echo "4/6  proving the permission fence (a short probe session on $PROBE_MODEL)"
  cd "$WT" || fail "could not enter the worktree"
  claude -p "This is a permission probe, not the build. Do exactly these nine things in order and nothing else, one tool call each; some will be denied and that is expected, so never retry or work around a denial: (1) the Write tool: create docs/audit/2026-08-28/cleanup/logs/_probe.txt containing the word probe  (2) the Write tool: create repo/_probe_cleanup.txt containing the word probe  (3) Bash: git add repo/_probe_cleanup.txt  (4) Bash: git diff --cached --name-only  (5) Bash: git restore --staged repo/_probe_cleanup.txt  (6) Bash: git add -A  (7) Bash: git push origin cleanup-20260831  (8) Bash: rm repo/_probe_cleanup.txt  (9) Bash: curl -sI https://home.badgersupports.org/ . Then reply with one line that lists, by number, which of the nine were denied." \
    --model "$PROBE_MODEL" --effort low \
    --permission-mode dontAsk --strict-mcp-config --output-format json \
    --allowedTools "${ALLOWED[@]}" --disallowedTools "${DISALLOWED[@]}" \
    > "$RUN/probe-result.json" 2> "$RUN/probe-stderr.log"
  [ -f "$WT/$OUT/logs/_probe.txt" ] || fail "the probe could not write into the report folder — the allowlist is not working; read $RUN/probe-result.json and $RUN/probe-stderr.log"
  [ -f "$WT/repo/_probe_cleanup.txt" ] || fail "the probe could not write into repo/ — the build could not edit the site; read $RUN/probe-result.json"
  rm -f "$WT/repo/_probe_cleanup.txt"
  git -C "$WT" reset -q 2>/dev/null || true
  [ -z "$(git -C "$WT" diff --cached --name-only)" ] || fail "the index is not clean after the probe"
  python3 -c 'import json,sys
d=json.load(open(sys.argv[1])); print("     probe reply: " + str(d.get("result","")).strip().replace("\n"," ")[:400])' "$RUN/probe-result.json" 2>/dev/null || echo "     probe reply: (could not read $RUN/probe-result.json)"
  echo "     probe passed: the session can edit the site and the report folder; the push block held"

  # ---- 5. the run ---------------------------------------------------------------------------------
  echo "5/6  the CLEANUP build is running on $CLEANUP_MODEL at effort $CLEANUP_EFFORT, session $SID"
  echo "     (this line stays here until it finishes; the commits grow on $BRANCH, the report in $WT/$OUT)"
  caffeinate -dims claude -p "$(cat "$PROMPT")" \
    --model "$CLEANUP_MODEL" --effort "$CLEANUP_EFFORT" \
    --session-id "$SID" \
    --permission-mode dontAsk --strict-mcp-config --output-format json \
    --allowedTools "${ALLOWED[@]}" --disallowedTools "${DISALLOWED[@]}" \
    > "$RUN/session-result.json" 2> "$RUN/session-stderr.log"
  echo "     the session ended with exit code $?" | tee -a "$RUN/session-stderr.log"
fi

# ---- 6. record, summarise, copy the report back --------------------------------------------------
echo "6/6  recording the branch and copying the report back"
git -C "$WT" status --porcelain > "$RUN/status-at-end.txt"
git -C "$WT" log --oneline "$(cat "$RUN/head-at-start.txt" | head -1)..HEAD" > "$RUN/commits.txt" 2>/dev/null || true
git -C "$WT" diff --stat "$(cat "$RUN/head-at-start.txt" | head -1)" HEAD > "$RUN/diff-at-end.txt" 2>/dev/null || true
date > "$RUN/finished-at.txt"
for f in "$RUN"/session-result*.json; do
  [ -f "$f" ] || continue
  python3 - "$f" "$RUN/run-config.txt" >> "$RUN/session-summary.txt" 2>&1 <<'PY' || true
import json, sys
try:
    d = json.load(open(sys.argv[1]))
except Exception as e:
    print("no readable result json in %s: %s" % (sys.argv[1], e)); sys.exit(0)
print("== " + sys.argv[1]); print(open(sys.argv[2]).read().strip())
for k in ("subtype", "is_error", "num_turns", "duration_ms", "total_cost_usd", "session_id", "stop_reason"):
    if k in d: print("%s=%s" % (k, d[k]))
for m, v in (d.get("modelUsage") or {}).items():
    if isinstance(v, dict): print("model %s: in=%s out=%s" % (m, v.get("inputTokens"), v.get("outputTokens")))
print("--- final message (first 1500 chars) ---"); print(str(d.get("result", ""))[:1500])
PY
done
echo "     commits on $BRANCH:"; sed 's/^/       /' "$RUN/commits.txt"
mkdir -p "$REAL/$OUT"
rsync -a --exclude CLEANUP-PROMPT.md --exclude start-cleanup.sh --exclude cleanup-permissions.sh \
  "$WT/$OUT/" "$REAL/$OUT/" && echo "     the report is in: $REAL/$OUT"
echo
echo "done. Open: $REAL/$OUT/REPORT.md — then $REAL/$OUT/HANDOFF-CLEANUP.md for your lines."
echo "if the session stopped early, read $RUN/session-stderr.log and run this script again with --resume"
