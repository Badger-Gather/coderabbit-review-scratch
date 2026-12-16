---
description: Run the five source-analysis gates (1.2 s combined) and report findings
allowed-tools: Bash(bash tools/fast_gates.sh:*)
---

!`bash tools/fast_gates.sh`

**Read the findings, not the exit codes.** All five print findings and exit 0 — an exit code of 0
from any of these says nothing about whether they found something.

Report only what they found. If all five are clean, say so in one line.

**These five are 1.2 s combined** (measured 29 July 2026), so they are never worth selecting
between — always run all of them. The functional suite is the expensive part and is not in this
command: `ux3` is ~700 s on this machine and `verify_v8` ~470 s. Ask before starting either.

**Honest limit:** these are source-analysis gates. They read the source and cannot tell you
whether the rendered page works — that is what the browser suites are for.
