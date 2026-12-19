# Operations standards — what a site does when nobody is looking at it

The kit's standards for the running behaviour of a site with a backend: what fires when the site is idle, how test work is kept apart from real work, how outgoing mail is held, how status is answered, how build-time fetching is fenced, and how in-product help stays current. Each standard states **the rule**, **the production evidence** it was taken from, and **what a builder shows at handover**. Production sites are the evidence, never the target: a site adopts a standard through its own approved project (AGENTS.md non-negotiable 6).

The audits these standards answer: the kit gap audit of 8 December 2026 — SPILL gaps 5, 6, 16 and 21; Public gaps 4, 5 and 15; Connect gaps 5, 15, 17 and 20; kit finding 22 (the standing disciplines themselves are recorded in AGENTS.md, not here).

## 1. Idle cost — nothing fires while nobody is using the site

**The rule.** The estate rule, in the owner's words (8 December 2026): if nobody is using the site, then nothing should be firing.

- No timer touches a site's database on a schedule while the site is idle. A scheduled call that finds nothing to do is answered before the database is woken, from a small held note in a cheap store (a blobs note or its equivalent): the note carries what the last real run found, an activity token that any write spoils, and the deploy and day it was taken on, and it is trusted only while all of those still match.
- Shared reads stand on held state. A page draw or a shared read is served from a held note, refreshed on use or on a bounded staleness (Public refreshes its draw state at most hourly), never on a free-running clock. Every save empties the held state at once, so a change made through the site is never hidden by the hold; a change made behind the site's back appears at the bounded refresh at the latest.
- A worker with nothing due returns before touching the database: it reads its due note and an activity token first, and only a due moment or a changed token lets it through.
- Where a sync must run on a rhythm, it is gated on use: it runs in its window only after someone has used the site since the last run (the first run of the day may always run, so a morning change is never stranded).
- A clean mark never outlives its bound: a spoiled token, a new deploy, or the daily boundary sends the next call to the database.

**Timer inventory (required).** Every scheduled thing a site ships is listed in one place in the site's own record — its timer inventory. Each entry names the scheduled thing, its rhythm, what wakes it, what it reads before it may touch the database, and the proof that an idle call runs no database statement. A scheduled thing with no inventory entry is a finding at review (workflow #10) and at release (workflow #13). Adding a timer is a change to the inventory in the same commit.

**Production evidence.**

- SPILL: `netlify/lib/quiet.mjs` — an activity token, clean marks, presence and check-in notes held in a blobs store answer empty timer calls without waking the database; `netlify/functions/worker.mjs` at production tip `3f1f3de6` returns before the database is touched when no moment is due and the token is unchanged; the Connect sync is gated on presence in the same file.
- Connect at `4b68f6d8`: `netlify/lib/quiet.mjs` — three external timers (mail sender, newsletter feeder, volunteer backup) answer from small notes when nothing has changed, running zero database statements; notes are spoiled by any write, a new deploy, or the daily boundary.
- Public: `netlify/lib/draw-state.mjs` — page draws stand on a held note refreshed from the database at most hourly and emptied at once by the site's own writers; `netlify/functions/outbox.mjs` — the one remaining timer reads its next-due note and returns without waking the database when nothing is due, and records whether it woke it.

**What a builder shows at handover.** A statement-count proof in the shape of Connect's `ops/suite_quiet.mjs`: the suite drives each scheduled entry point through its own front door and counts every database statement per call — an idle timer call counts zero — including the boundary cases (a call with the wrong key, a due item waiting, an unsettled claim). The handover also shows the timer inventory with every scheduled thing the site ships, and the staleness bound for each held read.

## 2. Credit log — every firing that can use credits is recorded

**The rule.**

- Every firing that can use credits is recorded: the time (rolled up by hour), the function, what set it off, the source — a person (a visitor or a signed-in staff call), a timer, a script or service call, or a worker — and whether it touched the database. Firings that reach the database and firings that never do are counted apart: the database draw is where the credits go.
- The log is written only inside invocations already running. The recorder adds no firing of its own, holds nothing on a clock, and prunes old rows inside the writes already happening.
- The log is viewable only to the owner: one named person, matched on identity, never on a scope or role the person holds. With no owner named, the log cannot be read at all — it fails closed; recording never waits on that setting.
- A count is a floor, never an invention: two firings landing in the same moment may lose one count between them, and the log is read that way — it exists to spot the firing nobody expects.

