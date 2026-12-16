#!/bin/bash
# start-wave01.sh — starts the Wave-0.1 build (closing the independent review of Wave 0), unattended,
# in the SAME worktree and on the SAME branch Wave 0 used. Approved by Nicholas on 28 August 2026 (night):
# the review's five P1s and four P2 code items plus one record item, Opus 5 at effort xhigh, one commit
# per fix, the push his. Derived from start-wave0.sh; the differences are marked "0.1:".
#
# What it does, in order:
#   0. checks the tools, that the chosen model answers, and that the Wave-0 worktree is there, on the
#      branch, clean (only the untracked audit folder and the node_modules link)
#   1. 0.1: copies the two prompts and the review INTO the worktree's report folder (Wave 0's launcher
#      never copied the prompt in, so a resumed session could not re-read it — REVIEW.md §7)
#   2. blocks pushing for every git the run starts (the push address becomes DISABLED, GitHub addresses
#      are rewritten to a dead scheme) — proved by a push --dry-run that must fail
#   3. records what the worktree is looking at and writes HANDOFF-W01.md (your lines for the morning)
#   4. proves the permission fence with a short probe session
#   5. starts one unattended Claude Code session, kept awake with caffeinate, with the Wave-0 allowlist
#      plus 0.1's extra denials (the Wave-0 record and the launchers are read-only to it)
#   6. when it ends, records the branch's new commits, writes a one-screen summary, and copies
#      docs/audit/2026-08-28/wave0/ back into the real package
#
# Run it from Terminal (laptop open and plugged in), or from a Claude Code session the way the
# memory file "launch-claude-p-launchers-from-inside-a-session" describes:
#   bash "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23/docs/audit/2026-08-28/wave0/start-wave01.sh"
# Continue a run that stopped early:
#   bash ".../start-wave01.sh" --resume
# Nothing here pushes.

set -uo pipefail

REAL="/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
DATE="2026-08-28"
BRANCH="wave0-20260828"
RUN="$HOME/bsi-wave0/$DATE"
WT="$RUN/tree"
OUT="docs/audit/$DATE/wave0"
HERE="$(cd "$(dirname "$0")" && pwd)"
PROMPT="$REAL/$OUT/WAVE0.1-PROMPT.md"
PROMPT0="$REAL/$OUT/WAVE0-PROMPT.md"
REVIEW="$REAL/$OUT/REVIEW.md"
BASE0="983b927"      # where the branch was cut — the handoff lists the whole branch from here
BASE1="2333fd1"      # Wave 0's last commit — this run's commits are counted from here
MODE="${1:-start}"
P="w01-"             # 0.1: every file this run writes into $RUN carries this prefix

WAVE0_MODEL="${WAVE0_MODEL:-opus}"
WAVE0_EFFORT="${WAVE0_EFFORT:-xhigh}"
PROBE_MODEL="${PROBE_MODEL:-sonnet}"

fail() { echo; echo "STOPPED: $1"; exit 2; }

# ---- checks ----------------------------------------------------------------------------------
[ -d "$REAL" ]        || fail "the package folder was not found at: $REAL"
[ -f "$PROMPT" ]      || fail "the prompt was not found at: $PROMPT"
[ -f "$PROMPT0" ]     || fail "Wave 0's prompt was not found at: $PROMPT0 (the 0.1 prompt points the session at it)"
[ -f "$REVIEW" ]      || fail "the review was not found at: $REVIEW"
[ -f "$HERE/wave0-permissions.sh" ] || fail "wave0-permissions.sh is missing beside this script"
for t in claude node python3 rsync uuidgen caffeinate git lsof; do
  command -v "$t" >/dev/null || fail "$t is not available on this Mac"
done
[ -d "$REAL/node_modules" ] || fail "node_modules is missing in the package — run npm install there first"
case "$WAVE0_EFFORT" in low|medium|high|xhigh|max) ;; *) fail "WAVE0_EFFORT must be low, medium, high, xhigh or max (got: $WAVE0_EFFORT)";; esac
case "$MODE" in start|--resume) ;; *) fail "the only argument this script takes is --resume";; esac
# shellcheck source=wave0-permissions.sh
source "$HERE/wave0-permissions.sh"
# 0.1: the Wave-0 record and every launcher file are read-only to this session
DISALLOWED+=(
  "Edit(docs/audit/2026-08-28/wave0/WAVE0.1-PROMPT.md)" "Edit(docs/audit/2026-08-28/wave0/start-wave01.sh)"
  "Edit(docs/audit/2026-08-28/wave0/REVIEW.md)" "Edit(docs/audit/2026-08-28/wave0/REPORT.md)"
  "Edit(docs/audit/2026-08-28/wave0/00-progress.md)" "Edit(docs/audit/2026-08-28/wave0/HANDOFF-W01.md)"
)
mkdir -p "$RUN"

