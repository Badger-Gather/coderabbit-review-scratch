# Badger Gather — Fleet Catalog / Estate Registry

**Built:** 3 December 2026 · **Source:** `AUDIT-INVENTORY.md` (Stream A, same date), plus a read-only SSH spot-verification pass the same day (see `NOTES-CATALOG.md`). This catalog does not re-audit; where the inventory marked a fact unverified, the entry below says so and names the check that would settle it.

**How to read an entry:** every entry carries a **FRESHNESS** field — either **Verified** (date + how) or **Asserted — unverified** (with the settling check). "Owner account" means the account that holds the system, not who wrote the code. No credential values, SPILL case content, or personal records appear anywhere in this catalog — existence and location only.

**Category index:** §1 Products and websites · §2 Apps Script fleet · §3 Databases and data stores · §4 Domains and DNS · §5 Platform accounts and external services · §6 Monitors and backup systems (pointers — main entries live in §1/§2) · §7 Maintenance convention and permanent home.

---

## 1. Products and websites

### 1.1 Connect — member intranet
- **Purpose:** Badger Supports' member intranet: roster/identity authority for the estate, events, training, mail outbox, ~60 admin panes, in-place text editor (171 registered routes, one API function dispatching ~460 actions).
- **Owner account:** Nicholas's Netlify team (paying holder); repo in the Badger-Gather GitHub org (Nicholas sole owner).
- **Where maintained:** Mac `BSS Intranet Transfer v23/` → GitHub `Badger-Gather/bss-intranet` (private).
- **Deployment state:** Live at home.badgersupports.org (Netlify site `badger-supports-intranet`, Pro plan). No deploy previews or branch deploys.
- **Environments:** Production; local dev rig with seeded demo database + PGlite stand-in.
- **Depends on:** Netlify team (§5.1), Connect database (§3.1), Google Workspace mailboxes (§5.5), Cloudflare Turnstile (§5.6), Apps Script C1–C4 and A2 (§2), Squarespace DNS (§4.1).
- **Depended on by:** Public (build-time read of events/resources/team; receives Public's form answers), SPILL (sign-in, identity, roster, resources, training, photos), Estate Monitor, Database Integrity pack.
- **Manual-intervention dependencies:** Push to `main` publishes to members immediately and is reserved to Nicholas. All timed work is external (Apps Script).
- **Last verified:** 3 Dec 2026.
- **FRESHNESS:** **Verified 3 Dec 2026** (SSH: remote, branch, head). Standing note: the Mac checkout is a live worktree (branch `connect-a11y-suite-extension-2026-11-30`, 142 uncommitted lines — re-read today, unchanged), not a clean reference copy; 273 registered worktrees today.

### 1.2 Public — public website
- **Purpose:** Badger Supports' public site: 48 content-defined pages, 14 native forms, resources directory, staff Edit-text layer; form answers handed to Connect.
- **Owner account:** Nicholas's Netlify team; repo in Badger-Gather org.
- **Where maintained:** Mac `Public Website/site/` (the repo; the parent folder is not a git repo) → GitHub `Badger-Gather/badgersupports` (**public** repo).
- **Deployment state:** Live on Netlify site `badgersupports-public` at public.badgersupports.org. Netlify-side builds deliberately disabled (`ignore = "true"`); publishes run only from Nicholas's laptop publish file because builds need the photo originals and publish key held there. Production build fails closed if Connect cannot be read.
- **Environments:** Production; local rig; prototype builds use hand-typed fixtures and are noindexed.
- **Depends on:** Netlify team (§5.1), Public database + Blobs (§3.2), Connect (§1.1, build-time read), photo originals on the Mac and in Drive (§3.10), Google Analytics 4 (production builds only).
- **Depended on by:** Estate Monitor; the public.
- **Manual-intervention dependencies:** Every publish is Nicholas running the laptop publish file.
- **Last verified:** 3 Dec 2026 (repo state); the www fact below dates to 30 Oct 2026.
- **FRESHNESS:** **Verified 3 Dec 2026** for repo state (SSH: remote; checkout now on branch `public-answers-combine-2026-12-03`, 1 uncommitted line, 95 worktrees). **Asserted — unverified:** that www.badgersupports.org still serves the old Google Sites page — last written check 30 Oct 2026; the switch to Netlify is documented as not executed. *Settling check:* one live DNS/HTTP check of www from the Mac or a browser (a DNS lookup from the audit VM was attempted 3 Dec and returned proxy-synthetic addresses, so it does not count).

### 1.3 SPILL — confidential written peer support (UW–Madison campus)
- **Purpose:** Students write in; coordinators screen and match; trained supporters reply in writing. Portal (Today / SPILLs / Supporters), practice copies, template mail. Non-clinical peer support.
- **Owner account:** Nicholas's Netlify team; repo in Badger-Gather org; mail runs as spill@badgersupports.org.
- **Where maintained:** Mac `Badger SPILL/badger-spill/` → GitHub `Badger-Gather/badger-spill` (private).
- **Deployment state:** Live at badgerspill.org (Netlify site `badgerspill`). Only one campus (UW–Madison) operates.
- **Environments:** Production; local rig with practice SPILL mode and per-campus example config.
- **Depends on:** Netlify team (§5.1), SPILL database (§3.3), Connect (§1.1 — sign-in; 30-minute grace for signed-in users if Connect is down), Apps Script B1–B3 (§2), spill@ mailbox, Cloudflare Turnstile (§5.6).
- **Depended on by:** SPILL centre console (sends signed instructions to it), Estate Monitor, Database Integrity pack.
- **Manual-intervention dependencies:** Publishes run through Nicholas's publish runner/files.
- **Last verified:** 3 Dec 2026 (repo state); production database wiring never verified (below).
- **FRESHNESS:** **Verified 3 Dec 2026** for repo state (SSH: remote; named checkout still parked on branch `spill-console-passkeys-2026-11-21` at the 21 Nov commit, 14 uncommitted lines, 230 worktrees — the named folder is **not** the product's current state; development lives in worktrees). **Asserted — unverified:** which database wiring production uses — code prefers an ordinary `SPILL_DATABASE_URL` and falls back to Netlify Database; no record says which is live. *Settling check:* read the site's environment-variable **names** (not values) in the Netlify dashboard.

### 1.4 SPILL centre console
- **Purpose:** Multi-campus administration for SPILL: campus registry, health reads, signed share/disable/reinstate instructions to campus instances. Holds **no case content**.
- **Owner account:** Nicholas (Netlify team for hosting; Neon account for its database).
- **Where maintained:** Inside the SPILL repo: `console/` (own `netlify.toml`, own migrations, `neon.ts` — folder re-verified by SSH 3 Dec 2026) → same `Badger-Gather/badger-spill` repo.
- **Deployment state:** Own Netlify site `spill-centre-console` (spill-centre-console.netlify.app), **deliberately not git-connected**; deploys are manual, owner-commanded only. Also runnable from the laptop against the same database.
- **Environments:** Production; laptop-local runs against the production database.
- **Depends on:** Neon console database (§3.4), Netlify team (§5.1).
- **Depended on by:** SPILL campus instances (receive its signed instructions), Estate Monitor.
- **Manual-intervention dependencies:** Every deploy is a manual Nicholas action. Passkey enrolment by Nicholas is the one outstanding setup act on record.
- **Last verified:** 3 Dec 2026 (folder/files); deployed state of the passkey rework unverified (below).
- **FRESHNESS:** **Verified 3 Dec 2026** (files). **Asserted — unverified:** whether the passkey authorisation rework (the checkout branch's subject) has landed on the deployed console. *Settling check:* open the deployed console's sign-in/authorisation flow, or the Netlify deploy history for the site.

### 1.5 Badger Gather corporate website
- **Purpose:** Recruit organisations wanting managed Connect/Public/SPILL sites (monthly website platform service); recruit interest, invoice lookup and online payment. Stripe was decided on 3 Dec 2026 for subscriptions and invoice payment; live billing requires Nicholas's separate go-ahead.
- **Owner account:** Nicholas / Badger Gather LLC.
- **Where maintained:** In this kit repository at `sites/badger-gather/` — a full site folder (17 top-level HTML pages plus `backend/`, `netlify/` functions, `content/`, `tests/`, `site.config.json`, and its own `DEPLOY.md`, `BACKEND.md` and `README.md`). Its pinned kit version is recorded in `sites/badger-gather/KIT-VERSION` (kit 1.0.1, synced 4 Dec 2026) — see `sites/README.md` for the divergence record.
- **Deployment state:** **Deployed and live at https://badger-gather.netlify.app** (Netlify site `badger-gather`), behind a sign-in wall: `sites/badger-gather/DEPLOY.md` records the first deploy on 4 Dec 2026 and a same-day redeploy, both `ready` in production context per the Netlify API, and records that a direct fetch returned HTTP 401 with the site's `sso_login` setting as the likely cause. No custom corporate domain is recorded in this repo (see §4.4).
- **Environments:** Production (the live Netlify site above); the in-repo site folder is its source.
- **Depends on:** Netlify team (§5.1); Stripe for live billing (future, §5.7); Nicholas's stage approvals.
- **Depended on by:** Prospective client organisations; Nicholas (notes/editor workflow on the live site).
- **Manual-intervention dependencies:** No publish, deploy, live billing, or binding agreement without his explicit authorisation.
- **Last verified:** 8 Dec 2026.
- **FRESHNESS:** **Verified 8 Dec 2026 from this repository** (site folder, `KIT-VERSION`, `site.config.json`, and `sites/badger-gather/DEPLOY.md` read in this repo). The live-site fact — live at badger-gather.netlify.app behind a sign-in wall — is as recorded in `DEPLOY.md` in this repo and in the 8 Dec 2026 fix brief; no live fetch was performed for this entry.

### 1.6 badger-gather-kit — shared development toolkit
- **Purpose:** The shared design system, component library, website builder, editing model, gates, and test harness for Badger Gather websites (see this repo's `AGENTS.md`). Plain HTML/CSS/JS; no build step; sites vendor pinned kit files.
- **Owner account:** Nicholas (kit work is held in this repository; production sites are untouched by kit work).
- **Where maintained:** **This repository exists.** It is the kit repo itself: `VERSION` reads 1.5.0 and `components/registry.json` records `kitVersion` 1.5.0, with 44 components in the registry, a gallery, builder, gates, language system, and Playwright test suite under `tests/`. The earlier design/proposal record is `~/workspace/badger-gather/kit-discovery/SYSTEM-PROPOSAL.md`.
- **Deployment state:** **Created and at version 1.5.0.** The kit is a repository, not a deployed website; its consuming sites are recorded in `sites/README.md`.
- **Environments:** This repo (development); consuming sites vendor pinned copies.
- **Depends on:** Playwright/Chromium for its Tier 3 gallery suite (`tests/`); Nicholas's approval for publishing/deploying anything and for adopting a kit version into a production product.
- **Depended on by:** The sites in `sites/` (each pinned to a recorded kit version — see `sites/README.md`) and future websites; this catalog, whose permanent home §7.2 recommended be this repository — the catalog now lives here as `docs/CATALOG.md`.
- **Manual-intervention dependencies:** Visual baseline changes only in a commit naming the visual change; kit adoption into production is Nicholas's decision.
- **Last verified:** 8 Dec 2026.
- **FRESHNESS:** **Verified 8 Dec 2026 from this repository** (`VERSION`, `components/registry.json`, directory listing, and `node registry/check-registry.mjs` read/run in this repo).

### 1.7 FoBSWeb — Support Badger Supports, Inc. website
- **Purpose:** Website of the separate nonprofit (supportbadgers.org).
- **Owner account:** Support-Badger-Supports GitHub org (Nicholas sole owner).
- **Where maintained:** GitHub `Support-Badger-Supports/FoBSWeb` (**public**). No Mac repo was inspected in the audit.
- **Deployment state:** Unknown from records.
- **Environments:** Unknown from records.
- **Depends on:** supportbadgers.org domain (§4.3 — registrar/DNS home recorded nowhere).
- **Depended on by:** The nonprofit's public audience.
- **Manual-intervention dependencies:** Unknown from records.
- **Last verified:** 30 Nov 2026 (repo updated that day, per GitHub connector).
- **FRESHNESS:** **Asserted — unverified:** deployment state and hosting. *Settling check:* one live check of supportbadgers.org plus a look at the repo's deployment settings. The estate's records barely cover this site — the thinnest entry in this catalog.

### 1.8 Estate Monitor
- **Purpose:** Watches the estate: 5-minute health checks of SPILL, Connect, Public, and the console; check-in (dead-man's switch) monitoring of the timed jobs; transition-only email alerts with quiet hours; status page.
- **Owner account:** Nicholas's Netlify team; alerts by SMTP through a mailbox (settings named only in its README).
- **Where maintained:** Mac `Estate Monitor/` → GitHub `Badger-Gather/estate-monitor` (private).
- **Deployment state:** Own Netlify site (scheduled function `check.mjs`; state in Netlify Blobs store `estate-monitor`). Deployed per its README and repo state.
- **Environments:** Production (asserted — see FRESHNESS).
- **Depends on:** Netlify team (§5.1), Netlify Blobs (§3.6), the jobs that ping it (fleet, Database Integrity pack).
- **Depended on by:** Nicholas (it is the automation that replaces manual watching, and the audit's failure-detection layer). Jobs that never check in raise no alarm by design.
- **Manual-intervention dependencies:** None in normal operation.
- **Last verified:** 3 Dec 2026 (repo); live running not verified.
- **FRESHNESS:** **Verified 3 Dec 2026** for repo state (SSH: remote; on `main`, head 28 Nov 2026 including the db-integrity watch job; 1 uncommitted line). **Asserted — unverified:** that the deployed monitor is live and checking on schedule — the 28 Nov fleet inventory called it "built, awaiting deployment" that morning and the repo moved on that evening. *Settling check:* one look at the monitor's status page.

### 1.9 Database Integrity pack
- **Purpose:** Daily read-only integrity checks over the three production databases (Connect, SPILL, console): declared foreign-key sweep (61 / 172 / 13 FKs), hand-written cross-database checks; findings emailed to the owner; pings the Estate Monitor after each run.
- **Owner account:** Nicholas; repo in Badger-Gather org.
- **Where maintained:** Mac `Database Integrity/` (own `netlify.toml`, scheduled function `integrity.mjs`, migrations, checks) → GitHub `Badger-Gather/database-integrity` (private).
- **Deployment state:** Scheduled daily per its README; production access is read-only end to end by design.
- **Environments:** Production (asserted — see FRESHNESS).
- **Depends on:** Read-only access to §3.1, §3.3, §3.4; Estate Monitor (receives its pings).
- **Depended on by:** Nicholas (findings mail); Estate Monitor's job register.
- **Manual-intervention dependencies:** None in normal operation.
- **Last verified:** 3 Dec 2026.
- **FRESHNESS:** **Verified 3 Dec 2026** — including a fact the inventory left open: its GitHub remote **is** `Badger-Gather/database-integrity`, on `main`, head 28 Nov 2026, 1 uncommitted line (SSH). **Asserted — unverified:** that it has its own Netlify site and the daily schedule is live. *Settling check:* Netlify dashboard site list, or the Estate Monitor's check-in history for its daily ping.

### 1.10 DMARC Report Reader
- **Purpose:** Reads DMARC aggregate reports for badgersupports.org, supportbadgers.org, badgerspill.org; keeps per-sender pass/fail history; flags new senders and new failure patterns into a spreadsheet.
- **Owner account:** Runs in the dedicated reports mailbox (dmarc@badgersupports.org). Which account owns the Apps Script project is **not recorded** (nicholas@ or directors@).
- **Where maintained:** Mac `dmarc-report-reader/` (Apps Script project: `appsscript.json`, `src/`, tests). Maintained **outside** the fleet repo.
- **Deployment state:** Apps Script job on a daily trigger (per its README).
- **Environments:** Production (asserted — see FRESHNESS).
- **Depends on:** dmarc@ mailbox, the flags spreadsheet.
- **Depended on by:** Nicholas (reads the flags); Estate Monitor wiring is described in its README as "once Nicholas wires them" — **not yet wired**.
- **Manual-intervention dependencies:** None daily.
- **Last verified:** 3 Dec 2026 (repo state).
- **FRESHNESS:** **Verified 3 Dec 2026** for local state — including a new fact: the repo has **no git remote** (SSH: `git remote -v` empty; on `main`, head 28 Nov 2026, clean), so there is no off-machine copy in GitHub. **Asserted — unverified:** that the daily trigger is installed and firing. *Settling check:* the project's Triggers page in the Apps Script editor.

---

## 2. Apps Script fleet

**Fleet source repo:** Mac `Apps Script Fleet/` → GitHub `Badger-Gather/apps-script-fleet` (private) — **Verified 3 Dec 2026** (SSH: remote; clean, on `main`, head 28 Nov 2026; `projects/` holds exactly the six A-group folders plus `outlook-backup-consolidation`, re-listed today).

**Standing fleet gaps (from the 28 Nov fleet inventory, still open):** most projects have **no recorded script ID and no recorded owner** (F1), and the **deployed version in Google's editor is provable only for the six pulled nicholas@ projects** (F2). Every B- and C-group entry below inherits those gaps unless its entry says otherwise.

### A group — standalone, owned by nicholas@badgersupports.org (Drive-verified, clasp-pulled and versioned 28 Nov 2026)

#### A1 — Badger Continuity Dumps (`continuity-dumps`)
- **Purpose:** Weekly export of the Connect and SPILL databases and Sheets backups to Drive — the estate's continuity backup. No restore function, by design.
- **Owner account:** nicholas@badgersupports.org.
- **Where maintained:** Fleet repo `projects/continuity-dumps/`; version 1.1.0.
- **Deployment state:** Deployed in Google's editor; pulled source matched local source 28 Nov 2026.
- **Environments:** Production.
- **Trigger:** Sundays (per pulled code).
- **Depends on:** Connect DB (§3.1), SPILL DB (§3.3), Google Drive (§3.10).
- **Depended on by:** The estate's recovery story — this is the backup of record for both databases.
- **Last verified:** 28 Nov 2026 (pull).
- **FRESHNESS:** **Verified 28 Nov 2026** (clasp pull). Installed trigger state rests on the pulled code, not an editor check — **asserted** beyond that date.

#### A2 — Badger Supports Policy Sync (`policy-sync`) — also Connect timer C5
- **Purpose:** Reads mapped sections of the governing Doc ("LIVE: EXEC: Constitution & Bylaws of Badger Supports (2026) v4") and posts changed sections to Connect. One-way: never writes the Doc.
- **Owner account:** nicholas@badgersupports.org.
- **Where maintained:** Fleet repo `projects/policy-sync/`; version 3.0.0.
- **Deployment state:** Deployed; pulled 28 Nov 2026.
- **Environments:** Production.
- **Trigger:** Setup code creates a **30-minute** timer (records elsewhere say 15 minutes — code evidence favours 30).
- **Depends on:** The governing Doc (§3.10), Connect API (§1.1).
- **Depended on by:** Connect's policy content.
- **Last verified:** 28 Nov 2026 (pull).
- **FRESHNESS:** **Verified 28 Nov 2026** for source/version. **Asserted — unverified:** the *installed* trigger interval. *Settling check:* the project's Triggers page in the editor.

#### A3 — SPILL legacy engine (`spill-legacy`) — **highest-priority open verification in the estate**
- **Purpose:** Legacy SPILL Workflow Automation v12.1.4 — the pre-platform engine the v13 install document orders retired.
- **Owner account:** nicholas@badgersupports.org.
- **Where maintained:** Fleet repo `projects/spill-legacy/`; version 12.1.4 (its own numbering).
- **Deployment state:** Source pulled 28 Nov 2026; the pulled code still contains its full trigger set and installer (9 managed triggers: open/edit/form-submit/hourly sync/5-minute training sync).
- **Environments:** Production workbooks — if its triggers are installed.
- **Depends on:** The legacy SPILL workbooks (§3.8).
- **Depended on by:** Nothing should depend on it; v13 (B group) replaced it.
- **Last verified:** 28 Nov 2026 (pull).
- **FRESHNESS:** **Asserted — unverified, Critical:** whether any of its triggers are still installed. If live, two engines can act on one case (fleet finding F6). *Settling check:* one look at the project's Triggers page, or running its own trigger-count function in the editor. (This is item 1 of the approved verification pass.)

#### A4 — Untitled project (`untitled-2026-11-03`)
- **Purpose:** Badger Supports filing audit — a one-off, hand-run tool; ships with DRY_RUN on. Not a stub, despite the name.
- **Owner account:** nicholas@badgersupports.org.
- **Where maintained:** Fleet repo `projects/untitled-2026-11-03/`; version 1.0.0.
- **Deployment state:** Deployed; hand-run only, no trigger.
- **Environments:** Production data when run.
- **Depends on:** directors@ sign-in — a defect on record: it refuses to run unless signed in as directors@, yet is owned by nicholas@, so under its owner it can only throw its own account error. Left in place.
- **Depended on by:** Nothing standing.
- **Last verified:** 28 Nov 2026 (pull).
- **FRESHNESS:** **Verified 28 Nov 2026** (clasp pull).

#### A5 — Professional Development Newsletter (`prof-dev-newsletter`)
- **Purpose:** Newsletter drafting/sending tool for Badger Supports. Distinct from C2's ingest feeder (overlap question resolved at the 28 Nov pull).
- **Owner account:** nicholas@badgersupports.org.
- **Where maintained:** Fleet repo `projects/prof-dev-newsletter/`; version 1.0.0.
- **Deployment state:** Deployed; hand-run from the editor (draft, then send). No trigger.
- **Environments:** Production when sent.
- **Depends on:** Gmail (nicholas@).
- **Depended on by:** Badger Supports' professional-development newsletter.
- **Last verified:** 28 Nov 2026 (pull).
- **FRESHNESS:** **Verified 28 Nov 2026** (clasp pull).

#### A6 — Sign Up Refresh (`sign-up-refresh`)
- **Purpose:** Refreshes event/volunteer sign-ups from the roster workbook.
- **Owner account:** nicholas@badgersupports.org.
- **Where maintained:** Fleet repo `projects/sign-up-refresh/`; version 1.0.0.
- **Deployment state:** Deployed; pulled 28 Nov 2026.
- **Environments:** Production.
- **Triggers:** Every 15 minutes, plus an onEdit trigger on the destination sheet (per pulled code).
- **Depends on:** The roster workbook (§3.10) — read **by column position**, the fleet's standing sheet-contract risk.
- **Depended on by:** Event/volunteer sign-up displays.
- **Known defects on record:** ~22 unseen failures when roster columns moved; its error message names the wrong columns (says F/M; the code checks E/F).
- **Last verified:** 28 Nov 2026 (pull).
- **FRESHNESS:** **Verified 28 Nov 2026** for source. Installed trigger state **asserted** from pulled code only.

#### E-1 — Outlook Backup Consolidation (`outlook-backup-consolidation`) — the unlisted project
- **Purpose:** Beyond its name, **not verified** — a project folder (Code/Compare/DriveIO + README) present in the fleet repo but absent from the 28 Nov fleet inventory: added after it, or missed by it.
- **Owner account:** Not recorded.
- **Where maintained:** Fleet repo `projects/outlook-backup-consolidation/` — existence **re-verified by SSH 3 Dec 2026**.
- **Deployment state:** Unknown — no script ID, owner, trigger, or version recorded anywhere.
- **Environments:** Unknown.
- **Depends on / depended on by:** Unknown.
- **Last verified:** 3 Dec 2026 (existence only).
- **FRESHNESS:** **Asserted — unverified** in every field except existence and location. *Settling check:* read its README in full and confirm its purpose, then record owner/script ID or retire it into the archive. This entry exists so the catalog never silently loses it again.

### B group — SPILL v13 (source in the SPILL repo `apps-script/`; script IDs and owners NOT recorded)

Folder existence for B1–B3 **re-verified by SSH 3 Dec 2026** (`workbook-sync`, `identity-sync`, `mail-transport`). The repo cannot say which version of B1–B3 is *running* — source is versioned, deployment is not pinned.

#### B1 — Workbook Sync
- **Purpose:** Reads the three legacy SPILL workbooks; writes only the "Badger SPILL Backup" sheet (report rows — no message text, no addresses).
- **Owner account:** The organisation account owning the SPILL workbooks (install steps say spill@) — not recorded as fact.
- **Where maintained:** SPILL repo `apps-script/workbook-sync/`.
- **Deployment state:** Deployed (asserted); running version unprovable from the repo.
- **Environments:** Production.
- **Triggers:** 9 managed (onOpen ×4, onEdit ×3, onFormSubmit, `scheduledSync` every 10 min).
- **Depends on:** Legacy SPILL workbooks (§3.8), SPILL API.
- **Depended on by:** "Badger SPILL Backup" workbook (§3.9).
- **Last verified:** 28 Nov 2026 (fleet inventory).
- **FRESHNESS:** **Asserted — unverified:** owner, script ID, installed triggers, running version. *Settling check:* the spill@-side editor pass in the approved verification session.

#### B2 — Identity Sync
- **Purpose:** Writes the restricted identity workbook — **the only Apps Script project that holds submitter addresses**.
- **Owner account:** Owner of the restricted identity workbook — not recorded.
- **Where maintained:** SPILL repo `apps-script/identity-sync/`.
- **Deployment state:** Deployed (asserted); running version unprovable from the repo.
- **Environments:** Production.
- **Trigger:** `syncIdentity` every 10 min.
- **Depends on:** SPILL API (§1.3).
- **Depended on by:** The restricted identity workbook (§3.9) — the only store holding submitter addresses outside SPILL's encrypted database field.
- **Last verified:** 28 Nov 2026 (fleet inventory).
- **FRESHNESS:** **Asserted — unverified:** owner, script ID, installed trigger, running version. *Settling check:* the editor pass in the approved verification session. Handle per SPILL's confidentiality boundary: record identity facts, never workbook contents.

#### B3 — Mail Transport
- **Purpose:** Claims queued mail from the SPILL API, sends via Gmail as spill@, files replies. A property switch gates sending.
- **Owner account:** spill@badgersupports.org (per fleet inventory).
- **Where maintained:** SPILL repo `apps-script/mail-transport/`.
- **Deployment state:** Deployed (asserted); running version unprovable from the repo.
- **Environments:** Production.
- **Triggers:** `sendQueued` every 1 min, `scanInbox` every 5 min, `reconcileUncertain` every 15 min.
- **Depends on:** SPILL mail queue (§3.3), Gmail as spill@.
- **Depended on by:** All SPILL outbound and reply mail — SPILL sends no mail itself.
- **Last verified:** 28 Nov 2026 (fleet inventory).
- **FRESHNESS:** **Asserted — unverified:** installed triggers and running version; SPILL's mail-queue age has no monitoring threshold (audit Stream C blind spot). *Settling check:* editor pass plus the Estate Monitor wiring item in the synthesis roadmap.

#### B4 — Mail Transport (test)
- **Purpose:** Test copy of B3. Test mail only; never real SPILL mail.
- **Owner account:** A staff account — not recorded which.
- **Where maintained:** With B3's source home (SPILL repo `apps-script/`).
- **Deployment state:** Deployed (asserted).
- **Environments:** Test.
- **Triggers:** Same as B3.
- **Depends on / depended on by:** SPILL development and testing only.
- **Last verified:** 28 Nov 2026 (fleet inventory).
- **FRESHNESS:** **Asserted — unverified** (same editor pass settles it).

### C group — Connect timers (call the Connect API; Connect itself sends no mail)

Source home for C1–C3 **re-verified by SSH 3 Dec 2026**: Connect repo `tools/apps-script/` holds exactly `mail-sender.gs`, `newsletter-import.gs`, `volunteer-backup.gs`.

#### C1 — Mail sender ("Intranet Auto Email")
- **Purpose:** Claims Connect's mail outbox and sends via Gmail.
- **Owner account:** Not recorded.
- **Where maintained:** Connect repo `tools/apps-script/mail-sender.gs`.
- **Deployment state:** Deployed (asserted); script ID not recorded.
- **Environments:** Production.
- **Trigger:** Every 5 min.
- **Depends on:** Connect outbox (§3.1), Gmail.
- **Depended on by:** All Connect outbound mail.
- **Last verified:** 28 Nov 2026 (fleet inventory; source file re-verified 3 Dec 2026).
- **FRESHNESS:** **Verified 3 Dec 2026** for source existence. **Asserted — unverified:** owner, script ID, installed trigger. *Settling check:* editor pass.

#### C2 — Newsletter ingest ("Intranet Newsletter Import", feeder v3)
- **Purpose:** Reads leaders/staff list mail in the directors@ mailbox and posts importable messages to Connect.
- **Owner account:** **directors@** (verified 23 Nov 2026).
- **Where maintained:** Connect repo `tools/apps-script/newsletter-import.gs`.
- **Deployment state:** Deployed (asserted).
- **Environments:** Production.
- **Trigger:** Every 15 min.
- **Depends on:** directors@ mailbox, Connect API.
- **Depended on by:** Connect's newsletter content.
- **Last verified:** 23 Nov 2026 (owner); source re-verified 3 Dec 2026.
- **FRESHNESS:** **Verified** for owner (23 Nov 2026) and source (3 Dec 2026). **Asserted — unverified:** script ID and installed trigger. *Settling check:* directors@ editor pass (the pull the fleet plan called for has not happened in any record).

#### C3 — Volunteer backup
- **Purpose:** Writes Connect volunteer data to a Sheet backup.
- **Owner account:** Not recorded.
- **Where maintained:** Connect repo `tools/apps-script/volunteer-backup.gs`.
- **Deployment state:** Deployed (asserted).
- **Environments:** Production.
- **Trigger:** Every 30 min.
- **Depends on:** Connect API.
- **Depended on by:** The volunteer-data Sheet backup (§3.10).
- **Last verified:** 28 Nov 2026 (fleet inventory; source re-verified 3 Dec 2026).
- **FRESHNESS:** **Verified 3 Dec 2026** for source existence. **Asserted — unverified:** owner, script ID, installed trigger. *Settling check:* editor pass.

#### C4 — Form sync — **source missing**
- **Purpose:** Reads the EXEC workbook's form answers into Connect; the workbook remains the source of the answers.
- **Owner account:** Not recorded.
- **Where maintained:** **No source file found** — Connect's `tools/apps-script/` holds only the three C1–C3 files (directory listing verified 28 Nov and **again 3 Dec 2026**). Its source lives elsewhere, or only in Google's editor.
- **Deployment state:** Running as a standing timer (per fleet inventory); unprovable from any repo.
- **Environments:** Production.
- **Trigger:** Every 10 min.
- **Depends on:** EXEC workbook (§3.10), Connect API.
- **Depended on by:** Connect's form-answer records.
- **Last verified:** 3 Dec 2026 (absence re-verified).
- **FRESHNESS:** **Asserted — unverified:** everything except the timer's recorded existence and its source's absence from the expected home. *Settling check:* locate the source (editor or another folder) and record it — a named synthesis finding.

#### C5 — PolicySync poller
- Same project as **A2**. One entry, two call sites: it is both a standalone nicholas@ project and the Connect fleet's policy timer. See A2.

### D group — one-job Drive runners (container-bound to control sheets; timers self-remove when their queue empties)

#### D1 — Drive Cleanup mover
- **Purpose:** Moves queued files into shared drives in batches.
- **Owner account:** Runs as nicholas@ and separately as directors@.
- **Where maintained:** Source in this workspace (per fleet inventory); bound to the "Drive Cleanup — Change Log" sheet.
- **Deployment state:** One-job runner, 23 Nov 2026; self-retiring by design when its queue empties.
- **Environments:** Production Drive.
- **Depends on:** Its control sheet (§3.11), the shared drives.
- **Depended on by:** The Drive reorganisation programme.
- **Last verified:** 23 Nov 2026.
- **FRESHNESS:** **Asserted — unverified:** whether its queue is empty and the runner retired, or still installed. *Settling check:* the control sheet's queue count plus the bound project's trigger list.

#### D2 — SPILL Reorg runner
- **Purpose:** Executes the 269-row reorganisation queue for the SPILL shared drive.
- **Owner account:** Not recorded in the inventory beyond the runner pattern.
- **Where maintained:** Source in this workspace; bound to the "SPILL Reorg — Change Log" sheet.
- **Deployment state:** One-job runner, 24 Nov 2026; self-retiring by design.
- **Environments:** Production Drive (SPILL shared drive).
- **Depends on:** Its control sheet (§3.11).
- **Depended on by:** The SPILL Drive reorganisation.
- **Last verified:** 24 Nov 2026.
- **FRESHNESS:** **Asserted — unverified:** completion/retirement state. *Settling check:* the control sheet's queue count.

#### D3 — Drive Permissions audit runner
- **Purpose:** Read-only permissions audit of four shared drives + My Drive.
- **Owner account:** Not recorded in the inventory beyond the runner pattern.
- **Where maintained:** Source in this workspace; bound to the "Drive Permissions — Change Log" sheet.
- **Deployment state:** One-job runner, 24 Nov 2026; self-retiring by design.
- **Environments:** Production Drive (read-only).
- **Depends on:** Its control sheet (§3.11).
- **Depended on by:** Drive permissions governance.
- **Last verified:** 24 Nov 2026.
- **FRESHNESS:** **Asserted — unverified:** completion/retirement state. *Settling check:* the control sheet's queue count.

### Also present

#### Onboarding string script
- **Purpose:** One-shot setup script (record dated 14 Nov 2026); not a timer.
- **Owner / where maintained / deployment:** Inclusion in the fleet repo unconfirmed; nothing further recorded.
- **Last verified:** 14 Nov 2026 (record only).
- **FRESHNESS:** **Asserted — unverified.** *Settling check:* search the fleet repo and workspace for it during the next catalog pass and either give it an entry or record it retired.

---

## 3. Databases and data stores

### 3.1 Connect database
- **Purpose:** Connect's data: roster/identity, events, training, mail outbox, admin state (~95 tables, 66 migration folders).
- **Owner account:** Nicholas's Netlify team.
- **Where maintained:** Netlify Database (Postgres) via `@netlify/database`. No connection string exists on any laptop, by design. Blobs store `connect-quiet` is cache only.
- **Deployment state:** Live (production).
- **Depends on:** Netlify (§5.1).
- **Depended on by:** Connect (§1.1), Continuity Dumps (A1, weekly export), Database Integrity pack.
- **Last verified:** 21 Nov 2026 (continuity plan).
- **FRESHNESS:** **Verified (records) 21 Nov 2026.** No dashboard check has been run since; nothing contradicts it.

### 3.2 Public database + Blobs store `published`
- **Purpose:** Public's form submissions, staff records, edit history, mail outbox — plus the Blobs store holding **the live edited wording, which exists only there and in the DB edit history, not in git**.
- **Owner account:** Nicholas's Netlify team.
- **Where maintained:** Netlify Database (Postgres) + Netlify Blobs.
- **Deployment state:** Live (production).
- **Depends on:** Netlify (§5.1).
- **Depended on by:** Public (§1.2).
- **Last verified:** 21 Nov 2026 (continuity plan).
- **FRESHNESS:** **Verified (records) 21 Nov 2026.** Standing risk recorded, not a freshness gap: the live wording has no git copy — the store itself is the only source.

### 3.3 SPILL database
- **Purpose:** SPILL's case and programme data, mail queue. Submitter identity data encrypted (AES-256-GCM); the identity keys (names only: `SPILL_IDENTITY_ENC_KEYS`, `SPILL_SUBMITTER_HMAC_KEYS`) live **only in Netlify site settings** — no escrow copy is recorded (audit OPP-02, Critical).
- **Owner account:** Nicholas's Netlify team.
- **Where maintained:** Postgres — code prefers an ordinary `SPILL_DATABASE_URL` (standard `pg`) and falls back to Netlify Database.
- **Deployment state:** Live (production).
- **Depends on:** Netlify (§5.1) and/or an external Postgres host — see FRESHNESS.
- **Depended on by:** SPILL (§1.3), B1–B3, Continuity Dumps (A1), Database Integrity pack.
- **Last verified:** 21 Nov 2026 (continuity plan).
- **FRESHNESS:** **Asserted — unverified:** which of the two supported wirings production actually uses. *Settling check:* environment-variable **names** in the Netlify dashboard (same check as §1.3). Key escrow is a separate approved decision (synthesis DEC list), not a catalog fix.

### 3.4 Console database (Neon)
- **Purpose:** SPILL centre console's registry and operations data — 17 `console_*` tables. Never case content. Fully extractable (standard connection string).
- **Owner account:** Nicholas's Neon account — the one production database already outside Netlify.
- **Where maintained:** Neon project `bitter-voice-75314489`, branch `production`.
- **Deployment state:** Live (production).
- **Depends on:** Neon (§5.2).
- **Depended on by:** SPILL centre console (§1.4), Database Integrity pack.
- **Last verified:** 21 Nov 2026 (continuity plan).
- **FRESHNESS:** **Verified (records) 21 Nov 2026.**

### 3.5 Neon fallback projects + Render fallback accounts
- **Purpose:** Cold fallbacks: one Neon database project per app; Render host accounts with nothing running. $0 standing.
- **Owner account:** Nicholas's Neon account; Render accounts presumed Nicholas's.
- **Where maintained:** Neon / Render consoles.
- **Deployment state:** Cold — nothing running, by design.
- **Depends on / depended on by:** Nothing in normal operation; they exist for a continuity event.
- **Last verified:** 28 Nov 2026 (handover package).
- **FRESHNESS:** **Asserted — unverified:** account email and any second holder. *Settling check:* one look at each console during the verification session.

### 3.6 Estate Monitor Blobs store (`estate-monitor`)
- **Purpose:** The Estate Monitor's state (check history, job check-ins).
- **Owner account:** Nicholas's Netlify team.
- **Where maintained:** Netlify Blobs, store name `estate-monitor`.
- **Deployment state:** Live with the monitor (asserted with §1.8).
- **Depends on:** Netlify (§5.1).
- **Depended on by:** Estate Monitor (§1.8).
- **Last verified:** 3 Dec 2026 (repo files).
- **FRESHNESS:** **Verified 3 Dec 2026** (files); inherits §1.8's unverified live-running caveat.

### 3.7 EXEC workbook
- **Purpose:** Badger Supports' executive workbook; its form answers are the source that Form sync (C4) reads into Connect — the workbook remains the source of truth for those answers.
- **Owner account:** Badger Supports' Google Workspace (§5.5).
- **Where maintained:** Google Sheets (badgersupports.org tenancy).
- **Depends on:** Google Workspace.
- **Depended on by:** C4 → Connect.
- **Last verified:** 28 Nov 2026 (fleet inventory).
- **FRESHNESS:** **Verified (records) 28 Nov 2026.**

### 3.8 Legacy SPILL workbooks (three)
- **Purpose:** The pre-platform SPILL workbooks the v13 Workbook Sync (B1) reads.
- **Owner account:** The organisation account owning the SPILL workbooks (spill@ side — asserted, see B1).
- **Where maintained:** Google Sheets.
- **Depends on:** Google Workspace.
- **Depended on by:** B1; A3 if its triggers are live (see A3 — Critical).
- **Last verified:** 28 Nov 2026 (fleet inventory).
- **FRESHNESS:** **Verified (records) 28 Nov 2026** for existence/role; contents deliberately not inspected (SPILL confidentiality boundary).

### 3.9 SPILL backup + restricted identity workbooks
- **Purpose:** "Badger SPILL Backup" — report rows only (**no message text, no submitter addresses**), written by B1. Restricted identity workbook — the address mapping written by B2; **the only store holding submitter addresses outside SPILL's encrypted database field**.
- **Owner account:** SPILL-side organisation accounts (exact owners not recorded — see B1/B2).
- **Where maintained:** Google Sheets (restricted).
- **Depends on:** B1, B2.
- **Depended on by:** SPILL programme operations.
- **Last verified:** 28 Nov 2026 (fleet inventory).
- **FRESHNESS:** **Verified (records) 28 Nov 2026** for existence/role. Contents never inspected by the audit or this catalog, by design.

### 3.10 Drive shared drives, governing Doc, roster workbook, photo originals
- **Purpose:** Badger Supports, SPILL, and Sinn personal Shared Drives hold organisational files and Public's photo originals; the governing Doc is Policy Sync's (A2) master; the roster workbook feeds Sign Up Refresh (A6); Public's form-submission backup workbook is written via a Google service account as submissions are delivered; Continuity Dumps (A1) writes weekly DB exports to Drive. Photo originals also live on the Mac in `local/media-originals/`.
- **Owner account:** Badger Supports' Google Workspace (§5.5) for the organisational drives; Sinn drive is personal.
- **Where maintained:** Google Drive / Google Docs / Google Sheets.
- **Depends on:** Google Workspace.
- **Depended on by:** A1, A2, A6, C3's backup target, Public's laptop builds.
- **Last verified:** 28 Nov 2026 (fleet inventory + records).
- **FRESHNESS:** **Verified (records) 28 Nov 2026.**

### 3.11 Audit control sheets (D-group)
- **Purpose:** The three container sheets the D-group runners bind to: "Drive Cleanup — Change Log", "SPILL Reorg — Change Log", "Drive Permissions — Change Log". Each is its runner's queue and log.
- **Owner account:** The accounts running D1–D3 (nicholas@ / directors@ side).
- **Where maintained:** Google Sheets.
- **Depends on:** Google Workspace.
- **Depended on by:** D1, D2, D3.
- **Last verified:** 23–24 Nov 2026 (runner records).
- **FRESHNESS:** **Asserted — unverified:** current queue counts (they settle the D-group retirement states). *Settling check:* open each sheet and read the queue count.

### 3.12 Local Mac storage (worktrees and `~/Builds`)
- **Purpose:** The development machine's working state: the three product repos' registered worktrees and the live publish copies in `~/Builds`.
- **Owner account:** Nicholas (local machine).
- **Where maintained:** `/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/` and `~/Builds`.
- **Deployment state:** n/a — local only.
- **Depends on / depended on by:** All development and publishing work.
- **Last verified:** 3 Dec 2026.
- **FRESHNESS:** **Verified 3 Dec 2026** (SSH counts): Connect 273 worktrees, SPILL 230, Public 95; `~/Builds` holds 114 copies. Counts drift daily despite the weekly cleanup; treat any older count as stale.

---

## 4. Domains and DNS

### 4.1 badgersupports.org
- **Purpose:** The RSO's domain: Workspace mail, Connect (home.), Public (public. / www).
- **Registrar / DNS:** Squarespace Domains; DNS on Google nameservers, records edited in Squarespace. Expires **19 Feb 2027**.
- **Key records (read 21 Nov 2026):** apex 301s to www and carries Workspace MX/SPF/DMARC; `home.` CNAME → `badger-supports-intranet.netlify.app` (TTL 30 min); `public.` CNAME → `badgersupports-public.netlify.app` (TTL 4 h); `www.` CNAME → Google Sites hosting at last written check (see §1.2 — switch to Netlify documented, not executed).
- **Depends on:** Squarespace account (§5.3).
- **Depended on by:** Connect, Public, all badgersupports.org mail, the whole Apps Script fleet's mail.
- **Last verified:** 21 Nov 2026 (DNS read in the continuity plan).
- **FRESHNESS:** **Verified (records) 21 Nov 2026**, except the www target — **asserted — unverified** since 30 Oct 2026 (settling check at §1.2).

### 4.2 badgerspill.org
- **Purpose:** SPILL's domain. Apex A → Netlify (75.2.60.5). **No MX** — SPILL mail uses badgersupports.org addresses.
- **Registrar / DNS:** Squarespace per the continuity plan; **an older SPILL handover says Netlify domain management — the records conflict.** Expires **8 Oct 2027**. DNS at Squarespace per the continuity plan.
- **Depends on:** Registrar account (whichever it is).
- **Depended on by:** SPILL (§1.3).
- **Last verified:** 21 Nov 2026 (continuity plan).
- **FRESHNESS:** **Asserted — unverified:** the registrar of record. *Settling check:* one WHOIS/registrar lookup per domain from an unproxied connection or the registrar console (the audit VM's WHOIS attempt on 3 Dec returned nothing through the egress proxy and does not count).

### 4.3 supportbadgers.org
- **Purpose:** Support Badger Supports, Inc.'s domain (FoBSWeb, §1.7); also one of the DMARC Reader's three domains.
- **Registrar / DNS:** **Not recorded anywhere** (handover package finding).
- **Depends on / depended on by:** FoBSWeb; DMARC Report Reader.
- **Last verified:** Never.
- **FRESHNESS:** **Asserted — unverified** in full. *Settling check:* one WHOIS/registrar lookup, then record registrar, DNS home, and expiry here.

### 4.4 Badger Gather corporate domain
- **Purpose:** Future home of the corporate website (§1.5).
- **State:** **None exists.** No domain chosen or registered; register item R7-03 is open.
- **FRESHNESS:** **Verified 3 Dec 2026** (decision register).

---

## 5. Platform accounts and external services

### 5.1 Netlify team (Pro plan)
- **Purpose:** Hosting, functions, databases, and blobs for Connect, Public, SPILL, the centre console, the Estate Monitor, and (asserted) the Database Integrity pack. One account is the paying holder for all of it.
- **Owner account:** Nicholas.
- **Depended on by:** Nearly every system in §1 and §3.
- **Last verified:** 21 Nov 2026 (records).
- **FRESHNESS:** **Asserted — unverified:** team membership beyond Nicholas — he verified it 13 Nov 2026 but the value was not recorded. *Settling check:* the team member list in the Netlify dashboard during the verification session. The audit never accessed the dashboard, so live deploy state and environment-variable sets for every site are likewise unverified.

### 5.2 Neon account
- **Purpose:** Console database (§3.4) and cold fallback projects (§3.5).
- **Owner account:** Nicholas.
- **FRESHNESS:** **Verified (records) 21 Nov 2026** for the console project; fallback-account details **asserted — unverified** (see §3.5).

### 5.3 Squarespace Domains
- **Purpose:** Registrar + DNS home for badgersupports.org and (per the continuity plan) badgerspill.org.
- **Owner account:** Nicholas.
- **FRESHNESS:** **Verified (records) 21 Nov 2026** for badgersupports.org; badgerspill.org registrar in conflict (see §4.2); supportbadgers.org unrecorded (see §4.3).

### 5.4 GitHub organisations
- **Purpose:** All code. `Badger-Gather` holds the three products, fleet, monitor, integrity pack, and org profile; `Support-Badger-Supports` holds FoBSWeb and its org profile. The archived `badgersupports-style-guide` is kept per archive-never-delete.
- **Owner account:** Nicholas is sole owner of both orgs. (All repos moved here from his personal account on 29 Nov 2026; pre-transfer records describing personal-account ownership are stale.)
- **Last verified:** 3 Dec 2026.
- **FRESHNESS:** **Verified 3 Dec 2026** (SSH remotes for the six Mac repos; connector for the public repos). **Limitation on record:** the Muse GitHub App's installation does not cover the private Badger-Gather repos — connector reads return public repos only, so collaborators, 2FA state, and branch protection could not be read and remain unverified.

### 5.5 Google Workspace (badgersupports.org)
- **Purpose:** Mail, Drive, Docs, Sheets for the RSO's tenancy. Mailboxes in play: nicholas@, directors@ (shared), spill@, hiring@, dmarc@ (reports).
- **Owner account:** **Badger Supports (the RSO)** — Nicholas is super-admin, but it is the organisation's tenancy, not Badger Gather's.
- **Depended on by:** The entire Apps Script fleet, all product mail flow (no product sends mail itself), §§3.7–3.11.
- **Last verified:** 28 Nov 2026 (handover package).
- **FRESHNESS:** **Asserted — unverified:** the super-admin list beyond Nicholas — he verified other super admins exist on 13 Nov 2026; names/count were not recorded, and the live verification pass the handover package called for has not been recorded as done. *Settling check:* Workspace admin console, super-admin list.

### 5.6 Cloudflare Turnstile
- **Purpose:** Sign-in CAPTCHA on Connect and SPILL; keys live in Netlify site settings.
- **Owner account:** **Not recorded anywhere.**
- **FRESHNESS:** **Asserted — unverified:** the owning Cloudflare account. *Settling check:* identify the account from the Netlify key names/billing mail during the verification session and record it here.

### 5.7 Google Cloud / OAuth project(s) + Stripe (future)
- **Purpose:** Google OAuth sign-in for Connect (and through it the Public/SPILL doors) and the Apps Script APIs run under Google Cloud projects **no record names**. Stripe is decided for Badger Gather billing (3 Dec 2026) but **no account has been created** — a separate go-ahead is required.
- **Owner account:** Unrecorded (Cloud); Badger Gather LLC, future (Stripe).
- **FRESHNESS:** **Asserted — unverified:** the owning Cloud project(s). *Settling check:* identify from the OAuth consent screen / Apps Script project settings during the verification session. Stripe: **verified absent** 3 Dec 2026 (decision register).

---

## 6. Monitors and backup systems — pointers

These systems' main entries live above; this section exists so the categories are complete in one place.

| System | Role | Main entry | Freshness headline |
|---|---|---|---|
| Estate Monitor | Estate health + job check-in monitoring | §1.8 | Repo verified 3 Dec; live running asserted — unverified |
| Database Integrity pack | Daily read-only DB checks | §1.9 | Repo + remote verified 3 Dec; live schedule asserted — unverified |
| DMARC Report Reader | Mail-authentication monitoring | §1.10 | Local repo verified 3 Dec (no git remote); daily trigger asserted — unverified |
| Continuity Dumps (A1) | Weekly DB + Sheets backup to Drive | §2 A1 | Verified at 28 Nov pull; **no restore function, by design** |
| Volunteer backup (C3) | Connect volunteer data → Sheet | §2 C3 | Source verified 3 Dec; deployment asserted |
| Mac-side backup + restore drills | Machine backup with monthly restore drills (per audit synthesis, Stream C evidence) | — (no inventory entry; recorded here so the category is complete) | **Asserted — unverified** in this catalog's sources. *Settling check:* confirm the backup tool, target, and last drill date, then give it a full entry |
| SPILL console restore-verified backups | Campus backup verification by restore onto a scratch copy (per audit Stream B) | §1.4 (console) | **Asserted — unverified** from this catalog's primary source. *Settling check:* console backup log |

---

## 7. Maintenance convention and permanent home

### 7.1 The convention

1. **Same-change rule.** This catalog is updated in the same change that creates, renames, moves, re-owners, or retires a system. A new Apps Script project, database, domain, monitor, or repo does not count as finished until its catalog entry exists; a retired system is marked retired (with date), never silently deleted — the archive-never-delete rule applies to the catalog itself.
2. **Freshness is a field, not a hope.** Every entry carries FRESHNESS. Anything not re-checked within a quarter drops to "asserted — unverified" at the quarterly pass, with the settling check named. Editor/dashboard facts (installed triggers, live env wiring, deployed versions) are only ever recorded from an actual editor/dashboard look, never inferred from source code.
3. **Quarterly re-verification.** Once a quarter, one pass re-verifies the catalog: repo remotes/branches by SSH, the fleet census against the fleet repo, the unverified list worked down (Triggers pages, Netlify dashboard names-only, registrar checks, Workspace super-admin list), and each FRESHNESS date advanced or demoted. The pass is done when every entry's FRESHNESS is either current-quarter verified or carries a live settling check.
4. **One home.** There is exactly one catalog. Copies in chat handoffs, workspace notes, or other documents are snapshots; when they disagree with the catalog, the catalog wins and the snapshot is stale.

### 7.2 Permanent home — recommendation

**Recommendation: the catalog's permanent, version-controlled home is the `badger-gather-kit` repository when it is created** (e.g. `catalog/FLEET-CATALOG.md` at the kit repo root level, alongside the kit's other estate-level records), owned by the Badger-Gather GitHub org.

Why there: the kit is the one repository whose whole purpose is estate-wide shared infrastructure; the catalog is estate-level knowledge that every future website build, provisioning run, and verification pass needs; and putting it in the kit repo means the same-change rule (§7.1.1) can be checked in the same place the shared tooling lives. It should **not** live in any single product repo (Connect, Public, or SPILL would each make it look product-owned), and it should not stay in this workspace permanently (workspace files are working records, not the estate's version-controlled record).

### 7.3 Migration note

- **Until the kit repo exists,** this file — `~/workspace/badger-gather/audit/FLEET-CATALOG.md` — is the catalog of record. The maintenance convention in §7.1 applies to it from today.
- **When the kit repo is created** (foundational bundle step 4), moving the catalog is a step in that creation change: copy this file into the kit repo unchanged, commit it as the catalog's first versioned state, and replace the workspace copy with a one-line pointer to the kit location. Do not edit content during the move — content changes go in their own commits so the migration diff is provably a pure move.
- **After the move,** the quarterly pass and the same-change rule operate on the kit-repo copy only, and this audit folder keeps its pointer, not a second copy.
