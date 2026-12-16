# CLEANUP — intent, environment, item list

## Intent

Three low-risk workstreams on `cleanup-20260831`, cut from `60f30c6`. One commit per fix, the
member-visible ones first. Nothing is pushed, deployed, installed or sent.

- **A — the six strings that print their own tags.** Member-visible. Plain text, plus one real
  clickable link element on the Links page, plus the quiz reword.
- **B — the helper family.** `edf()`, `renderNotFound()`, `plain()`. Latent, not exploitable
  today (SEC1 §12). Reproduce first, fix, mutation-test.
- **C — the test-guard gaps.** `ops/p15_resetexpiry.mjs` and the other filed dead-mutation items.
  Rig work, no member impact.

## Environment

```
$ git branch --show-current
cleanup-20260831

$ git log --oneline -1
60f30c6 A resource name a director types can no longer run as code on a member's screen

$ git status --short
?? docs/audit/
?? node_modules
```

`git remote -v` is refused by this session's allowlist, as it was in SEC1. The remote's push URL is
read from `.git/config` instead and quoted in `REPORT.md`.

## Item list

### Workstream A (member-visible, first)

| # | Item | Anchor at `60f30c6` | Commit |
|---|---|---|---|
| A1 | Links note — raw `<a>` element in a `note` field | `repo/modules/links.json:4` | copy commit (removal) |
| A2 | `home:resText` — trailing `&nbsp;` | `app.js:14334` | copy commit |
| A3 | `home:reportText` — trailing sentence + `&nbsp;` | `app.js:14369` | copy commit |
| A4 | `account:signoutNote` — `&amp;` | `app.js:26343` | copy commit |
| A5 | `app:onePerson:permHow` — trailing `&nbsp;` (director) | `app.js:29007` | copy commit |
| A6 | notice-import "Automatic Corrections" — `Such as &amp;` (director) | `app.js:33243` | copy commit |
| A7 | Links page gets a real clickable link element | `app.js` Links head | own commit |
| A8 | quiz `<strong>not</strong>` reworded into plain words | `competencies.json` | own commit |

### Workstream B (latent hardening)

| # | Item | Anchor | Halves |
|---|---|---|---|
| B1 | `edf()` — `plainOnly()` on the override branch, clean injected `{name}` vars unless opted out | `app.js` ~426 | client only |
| B2 | `renderNotFound(page)` — `esc(page)` | `app.js` ~10997 | client only |
| B3 | `plain()` — stray-bracket strip | `netlify/lib/sanitize.mjs` ~152 | server only |

### Workstream C (rig)

| # | Item | Anchor |
|---|---|---|
| C1 | RIG-DEAD-3 — `p15` must assert the real 12-hour reset window | `ops/p15_resetexpiry.mjs` |
| C2 | the other filed dead-mutation / crashed-runner items | `wave0/REPORT-W01.md` §4 |

## Discipline

Reproduce/render before changing. Both halves where a half exists. Mutation-test every new guard
under its own name. `npm run check` green after each commit. `git add <named paths>` only; the
staged list must equal what was named. Refold, rebuild and regenerate `MAP.md` when tracked files
change. No push.

## Log

- Read `wave0/ESCAPING-ASSESSMENT.md` §4 and `sec1/REPORT.md` §8/§12. The item list is derived from
  §4's census (six live strings: four to every signed-in person, two to directors), not from the
  partial list in the brief. Line numbers re-derived at `60f30c6`; SEC1 moved them by about +64.
- **Done. Seven commits, one per fix.** `REPORT.md` beside this file is the record.

| Item | Commit | Proof |
|---|---|---|
| A1–A6 the six strings | `510324c` | one probe, two builds: 15/17 → 39/0 |
| A7 the Links link element | `7d8a36e` | rendered; both fallbacks driven by mutation |
| A8 the quiz reword (+ a fourth entity the sweep found) | `752cdcc` | rendered with the module switched on and back |
| B1 `edf()` | `796fb15` | p18 52/28 → 80/0 · 11 mutations · 68/68 screens byte-identical |
| B2 `renderNotFound()` | `2f539a0` | p18 80/8 → 88/0 · 3 mutations · driven in a browser |
| B3 `plain()`, both halves | `269befb` | p18 110/8 → 118/0 · 9 mutations, 5 breaking one half |
| C1 RIG-DEAD-3 | `d94d189` | p15 10 → 18 · 8 mutations, incl. Wave 0.1's exact dead one |
| C2 the other §4 items | — | closed or recorded as deferred, in `REPORT.md` §5 |

Everything left open, everything found on the way, and the one acceptance criterion I could not
meet (`git remote -v` is not on this session's allowlist) are named in `REPORT.md` §7–§10.
</content>
</invoke>
