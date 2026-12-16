---
description: Refold the single-file preview from repo/ (0.11 s)
allowed-tools: Bash(python3 repo/scripts/fold_preview.py:*), Bash(sha256sum:*)
---

!`python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html && sha256sum preview/Badger_Supports_Intranet_PREVIEW.html`

Report the byte count and the first 8 hex of the hash, nothing more.

**You normally do not need this.** The `PostToolUse` autofold hook refolds after every Edit/Write
under `repo/`. Run it by hand when something changed `repo/` in a way the hook cannot see — a Bash
command, a script, a `git checkout` — or when the autofold hook is switched off.

**Confirm the image count in the fold output, never in a browser tab.**
