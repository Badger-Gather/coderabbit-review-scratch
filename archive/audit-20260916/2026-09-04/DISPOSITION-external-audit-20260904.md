# Disposition — external audit `_review_materials_codex_2026-09-04`

**Anchor revision:** `c9cab4b` — local `main`, `origin/main`, and live (Netlify deploy `6a9b4cea`,
published 22:58:15 UTC, 4 September 2026).
**The audit's anchor:** `304b270`, deploy `6a9af96d` — **one revision behind production.**
**Method:** handoff §7. Reproduce before agreeing; check every number for staleness; rank by what a
person pays; test the premise of every recommendation including my own.

## How this was verified

Two pristine trees were built with `git archive` from Nicholas's repository — `c9cab4b` and the
audit's own `304b270` — into the session sandbox on his machine, never in his working tree. The
five files named in the handoff's delivery shape hash-identical between his tree and the `c9cab4b`
copy:

```
2297c747b9b6b2cdb5ccdfc88a347b1c  repo/assets/js/app.js
333d0c8b4c5976b9e3df00a672b817be  netlify/actions/content.mjs
ae6805265ade21c0faa0e9ed73019daa  repo/assets/css/base.css
4275be4471efedfb49ec05c99f8d2a06  repo/assets/css/intranet.css
8eb0ebff232de4610d1ae3f33fdfa3e2  repo/index.html
```

All four committed generated files (`img-manifest.js`, `copy-index.js`, `resources.json`, `MAP.md`)
regenerate byte-identical at `c9cab4b`. No generator drift.

**Having a `304b270` control tree is what separated three of the audit's findings from their
environment.** A finding that reproduces on both revisions is not about the code that changed; a
finding that reproduces on neither is about the runner.

## Counts

| Disposition | Count |
|---|---|
| CONFIRMED — driven, with the reproduction | 14 |
| NOT REPRODUCED — with what was actually driven | 6 |
| FOLDED — an instance of something already held | 1 |
| OPEN — genuinely owed | 7 |
| **Total** | **28** |

## The disposition table

