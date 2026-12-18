# Queue history — Badger SPILL (moved 10 November 2026)

Moved verbatim from `START-HERE.md`'s queue to keep that file within the line limit `ops/check.mjs` enforces. These items are
live and closed; F's "Completed behavior to protect" still binds every later item. The current record stays `START-HERE.md`.

- **R1. Review fixes from this session's review: live 30 Oct (`bd9cb18`).** Migration 032's text, return paths, the
  banner and `/how/`. Committed with the owner's yes (25 Oct).
- **Q1. The urgent-Today crash (F §1): live 30 Oct.**
- **Q2. Back to the requested page after sign-in (F §2): live 30 Oct.**
- **Q3. State changes, menus and forms (F §3): live 30 Oct.** Live refresh, the phone subnav ⋯ menu, and
  form Send in My forms and /join/ are built: problems shown in view, one Send at a time, failures shown where the
  person is, a lost answer sent again keeps one response (`commandId`), a Send waits for its uploads, and a changed
  form is drawn again with the answers kept. Accept: no blank flash, stale overwrite, duplicate action, jump to the
  top, lost unsent text or invisible focus; the browser never stores SPILL text.
- **Q4. Widths and repeated help (F §4): live 30 Oct.** Three width faults fixed and guarded by
  `test/widths-browser.test.mjs`; a Chromium crawl of all six roles at 320–1280 px and 200% zoom, detail pages and
  case steps included, found no other. Helper-text cuts: `docs/HELPER-TEXT-CUT-PROPOSAL.md`, every row
  approved 30 Oct, to be applied in the next code batch (N2). WebKit was not crawled.
- **Q5. Status contradictions and ownership (F §5): live 30 Oct.** This file is the one current record, held
  to 180 lines by `ops/check.mjs`. Current sync descriptions now say half-hourly by day, while the portal is in use
  (`sync.mjs`, `quiet.mjs › syncGate`); dated logs unchanged; AGENTS.md's five-minute line (P §3) is in another
  session's file. DECISIONS rows added for 79d43d0, Q3 and Q4. Both contracts open with an ownership table. No Connect
  SSO page defect was found, so no Exchange note was written.

## Moved 10 November 2026 — overnight queue clean-up

The entries below were verified complete and moved here verbatim in the overnight queue clean-up of
10 November 2026 (backup of the prior START-HERE with the session handoff,
`Admin/Handoffs/active/SPILL-OVERNIGHT-2026-11-10/backup/`). E1–E4, S2, S3, S5, G1, N1–N5 and W1 were
already recorded live on 30–31 October 2026. N7–N19 were published in the 0.8.0 deploy (commit
`c11c326`, Netlify deploy `6aee361e`, 6 November 2026): every build commit for them is an ancestor of
that commit, checked with `git merge-base`. Where an entry below says "built locally, not published"
or "publication pending", that wording predates the deploy record and stands as the record of its
time. Publication is not activation: no switch, intake, sending or schedule was turned on by it.
N18's design was selected on 3 November and its integrated build recorded on 4 November (DECISIONS).
N19's live identity verification remains the owner's, as its entry says.

- **N19. Operations usability and wizard audit — 5 November 2026:** owner-authorized local build. Sign-in identity consolidation/closed never-used fold, Admin-only addresses, distinct concise recruitment flows, destination-specific announcements, Associate Director response defaults, deployment help, one Testing destination and single-row bug filters. Audit: `docs/WIZARD-AUDIT-2026-11-05.md`. Publication and live identity verification remain owner actions.

- **E1. Exchange route to the website (X Q1): live 30 Oct.** CLAUDE.md and AGENTS.md (one commit) say to
  list `to-spill/` at the start and the end, and to send website tasks to `to-public/` in the README's format, with no
  credentials or identifiers. Public registered `to-public/` on 30 Oct.

