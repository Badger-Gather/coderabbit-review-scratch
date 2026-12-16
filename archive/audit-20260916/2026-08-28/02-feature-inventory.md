# 02 — Feature inventory

One row per address, pane, dialog, wizard, form, table, search, filter and major control found in the code (P1). The cells are filled in P2–P6; each cell is one of **T** Tested · **I** Inspected · **P** Partially tested · **U** Unable to test safely · **NA** Not applicable · **—** not started, followed by an evidence id (`E-…` rows in `09`/`07`/`08`, a `shots/` file, or a `logs/` file). Register ids in the last column.

**Row count: 188** (118 addresses incl. families counted as one row where the renderer is one and the id is open-ended, 24 admin panes, 5 sections, 41 dialogs/wizards/forms/controls). Every address in `gates/routes.json` (71) has a row. Addresses the code serves that no gate list walks are marked **⚠ unwalked** in the Notes column.

Column key (his §3): L loads · W works as intended · Pu purpose clear · Pe permissions (UI vs server) · Em empty state · Lo loading state · Er error state · In invalid/unexpected input · Nv navigation, back/forward, refresh, deep link, URL stable · Wd widths (1280/768/390/320) · Fb feedback after action · Ac accidental/double action, destructive distinguished · Dc dead or confusing controls.

## A. Addresses