| ID | Audit severity | Disposition | Evidence |
|---|---|---|---|
| C-01 | Critical | **NOT REPRODUCED** (mechanism) | The deployed code does the opposite of the stated delete. `netlify/actions/content.mjs:411` `writeCompatCopy()`, header: "THE COMPATIBILITY COPY — the same list, in the shape a build published before 3 September 2026 reads, **written beside the map on every save**"; line 418 `kvSet(LIST_WHOLE_KEY[kind], out)`. Read path (line 380) converts at read time and writes nothing. All 11 `kvDel(` sites in `netlify/` are photo, announcement, shoutout, remembered token, `ovimg:`, `evimg:`, resource-version pruning — **none deletes a legacy list key**. Migration 013 is `013_alias_acceptance`, not a list conversion. **Training half traced 4 Sep 2026 and also refuted, at the audit's own revision.** `netlify/actions/training.mjs` is byte-identical at `304b270` and `c9cab4b` (md5 `329b0452aebd810d6e9a636653064c59`) and contains **zero `kvDel(` calls**. Its header at line 391 says the delete-on-read behaviour existed and was removed: "REBUILT 4 September 2026, because the first fix COPIED the override into the plan and then DELETED the key, on an ordinary member's read … a migration may not delete what it migrated from (backing the release out then leaves a bucket nothing can put back) … SO IT IS A FOLD, NOT A MIGRATION. Nothing is written and nothing is removed here." The one key-removal in that file, `dropReqNoteOverrides()` (line 557), runs on a director's explicit save, not on a read. |
| C-02 | Critical | **OPEN** | A claim about an exercise that has not happened. `ops/suite_backup.mjs` exists; nothing here can prove a deployed Netlify/Neon restore was or was not run. |
| H-01 | High | **NOT REPRODUCED** | Not driven — no GitHub API access from this session. Consistent with events: `c9cab4b` went from local to `origin/main` to live with no PR. |
| H-02 | High | **OPEN** | Governance. Board/Executive Director authority, not a code question. |
| H-03 | High | **NOT REPRODUCED** | `gates/ux3.mjs` was driven at `c9cab4b` and **crashed at my 120-second call ceiling** partway through the route list ("Target page, context or browser has been closed" at `#/module/legal/a11y`). The gate takes no route filter. The 77-item count is neither confirmed nor denied here. The substance — automation is not a manual conformance review — is unaffected. |
| H-04 | High | **CONFIRMED** | Two `.db.env` files: repository root and `_to_delete/.db.env`. Both untracked (`git ls-files` returns nothing for either). Neither was opened. |
| H-05 | High | **CONFIRMED** | `repo/assets/js/app.js:1626` — `"adminSiteBackup": "The whole intranet, downloaded"`. Line 36284 — "This is the whole intranet as a file: every stored row, the people…". |
| H-06 | High | **CONFIRMED, and wider than stated** | `netlify/lib/ratelimit.mjs:186` `const who = username \|\| "anon"`, counted by `bump("m:"+minute, who)`, capped at `anonPerMinute: 60`. `checkRate({ action, username })` **receives no IP at all**, so the bucket is one global counter for every signed-out visitor, not one per network. (The per-IP sign-in flood limiter is a separate mechanism.) |
| H-07 | High | **CONFIRMED — reproduced exactly, cause located** | `ops/suite_taxonomy.mjs` at `c9cab4b` against a fresh in-process rig: **10 passed, 1 failed** — "its stored team and its stored SPILL flag agree … team \"training\", spill false". Identical to the audit. **Cause, 4 Sep 2026:** `netlify/actions/events.mjs:835` states "`e.team` is set on the line above by deriveTeam(), so the category's own team is already resolved when this runs — no second lookup, and no chance of the two disagreeing." Line 837 is `e.spill = normaliseSpill(inc.spill, e.type, …, e.team)`; `e.team = deriveTeam({…})` is at **line 844**, nine lines below. The comment asserts an ordering the file does not have, so `normaliseSpill` receives an unset team and its team rung (`evmark.mjs:199`) never fires on a new event. **This means the data fix does not close H-07**: declaring the team on the live category fixes the colour and the SPILL page listing, both of which read `e.team` set at 844, and leaves `spill: false` stored. Only moving the line closes the contradiction. |
| H-08 | High | **NOT REPRODUCED** | `gates/editing.mjs` gives **77 passed, 0 failed at `c9cab4b`** and **77 passed, 0 failed at the audit's own `304b270`** in one environment. The audit's 72+5 sums to the same 77 cases. The five failures — copy/paste, cut, undo, rich formatting, stored rich override — move with the runner, not the revision. The audit's own hedge was right. *Neither run is a headed browser with clipboard permissions, so "the editor works for a person" stays unproven by either.* |
| H-09 | High | **CONFIRMED** | `ops/audit.mjs:337` `const sourceChecks = live.filter(c => !c.browser)`, run through a parallel lane pool (line 364), under a comment that says source checks "read files and nothing else". `gates/registry.mjs:157` — `cal_route_manifest … browser: false`. 18 of the `gates/cal_*.mjs` files write with `writeFileSync`/`.calbak`. The runner's stated property and its registry contradict each other. |
| H-10 | High | **CONFIRMED (gate drift), explanation corrected** | `gates/roundtrip.mjs` gives 4 findings at both revisions. The event flow looks for `/use the full form/i` (line 149). The audit reads as though that control was renamed; it was not — `repo/index.html:379` and `repo/assets/js/ui/components.js:988` still build "Use The Full Form". `repo/assets/js/pages/events.js:2655` builds a **different** button, "Back To The Guided Steps", on the entry path that opens the full form directly (`events.js:1549`, `if (o.full) openFullForm(...)`). The gate assumes the wizard entry path. Same defect, different cause. |
| M-01 | Medium-high | **CONFIRMED** | `repo/README.md`, `repo/modules/README.md` and `docs/RUNBOOK-backend.md` name Apps Script / `Code.gs`, which the architecture contract retired. |
| M-02 | Medium | **CONFIRMED against the live site** | Response headers from `home.badgersupports.org`: `content-security-policy-report-only: … script-src-attr 'unsafe-inline'; style-src 'self' 'unsafe-inline' … report-uri /api`. No enforcing CSP. The reporting endpoint now exists (R-11), so the technical half is closed; the ownership-and-cadence half is not. |
| M-03 | Medium | **OPEN** | Governance and wording. |
| M-04 | Medium | **OPEN** | Governance. No retention schedule exists to check against. |
| M-05 | Medium | **OPEN** | A deployed hostile-path exercise that has not been run. |
| M-06 | Medium | **OPEN** | Defence-in-depth. The audit claims no exploit and I found none. |
| M-07 | Medium | **CONFIRMED, numbers current** | `ops/check.mjs:592` ends "everything passed — this is worth a deploy". Re-measured at `c9cab4b`: drift **16 P1** (52 findings total), coverage **267 P1**, placeholders **2 P1** — all non-blocking, all matching both the audit and the handoff's ratchets. |
| M-08 | Medium | **CONFIRMED to the decimal** | `ops/suite_search.mjs` at `c9cab4b`: **57 judgments · precision@3 0.842 · MRR 0.855 · 48 passed, 0 failed, 9 still-failing targets.** Named misses include `dental` (returns the crisis line, narcan and post-assault care), `notary`, `transgender health`, `writing help`. |
| M-09 | Medium | **FOLDED into M-01** | Same class: documentation that no longer matches its tool. The copy corpus figure is current — the fold at `c9cab4b` reports 2,152 copy-index entries across 11 routes. |
| M-10 | Medium | **OPEN** | Role and authority facts. Nicholas's and the controlling body's to verify. |
| M-11 | Medium | **CONFIRMED, numbers stale** | `repo/assets/js/app.js` at `c9cab4b` is **2,470,270 bytes / 39,181 lines**, not the audit's 2,447,922 / 38,858. It grew by 22,348 bytes and 323 lines in the revision that followed the audit. |
| M-12 | Medium | **NOT REPRODUCED — fixed in the deployed revision** | `app.js:32244` `ADMIN_CARD_WIZARD` now holds **both** `training` and `yearsetup`; the handler at line 32229 reads `b.getAttribute("data-wizard")` out of that manifest instead of matching a hardcoded id. That is the audit's own recommended correction, already shipped. **Residual:** `yearsetup` uses `redirectRoute("#/admin/yearsetup")` — a `location.replace` — so Back skips the section screen while the card body pushes. |
| M-13 | Medium | **NOT REPRODUCED — fixed in the deployed revision** | One `robinalva@wisc.edu` object key remains in `app.js` (line 3947); the only other occurrence is inside a comment. The impact the audit named is real and now resolved: `gates/ux3.mjs:139` signs in as `robinalva@wisc.edu`, so the browser gates exercise the Executive Director again. |
| M-14 | Medium | **CONFIRMED, narrowed, and re-ranked** | `ADM_PAGE = 25` paging shipped in `c9cab4b` for the link registry, contacts, the notice editor and the roster. Measured tab stops below. **Skills Guide got no paging and needs none.** |
| L-01 | Low | **CONFIRMED, with the fix in a different place** | Live: `strict-transport-security: max-age=31536000`, no `includeSubDomains`, no preload; no Permissions-Policy, COOP or CORP. **`Strict-Transport-Security` does not appear anywhere in `netlify.toml`** — the platform sends it, so this is not a repository edit. |
| L-02 | Low | **CONFIRMED** | `README.md:13` — "Six documents." The table beneath it has **eight** rows. |

