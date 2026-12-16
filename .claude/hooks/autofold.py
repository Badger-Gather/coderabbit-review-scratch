#!/usr/bin/env python3
"""PostToolUse hook — refold the preview after any edit under repo/.

WHAT IT DOES: the fold is 0.11 s on this machine (Phase 1, measured). There is no debounce and no
staleness marker, deliberately: Phase 0 measured the fold and the decision is closed. A hand-edit
to the folded preview dies on the next fold and the failure is silent, so the fold stops being
something to remember.

OFF SWITCH: `BSI_NO_AUTOFOLD=1` (or `BSI_NO_HOOKS=1`), or delete the PostToolUse entry from
            .claude/settings.json. The fold command still works by hand and is one line.
HONEST LIMIT: it refolds after edits IT SEES — Edit, Write, MultiEdit, NotebookEdit. A file
            changed by a Bash command, a script, or git checkout does NOT trigger it, so the
            preview can still go stale behind your back. It does not run the gates and it does
            not validate content; a successful fold says the bytes were written, nothing more.
"""

import json
import os
import subprocess
import sys

if os.environ.get("BSI_NO_HOOKS") or os.environ.get("BSI_NO_AUTOFOLD"):
    sys.exit(0)

try:
    data = json.load(sys.stdin)
except (ValueError, OSError):
    sys.exit(0)

ti = data.get("tool_input") or {}
path = ti.get("file_path") or ti.get("notebook_path") or ""
root = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()

if not path:
    sys.exit(0)

rel = os.path.relpath(os.path.abspath(path), os.path.abspath(root))
if not (rel == "repo" or rel.startswith("repo" + os.sep)):
    sys.exit(0)

preview = os.path.join(root, "preview", "Badger_Supports_Intranet_PREVIEW.html")
fold = os.path.join(root, "repo", "scripts", "fold_preview.py")
if not os.path.exists(fold):
    sys.exit(0)

r = subprocess.run(
    [sys.executable, fold, os.path.join(root, "repo"), preview],
    capture_output=True,
    text=True,
    cwd=root,
)

if r.returncode != 0:
    sys.stderr.write(
        "AUTOFOLD FAILED after editing %s — the preview is now STALE and anything read from it "
        "is not what repo/ says. Fix this before continuing.\n%s\n%s\n"
        % (rel, r.stdout.strip(), r.stderr.strip())
    )
    sys.exit(2)  # surfaces stderr to the model rather than passing silently

summary = (r.stdout or "").strip().splitlines()
summary = summary[-1] if summary else "folded"
print(
    json.dumps(
        {
            "hookSpecificOutput": {
                "hookEventName": "PostToolUse",
                "additionalContext": "autofold: %s edited, preview refolded — %s"
                % (rel, summary.replace(root + os.sep, "")),
            }
        }
    )
)
sys.exit(0)
