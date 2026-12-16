# Badger Supports Intranet — Changelog

Substantive release history through the first production launch on 2026-08-20.

**Status:** Proposed changelog. Updating the live Changes and Versions page is a separate implementation step.

## Versioning

Public versions represent substantive releases rather than every package, deployment, or internal build.

- `0.x.0` — pre-launch feature milestones.
- `1.0.0` — first production release.
- After launch, increment the **minor** version for substantive new functionality and the **patch** version for fixes or maintenance releases.
- Use a new **major** version only for an intentionally breaking change to established behavior, data contracts, or core workflows.
- Routine deployments that do not constitute a meaningful release do not receive a new public version.

## How to maintain this changelog

Update this file only when a substantive release is ready to be treated as a public version. Do not create a version for every commit, package, deployment, copy change, or internal checkpoint.

For each new release:

1. **Choose the version number based on the release type.**
   - `PATCH` (`1.0.1`) — fixes, maintenance, reliability, performance, accessibility, or small corrections that do not add a substantial new workflow.
   - `MINOR` (`1.1.0`) — substantive new functionality, a new workflow, a major page or administrative capability, or a coordinated group of improvements worth communicating as one release.
   - `MAJOR` (`2.0.0`) — an intentionally breaking change to an established workflow, data contract, permission model, or other behavior that requires users or administrators to adapt.
   - If several changes ship together, assign one version based on the most significant change in the release.

2. **Use the date the release reaches production.** Use `YYYY-MM-DD`. If development spans multiple days, keep those dates out of the version heading unless they are necessary to explain the release.

3. **Write a short factual scope title.** Name the principal systems or workflows changed. Avoid slogans, narrative titles, morale framing, or descriptions of the development process.

4. **Record only completed or currently known release information under the applicable headings:**
   - **Member-facing changes** — behavior, pages, tools, content, or workflows that ordinary signed-in users can see or use.
   - **Director and administrator changes** — administration, permissions, configuration, reporting, imports, management workflows, or other privileged functionality.
   - **Fixes** — defects, regressions, performance problems, accessibility issues, data-handling errors, or incorrect behavior corrected in the release.
   - **Known issues** — unresolved problems that remain present in the released version. Remove an issue from this section when it is fixed and record the fix in the release that resolves it.

5. **Use one concrete change per bullet.** Start with a direct verb such as `Added`, `Rebuilt`, `Changed`, `Removed`, `Reduced`, `Corrected`, or `Fixed`. State what changed and, when useful, include a measurable result such as counts, timings, affected records, or size reductions.

6. **Do not use the changelog as a development diary.** Exclude commit history, debugging narratives, inferred intent, reconstruction notes, who worked hardest, packaging-only checkpoints, and routine implementation details unless they materially affect the released product.

7. **Update the release index and summary counts when a new public version is added.** The detailed entries should demonstrate the amount of work; do not create additional version numbers simply to make the release history appear larger.

8. **Preserve internal build identifiers separately when needed.** Git tags, deployment IDs, package numbers, or other technical identifiers may remain in engineering records without becoming public changelog versions.

Recommended release template:

```markdown
## v1.1.0 — Short factual scope title

2026-09-15

### Member-facing changes

- Added ...

### Director and administrator changes

- Added ...

### Fixes

- Fixed ...

### Known issues

- ...
```

Omit any category that has no entries.

## Scope summary

- **8 release milestones** from initial development through v1.0.0.
- **78 member-facing changes** documented across the release history.
- **62 director and administrator changes** documented across the release history.
- **65 fixes** documented across the release history.

---

## Release index