## What a person actually pays — measured, not counted

One probe, both trees, same browser, signed in as a super admin, counting visible focusable
controls inside `#view` with every disclosure closed:

| Screen | `304b270` tab stops | `c9cab4b` tab stops | DOM nodes at `c9cab4b` |
|---|---|---|---|
| `#/admin/links` | 610 | **211** | 831 (was 2,328) |
| `#/admin/people` | 211 | **116** | 1,229 |
| `#/admin/notice` | 113 | **80** | 770 (was 1,008) |
| `#/admin/contacts` | 155 | **22** | 140 (was 740) |
| `#/module/skills-guide` | 14 | **14** | 3,426 (unchanged) |

Two things fall out of this.

**The audit's own headline M-14 number describes the screen that costs a keyboard user least.**
Skills Guide is 3,426 nodes — the largest screen in the set, exactly as the audit says — and
**fourteen tab stops.** Paging it would move a number nobody feels.

**The audit attributed 610 tab stops on the link registry to "all 75 Link disclosures open".**
Measured, 610 is the **closed**-state cost at `304b270`. The deployed revision cut it to 211.

## Two things the audit could not have seen

**The paging commit drifted the round-trip gate, and it is drift, not a regression.** At `c9cab4b`
`gates/roundtrip.mjs` reports a fifth failure — "editing a contact row — no `.ct-need` field in
`#ct-rows`" — that `304b270` passes. Cause: `fillRow()` (`app.js:37395`) now builds a contact row's
editor only when the disclosure is opened, and `readRows()` reads only rows carrying
`data-filled="1"`. The gate never opens a row, on either the write side (line 439) or the read-back
after reload (line 464). Proven in three steps: as written, FAIL "no `.ct-need` field"; with the
write-side row opened, FAIL "the edited value did not come back"; **with both sides opened, PASS,
and the gate returns to 8/12 flows and 4 findings — identical to `304b270`.** A director who opens a
contact row can still edit it, save it, and reload to find it there.