| # | Address | Renderer / owner | Who | L | W | Pu | Pe | Em | Lo | Er | In | Nv | Wd | Fb | Ac | Dc | Notes / register |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A1 | `#/`, `#/home` | `renderHome` | member+ | — | — | — | — | — | — | — | — | — | — | — | — | — | Home: welcome band, quick-nav strip (button 5 must read "Concerns" — §7a state 7), Coming Up, Directorates, Resources, Shout-Outs, Concerns, Instagram; Arrange Your Cards; Edit Coming Up (director) |
| A2 | `#/signin` (also ``, `#`, `#/` signed out) | `renderSignin` | stranger | — | — | — | — | — | — | — | — | — | — | — | — | — | ⚠ unwalked by every gate (exempted); evening tint after 19:00; demo hint only in preview |
| A3 | `#/notice` — blocking state | `renderNotice` | member not yet agreed | — | — | — | — | — | — | — | — | — | — | — | — | — | chrome off; box + button + overlay; only reachable on the local rig (`gapsOwned`) |
| A4 | `#/notice` — agreed state | `renderNotice` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| A5 | `#/account` | `renderAccount` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | profile fields from the registry, photo, password, sign-out, walkthrough |
| A6 | `#/announcements` | `renderAnnouncements` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| A7 | `#/resources` | `renderFinder` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | the finder, 304 items, 16 needs, facets, list/map view |
| A8 | `#/resources/c/<need>` ×16 | `renderFinder` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | 1 of 16 in routes.json |
| A9 | `#/resources/s/<q>` | `renderFinder` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| A10 | `#/resources/f/<filters>` | `renderFinder` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | ⚠ unwalked |
| A11 | `#/events` | `pages/events.js` list | member | — | — | — | — | — | — | — | — | — | — | — | — | — | new router; chips all/past/weekly/types; month/list views |
| A12 | `#/events/past` | `pages/events.js` past | member | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| A13 | `#/events/<id>` | `pages/events.js` one | member | — | — | — | — | — | — | — | — | — | — | — | — | — | details pop-up over the list; `evseed1` in routes.json |
| A14 | weekly view (chip only, no address) | `pages/events.js` weekly | member | — | — | — | — | — | — | — | — | — | — | — | — | — | ⚠ L3: `BSI.pages.events.weekly` exported, `#/events/weekly` → "Event Not Found"; Open Agendas `href="#"` toast-only, Edit Meeting unwired (L5) |
| A15 | `#/area/wellness` | `renderAreaWellness` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | "Director Team" heading (§7a state 4) |
| A16 | `#/area/business` | `renderAreaBusiness` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | two contact cards `c3`, `c12` (§7a state 6) |
| A17 | `#/area/engagement` | `renderAreaEngagement` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| A18 | `#/area/programs` | `renderAreaPrograms` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | workshops list (editable by grant) |
| A19 | `#/area/spill` | `renderArea` (spill) | member | — | — | — | — | — | — | — | — | — | — | — | — | — | SPILL desk for the Response Coordinator |
| A20 | `#/area/executive` | `renderArea` (executive) | member | — | — | — | — | — | — | — | — | — | — | — | — | — | "Your Executive Team" (§7a state 3) |
| A21 | `#/module/style-guide` | `renderModule` external | member | — | — | — | — | — | — | — | — | — | — | — | — | — | button out to style.badgersupports.org |
| A22 | `#/module/skills-guide` | `renderSkills` (module-skills.js) | member | — | — | — | — | — | — | — | — | — | — | — | — | — | gated content via `moduleContent`; own hash fragments `#m/…` |
| A23 | `#/module/links` | `renderLinks` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | board/list view pref; five `spill-*` links (§7a state 2); hidden links stay searchable (L20) |
| A24 | `#/module/people` | `renderDirectory` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | People / Need Finder rows incl. `c14`–`c16` (§7a state 2); search box |
| A25 | `#/module/programs-playbook` | `renderModule` soon | member | — | — | — | — | — | — | — | — | — | — | — | — | — | renders Page Not Found by design; ⚠ hidden |
| A26 | `#/module/competencies` | soon | member | — | — | — | — | — | — | — | — | — | — | — | — | — | Page Not Found by design; ⚠ unwalked |
| A27 | `#/module/training` | `renderTrainingHub` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | ring + path; badge count in nav |
| A28 | `#/module/bizdev` | soon | member | — | — | — | — | — | — | — | — | — | — | — | — | — | Page Not Found by design |
| A29 | `#/module/governance` | soon | member | — | — | — | — | — | — | — | — | — | — | — | — | — | Page Not Found by design |
| A30 | `#/module/resources` | redirect → `#/resources` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | `routeGate` |
| A31 | `#/module/compliance` | `renderTrack` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | gated content |
| A32 | `#/module/compliance/<mod>` ×8 | `renderTrackModule` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | step player with quiz; 2 of 8 in routes.json; ⚠ six unwalked; sub-nav lists "Overview" twice (WORK.md) |
| A33 | `#/module/compliance/acknowledge` | `renderAck` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | ⚠ unwalked; typed-name acknowledgement (`progress.note`) |
| A34 | `#/module/phishing` | soon + hidden + gated | member | — | — | — | — | — | — | — | — | — | — | — | — | — | Page Not Found by design; ⚠ unwalked |
| A35 | `#/module/report` | `renderReport` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | Concerns page (renamed from Report a Concern) |
| A36 | `#/module/workshop-guide` | external | member | — | — | — | — | — | — | — | — | — | — | — | — | — | ⚠ unwalked; button to a Google Sheet |
| A37 | `#/module/workshop-request` | external | member | — | — | — | — | — | — | — | — | — | — | — | — | — | ⚠ unwalked |
| A38 | `#/module/workshops-view` | external | member | — | — | — | — | — | — | — | — | — | — | — | — | — | ⚠ unwalked |
| A39 | `#/module/craft-nights` | external | member | — | — | — | — | — | — | — | — | — | — | — | — | — | ⚠ unwalked |
| A40 | `#/module/initiatives` | `renderInitiatives` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | hidden; transcribed public copy (`data-nostamp`) |
| A41 | `#/module/jobaids` | `renderJobAids` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | Quick Reference; "Open Payroll" literal href (L32) |
| A42 | `#/module/jobaids/<aid>` ×5 | `renderAid` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | ⚠ unwalked; calculators (billable, hours) |
| A43 | `#/module/shoutouts` | `renderShoutouts` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | post form + wall |
| A44 | `#/module/help` | `renderHelp` | member (+director half) | member | — | — | — | — | — | — | — | — | — | — | — | — | Open Payroll button new tab (§7a state 5); Start Tour |
| A45 | `#/module/help/<section>` ×7, `/tour` | `renderHelp` scroll / walk | member | — | — | — | — | — | — | — | — | — | — | — | — | — | ⚠ unwalked |
| A46 | `#/module/legal` | `renderLegal` | **stranger** or member | — | — | — | — | — | — | — | — | — | — | — | — | — | the one public page; ~20 screens; live copy from `noticeDoc` |
| A47 | `#/module/legal/<section>` ×41 | `renderLegal` scroll | stranger/member | — | — | — | — | — | — | — | — | — | — | — | — | — | routes.json's `/a11y` is not a section id |
| A48 | `#/module/ai-policy` (+`/<s>` ×6) | `renderNoticeDocPage` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | sign control above the document; gated content |
| A49 | `#/module/spill-ai-policy` (+`/<s>` ×6) | `renderNoticeDocPage` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| A50 | `#/module/changelog` | `renderChangelog` | director (bounce) | — | — | — | — | — | — | — | — | — | — | — | — | — | `adminOnly` read by nothing but the renderer; indexed for members (L20) |
| A51 | `#/module/design-system` | `renderDesignSystem` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | hidden; live swatches; `--evT-*`/`--evR-*` declared nowhere (L15) |
| A52 | `#/module/wellness-practice` | not in registry → Page Not Found | — | — | — | — | — | — | — | — | — | — | — | — | — | — | in routes.json and editable.mjs (L2) |
| A53 | `#/module/<unknown>` | Page Not Found card | member | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| A54 | `#/person/<email>` | `renderPerson` | member | — | — | — | — | — | — | — | — | — | — | — | — | — | email in the URL / browser history (PRIV) |
| A55 | `#/admin` | `adminSection(first)` | director | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| A56 | `#/admin/section/<gid>` ×5 | `adminSection` | director | — | — | — | — | — | — | — | — | — | — | — | — | — | people · training · events · content · system |
| A57 | `#/links`, `#/people`, `#/training` | `renderNotFound` | — | — | — | — | — | — | — | — | — | — | — | — | — | — | in routes.json as "aliases" — they are not (L2) |
| A58 | `#/404`, `#/<unknown>` | `renderNotFound` | any | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| A59 | `#/admin/eventtags`, `/add`, `/permissions`, `/yearsetup-new`, `/addperson/<email>` | redirects | director | — | — | — | — | — | — | — | — | — | — | — | — | — | `redirectRoute` (replace, not push) |
| A60 | bare `#<id>` fragments | intercepted jumps | any | — | — | — | — | — | — | — | — | — | — | — | — | — | jump lists, skip link |