| Version | Date | Scope | Member | Admin | Fixes | Open |
|---|---|---|---:|---:|---:|---:|
| **v1.0.0** | 2026-08-20 | Go-live | 2 | 1 |  | 4 |
| **v0.7.0** | 2026-08-02 to 2026-08-20 | Directorate pages, Events, Training, Links, Resources, Reporting, and performance | 18 | 15 | 18 | 3 |
| **v0.6.0** | 2026-08-02 | Account merge and Listening & Leadership training | 6 | 5 | 4 | 2 |
| **v0.5.0** | 2026-07-30 | Authentication, onboarding, roster administration, and audit logging | 6 | 5 | 6 | 2 |
| **v0.4.0** | 2026-07-28 to 2026-07-29 | Resources, compliance rebuild, packaging, and training editing | 14 | 10 | 15 | 1 |
| **v0.3.0** | 2026-07-27 | Events and directorate administration | 9 | 10 | 9 | 1 |
| **v0.2.0** | 2026-07-25 to 2026-07-26 | Compliance training, learning, permissions, and design system | 18 | 10 | 13 | 2 |
| **v0.1.0** | Before 2026-07-25 | Foundation | 5 | 6 |  |  |

---

## Release history

## v1.0.0 — Go-live

2026-08-20

### Member-facing changes

- Released the intranet at `home.badgersupports.org`.
- Added sign-in with either Badger Supports address and server-side restriction of sign-in traffic to the United States.

### Director and administrator changes

- Prepared the go-live handover package.

### Known issues

- 39 visible-string keys are emitted from more than one location; editing one key can affect another. The permanent re-key has not run.
- The three rebuilt Events administration screens contain 78 fixed wording keys that were editable in the screens they replaced.
- The event-role migration has not run. Setup, Teardown, Supplies, and Greeter remain hidden on existing events instead of being migrated to General Help.
- The Phishing and Listening and Leadership training cards remain hidden pending content updates.

---

## v0.7.0 — Directorate pages, Events, Training, Links, Resources, Reporting, and performance

2026-08-02 to 2026-08-20

### Member-facing changes

- Added dedicated pages for Wellness & Support, Business Development, Engagement, Programs, and Executive, each using its directorate color and fully expanded content.
- Made Executive leadership names, roles, and addresses roster-driven so leadership handoffs require roster updates rather than page edits.
- Added the Wall of Support as a native intranet component; the source sheet's Show field controls note visibility.
- Rebuilt Links as a board that prioritizes the member's directorate, groups links by directorate color, and places links behind alphabetical toggles. The page was reduced from 73 short links to 27 displayed items.
- Rebuilt Resources with a one-row search bar, topic rail, floating filters, side-by-side map, and 304 resource records.
- Rebuilt Events with a month calendar, upcoming-events rail, event-type colors, weekly meetings, and event-detail views.
- Replaced the three-route Reporting a Concern picker with one reporting form and two reader-visibility explanations.
- Rebuilt the Programs page around the program diary and four workshops presented in a pop-up.
- Rebuilt Home with a welcome banner, rearrangeable cards, Coming Up picker, guided tour, and inline shoutout submission.
- Rewrote the sign-in page after the UW Office of Cybersecurity phishing flag; added the Badger Supports Password label, emphasized security language, and collapsed help text.
- Replaced Privacy, Terms, and Accessibility content with the organization's 22-section notice, transcribed from the source.
- Published the AI Use Policy in the intranet, assigned it as training, and added Phishing training.
- Changed announcements to expand through a View announcement control and display the author name.
- Reduced the sign-in path by 680 KB and 18 round trips; shell paint was approximately 0.5 seconds in the recorded test.
- Rewrote 1,960 wording entries and removed helper text across the site.
- Removed dead-end states from site search.
- Replaced `Loading` text with skeleton placeholders that match the pending content layout.
- Reduced logo asset size from 256 KB to 59 KB and added a visible loading hand during sign-in.

### Director and administrator changes