**Unopened rows are not lost on save.** `readRows()` mutates `rows[i]` in place for filled rows
only, and `rows` is the whole array — so saving a pane where one row was opened does not drop the
other eleven. This was worth checking before calling the drift harmless.

## What the code says that the audit's recommendation would undo

C-01's recommended correction asks for "backward-compatible dual reads through a defined deprecation
window". `writeCompatCopy()` is a backward-compatible dual **write**, already deployed, and its
header says exactly why: the pre-3-September build reads the old key and "it is never taken away".
The README's decision sequence — "use roll-forward recovery rather than assuming a code revert is
data-safe" — rests on a delete this session could not find.

**Ruling, 4 September 2026: C-01's stated mechanism does not exist in the reviewed code, on either
half.** The list half dual-writes the legacy key on every save; the training half is a pure in-memory
fold whose own header names the delete-on-read version as a defect that was removed, for exactly the
reason C-01 raises. Both were checked at the audit's own `304b270` as well as at `c9cab4b`.

**What survives of C-01, and it is worth keeping:** preserve the on-publish snapshot, and do not
assume a revert is data-safe *in general*. What does not survive is the specific evidence — the
deleted keys — and therefore the claim that a revert is unsafe *here*, today, for lists or training
notes. The `013_alias_acceptance` migration is a separate question this session did not examine.

## Method notes for whoever picks this up

- **The device shell runs this build.** node v22.23.2, npm 10.9.8, python3, 4.3 GB free, npm
  registry reachable. The framework's "THE DEVICE BRIDGE CANNOT RUN THIS BUILD" is stale as of
  4 September 2026. Playwright's browsers need one missing library, obtained without root:
  `apt-get download libxdamage1`, `dpkg -x`, then `LD_LIBRARY_PATH` plus
  `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1`.
- **Nothing survives a bridge call.** `setsid`, `nohup` and `disown` together did not keep a
  background job alive past the end of the call that started it. Every run must fit inside one
  call, and the ceiling is 120 seconds — which is why `ops/audit.mjs` and `gates/ux3.mjs` were not
  driven to completion here.
- **`git archive <rev> | tar -x` leaves no lock.** Read-only git through the bridge with
  `--no-optional-locks` left no `.git/index.lock` behind at any point.

## What was delivered, and the state your tree is in

**The round-trip gate repair is written, driven, mutation-tested — and it is sitting in your
working tree, staged and uncommitted.** It landed during what was meant to be a refusal test of its
own landing script: the script anchors on its own location, which is inside the repository, so every
precondition was satisfied and it did what it says. The applied file is byte-identical to the
version that was driven and mutation-tested (`fa31c9b41e697485e971434cb5c58f5d`), 12 insertions in
`gates/roundtrip.mjs`, nothing else touched, nothing committed, nothing pushed.

| | |
|---|---|
| The patch | `docs/audit/2026-09-04/fix-roundtrip-contacts.patch` |
| The landing script | `docs/audit/2026-09-04/land-roundtrip-contacts.sh` — now requires `--apply`; a bare run is a dry run |
| Driven, unbroken | PASS editing a contact row · 8/12 flows · 4 findings |
| Mutation-tested | `#ct-save` handler stubbed to return early, preview refolded → **FAIL "editing a contact row — the edited value did not come back"**, under its own name. Break removed; `app.js` restored to `2297c747b9b6b2cdb5ccdfc88a347b1c` and refolded |
| Refusals, all fired | target already modified · wrong HEAD · wrong branch · unexpected modified tracked file |
| Push lines in the script | 0 |

To undo it, from the repository root:

```
git restore --staged --worktree gates/roundtrip.mjs
```

Also modified in your tree by this session, deliberately: `skill-observations/log.md` (observations
249, 250, 251 appended; the file grew from 3,152 to 3,184 lines and no existing entry was touched)
and `skill-observations/skill-usage.tsv` (one route line).

## H-07 — the fix, and why it is one half not two

