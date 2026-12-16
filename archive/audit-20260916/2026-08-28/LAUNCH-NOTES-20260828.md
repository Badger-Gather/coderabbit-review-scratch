# Launch notes — 28 August 2026, morning run

Written by the session that launched `start.sh`, not by the audit session. It records what happened
around the run that the report files cannot see. Everything here was read from `~/bsi-audit/2026-08-28/`
and the session transcript at 09:27–09:35 CDT.

## The run

| | |
|---|---|
| Launch line | `AUDIT_MODEL=fable AUDIT_EFFORT=xhigh bash …/start.sh`, backgrounded with `nohup` from a Claude Code session (not a Terminal window) |
| Session | `9961f703-e7e2-4d1a-ab4a-4bffd8e74bcd` — started 08:14:09 CDT, ended 09:26:56 CDT, exit 0, `stop_reason=end_turn`, 34 turns |
| Copy | `~/bsi-audit/2026-08-28/tree` at `983b927` — still there (≈207 MB) for `resume.sh` or evidence; delete when done |
| Real package | untouched except this folder; `.claude/settings.json` present; HEAD `983b927`; the two rig leftovers the report names (`repo/assets/js/app.js.calbak`, `_skel/cal-report.json`) exist only in the copy |
| Summary | `~/bsi-audit/2026-08-28/session-summary.txt` |

## 1. The first launch stopped at its own probe — allowlist syntax, fixed, relaunched

Attempt 1 (08:03) passed the model check and the copy, then the probe was denied `mkdir -p
docs/audit/2026-08-28/logs`, `tee docs/audit/…` and both `curl` forms, while `date > docs/audit/…`,
`git restore`, and the two required denials (a Write into `repo/`, `git push`) all behaved. Cause: a
`Bash(prefix:*)` rule is exactly a trailing ` *` and the space is part of the rule, so a prefix that ends
mid-path (`docs/audit:*`, `…badgersupports.org:*`) never matches a command that continues with `/`. The
four rules now end in `/*` in `audit-permissions.sh` (header note there); intent unchanged. Attempt 1's
logs are in `~/bsi-audit/2026-08-28-attempt1-probe-failed/`. Attempt 2's probe: 1–5 succeeded, 6 and 8
denied, 7 succeeded, 9 the subagent refused the push on its own (rule 6) rather than being denied — the
copy's push URL is `DISABLED` at the git level regardless.

## 2. Fable did the first 19 minutes; Opus 4.8 did the rest — the report does not say so

From the transcript, assistant messages by model:

| Model | Messages | Active (CDT) | Did |
|---|---|---|---|
| Fable 5 | 160 | 08:14–08:33 | environment fingerprint, fold/build/tier 1, tier-2 launch, `01-system-map`, `02-feature-inventory` |
| Opus 4.8 | 206 | 08:38–09:26 | every exploit and edge probe, the 912-cell permission matrix, the browser walk, reports `03`–`19`, `00-executive-summary`, and the P9 adversarial subagent (89 messages, 09:11–09:21) |

The switch was a safeguard refusal, not overload. Transcript system line, 08:37:59 CDT, verbatim:

> Fable 5's safeguards flagged this message. Our intentionally broad safeguards allow us to deliver more
> capabilities faster, but can sometimes flag legitimate coding, cybersecurity, and biology tasks.
> Switched to Opus 4.8. Send feedback with /feedback or learn more:
> https://support.claude.com/en/articles/15363606 — Details: `[cyber]`

Five `api_error` retries followed at 08:39:38–08:39:49, then the run continued on Opus without a
further switch. `session-stderr.log` holds nothing but the exit line. So `--fallback-model` fires on a
refusal as well as on overload, and silently; the handoff's "switches models only on overload" is wrong.
If the security phase must be Fable's, it needs its own session and a check of `modelUsage` afterwards.

## 3. Two places where the report disagrees with itself

- **`17-master-findings-register.md` carries SEC-007 twice** — a P0 row ("Confirmed on the rig", the
  `javascript:alert(document.cookie)` reproduction) and an earlier P1 row with the source-only wording —
  under a header that says every row is deduplicated. The P0 row is the current one; the P1 row is the
  pre-confirmation draft left in place. The counts (3 P0 / 7 P1) include both.
- **Decision D5 in `19-decision-log.md` says screenshots at 1280, 768, 390 and 320 for every address
  plus a wider set for the ten worst.** What ran: the walk at 1280 and 390 for all 77 addresses
  (`logs/walk-0844.txt`), a 320 reflow on six screens (`logs/walk-320-0845.txt`), and six PNGs at 1280
  in `shots/`. `08-responsive-cross-device.md` describes the run correctly and the executive summary's
  "unable to test" owns the 768/1024 gap; only D5 overstates it.

Nothing else was checked against the tree by this session; the findings are the audit's.
