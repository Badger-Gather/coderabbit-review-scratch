# SEC1 — the resource-name stored-XSS fix

## Intent

Close the class, not the spot: a director's saved text can never reach a member's browser as
executable markup, on `sec1-20260831`, with a reproduction that fails before and passes after.

## Environment

- Worktree `/Users/nicholassinn/bsi-sec1/2026-08-28/tree`, branch `sec1-20260831`, cut from `aeccb91`.
- Node v24.18.0. `node_modules` linked. Push blocked at the git level; `git remote -v` is not on the
  session allowlist (see REPORT §Decisions).
- `docs/audit/` is untracked in this worktree and stays that way — read, never `git add`.

## Plan

1. Read `wave0/ESCAPING-ASSESSMENT.md` §5 (done — the inverse risk, `app.js:363`).
2. Enumerate every `edt()`/`edth()` call site and classify: escaped by the caller, or painted raw;
   literal default, or a stored value as the default. The §1 list is a starting point, not the set.
3. Reproduce on the **unmodified** tree: lift the real renderers, store
   `Test<img src=x onerror=…>` as a resource name, capture the painted HTML, prove the `onerror`
   node reaches `innerHTML`.
4. Fix the root: the plain-text helper neutralises markup on **both** branches.
5. Fix the input gate: `checkResources`/`adminSaveResources`, server **and** Mock.
6. Re-run the capture; prove inert; prove `Food & Shelter` still reads correctly.
7. Mutation-test the guard: break the fix, confirm the check reddens under its own name.
8. `npm run check`, `gates/parity.mjs`, a render diff of ordinary screens.
9. One commit on named paths. Report.

## Log

- Progress file written; assessment read; sink enumeration next.