**The Mock has always had the right order; the server has always had the wrong one; and each half's
comment describes the other half's ordering.** `repo/assets/js/app.js:10306` assigns `recEv.team`,
`:10312` computes `recEv.spill` from it — correct — under a comment reading "the category's team, so
the team has to be resolved first. Twin: the `e.spill = …` line in cleanEvent(), **which sits after
deriveTeam()** for the same reason." It does not. `netlify/actions/events.mjs:837` computed `e.spill`
and `:844` assigned `e.team`, under a comment reading "`e.team` is set on the line above by
deriveTeam()". Two comments, each true about the other file.

This is the blind spot iron rule 2 names: `gates/parity.mjs` compares shapes and tiers, so two halves
can agree on every field name and disagree on the order they fill them in, for as long as nobody
drives the server.

**The fix is to move one statement in the server half, below the `deriveTeam({…})` block.**

| | |
|---|---|
| The patch | `docs/audit/2026-09-04/fix-h07-spill-ordering.patch` — 25 lines, `netlify/actions/events.mjs` only |
| The landing script | `docs/audit/2026-09-04/land-h07-spill-ordering.sh` — `--apply` to land, bare run is a dry run |
| Before | `ops/suite_taxonomy.mjs` — **10 passed, 1 failed** · "team declared → team \"training\", spill **false**" |
| After | `ops/suite_taxonomy.mjs` — **11 passed, 0 failed** · "team declared → team \"training\", spill **true**" |
| Ratchets after the move | parity 0 P1 · coverage 267 P1 · placeholders 2 P1 — none moved |
| Mock half | unchanged, and correct already |

**This one costs a paid build; the gate repair does not.** `netlify.toml:29` skips a build unless the
commit touches `repo ops netlify netlify.toml package.json package-lock.json`. `gates/` is not on
that list — `gates/roundtrip.mjs` can be committed and pushed for nothing.
`netlify/actions/events.mjs` is, so H-07 reaches members through one paid build.

**Still to correct separately:** the comment at `app.js:10310` claims the server's line sits after
`deriveTeam()`. After this patch that becomes true, so the comment needs no edit — but it was wrong
for as long as the defect existed, which is how the defect survived review.

## State as of `29c2482` — this supersedes the `c9cab4b` anchor above

Everything above was driven against `c9cab4b`. Three commits have landed since, and all three are on
the remote — `git reflog show origin/main` records `29c2482`, `1ebeaa7` and `0c34d60` each as
`update by push`.

| Commit | What it is | Published bytes |
|---|---|---|
| `0c34d60` | The round-trip gate repair (H-10 contacts drift) | none — `gates/` is not built |
| `1ebeaa7` | The H-07 SPILL/team ordering move | changed — `netlify/` |
| `29c2482` | Four dead-check repairs, CSS comment repairs, `MAP.md` | **none** |

**`29c2482` cost a paid build and changed nothing a member can load, and both halves of that are
measurable.** It touches `repo/assets/css/intranet.css` and `repo/assets/js/app.js`, so
`netlify.toml:29`'s ignore rule — which watches `repo ops netlify netlify.toml package.json
package-lock.json` — did not skip the build. Building `public/` from `1ebeaa7` and from `29c2482`
and diffing the trees returns nothing: the bundles are byte-identical, and both carry the same
version directory `vcb831c53a950`, which is a SHA-256 of everything the build produced.
`home.badgersupports.org` serves `assets/v/vcb831c53a950/css/base.css` right now, so the site is
current and nothing regressed.

**The ignore rule watches paths, not output.** A commit of pure comments under `repo/` is
indistinguishable from a redesign as far as that rule is concerned, because
`ops/build_public.mjs` strips comments *after* the decision to build has already been made.

**Both landing scripts are now spent, and refuse correctly.** The round-trip lander pins `WANT_HEAD`
to `c9cab4b`; the H-07 lander was re-pinned to `0c34d60` when it was landed on top of the gate
repair. HEAD is `29c2482`, so a dry run of either answers "REFUSED: HEAD is 29c2482…, this patch was
cut against …" — the refusal working, not a fault. Both patches are landed and committed:
`0c34d60` is `gates/roundtrip.mjs` alone, 12 insertions; `1ebeaa7` is `netlify/actions/events.mjs`
alone, 6 insertions and 3 deletions.

## H-03 — re-baselined on the run that finished

The audit reported **77 items (37 P1, 40 P2)** at `304b270`, and named an earlier snapshot at 76. My
own run at `c9cab4b` crashed at the bridge's 120-second ceiling and settled nothing. The run that
finished, after `29c2482`'s four repairs, reports **62**, down from 75, with a set-diff showing
nothing new appeared. *That 75 → 62 is Nicholas's measurement, relayed here, not driven by me.*

**Thirteen findings went, and none of them went because a screen improved.**

- **Ten were checks that never ran.** They were reported as "did not run" P1s and are now cleared.
- **Three were an artefact of a check pointed at the wrong screen.** Target-size findings on
  `resources:empty` disappeared once the nothing-matches state was actually reached — the phone
  numbers producing them stop rendering there.

**The Resource Finder check had never once worked, and the old file proves it independently of any
run.** `c9cab4b:gates/ux3.mjs:187` reads
`document.querySelector('#res-crits .rs-chip[data-crit="Confidental"]')` — *Confidental*, a
misspelling of Confidential, so that selector could never match anything. At `29c2482` the string
survives only inside the comment at line 190 that explains it; the dead selector is gone, and the
check now drives `#/resources` and `#find-q`, which the new comment at line 165 identifies as the
search box `renderFinder()` actually paints.