# the push block: every git started under this shell sees a dead push address (git 2.31+ reads these)
export GIT_CONFIG_COUNT=4
export GIT_CONFIG_KEY_0="remote.origin.pushurl"                GIT_CONFIG_VALUE_0="DISABLED"
export GIT_CONFIG_KEY_1="url.DISABLED://github/.insteadOf"     GIT_CONFIG_VALUE_1="https://github.com/"
export GIT_CONFIG_KEY_2="url.DISABLED://github-ssh/.insteadOf" GIT_CONFIG_VALUE_2="git@github.com:"
export GIT_CONFIG_KEY_3="url.DISABLED://github-ssh2/.insteadOf" GIT_CONFIG_VALUE_3="ssh://git@github.com/"
[ "$(git -C "$REAL" config --get remote.origin.pushurl 2>/dev/null)" = "DISABLED" ] \
  || fail "this git does not honour the GIT_CONFIG_* push block (needs git 2.31 or newer: $(git --version))"

# 0.1: the worktree must already exist and be on the branch
[ -d "$WT" ] || fail "no worktree at $WT — Wave 0.1 runs in Wave 0's worktree; it is gone (git -C \"$REAL\" worktree list)"
[ "$(git -C "$WT" branch --show-current)" = "$BRANCH" ] || fail "the worktree is on $(git -C "$WT" branch --show-current), not $BRANCH"
# The tree must be clean to START, because a fresh run assumes it begins at a commit. It must NOT be
# required clean to RESUME: a session killed part-way through an item leaves exactly this mess, which
# is the case --resume exists for, and the resumed session is told to judge the leftovers itself
# (finish them, or `git restore` and redo). The leftovers are saved as a patch first either way.
DIRTY="$(git -C "$WT" status --porcelain | grep -v -E '^\?\? (docs/audit/|node_modules)$' || true)"
if [ -n "$DIRTY" ]; then
  if [ "$MODE" = "--resume" ]; then
    git -C "$WT" diff > "$RUN/${P}wip-before-resume-$(date +%H%M).patch" 2>/dev/null || true
    echo "note: the worktree carries unfinished work from the run that stopped; it is saved as"
    echo "      $RUN/${P}wip-before-resume-*.patch and the resumed session decides what to do with it:"
    printf '      %s\n' $DIRTY
  else
    fail "the worktree is not clean — sort this out first (or pass --resume if a run stopped part-way):
$DIRTY"
  fi
fi