- Rebuilt Admin as a 22-pane side-rail interface and removed the landing page and count bubbles.
- Rebuilt Training into Training Items and Training Records. Training items display as read-only rows with an edit workflow and support an illustration, color, owner, order, and optional flag.
- Added an assignment workflow that previews who will gain, lose, or retain a training assignment before changes are applied.
- Added per-person training pop-ups with assignment reasons and a Training Records view with four computed metrics and one row per person.
- Enabled removal of all visible training requirements, including built-in requirements.
- Added Events administration for Bulk Add, event colors, event types, event roles, and weekly meetings.
- Added workshop creation from the Programs page; workshops are hidden instead of deleted, and the server rejects saves that would leave no workshop visible.
- Added a sixth assignable director permission.
- Added super-admin controls for resource cards and for link visibility, ownership, and display names.
- Added image replacement by approved Google or Badger Supports URL; 13 site images were moved to Drive-hosted sources.
- Added legal-notice versioning, director preview, export, and editing/published states.
- Added permanent aliases for renamed wording keys so saved wording persists across rebuilds.
- Added a wording finder for text that appears only in dialogs, warnings, and collapsed sections.
- Added a copy-review spreadsheet exporter.
- Added 12-month sign-in-log retention with automatic trimming.

### Fixes

- Resolved hairline rendering on round pencil and icon buttons caused by duplicate stylesheet declarations 1,300 lines apart.
- Resolved month-calendar full-screen lightbox styling caused by a two-letter class-name collision.
- Corrected the Home search field from a 340px field inside a 1072px bar.
- Repaired 11 broken images.
- Fixed two photo-upload paths that could lose data.
- Fixed saved wording reverting by merging both save paths instead of replacing stored data.
- Separated a wording key that was shared by five Skills Guide lessons and caused cross-lesson edits.
- Corrected one failing link-contrast case and reduced 21 undersized text instances to 5.
- Fixed directorate link colors that could inherit Executive red when a card had a color but no text color.
- Fixed an external contact rendering as `No One Assigned` despite an assigned record.
- Corrected three shared-contact-row elements that were below the site's minimum text size.
- Changed the Organization Advisor row to resolve to the Alumni Advisor from the roster when no organization advisor is named.
- Fixed event import errors and support for spreadsheet-formatted time values.
- Fixed image-slot rendering that could produce a black rectangle without an error.
- Fixed a deployment skip rule that could incorrectly prevent a site build.
- Updated site-wide search for the current links-file structure and prevented untitled links from being indexed.
- Fixed training-requirement removal so it no longer creates residual records.
- Stopped training uploads from reading four unused roster columns.

### Known issues

- The three rebuilt Events administration screens contain 78 fixed wording keys that were editable in the screens they replaced.
- The event-role migration has not run. Setup, Teardown, Supplies, and Greeter remain hidden on existing events instead of being migrated to General Help.
- The Phishing and Listening and Leadership training cards remain hidden pending content updates.

---

## v0.6.0 — Account merge and Listening & Leadership training

2026-08-02

### Member-facing changes

- Added sign-in with either Badger Supports address to the same account, including account merging while preserving the previous address as a valid sign-in.
- Added optional Listening and Leadership Competencies training by combining the 2024 listening and leadership guides into one organization-wide track.
- Changed optional training so module completion does not require every check to be correct; explanations remain available and attempts are unlimited.
- Added a dedicated training-completion page with typed-name acknowledgment and recorded-name display.
- Fixed Back and Next navigation across all training steps; four steps had opened a broken tab instead of advancing.
- Removed the compliance-training note describing the source of its wording.

### Director and administrator changes

- Consolidated each person's details, account, permission, and training into one administration screen.
- Added inline editing through a pencil control beside each editable person value.
- Added account merging that fills blank fields, combines permissions, and moves progress only when the retained account has no existing answer.
- Added expected graduation, weekly hours, and PSG to person records.
- Removed the incomplete `Facilitation basics` requirement and retained the ability to add scoped requirements with due dates from Admin.

### Fixes

- Fixed training paragraphs splitting inside URLs and breaking Back and Next navigation.
- Fixed nested links that closed early and consumed following content.
- Fixed expected-graduation rendering by sending the field through both backend paths.
- Separated permission checks for three actions that had been evaluated through one shared rule.

