# Batch 2 — fifteen small member-facing fixes, one paid push

You are the implementer. The package is extracted at `~/w` (baseline commit `8d59ef2` = tracked files at
`ff4d8ae` on `origin/main`, minus `docs/audit`, `docs/history`, `docs/sources`). `npm install` is done, the
preview is folded, `node ops/build_public.mjs` has run, and `node ops/check.mjs` is green except for the
MAP.md staleness line, which is an artefact of the partial archive — regenerate `MAP.md` locally with
`python3 tools/make_map.py` so the check passes, but **never commit `MAP.md`, `preview/` or `public/`**.
Work on branch `batch2-20260903`, one commit per item, in the order below.

Read `~/w/CLAUDE.md` first (the eight rules). The ones that bite here: **edit `repo/`, never a generated
file** (then refold: `python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html`,
and rebuild: `node ops/build_public.mjs` — the regenerated `repo/assets/js/copy-index.js`, `img-manifest.js`,
`repo/modules/resources.json` and `netlify/lib/builtin-*.mjs` are committed and belong in the commit that
changed their source); **every backend change lands in both halves** — `netlify/actions/*.mjs` / `netlify/functions/api.mjs`
AND the Mock inside `repo/assets/js/app.js` — and `gates/parity.mjs` must stay clean; **one copy of any fact**
(grep for the message and the predicate until the grep is exhausted); **nothing shipped reads as unfinished**.
Member-facing wording follows the strings already on the page: short, no helper text under a control, errors
read failed-action-then-recovery ("Unable to load events. Try again.").

**Method for every item that is a defect: reproduce first.** Write the failing assertion (a suite case under
`ops/`, or a small probe under `out/batch2/`), run it against the unmodified tree, record the output, then fix,
then re-run, then break the fix deliberately and confirm the check reddens under the item's own name. Where an
item is a change rather than a defect (the changelog entries, the token alias), say so and prove it by rendering.

Commit messages are one plain sentence about what a member or a director now gets, in the style of
`git log` on this repo (e.g. "A resource name a director types can no longer run as code on a member's screen"),
followed by a blank line and the evidence: files, the check that proves it, the mutation that reddened it.

## The items

1. **Skip link (R-15).** `repo/assets/css/intranet.css:129-130` already styles `.skip-link`; no element uses it.
   Add `<a class="skip-link" href="#view">…</a>` as the first child of `<body>` in `repo/index.html`, keyed the
   way the other chrome strings in `index.html` are keyed (look at `data-edit="chrome:…"` on the tour's Close
   button and follow that convention so the copy gates stay clean); make sure `#view` can take focus
   (`tabindex="-1"` if it does not already) so the jump moves focus, not just scroll. Text: "Skip to content".
   Prove: a Playwright probe that presses Tab once on `#/home` signed in and asserts the focused element is the
   skip link and that Enter moves focus into `#view`. Run `gates/coverage.mjs` and `gates/placeholders.mjs`
   before and after — the P1 counts must not rise.

2. **Events error state (ERR-001).** `repo/assets/js/pages/events.js:113` and `:132` set `S.error = true` and
   call `render()`; nothing reads `S.error`, so a failed fetch paints "No Events Here Yet". Add the branch: when
   `S.error`, render the shared error state from `repo/assets/js/ui/components.js` (find the component the
   other rebuilt screens use for "could not load"; if none exists, use the same markup the Home "Coming Up"
   degrade path uses) with one button that calls `reload()`. Prove: a probe that makes `api("events")` reject
   and asserts the page shows the error text and the retry button, and that a successful retry paints the list.

3. **Global error handler + request id (ERR-002).** No `window.onerror`/`unhandledrejection` handler exists
   anywhere in `repo/assets/js`. Add one, registered in `app.js`'s boot path: on an uncaught error or rejection,
   if `#view` is empty or half-painted, paint the shared error state with "Something went wrong. Reload the
   page." and a Reload button; never loop (guard against an error thrown while painting the error). Server
   side: in `netlify/functions/api.mjs`, mint a short request id per request, send it back as the response
   header `x-request-id` (do this in the one response builder — `json()` — so no action's JSON **shape** changes
   and `gates/parity.mjs` is untouched), and prefix every `console.error` line in the router with it. Client:
   `api()` reads the header from each response and keeps the last one; the error state shows it as
   "Reference: <id>". The Mock returns no header — say so in the commit ("single-half by nature"). Prove: a
   suite case that calls one action and asserts the header is present and unique across two calls; a probe
   that throws inside a render and asserts the error state paints once.