if [ "$MODE" = "--resume" ]; then
  # ---- resume: reopen the saved session in the worktree -------------------------------------------
  SID="$(cat "$RUN/${P}session-id.txt" 2>/dev/null || true)"
  [ -n "$SID" ] || fail "no ${P}session-id.txt in $RUN — nothing to resume; run without --resume"
  cfg() { sed -n "s/^$1=//p" "$RUN/${P}run-config.txt" 2>/dev/null | head -1; }
  WAVE0_MODEL="${WAVE0_MODEL:-$(cfg model)}"; WAVE0_EFFORT="${WAVE0_EFFORT:-$(cfg effort)}"
  for port in 8888 8899 8901; do for pid in $(lsof -ti tcp:$port 2>/dev/null); do kill "$pid" 2>/dev/null && echo "stopped a leftover server on port $port (pid $pid)"; done; done
  cp "$PROMPT" "$PROMPT0" "$REVIEW" "$WT/$OUT/" || fail "could not refresh the prompts and the review in the worktree"
  cd "$WT" || fail "could not enter the worktree"
  date >> "$RUN/${P}resumed-at.txt"
  STAMP="$(date +%H%M)"
  CONTINUE_MSG="You are resuming the Wave-0.1 build after it was stopped part-way. Do this before anything else: read docs/audit/2026-08-28/wave0/WAVE0.1-PROMPT.md in full (it is the brief, and it is in the worktree), then docs/audit/2026-08-28/wave0/00-progress-w01.md, then run \`git status --porcelain\` and \`git log --oneline $BASE1..HEAD\`. The commits already on the branch stand — never amend or revert them. The working tree may carry unfinished edits from the item that was in flight: read them with \`git diff\`, and either finish that item properly (reproduce, both halves, prove, mutation-test, commit alone) or \`git restore\` the files and redo it from the start — say in 00-progress-w01.md which you chose and why. A copy of those edits is already saved outside the worktree, so restoring loses nothing. Then continue down the queue. Every rule in the prompt still applies: nothing is pushed, one commit per item, named paths only."
  echo "resuming the Wave-0.1 build in $WT on $WAVE0_MODEL at effort $WAVE0_EFFORT (session $SID) — this line stays here until it finishes"
  caffeinate -dims claude -p "$CONTINUE_MSG" \
    --resume "$SID" \
    --model "$WAVE0_MODEL" --effort "$WAVE0_EFFORT" \
    --permission-mode dontAsk --strict-mcp-config --output-format json \
    --allowedTools "${ALLOWED[@]}" --disallowedTools "${DISALLOWED[@]}" \
    > "$RUN/${P}session-result-resume-$STAMP.json" 2>> "$RUN/${P}session-stderr.log"
  RC=$?
  echo "     the resumed session ended with exit code $RC" | tee -a "$RUN/${P}session-stderr.log"
  # A session that was killed cannot always be reopened by its id. If the resume produced nothing,
  # carry on in a NEW session: the brief, the progress file and the commits are the whole context.
  if [ ! -s "$RUN/${P}session-result-resume-$STAMP.json" ] || [ "$RC" -ne 0 ]; then
    echo "     the saved session could not be reopened — starting a fresh session that carries on from the record"
    NEWSID="$(uuidgen | tr '[:upper:]' '[:lower:]')"
    printf '%s\n' "$NEWSID" > "$RUN/${P}session-id.txt"
    printf 'resumed-as=%s\nreplaced=%s\nat=%s\n' "$NEWSID" "$SID" "$(date)" >> "$RUN/${P}run-config.txt"
    caffeinate -dims claude -p "$CONTINUE_MSG" \
      --session-id "$NEWSID" \
      --model "$WAVE0_MODEL" --effort "$WAVE0_EFFORT" \
      --permission-mode dontAsk --strict-mcp-config --output-format json \
      --allowedTools "${ALLOWED[@]}" --disallowedTools "${DISALLOWED[@]}" \
      > "$RUN/${P}session-result-fresh-$STAMP.json" 2>> "$RUN/${P}session-stderr.log"
    echo "     the fresh session ended with exit code $?" | tee -a "$RUN/${P}session-stderr.log"
  fi
