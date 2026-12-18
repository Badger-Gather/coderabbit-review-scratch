# SPILL — Search All Text settings corpus — handoff

**Date:** 15 November 2026
**Direction:** Nicholas, 2026-11-15 — "Build it: add settings names and descriptions to Search All Text (recommended)", ruling on the one uncovered gap in `SPILL-UNFINDABLE-SETTINGS-AUDIT-2026-11-15.md` (fix #4).
**Branch:** `spill-search-text-settings-corpus-2026-11-15` @ `d3c3df7`, off SPILL main `cef3a14`, own worktree `_work/wt-search-text-settings-2026-11-15`. **Not merged, not pushed — this branch does not publish on its own; it joins the next SPILL publish set.**
**Result:** all 36 settings the audit found absent from Search All Text are now findable there by their label and by a plain-language synonym — 36/36 on both probes, run against the real search UI on the seeded rig. The 21 settings already findable still find. Role scoping holds and is proven two ways (below).

## How the corpus now sources settings

Search All Text's corpus is built in the browser (`site/assets/js/portal/editor/find.js` › `allTexts()`), at runtime, from the shared modules the editors read. Settings labels and descriptions live only on the server, in `SETTING_RULES` (`netlify/lib/settings.mjs`) — the same source the settings UI reads. So the corpus addition is **generated at runtime from that source**, not a static index and not a hand-maintained list:

- **New action `ops.settings.index`** (`netlify/actions/admin.mjs`; `auth: "staff"`, `perm: "content.edit"` — the find screen's own capability — `write: false`) returns the caller's settings rows from **`netlify/lib/settings-find.mjs` › `settingsTextsFor(principal)`**, which reads `SETTING_RULES` at request time. No label or description is copied anywhere; change a rule and the corpus changes. A unit test pins this (every row's label/desc asserted equal to its rule's).
- `site/assets/js/portal/editor.js` fetches the index when the find tab opens and passes the rows to `renderFindText` as a fourth argument. A failed read costs the settings only — the website/email/form texts are searched either way (try/catch → empty list).
- `find.js` appends **one corpus entry per setting**: `value` = label + description as one text (so the name and the controlled thing both find the one hit), `where` = where the setting lives in the settings page's own words — `Settings › <area>` for list settings (area from the setting's perm, exactly as the All Settings list folds it, `ops.settings.area.*` copy), or the surface's tab name for screen settings. The Look In filter gains a **Settings** area (new copy key `editor.find.area.settings`); settings hits also appear under All Text.
- A settings hit is a **pointer, not an editor**: name-and-sentence snippet plus one link, "Open the Setting" (new copy key `editor.find.openSetting`), to the surface that changes it — `#/ops/settings?set=<key>` for list settings, and the recruitment / announcements / roles / testing hrefs for screen settings, the same landings portal search's settings half uses. Settings are never edited in the find screen, and **Replace never touches them**: the Replace button's count and the replace handler both exclude settings hits. Setting *values* are never in the corpus — labels and descriptions only.
- Existing copy is otherwise untouched, including `editor.find.help` (deliberately unchanged; declared here per the carry-over rule).

## Role scoping — the rule and the proof

**Rule:** a setting is served only to someone who may **open the surface it lives on** — the capabilities that surface's own actions check (list: any `settings.*`; recruitment: `recruitment.manage`/`recruitment.approve`; announcements: `settings.intake`; AI Policy editor: `settings.program`; Roles & Permissions: `roles.view`/`roles.confirm`/`roles.permissions`; Testing: `testing.manage`). This is the same rule, and the same surface table, that the sibling build `6b1a667` (portal search settings results) established today, so both searches scope settings identically. Filtering happens **server-side**: a setting on a closed surface is never sent to the browser. Whether the setting can then be *changed* is still the surface's own decision (the settings list renders it read-only when the change capability is missing) — nothing is widened.

**Proof 1 — unit test** (`test/search-text-settings.test.mjs`, 9/9): rows offered per role, from the real `CAPABILITIES` — master **57**, Associate Director **56** (all but master-only Testing copies), Technical Coordinator **52**, Response Coordinator **52**, Membership Coordinator **53**, a content-only editor **0**, a Student Supporter **0**.

**Proof 2 — the rig, as Casey Kim (fictional Technical Coordinator fixture; holds `content.edit` and every `settings.*`, not `recruitment.*`, `testing.manage` or `roles.permissions`):** the `ops.settings.index` response itself held **52** settings. In the find UI: "Recruitment contact choices and summary cadence" → **no settings hit**; "Test copy recipient" → **no settings hit**; "Sending mode" → settings hit found; "Quiet-form warning (days)" → settings hit found; "Role permissions" → settings hit found (Roles & Permissions opens to view for this role). Zero page errors in both phases.

## Re-probe — the audit's method, the audit's 36

Seeded dev rig from this worktree (ports 8891/8892, fictional fixtures only, killed by port afterwards), master admin, real find UI; a setting counts as found when its own hit (identified by its Open link) is among the results, with all result pages expanded. "Before" is the audit's Search All Text result. Every synonym is a plain-language phrase for what the setting controls, drawn from its description.

| # | Setting (key) | Before | Label probe | Synonym probe (query used) |
|---|---|---|---|---|
| 1 | Recruitment contact choices and summary cadence (`recruitment.contact_config`) | Not found | ✓ Found | ✓ Found ("summary emails") |
| 2 | Recruitment question and mailing-list form (`recruitment.enabled`) | Not found | ✓ Found | ✓ Found ("mailing-list form on the website") |
| 3 | Recruitment automation approval (`recruitment.automation_approval`) | Not found | ✓ Found | ✓ Found ("signup cannot open until it is approved") |
| 4 | Quiet-form warning (days) (`alerts.quiet_days`) | Not found | ✓ Found | ✓ Found ("form may be broken") |
| 5 | Unscreened warning (days) (`alerts.screening_days`) | Not found | ✓ Found | ✓ Found ("no one has screened it") |
| 6 | Flagged warning (days) (`alerts.flagged_days`) | Not found | ✓ Found | ✓ Found ("still waiting") |
| 7 | Initial offers per SPILL (`matching.initial_offers`) | Not found | ✓ Found | ✓ Found ("offered to first") |
| 8 | Approved responses per final package (`matching.required_responses`) | Not found | ✓ Found | ✓ Found ("Fixed at 3") |
| 9 | Maximum open assignments per supporter (`matching.max_open_assignments`) | Not found | ✓ Found | ✓ Found ("hold at once") |
| 10 | Reminder gap (hours) (`reminders.gap_hours`) | Not found | ✓ Found | ✓ Found ("reminder of the same kind") |
| 11 | Daily email hour (`mail.morning_hour`) | Not found | ✓ Found | ✓ Found ("once-a-day emails") |
| 12 | Include the SPILL in offer emails (`offers.include_message_in_email`) | Not found | ✓ Found | ✓ Found ("offer email a supporter receives") |
| 13 | Private link lifetime (days) (`recipient.invitation_days`) | Not found | ✓ Found | ✓ Found ("private link stays usable") |
| 14 | Private view session (minutes) (`recipient.session_minutes`) | Not found | ✓ Found | ✓ Found ("private viewing session lasts") |
| 15 | New-link requests per SPILL (per day) (`recipient.link_requests_per_day`) | Not found | ✓ Found | ✓ Found ("request a new private link") |
| 16 | Supporter questions about a SPILL (`questions.enabled`) | Not found | ✓ Found | ✓ Found ("ask the coordinators a question") |
| 17 | Resource snapshot age (days) (`resources.max_age_days`) | Not found | ✓ Found | ✓ Found ("used for recommendations") |
| 18 | New supporter requirements (`membership.new_requirements`) | Not found | ✓ Found | ✓ Found ("before they are activated") |
| 19 | Returning supporter requirements (`membership.returning_requirements`) | Not found | ✓ Found | ✓ Found ("before they are activated") |
| 20 | Training invitations (`applications.review`) | Not found | ✓ Found | ✓ Found ("invite or decline each application") |
| 21 | Application email domains (`applications.email_domains`) | Not found | ✓ Found | ✓ Found ("allow any domain") |
| 22 | Applicant reminders (days) (`applications.nudge_days`) | Not found | ✓ Found | ✓ Found ("remind applicants") |
| 23 | Reminders per step (maximum) (`applications.nudge_max`) | Not found | ✓ Found | ✓ Found ("at each step") |
| 24 | Morning applications email (`applications.digest`) | Not found | ✓ Found | ✓ Found ("new applications have arrived") |
| 25 | Test copy recipient (`testing.mail_copies_to`) | Not found | ✓ Found | ✓ Found ("designated test recipient") |
| 26 | Explore page (`site.explore_page`) | Words about it only | ✓ Found | ✓ Found ("replaces Resources in the top bar") |
| 27 | Minimum primary-topic comfort score (`matching.minimum_topic_score`) | Words about it only | ✓ Found | ✓ Found ("comfort score on a SPILL") |
| 28 | Sending mode (`mail.mode`) | Words about it only | ✓ Found | ✓ Found ("sends nothing") |
| 29 | Sender identity (`mail.sender`) | Words about it only | ✓ Found | ✓ Found ("outgoing email is sent from") |
| 30 | Rating and testimonial request (`feedback.enabled`) | Words about it only | ✓ Found | ✓ Found ("optional rating and testimonial") |
| 31 | UHS program advisor contacts (`leadership.uhs_advisors`) | Words about it only | ✓ Found | ✓ Found ("names and contact details") |
| 32 | Default practice reviewer (`practice.default_reviewer`) | Words about it only | ✓ Found | ✓ Found ("no other reviewer is chosen") |
| 33 | Comfort answer scores (`topics.comfort_scores`) | Words about it only | ✓ Found | ✓ Found ("matched to SPILLs") |
| 34 | Student Supporter applications (`applications.open`) | Words about it only | ✓ Found | ✓ Found ("at /apply/") |
| 35 | Missed training grace period (days) (`applications.missed_after_days`) | Words about it only | ✓ Found | ✓ Found ("marked as having missed training") |
| 36 | Safety Exit destination (`safety.exit_url`) | Words about it only | ✓ Found | ✓ Found ("Safety Exit button opens") |

**Totals: label 36/36, synonym 36/36.** The master index response held all **57** settings.

**The 21 already findable still find:** each was probed by its label — 21/21 now return their settings hit as well — and the audit's wizard-wording queries still return their wording hits, so the old corpus is intact: "finals mode" 4 hits, "onboarding link" 9, "connect accounts" 5, "deadline policy" 4, "permissions" 12.

## Checks

- `test/search-text-settings.test.mjs` (new): **9/9**.
- **Core lane (`npm run test:core`): 116 of 116 files passed** — includes the copy, content-rules, announcements and safety-exit batteries.
- **`npm run check`: 0 errors, 1 warning** — the warning is the standing tutorials-stale notice (`editor.js`, `find.js` changed since the recording). The recorded scenes still validate (0 errors in the tutorials check itself). Re-recording is a publish-set task (see merge notes); the full check remains the merge-time gate.

## Files changed (6, +205/−9)

- `netlify/lib/settings-find.mjs` — **new.** `settingsTextsFor(principal)` over `SETTING_RULES`: `{ key, label, desc, href, surface, area }` per openable setting.
- `netlify/actions/admin.mjs` — the `ops.settings.index` action beside `ops.settings`, plus its import (+12).
- `site/assets/js/portal/editor.js` — the find branch fetches the index (failure-tolerant) and passes it in (+8/−1).
- `site/assets/js/portal/editor/find.js` — settings corpus entries, pointer-hit rendering, Replace exclusion (count + handler), the Settings Look In area (+41/−8 across the file's hunks).
- `site/shared/copy/portal-admin.mjs` — two keys: `editor.find.area.settings`, `editor.find.openSetting` (+2).
- `test/search-text-settings.test.mjs` — **new**, 9 tests (+98).

## Merge notes for the next publish set

1. **Base:** this branch is off main `cef3a14` and touches no file the settings-filter branch (`87e97e2`: `ops.js`, copy, `scenes.json`) is known to touch. The deep-links branch (`6b1a667`) touches `shell.js`, `ops.js`, `permissions.js`, `recruitment-settings.js`, `testing.js`, `work.mjs`, `scenes.json` and adds `netlify/lib/settings-search.mjs` — **no file overlap with this branch**. The admin-search branch (`f5f7cce`) was not inspected file-by-file; if it edits `netlify/actions/admin.mjs`, expect a textual conflict near the actions object — this branch's action sits directly after `ops.settings` and before `ops.setting.save`; keep both actions.
2. **One table, two copies — fold at merge.** Once `6b1a667` is in the tree, the surface table exists twice: `netlify/lib/settings-search.mjs` (portal search) and `netlify/lib/settings-find.mjs` (this build), identical in caps and hrefs, each file noting the other. Recommended merge action: move `settingsTextsFor` into `settings-search.mjs` (exporting its catalogue) and repoint the `admin.mjs` import, deleting `settings-find.mjs`; or keep both files and treat the table as change-in-both. Do not let them drift.
3. **The `?set=` landings complete themselves.** On this branch alone, an Open link lands on the right surface (the settings page ignores the unknown parameter). Once `6b1a667` is merged, the same hrefs land on the setting itself — fold open, control focused — with no change needed here.
4. **`scenes.json`:** this branch does not touch it. `npm run check` warns the tutorials are stale because `editor.js`/`find.js` changed. Per the standing publish-set norm, re-record once on the merged tree (`npm run tutorial-scenes` against a testing rig) and walk every tutorial; several sibling branches carry the same warning.
5. **Copy keys:** `editor.find.area.settings` and `editor.find.openSetting` were added in `portal-admin.mjs` beside the other `editor.find.*` keys; if a sibling branch adds keys in the same block, keep all.