4. **Weekly view: two dead controls and no address (IA-L3).** `pages/events.js:811` renders "Open Agendas" as
   `href: "#"` and `:813` renders an "Edit Meeting" button with no handler; `routeTable()` (`:~3570`) registers
   no `/weekly` path so `#/events/weekly` paints the list. Do three things: (a) give the weekly view the route
   `#/events/weekly` and make the existing chip navigate to it; (b) **remove** "Edit Meeting" (there is no
   editor behind it — WM-1 in `QUEUE.md` is unbuilt); (c) "Open Agendas": if `repo/modules/link-registry.json`
   or `links.json` holds an agendas link (grep `agenda`), wire the button to it via the registry id the way other
   registry links are resolved; if there is none, remove the button too and say so. Update every gate's
   `ROUTES` list and `gates/routes.json` for the new route (`integrity.mjs` 7c enforces this). Prove: the walk
   paints the weekly view at `#/events/weekly`; no `href="#"` remains in `pages/events.js`.

5. **Shoutout cap (UX-CAP-1).** `netlify/actions/content.mjs:2033` `plain(body.text, 200)` vs `app.js:18176`
   `maxlength="400"`. Make both 400 (the box already promises 400 to members), in the server, the Mock and the
   textarea; if the server still trims, the reply must say what it dropped (the repo's own rule). Prove: a suite
   case posting 350 characters and reading them back intact.

6. **Skills Guide has no h1 (A11Y-002).** `renderSkills` in `app.js` (around `:18135`) emits `<h1>` only in the
   "Unable to Load Module" branch. Emit the module title as the page's single `h1` before the mounted content,
   through `pageHead()` like the other pages. Prove: a probe counting exactly one `h1` on `#/module/skills-guide`.

7. **Weekly-meeting time contrast (A11Y-001).** The 28 Aug walk measured 14 px `--muted` (`rgb(92,87,85)`) on the
   SPILL tint (`rgb(152,186,213)`) at 3.5:1 on the weekly-meeting time lines ("to 7 PM"). Find the rule that
   paints those lines on a tinted card and use the ink token there (or a darker muted); check every other
   muted-on-tint pairing on coloured cards in the same sweep. Prove: compute the contrast in a probe with
   `getComputedStyle` on the rendered weekly card at 1280 and 390 — both ≥ 4.5:1 — and record the number.

8. **Focus obscured by the sticky header (A11Y-005) — verify before touching.** Run `node ops/audit.mjs --id=ux3`
   once (it is a browser gate; give it time). If it still reports 2.4.11 for the wordmark and the "Home" crumb,
   extend the `scroll-margin-top` rule at `intranet.css:2172` to the header's focusable children and re-run; if
   it does not reproduce, record "not reproduced" and change nothing.

9. **Dead name in the limiter's allow-list (MAINT-001).** `netlify/lib/ratelimit.mjs:54` names `"logout"`; the
   action is `forget`. Remove it, and add a boot-time assertion beside `assertGrants` in `api.mjs` that every
   `ALWAYS` name is a registered action, so the next dead name refuses to boot. Prove: mutation — put a fake name
   back and the function refuses to boot with a message naming it.

10. **`sheetUrl` is dead (MAINT-002).** `content.mjs:2372` reads a store nothing writes; `app.js:7868` mirrors it;
    `sheet_url` is in `SITE_STORES`. Remove the action, the Mock handler (mind the positional-permission comment
    at `app.js:7876-7877` — the comment about it must go too), the store key, and the client caller. Prove:
    `gates/parity.mjs` clean; grep for `sheetUrl` and `sheet_url` returns nothing outside the changelog; the
    site-snapshot suite ("the events file, the training file, and rolling the site back") still passes.

11. **Payroll address is a literal (MAINT-L32).** `repo/modules/help.json:14` and `jobaids.json` carry
    `https://payroll.badgersupports.org` as a literal; `gates/drift.mjs` reports it every run (17 P1 today). Give
    those buttons a `ref` into the link registry the way `links.json` items reference one, teach the help/job-aid
    renderer to resolve `ref` (it may already), and confirm `drift` drops below 17 P1 with those rows gone.
    Do not touch any other drift finding.

12. **Two hairline tokens (DS-002).** `repo/assets/css/tokens.css:50` `--line:#E8E0D4` (with the comment "One
    border colour on this site") and `:511` `--hairline:#E6DDD0`. Make `--hairline` an alias: `var(--line)`.
    Count the readers of each before and after (`grep -c "var(--hairline)"`, `grep -c "var(--line)"`) and put the
    counts in the commit. Prove by rendering: the 68-screen render gate stays clean.

13. **The bootstrap script and its fixture (SEC-005).** `ops/make_admin.mjs` creates a permanent super admin on the
    live site and writes the generated password into `ops/fixtures/demo-account.json`. First grep who else reads
    that fixture (`gates/portready.mjs`, `ops/dev.mjs`, suites). If nothing else needs the file, delete both the
    script and the fixture; if the fixture is read elsewhere, keep the fixture, delete the script, and make sure
    the fixture holds no real password. A file-removal commit needs two proofs: `public/` byte-identical before
    and after (`node ops/build_public.mjs && find public -type f | sort | xargs shasum -a 256 | shasum -a 256`),
    and every relative import in the tree still resolves (walk every `.mjs`/`.js` under `ops gates netlify
    repo/assets/js`, resolve each relative import against disk). Put both results in the commit.

14. **The privacy notice's Google-fonts sentence (PRIV-003).** `repo/modules/legal.json:32` says "the current
    Website requests web fonts from Google"; fonts are self-hosted (`repo/assets/css/fonts.css`). Strike the
    Google clause so the sentence stays true ("… may request country, region, and city information from an
    IP-geolocation provider during sign-in."). Do NOT change the document's version field unless the notice suite
    ("the privacy notice: what may be stored, what is served") requires it — read that suite first and say what
    it requires. Re-adoption on the live site is Nicholas's press, not this batch's.

15. **Changelog entries (R-09) + changelog out of member search (PRIV-002, his ruling 3 Sep).**
    `repo/modules/changelog.json`: newest release is `v1.0.0 · 20 August 2026 · Go-live`. Add, in the file's own
    shape (`v, date, title, tone, members, admins, open`) and in its own voice (read the existing entries), and
    keep the check "the changelog against the code that renders it" green — read `ops/` for that check first and
    honour whatever version constant it compares:
    - `v1.0.1 · 30 August 2026` — Wave 0 + 0.1 (`aeccb91`): for members: a reset code stops working after
      twelve hours; sign-in from a remembered device obeys the same country rule as the form; a downloaded
      spreadsheet opens as words; the SPILL Response Coordinator's desk opens. For directors: a director can no
      longer reset another director's password, set one through a roster upload, or change page wording
      (super admins only); a colour or size set on a page is saved as one; a roster you download and upload
      keeps handles as typed; a training called "Prototype" behaves like any other; a directorate card can
      only link where the site would. Fixed: every member's training could be blanked by one request; a
      script address stored on a card; the site now reports (not enforces) a content policy.
    - `v1.0.2 · 31 August 2026` — SEC1 (`60f30c6`): a resource name a director types can no longer run as code
      on a member's screen.
    - `v1.0.3 · 31 August 2026` — the cleanup (`4583ad7`): six strings that printed raw tags now read as words;
      the Links introduction is a real link; a quiz wording; the sign-out card reads "Sign Out. Your progress
      is saved."; a plain e-mail address may be a Links entry; the reset-window check.
    - `v1.0.4 · <today's date>` — this batch, written last, listing what items 1–14 give members and directors.
    Then, per his ruling: the changelog page stays admin-only (keep the `renderChangelog` redirect) and
    `buildSearchIndex` (`app.js` ~`:12159`) must not index `changelog.json` — or the hidden `design-system`
    module — for a non-admin. Prove: a probe signed in as a member searches for a word that appears only in a
    changelog entry and gets no result; the same search as a super admin finds it.

## When you finish

- `node ops/check.mjs` ends with `everything passed` (after a local `python3 tools/make_map.py`, uncommitted).
- Refold + rebuild after the last edit; `git status` shows nothing generated left uncommitted except `MAP.md`,
  `preview/`, `public/`.
- `git format-patch 8d59ef2..HEAD -o out/batch2/patches` — one patch per item.
- Write `out/batch2/REPORT.md`: one row per item — reproduced (how, output), fixed (files), proof (check name and
  count), mutation (what reddened, under what name), both halves (or "single-half by nature: why"), and an
  **`unverified`** list that is not empty if anything spans the Mock and the server and was not driven on
  `ops/dev.mjs`. Add a "Decisions I made for you, and how to reverse each" section for every choice the brief
  left open, and a "Found, not fixed" section for anything you met outside the fifteen.
- Do not push, deploy, install anything outside `~/w`, or touch anything outside `~/w`.
