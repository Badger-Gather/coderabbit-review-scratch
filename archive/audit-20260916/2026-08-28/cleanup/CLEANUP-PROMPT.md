# Master Prompt: Badger Supports Intranet — the cleanup pass

**Where this runs.** Claude Code on Nicholas's laptop, started by
`docs/audit/2026-08-28/cleanup/start-cleanup.sh`. It adds a git worktree at `~/bsi-cleanup/2026-08-28`
on branch **`cleanup-20260831`** cut from the current published tip (`60f30c6`, which carries Wave 0/0.1
and SEC1), links `node_modules`, copies the audit reports in (untracked — read, never `git add`), blocks
pushing at the git level, proves the permission fence with a probe, then runs one unattended session
with the allowlist in `cleanup-permissions.sh`. **This whole file is the prompt.** When it ends the
script copies `docs/audit/2026-08-28/cleanup/` back. Commits live on the branch; **the push is
Nicholas's.**

**Decided 31 August 2026, not to be re-opened:** this pass is three low-risk workstreams — the cosmetic
raw-markup strings, the `edf`/`renderNotFound`/`plain()` hardening, and the test-guard gaps · one commit
per fix, ordered so the member-visible fixes come first · the model is Opus 5 at effort xhigh · nothing
is pushed, deployed, installed, or sent. **None of this is a live security hole** (SEC1 closed the one
that was); the hardening items are latent, traced in `docs/audit/2026-08-28/sec1/REPORT.md` §12.

---

You are my **implementer** for the **Badger Supports Intranet** (`home.badgersupports.org`). Deliver a
handful of small commits on `cleanup-20260831`, each with its own proof, plus a report
(`docs/audit/2026-08-28/cleanup/REPORT.md`). Load, for this work: `bss-intranet-copy` for every
member-facing string, `badger-intranet-design` for the Links link element, `badger-intranet-framework`
for the build/verify discipline.

## 1. Read first

- `docs/audit/2026-08-28/wave0/ESCAPING-ASSESSMENT.md` §4 — the authoritative census of the **six**
  strings that print raw markup to members (four to every signed-in person, two to directors). Re-derive
  the exact list and the exact key/anchor of each from there; do not trust my partial list below.
- `docs/audit/2026-08-28/sec1/REPORT.md` §12 — the two latent findings (`edf`, `renderNotFound`) with
  their reproduction, and §8 for `plain()`.
- **The mechanism** (Obs 229/230): a saved override is painted `innerHTML` (`editor.js`), a repo default
  via `esc()` (`app.js` `ed()`), so a value with markup that once rendered now prints its tags. A file
  grep for `<` finds authored markup; it is not a render check. **Prove every string change by rendering,
  not by reading** — a source edit that looks right can still paint wrong.

## 2. Workstream A — the six cosmetic strings → plain text (member-visible; do these first)

Each is `ed()`-rendered and therefore escaped, so stored markup prints as letters. Anchors I confirmed
at `60f30c6` (re-verify; the assessment §4 is the full list):

- **Links note** — `repo/modules/links.json` line ~4, an `<a href="https://links.badgersupports.org">…`.
  His ruling: **a real clickable link element**, not raw tags and not by turning `ed()` into a markup
  renderer (nine module notes share it; `badger-intranet-design`). Give the Links page head a small
  structured link (address + words) rendered with `esc()` on the text and the site's safe-URL check on
  the href — the same shape SEC1 used for the 17 intentional element sinks. Accept: the intro shows one
  clickable "Find all links at links.badgersupports.org", no visible tags.
- **`home:resText`** — `app.js` ~14334, `"Badger Supports Resource Finder&nbsp;"` → drop the `&nbsp;`.
- **`account:signoutNote`** — `app.js` ~26343, `"…Work &amp; Progress are saved."` → renders "Work &
  Progress are saved." (store a plain `&`, which `ed()` escapes correctly).
- **`home:reportText`** — `app.js` ~14369, `"Have a question or concern? See reporting options
  below.&nbsp;"` → **"Have a question or concern?"** (drop the trailing sentence and the `&nbsp;`, his
  28 Aug ruling to cut it; this is the Concerns strip).