### Known issues

- The completion badge for optional training is approved but not implemented.
- Twenty-one additional Listening and Leadership skills and nine checks are written but not implemented.

---

## v0.5.0 — Authentication, onboarding, roster administration, and audit logging

2026-07-30

### Member-facing changes

- Rebuilt sign-in with server-side password validation and cross-device persistent sessions.
- Added a Help page linked from the bottom of every page.
- Added a five-step first-sign-in walkthrough that can be skipped and reopened.
- Changed training contacts to resolve by role rather than by a named person.
- Added directorate-card content summaries on Home, reducing access to the Skills Guide from two clicks to one.
- Improved page-load performance; the recorded Skills Guide load time decreased from approximately 20 seconds to under 0.5 seconds.

### Director and administrator changes

- Added full-roster upload from one file with old/new value comparison and per-row approval.
- Added single-person creation and correction without a roster re-upload.
- Added a 14-step start-of-year checklist in four groups with direct links to the relevant screens and an annual July reset.
- Added a searchable, spreadsheet-exportable audit log recording actor, time, change, and prior value.
- Moved named contact configuration into Admin rather than training content.

### Fixes

- Added support for seven roster graduation-year formats.
- Stopped storing four unused training columns from the roster.
- Separated the two numeric formats stored in the payroll column by value type rather than column heading.
- Fixed an admin badge count that displayed 141 for a 41-person roster because first digits were being summed.
- Fixed campus Wi-Fi sign-ins that could lock out users sharing an IP address.
- Fixed contact-list saves dropping the identifier referenced by other pages.

### Known issues

- Backup and restore is not implemented.
- `home.badgersupports.org` still requires DNS routing to the site.

---

## v0.4.0 — Resources, compliance rebuild, packaging, and training editing

2026-07-28 to 2026-07-29

### Member-facing changes

- Expanded the Resources page from 50 to 92 records, including campus services, Madison agencies, 21 food pantries, and national crisis lines.
- Added resource filters for cost, confidentiality, in-person availability, and campus location, with result counts displayed before selection.
- Pinned crisis numbers above filtering so they remain visible regardless of filter state.
- Expanded resource search to descriptions and phone numbers in addition to names.
- Added preferred-name display across the directory, profiles, contact cards, and shoutouts while retaining roster names on profiles for payroll matching.
- Added five compliance-training sections covering advisors, name tags, consensual relationships, the ASM logo and disclaimer, and the SAC strike system.
- Reworded 16 sections to match the newer source draft.
- Removed 11 sections designated for in-person instruction from the site.
- Standardized quick-check structure and added explanations for incorrect answers.
- Updated all 64 compliance-training sections to match the author's final draft with no recorded wording differences.
- Merged two sections, reworded five sections, and added four links. One section remained withheld pending a contact detail.
- Restored the author's two-column reference as a table after it had been flattened into 24 stacked sentences.
- Added image and caption support to training sections.
- Expanded the training quick checks to 31 questions.

### Director and administrator changes

- Added Admin → Resources editing for individual records and full-table CSV export/import.
- Added import previews showing added, changed, and removed records, including field-level changes and row-specific validation errors.
- Changed resource persistence so saved data overrides the packaged resource list without requiring redeployment.
- Moved the resource workbook ID from site files to a backend Script Property and changed Admin to accept the workbook address.
- Created the handover package; no member- or director-facing site behavior changed in this version.
- Added a three-command workflow for importing a new training draft instead of manually retyping content.
- Verified 62 training sections against the source file with no recorded wording differences.
- Added inline training-text editing. Edited sections display `Revised by the organisation`; Reset restores the source text and removes the revision label.
- Added full quick-check editing for questions, options, explanations, correct answer, and order.
- Changed member-preview mode so quiz previews do not write progress records.

