#!/usr/bin/env python3
"""
Stop hook, added 2026-08-02. Reports the session-start reading budget when a session ends.

DELIBERATELY NON-BLOCKING. The enforcement lives in ops/check.mjs, which fails; a Stop hook that
refuses to let a session end traps the session, and a trapped session gets the hook switched off.
This one is the reminder, not the gate — and saying so here is the point, because the failure this
whole file family exists to prevent was a checker everyone believed was enforcing something.
"""
import subprocess, sys, os

root = os.environ.get("CLAUDE_PROJECT_DIR", ".")
try:
    r = subprocess.run([sys.executable, os.path.join(root, "tools", "docs_budget.py")],
                       cwd=root, capture_output=True, text=True, timeout=25)
    out = r.stdout
    bad = [l for l in out.split("\n") if "P1" in l or "over budget" in l.lower()]
    if bad:
        print("docs_budget: " + " | ".join(bad[:3]), file=sys.stderr)
except Exception as e:
    print(f"docs_budget guard could not run: {e}", file=sys.stderr)
sys.exit(0)
