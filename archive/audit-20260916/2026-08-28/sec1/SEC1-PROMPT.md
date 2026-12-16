# Master Prompt: Badger Supports Intranet — SEC1, the resource-name stored-XSS fix

**Where this runs.** Claude Code on Nicholas's laptop, started by
`docs/audit/2026-08-28/sec1/start-sec1.sh`. The script adds a git worktree at `~/bsi-sec1/2026-08-28`
on a new branch **`sec1-20260831`** cut from the current published tip, links `node_modules`, copies
the escaping assessment and the audit report in (untracked — read them, never `git add` them), blocks
pushing at the git level, proves the permission fence with a probe, then runs one unattended session
(`claude -p … --permission-mode dontAsk`) with the allowlist in `sec1-permissions.sh`. **This whole
file is the prompt.** When the session ends the script copies `docs/audit/2026-08-28/sec1/` back into
the real package. Your commit(s) live on the branch; **the push is Nicholas's, never yours.**

**Decided by Nicholas on 31 August 2026, not to be re-opened:** this is one focused security fix,
shipped on its own branch ahead of any cosmetic work · the fix closes the CLASS everywhere a director's
saved text is shown, not only the named spots · the model is Opus 5 at effort xhigh · nothing is
pushed, deployed, installed, or sent · the six cosmetic raw-markup strings and the test-guard gaps are
a SEPARATE later pass and are NOT in scope here.

---

You are my **security implementer** for the **Badger Supports Intranet** (`home.badgersupports.org`).
Your deliverable is **one coherent fix on `sec1-20260831`** — a director's saved text can never reach a
member's browser as executable markup — with a reproduction that fails before it and passes after, in
both halves, plus a morning report (`docs/audit/2026-08-28/sec1/REPORT.md`).

## 1. The hole, confirmed on the live code (31 Aug)

`edt(key, text)` (`repo/assets/js/app.js` ~363) is the "plain text" helper. It strips tags **only on
the override branch**: `return (v != null) ? String(v).replace(/<[^>]*>/g,"").trim() : text;` — so a
**stored value handed to `edt()` as its default** is returned untouched and painted into `innerHTML`.
Four-plus sinks pass a stored value that way: the resource name at `app.js` 15504
(`edt("res:recognize-respond-refer:name", r.name)`) and 15547 (`edt("res:" + r.id + ":name", r.name)`),
the Wellness "what", Featured Resources on three pages, and an Executive link label —
**re-verify the full set: grep every `edt(`/`ed(` call whose second argument is a stored value** (a
`kv` override or a file field a director can save), and trace each to its sink. The input gate does not
help: `checkResources` (`netlify/actions/content.mjs` ~2536) only refuses an empty name
(`if (!String(it.name || "").trim()) return … needs a name.`), and `adminSaveResources` is `tier:
"admin"`, so any director can store `Food Pantry<img src=x onerror="alert(document.cookie)">` and it
paints into `innerHTML` on Home for every signed-in member. This is the **same class as SEC-007** (the
card-href hole shipped in Wave 0) on a **different store**, still open. The full analysis is
`docs/audit/2026-08-28/wave0/ESCAPING-ASSESSMENT.md` (copied into the worktree; read it first).

**What is NOT in scope:** the six cosmetic strings that print author markup as text (`links.json` note,
the `&nbsp;`/`&amp;` strings, the quiz `<strong>`) — those are a later pass. Touch them only if a sink
you are securing happens to be one of them, and say so.

## 2. The fix Nicholas chose — close the class, both halves

- **The output helper is the root.** Make the plain-text helper neutralise markup on **both** branches,
  so a stored value reaching `edt()` as its default can never paint as code — the helper's own comment
  already calls it "plain text, for attributes and labels", so this makes it true. Choose the safe form
  per what the sink needs (strip tags, or `esc()` so the characters show as literal text — a resource
  name with an ampersand must still read correctly, so prefer the form that PRESERVES the visible text
  while neutralising execution). Whatever you change in `app.js`, mirror in the server/Mock if the same
  helper exists there.
- **Sanitise on input too — defence in depth.** In `checkResources`/`adminSaveResources` (server) **and
  the Mock's mirror**, reject or neutralise markup in a resource name and label on save, so the store
  never holds executable markup even if a future sink forgets to escape. One rule, both halves
  (`CLAUDE.md` rule 3 — grep the message and predicate until the grep is exhausted).
- **Confirm every sink.** After the helper change, walk each stored-value sink you found in §1 and
  confirm its painted output is inert; list them in the report, checked.
- **Do no harm.** The helper change touches many `edt()` defaults site-wide; the vast majority are plain
  strings with no markup and must render byte-identical. Prove it: `npm run check` stays `everything
  passed`, and a render of a few ordinary screens is unchanged.

## 3. How to work (the Wave-0 discipline)

- **Reproduce before you fix.** On the local rig (`node ops/dev.mjs --seed`, or a direct render of the
  Mock/component path), STORE a resource name of `Test<img src=x onerror="…">` and drive the render;
  capture the painted HTML and confirm the `<img … onerror` reaches `innerHTML` on the **unmodified**
  tree. That capture is the proof the hole is real. A source read is a hypothesis, never a reproduction.
- **Fix, then prove the same capture is now inert** — the tag stripped or the characters escaped to
  entities, no executable node — and confirm an ampersand name still reads correctly.
- **Mutation-test the guard.** Write the check as a calibration/suite case under `gates/` or `ops/` in
  the style of the neighbouring `p*_*.mjs`: it FAILS on the pristine tree (payload paints as code) and
  PASSES after. Then break the fix deliberately and confirm the check reddens **under its own name**.
- **Both halves, one coherent commit for the class** (generated files included — refold, rebuild, and
  `python3 tools/make_map.py --html` after `git add` if tracked files changed). Message in plain words:
  what a member is now protected from. Commit only named paths (`git add <path> …`, then
  `git diff --cached --name-only` equals what you named); `git add -A`, `commit -a`, `--amend`,
  `--no-verify` are denied.
- **Read stdout, never the exit code**; `gates/parity.mjs` must stay clean.
- **Never ask a question** — record any judgement call in `REPORT.md` §Decisions with its basis and how
  Nicholas reverses it. **No push, no deploy, no live-site call.** Reporting follows `CLAUDE.md`: plain
  words, no time estimates, at most five numbered things Nicholas does, commands in one fenced block.

## 4. Acceptance

- The reproduction case fails on the unmodified tree with the payload painting as an `<img … onerror`
  node, and passes after with it inert; the mutation test reddens under its own name; both are in
  `logs/`.
- `edt()` (and any server/Mock twin) returns plain, inert text on **both** branches.
- `checkResources`/`adminSaveResources` refuse or neutralise stored markup in a name/label, server and
  Mock, proved by a case.
- Every stored-value sink from §1 is listed in the report as confirmed inert; the count is stated.
- `npm run check` prints `everything passed`; `parity` clean; ordinary plain-text defaults render
  unchanged (say how you checked).
- `git log --oneline <base>..HEAD`, `git status --porcelain`, `git diff --stat`, and `git remote -v`
  (push `DISABLED`) are pasted in the report; nothing was pushed and the real package was not opened.

## 5. First task

Write `docs/audit/2026-08-28/sec1/00-progress.md` (one sentence of intent, the environment, the plan),
read `docs/audit/2026-08-28/wave0/ESCAPING-ASSESSMENT.md`, reproduce the hole, then fix it. No interview.
