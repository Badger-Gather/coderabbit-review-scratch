# Email enablement

Until every step below is done, the build stays in test/paused mode: the database setting
`mail.mode` starts **paused**, the Netlify variable `SPILL_SENDING_ENABLED` starts **off**, and the
Mail Transport script does nothing unless its property `SPILL_TRANSPORT_ENABLED` is `true`. All three
must be on for anything to be sent. Turning on any one of them by itself sends nothing.

## 1. Find out what spill@badgersupports.org is

In the Google Workspace admin console for badgersupports.org, look it up:

| If it is… | Then |
|---|---|
| **A user mailbox** (licensed account) | Best case. The Mail Transport runs as this account. Plus-addressing (`spill+r…@`) works. |
| **A Google Group** | A group cannot run Apps Script or send mail on its own. Create (or choose) a licensed mailbox for SPILL — for example a dedicated `spill-transport@` account — give it **Send mail as** `spill@badgersupports.org` (verified in Gmail settings), add it to the group so it receives replies, and set the transport's `SPILL_SEND_AS` property to `spill@badgersupports.org`. |
| **An alias on someone's personal mailbox** | Do not run SPILL from a person's mailbox. Move it to a dedicated account as above. |

Write down which it is and who owns it in the handoff record (`docs/OPEN-QUESTIONS.md` lists this as
open). Coordinators get access through **individual Gmail delegation** of that mailbox (Settings ›
Accounts › Grant access), never a shared password, and only Response Coordinators and approved
backups get it.

## 2. Make sure mail from it is trusted

- In the admin console › Apps › Gmail › Authenticate email, **turn on DKIM** for badgersupports.org and
  publish the TXT record it gives you at the DNS host (Squarespace for badgersupports.org).
- Check the SPF record includes `include:_spf.google.com`, and that a DMARC record exists
  (`_dmarc.badgersupports.org`). These matter because SPILL's recipients are mostly `wisc.edu`
  (Microsoft 365), which filters unauthenticated mail.
- Plus-addressing: send a test to `spill+test@badgersupports.org` from another account. If it arrives,
  set Operations › Settings › **Sender identity** › `plus_addressing: true` (gives each reply a
  correlation token in the address). If not, leave it false — correlation still works through the
  mail thread, `In-Reply-To` and the `Reference: OM-…` line.

## 3. Install the Mail Transport

Follow `docs/APPS-SCRIPT-INSTALL.md` §E as the mailbox account. Run `verifyTransport()`: it checks the
backend key, labels, trigger inventory, send-as aliases and the remaining daily quota (Workspace:
1,500/day). Leave `SPILL_TRANSPORT_ENABLED` unset for now. Its first line should read
`Installed version: 13.1.0` or later: from 13.1 the logo is attached to each email, so it shows even
while the site's address is private or password-protected.

## 4. Review the templates

Portal › Website & email › Email templates (SPILL Technical Coordinator). Every template has a desktop and phone
preview with fictional data; the defaults are in `previews/email/`. Edit wording as you like —
publishing refuses a template that loses a required piece (for example the three responses or the
private link). Copy marked for approval is listed in `docs/CONTENT-APPROVAL.md`.

## 5. Test mode

Test mail can go out before the SPILL mailbox exists: install a **test transport** as your own
`@badgersupports.org` account (`docs/APPS-SCRIPT-INSTALL.md` §E2). It is given test mail only and sends it
from that account. Use it in step 4 below instead of, or as well as, the SPILL mailbox's transport. While
it is configured, all test mail goes through it. In testing mode it can also send a real copy of each
caught email to one test inbox (§E3).

1. Netlify: set `SPILL_SENDING_ENABLED=1` and redeploy.
2. Portal › Operations › Settings › **Designated test recipients**: add one or two staff inboxes,
   including at least one `@wisc.edu` address (to see Outlook's rendering). Only `@wisc.edu` and
   `@badgersupports.org` addresses are accepted.
3. Set **Sending mode** to **Test**. Only template tests and fictional test SPILLs leave now; real
   messages wait in the queue.
4. Mail Transport (the test transport, if you use one): set `SPILL_TRANSPORT_ENABLED` to `true`.
5. Website & email › each template › **Send a test**. Check every one arrives, in Gmail and in Outlook
   (desktop and phone), that links work, images show, and the plain-text version reads well.
6. Operations › Mail queue shows each test as *Accepted by the mail service*; the mailbox's Sent
   folder has a copy with its `Reference: OM-…` line.

## 6. Prove the reply paths

Still in test mode, with people who are in on the test:

1. A Response Coordinator creates a **fictional test SPILL** (Case queue › Create a fictional test
   SPILL) addressed to a designated test recipient, screens and clears it, and offers it to supporters
   who know it is a test.
2. One supporter replies to the offer with `ACCEPT` as the first line → the portal shows them
   accepted. Another replies `DECLINE`. A third accepts in the portal and replies with a response →
   it appears as a response version from email, with the quoted offer removed.
3. Reply to an offer from a different address → it lands in **Replies & exceptions**, not on the
   assignment.
4. Approve three responses, approve the package, send. The test recipient gets one email with all
   three responses and the resources; the private link opens the same package.
5. Reply to that final email → it appears in triage; nothing is sent back.
6. Check the mailbox labels: SPILL/Imported, SPILL/Exception, SPILL/Triage.
7. **Bounce check.** Add a deliberately non-existent `@wisc.edu` address as a test recipient and send
   it one template test. Within a few minutes Operations › Health counts one *bounced* message. If the
   notice lands in Replies & exceptions as "delivery notice could not be verified" instead, Gmail's
   notice carried no passing authentication: SPILL will then never act on bounces by itself, so a
   coordinator must watch exceptions for them. Remove the address afterwards.

## 7. Go live

1. Operations › Settings › Sending mode → **Live** (with a reason).
2. Netlify: `SPILL_SCHEDULER_ENABLED=1` (reminders, notices, applicants' Connect accounts, and the intranet
   sync every 5 minutes, around the clock, instead of half-hourly by day; the database then stays awake).
3. Intake: Netlify `SPILL_INTAKE_ENABLED=1` and Operations › Settings › *Accept new SPILLs* → on.
4. Watch Operations › Health for the first day: queue, uncertain sends, inbound exceptions.

To stop at any time: Sending mode → **Paused** (instant), or `SPILL_SENDING_ENABLED` off (on the next
deploy). Messages wait; nothing is lost; anything no longer warranted when sending resumes is
suppressed.
