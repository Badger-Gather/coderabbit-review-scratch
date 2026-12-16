# STAFF GOALS — port plan, 2 October 2026

Goals for every staff member, shown with Training, with a director view of everyone's progress and
a bulk add. **It ships HIDDEN.** Members see nothing until a super admin flips **Goals for Members**
to Shown on the Goals Progress screen. This plan is written to be carried out start to finish by one
Claude Code session on Nicholas's Mac, ending with the push to `main`.

**The approved design is `GOALS-PREVIEW-20261002.html` at the package root** — the real folded site
with a preview layer appended before `</body>`. The layer's source is
`_xfer/goals-preview-20261002/layer.html` (gitignored). **Open the preview before writing any screen.
It is the specification. Where this document and the preview disagree on how something looks, the
preview wins; on what is stored or who may do what, this document wins.**

Run-once facts for whoever carries this out:

- Read `CLAUDE.md` first. Its eight rules govern everything below. Rule 2 (both halves), rule 3 (one
  copy of any fact) and rule 7 (a promise is verified against code) are the ones this port can break.
- Read `docs/PORT-SAFETY-PROMPT.md` and do its steps 2 and 4 **before Phase 1**. This port runs on the
  laptop itself, so there is no write-back, but another session may still be committing in this
  folder. The snapshot is what proves you did not overwrite it.
- Load the skills `badger-intranet-design`, `badger-intranet-framework` and `bss-intranet-copy` if
  they are available to you.

---

## 1 · Grounding — measured from the source on 2 October 2026, at `a75144b`