## B. Admin panes (`#/admin/<id>`)

| # | Pane | Renderer | Tile visible to | Server tier of its actions | L | W | Pu | Pe | Em | Lo | Er | In | Nv | Wd | Fb | Ac | Dc | Notes / register |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B1 | `signin` Sign-In Activity | `adminSignin` | director | `adminSignins` admin; IPs `super` + password | — | — | — | — | — | — | — | — | — | — | — | — | — | unscoped for a director (ADMIN-FIX-1 note) |
| B2 | `backup` Restore Points and Downloads | `adminBackup` | super only (UI) | `siteVersions`/`adminSnapshotSite`/`adminRollbackSite` super; training CSV admin | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| B3 | `people` People | `adminPeople` | director | `adminRoster` admin; export admin | — | — | — | — | — | — | — | — | — | — | — | — | — | roster rows, role filter, export |
| B4 | `import` Import Roster | `adminImport` | super only (UI) | `adminImportPeople` **admin** | — | — | — | — | — | — | — | — | — | — | — | — | — | UI-only restriction, recorded as deliberate (WORK.md) |
| B5 | `addperson` Add an Account | `adminAddPerson` | director | `adminImportPeople` admin | — | — | — | — | — | — | — | — | — | — | — | — | — | wizard + full form; `adminFieldValues` dropdowns |
| B6 | `tidy` Tidy the Roster | `adminTidy` | super only | `adminTidyRoster` super | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| B7 | `yearsetup` Start of Year | `adminYearSheets` | super only | `yearSetup`, `adminMarkYearSetup` super; six importers | — | — | — | — | — | — | — | — | — | — | — | — | — | ✨ wizard flag |
| B8 | `training` Training Items | `adminTraining` | director | plan/add/delete admin | — | — | — | — | — | — | — | — | — | — | — | — | — | ✨ four-step wizard; **SEC-001** (`__proto__`) |
| B9 | `trainingrecords` Training Records | `adminTrainingRecords` | director | matrix/CSV admin | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| B10 | `person` (hidden) Individual Account | `adminOnePerson` | director | tier/grants/area/alias/merge super; reset/active admin | — | — | — | — | — | — | — | — | — | — | — | — | — | **AUTH-001** reset code |
| B11 | `announce` Announcements | `adminAnnounce` | director | post/delete admin (+grant) | — | — | — | — | — | — | — | — | — | — | — | — | — | Drive-link images only |
| B12 | `links` Link Addresses | `adminLinks` | director | `adminSaveLinks` admin (+grant); hide super | — | — | — | — | — | — | — | — | — | — | — | — | — | **DATA-002** wholesale copy |
| B13 | `contacts` People Finder | `adminContacts` | super only (UI) | `adminSaveContacts` **admin** (+grant) | — | — | — | — | — | — | — | — | — | — | — | — | — | **DATA-002**; UI-only restriction |
| B14 | `resources` Resources | `adminResources` | director | save/import/csv/rollback admin (+grant) | — | — | — | — | — | — | — | — | — | — | — | — | — | 45-column CSV round trip; L10 no formula escaping |
| B15 | `notice` Privacy Notice and Terms | `adminNotice` | director | save/versions/status/csv/doc-csv/import admin; adopt **super** | — | — | — | — | — | — | — | — | — | — | — | — | — | L27 adopt button |
| B16 | `areapages` (signpost → `#/home`) | — | director | — | — | — | — | — | — | — | — | — | — | — | — | — | — | hidden by `blocks.hidden` on the live site (L26, DBGIT-1) |
| B17 | `trainingcontent` (signpost → compliance) | — | director | — | — | — | — | — | — | — | — | — | — | — | — | — | — | hidden by `blocks.hidden` (L26) |
| B18 | `events` Events | `adminEventsScreen("events")` | director | save/full/hide/duplicate/purge admin | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| B19 | `eventweekly` Weekly Meetings | `adminEventsScreen("weekly")` | director | `adminSaveWeeklyMeeting` admin | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| B20 | `eventtypes` Event Types | `adminEventsScreen("types")` | director | add admin; taxonomies save **super** | — | — | — | — | — | — | — | — | — | — | — | — | — | L31 taxonomy split |
| B21 | `eventroles` Event Roles | `adminEventsScreen("roles")` | director | add admin; save super | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| B22 | `eventsfile` Bulk Add | `adminEventsScreen("bulk")` | super only | csv/import **super**; versions/rollback admin | — | — | — | — | — | — | — | — | — | — | — | — | — | workbook 4 sheets |
| B23 | `editlog` Change History | `adminEditLog` | director | `adminEdits`/`adminEditsCsv` admin | — | — | — | — | — | — | — | — | — | — | — | — | — | filters; 5,000-row CSV (AUD-001) |
| B24 | `changelog` (signpost → module) | — | director | — | — | — | — | — | — | — | — | — | — | — | — | — | — | |

