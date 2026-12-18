# Field authority and migration map

One owner per field. "Report" means a copy written by the Workbook Sync script from the backend:
editing it changes nothing and the next sync overwrites it.

## People and supporters

| Field | Owner | Flows to | Notes |
|---|---|---|---|
| Name, preferred name, pronouns, current address, aliases, account active | Intranet | SPILL (account feed, sign-in) → Supporters (Portal), Roster (Portal) | not editable in SPILL; the portal links to the intranet |
| Stable person id | Intranet `people.subject` (added by the patch) | SPILL `people.intranet_subject` | an address change keeps the same SPILL person, SSID and history |
| SPILL roles (six labels) | Intranet `spillRole` | SPILL (what each role can do, and a master admin's changes) | a role's confidential permissions need confirmation in SPILL |
| Permanent SSID | SPILL (issued at activation; legacy SSIDs imported once) | Supporters (Portal), Roster (Portal) | never reused; counter carried forward from the workbook |
| Activation decision | SPILL — Membership Coordinator | readiness label back to the intranet (display only) | a checkbox in a sheet is not evidence |
| Annual status, availability | SPILL (supporter sets availability) | reports | year rows are appended, never rewritten |
| Training attendance | Membership & Roster › **Training Check-In** (input) | readiness event → SPILL | stays a workbook input |
| Application, agreement, RRR, Coverage & Comfort, Resource Experience, onboarding forms | SPILL (`/apply/`, `/join/`, Portal › My forms); the Administration form tabs still count while the Google Forms stay open | readiness events → SPILL; topic comfort scores; Administration › "(Portal)" form tabs | dated by the submission; counted for the year they happened in. A response keeps the form version it answered |
| Application status, training session, attendance, invite/decline | SPILL — the applicant (session, withdraw) and Membership Coordinator | Backup › Applicants (Portal) | attendance recorded in the portal is training evidence, like a Training Check-In row |
| Practice approval | SPILL (reviewing Response Coordinator) | readiness; Practice (Portal) | |
| SPILL readiness label on the intranet profile | SPILL | intranet `profile.spillStatus` | the only SPILL → intranet write |

## Cases

| Field | Owner | Flows to |
|---|---|---|
| SPILL ID, received time, status, stage, urgency, topics, flag, coordinator | SPILL | Backup › SPILL Cases (Portal) |
| Original and screened text, responses, feedback | SPILL (protected tables) | nowhere else (supporters see their screened text in the portal) |
| Submitter address | SPILL identity store (encrypted) | Identity workbook (restricted), via Identity Sync |
| Assignments, deadlines, decisions, review status | SPILL | Backup › Assignments (Portal) |
| Inbound exceptions | SPILL | Backup › Mail Exceptions (Portal) |
| Resource catalog and publication | Intranet | SPILL snapshot (read-only) |
| Topic → resource-category mapping | SPILL (Response Coordinator) | — |
| Website/email copy, theme, templates, practice scenarios | SPILL (content editors) | — |

## Workbook tabs after the cut-over

| Workbook › tab | Status |
|---|---|
| Administration › Applications, form response tabs | **Input** (unchanged) |
| Administration › Onboarding | Kept; activation/practice checkboxes are retired (ticking them is undone with a pointer to the portal) |
| Backup › Supporters (Portal), Practice (Portal) | **Report** (new) |
| Backup › Applications, Coverage & Comfort, Resource Experience, Onboarding Form (Portal) | **Report** (new): forms filled in on SPILL |
| Backup › Applicants (Portal) | **Report** (new): applications made on SPILL; no SPILL IDs |
| Administration › `_DATA Supporters`, `_DATA Supporter Years`, `_DATA Form Status` | History — frozen at the cut-over, never deleted |
| Administration › Year Reset, Settings | History; the program year is now started in the portal |
| Membership & Roster › Training Check-In | **Input** (unchanged, timestamps kept) |
| Backup › Roster (Portal) | **Report** (new; no SPILL IDs, no case data) |
| Membership & Roster › Roster, Onboarding Status | History — frozen |
| Backup › SPILL Cases (Portal), Assignments (Portal), Mail Exceptions (Portal) | **Report** (new) |
| Confidential Operations › SPILL Operations, Assignment Tracking, `_DATA Spills`, `_DATA Assignments` | History — frozen, protected (warning-only); legacy SPILLer addresses remain here as they were |
| SPILL: Submitter Identity (Restricted) › Identity, Purge Ledger | **New** restricted workbook (Identity Sync) |

The legacy Confidential Operations workbook holds raw SPILLer addresses from before the cut-over. The
new design does not add to them; restricting or archiving that workbook's sharing is an owner decision
(`docs/OPEN-QUESTIONS.md`).

## What migrates, and how

| Legacy | Migrates? | How |
|---|---|---|
| Next Spill Sequence / Spill ID Format | yes | `migrateSequences()` — the new counter starts after the highest legacy ID, same format |
| Next SSID | yes | same; never reused |
| Permanent supporters (`_DATA Supporters`) with current-year status, availability, responses this year, last response | yes | `migrateSupporters()` — linked to intranet accounts; legacy response counts keep the fairness ranking |
| Topic comfort scores | yes, from the source | the Coverage & Comfort form is re-read as readiness events |
| Legacy SPILL case rows and assignments | **no** — kept in the workbook as history | cut over when no legacy SPILL is open |
| Legacy SPILLer addresses | **no** | stay in the legacy workbook only |
| Program year | the portal's current year must match the workbook's | set once (`program_years`) before importing |

The script commands are in `docs/APPS-SCRIPT-INSTALL.md` §C2; the full order is in
`docs/MIGRATION-AND-RECOVERY.md`.

## What can be edited, where, and what still needs code (25 October 2026)

The owner, 24 October 2026: "Everything should be editable". Counts are measured from the code on this date. Every write
below is checked on the server by its permission (`netlify/actions/*.mjs`); hiding a control is never the check. A
permitted, valid **Save publishes** at once (`editor.save`): website words, colours, email templates and forms keep
immutable versions, Restore, per-key conflict checks and an audit row, and an email already queued keeps the version it
was written with. Save Draft still keeps a private draft.

| What | How much | Where it is edited | Permission |
|---|---|---|---|
| Words on every public page and portal screen | 4,813 keys on 23 screens: 4,472 short texts, 266 paragraphs, 34 icons, 27 shown/hidden switches, 8 lists, 3 orders, 3 images | Website & Email › Website; Edit Text on This Page (portal, homepage, response, apply, join, status) | `content.edit`; publishing `content.publish` |
| Links | inside the words: Markdown links in paragraphs and list items (`site/shared/markup.mjs › safeHref`) | as words | as words |
| Pictures | 3 image fields (homepage brand image, the cow, About) and uploaded images (PNG, JPEG or WebP, at most 1.5 MB) | Website & Email › Website, Email Templates | `content.edit` |
| Colours and type | 23 colour tokens on 4 surfaces, contrast-checked before publishing | Website & Email › Colours & Type | `content.edit` / `content.publish` |
| Emails | 42 templates, the blocks every email shares, 5 formats' options | Website & Email › Email Templates | `content.edit` / `content.publish`; test sends `content.test_send` |
| Forms | 4 forms (application, topic, resource, onboarding): questions, wording, order, required or optional | Website & Email › Forms | `content.edit` / `content.publish` |
| Navigation | the top bar's labels, icons and order (`home.nav.order`), and which information pages it shows (`home.nav.<page>.visible`, one switch each, 30 Oct; addresses fixed); the portal's menu labels | Website & Email › Website (Homepage, Portal screens) | `content.edit` |
| Layout | the homepage's section order, shown/hidden switches, optional text emptied to remove it, the Help page's tutorials order and switches | Website & Email › Website | `content.edit` |
| Announcements (banners and pop-ups) | any number, with when and where they show | Operations › Settings › Announcements | `settings.intake` |
| Settings | 48 settings (deadlines, intake, break mode, reminders, mail, roles' permissions…), each with a reason and history | Operations › Settings; Roles & Permissions | each its own `settings.*` permission; roles' permissions master only |
| Practice SPILLs | the practice library | Website & Email › Practices | `practice.library` |
| Resources and training sessions | owned by Connect | in Connect; SPILL never writes them | Connect's |

**Still needs code.** The owner, 30 October 2026: the top-bar switch is built, and the other five gaps stay as built (DECISIONS › *Top-bar switches*).

| Gap | Why it is large | Decision |
|---|---|---|
| Adding or removing an information page, or changing its address | an address is a contract: printed material, emails already sent, redirects (`site/shared/pages.mjs`, `netlify.toml`) | **built 30 Oct**: a "shown in the top bar" switch per page (`home.nav.<page>.visible`), addresses fixed, a hidden page still opens at its address; adding, removing or readdressing a page stays a release |
| The portal's menu structure (which tool sits in which menu) | the menus are tied to permissions and tours (`site/assets/js/portal/shell.js › SECTIONS`, tutorials) | **stays as built**: code; labels are editable |
| Page layouts beyond order and switches (columns, card styles) | layout is CSS shared by every page, with the owner's design rulings | **stays as built**: order and switches only |
| The footer's set of links | the policies and Report a Bug are required on every page | **stays as built**: labels are editable; the set is fixed |
| The brand files (logo, the cow's drawing and motion) | the owner's own files and motion rulings | **stays as built**: files; the three image fields cover swaps |
| New features ("maintainable custom code") | code, reviewed and released | **stays as built**: the repository; Save covers content only |
