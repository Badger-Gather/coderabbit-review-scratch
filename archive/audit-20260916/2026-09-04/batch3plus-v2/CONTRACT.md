# The shared contract — every lane reads this BEFORE it writes code, and appends to it when it changes one of these

Written 4 September 2026 after his preflight review held the 54-commit batch. **The reason it exists:**
batch 3 commit `0003` put a 1 MB ceiling on every request body, and lane 6 built a whole-site restore that
posts the entire backup as one body. Each lane's own suite passed. Nobody owned the pair, so the restore —
the documented way back from a mistake — could never have run on the live site. Four more findings were the
same shape. **A limit one lane adds is a limit every other lane inherits, and the only way that gets caught
before a reviewer catches it is a list both lanes read.**

## Limits any lane may hit

| Limit | Value | Where | If your work exceeds it |
|---|---|---|---|
| Request body | 1 MB, refused before the body is read | `netlify/functions/api.mjs` (batch 3 · 0003) | You may NOT quietly raise it. Either your action streams/chunks, or it declares itself exempt by name in one list in `api.mjs` with a stated ceiling of its own and a comment saying why. Append the row here. |
| Function execution | one invocation, hard platform limit | Netlify | Anything that writes more rows than a small page must be resumable across calls, or refuse with a message naming what it could not finish. A DELETE-then-INSERT loop over an HTTP driver is not atomic and is forbidden. |
| Per-network sign-in | 60/minute | `netlify/lib/ratelimit.mjs` (batch 3 · 0002) | A room of forty is fine; eighty is not. His ruling pending. |
| Anonymous requests | the limiter's `anonPerMinute` | `ratelimit.mjs` | A new unauthenticated endpoint counts against it and says so. |
| Field caps | 2,000 / 6,000 / 20,000 / 24,000 / 260,000 characters | per action | A draft, a resume or a round trip through any of these truncates. If your feature stores user text through one, either raise the specific cap with a reason or tell the person what was cut. |

## Rules that outrank a lane's own brief

1. **No migration deletes what it migrated from.** Write the new shape, leave the old key, and read
   new-then-old. A one-way delete makes the whole push unrevertable, which is what stopped this batch.
   Removing the old key is a separate, later, deliberate step once the new shape has been live.
2. **No migration runs on a member's read.** Convert on a director's write, on a deploy step, or on an
   explicit admin action — never in the path an ordinary member takes on page load.
3. **A save that stores "differences" needs a floor.** An empty or short list is not an instruction to hide
   everything: refuse it, name what it would have hidden, and require an explicit per-row Hide instead.
4. **Every editable list keeps order.** If your shape stores a map, order is a field in it.
5. **A control that reports success must have done the thing.** "Changes Saved" over a no-op is worse than an
   error.
6. **A destructive bulk action excludes the actor**, and stops rather than continuing past a step that
   changes who is acting.
7. **A draft, an undo or any safety net is destroyed only after the thing it protects has succeeded.**
8. **A control that has expired leaves the DOM.** Invisible and still focusable is a defect.
9. **A crash is a failure.** No runner may classify a check that threw as `ok`.
10. **Anything unauthenticated that reaches a log escapes what it writes**, so nobody can forge a line.

## Append below when you add or move a limit
(one line: what · value · file · which lane · date)