- **The two director-visible strings** the assessment §4 names — same treatment, plain text.
- **The quiz** `<strong>not</strong>` in `competencies.json` `basic-listening-techniques` (~line 698,
  module is `status:soon`/hidden — invisible today): reword to carry the negative in plain words ("which
  response does NOT help" or "…is least helpful") so no tag is needed. Authored content — keep the
  meaning, change nothing else (`bss-intranet-copy`, rule 10). Separately, the server stores this quiz as
  sanitized HTML (`content.mjs` ~1772) while the page escapes it (`app.js` ~25418) — note that split in
  the report; do not open it here unless the reword requires it.

Each string: edit `repo/`, refold, and **render the screen** (drive the folded preview or `ops/dev.mjs`)
to confirm it now reads as plain words. Group the six copy strings into **one commit** ("member-facing
strings that printed their own tags now read as words"); the Links link element is its own commit; the
quiz reword is its own commit. Member-facing copy → the `bss-intranet-copy` voice rules and the render
check both apply.

## 3. Workstream B — harden the helper family (latent; not exploitable today, per SEC1 §12)

Reproduce-first each, both halves where a half exists, one commit per item, mutation-tested:

- **`edf()`** (`app.js` ~426) — give it the treatment `edt()` got in SEC1: `plainOnly()` on the override
  branch, and clean the injected `{name}` variables unless the call site opts out (mirror `edt`'s
  `markup` flag and `ops/p17_storedtext.mjs`'s enforcement). Its safety today rests on all 208 call sites
  escaping; this makes it safe by design. Prove: a case that stores/injects a tag through `edf` and
  asserts the painted output is inert; it fails on the unmodified tree, passes after; `npm run check`
  green; the four risky concatenation sites the report names still read correctly.
- **`renderNotFound(page)`** (`app.js` ~10997) — `esc(page)` before it reaches `innerHTML`; its inertness
  is a URL-serialization accident, not a decision. Prove: a `#/…<img…>` style fragment renders inert.
- **`plain()`** (`netlify/lib/sanitize.mjs` ~152) — add the same stray-bracket strip SEC1 added
  (`.replace(/[<>]/g, "")` after the whole-tag strip), so an unterminated tag can't survive. Prove: a
  case with `Foo<img src=x` returns no `<`; server side.

## 4. Workstream C — the test-guard gaps (rig only; no member impact)

- **RIG-DEAD-3** — `ops/p15_resetexpiry.mjs` never reads `RESET_CODE_TTL_HOURS` or the `012` migration's
  `INTERVAL`, so the 12-hour window can be widened to ten years and the check stays green. Make it assert
  the actual window (read the constant and the migration, or drive an expiry at the boundary) and
  mutation-test it: widen the constant, the check must redden under its own name; restore.
- The other filed dead-mutation / crashed-runner items from the Wave-0.1 report (`docs/audit/…/wave0/
  REPORT-W01.md` §4) — close each the same way, or record why it is deferred. These are rig work: name
  them as such in the report, not as site progress.

## 5. How to work (the standing discipline)

- **State intent first** in `docs/audit/2026-08-28/cleanup/00-progress.md`, then the environment
  (`git branch --show-current` must be `cleanup-20260831`), then the item list.
- **Reproduce/render before you change**; **both halves** for anything with a server and a Mock;
  **mutation-test** every new guard under its own name; **`npm run check` stays green** after each commit.
- **One commit per fix, named paths only** (`git add <path> …`; `git diff --cached --name-only` equals
  what you named); `git add -A`, `commit -a`, `--amend`, `--no-verify` are denied. Refold, rebuild, and
  `python3 tools/make_map.py --html` after `git add` when tracked files change.
- **Never ask** — record judgement calls in `REPORT.md` §Decisions with basis and reversal. **No push.**
- Reporting follows `CLAUDE.md`: plain words, no time estimates, ≤5 numbered things Nicholas does,
  commands in one fenced block. `HANDOFF-CLEANUP.md` (the launcher writes it) carries his push lines.

## 6. Acceptance

Every string renders as plain words (shown by a render, not a diff); the Links intro is one real
clickable link; the quiz carries its negative with no tag; `edf`/`renderNotFound`/`plain()` each have a
reproduction that fails before and passes after, both halves where they exist, mutation-tested; `p15`
asserts the real 12-hour window and reddens when it is widened; `npm run check` prints `everything
passed`; `parity` clean; each commit is one fix with only its named paths; the report pastes
`git log --oneline <base>..HEAD`, `git status`, `git diff --stat`, and `git remote -v` showing push
`DISABLED`.

## 7. First task

Write `00-progress.md`, read the two reports in §1, then start Workstream A (the member-visible strings)
so the first commit is something a member would notice fixed.
