# Batch 3 — hardening, one paid push (plus two four-line rig fixes found by batch 2)

You are the implementer. **Every path in this brief is absolute. Work only in `/home/claude/w`.**
It is a git repository on branch `batch3-20260903`, tip `41bb704` (this is the batch-2 tip; the live site
is `b8e835c`, whose `repo/`, `netlify/`, `ops/` and `gates/` files are byte-identical to this tree —
the only difference is `MAP.md` and `docs/audit/`, which you must not touch). `npm install` is done;
`/home/claude/w/preview/Badger_Supports_Intranet_PREVIEW.html` is folded; `/home/claude/w/public/` is
built; Playwright's Chromium is at `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`. Node 22, Python 3.

Your first report line names the tree and its base commit (`git -C /home/claude/w rev-parse --short HEAD`).

Read `/home/claude/w/CLAUDE.md` first, then `/home/claude/w/out/batch2/REPORT.md` — batch 2's report is
the model for yours, and its "Found, not fixed" list is where items 15–18 below come from. The rules
that bite: **edit `repo/`, never a generated file**, then refold
(`python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html`) and rebuild
(`node ops/build_public.mjs`), and commit the regenerated tracked files (`repo/assets/js/copy-index.js`,
`img-manifest.js`, `repo/modules/resources.json`, `netlify/lib/builtin-*.mjs`) with the commit that changed
their source. **Every backend change lands in both halves** — `netlify/` AND the Mock inside
`repo/assets/js/app.js`, same shapes, same tiers — and `gates/parity.mjs` stays clean. **One copy of any
fact**: grep for a rule's message and predicate until the grep is exhausted. **Nothing shipped reads as
unfinished.** Member-facing wording: short, no helper text under a control, errors read
failed-action-then-recovery. **Never commit `MAP.md`, `preview/` or `public/`** (regenerate `MAP.md` locally
with `python3 tools/make_map.py` so the check passes).

**Method for every defect: reproduce first.** Write the failing assertion (a case in an existing `ops/`
suite, or a probe under `/home/claude/w/out/batch3/probes/`), run it against the unmodified tree, record the
output, fix, re-run, then break the fix deliberately and confirm the check reddens under the item's own
name. Record a non-reproduction as plainly as a reproduction, and change nothing for it. Where a server
change could differ in what it RETURNS rather than in its shape, drive it on `ops/dev.mjs` (the real function
against a throwaway database), not the Mock.

One commit per item, in this order; message = one plain sentence about what a member or a director now
gets, blank line, then the evidence (files, the check that proves it, the mutation that reddened it). Long
commands run under `setsid nohup … > log 2>&1 &` and are polled. No `pkill -f`. No pushes, no deploys, no
network installs outside `~/w`'s `npm` if a dev dependency is genuinely missing (it should not be). No time
estimates anywhere in what you write.

## The items

1. **Double submit creates duplicates (DATA-006).** The 28 Aug audit reproduced it: saving a NEW event twice
   (no `id`, no `baseRev`) created two; `postShoutout`, `adminPostAnnouncement` and `adminAddRequirement` have
   the same create shape. Add one shared idempotency mechanism: the client mints a request key per create
   (a random id generated when the form opens, sent as `body.requestKey`), the server remembers the key for
   a short window (a `kv` row that the existing housekeeping can trim, or a small table if a migration is
   the honest shape — say which and why) and returns the FIRST result again for a repeat, both halves;
   plus disable-on-submit on the four forms. No action's response shape changes. Prove: a suite case posting
   the same create twice with one key → one row and identical replies; two keys → two rows; the Mock driven
   in a browser the same way. Read `netlify/lib/merge.mjs` and the `baseRev` guard first so an EDIT path is
   untouched.

2. **A sign-in flood is expensive and a known address can be locked on the attacker's schedule (SEC-002).**
   `netlify/lib/ratelimit.mjs` exempts `login` (`ALWAYS`); `netlify/lib/auth.mjs` `logSignin()` runs an INSERT
   and three housekeeping DELETEs on EVERY attempt, refused ones included. Do three things: (a) put an
   anonymous per-network per-minute ceiling on `login` ahead of the lockout using the limiter's existing
   `anonPerMinute` shape — high enough for a shared campus network (the existing fifty-per-network lockout
   figure is the precedent; state the number you choose and why); (b) move the three DELETEs off the
   failure path (run them on a successful sign-in, or one attempt in N — say which); (c) leave the
   per-address five-in-fifteen lock as it is. Measure statements per failed attempt before and after with
   `BSI_COUNT_SQL=1` (`x-sql-count`, see `netlify/lib/db.mjs`) and put both numbers in the commit. Prove on
   `ops/dev.mjs`: the ceiling refuses with a named message; a real person's five wrong tries still lock the
   address; a correct sign-in still works from a locked network? — no: decide and state whether the network
   ceiling also refuses a correct password, and why.

