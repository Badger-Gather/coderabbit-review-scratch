# Fictional walkthroughs

Each walkthrough below is executed by a test (named under it) against a real PostgreSQL database, and
most were also driven by hand in Chromium; screenshots are in `previews/screens/`. Every person,
message and address is fictional.

## 1. An ordinary SPILL, start to finish

*Test:* `test/scenario-ordinary.test.mjs` (8 steps). *Screens:* `home-*.png`, `coord-queue-*.png`,
`coord-case-*.png`, `supporter-*.png`, `coord-package-*.png`, `response-*.png`; email:
`previews/email/final_response-*.png`.

1. A student writes on the homepage from `Fictional.Spiller.One@WISC.EDU`. The address is normalised
   to lower case and checked against exactly `wisc.edu` / `badgersupports.org`. The CAPTCHA is checked
   on the server. In one transaction the SPILL (`SPILL-0001`), its encrypted identity mapping and the
   confirmation email are recorded; only then does the page say "Your SPILL is in." Pressing SPILL
   again (same draft) returns the same reference — no second case.
2. **Intake verification behaviour.** Receiving a SPILL does not prove the writer owns the mailbox.
   The confirmation goes to the address given (and says "if you didn't send this, reply"). The private
   response view later opens only from a link sent to that mailbox. A bounce of the confirmation is
   recorded as delivery evidence for the coordinator. Screening does not wait for mailbox
   confirmation.
3. Jordan (Response Coordinator) opens the case: original message; screens it (urgency Non-Urgent,
   topics), edits the screened version to remove "the club I joined in September", ticks *reviewed*,
   and clears it. A second coordinator's stale screen gets "changed since you loaded it".
4. *Recommend supporters* lists five open places and ranked candidates with reasons (Hollis is
   unavailable and is not listed). Jordan proposes five; **nothing is sent**; then *Approve and send
   offers*. Five individual emails leave; a second approval of the same proposals is refused. Each
   assignment records offer time, a 12-hour decision deadline, and its frozen 24/36/48-hour window.
5. Three supporters accept in the portal (the response clock starts at acceptance; a second accept
   changes nothing); one declines; one replies **ACCEPT** by email (authenticated, matched by thread).
   A forged reply without DMARC goes to exceptions.
6. Responses arrive by portal (with resource recommendations) and by email (quoted text and signature
   removed) into the same review list. A duplicate delivery of the same email is ignored.
7. Jordan requests a revision with feedback; the supporter revises; Jordan approves. A two-response
   package is refused; a three-response package with two resources is composed, previewed,
   and approved **for that exact content**. Changing a resource afterwards invalidates the approval.
8. Send: one email with all three responses, the resources and a private link; the SPILL closes.
   A second send is refused. The private page shows the same three responses; a tampered token or a
   missing cookie shows nothing; opening it changes nothing.
9. The writer replies "thank you" — it lands in **Replies & exceptions** as a recipient reply, the
   address is not stored, nothing is sent back, and the SPILL stays closed.

## 2. Practice SPILL to registered Student Supporter

*Test:* `test/practice.test.mjs`. *Screens:* `coord-practice-send-desktop.png`,
`coord-practice-review-desktop.png`, `admin-membership-*.png`; email:
`previews/email/practice_assignment-*.png`, `practice_approved-*.png`, `activation_confirmation-*.png`.

1. Morgan (Membership) opens **Send practice SPILL…** in the Administration workbook. Only Harper and
   Indigo are offered (Jules's onboarding is incomplete). The preview shows the owner's scenario
   ("Adjusting to college and feeling disconnected") and the deadline as a rule ("12 hours after this
   email is sent").
2. The dialog sends a Google identity token proving it is Morgan; the command executes once. Sending
   the same command again — from the workbook or the portal — returns "duplicate". A request with only
   a claimed address becomes a "confirm in the portal" link instead; a token for someone without the
   permission is refused.
3. Harper receives one email (`PRAC-0001`), replies `accept`; the response clock starts. Harper writes
   a first response in the portal. No live SPILL number was used and Harper cannot open live work.
4. Jordan drafts feedback, previews the email, approves it (only then is it sent); Harper revises —
   both versions stay on the same attempt; Jordan approves. The approval email says Membership still
   has to approve activation; it does **not** say "registered".
5. Morgan sees Harper as *Awaiting Membership Activation*; Jules cannot be activated (missing items are
   listed); a Response Coordinator cannot activate. Morgan approves: SSID `#1001` is issued and only
   now does "You're a registered Student Supporter!" go out.

## 3. A flagged SPILL and leadership review

*Test:* `test/flagged.test.mjs`. *Screens:* `coord-leadership-*.png`.

1. A SPILL has been cleared and offered; one supporter accepted and has a draft. Jordan **flags** it
   (reason required). Instantly: every assignment is held, queued supporter mail is suppressed, and
   both confirmed Associate Directors get an alert with only the SPILL ID, time and a protected link.
2. The supporter now sees "moved to leadership review" and no text; submitting is refused; their draft
   is kept. Matching and clearing are refused. A late email from the supporter is kept in restricted
   triage and changes nothing.
3. Priya (Associate Director of Badger SPILL) assigns herself, records the UHS advisor consultation, opens the
   Student of Concern form (recorded only as *opened*), and reveals the submitter's address — shown in
   that reply only, recorded as a reveal by Priya at that time, never written to the audit log. A
   Response Coordinator cannot use that reveal. Priya records that she submitted the report, records a
   disposition and closes the review: **Closed by leadership**. No path returns it to supporters.

## 4. Purging an identity mapping

*Test:* `test/purge-concurrency.test.mjs`. *Screens:* `admin-purge-preview-*.png`.

Avery previews: the delivered, closed SPILL is purgeable; an open one is blocked ("workflow still
open"). A wrong confirmation or a stale preview is refused. After the purge the ciphertext and salt are
gone, the writer's private link and session stop working, renewals and lost-link requests reach no
one, coordinators see "Identity mapping purged", the identity workbook row is cleared, and a mapping
that a restore brings back is purged again from the tombstone or the ledger.

## 5. Two coordinators at once

*Tests:* `test/purge-concurrency.test.mjs`, `test/intake.test.mjs`. Two coordinators approving the same
offers at the same moment: one succeeds, the other is told the case changed; five offers, not ten. Three
simultaneous final sends: exactly one email. Six simultaneous identical intakes: one SPILL, one
confirmation.