## C. Dialogs, wizards, forms, tables, searches, filters, major controls

| # | Control | Where | Kind | L | W | Pu | Pe | Em | Lo | Er | In | Nv | Wd | Fb | Ac | Dc | Notes / register |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| C1 | Sign-in form (`#in-user`, `#in-pass`, remember, forgot) | A2 | form | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C2 | Starting-password prompt `#pw-dlg` | after sign-in | native dialog | — | — | — | — | — | — | — | — | — | — | — | — | — | `data-route-safe` |
| C3 | Notice agree control (box + button + overlay) | A3, A48, A49 | form | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C4 | First-run walkthrough `#spot-ov` | Home after first sign-in; Help; Account | hand-rolled overlay | — | — | — | — | — | — | — | — | — | — | — | — | — | not a `<dialog>` (L18) |
| C5 | Search overlay `#search-ov` (`/`) | header | hand-rolled overlay | — | — | — | — | — | — | — | — | — | — | — | — | — | not a `<dialog>`; indexes changelog for members (L20) |
| C6 | Pop-up `#popup-ov` (announcement pop-ups) | any | hand-rolled overlay | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C7 | Announcement banner `#ann-banner` | any | status | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C8 | Toast `#toast` | any | live region | — | — | — | — | — | — | — | — | — | — | — | — | — | replaces, does not queue |
| C9 | Header nav + More menu + count badges + profile pill + search button | shell | nav | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C10 | Sub-nav (areas / area modules / track modules / admin) | shell | nav | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C11 | Footer (legal link "Privacy, Terms & Accessibility") | shell | nav | — | — | — | — | — | — | — | — | — | — | — | — | — | §7a state 1 |
| C12 | Edit button `#btn-edit` + editor toolbars/panels | super, every page | editor | — | — | — | — | — | — | — | — | — | — | — | — | — | server accepts `adminSaveOverrides` at `admin` (AUTH-003) |
| C13 | Arrange Your Cards `#arr-ov` (list + ✨ wizard) | Home | native dialog + hand-rolled wizard | — | — | — | — | — | — | — | — | — | — | — | — | — | `savePrefObject homeLayout` |
| C14 | Edit Coming Up `#evc-ov` | Home (director) | native dialog | — | — | — | — | — | — | — | — | — | — | — | — | — | `adminSaveHomeEvents` |
| C15 | Post shoutout (page form + Home dialog) | A43, A1 | form | — | — | — | — | — | — | — | — | — | — | — | — | — | `postShoutout` tier user, 200-char cap server vs 400 client |
| C16 | Resource Finder search + facet panel + topic rail + list/map | A7 | search/filter | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C17 | People search | A24 | filter | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C18 | Events chips / month grid / list / details pop-up / sign-up / not-interested / add to calendar | A11 | controls | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C19 | Events form (pop-up editor) + ✨ seven-step wizard | A11 director | form/wizard | — | — | — | — | — | — | — | — | — | — | — | — | — | `baseRev` |
| C20 | Weekly meeting editor | B19 | form | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C21 | Events bulk add (workbook download / check / apply) | B22 | import | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C22 | Event types / roles add + taxonomy save | B20, B21 | form | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C23 | Training path + module step player + quiz | A27, A31, A32 | flow | — | — | — | — | — | — | — | — | — | — | — | — | — | device-held progress |
| C24 | Acknowledgement (typed name) | A33 | form | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C25 | Skills Guide lessons + completion | A22 | flow | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C26 | Training Items list + ✨ four-step wizard + Active/Inactive pop-up | B8 | wizard/form | — | — | — | — | — | — | — | — | — | — | — | — | — | SEC-001 |
| C27 | Assign training wizard (review names people) | B8 | wizard | — | — | — | — | — | — | — | — | — | — | — | — | — | SEC-001 |
| C28 | Training Records tiles + matrix + CSV | B9 | table/report | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C29 | Roster list + role filter + export | B3 | table | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C30 | Roster import (dry run → tick → apply) | B4 | import | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C31 | Add an Account (wizard + full form) | B5 | wizard/form | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C32 | One person: fields, tier, active, area, grants, aliases, reset password, merge, assign training | B10 | form(s) | — | — | — | — | — | — | — | — | — | — | — | — | — | AUTH-001 |
| C33 | Tidy the Roster (preview → apply) | B6 | import-shaped | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C34 | Start of Year: six sheets download/upload, ticks | B7 | wizard | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C35 | Announcements composer (banner/pop-up/note, Drive image) | B11 | form | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C36 | Links editor (registry rows, hide) | B12 | table/form | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C37 | People Finder editor (needs, match words, people/external) | B13 | table/form | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C38 | Resources editor (pop-up per row, hidden switch) + CSV import/export + rollback | B14 | table/form/import | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C39 | Notice editor (per-field, material switch, versions, status, two CSVs, adopt) | B15 | form/import | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C40 | Restore points (snapshot, preview, restore), training history download, rate meter | B2 | controls | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C41 | Edit log filters + CSV | B23 | filter/report | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C42 | Sign-in log + reveal IPs (password) | B1 | table | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C43 | Admin search (`#adm-search-in`) | every admin screen | search | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C44 | SPILL desk links (view / super editor) | A19 | controls | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C45 | Area own-cards editor (`AREA_OWN_CARDS = false`, hidden) | areas | form | — | — | — | — | — | — | — | — | — | — | — | — | — | server still accepts `adminSaveArea` (SEC-007) |
| C46 | Quiz editor (`adminSaveQuiz`) | in-page on the track | form | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C47 | Photo picker / crop (`pickPhoto`) | account, editor, events, announcements | control | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C48 | Wall of Support notes (`wallNotes`) | ? (renderer to locate) | display | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C49 | Workshops list editor (Programs page, grant) | A18 | form | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C50 | Payroll / hours calculators | A42 | controls | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C51 | Instagram embed | A1 | third party | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C52 | Sign-out | A5 / header | control | — | — | — | — | — | — | — | — | — | — | — | — | — | server-side `forget` |
| C53 | Change password (own) | A5 | form | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C54 | Remember me / resume | A2 | control | — | — | — | — | — | — | — | — | — | — | — | — | — | AUTH-002 |
| C55 | Skip link | shell | a11y | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C56 | Print styles | every page | a11y/design | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C57 | Evening tint | A2 | design | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C58 | Demo banner / Reset Demo Data | preview only | demo | — | — | — | — | — | — | — | — | — | — | — | — | — | stripped from the published bundle |
| C59 | Count badges (Training, Events "new since") | nav | status | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C60 | Not-interested chip / restore | A11 | control | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C61 | Add-to-calendar (.ics) | A11/A13 | control | — | — | — | — | — | — | — | — | — | — | — | — | — | |
| C62 | Edit Meeting (unwired) / Open Agendas (`href="#"`) | A14 | dead controls | — | — | — | — | — | — | — | — | — | — | — | — | — | L5 |
| C63 | "Show Me Around" Home spotlight (unreachable by ruling) | Home | dead by ruling | — | — | — | — | — | — | — | — | — | — | — | — | — | DECISIONS 14 Aug |
| C64 | Editor "Hidden text" finder (copy-index) | editor | control | — | — | — | — | — | — | — | — | — | — | — | — | — | |