3. **No request-body ceiling (SEC-003).** `netlify/functions/api.mjs` parses `await req.text()` with no
   `content-length` check. Refuse over a stated ceiling (1 MB — the largest legitimate body is a roster CSV or
   a 260 KB image) BEFORE reading the body, with a failed-action-then-recovery message, and write the
   platform's own 6 MB cap beside it in a comment. Prove: a 2 MB body is refused without being parsed; a
   300 KB image save still works.

4. **Cross-site requests (SEC-CSRF).** `/api` accepts `text/plain` with no `Origin` or `Sec-Fetch-Site`
   check. Refuse a state-changing action when `Sec-Fetch-Site` is present and reads `cross-site`, or when
   `Origin` is present and is not this site's origin; when neither header is present (the rig, `ops/dev.mjs`,
   a script) allow — browsers always send `Sec-Fetch-Site`, so this closes the browser vector without breaking
   the tests. Read-only actions are left alone. Prove: suite cases for cross-site refused, same-origin
   allowed, absent allowed; `ops/dev.mjs` suites all still green.

5. **Exports leave no trace (AUD-001).** Read-only actions write no edit-log row by design; the six exports
   (`adminRosterExport`, `adminEditsCsv`, `adminEventsCsv`, `adminNoticeCsv`, `adminTrainingCsv`,
   `adminSigninsIps`) are acts, not looks. Let a handler opt in with the router's existing `_log` mechanism
   (`_log.export: true`) recording actor, action, row count and any filter — **never the payload**. Prove:
   each export writes exactly one row with a count and no payload; `ops/p5_editlog.mjs` ("reads leave no
   trace") still passes for every other read — adjust its expectation ONLY for the six exports and say so.

6. **Every member receives every member's hours and PSG slot on every page load (PRIV-001).** `directory`
   (`netlify/actions/content.mjs` ~`:1299-1304`) ships `minHours`, `maxHours`, PSG slot and facilitator flag
   for everyone, and `boot` composes it unconditionally. For a caller below `admin`: keep the caller's OWN
   row complete, and strip hours, PSG slot and facilitator from OTHER people's rows; directors and supers get
   the full shape. Both halves. Then open the People page and the Wellness PSG card as a member and as a
   director and confirm both still render what they need (the PSG card needs the member's own slot, not
   everyone's). Prove: a suite case on `ops/dev.mjs` for each tier; a render probe for the two screens.

7. **A merged account is held at the notice while the pane says they agreed (DATA-003).**
   `netlify/lib/notice.mjs` resolves aliases in `acceptanceIndex()` but not in `latestAcceptance()`, and
   `netlify/lib/auth.mjs`'s session subquery joins on username alone. Resolve aliases in ONE place used by
   both, or copy the newest acceptance forward as a new row under the kept name at merge time (the table is
   append-only, so a new row is the only shape) — say which and why. Prove: merge a person who accepted under
   the absorbed address; the kept account passes the notice gate; the pane and the gate agree.

8. **Merge leftovers (DATA-004).** `adminMergePeople` leaves `photo:<absorbed>` and any `rem:` remember
   tokens naming the absorbed address in `kv`. Inside the merge: move the photo to the kept account if it has
   none (else delete), and sweep the `rem:` rows. Prove: a suite case reading `kv` after a merge.

9. **The academic year flips at server midnight, not Chicago midnight (DATA-008).** `netlify/lib/store.mjs`
   `acadYear()` and the router read the server's `getMonth()`; events already use `America/Chicago`
   (`netlify/lib/evtime.mjs`). Compute the year from `America/Chicago` in both halves (the client has the
   same `month >= 7` rule — grep for it). Prove: boundary cases with an injected clock either side of
   1 July 00:00 Chicago; the 1 July simulation the framework requires (`docs/` says how) still passes.

10. **Quiz text is stored as HTML and printed as letters (R-12).** `netlify/actions/content.mjs` `~:1772`
    stores a question through the HTML sanitiser; `repo/assets/js/app.js` `~:25418` escapes it on output. The
    copy rules forbid markup in quiz text, so make it plain in both halves: store with `plainOnly()` (the
    helper SEC1 added), keep the escape on output, and add the render-diff assertion that a stored `<strong>`
    never reaches the page as either markup or letters. Live `quizov` is empty (31 Aug read), so nothing to
    migrate — verify that assumption is still safe by reading how a stored value would be handled.

11. **`edfb()` has both of `edf()`'s holes (R-13).** The block twin strips whole tags only and never cleans
    injected values; eleven call sites, two inject `<b>` on purpose. Give it `plainOnly` on the override
    branch and on injected values, with a declared `markup` opt-out at the two intentional sites, enforced by
    `ops/p17_storedtext.mjs` the way `edt()`'s sinks are. Prove: p17 grows and stays green; the mutation
    (drop the cleaning) reddens under the item's name.

12. **The Links tiles paint a stored address with no allow-list at the sink (R-14).** `app.js` `~:19537`
    and siblings write `href="' + esc(url) + '"` straight from the registry; `safeCardHref` already exists in
    the file. Route every stored `href` on the Links page through the one safe-href function. Prove: a probe
    with a registry entry pointed at `javascript:alert(1)` renders plain text, not a live link; `https://`
    and `mailto:` still render as links.

13. **Two admin signposts and a card are hidden by a database row a rebuild would lose (DBGIT-1).**
    `kv.overrides.blocks.hidden` holds `pane:areapages`, `pane:trainingcontent`, `doc:handbook`; `QUEUE.md`
    DBGIT-1 rules the two panes and the card deleted in code. Delete them in both halves, keep whatever
    redirect each signpost performed so no existing link 404s (`#/admin/areapages` and
    `#/admin/trainingcontent` must land somewhere sensible), update `gates/routes.json` and every `ROUTES`
    list, and mark DBGIT-1 in `QUEUE.md` the way `QUEUE.md` DBGIT-2 was marked (read that entry; the
    queue-integrity check must accept the edit). Prove: `gates/render.mjs` and `gates/route_manifest.mjs`
    clean; the two old addresses redirect.

14. **The report-only content policy reports to nobody (R-11).** `netlify.toml:120` has no `report-to`. The
    architecture allows ONE function, so do not add a second: teach `netlify/functions/api.mjs`'s `dispatch`
    to accept a `POST /api` whose content-type is `application/csp-report` or `application/reports+json`
    (no session), log ONE compact line per report (`console.error` with the request id: violated directive,
    blocked URI, document URI — capped at 2 KB, nothing else), answer 204, and count it against the anonymous
    limiter; then add `report-uri /api` to the header and a sentence beside the header saying where reports
    land and that `ops/audit.mjs`'s CSP walk is the other reader. Prove: a suite case posting a report gets
    204 and one log line; a report over 2 KB is truncated, not stored; ordinary actions unaffected.

15. **The accessibility gate measures through the walkthrough overlay** (batch 2 found it). `gates/ux3.mjs`
    `session()` never dismisses `#spot-ov`; `gates/render.mjs` does, in four lines. Add the same four lines
    to `ux3`'s `session()`. Prove: `node ops/audit.mjs --id=ux3` before and after — the six 2.4.11 lines are
    gone and the rest of its numbers are recorded in the commit (they may move; say how).

16. **`ops/p2_smoke.mjs` runs at the limiter's ceiling** (batch 2 found it: ~230 calls against 240/min).
    Either split it into two runs or give the local rig a higher ceiling through an environment variable
    that production never sets — say which and why. Prove: `npm run check` twice in a row, both green.

17. **The shoutout `who` field has three caps** (server 120, Mock 80, textarea 80). One cap, 80, both
    halves, refuse over it with the same sentence shape item 5 of batch 2 used for `text`. Prove: suite +
    Mock probe.

18. **Two compliance step ribbons draw white on a pale band** (batch 2 measured `.step-ribbon` at 1.79:1
    on `rgb(225,191,75)` and 2.79:1 on `rgb(169,154,111)`). Colour is ownership on this site, so keep the
    hue and switch the ribbon's TEXT to the ink token whenever the band is light — derive it from the hue
    (a per-hue text token, or a rule that measures), never by hand-picking two ribbons. Prove: a probe that
    measures every ribbon on `#/module/compliance` and every other `.step-ribbon` in the tree at 1280 and
    390 — all ≥ 4.5:1 — and reports the numbers.

## When you finish

- `node ops/check.mjs` ends `everything passed` (after a local `python3 tools/make_map.py`, uncommitted).
- Refold + rebuild after the last edit; `git status` shows only `MAP.md` modified.
- `git format-patch 41bb704..HEAD -o /home/claude/w/out/batch3/patches` — one patch per item.
- Write `/home/claude/w/out/batch3/REPORT.md` in the shape of batch 2's: the tree and base commit first; one
  row per item (reproduced / fixed / proof / mutation / both halves); an **`unverified`** list that is not
  empty if anything spanning the Mock and the server was not driven on `ops/dev.mjs`; "Decisions I made for
  you, and how to reverse each"; "Found, not fixed".
- Your final message to me is short: `git log --oneline 41bb704..HEAD`, the last three lines of the final
  `ops/check.mjs` run, the number of patch files, and the report path. Everything else goes in the report.