**The count itself is the least durable thing in H-03.** Four runs have reported 76, 77, 75 and 62.
A number that moves that much while the screens do not is a property of the harness as much as of
the site — which is the audit's own point about automation, arriving from the opposite direction.
The audit's headline 77 should not be quoted again without saying which run produced it.

## Two things carried forward, deliberately

- **`repo/assets/css/components.css:2908` — a stray top-level `}`.** Pre-existing, discarded by CSS
  error recovery, nothing breaks. **Ruled 5 September 2026: fix it inside the next change that
  already touches `repo/`**, so it costs no build of its own.
- **The `29c2482` push happened before it could be held.** The decision offered was whether to hold
  it for the next real change; by the time it was answered the commit was already on the remote and
  the build already spent. Nothing to undo — the bundle is identical — but the sequence is recorded
  because the decision was real and simply arrived late.

## The SPILL taxonomy decision is already made, in the live data

The taxonomy suite prints a data decision on every run — that the live SPILL category must declare
Student Supporter Training as its team, or the shipped default's id must be one the live taxonomy
uses. **Read from the production store, 5 September 2026, the live `event_types` row already
declares it:**

```
{"id":"spill","label":"SPILL","team":"training","hidden":false}
```

Ten rows live, and `spill` is the only one carrying a team. With `1ebeaa7` deployed, the ordering
that reads that team now runs before the flag is stored, so a SPILL session saved today gets
`team: "training"` **and** `spill: true`. The shipped default's id `sstraining` never applies here —
`DEFAULT_TYPES` answers only a database that has never stored a taxonomy, and this one has.

**Nothing is owed on this decision.** The suite's printed note is correct as a general caution and
does not describe the current site. The read was read-only; no credential value was opened or
recorded.

## The twelve `rf-arrow` findings are gate defects

`repo/assets/js/app.js:25535` and `:25540` build the rail arrows as
`<button type="button" class="rf-arrow rf-arrow-l" data-rail="-1" tabindex="-1" aria-hidden="true">`.
A control removed from the tab order and hidden from assistive technology cannot be an unnamed
control for a screen-reader user. **So of the 27 P1s ux3 now reports, twelve are the gate misreading
deliberately hidden chrome**, alongside the ten on `#/area/*` that misread white-on-charcoal. The
findings worth a person's time are the four contrast items on `#/module/changelog` and
`#/admin/training`.

## H-07 reached no production row — counted, 5 September 2026

The ordering defect reproduced in the suite on every run. **It never reached a stored event.** Read
from production, read-only: 26 events total, 5 touching SPILL or the training team, and **zero
contradicting rows** — every one carries `team: "training"` alongside `spill: true`.

```
ev4d3991c1c0 · ev4e2189ec04 · ev7231340e3e · ev9e7b3d1ebb · evd65a8c0f3f
{"type":"spill","team":"training","spill":"true"}  × 5
```

Those five got their flag through a route the defect did not sit on — an explicit tick is rung 1 of
`normaliseSpill()` and returns before the team rung is reached, and the import path sets the field
directly. The suite's failing case is a *new* event saved through taxonomy inference, which is the
path nobody had taken in production while the bug was live.

**So no backfill is owed and no production write is needed.** The fix in `1ebeaa7` is still correct
and still worth having — it closes the path before somebody takes it — but the finding's blast
radius in the live database was zero, and that is worth recording next to the reproduction.

## The contrast findings, measured and fixed — and three things found underneath

Measured directly on the two named routes at `29c2482`, signed in as a super admin, comparing each
text element against its effective background:

| Route | Element | Before | Needs |
|---|---|---|---|
| `#/module/changelog` | `span.cl-v` — "v1.0.4" | **1.22:1** | 4.5 |
| `#/admin/training` | `span.sep` — "·" | **1.31:1** | 4.5 |

**Both are one defect: a border token used as a text colour.** `tokens.css:50` defines
`--line:#E8E0D4` as "the hairline. One border colour on this site", and `tokens.css:183` already
records it as **1.23:1**. Those are the only two places `--line` reaches a `color` property anywhere
in the CSS.

- `intranet.css:2050` — `.cl-patch{--clT:var(--line)}`. `--clT` drives **two jobs**: a 4px left rail
  (line 2049) and the version text (line 2071). `--clT` is text-safe for major (`--red-dark`) and
  minor (`--info`); for patch it is a border colour.
- `training.css:107` — `.trn-meta .sep { color: var(--line); }`, stated directly.

**The fix splits the two jobs rather than recolouring the rail.** `.cl-patch` gains
`--clV:var(--muted)` and `.cl-v` reads `var(--clV,var(--clT,var(--red)))`, so a patch release keeps
its quiet hairline rail and gets a readable version number. `.trn-meta .sep` moves to `--muted`
(`#5C5755`, 7.0:1 on cream). **Re-measured after: 0 below AA on both routes.**

### The stray brace was not harmless, and "harmless" was repeated without measuring it

`components.css:2908` was reported — by a terminal session, and by me relaying it — as a stray
top-level `}` discarded by CSS error recovery with nothing broken. **Measured, it was suppressing a
rule.** Dumping every live CSSOM rule from a pristine tree and from the fixed one: **4,391 rules
becomes 4,392**, and the one that appears is `.ev-adm .ev-types { border: var(--border); }` — the
rule immediately after the brace, dead until the brace was removed.

**It is still safe to remove, and that is measured too, not reasoned.** `.ev-adm` exists nowhere in
the markup: no exact class in source, and a browser count returns **0 across `#/admin/events`,
`#/admin/eventtypes`, `#/admin/eventtags` and `#/admin/eventsfile`**. The markup class is
`ev-admin`. So the restored rule matches nothing, and the rendered result is unchanged.

**Which surfaces its own finding: four dead `.ev-adm` rules** — `components.css` lines 2831, 2845,
2846 and 2908 — left behind by a rename to `.ev-admin`. Three were live-but-matching-nothing; the
fourth was not even parsed.

### A calibration break is committed and live on the site

`repo/assets/css/intranet.css` lines **1 and 2** are both `.st-calibration{color:#123456}`. That
string is `gates/cal_editable.mjs:62`'s deliberate break —
`break: s => '.st-calibration{color:#123456}\n' + s` — which prepends it to the stylesheet and is
supposed to restore. **Two copies are committed, present at `c9cab4b` and `29c2482`, in the built
bundle, and served right now from `home.badgersupports.org`.** Fetching the live
`assets/v/vcb831c53a950/css/intranet.css` returns the string twice.

**The cost is not visual — `.st-calibration` matches nothing — it is that `cal_editable` can no
longer prove its gate fires.** Its break is permanently present, so the broken and unbroken states
are identical and the calibration passes vacuously. This is the failure the framework already names:
a leaked break that turns a calibration into a permanent no-op.

### The drift P1 that `29c2482` added is a comment, not a style

drift moved 16 P1 at `c9cab4b` to 17 at `29c2482`. Diffing the listings rather than the totals, the
added finding is `#5B2E7A · assets/js/app.js → line 21695`. **That hex sits inside explanatory
prose** — `app.js:21720`, "intranet.css:205 defined `--evT-aubergine:#5B2E7A`" — written during the
comment repairs. The gate is reading a comment as a style declaration. Not a defect in the site.

### What is delivered

`docs/audit/2026-09-04/fix-contrast-and-stray-brace.patch` — three files, 43 lines,
`git apply --check` clean against `29c2482`. Ratchets after the change, against a pristine `29c2482`
tree: coverage 267 P1, placeholders 2 P1, parity 0 P1, drift identical listing-for-listing. The
live-rule diff shows exactly four changes: the three intended, plus the rule the brace was hiding.

## The dead `.ev-adm` block — counted four ways before it was counted right

**The rules were dead because of a rename, and the count was wrong twice.** The screen is built with
`.ev-admin`; the stylesheet still carried `.ev-adm`.