**Production evidence.** Public: `netlify/lib/credit-log.mjs` (schema `bss.credit-log/1`) records every firing in the published store; the pages function, the outbox function and the router call its recording function; its test holds both the recording and the owner-only answer, including that a director holding every scope is still not the owner.

**What a builder shows at handover.** The recording test (each entry point records its firing, with the source and the database flag right) and the read test (the named owner reads it; a person holding every scope but not the owner's identity is refused; no owner named means nobody reads it).

## 3. Development Mode — test work can never reach a real person

**The rule.**

- Two gates, both required: the deployment environment allows the mode (an environment setting that production-shaped deployments leave unset), and an administrator switches it on. Either gate alone does nothing.
- While the mode is on, all outgoing mail is captured to a test mailbox and marked sent. Nothing leaves the site.
- Only fictional people exist as test accounts: they are created as fixtures, marked as test accounts everywhere they appear, and can be viewed as — never merged with, converted into, or mailed as real people.
- Everything received while the mode is on is marked test at the moment it arrives — submissions, applications, inbound mail, feedback — and audit rows written while it is on carry the test mark too, so the record of test work is itself marked.
- Turning the mode off purges the test data: test submissions and applications, the captured test mailbox, and the fictional people are removed or disabled. The purge touches test-marked records only; it never touches a real record, and a record with no test mark is not the purge's business.

**Production evidence.** SPILL: `netlify/lib/testing.mjs` — the mode is allowed only where its environment setting is set and a master administrator switched it on; mail is captured to a test mailbox and marked sent; fictional people load from the fixtures module; every submission received while it is on is marked test; turning it off purges the test records and disables the fictional people while never touching a non-test record. Supporting pieces: `netlify/lib/test-accounts.mjs`, `netlify/lib/testing-flag.mjs`, and the audit-log test flag migration.

**What a builder shows at handover.** The isolation test set, in the shape of SPILL's testing tests: with the mode on, a sent message lands in the test mailbox and nowhere else; a record received while on carries the test mark, audit rows included; with the mode off after a purge, no test record remains and every real record present before the test is still present, unchanged.

## 4. Mail hold — a sending hold that only an approval releases

**The rule.**

- A site that sends mail carries two holds: a site-wide sending hold, and a hold on an individual message. Either hold standing is enough to stop a send.
- While a hold stands, every claim path leaves held mail where it is. Held mail is not deleted, not resent, and not quietly dropped by a later run — it waits.
- Held mail is released only through an approval pane, by a person with the standing to approve sends, and releases go oldest first: an approver cannot pick a newer message over an older held one.
- The hold state is versioned and every change to it is edit-logged — who set or released a hold, and when, is part of the record.

**Production evidence.** Connect at `4b68f6d8`: `netlify/actions/mail.mjs` — a site-wide sending hold plus per-message holds, set and cleared by a top-tier administrator action; while a hold stands every claim path leaves held rows where they are; held mail is released only through the burst-approval pane, oldest first; the hold state is versioned and edit-logged. The kit's language material governs mail wording only; this standard governs whether mail moves at all.

**What a builder shows at handover.** A held-send test: with the site-wide hold on, a due message is claimed by no path and stays in place; with a per-message hold, that message waits while others send; a release through the approval pane sends oldest first; and the edit log shows each hold change with its version.

## 5. Status and health — the public answer never touches the database

**The rule.**

- The public status answer is built without the database, from check-in notes: each part of the site leaves a small note when it runs, and the status answer reads the notes. A part with no fresh note is reported as unknown — never as working. Silence is not health.
- The status answer and the health answer are kept strictly apart. The public answer names parts and their standing only.
- The private health answer, for administrators, names each registered connection and each setting it depends on as present or absent — never the setting's value. A health answer that prints a value has failed this standard, whatever else it gets right.

**Production evidence.** Connect at `4b68f6d8`: `netlify/actions/health.mjs` — the public status action answers with no database statement, built from timer check-in notes, a part with no fresh note standing as unknown; the administrator health action names every registered connection with its evidence and its setting names, each marked present or not, never a value. The statement-count suite counts both reads at zero statements and zero note writes.

**What a builder shows at handover.** The statement-count proof for both reads (zero database statements), a status answer with one part's note removed showing that part as unknown, and a health answer inspected for values — names and present/absent marks only.

## 6. Photo fetching — build time, from a constant allowlist, served self-hosted

**The rule.** This standard covers a site that fetches a linked photo at build time (the link-a-photo shape). It sits beside the photo rules in the gates, which govern which photos may be used at all.

- Fetching happens at build time only. A fetched photo is served self-hosted, so the page's image sources stay the site itself.
- The hosts a build may fetch from are a constant in the code — an allowlist written in the source, not a setting, not editable content, not environment configuration. Changing the list is a code change and a review, never a settings save.
- Every fetch is held to the same rules: secure scheme only, no credentials in the address, no private or local addresses, and the host on the allowlist.
- Every redirect is re-held to the same rules before it is followed. A redirect to an off-list host, a private address, or an insecure scheme ends the fetch.
- Caps are part of the fetch, not tuning: a size ceiling, a timeout, and a redirect limit, all named in the code.

**Production evidence.** Public: its design record states the discipline — linked photos are fetched once at build time; production refuses non-secure, credential-carrying, private-address and off-list hosts; the host list is a constant, not a setting; every redirect target is re-held to the same rules; the caps are a 25 MB ceiling, a 30-second timeout and at most five redirects; fetched photos are served by the site itself, and the content security policy keeps image sources to the site itself.

**What a builder shows at handover.** The refusal tests: an off-list host refused, a redirect to an off-list host refused, a credential-carrying address refused, a private address refused, an over-cap response refused — and one allowed fetch served from the site's own files.

## 7. Tutorial freshness — help that names what the build actually shows

**The rule.**

- In-product tutorials and recordings must name screens and controls that exist in the current build, by their exact on-screen names. A tutorial that names a removed or renamed control is a defect in the tutorial, found by check, not by a person mid-task.
- A recording is fictional in its people and its content, and read-only in effect: playing or making a recording performs no real action, sends nothing, and changes no real record.
- A recording is made from the current build. A recording made from older code is stale on its face, however accurate its script still reads.
- Freshness is checked mechanically where the site has tutorials: the check compares the tutorial's named screens, words and recorded actions against the current build, and runs with the site's check suite, not by hand before a release.

**Production evidence.** SPILL: its check suite holds tutorials to the current portal — the tutorials' screens, words and recorded actions must exist in the current portal, the recording must be fictional and answer only reads, and it must have been made from the portal's current code. The kit's language style guide already states the principle for help articles; this standard extends it to in-product tutorials and recordings, with the mechanical check.

**What a builder shows at handover.** The freshness check's output over the site's tutorials, and one planted stale name — a control renamed in a test copy — shown caught by the check.

## 8. Multi-instance sites — one build, many instances, configuration checked as code

**The rule.** Where one product runs as several instances (SPILL's multi-campus model: one repository, one tagged release, each campus its own site, database, domain and mailbox), instance configuration is code-shaped and checked like code.

- Every instance's configuration validates with no blocking finding before a build for that instance ships; an invalid instance configuration stops that instance's build, not the others'.
- Any module generated from an instance's configuration is checked for drift: the generated module in the build must match the configuration the build is for. A generated module that disagrees with its configuration is a finding, never a silent rebuild.
- Per-instance differences live in the instance's configuration and in the product's own settings surfaces — never in per-instance code branches.

**Production evidence.** SPILL: its check suite validates every campus configuration with no blocking finding, holds the generated campus module to the configuration the build is for, and holds the retired-origin redirect in the deployment configuration to the home campus's configuration.

**What a builder shows at handover.** The configuration validation output for every instance, and one planted drift — a generated module edited out of step with its configuration — shown caught.

## 9. Scheduled verification — the full check set runs on a rhythm, not on memory

**The rule.**

- A site with a backend carries one command that runs its full verification set — its check tiers, its browser set, and a second-engine accessibility cross-check reported alongside the first engine's results — and that command is what the schedule runs.
- The rhythm is weekly, whether or not anything merged. A quiet week is exactly when a drifting environment or a rotting fixture would otherwise go unnoticed.
- Any proof in the set that must be split across time (a lockout proof whose halves must run apart, for example) is part of the one command's design: the command states the split, and the schedule honours it.
- The scheduled run's results are sorted against the site's known-failures register (AGENTS.md, standing disciplines): a failure not on the register reads as new.

**Production evidence.** Connect at `4b68f6d8`: one scheduled command runs the check tiers, the browser set, the second-engine accessibility cross-check (report-only against the first engine's gate), and a lockout proof whose two halves run fifteen minutes apart — weekly, whether or not anything merged, exposed as a single package script with a schedule file generated for the host.

**What a builder shows at handover.** The one command, run once end to end, with its results sorted against the known-failures register, and the schedule artefact that runs it weekly.