| Question | Answer |
|---|---|
| Where it is stored | **Two new tables**, migration `netlify/database/migrations/016_goals/migration.sql`, rollback `netlify/database/rollbacks/016_goals.sql`. Not `people.profile`: goals are written by many directors and by the owner, often at once, and a whole-object jsonb write loses the other person's edit (the C5 lesson). Rows lose nothing |
| The visibility switch | **kv row `goals_settings`** = `{ visible: false, shown: 5 }`. Absent row = hidden, 5 shown. Same floor/override pattern as `module_visibility` (`netlify/actions/content.mjs` ~4560, `adminSetModuleVisibility`) |
| How the client learns the switch | **Rides in `boot`** next to `module_visibility` (`netlify/functions/api.mjs` ~655) and is merged before first paint, exactly like `applyModuleVisibility` (`repo/assets/js/app.js` ~14083). A hidden feature must never flash on and then vanish |
| New action module | `netlify/actions/goals.mjs`, exporting `goalRoutes`, spread into the action table in `api.mjs` beside `...usageRoutes` (~931). Use `netlify/actions/usage.mjs` as the template: it is the newest table-backed module and its header shows the expected standard |
| Tiers | `myGoals` user · `saveGoalUpdate` user (own goal) **or** admin (anyone's) · `adminGoalsProgress` admin · `adminAddGoals` admin · `adminEditGoal` admin · `adminSetGoalsSettings` **super**. Super for the switch follows his 3 Sept ruling on Training Pages: the control that decides what every member sees is super only |
| Mock | Every action above lands in the Mock inside `repo/assets/js/app.js` **in the same edit**, same shapes, same refusal sentences. The `module_visibility` Mock case (~11129–11154) is the pattern |
| Restore points | `goals_settings` joins `SITE_STORES` + `SITE_LABELS` in **both** `netlify/actions/content.mjs` (~5166, ~5215) and `repo/assets/js/app.js` (~9485, ~9495), label `"Goals settings"`. The goal tables are member records, not site content: they are NOT in restore points, the same as training progress |
| Edit log | Every admin write returns `_log` with `target`, `summary`, `prev`, `next`, as `adminSetModuleVisibility` does |
| Privacy Notice | **Must change in the same edit (rule 7).** Section 2 B, *Organizational, role, volunteer, and employment information*, in `repo/modules/legal.json`. Add one bullet after the training bullet: **"goals set for you, their deadlines and progress, and the updates you or a director add to them;"**. Goals are stored the moment a director adds one, hidden or not, so the notice changes now and not at unveiling |

---

## 2 · What to build

### 2.1 Database — `016_goals`

```sql
CREATE TABLE IF NOT EXISTS goals (
  id         TEXT PRIMARY KEY,                       -- randomId() from netlify/lib/store.mjs
  username   TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  info       TEXT NOT NULL DEFAULT '',               -- shown under "Information"
  dir        TEXT NOT NULL DEFAULT '',               -- colour family; '' = the person's own directorate
  due        DATE NOT NULL,
  started    DATE NOT NULL DEFAULT CURRENT_DATE,
  set_by     TEXT NOT NULL DEFAULT '',               -- display name of the director who added it
  pct        INTEGER NOT NULL DEFAULT 0 CHECK (pct BETWEEN 0 AND 100),
  state      TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active','complete','notcomplete')),
  closed_at  TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS goals_user ON goals(username, state, due);

CREATE TABLE IF NOT EXISTS goal_updates (
  id        BIGSERIAL PRIMARY KEY,
  goal_id   TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  author    TEXT NOT NULL,                           -- username of who wrote it
  from_pct  INTEGER NOT NULL,
  to_pct    INTEGER NOT NULL,
  body      TEXT NOT NULL DEFAULT '',
  at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS goal_updates_goal ON goal_updates(goal_id, at DESC);
```

Write the header comment the way `014_usage` does: what it stores, who reads it, and why there is a
cascade. The rollback drops both tables. Migrations are applied automatically on deploy, and
the local rig (`ops/dev.mjs --seed`, PGlite) applies the same files, so the local proof in Phase 4
exercises the real schema.

**Deadline rule — his ruling:** a goal leaves the current list when it is completed **or** when its
deadline passes. Do it **on read**, not on a timer: `myGoals`, `adminGoalsProgress` and the person
read first run one `UPDATE goals SET state='notcomplete', closed_at=NOW() WHERE state='active' AND
due < CURRENT_DATE`. Then every screen reads one truth. The Mock does the same against its store.

### 2.2 Actions — `netlify/actions/goals.mjs`, both halves

Sentences are written exactly as below, because the preview uses them and the copy gate reads them.
Each refusal is "failed action, then the recovery step".

| Action | Tier | Takes | Returns / does | Refuses with |
|---|---|---|---|---|
| `myGoals` | user | — | `{ goals: { cur:[…], past:[…] }, settings }` for `session.u`; each goal carries its `updates` newest first; `cur` sorted by `due` | — |
| `saveGoalUpdate` | user / admin | `goalId, body, pct, complete` | Appends a `goal_updates` row, sets `pct`; `complete:true` sets `state='complete'`, `pct=100`, `closed_at`. **The owner may update and complete their own goal; an admin may update anyone's** (his rulings 2 Oct). Anyone else is refused | "Unable to Save. Write an update or move the progress bar." · "Unable to Save. This goal has ended." · the standard not-allowed sentence the other actions use |
| `adminGoalsProgress` | admin | — | Every active person with: goal count, average pct, count due within 7 days, last update date, and their current goals; plus the four totals on the screen (current goals, people with goals, due in 7 days, Not Complete in the last term) | — |
| `adminGoalsFor` | admin | `username` | That person's `cur` and `past` for the person page | — |
| `adminAddGoals` | admin | `rows:[{username,title,info,due,dir}]` | One INSERT per row, all in one transaction; `_log` summary "Added N goals for M people" | "Unable to Add. Choose at least one person." · "Unable to Add. Goal {n} needs a name." · "Unable to Add. Goal {n} needs a deadline." · "Unable to Add. Goal {n}'s deadline has already passed." · per pasted row: "No account matches {who}." / "Deadline must be a date like 2026-12-04." |
| `adminEditGoal` | admin | `goalId` + any of `title, info, due, dir` | Updates the row; `_log` with prev/next | as above |
| `adminSetGoalsSettings` | **super** | `visible?: boolean, shown?: 3|4|5` | Writes kv `goals_settings`; `_log` "Goals for members: hidden → shown" | "Unable to Save. Goals are either shown or hidden." · "Unable to Save. Choose 3, 4 or 5." |

`boot` gains `goals_settings: (await kvGet("goals_settings", {})) || {}` beside `module_visibility`,
with the same comment explaining why it is safe at tier `user`: it says what the reader is offered
and carries no roster.

**Hidden means hidden on the server too.** While `visible` is false, `myGoals` returns
`{ goals: { cur: [], past: [] }, settings }` to a non-admin caller. Directors still read and write
everything, so they can load goals before unveiling. **Never** rely on the client alone to hide a
feature.

### 2.3 Client — `repo/assets/js/app.js` and the stylesheets

All new words go through the copy layer (`ed`, `edt`, `edb`, `edfb`) on **literal** keys under
`app:goals:` — `fold_preview.py`'s scanner only indexes literal arguments. Title Case on buttons and
headings. No helper text (Rule 0). Errors are the sentences in 2.2.

**Gate every member-facing piece on `GOALS.visible`** (from boot). When it is false, the Training
page, the top navigation and Home are byte-for-byte what they are today. Prove that in Phase 4.

1. **Training page — `renderTrainingHub()` (~31312) and `paintMyTraining()` (~31185).**
   - A **Goals band** below the Training card. It is a second `page-head is-band` with an `h2`
     "Goals" styled like the page `h1`, and `card#goal-box` under it holding:
     - a ring hero reusing `.tr-hero` / `.tr-ring` / `.tr-say` / `.tr-caveat`. The ring is red, fills
       to the average progress, centre reads the active count over "active". Caveat "Next up." over
       the soonest goal's title and its due line.
     - the goal rows (title button + status pill, progress bar in the goal's directorate colour, due
       line amber within 7 days, latest update on one line, **Add Update** secondary button).
     - **Show {n} More / Show Fewer** when more than `shown` are current.
     - **Past Goals ({n})**, a toggle at the bottom under a dotted rule. Past rows say **Complete** or
       **Not Complete**.
   - **Both bands collapse** with the round chevron button in their `page-head-actions`.
   - **When every counted training item is done** (`doneN === counted.length` in `paintMyTraining`):
     Goals moves above Training and its heading becomes the page `h1`. Training's becomes an `h2`,
     folds shut, and shows a "4 of 4 Complete" meta pill (the real counts). His ruling: **finished
     training sits below Goals, folded.**
   - **When new training is assigned again**, everything reverts: Training on top and open. His
     ruling: **new training jumps back on top.** This must fall out of the same predicate, not a
     second flag.
2. **Top navigation** — the entry `{ key: "training", href: "#/module/training", … }` (grep
   `key: "training"` in `repo/assets/js/config.js` and `repo/assets/js/ui/shell.js`). When goals are
   visible **and** training is all done: label "Goals", star icon, no count badge. Otherwise
   untouched. Same address either way.
3. **The goal pop-up** — use the site's ONE dialog frame, `appDialog()` (~16424). Never a second
   `<dialog>` implementation. One column, sections divided by a single 1px rule, small-caps section
   heads:
   - progress: big percentage beside the bar, then "Due {weekday, Month day} · {n} days left" and
     the status pill on one line.
   - **Information**: the `info` text, then "Set by {name} · Started {date}".
   - **Updates**: newest first, a coloured dot each, "{date} · {who} · {from}% → {to}%" then the
     text.
   - The footer shows **Close** and **Add Update**. Add Update reveals an **Add an Update** section:
     a textarea **with no placeholder**, a Progress slider in 5s with the number beside it, and
     **Mark as Complete**. Then the footer becomes **Cancel** and **Save Update**.
   - A past goal has no update section and only **Close**. Nothing may insert above the footer on
     blur (design skill, Editing).
4. **Home — the Resources card `#home-resources` (~17977).** When goals are visible, a
   **Your Goals** card takes its place in `.home-mid`: the three soonest goals (title button, bar,
   due line) and **View All Goals** → `#/module/training`. His ruling: the Urgent Support crisis
   lines leave Home and stay on the Resources page. When goals are hidden, the Resources card is
   unchanged. When training is all done and goals are visible, `#home-strip` hides.
5. **A person's page — `renderPerson()`, after the Training fold (~22099).** A **Goals**
   `details.card.fold` with the directors-only shield. It holds the same rows (directors can add
   updates, his ruling), Past Goals, and **Add Goals** → `#/admin/goals` with that person
   pre-ticked. While goals are hidden it carries a **Hidden from Members** pill in the summary.
   Directors only, exactly like the Training fold.
6. **Admin — two new `ADMIN_PANES` entries in group `training`** (~31915, beside `trainingpages`
   ~31992), dispatched next to `if (p.id === "trainingpages")` (~32682):
   - **`goalprogress`** — title "Goals Progress", nav label **"Goal Progress"**, icon `i-chart`.
     - A settings card on top:
       - **Goals for Members** — Hidden / Shown, a two-button segmented control. **Rendered for
         super admins only**; a director sees the state as a pill.
       - **Goals Shown at a Time** — 3 / 4 / 5.
     - Four totals.
     - Search, a directorate select and a sort select (Nearest deadline / Lowest progress / Name).
     - People grouped by directorate. Each row shows initials, name, role and goal count, an
       average bar, a due-soon flag and "Updated {date}". Clicking a row opens that person's goals;
       each goal opens the pop-up, and the row links to the person's page.
     - **Add Goals** button top right.
   - **`goals`** — title "Add Goals", nav label **"Add Goals"**, icon `i-plus`, `wizard: true`.
     - Pick People / Paste from a Sheet.
     - Who: one chip per directorate selects all of it, a search box, a checkbox grid and a
       selected count.
     - Goals: blocks of Goal / Information / Deadline / Colour, plus Add Another Goal.
     - A warning when someone will exceed `shown`.
     - A sticky bar with ✨, the ready count, Cancel and **Add {n} Goals**.
     - The paste mode previews each row as Ready or names its problem.
     - The ✨ wizard asks one question per step, in this order: Who are these goals for? · What is
       the goal? · What should they know about it? · When is it due? · Ready to add?
   - **RULE 5:** both nav labels must be unique across `ADMIN_PANES`. `gates/rules.mjs` checks this.
     Run it.
7. **CSS** — put the goal rules at the foot of `repo/assets/css/intranet.css`, scoped under goal
   classes of four or more characters. Copy the values from the layer's `<style>` block, then
   delete anything the site's own components already provide.
   - Read the design skill's Stylesheets section first.
   - Never use `::before`/`::after` on `.card` — they are taken by the paper texture.
   - Every `transition` duration is a token (`gates/motion_tokens.mjs`).
   - No text under 14px.
   - The `.gp-head` grid needs its bar column at `minmax(170px,1fr)`, or the bar collapses to a
     sliver at 1280. That was measured in the preview.

### 2.4 Registries and documents, in the same edit

- `gates/routes.json`: add `#/admin/goalprogress` and `#/admin/goals` with notes in the existing
  style, so `gates/render.mjs` walks them.
- `repo/modules/legal.json`: the Section 2 B bullet from §1.
- `docs/WORK.md`: add one line — staff goals built and shipped hidden, unveiling is his.
  `README.md` and `tools/docs_budget.py` already declare this plan.
- Regenerate, never hand-edit: `python3 repo/scripts/fold_preview.py repo
  preview/Badger_Supports_Intranet_PREVIEW.html` (copy index), then `python3 tools/make_map.py
  --html` (new files).
- **No `changelog.json` entry.** Version History is member-visible and the feature is hidden; the
  entry is written on the day he unveils.

---

## 3 · Phases — stop at the first failure and report it; do not push past one

**Phase 0 — state.**
1. `git log --oneline -10`, `git status --porcelain`, then `node ops/commit_scope.mjs --snapshot`.
2. `git config core.hooksPath` must print `.githooks`.
3. Three files were written on 2 October for this plan and are **uncommitted on purpose**: this
   file, the README row that declares it, and its entry in `tools/docs_budget.py`. They go into the
   Phase 5 commit. Other modified files you find (on 2 October: `archive/INDEX.md` and
   `skill-observations/*`) belong to other work. Leave them out of the commit and name them in the
   report.
4. If `HEAD` is not `a75144b`, read what landed since and re-locate every `~line` above by its
   text. The line numbers are hints, not anchors.

**Phase 1 — backend, both halves.** Migration + rollback, `goals.mjs`, the `api.mjs` route spread and
`boot` field, `SITE_STORES`/`SITE_LABELS` in both files, and every Mock case. Then
`node --check` on every edited `.mjs` and on `app.js`.

**Phase 2 — client.** Items 1–7 of §2.3 in that order. Then refold the preview (§2.4).

**Phase 3 — documents and registries.** All of §2.4.

**Phase 4 — prove it.**
1. **Browser.** `npm run check` needs a browser. On this Mac, if any gate prints `NO-BROWSER`, run
   `npx playwright install chromium`. Then export `BSI_CHROMIUM` as the path to the installed
   Chromium binary (inside `~/Library/Caches/ms-playwright/`) and run again. Do not count a
   NO-BROWSER line as a pass.
2. `npm run check`. Its **last line must be exactly "everything passed — this is worth a deploy"**.
   A WARN headline is not a pass: read it and report it.
3. **Hidden proof.** Open the refolded preview signed in as the demo director, with goals hidden
   (the default). Confirm all three:
   - `#/module/training`, the nav and `#/home` render with **no** goal element.
   - A member account (`demo@wisc.edu`) gets an empty `myGoals`.
   - The Training page's DOM matches the pre-port fold exactly.

   Then flip to Shown as super and confirm all of these:
   - the Goals band, pop-up, Home card and nav rename;
   - the all-done swap and its revert;
   - Add Goals adds rows that appear in Goals Progress and on the member's page;
   - a member can complete their own goal and cannot update someone else's (server refusal, not a
     hidden button).

   Flip back to Hidden before finishing. Screenshots at 1280 and 390 go in `shots-goals-20261002/`,
   which is gitignored.