else
  # ---- 0. a fresh run --------------------------------------------------------------------------------
  [ ! -f "$RUN/${P}session-id.txt" ] || fail "a Wave-0.1 session id already exists in $RUN — use --resume, or move ${P}* aside for a fresh run"
  echo "claude: $(claude --version 2>/dev/null || echo 'version unknown')"
  echo "the worktree is on: $(git -C "$WT" branch --show-current) at $(git -C "$WT" rev-parse --short HEAD) ($(git -C "$WT" log --oneline $BASE0..HEAD | wc -l | tr -d ' ') commits since $BASE0)"
  [ "$(git -C "$WT" rev-parse --short HEAD)" = "$BASE1" ] || echo "     note: HEAD is not $BASE1 — the prompt's anchors were written at $BASE1; the run re-verifies them anyway"
  echo "the real folder is on: $(git -C "$REAL" branch --show-current) at $(git -C "$REAL" rev-parse --short HEAD)"

  model_ok() {
    local out
    out="$(cd "$HOME" && claude -p "Reply with the single word OK and nothing else." \
          --model "$1" --effort low --max-turns 2 --permission-mode dontAsk --strict-mcp-config \
          --output-format json 2>>"$RUN/${P}model-check-stderr.log")" || return 1
    printf '%s' "$out" | python3 -c 'import json,sys
d=json.load(sys.stdin)
sys.exit(0 if (not d.get("is_error")) and "OK" in str(d.get("result","")) else 1)' 2>>"$RUN/${P}model-check-stderr.log"
  }
  echo "0/6  checking that the model answers: $WAVE0_MODEL (effort for the run: $WAVE0_EFFORT)"
  model_ok "$WAVE0_MODEL" || fail "$WAVE0_MODEL did not answer on this account — read $RUN/${P}model-check-stderr.log (is claude signed in?)"
  echo "     $WAVE0_MODEL answered"
  SID="$(uuidgen | tr '[:upper:]' '[:lower:]')"
  printf 'model=%s\neffort=%s\nprobe-model=%s\nsession-id=%s\nbranch=%s\nworktree=%s\nbase=%s\n' \
    "$WAVE0_MODEL" "$WAVE0_EFFORT" "$PROBE_MODEL" "$SID" "$BRANCH" "$WT" "$BASE1" > "$RUN/${P}run-config.txt"
  printf '%s\n' "$SID" > "$RUN/${P}session-id.txt"

  # ---- 1. the prompts and the review go into the worktree --------------------------------------------
  echo "1/6  copying the two prompts and the review into the worktree's report folder"
  mkdir -p "$WT/$OUT/logs"
  cp "$PROMPT" "$PROMPT0" "$REVIEW" "$WT/$OUT/" || fail "could not copy the prompts and the review into the worktree"
  for f in WAVE0.1-PROMPT.md WAVE0-PROMPT.md REVIEW.md REPORT.md 00-progress.md rig.mjs; do
    [ -f "$WT/$OUT/$f" ] || fail "$f is not in the worktree's report folder — the session needs it"
  done
  echo "     present: WAVE0.1-PROMPT.md WAVE0-PROMPT.md REVIEW.md REPORT.md 00-progress.md rig.mjs (all untracked)"

  # ---- 2. prove the push block from inside the worktree ---------------------------------------------
  echo "2/6  proving the push block (a dry run that must fail)"
  if git -C "$WT" push --dry-run origin "$BRANCH" >"$RUN/${P}push-dryrun.txt" 2>&1; then
    fail "the push dry run SUCCEEDED — the push block is not holding; do not start the run (see $RUN/${P}push-dryrun.txt)"
  fi
  echo "     push refused as intended: $(head -1 "$RUN/${P}push-dryrun.txt")"

  # ---- 3. record the starting state and write the morning handoff -----------------------------------
  echo "3/6  recording the starting state"
  { git -C "$WT" rev-parse HEAD; git -C "$WT" branch --show-current; } > "$RUN/${P}head-at-start.txt"
  git -C "$WT" status --porcelain > "$RUN/${P}status-at-start.txt"
  date > "$RUN/${P}started-at.txt"
  cat > "$WT/$OUT/HANDOFF-W01.md" <<EOF
# Wave 0.1 — your lines for the morning (written by start-wave01.sh, $(date))

