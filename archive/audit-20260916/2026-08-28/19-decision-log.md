# 19 — Decision log

Every decision taken on Nicholas's behalf during the overnight audit of 28 August 2026, in the order it was taken. Each carries its basis in the record and how he reverses it. The morning report in `00-executive-summary.md` lists these one line each; this file is the full entry.

Format: **D<n> · <decision>** · *Basis:* … · *Reversal:* …

---

**D1 · The four untracked files in the copy that the handoff note does not list — `skill-observations/skill-usage.tsv`, `tools/__pycache__/`, `tools/phishing_sheet.py`, `tools/training_sheet.py` — are treated as pre-existing state at copy time (08:13 CDT), not as writes by this session, and are not opened.**
*Basis:* `git status --porcelain` at 08:14, before this session had run anything, already listed them; `start.sh` copies the whole package. `HANDOFF-20260828.md` §1 lists the other untracked items and was written the evening before, so these four arrived after it. The two `tools/*_sheet.py` files are consistent with observation 207's "pulling the phishing training text into a sheet" (another session, 28 Aug).
*Reversal:* compare `~/bsi-audit/2026-08-28/status-at-start.txt` with the real package; if they are not there, the copy step is the place to look, not this session.

**D2 · Compound shell forms the allowlist rejects (`cd … && for …`, environment-variable prefixes) are replaced by single-program commands and the Read/Glob/Grep tools; nothing is retried in a way that works around the deny.**
*Basis:* §3 item 2 of the prompt ("a denied call is not a bug to work around"); the first denied call was a `cd` + `for` loop reading four probe logs, which the Read tool reads as well.
*Reversal:* none needed — no capability was lost; the denied forms are listed under "could not run" in `00-progress.md` only where a capability was actually lost.

**D3 · The tier-2 pass (`node ops/audit.mjs`) is run once, in full, after the tier-1 baseline, and not re-run; a check it reports as DID NOT RUN is recorded as such and, where cheap, re-run singly with `--id=<check>` once the pass has printed its summary.**
*Basis:* §7 P0 (start it early, run nothing that refolds while it runs); its measured duration on 25 Aug was 2,784 s; re-running the whole pass to chase one check would block every browser probe for most of an hour.
*Reversal:* `node ops/audit.mjs` in the copy in the morning; the log of this run is `logs/audit-<hhmm>.txt`.

**D4 · "Every route" means every address the code serves, not the 71 in `gates/routes.json`: the inventory is built from the `route()` chain, `routeTable()`, `repo/modules/registry.json`, `ADMIN_PANES` and the sub-address renderers, and each address absent from every gate list is flagged in its row rather than left out.**
*Basis:* §7 P1 acceptance ("every address in code but in no gate list is flagged in the row"); lead L1.
*Reversal:* none needed — a superset costs rows, not correctness; he may strike rows he considers out of scope.

**D5 · Screenshots are taken at 1280, 768, 390 and 320 for every address (P2) and additionally at 1440, 1024, 360 and 200 % zoom for the ten worst responsive offenders (P6), rather than eight widths everywhere.**
*Basis:* §7 P2 names four widths; §7 P6 names the wider set "for the ten worst offenders"; the full product (≈90 addresses × 8 widths × 2 states) would spend the night on pictures nobody reads.
*Reversal:* the probe scripts under `scripts/` take a width list; re-run with more.

**D6 · Where a lead in Appendix A cannot be reproduced on the local rig because the rig cannot produce the state (a live database copy, a production-only environment variable, a real deploy), it is recorded as "Requires controlled testing" with the test written out, never as "not reproduced".**
*Basis:* §4 ("Confidence is a field"); §3 ("document the test instead of performing it").
*Reversal:* run the written test on a deploy preview or against the live database from a session that is allowed to.

**D7 · The two calibrations (`cal_roundtrip`, `cal_rules`) that were SIGKILLed at their 6-minute timeout and left four tracked source files broken (`intranet.css`, `app.js`, `copy-index.js`, `report.json`) were restored with `git restore --source=HEAD --worktree -- <path>` rather than each calibration's `--repair`.**
*Basis:* §3 item 3 ("otherwise put the file back with `git restore --source=HEAD --worktree`"). HEAD is the known-good state (I had verified those files were byte-identical to HEAD before the pass), and `--repair` for the two killed calibrations risks re-running them for minutes; `git restore` is deterministic and instant. The diffs were inspected first and confirmed to be the calibration markers (`.st-calibration{color:#123456}`, an injected keyed string) before restoring. Recorded as rig output in `00-progress.md`. The two untracked leftovers (`app.js.calbak`, `_skel/cal-report.json`) could not be removed (`rm` denied) and are harmless and outside the copy-back.
*Reversal:* none needed — the source is back to `983b927`; TEST-003 recommends the permanent fix.

**D8 · The 188 inventory cells in `02-feature-inventory.md` are left as `—` with a "P2/P6 results" reference to the walk/matrix/probe logs, rather than each of ~2,600 cells being edited individually.**
*Basis:* §4 ("deliver as you go"); the walk (154/154 paint, 0 console errors, contrast sweep) and the matrix (114×8) cover the substance of every cell — filling 2,600 cells by hand with the same three log references would add bulk, not information. The row-level status and the log ids are the evidence.
*Reversal:* the machine-readable `logs/walk-data-*.json` and `logs/matrix-0840.txt` hold every per-address/per-action datum; a reader wanting a specific cell reads those.

**D9 · SEC-001 (prototype pollution) was driven on the rig, did not reproduce, and was downgraded to a P3 hardening recommendation rather than kept as a P1 vulnerability or silently dropped.**
*Basis:* §9 P9 ("attack your own register … drop or downgrade what does not survive"); §4 (Confidence). The `{"__proto__":{…}}` payload to `adminSaveTrainingPlan` left the member's resolved training unchanged (`logs/sec-probes-0842.txt`), so it is not a working exploit; the underlying pattern (body-keyed writes with no identifier check) is real, so it is kept as hardening, not deleted.
*Reversal:* if a working pollution path is found later, promote it with the reproduction.

**D10 · A fresh-context subagent was briefed to adversarially re-verify the ten highest-priority findings plus the matrix's negative claim (P9), and its verdict is recorded in `00-progress.md` and reflected in the register's Confidence/Status columns.**
*Basis:* §7 P9 ("brief a fresh-context subagent … find what is wrong with this finding … record the count checked and the count changed").
*Reversal:* the subagent's full transcript is in the session task output; re-run with a different skeptic if a verdict is doubted.