| Count | Pattern | Why it was wrong |
|---|---|---|
| 4 | `\.ev-adm[ .{,:]` | required a delimiter, so it skipped `.ev-adm>summary`, `.ev-adm[open]`, `.ev-adm-body` |
| 20 | `\.ev-adm` | matched `.ev-admin` too — 8 of those are the **live** class |
| **12** | `\.ev-adm([^i]\|$)` | selector lines; 15 lines with continuations |

**Deleted: 15 lines, comments kept.** The comment blocks quote Nicholas directly — "more comfortably
spaced", "still looks super convoluted and messy, try to have a more cohesive look, that properly
uses the white space" — and that reasoning is about how All Events looks **now**, not how it used to,
so it survives with a dated note saying the rules it described were removed and why.

**Proved by rendering, not by reading.** The live CSSOM went **4,392 → 4,377**, and diffing the
listings names every one: 2 `.st-calibration` plus 13 `.ev-adm` entries. **Nothing was added.**
Ratchets after: coverage 267 P1, placeholders 2 P1, parity 0 P1, and drift **17 → 15 P1** — the two
that left are the calibration literals. Contrast stays 0 below AA on both routes.

## The leaked calibration break — provenance and proof

`git log -S` puts `.st-calibration{color:#123456}` in **`2c7fcd7`** ("Home's directorate cards
rebuilt from the approved preview"), so it has been in production CSS since that commit, not sitting
in a working tree.

**Both halves are measured.** With it committed, `gates/drift.mjs` names `.st-calibration` **twice at
rest** — `cal_editable`'s expected finding was already true before the injection, so the calibration
passed on the baseline rather than on the mutation. With the two lines gone, drift names it **zero**
times and `gates/cal_editable.mjs` reports **`CAUGHT a meaning-carrying colour literal is added to
the stylesheet`**. The calibration proves itself again.

**The general tell, cheap enough to always run:** execute the gate on the untouched tree and confirm
the calibration's expected finding is **absent** before the break is applied. A calibration whose
expectation is already satisfied is testing nothing.

## Correction to the dead-rule note — the screen was never unstyled

The replacement comment says the `.ev-adm` rules "matched nothing". True, and incomplete. **The
active styling for that disclosure is a separate live block**: `components.css:2792–2798`
(`.ev-admin`, `.ev-admin>summary`, `.ev-admin-body`) with a responsive companion at `2814–2815`,
against markup built at `repo/assets/js/pages/events.js:1414–1417`. The deleted block was a
**superseded earlier draft**, not the screen's only styling — which is why the removal is
zero-pixel rather than a risk that happened to come out flat.

Same for the descendants: `.ev-types` and `.ev-trow` keep their live unscoped definitions at
`components.css:2163–2171`, and the two removed `.ev-adm .ev-types{…}` lines were redundant with
them — `border`, `border-radius` and `overflow` are all already set on line 2163.

**Verified after landing:** his staged `components.css`, `intranet.css` and `training.css` are
md5-identical to the tree these measurements were taken on. Braces balance 829/829 in
`components.css`. `intranet.css` keeps a pre-existing 1-brace imbalance (2800/2799) that none of the
three patches touched — worth a look on its own, since a stray `}` in `components.css` turned out to
be suppressing a rule.

## The patch folder was itself a hazard, and now carries an index

Three patches landed in one evening and two spent files were left behind that still applied cleanly
enough to do damage — one of them, `fix-contrast-brace-calibration.patch`, overlapped hunks already
in the index. All spent files are now overwritten with stubs and `docs/audit/2026-09-04/PATCHES.md`
says which is which.

**Name a patch after the tree state it was cut against, not the intent.**
`fix-calibration-and-dead-evadm.patch` carries no calibration hunk: by the time it was re-cut, the
calibration change had already landed, so the diff contained only the dead-rule removal. **And
overwrite a patch file with a stub in the same step that applies it** — a spent patch that still
applies is indistinguishable from a live one by every property except history.

---

**About the `fix-*.patch` and `land-*.sh` filenames in this document.** They are named here because
they are what the work was delivered through, and they are **deliberately not in the repository** —
a patch is a delivery mechanism between a Cowork session and the laptop, not repository content, and
every one of them is spent. Do not go looking for them in a clone. What survives is the commits:
`0c34d60` (the round-trip gate), `1ebeaa7` (the SPILL ordering) and the commit carrying this
document (the contrast fixes, the stray brace, the leaked calibration break and the dead `.ev-adm`
block). `PATCHES.md` in this folder maps each change to its commit and to the proof it works.