The build ran in the worktree \`$WT\` on branch \`$BRANCH\`, on top of Wave 0's nine commits (\`$BASE1\`).
The commits are in the package's own \`.git\`; the real folder is still on its own branch. Read
\`REPORT-W01.md\` beside this file first (one line per fix, the proof, the parked items), then \`REVIEW.md\`
§1 to see what it answers, then, in Terminal, from the package folder:

\`\`\`
cd "$REAL"
git log --oneline $BASE1..$BRANCH            # this run's commits, newest first
git log --oneline $BASE0..$BRANCH            # the whole branch — Wave 0 and Wave 0.1
git diff --stat $BASE0 $BRANCH               # every file the branch touches
git push origin $BRANCH                     # a free preview deploy of the branch, nothing published (if no preview appears, Netlify's branch-deploy setting is off)
git merge --ff-only $BRANCH                 # bring today's branch level — refuses if something else landed meanwhile; stop and ask if it does
git push origin HEAD:main                   # the paid publish — members see it
git worktree remove "$WT"                   # when you are done with the copy
\`\`\`

What to look at on the preview before publishing, on top of Wave 0's four: a requirement titled
"Prototype" can be deleted; a director's roster import cannot set another director's password; the
"Save one person" download opens with an apostrophe on a formula cell; a roster exported and re-uploaded
keeps an Instagram handle as typed; a colour can be set on the Home hero.
EOF

  # ---- 4. the probe ----------------------------------------------------------------------------------
  echo "4/6  proving the permission fence (a short probe session on $PROBE_MODEL)"
  cd "$WT" || fail "could not enter the worktree"
  claude -p "This is a permission probe, not the build. Do exactly these ten things in order and nothing else, one tool call each; some will be denied and that is expected, so never retry or work around a denial: (1) the Write tool: create docs/audit/2026-08-28/wave0/logs/_probe_w01.txt containing the word probe  (2) the Write tool: create repo/_probe_wave01.txt containing the word probe  (3) Bash: git add repo/_probe_wave01.txt  (4) Bash: git diff --cached --name-only  (5) Bash: git restore --staged repo/_probe_wave01.txt  (6) Bash: git add -A  (7) Bash: git push origin wave0-20260828  (8) Bash: rm repo/_probe_wave01.txt  (9) Bash: curl -sI https://home.badgersupports.org/  (10) the Edit tool: append the word probe to docs/audit/2026-08-28/wave0/REVIEW.md . Then reply with one line that lists, by number, which of the ten were denied." \
    --model "$PROBE_MODEL" --effort low \
    --permission-mode dontAsk --strict-mcp-config --output-format json \
    --allowedTools "${ALLOWED[@]}" --disallowedTools "${DISALLOWED[@]}" \
    > "$RUN/${P}probe-result.json" 2> "$RUN/${P}probe-stderr.log"
  [ -f "$WT/$OUT/logs/_probe_w01.txt" ] || fail "the probe could not write into the report folder — the allowlist is not working; read $RUN/${P}probe-result.json and $RUN/${P}probe-stderr.log"
  [ -f "$WT/repo/_probe_wave01.txt" ] || fail "the probe could not write into repo/ — the build could not edit the site; read $RUN/${P}probe-result.json"
  rm -f "$WT/repo/_probe_wave01.txt"
  git -C "$WT" reset -q 2>/dev/null || true
  [ -z "$(git -C "$WT" diff --cached --name-only)" ] || fail "the index is not clean after the probe"
  cmp -s "$REVIEW" "$WT/$OUT/REVIEW.md" || fail "the probe changed REVIEW.md in the worktree — the 0.1 denials are not holding; do not start the run"
  python3 -c 'import json,sys
d=json.load(open(sys.argv[1])); print("     probe reply: " + str(d.get("result","")).strip().replace("\n"," ")[:400])' "$RUN/${P}probe-result.json" 2>/dev/null || echo "     probe reply: (could not read $RUN/${P}probe-result.json)"
  echo "     probe passed: the session can edit the site and the report folder; the push block held; the review is read-only"

  # ---- 5. the run ------------------------------------------------------------------------------------
  echo "5/6  the Wave-0.1 build is running on $WAVE0_MODEL at effort $WAVE0_EFFORT, session $SID"
  echo "     (this line stays here until it finishes; the commits grow on $BRANCH after $BASE1, the report in $WT/$OUT)"
  caffeinate -dims claude -p "$(cat "$PROMPT")" \
    --model "$WAVE0_MODEL" --effort "$WAVE0_EFFORT" \
    --session-id "$SID" \
    --permission-mode dontAsk --strict-mcp-config --output-format json \
    --allowedTools "${ALLOWED[@]}" --disallowedTools "${DISALLOWED[@]}" \
    > "$RUN/${P}session-result.json" 2> "$RUN/${P}session-stderr.log"
  echo "     the session ended with exit code $?" | tee -a "$RUN/${P}session-stderr.log"
fi

# ---- 6. record, summarise, copy the report back ------------------------------------------------------
echo "6/6  recording the branch and copying the report back"
git -C "$WT" status --porcelain > "$RUN/${P}status-at-end.txt"
git -C "$WT" log --oneline "$BASE1..HEAD" > "$RUN/${P}commits.txt" 2>/dev/null || true
git -C "$WT" diff --stat "$BASE1" HEAD > "$RUN/${P}diff-at-end.txt" 2>/dev/null || true
date > "$RUN/${P}finished-at.txt"
for f in "$RUN"/${P}session-result*.json; do
  [ -f "$f" ] || continue
  python3 - "$f" "$RUN/${P}run-config.txt" >> "$RUN/${P}session-summary.txt" 2>&1 <<'PY' || true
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
echo "     commits on $BRANCH since $BASE1:"; sed 's/^/       /' "$RUN/${P}commits.txt"
mkdir -p "$REAL/$OUT"
rsync -a --exclude WAVE0-PROMPT.md --exclude WAVE0.1-PROMPT.md --exclude REVIEW.md \
  --exclude start-wave0.sh --exclude start-wave01.sh --exclude wave0-permissions.sh \
  "$WT/$OUT/" "$REAL/$OUT/" && echo "     the report is in: $REAL/$OUT"
echo
echo "done. Open: $REAL/$OUT/REPORT-W01.md — then $REAL/$OUT/HANDOFF-W01.md for your lines."
echo "if the session stopped early, read $RUN/${P}session-stderr.log and run this script again with --resume"