- **E2 + S4. One clean generated artifact, then measured loading (X Q2 + P S4): live 30 Oct (overnight run,
  25 Oct).** `npm run build` writes `dist/` (`ops/artifact.mjs`: allowlist, parser-cleaned, names kept, licences kept),
  `npm run check` §9 audits a scratch build for seeded leaks, and netlify.toml publishes `dist/`. Areas load on first
  use (`portal/areas.js`): Today's first load 464 → 210 KiB gzip (local). esbuild, parse5 and acorn are dev
  dependencies and `/dist/` is ignored; the owner took publishing `dist/` with the next deploy (25 Oct). Git history
  scanned on the laptop, clean (25 Oct). Exposure of earlier deploys: accepted by the owner, 30 Oct (`docs/EXPOSURE-CHECKLIST-EARLIER-DEPLOYS.md`).

- **E3. Abuse resistance (X Q3): live 30 Oct (overnight run, 25 Oct).** Six shown gaps closed, each with a
  test that fails on the old code (`test/abuse.test.mjs`; DECISIONS "Abuse resistance"): bounded body reads, a bucket
  for varied public reads, Retry-After, a readable throttled sign-in, no `X-Forwarded-For` in production, and CAPTCHA
  forms that spend the site-wide budget only once solved. No wall before public pages or intake. Netlify rate rule:
  drafted in `docs/NETLIFY-RATE-RULE-DRAFT.md`, live as N1. Crawler contact: Public answered, nothing owed (Exchange `done/`).