### Fixes

- Separated opening hours from web-address fields for three resources and added `24/7` display to crisis-line records.
- Removed `Learn More: Here` remnants from 16 descriptions and retained the associated links on resource cards.
- Moved 10 phone numbers from description text into dedicated phone fields so they can be searched and tapped.
- Changed package file-list generation to derive from packed contents and validate the result against the exclusion list.
- Added clean-room package validation by unpacking into a new directory and rebuilding.
- Released the package with the build lock cleared to prevent startup blocking.
- Corrected three handover documents: two were one version behind, and one incorrectly described a browser-side permission check as server-side.
- Fixed both quizzes revealing the correct answer after any attempt.
- Changed the correct-answer message from `— this one` to `Correct!`.
- Corrected five source labels that pointed to the wrong location.
- Fixed tables being stripped from saved content.
- Fixed over-length edits being dropped while the save operation reported success.
- Aligned demo content validation with live-site validation.
- Restricted one demo administration action that had been accessible to all users.
- Fixed edited modules serving stale questions until reload.

### Known issues

- The color legend from the source deck remains excluded because it described the author's teaching plan rather than reader-facing content.

---

## v0.3.0 — Events and directorate administration

2026-07-27

### Member-facing changes

- Added an Events tab with upcoming events, help-needed information, and sign-up links.
- Added event shift descriptions, estimated duration, contact information, and first-shift guidance.
- Added Add to calendar downloads and Copy link sharing.
- Added full-event state with gray styling, `Sign-ups full` status, and retained time and location details.
- Added an Events-tab count for events published since the member last opened the tab.
- Added past-event history grouped by academic year.
- Added event-type colors to event cards while retaining text labels for type.
- Kept full and past events gray so event state takes precedence over event type color.
- Added configurable cards and grouped sections to directorate pages.

### Director and administrator changes

- Added publish, edit, duplicate, mark-full, and take-down controls in Admin → Events.
- Added super-admin editing for Event types and Roles, with in-use records protected from deletion and available to hide instead.
- Added 30-day event-photo deletion and Events-pane status for the daily cleanup process.
- Added `super`, `director`, and `member` permission tiers to the Intranet Roster.
- Added an Add an event row to the Events tab for directors, with shortcuts to Events settings and Admin.
- Added six fixed event-type color options in Admin → Events; roles remain uncolored.
- Added editable global labels for `Sign up`, `Add to calendar`, `Copy link`, `Sign-ups full`, `Help wanted`, and `Roles` on event cards.
- Added a notice that permission-tier changes take effect at the user's next sign-in.
- Moved directorate-page editing to each directorate page, with controls for cards, sections, links, and color bands.
- Enforced directorate-page edit scope server-side: directors can edit their own directorate and super admins can edit any directorate.

### Fixes

- Moved enforcement of all three permission tiers to the server; browser-only enforcement had made several live administration panes unreachable.
- Aligned announcement-image size limits between the panel and server so oversized images are rejected rather than silently discarded.
- Replaced the server text-sanitization blocklist with an allowlist matching the browser sanitizer.
- Changed profile-photo lookup on the sign-in path from reading the full image store to reading one cell.
- Set Central Time in `netlify/actions/events.mjs` for Add to calendar generation, removing dependence on an editor setting.
- Moved shoutouts and permission-tier changes from demo-only behavior into the backend.
- Fixed unauthorized shoutout removal attempts so the interface reports that the shoutout cannot be removed.
- Standardized Events terminology to `Event types` and `Roles`; retired `Event tags`, `help-wanted tags`, and `work tags`.
- Added a version index to the Changes page.

### Known issues

- The Events new-item count remains browser-specific, so a second device can show events already read on another device.

---

## v0.2.0 — Compliance training, learning, permissions, and design system

2026-07-25 to 2026-07-26

### Member-facing changes