4. `node ops/commit_scope.mjs --before <every file you changed>`. Nothing OVERWRITTEN, nothing
   UNEXPECTED.

**Phase 5 — commit and publish.** This publishes to members and costs 15 credits.
1. Write the commit message to `COMMIT-MSG-20261002-goals.txt` at the root.
2. `git add` the named paths only. **Never `-A`**: `.claude/settings.local.json` is not ignored.
3. Check that `git diff --cached --name-only` equals your list.
4. `git commit -F COMMIT-MSG-20261002-goals.txt`, then `git push origin main`. The pre-commit hook
   must run; do not `--no-verify`.
5. After the push, **the migration must reach the live database.** Migrations in
   `netlify/database/migrations/` are applied automatically on each deploy, and a failed migration
   blocks the publish (`docs/RUNBOOK-backend.md`, "The database schema" and the deploy order).
   Tell him to confirm the deploy reached **Published** in Netlify → Deploys. You cannot see that
   from here, so report it as NOT PROVEN rather than as done.

---

## 4 · Report back exactly this

```
COMMIT:                  <sha> — pushed to main: yes/no
FILES CHANGED:           <list>
MIGRATION 016 LIVE:      <yes, how verified / no, why>
GOALS FOR MEMBERS:       Hidden (verified on the live boot reply / not verified, why)
check.mjs LAST LINE:     <verbatim>
HIDDEN PROOF:            <what was compared, result>
SHOWN PROOF:             <the five behaviours, pass/fail each>
OTHER SESSIONS' WORK:    <from git status at Phase 0, or "none">
NOT PROVEN:              <anything you could not run, and why>
```

**Unveiling is his, later:** Admin › Training › Goals Progress › Goals for Members › Shown, as a
super admin. Write the Version History entry that day.