- **E4. Forms, notifications and features (X Q4 + S5's feature part): live 30 Oct (overnight run, 25 Oct).**
  `test/one-queue.test.mjs` proves one way out for mail and no Netlify Forms; COMMUNICATIONS-MATRIX lists every
  `enqueue()` call; CONFIGURATION-CHECKLIST › *Netlify features* marks each feature used, configured, available or
  unknown, with evidence. Nothing enabled, no tracking script. Unknowns need the Netlify UI (plan, previews, analytics).

- **S2. Bounded public refresh (P S2): live 30 Oct (overnight run, 25 Oct).** Public answers are cached at most 30 minutes
  across browser and CDN (about six today), purged on publish; a page showing built-in text says so. Footers now say *Funded
  in part by the Associated Students of Madison*, never when the words changed (owner, 30 Oct; DECISIONS).
  Refresh Now (`public.refresh`, `content.publish`) purges and fetches Connect's resources. Private routes stay `no-store`,
  tested. Connect resource edits arrive with the sync; a change signal is asked in Exchange `SPILL-RESOURCE-CHANGE-SIGNAL`.

- **S3. Autonomous delivery and approval (P S3): live 30 Oct (overnight run, 25 Oct).** Retries capped at 30
  minutes per stage (`RETRY_CAP_MINUTES`); unknown outcomes reconciled, never resent; one email per trigger. Every
  preview-first send carries the preview's fingerprint, and a change in recipients, template or words since refuses
  it (`mail.preview_changed`); a send without one still runs (owner, 25 Oct). Timers and sending stay the owner's.
  Connect event contracts: Exchange `SPILL-NOTIFICATION-EVENTS-2026-10-30`, sent 30 Oct.

- **S5. Program capabilities (P S5): away dates live 30 Oct; the coverage view live 30 Oct (`6f7698a`).** Away dates
  under Your Account (migration 034, `away.mjs`): matching and reminders sent by hand leave out anyone away; tutorial
  *Set Your Away Dates*. Supporters › Coverage (`coverage.mjs`, `coord.coverage`): each day for four weeks, how many can
  take an offer and who is away; tutorial *Check Who Can Take Offers*. The rest stay proposed (OPEN-QUESTIONS). Accept:
  each approved one works end to end, locally; the rest are marked proposed or approved; custom intake stays primary.

- **G1. Google through Connect: built baseline, recorded live 30 Oct (`bd9cb18`).** The owner enabled `signin.google` that day; the old flow and acceptance criteria are preserved in DECISIONS, 3 Nov, *Prior G1 baseline*.
  **N6 below supersedes its email-first/provider-switch design when implemented.** This queue revision changes no running sign-in flow or setting.

- **N1. Netlify rate rule (owner, 30 Oct: E3): live 30 Oct (`6f7698a`); accepted 31 Oct.** In `netlify/functions/api.mjs`, read by
  `test/rate-rule.test.mjs`. The owner accepted it on 31 Oct from deploy `6ae5a891`'s record instead of its deploy-log line: the live `api` function carries the rule (sliding window 180 s, 1,500 requests, keyed by IP and domain); SPILL's own limits unchanged (`docs/NETLIFY-RATE-RULE-DRAFT.md`).

- **N2. Helper-text cuts (owner, 30 Oct: Q4, every row): live 30 Oct (`6f7698a`).** `docs/HELPER-TEXT-CUT-PROPOSAL.md` applied; edited live: only `help.editHint` (emptied).

- **N3. Unproved address at the Connect step (owner, 30 Oct): live 30 Oct (`6f7698a`); its tutorial stop live 31 Oct (`3918e84`).** A call-out with Email Them a
  New Link and Confirm Their Address Myself (DECISIONS › *An address not yet proved*); *Review Applications* ends on its buttons. Accept: `test/connect.test.mjs`; `npm run tutorial-scenes`.

- **W1. Walkthrough tool (SPL-3): live 30 Oct.** `npm run walkthrough` writes `_work/badger-spill/walkthrough-<date>/`.

- **N4. Apply button arrow (owner, 31 Oct): live 31 Oct (`caf107a`).** The sign-in page's apply button keeps its arrow after the last word when the label wraps. Accept: at 390 px the arrow sits on a text line, not at the edge; a11y clean.

- **N5. Refresh Now purge (owner, 31 Oct): live 31 Oct (`aabb4c7`).** The purge was gated on `NETLIFY`, which Netlify documents as a build variable functions don't see; it now goes on `SITE_ID`, and the audit row keeps why a purge failed. Refresh Now answered *couldn't be refreshed* before the fix and *Done* after it (owner, 31 Oct; `test/cdn-purge.test.mjs`).

- **N7. Resources: Show More (owner, 3 Nov 2026): built locally, not published.** A bounded initial batch; append another only on Show More, never automatically on scrolling. Search/filter the whole approved catalog, reset the batch on changes, keep all matches reachable and focus stable. DECISIONS, 3 Nov.

- **N8. Alumni Stay Connected pop-up (owner revision, 3 Nov 2026): built locally, not published.** Clicking Alumni opens the signup pop-up: “Are you a Badger SPILL Alumni? Fill this out to stay connected”. This replaces today's earlier request to move the form to the top.
  Reuse the existing form and protections; dismiss to browse Alumni, with an obvious way to reopen it. Keyboard focus, Escape, mobile and 200% zoom work; opening never submits. DECISIONS, 3 Nov.

- **N9. Historical SPILL review (owner, 3 Nov 2026): research and feature interview complete.** badgerspill.org, badgerspill.com, thebadgerspill.com and uwbadgerspill.com checked; N10–N11 record chosen restorations. Subject/title, immediate feedback, public quotes and Mood Lifters declined. DECISIONS, 3 Nov; dated research/interview evidence linked there.

- **N10. Recruitment questions and mailing list (owner interview, 3 Nov 2026): built locally, default off; not published.** An independently switchable Get Involved link opens a form to ask a question, join the UW-email recruitment list, or both; asking alone never subscribes anyone. Staff records remain reachable through bounded Show More; errors, unsent composition and dialog focus survive action/redraw paths (continuation, 3 Nov).
  Automatic mail: one SPILL introduction on signup, then one notice when a training is announced (owner's selected cadence); custom messages also available. Add subscriber/opt-out handling through the existing mail queue, with approved sends and no staff account. Off hides signup and pauses automatic recruitment emails; retain subscriber records and unsubscribe access. DECISIONS, 3 Nov.

- **N11. Group Student Supporter training requests (owner interview, 3 Nov 2026): built locally, default off; not published.** At the very bottom of Get Involved, offer training for an organization's students for skill building or participation in Badger SPILL; a separate on/off switch controls this option.
  A request is not an approved/booked training. Preserve submitted requests when hidden; use the existing protected forms/mail patterns. Owner, routing and timing follow the implementation decision record; no sending or staffing commitment here. DECISIONS, 3 Nov.

- **N12. History page (owner approval, 3 Nov 2026): approved text built locally, not published.** Add History of Badger SPILL in About, linking to `/history/` from 2009 through the 2026 Badger Supports transition. Exact approved positive text; no SSFC material. Owner's revised style: aligned dates/cards, even gaps, no tape. Popup-wording editing verified/fixed for N8/N10/N11. DECISIONS, 3 Nov names the approved source and acceptance.

- **N13. Loading-screen audit (owner, 3 Nov 2026): built locally; final checks recorded in the active handoff.** Audit every public, portal, sign-in, application/onboarding and private-response loading state; replace bare text-only loading with a fitting skeleton or designed progress treatment. Reuse the existing delayed portal skeleton where suitable; protect accessible status, reduced motion, entered text and stable layout.
  Accept: a complete loading-state inventory and checks with delayed, failed and empty responses, on desktop/phone and keyboard. Details: DECISIONS, *Loading, training panel and How It Works interview*.

- **N14. Training availability panel (owner interview, 3 Nov 2026): built and verified locally; publication pending.** Beside the sole listed training, add an inviting more-dates panel and a button to leave an email. Reuse N10's recruitment records/controls; do not create a second list. Offer new-training notices, manual team follow-up and a regular training summary as options (owner: “All of the above as options”).
  Owner choices: team enables available modes; subscribers choose combinations. Team chooses cadence before enabling summaries. Exactly one training; “Looking for another date? Leave your email for training updates.” N10 is already built in the release candidate per the active SPILL-QUEUE-BUILD handoff; N14 extends it. No new delivery or daily scheduling promise is enabled by this queue entry.

- **N15. How It Works redesign (owner interview, 3 Nov 2026): integrated locally; publication pending.** Preserve original text/pastels and native icons. Center compact cards and narrower lower panels; keep step 5 separate, restore overlapping student/heart UHS circles and balance the original UHS sentence across two desktop lines. Motion is build acceptance across N13–N15: finite coordinated effects, native press/focus, stable content/layout, full reduced motion. No image generation. Build-first handoff: `Admin/Handoffs/active/SPILL-QUEUE-BUILD-HANDOFF-2026-11-03.md`; complete source/evidence in its `SPILL-QUEUE-BUILD/ui-revision-2026-11-03/` package in the shared folder.
  Keep the reviewed reply/resource delivery accurate, shared process text editable, and desktop/phone/keyboard/reduced-motion use clear. Details and settled interview decisions: DECISIONS, *Loading, training panel and How It Works interview*.

- **N16. Consolidate program settings in Operations (owner, 3 Nov 2026): built and verified locally; owner publication pending.** Inventory scattered configuration controls, including recruitment signup, group requests, contact options, summary cadence and automatic-email approval; make Operations their consistent settings home. Keep task records and workflow actions in their functional areas, with clear contextual links.
  Accept: one authoritative setting/editing path; preserve values, version/conflict checks, audit history, existing permission and approval ownership, including Membership management, Associate Director approval and Admin-only powers. Operations placement must neither broaden access nor exclude an authorized operator. Document the inventory and old-to-new destinations; verify existing links, roles, phone/keyboard use and registry editing. No live settings are changed by queueing this item.

- **N17. Guided Operations setup wizards (owner, 3 Nov 2026): built and verified locally; owner publication pending.** Add/extend the existing wizard framework for N16 settings, including recruitment/training contact options, summary cadence and automatic-email readiness.
  Accept: current values, clear prerequisites/consequences, field-specific validation, Back/Cancel, preserved input and a deliberate final review/commit. Show exact setting differences and applicable email templates/audiences/approval requirements before consequential actions. Preserve separate roles, server validation, version conflicts and audit reasons; define draft scope, cancellation, reopening and recovery. All visible words editable; phone, keyboard and reduced-motion checks. No premature save, approval, sending or activation.

- **N18. Training and recruitment presentation options (owner, 3 Nov 2026): built and verified locally; owner publication pending.** Keep the liked “How to Become a Student Supporter” section. Rethink “Upcoming Student Supporter Training Sessions”: too many competing/confusing buttons; prioritize the available training and one clear primary action, with More Training Dates visibly quieter. Integrate Questions and Recruitment Updates and Group Student Supporter Training with deliberate, cohesive styling and placement.
  Accept: present 3–5 distinct actual rendered website options for selection, using native SPILL fonts/palette/components and desktop/phone captures, not image generation. Preserve existing application/RSVP, question, group-request and consent/approval behavior and manual wording overrides; label proposed wording changes as drafts. Compare the primary/secondary action hierarchy and coherent placement; account for zero/one/multiple/full/failed training states. Selection and final implementation follow review of the options. Reference screenshot: active SPILL-QUEUE-BUILD/summary-validation-evidence/training-layout-owner-reference.png.

**Proposed 10 Nov 2026, queue only; Nicholas selects when any is built.** Full scope, safeguards and acceptance: Exchange `done/EXPLORE-CAMPUS-AND-CHANGELOG-QUEUE-2026-11-10.md`. Changelog sources: Drive "Badger SPILL Website Changelog.md" and `Admin/Handoffs/active/VERSION-HISTORY/` (`projects/spill/PROJECT.md`, `shared/RUNBOOK.md`). 0.8.0 is `c11c326`, Netlify deploy `6aee361e`, 6 Nov 20:19 UTC; publication shows no switch, intake, sending or schedule is on.

## Closed 11 November 2026 — owner ruling

Closed as done by the owner's ruling of 11 November 2026: the relabelling this item asked for was
completed by the overnight queue clean-up above (N7–N19 moved here with the 0.8.0 deploy record
stated once for all of them; publication is not activation). The entry stands verbatim below.

- **SPILL-CHANGELOG-OPEN-4. Status labels that call published work local: Proposed / Not Implemented.** N7–N18 and *Where things stand* predate the 0.8.0 deploy record. Relabel each as developed, published or activated from that record and the code, claiming no activation. Accept: `grep -n "publication pending\|not built\|local" START-HERE.md` shows nothing contradicting 0.8.0.

## Archived 11 November 2026 — owner ruling

The dated snapshot below stood in START-HERE.md as "Where things stand (31 October 2026)"; the owner ruled it archived here on 11 November 2026 (from the overnight handoff's proposed-archive list). Moved verbatim.

## Where things stand (31 October 2026)
**Live:** `545e403`, most likely (matched by time; a laptop deploy carries no commit), as Netlify deploy `6ae5bb39`, published 31 Oct 09:56 UTC, no new migration: every
item above marked live. Migrations to 034 have run: `/api/health` answers `"behind": []` (31 Oct, 04:06 Madison). Public
bundle, same check: text version 70, intake closed, *On a break*, applications open, testing off; sending and the
scheduler are the owner's knowledge.
**Release (3 Nov):** Claude verified this build and the Connect companion; publishing is the owner's two numbered files in `Admin/Handoffs/active/SPILL-QUEUE-BUILD/release/` (Connect first). Handoff: `Admin/Handoffs/active/SPILL-QUEUE-BUILD-HANDOFF-2026-11-03.md`.
**Works, checked locally with fictional data** (`npm run dev`; the checks below):
- Homepage intake with the CAPTCHA, the *On a break* homepage, the sent screen with when to expect a response, the
  private response page, the information pages, Resources and the public status page.
- Connect sign-in round trip against the stand-in intranet (`ops/fake-intranet.mjs`), with the return to the page
  asked for; the Admin password sign-in at `/portal/a`.
- The portal for every role: Today, the case from screening to the final email, assignments, leadership review,
  identity purge, applications and onboarding (`/apply/`, `/join/`, My Forms), practice SPILLs, Membership, reminders,
  the mail queue with Hold, Operations and Health, and editing every visible word, email template and form.
- The Connect sync against the stand-in intranet; the service API the Apps Script projects call, by its tests; the
  mail queue against the dev mail sink (`/dev/mail`).
**How it was checked:** `npm test` (embedded PostgreSQL), `npm run check`, `npm run a11y`, `npm run editable`,
`npm run click-through` and the `test/*-browser.test.mjs` suites against a scratch server. Their latest output is in
the newest dated handoff report, outside this repository; run them again rather than trusting a count written here.
**Checked only with fixtures, never against the real thing:** the intranet patch
on the live intranet (contract §12–§14 need the intranet), the three Apps Script projects (mocked Google services),
Gmail sending and reading as `spill@badgersupports.org`, the Turnstile CAPTCHA, and how emails look in real mail
clients.
Safari (WebKit) was not run in the 25 October cloud session.