- Added the first compliance-training implementation as eight modules with step-by-step content.
- Added campus resources in a sticky-note layout.
- Added the initial Raise something flow with three reporting routes.
- Updated the compliance track to the 2026-07-25 draft, including four new RSO sections, 11 rewritten sections, and two completed placeholders.
- Added six retrieval steps based on the source lists.
- Placed Announcements and Training side by side on Home.
- Added the Skills Guide with 40 Canva lessons, seven sub-modules, and recorded training progress.
- Added three-question checks to each compliance module, with all three answers required for completion.
- Added status-based training-row colors, button controls, and access to prior academic-year training records.
- Added a shoutout wall and replaced the photo strip with an Instagram feed.
- Added a secondary navigation row for page sections.
- Added `Keep me signed in on this device` using a 30-day token that rotates on each use.
- Published Privacy and Terms pages and linked them from every page.
- Removed the compliance audit layer, including findings, risk labels, and `under review` states.
- Changed citations to reference locations within the intranet rather than source-deck slides.
- Added profile pages for all team members and linked names to profiles.
- Expanded campus-resource search across name, description, and phone number and removed collapsed `show more` content.
- Grouped and colored people by role to match the public team page while retaining text labels with color.

### Director and administrator changes

- Added training assignment by role, directorate, or individual, including deadlines.
- Reorganized Admin into seven route-specific tiles.
- Added graduation dates to roster records.
- Added three permission tiers, with super-admin access across Admin and director access scoped to the assigned directorate.
- Added a super-admin-only Permissions pane and protection against removing the last super admin.
- Added a roster dashboard with active count, graduation-year counts, and term, directorate, and role-level breakdowns.
- Added CSV roster import with documented required/optional headers, preview, and row-level validation errors.
- Added editable training names and descriptions that update across all displays.
- Made `Who to reach out to` editable in Admin and role-based so contact cards follow role handoffs.
- Corrected training requirements so every requirement has a completable path.

### Fixes

- Changed training progress records to academic-year scope with an annual July 1 reset.
- Changed author references to use role titles instead of pronouns.
- Removed smooth scrolling and hover-lift effects.
- Blocked module-backed requirements from being marked complete without completing the module, with checks in both the UI and backend.
- Removed the broken Onboarding reading requirement and linked the style-guide requirement to the style guide.
- Collapsed the Related block and changed step navigation to open at the top of the next step.
- Converted all training email addresses and phone numbers into links.
- Removed 11-click ordering exercises from training.
- Changed long extracted training paragraphs to split at source-defined boundaries without wording changes.
- Added accessibility fixes for disabled-button contrast, inline link targets, 320px reflow, and reduced-motion transitions.
- Standardized site spacing by mapping 324 hand-entered pixel values to one spacing scale and replacing 13 inline styles.
- Corrected section spacing where container gaps had no measurable effect.
- Reduced Admin navigation so all 10 panes fit and changed the mobile menu to wrap instead of hiding Training, My account, and Admin.

### Known issues

- The demo seed contains the real roster and must be replaced with fictional records or kept private before a public repository push.
- The member-facing copy register review is incomplete.

---

## v0.1.0 — Foundation

Before 2026-07-25

### Member-facing changes

- Added server-side sign-in using a `wisc.edu` address and password.
- Added a page for each of the five directorates.
- Added the people directory with team membership, role, and contact information.
- Added the training tracker showing assigned, completed, and outstanding training.
- Added the Skills Guide implementation with self-paced cards and quick checks.

### Director and administrator changes

- Added the initial application shell with the header, navigation, and first page.
- Changed sign-in eligibility from a hand-maintained list to roster-based access, with departed members retained as inactive records.
- Implemented directorate pages from a shared registry rather than five separately coded pages.
- Added the editing layer that allowed directors to change site wording without code changes.
- Changed progress tracking to academic-year scope with a July 1 reset instead of a manually cleared running total.
- Implemented the Skills Guide as a separate module with its own stylesheet and progress records.

---
