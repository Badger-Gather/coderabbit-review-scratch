---
describes:
  - netlify/functions/api.mjs
  - netlify/lib/fields.mjs
checked: 2026-08-02
---
# The backend, in plain terms

Written 30 July 2026, when the Google Apps Script backend was replaced. This is the document
to read if you inherit this site and nobody is left to ask.

## What the pieces are

There are three, and no more.

**The site.** Everything a browser downloads — the pages, the pictures, the training. It is
built from the `repo/` folder and served by Netlify.

**One function.** A single small program at the web address `/api`. Every action the site
performs — signing in, saving progress, editing a page — is one message to that address. It is
the only thing that can read or write anything.

**One database.** A Postgres database that Netlify creates and looks after. It holds the
roster, the passwords (scrambled, see below), progress, and everything the organisation has
edited.

`badgersupports.org` is untouched by all of this. It stays on Squarespace, and the only change
anyone ever makes there is a single record pointing `home` at Netlify.

## What it costs

Netlify meters this in **credits**. The numbers, because guessing at them cost a month of them
in a day:

| | Free | Pro (the current plan) |
|---|---|---|
| Credits a month | 300 | **3,000** |
| A production deploy | **15, flat** | 15, flat |
| A deploy that fails | 0 | 0 |
| A rollback: publishing an earlier deploy again | 0 | 0 |
| What happens when they run out | the site **pauses** | the site pauses |

**There are no deploy previews and no branch deploys** — his correction of 31 August 2026,
recorded in `CLAUDE.md`, which is the rule that wins. A push to any branch other than `main`
deploys nothing at all: there is no free preview URL to look at a change on, and `npm run check`
on the laptop is the only proof there is before a push. *Corrected 16 September 2026 (CONT-5 /
DEP-7): this table carried a row pricing "a deploy preview or branch deploy" at 0 in both
columns, which is the price of a thing that does not happen, and it read as an invitation to use
one. Four statements in this repository disagreed about this; they now say one thing.*

Auto-recharge is **off**. That is the right setting: running out pauses the site instead of
billing somebody, and a paused site is a problem you find out about, whereas a bill is one you
find out about later.

**Reading the deployed site is metered too.** Loading pages, calling `/api` and running the checks
against the live site draw on the same credits: 2 for every 10,000 requests, 20 a gigabyte served
and 10 a gigabyte-hour of the function running (the meters, below). A deploy is 15 credits however
small, so publishing is still the cost that matters. *Corrected 25 October 2026 (XSEC-4): this
paragraph said reading costs nothing, which was never true of the credit plan.*

Nineteen production deploys in one day is what forced the upgrade from free to Pro, and every
one of them was "let me deploy and see whether that worked". The whole local rig below exists so
that question has a free answer.

The database is billed from the same credits: its compute counts with the function's and its
traffic with the site's bandwidth. Read the real figure on the billing page after a busy week and
write it down; if the trend heads for the allowance, make the site lighter rather than paying.
*Corrected 25 October 2026 (XSEC-4): this said the database had its own free limits.*

### What each Netlify feature costs, and whether it is on (XSEC-4)

Read 25 October 2026 from Netlify's public documentation: *How credits work* (updated 12 August
2026), *Forms usage and billing* (16 September), *Observability* (11 September), *Rate limiting*
(17 September), *Traffic rules* (8 October), *Scheduled functions* (3 October), *Secrets
controller* (17 October 2025), the security overview (13 February 2026) and, for Web Analytics,
*Web Analytics* (3 October 2026), *How Web Analytics works* (16 December 2025), *Web Analytics
usage and billing* (11 September 2026), *Credit-based pricing plans* (1 September 2026) and
*Legacy pricing plans* (10 January 2026). **No project or team setting was read.** Where this
repository does not decide whether a thing is on, the table says **unknown**, and the dashboard
holds the answer.

| Meter | What it counts | Credits |
|---|---|---|
| Compute | every Function, ordinary, scheduled or background, and the database's compute | 10 a gigabyte-hour |
| Bandwidth | everything served, the API's answers and the database's traffic included | 20 a gigabyte |
| Web requests | page loads, `/api` calls, files, redirects, edge functions | 2 per 10,000 |
| Netlify Forms submissions | a form Netlify itself captures | free |
| AI | not used here | 180 a dollar |

| Feature | Fee | Here |
|---|---|---|
| Netlify Forms | free and unlimited on credit plans; the page prices neither its notifications nor its spam limits | **not used.** The intranet has no Netlify form; the website's forms come in through `publicFormIngest`. A second capture in Netlify Forms would be the public website's to own, with only low-sensitivity fields and never the full answers (XSEC-4 Build 4, waiting on the exchange folder it needs) |
| Observability | included and on by default; Pro shows the past 7 days | **unknown** whether anybody reads it; nothing here depends on it |
| Web Analytics | the credit plans list it in Pro, with 30 days of history, and meter nothing for it; its own billing page still speaks of a monthly add-on charged by pageviews, and the legacy plans priced it at $9 a site a month, so whether it costs anything here is read on the billing page | **he reports turning it on** (24 Oct 2026); which project it covers, and whether it is billed, is read in the dashboard (Analytics & metrics › Analytics, per project), never from here. It reads Netlify's own server logs: no script, no cookie, nothing added to a page. It shows pageviews, unique visitors (distinct IP addresses a day), top locations, top pages, 404s, top sources and bandwidth, and no person; the pages do not say how long the addresses are kept. The intranet's screens are `#/` addresses, which never reach a server, so it could not tell which screen anybody opened. Whether to keep it on is Nicholas's decision, beside the no-tracking rule (`CLAUDE.md` rule 5) |
| Rate limiting | no fee is stated; Pro allows 5 rules a project, written in code | **not applied.** One rule is written up as proposed, local and not live, in the per-minute section above; the router's own ceiling stands without it |
| Traffic rules (block by address or country) | no fee is stated; Pro allows 10 rules | **unknown**; this repository sets none |
| DDoS protection | on every plan | on, by Netlify, with nothing to set |
| A web application firewall | the overview does not say which plans have one | **unknown** |
| Rollback | 0, the table at the top of this section | **unverified**: publishing an earlier deploy from the dashboard has not been tried on this site, so `git revert`, a new deploy at 15, is the route written down (*Undoing a deploy that reached members*, below) |
| Headers and redirects in `netlify.toml` | no fee of their own; each redirect is a web request | used: the security headers and the enforced content policy |
| Secret scanning | no fee is stated; it runs on every build once a variable is marked secret, and fails the build when it finds one | **unknown**: `docs/BUILD-AND-DEPLOY.md` §8 says the four keys must be marked secret, and whether they are is read in the dashboard, never from here |
| Scheduled and background Functions | billed as compute | **none.** The site has one function, `/api`, and the mail sender's five-minute timer, once installed, is a Google Apps Script outside Netlify. **A new Function or schedule is not free**: every run is compute, so its cost is its run time times its memory, measured before it ships |

## Building it without deploying

Everything runs on a laptop, against the real function code, for nothing:

```
node ops/check.mjs            # ~90 seconds: the gates and every suite
node ops/check.mjs --browser  # ...and drive the real pages in a real browser
node ops/dev.mjs              # a local copy of the site you can click around
```

`ops/dev.mjs` serves the site and runs the **same** function code against **PGlite** — Postgres
compiled to WebAssembly, running inside the same process — applying the **same** migration files
the deploy applies. Same code, same schema, no network, no account, no credits.

`ops/check.mjs` gives every suite a **fresh database**, because the suites deliberately mistype
passwords to prove the lockout works, and sharing one database across them locks the build
account out — the lockout doing its job and the suites failing for the wrong reason.

It ends with a verdict line. *"everything passed — this is worth a deploy"* is the only sentence
that should start a deploy.

## Signing in

Someone types their wisc.edu address and a password. The function checks it and, if it
matches, sets a **cookie** — a small token the browser sends back on every message. The page's
own code cannot read that cookie, which is the point: a bug or a bad script on the page cannot
steal a signed-in session.

Passwords are checked in a fixed order, and only the first one that exists is ever tried:

1. **Their own password**, if they have set one.
2. **A reset code**, if a director has issued one.
3. **The starting password** from the roster upload.

So once someone sets their own password, their starting password stops working — permanently.
That is what makes changing a password mean something.

### What is stored, and what is not

No password is stored. What is stored is the result of running the password through **PBKDF2
with 210,000 rounds of SHA-256** — a deliberately slow calculation. Slow is the feature: it
costs the site about twenty milliseconds per sign-in and it costs anyone who steals the
database an unreasonable amount of time per guess. The number of rounds is stored next to each
password, so it can be raised later without anyone having to change theirs.

The starting passwords from the upload are scrambled the same way, the moment they arrive. The
file you uploaded is not kept. Nobody — not a director, not whoever maintains this — can read a
password back out.

### What is kept, and what is deleted on a clock

Written 16 September 2026, measured from the code the same day. Four stores trim themselves and
two do not, and the two exceptions are the ones somebody will ask about.

| Store | Trimmed by | When |
|---|---|---|
| `signins` | `netlify/lib/auth.mjs` on every sign-in, and migration `007` on deploy | older than 12 months |
| `usage` (feature-use) | `netlify/actions/usage.mjs` on the press that writes a row | `USAGE_RETAIN_DAYS` |
| `credentials`, `kind = 'reset'` | the expiry column, at sign-in | `RESET_CODE_TTL_HOURS` in `auth.mjs` |
| event photographs (`evimg:`) | `netlify/actions/events.mjs`'s sweep | `TTL_DAYS` after the event ends |
| **the edit log (`edits`)** | **nothing** | **never** |
| restore points | pruned on write | the newest `VER_KEEP`, `netlify/lib/versions.mjs` |

**The edit log is never trimmed, and that is the design, not an oversight** (EDIT-9). Nothing in
`netlify/`, `ops/` or `gates/` holds a `DELETE FROM edits` — checked 16 September 2026 — and §7 of
the privacy notice (`repo/modules/legal.json`) rules it: "Acceptance and administrative-change
records: may be retained for an extended period … to preserve evidence of the version accepted,
organizational actions, security events, and record integrity." So the code and the notice agree.
It is a capacity question and not an honesty one: one row per administrative write, forever, each
carrying a JSONB before-image, and the table is deliberately not in the downloaded copy — so it is
invisible in the file sizes anybody looks at. If a ceiling is ever wanted, the shape already
exists: one bounded `DELETE` in the write path, the way `auth.mjs` trims `signins`.

**Event photographs are purged `TTL_DAYS` after an event ends, permanently, and the pane does not
say so** (EDIT-10). `netlify/actions/events.mjs` sweeps `evimg:` rows on a clock it holds itself —
`TTL_DAYS` and `PURGE_ENABLED` at the top of that file, 30 days and on when this was written. An
image whose event no longer exists goes on the **next** sweep, immediately, not after the window.
**The only way back is a copy taken before the sweep**: `evimg:` rows travel in the whole-intranet
download, so a backup taken beforehand recovers one and nothing else does. Tell a director that
before they delete the event, not after.

### The lockout

Two limits, and they are deliberately very different:

- **Five wrong guesses at one address in fifteen minutes** locks that address for fifteen
  minutes. This is the real protection. It expires by itself; nobody has to unlock anything.
- **Fifty wrong guesses from one network in fifteen minutes** locks that network. This one is
  high on purpose. Everyone on campus wifi shares a handful of network addresses, so a low
  limit here would lock out the whole organisation on a busy Monday. The first test run of this
  system locked itself out at five, which is how we know.

Fifty is a starting figure, not a measurement. The sign-in log records every attempt with its
reason; check it against that number after the first week and move it on evidence.

Every failure says the same thing — *Incorrect email or password* — whether the address exists
or not. That is intentional: a more helpful message would tell a stranger which addresses are
real.

## The per-minute ceiling, and an edge rule that is proposed — local, not live

The function counts every call before it answers one (`netlify/lib/ratelimit.mjs`; the figures
are `LIMITS` there): each signed-in member per minute, signed-out callers per network per minute,
and the whole site per day. Twenty-three actions are called by other servers rather than by a
person — Badger SPILL, the public website, the newsletter and mail scripts, the volunteer backup —
and each server has a bucket of its own (`SERVICE_BUCKETS` in the same file).

**Since 25 October 2026 (XSEC-3) the router checks a server's signature or key before it counts
anything.** A call that fails the check is answered "Unknown action." and counted nowhere, so a
stranger who knows an action's name can no longer fill Badger SPILL's bucket and shut it out of
its own sign-in. A call that passes is counted in its server's bucket at the per-person ceiling.
The last section of `ops/suite_matrix.mjs` proves each of those against a running rig, and was
calibrated against three deliberately broken routers.

**What that cannot stop is the invocation itself.** Every request that reaches `/api` runs the
function, and Netlify bills the run whether the answer is a page of data or "Unknown action." The
limiter decides the answer; it cannot decide whether the function ran. Only a rule at Netlify's
edge, which refuses a request before any function starts, does that.

**The rule is written here and not applied.** Switching it on is a deploy, and its figure decides
who is refused, so it is Nicholas's to switch on.

**Where it goes.** Netlify's published request order ("Request chain", docs.netlify.com, read 25
October 2026) puts rate limiting third, ahead of every function, and serverless functions tenth —
and says redirects are evaluated only "when no function handled the request". `/api` is always
handled by this function, so a `[[redirects]]` rule carrying a `rate_limit` block on `/api` is not
documented to apply, and it is not proposed. The documented form is the function's own config, in
`netlify/functions/api.mjs`:

```js
export const config = {
  path: ["/api", "/o/*", "/p/*"],
  rateLimit: { windowLimit: 1200, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
```

That one rule covers every address the function answers, so it covers `/o/*` too — the open pixel in
sent mail, which is itself a way to run the function without signing in. A mail service fetching
one pixel per member per newsletter never comes near the figure. The team is on Netlify's Pro
plan (read from the account, 25 October 2026), which allows five such rules per project; this is one.

**The figure is a starting figure, not a measurement.** Nothing the site records counts requests
per address per minute, and everyone on campus wifi shares a handful of addresses — the reason the
network lockout above is fifty and not five. Twelve hundred a minute from one address sits far
above what a room of members sends and far below what a loop sends. Move it on the function's
invocation count after the first week, the way the lockout figure is moved on the sign-in log.

**Before it is switched on:**

1. **There is no dry run.** The first deploy carrying the rule is the test.
2. **A rule that fails Netlify's validation does not fail the deploy.** Read the deploy log: a
   valid rule is listed there, and no listing means no rule.
3. **It can take up to ten seconds after the deploy before Netlify starts refusing.**
4. **A refused member does not see the limiter's sentence.** Netlify answers 429 with a body its
   documentation does not describe. The client reads every answer as JSON (`apiReal` in
   `repo/assets/js/app.js`), so a member refused at the edge sees "Unable to Connect to the
   Server. Try Again." — the same sentence as a dropped connection, not "The site is receiving
   requests faster than a person can make them".
5. **Proving it refuses costs invocations.** The only proof is to send more than the figure from
   one address, and every call up to the figure runs the function. That read-back is his to
   approve, like the deploy.

**To undo it**, take `rateLimit` out of the config and deploy; the next deploy carries no rule.
The router's own checks above do not depend on it and stay as they are.

## Who is emailed, and when — what exists, and what is proposed (XSEC-4)

Written 25 October 2026 from the code, for Nicholas to rule on. **Nothing here sends an email or
changes a setting.** The first table is what the site can send today. The second is what the
website's forms would add; none of it is built.

**How every email leaves.** The site sends nothing itself. Each email is a row in `mail_outbox`; a
Google Apps Script (`tools/apps-script/mail-sender.gs`) asks `mailTransport` for the rows that are
due, sends each with Gmail and reports what happened. The row's state is the record of it:
`pending` waits for a press, `approved` is due, `sending` is claimed under a ten-minute lease and
never handed out twice, then `sent`, or `failed` with Gmail's reason, or `removed` with who removed
it. Sent and removed rows are kept 365 days after they close and tests 30 (`MAIL_RETAIN_DAYS`,
`MAIL_TEST_RETAIN_DAYS` in `netlify/lib/mailtpl.mjs`).

### What exists

| Email | Sent when | To | Who lets it go | Never twice, because | After Gmail refuses it | Code · test |
|---|---|---|---|---|---|---|
| Welcome | an account is made — wizard, full form, roster upload, finished invitation — while the welcome switch is on, for an active person in a chosen role | the new account holder | a super admin's Send in the review pop-up; an invitation whose own email went carries its welcome without a second review | one open welcome per person (`mail_outbox_one_open_idx`) | waits for a super admin's Try Again | `queueWelcomes` in `mail.mjs` · `ops/suite_mail.mjs`, "the same upload again makes nobody and queues nothing more" |
| Announcement | a super admin chooses people | those of them who are active | the same press | one open announcement per person | the same | `adminMailQueue` · `ops/suite_mail.mjs`, "…the announcement queued one, naming the missing, the suspended and nobody twice" |
| Test | a super admin presses Send a Test to Me | that super admin and nobody else | the press is the review; at most 20 a day each | — | — | `adminMailTest`, `adminVolWordsTest`, `adminInviteWordsTest` · `ops/suite_mail.mjs`, "…while a test still goes, to the super admin who pressed and nobody else" |
| Volunteer confirmation | a member signs up for a shift while volunteer email is on | that member | the switch is the approval: `approved` from the start | key `vc:` + sign-up | tried again after 10 minutes, then 20, three tries in all (`VOL_MAX_TRIES`, `MAIL_RETRY_STEP_MIN`, `MAIL_RETRY_CAP_MIN`); a refusal about the address, or one the sender could not find in its Sent folder, stays failed for a person | `mailConfirm` in `volunteer.mjs` · `ops/suite_volunteer.mjs`, "a sign-up queues its confirmation, approved, from the volunteer sender" |
| Volunteer change | a sign-up's role, date or time changes after its confirmation went | that member | the switch | key `vx:` + sign-up + change; a waiting one is replaced, keeping what they were last told | the same | `mailChange` · "…and no change notice is queued while the confirmation has not gone" |
| Volunteer cancellation | a director takes someone off or cancels the event, unless they chose to tell nobody; a member who cancels their own only once the confirmation went; none after the shift has started | that member | the switch | key `vk:` + sign-up | the same | `mailCancel` · "cancelling takes out the waiting reminder" |
| Volunteer reminder | the event's reminder hours before that person's own start, inside eight days | that member | the switch | key `vr:` + sign-up + start; a moved shift takes the old one out | the same | `volSweepReminders` · "…and a reminder due 24 hours before the person's own start" |
| Volunteer message | a director allowed to message writes to an event's volunteers | the roles and shifts chosen | the director's press, after a sample; at most 5 messages an event a day | key `vm:` + press + person | the same | `adminVolMessage` · "a message sent twice with the same press is one email per person" |
| Invitation, and reminders on days 4 and 11 | a director presses Email the Invite | the invited address | the invitation setting: the director's press, or a super admin's review, which is the default | key `inv:` + invitation + link + part | the same | `queueInvMail` in `invites.mjs` · `ops/suite_invite.mjs`, "…the reminders on the fourth and eleventh days" |

Volunteer and invitation mail go only from directors@badgersupports.org, and nothing falls back to
anybody's own account. A super admin sees the count of welcome and announcement emails still to
send on the Admin tab, on every page; volunteer and invitation emails are not in that count
(`counts` in `mail.mjs`).

### What the website's forms would add — proposed, not built

| Email | Sent when | To | What it may say | Never twice, because | Where it stands |
|---|---|---|---|---|---|
| Receipt | an answer is stored the first time: `publicFormIngest` answers `stored: "new"`, and a retried delivery `"already"` | the address the person gave, on a form that asks for one and is not anonymous | the form's title, the date and the reference; never an answer, a file or another person's name | key `rc:` + reference | **proposed.** Nothing in this repository sends one. Whether the public website does is outside it, and is the first question the `to-public/` handoff would ask |
| New answer | the same moment | the directors who hold that form's read grant, never any other | the form's title and a link; never a name, an answer or a file | key `na:` + reference + director, or one digest each a day | **proposed** |
| Assigned, or needs action | a director presses a button that names the owner on an opened answer, never the save itself | the owner, who may still read that form | the form's title and a link; never a name, an answer or a file | key `as:` + reference + owner + when it was assigned | **proposed.** An answer has an owner, set by a person on the opened answer. No email is built |
| Owner's deadline digest | a day on which an open answer of theirs is due or late | each owner, for the forms they may still read | a count and a link; never a name, an answer or a file | key `dd:` + owner + the day | **proposed.** An answer has a due date. No email is built |
| A decision told to the applicant | a director decides on an application | the applicant | approval exists: the account invitation above, which carries the person's name and address, the inviter's name, the link and when it expires (`queueInvMail`). A decline would be shown to the director and sent on a press, the way Email the Invite is | key `dc:` + reference | **approval exists; a decline is proposed** |
| Failed mail | an email has stayed `failed` | super admins | a count and a link; never an address | one a day | **proposed.** Today the count is on the Admin tab, for welcome and announcement mail only |

### The rules every row keeps

1. **No email on a save, an open or a sync.** A status change, a note, a file opened and the
   public website's retried delivery send nothing; only the moments named above do.
2. **No answer is echoed.** No email carries an answer, a file or an attachment. The staff form's
   confidential columns, `work_study` and `commitments`, never appear in an email, a Change History
   row or an invitation.
3. **An anonymous form has no receipt.** It holds no address, and nothing may add one
   (`publicsite.mjs`: "An anonymous form stays anonymous").
4. **A referral or a news email is not consent.** An address given about somebody else, or one
   on the newsletter's list, is never a reason to email that person about a form.
5. **An email-list request is not Group membership.** `subscribed` is a director's record that somebody
   added the address to the Google Group by hand, and makes the person a member of nothing on the intranet.
6. **Every email the forms add is a row in `mail_outbox`**, with a key that makes it once only, a
   state a super admin can read and the volunteer mail's retry — never a second sender.

**His to decide:** who sends (directors@badgersupports.org, as volunteer and invitation mail do,
or another account); which rows are built, and whether a new answer is one email each or one
digest a day; how long a receipt's row is kept (365 days, as every other email, or shorter).

### What the recheck of 25 October found

The rule of 24 October — a director without a form's read grant is told nothing about its answers
— was rechecked through the hand-over, the list, an opened answer, a file, an approval and Change
History.

- **Held.** A director without the grant is told an application is not here; a confidential
  column appears only on the opened answer, to a director who may read it; an approval's
  invitation takes the name, address, pronouns and phone, and for a staff approval the first choice of directorate and the hours, and no other answer (`readableForms` and
  `mayRead` in `publicsite.mjs`; `ops/suite_forms.mjs` sections 4 and 5).
- **Held, and now proved.** No Change History row holds an applicant's answer, a file's name, a
  confidential column or a director's note, and an applicant's address appears only as the target
  of an approval (`ops/suite_forms.mjs` section 10; five planted leaks, each caught).
- **Not hidden.** Change History is read by every director (`adminEdits` and `adminEditsCsv` in
  `netlify/functions/api.mjs`), so a director without the grant can still read that an answer
  exists: its reference, its form, its status changes, the question beside a file someone opened,
  and for an approved application the applicant's address beside its reference. The Invitations
  list shows every director a member invitation's name and address, and that it came from an
  application, but not which. **This is a finding, not a fix.** Hiding those rows from a director
  without the grant, keeping them with the reference and form taken out, or leaving them is his
  choice.

## Four honest limits

These are facts about how this works, not things waiting to be fixed. They belong in any
conversation about how private the site is.

1. **The site itself is public.** Anyone can load the page. It shows nothing until the backend
   answers, and the backend answers nothing without a session — but the address is not a
   secret and the shell is not a locked door.
2. **A signed-in member can copy what they can read.** The training is "proprietary" in the
   sense that it is not in a public code repository and cannot be read without an account. It
   is not protected against someone who has an account and a keyboard.

   *This became true on 1 August 2026 and was not before.* Until then the compliance training
   and the Skills Guide were static files on the CDN and anyone with the address could
   download them. They are now derived into the function bundle and served by `moduleContent`
   at tier `user`. Point 2 was written aspirationally; it now describes the site.
3. **Starting passwords are only as strong as what goes in the upload.** The lockout is what
   makes a short one survivable, and everyone is asked to change theirs on first sign-in. A
   campus card number used as a password is also a physical credential — worth a thought when
   choosing what to put in that column.
4. **The rest of the module JSON is still fetchable by address.** The resource list, the
   contacts map, the changelog, the job aids, the legal pages — around 160 KB — sit on the CDN
   and anyone who knows the address can download them. **This is a decision, not an oversight:
   Nicholas ruled on 1 August 2026 that the two authored files move and the rest stays.** The
   reasoning is worth keeping: the resource list is crisis phone numbers, and a login between
   a person in trouble and a phone number is a cost with no benefit. None of it holds a
   member's name, address or personal detail — the roster lives in the database and is read at
   runtime.

   Moving more later is a one-line change: add the module's id to `GATED_MODULES` in
   `ops/publish.mjs` and to `GATED_MODULE` in `repo/assets/js/app.js`. The build refuses to
   run if the two disagree.

## The first account

Nothing is ever loaded from a code repository — no roster file, no password file. So the very
first account is created through the running site, once, by a one-time key held as a Netlify
environment variable. That path refuses **once two accounts exist** — the ceiling is two, the
person who runs the organisation and one fictional account to build against — so on any real
roster it can do nothing at all, even for someone holding the key. Every account after the first
arrives by roster upload.

**Below that ceiling it deletes.** Called with `replace`, it removes the named account's rows from
`credentials`, `sessions`, `progress`, `prefs` and `people` before inserting. That is only
reachable on a nearly-empty database, which is exactly the state a recovery starts in. *Corrected
16 September 2026 (CONT-13): this paragraph said the path "refuses the moment a single account
exists", and so did the handler's own comment three lines above the one that states the ceiling
correctly. Nothing behaves differently — the harm was that this is the sentence somebody quotes
when deciding it is safe to leave `BOOTSTRAP_SECRET` set.*

**After the first account exists, delete the `BOOTSTRAP_SECRET` environment variable.** It can
no longer do anything, and an inert secret still reads as a live one to the next person.

## If every super-admin login is lost

Written 16 September 2026 (CONT-1), because until then there was no route at all — through the
site, through any action, or through any written procedure — to create or recover a super admin
on the live database, and the day the last working super-admin login went, administrative
control of the intranet went with it.

**Read the four closed doors first**, because the obvious ones do not work and trying them costs
an afternoon. Each was checked against the code on 16 September 2026:

1. **`bootstrap` is shut twice over.** `netlify/functions/api.mjs` refuses unless
   `BOOTSTRAP_SECRET` matches, and that variable was deleted from the Netlify environment on
   7 September 2026 (`QUEUE.md`). Setting a new one does not reopen it: the same handler holds
   `const CEILING = 2` and refuses once the roster is at or above it, and the roster is the size
   of the organisation.
2. **Only a super can make a super.** `adminSetTier` is `tier: "super"` in
   `netlify/actions/people.mjs`.
3. **Only a super can reset a super's password.** `adminResetPassword` is `tier: "admin"` so a
   director can reset a *member*, but `credentialTargetRefusal()` refuses any target above
   member unless the caller is a super.
4. **There is no forgot-password flow.**
   `grep -rn "forgotPassword\|requestReset\|emailReset\|sendReset" netlify/` returns nothing.

`wouldEmptySuper()` stops the last super being demoted or deactivated. It does nothing about
that account being forgotten, locked out, or belonging to somebody who has graduated.

### The standing mitigation, which is cheaper than the recovery

**Keep at least two active super admins, belonging to two different people.** Not one person's
two addresses — the failure this guards against is a person, not an account.

**Measured live at 08:50Z on 16 September 2026: five.** That is a dated snapshot and nothing
keeps it true; re-count it at **`#/admin/people` → Role filter → Super admins** whenever the
board changes, and again at every handover.

### The recovery itself — a direct SQL write

This is the last door. It needs the database connection string, and **nothing on the site will
give it to you**: it is set for the deployed function by Netlify's own database extension, which
is why it never appears in a `grep -rn "process.env" netlify/`.

**Where the string is.** Two places, and only two.

* **The Netlify *Database* page** for this site (or `npx netlify-cli db status`). That page also
  carries an **"Allow personal access tokens full access"** switch which must be **on** to write
  and turned **off** again afterwards. This needs Netlify team access — the ownership table
  below.
* **Nowhere on the laptop.** No connection string is kept in a file. For a task that needs the
  live database, Nicholas gives the session a key for that task; the session holds it only in its
  shell and writes it to no file, log or handoff. See *Live reads* below.

**Connect over HTTPS, not port 5432.** `pg` on 5432 times out from a container (the host resolves
IPv6-only); the HTTP driver on 443 works. From the laptop, `getDatabase({ connectionString })`
from `@netlify/database` — the object it hands back is not itself callable, so use
`db.sql || db.query`, bound.

**Step 1 — mint the password hash. Do this before touching the database.** The columns are not a
password, they are PBKDF2-SHA256 as `netlify/lib/auth.mjs` computes it: a 16-byte random salt as
hex, `PBKDF2_ITERATIONS` rounds, a 32-byte key as hex. One command, which reads those two
constants out of the file rather than repeating them, so it cannot drift from what sign-in will
check:

```bash
node --input-type=module -e '
  const { newSalt, hashPassword, PBKDF2_ITERATIONS, PBKDF2_ALGO } =
    await import("./netlify/lib/auth.mjs");
  const salt = newSalt();
  console.log(JSON.stringify({
    algo: PBKDF2_ALGO, salt, iterations: PBKDF2_ITERATIONS,
    hash: await hashPassword(process.argv[1], salt),
  }, null, 2));
' '<a long password you have written down>'
```

**Step 2 — the four statements**, in this order, for one person who is already on the roster.
`<address>` is their lower-cased wisc.edu address, which is the primary key of `people`.

```sql
UPDATE people
   SET tier = 'super', active = TRUE, must_change = TRUE, updated_at = NOW()
 WHERE username = '<address>';

DELETE FROM credentials WHERE username = '<address>';

INSERT INTO credentials (username, kind, algo, hash, salt, iterations)
VALUES ('<address>', 'starter', 'pbkdf2-sha256', '<hash>', '<salt>', <iterations>);

DELETE FROM sessions WHERE username = '<address>';
```

That is exactly the shape `bootstrap` writes and no other: `kind` is `starter`, so the account is
asked to set its own password at the first sign-in, and `must_change` says the same thing a second
way. The `DELETE FROM credentials` is what retires whatever was on the account — an old password,
a dead reset code — so the row you just wrote is the one sign-in reaches. The `DELETE FROM
sessions` closes anything still open in somebody's browser.

**Then sign in, set a password, and immediately restore the mitigation**: promote a second super
through the site, so the next person never has to open this section.

**Three things the database will refuse, and each is telling you something.** `tier` accepts only
`member`, `director` or `super`; `kind` accepts only `own`, `reset` or `starter`; `iterations`
must be at least 100,000. A statement rejected by one of those is a typo, not a locked door.

**Sign-in is restricted to connections from the United States.** If the recovery is being done
from elsewhere, that is the next thing that will refuse, and it refuses at the sign-in, not here.

**These four statements were run, not reasoned about.** 16 September 2026, against a throwaway
PGlite database carrying the same migration files a deploy applies (`BSI_LOCAL_DB=1`), on a roster
holding an unreachable super and one director: before, `verifyPassword()` answered
`{"ok":false,"how":"no credential"}`; after, `{"ok":true,"how":"starter"}` with the row reading
`kind starter · pbkdf2-sha256 · 210000`, the person at `tier super` with `must_change` true, and a
wrong password still refused. Nothing was run against the live database.

**What this section deliberately does NOT do: change `bootstrap`.** Widening the ceiling, or
adding a break-glass action, is a design decision with a real cost — it is the one door that can
mint an administrator without an administrator, and it was closed on purpose. **That is
Nicholas's fork, not this document's**, and the two branches are: leave `bootstrap` shut and keep
this SQL procedure as the recovery, or reopen a guarded version of it and accept a second live
route into the roster. Nothing here has changed the code either way.

## Where the settings live

| What | Where |
|---|---|
| Database connection | Set by Netlify automatically. Never written in a file. |
| The one-time key for the first account | Netlify environment variable `BOOTSTRAP_SECRET`. Delete it once used. |
| Which address the site answers to | Netlify domain settings, plus one CNAME record at Squarespace |
| The database schema | `netlify/database/migrations/` — applied automatically on each deploy |

**Every environment variable the deployed function reads**, in full, because there is no
`.env.example` anywhere in this repository and this is the only inventory (CONT-14, 16 September
2026 — the table above is four rows and omitted three of these):

| Variable | Read at | If it is missing |
|---|---|---|
| `NETLIFY_DATABASE_URL` | **never as `process.env`** — `netlify/lib/db.mjs` calls `getDatabase()` from `@netlify/database`, which reads it inside the package | everything |
| `BOOTSTRAP_SECRET` | `netlify/functions/api.mjs` | nothing in normal use; it should be absent — see *The build key* |
| `WALL_NOTES_URL` | `netlify/actions/content.mjs` | the Home wall is switched **off**, which is handled and is not a failure |
| `NEWSLETTER_INGEST_KEY` | `netlify/actions/newsletters.mjs` | the feeder's every call is refused with "Unknown action." — see BUILD-AND-DEPLOY.md §7 (added 6 Oct 2026, SWP-32) |
| `MAIL_TRANSPORT_KEY` | `netlify/actions/mail.mjs` | the email sender's every call is refused with "Unknown action." and approved emails wait on the site — see BUILD-AND-DEPLOY.md §9 (added 9 Oct 2026, WELCOME-EMAIL) |
| `EMAIL_SENDS_KEY` | `netlify/actions/opens.mjs` (`keyOk`, read at each call) | `registerEmailSend` and `markEmailSent` answer like an action that does not exist, so the Prof Dev Newsletter drafts and sends without its picture and says so; Email Opens shows a note — see BUILD-AND-DEPLOY.md §9, *Open counts* (added 16 Oct 2026, addendum 14) |
| `SPILL_SERVICE_KEYS` | `netlify/lib/spill-service.mjs` (`serviceKeys`) | each of the ten actions Badger SPILL's server calls — the account feed and status, readiness, policy agreements, suspensions, the resource export, training events, applicant accounts, set-up links and the sign-in's code exchange (`verifySpillCall`) — answers like an action that does not exist, and the SPILL sign-in says "Badger SPILL sign-in isn't set up on the intranet yet". JSON, `{"<key id>":{"secret":"<32 characters or more>"}}`; a shorter secret is ignored. Badger SPILL holds the same pair as `INTRANET_SERVICE_KEY_ID` and `INTRANET_SERVICE_SECRET` (added 10 Oct 2026, HANDOVER-ROWS) |
| `SPILL_SSO_SECRET` | `netlify/lib/spill-service.mjs` (`ssoSecret`) | nobody can sign in to Badger SPILL through this site: the sign-in says it is not set up. 32 characters or more; Badger SPILL holds the same value as `INTRANET_SSO_SECRET` and checks every sign-in's signature with it |
| `SPILL_SSO_CLIENTS` | `netlify/lib/spill-service.mjs` (`ssoClients`) | the SPILL sign-in says it is not set up. JSON, the addresses a sign-in may return to, each matched exactly: `{"badger-spill":{"redirect":["https://…/api/auth/callback", …]}}`; Badger SPILL's `INTRANET_CLIENT_ID` names the entry |
| `PUBLIC_SITE_SERVICE_KEYS` | `netlify/lib/public-service.mjs` (`publicKeys`) | the two actions badgersupports.org's build calls, `publicEvents` and `publicResourceExport` (`verifyPublicCall`), answer like an action that does not exist, so the public site builds from its own fixture. JSON, `{"<key id>":{"secret":"<32 characters or more>"}}`; a shorter secret is ignored. The public site holds the same pair. What it may read is chosen on Admin › Resources › Public Website List, which starts empty (added 20 Oct 2026, PUBLIC-EXPORT) |
| `PUBLIC_SSO_SECRET` | `netlify/actions/publicsite.mjs` (`publicSsoSecret`) | nobody can sign in to the website's staff area through this site: the sign-in says it is not set up. 32 characters or more; the website holds the same value as `PUBLIC_CONNECT_SECRET` and checks every sign-in assertion's signature with it |
| `PUBLIC_SSO_CLIENTS` | `netlify/actions/publicsite.mjs` (`publicSsoClients`) | the website's Staff sign-in stops at "That sign-in link is not complete" whenever the address the website is served at is not listed here. JSON, `{"badgersupports-public":{"redirect":["<callback>", ...]}}`; the match is exact, one entry per address the website is served at, each ending in `/api/auth/callback`: `https://badgersupports-public.netlify.app/api/auth/callback` and `https://public.badgersupports.org/api/auth/callback` today, with `https://www.badgersupports.org/api/auth/callback` added at the domain switch (the website repo's `docs/SWITCH.md`). Read on every sign-in; a Netlify variable is only seen after a deploy |
| `SPILL_SSO_ISSUER` | `netlify/actions/spill.mjs` (`spillSsoToken`, `spillAccountSetupLink`) | handled: the site uses the address the request arrived on. Optional; when it is set it must equal Badger SPILL's `INTRANET_ORIGIN` |
| `URL` / `DEPLOY_URL` | `netlify/actions/content.mjs` | a downloaded copy's `site` field is empty. Netlify sets these itself |
| `BSI_LOCAL_DB`, `BSI_LOCAL_DB_PATH` | `netlify/lib/db.mjs` | local rig only; never set in production |
| `BSI_COUNT_SQL` | `netlify/functions/api.mjs`, `netlify/lib/db.mjs` | local rig only; never set in production |

**The first row is the one that matters and it is invisible to the search everybody runs.**
`grep -rn "process.env" netlify/ --include=*.mjs` returns every variable in this table except
`NETLIFY_DATABASE_URL`, because the database extension injects it inside the package at function
runtime. An auditor enumerating this system's secrets with that grep finds every variable except
the one that is the whole database. Re-derive the rest of the table with the same command.

**The four `SPILL_*` rows are one pairing with Badger SPILL** (HANDOVER-ROWS, 10 October 2026). Each value is
held on both sites — Badger SPILL's `docs/INTRANET-INTEGRATION.md`, *Shared secrets*, names its twin — so a change is
made on both. All four are read on every call, so a new value needs no code change; but a Netlify variable is seen
only after a deploy, so it waits for each site's next one. The service key can change without a gap, because the
variable holds keys by id: add the new key under a second id beside the first, deploy, move Badger SPILL to it, then
remove the first. The sign-in secret holds one value, so SPILL sign-ins through this site fail between the two
sites' deploys; a session already open on Badger SPILL revalidates with the service key and carries on.

No connection string, no password, and no member's details are ever in a file. That is the
whole defence and it is not negotiable: a private repository is one collaborator away from not
being private, and version control keeps deleted things forever.

## Deploying

A deploy uploads the project, runs the build, applies any new database migration, and publishes
— in that order. If a migration fails, nothing is published, which is the behaviour you want.

The site is not attached to `home.badgersupports.org` until Nicholas says so. Until then it
answers only at its Netlify address, and that address is kept out of search results because the
training still travels inside the downloaded page. The phase that moves the training behind the
sign-in check removes that caveat.

## How a deploy actually runs

From the project folder — the one holding `repo/`, `netlify/` and `ops/` side by side:

```
node ops/build_public.mjs
```

That assembles `public/` from `repo/` and points the published copy at `/api`.

**Then publish by pushing, and that is the whole of it:**

```
git show --stat HEAD          # which paths will trigger a paid build
npm run check                 # read the stdout; "everything passed" is the only sentence that starts a deploy
git push origin HEAD:main
```

Netlify builds from the push itself — it uploads nothing from the laptop, runs
`node ops/build_public.mjs` on its own machine, applies any new database migration and publishes
`public/`. If a migration fails, nothing is published. **It is Nicholas's to run, in person**
(`CLAUDE.md`, rule 6); a push to `main` costs 15 credits and reaches members.

*Corrected 16 September 2026 (CONT-5). This section used to say "ask the Netlify connector to
deploy; it hands back a one-line command to run in that same folder, which uploads the project" —
a mechanism that is not how this site publishes and has not been since the 18 August 2026
tidy-up removed `ops/push_watch.sh` and the `.push-request` marker. A successor following it
would have been deploying from a laptop shell instead of from the repository, and CLAUDE.md said
the opposite three levels higher in the authority order.*

`repo/assets/js/config.js` keeps `API_URL: ""` on purpose, so the single-file preview stays in
demo mode. Only the published copy is rewritten, and only by that build step.

## Undoing a deploy that reached members

Written 16 September 2026 (CONT-5), because until then this procedure was in no document in this
repository. The only `Rollback:` lines in the tree are per-batch notes inside one expired port
plan, and `adminRollbackSite` is not this: it rolls back the site's **content**, writing the
stored site back, and cannot touch a shipped bundle.

**First decide which thing is wrong**, because the two have nothing to do with each other.

* **A director's edit is wrong** — page wording, a link, a contact, the quiz, a directorate page.
  That is content, it lives in the database, and no deploy is involved. Use **Admin → Restore
  Points → Restore This Point**; the number kept is `VER_KEEP` in `netlify/lib/versions.mjs`. Do
  not revert a commit.
* **The published code is wrong** — a screen that will not paint, an action that refuses, a
  build that shipped something it should not have. That is a deploy, and this is the section.

**The route this repository can prove:**

```
git revert <the bad commit>     # or a range, oldest first: git revert <oldest>^..<newest>
git show --stat HEAD            # confirm it touches a path that builds — see above
npm run check                   # a revert is a change like any other and gets the same proof
git push origin HEAD:main
```

A revert is a new commit, so this is **one more production deploy: 15 credits, reaching members,
and his to run in person.** It is not free and it is not instant — it is a full build from the
push. The push hook rebuilds `MAP.md` and refuses if that changed anything; commit the rebuilt
map and push again.

**A revert only republishes if it touches a path that builds.** The ignore rule in
`netlify.toml` builds on `repo`, `ops`, `netlify`, `netlify.toml`, `package.json` and
`package-lock.json` and on nothing else, so reverting a commit that touched only `docs/` changes
the repository and publishes nothing — which is correct, because nothing was published in the
first place.

**And there is no preview to check the revert on** (see *What it costs*). `npm run check` on the
laptop is the whole of the proof, on the way out and on the way back.

**The faster route lives in the Netlify dashboard and is UNVERIFIED from this repository.**
The deploy history is at *Netlify → the site → **Deploys***, and Netlify keeps the built bytes of
every previous deploy, so ***Publish deploy*** on an older one is the only rollback that does not
cost a build. **Nobody has confirmed it on this site.** Nothing in this tree configures it,
nothing in this tree can read it, and it needs Netlify team access, which Nicholas holds (the
ownership table below). Check three things the first time it matters and then rewrite this
paragraph as fact: that the older deploys are listed, that *Publish deploy* is offered on them,
and who other than the account owner may press it. Until then `git revert` is the route that is
written down, and it is the one to use under pressure.

**Neither route undoes the database.** A deploy is code. A migration that ran has run, and a row
an action wrote is still written. If the bad deploy changed data, the way back is a restore —
*Taking a copy of the intranet, and putting one back*, below — not a rollback.

## What tells you the site is down

**Nothing does. You will hear it from a member first.** Written 16 September 2026 (CONT-4), and
that sentence is the finding, not an apology for one. Measured the same day:

```
ls netlify/functions/                                 # api.mjs — one file, no scheduled function
grep -n "schedule\|cron" netlify.toml netlify/functions/api.mjs   # no output
find . -iname "*canary*" -not -path "./node_modules/*"            # no output
```

`.github/workflows/checks.yml` exists and is the nearest thing to a watcher, but it is not one:
it runs tier 1 on a push to `main` and on the button, against the **repository**, on GitHub's
machine. It never opens the live site and it is not scheduled, so a site that goes down between
pushes goes down silently.

And the most likely total outage has no alarm attached to it on purpose: auto-recharge is off
(see *What it costs*), so exhausting the credit balance **pauses the site** rather than billing
somebody. That is the right choice and it means the failure mode is quiet.

**So when somebody tells you it is down, in this order:**

1. **Is it a credit pause?** Netlify → billing. Most likely cause of a total outage.
2. **Did the last deploy build?** Netlify → Deploys. A failed migration blocks the publish and
   leaves the previous deploy serving, so a red deploy usually means the site is *stale*, not
   down.
3. **Is `/api` answering?** The page is a shell that renders nothing until the backend answers. A
   blank signed-in page is the function, not the CDN.
4. **Read the function log.** Netlify → Functions → `api`. Every failure logs a request id and
   the action it was.
5. **Ask the member for the reference on their error message.** The browser keeps the last
   `x-request-id` and it matches the log line.

Steps 1, 2 and 4 all need Netlify team access, which Nicholas holds alone (the ownership table
below), so they wait for him.

For **"my save disappeared"** rather than an outage: **Admin → Edit Log**, filtered by the person
and the action. Every write is recorded, counted from the SQL statements that actually ran rather
than from a per-route flag, so a write that happened is there. A read leaves no row by design — an
empty edit log for that person at that time means the save never reached the server.

**Two recommendations, neither of them built.** These are options, not features of this site:

* **A scheduled GitHub Action.** `.github/workflows/` already exists and the Actions allowance is
  already granted, so this is a second small workflow with `on: schedule` and no new account: one
  request to `https://home.badgersupports.org/`, asserting a 200 and a string that is definitely
  on the page, and one POST to `/api` with `{"action":"noticeDoc"}` — a `public` action, so it
  needs no credential — asserting `ok` is true. A failed run is the alert. It proves the CDN and
  the function separately, which is exactly the distinction step 3 above asks for.
* **An external uptime check.** One service outside both GitHub and Netlify, watching `/`, mailing
  `directors@badgersupports.org` rather than a person. It costs an account somebody has to own,
  and it is the only one of the two that still reports when GitHub is the thing that is down.

## When a backup is taken

**Download a Copy runs when a super admin presses it.** The browser collects the parts and writes
one completed file to its downloads folder. Opening **Downloads** does not take a copy; keep the
completed file somewhere outside Connect.

**Connect Restore Points (`#/admin/backup/points`) are not an offsite backup** — they live in the
same database they protect, they cover the site's content only, and the number kept is `VER_KEEP`
in `netlify/lib/versions.mjs`. If the database is lost, they are lost with it.

For the parts carried by the file, a bad restore has a before-restore copy. Connect Restore Points
cover the site's content; **recovery after losing the database depends on an external copy of the
supported data, such as the last downloaded file.** For an
organisation whose training completions are its compliance record, that is the record, not just a
website.

**Two recommendations, neither of them built.** Again, options rather than features:

* **A calendar reminder, owned by a role.** The cheapest honest fix and it needs no code: a
  recurring entry on the organisation's calendar naming a term-time day and the **role** that does
  it, not the person — sign in as a super admin, open **Admin → Restore Points and Downloads →
  [Downloads](https://home.badgersupports.org/#/admin/backup/downloads) → A Full Copy of Connect → Download a Copy**,
  let it finish, and put the file in one named shared Drive folder.
  Name the folder in the reminder. "Somewhere that is not the intranet" is not an instruction
  anybody can follow twice the same way.
* **A scheduled function that writes the copy out.** The engineering version: one scheduled Netlify
  function producing the same output the download produces and putting it in Drive. **It should not
  be built before the ownership cells in the table below are filled**, because it needs a Drive
  credential and nobody is currently named as holding the Drive.

## Three things that will waste an hour if nobody wrote them down

**A Netlify environment variable is not visible to the function until the next deploy.** Set the
value, then deploy, then test. Testing in between proves nothing.

**Setting an environment variable as "secret" through the connector reports success and stores
nothing.** Set it without that flag and read it back to confirm. A success message from someone
else's API is not a receipt.

**The session cookie is the session.** The reply to a sign-in still carries a `token` field,
because the site's code expects one and the whole point of this migration was keeping that
contract — but it is a placeholder, not a credential. The real session is the cookie, the
database holds only its hash, and the page's own scripts cannot read either.

## The roster, and how a second upload works

The roster is uploaded into the running site and is never committed anywhere. One list —
`netlify/lib/fields.mjs` — defines every field, and the downloadable template, the parser, the
add-or-correct form and the profile page are all generated from it. Adding a field there makes it
appear in all of them; adding it anywhere else is a bug.

**A cell is read for what it means, not stored as typed.** A graduation written seven different
ways is one graduation. The first real upload had `Spring 2028`, `2029 spring`, `May 2027`,
`Spring of 2027 (Master's)`, `2029, May`, `December 2026` and bare years in one column; a roster
holding all seven cannot answer "who leaves this year". The check tells you what it tidied rather
than doing it silently, and a bare year stays a bare year — inventing a term is worse than an
incomplete answer.

**Training columns fill in the training plan.** Four columns the workbook has kept for years —
W2M, Online RRRR, Signer training, Reading info verified — are completions, not notes. A training
cell has **three** answers: done, still to do, and **not required for them**. "Not required" is
not "not done"; recording it as undone puts a permanent red mark against somebody who was never
meant to do it.

**There are two payroll numbers and they are different things.** The internal **slot** —
`01 ED`, `10I PF`, `V&OD` — is the *tab name* in the Accountability Tracker, which is how a
person's hours are found. The **Workday ID** is six or more digits and is what payroll asks for.
The workbook calls the slot "Payroll ID", and the real roster's column with that header held
Workday numbers. The upload now decides which is which **by the shape of the value**, not the
name of the column, and says so in the report — a silent correction to a payroll number is worse
than a wrong one.

**Uploading the same file again is the normal way to push an edit.** Change three rows in the
spreadsheet, upload the whole file, and the check shows you which rows actually differ, with the
old value beside the new one. Each changed row has a tick box; Apply writes only the ticked ones.
A blank cell never clears something already on the roster — an upload tops a roster up, it does
not empty it. To clear a field on purpose, use the one-person screen, which does.
The one exception is the SPILL role column in an upload that replaces — the Start of Year Wizard's
People tab, or Import Roster with *The file's SPILL roles replace the roles people hold* ticked:
there the roles a cell names are the person's whole set, and None takes them all off
(SOY-SPILL-ROLES, 10 October 2026).

**And one person can be corrected without re-uploading anything.** Type an address into the
add-a-person screen: if they are already on the roster, their details load into the same form.

## The start of the year

Rewritten 10 October 2026 against the code (RUNBOOK-SOY). This section used to describe a 14-step
checklist that never acted; SOY-6 deleted it on 26 August (the note in `netlify/lib/yearsetup.mjs`).

**What the Start of Year Wizard does.** Admin › Start of Year belongs to a super admin (`yearSetup`,
`netlify/actions/people.mjs`), and the Start of Year Wizard on that page runs the page's own three
steps over the same state (`soyOpenWizard`, `repo/assets/js/app.js`).

1. **Download.** Tick the areas — People, Training, Links, Contacts, Resources and Events, the list
   in `netlify/lib/yearsetup.mjs` (`SHEETS`) — and download one workbook, built in the browser from
   what the site holds now (`soyRowsFor`, `soyBuildFile`). *How to Fill This In* comes first,
   generated from the tabs actually in the file (`soyHelpRows`). Events brings *Archived Events* and
   four companion tabs: Weekly Meetings, Peer Support Groups, Event Types and Event Roles
   (`soyGather`).
2. **Upload.** Each tab is matched back to its area by its header row, so a tab whose header no
   longer matches is refused rather than guessed at (the SOY-3 note above `soyWb`).
3. **Review and apply.** Every area's importer runs first as a dry run, and the review shows what it
   would add, change and take away; nothing is written until Apply (`soyPreview`, `soyFragReview`).
   Apply saves a restore point first, "Before Start of Year was applied" (`adminSnapshotSite`,
   `netlify/actions/content.mjs`), and names its number; then it applies the areas one at a time,
   never together (`soyApply`). Admin › Restore Points and Downloads puts that restore point back
   (`adminRollbackSite`).

**What it carries, and what it leaves alone.**
- Only the areas ticked are in the file; anything not ticked is untouched on the site.
- A blank cell keeps what is there. Nobody is deleted: a person comes off by setting Active to
  FALSE, and a link, resource or event by putting yes in its hidden cell (the help tab,
  `soyHelpRows`).
- The People tab's SPILL role column is the one cell a word clears: the roles a cell names are the
  person's whole set, and None takes every one off (SOY-SPILL-ROLES; `soyImportBody`, and
  `spillCellSaysNone` in `netlify/lib/store.mjs`). Only a super admin's upload changes that column,
  and the review lists every role it would take away.
- The Training tab is the plan — what is required and by when — never anyone's completions
  (`trainingPlan`, `adminImportTrainingPlan`, `netlify/actions/training.mjs`).
- An area applied in full is marked done for the academic year, with who and when
  (`adminMarkYearSetup`, stored as `yearsetup_<year>`). An area with a refused row is applied except
  that row, and is not marked. The year turns on 1 July, Chicago time (`acadYear`,
  `netlify/lib/store.mjs`), so the list is blank again then; last year's marks stay.

**What a new year still needs by hand.** None of these is in any tab.
- **Additional Permissions.** A super admin gives them on a person's page (`adminSetGrants`,
  `netlify/actions/people.mjs`; the six are in `netlify/lib/grants.mjs`). They are in no roster
  column and no download, so a director who steps down keeps what they were given. Admin › People's
  Role filter, *Additional Permissions*, lists everyone who holds one and which (GRANTS-LIST).
- **SPILL Admin and the Concerns Tracker.** Two accounts at most hold SPILL Admin, and one account
  holds the Concerns Tracker; *Who owns what*, below, says how each changes hands.
- **The accounts the site depends on.** The ownership table below, read again each year
  (OWNERS-NAMED).
- **Welcome emails.** With *Prepare a Welcome for Each New Account* on in Admin › Email, every
  account the People tab creates queues a welcome (`queueWelcomes`, `netlify/actions/mail.mjs`).
  Each waits as To Review until a super admin presses Send in its review pop-up
  (`BUILD-AND-DEPLOY.md` §9). The wizard opens that review on the accounts it has just made, as Import
  Roster does (SOY-WELCOME).

**What needs nothing.** Leaderboards count today, this week, this term or all time from the dates on
the points themselves, and a term starts on 1 January, 1 June and 1 September, so nothing resets
them (`sinceOf`, `chiTerm`, `netlify/lib/rewards.mjs`). Training completions are kept per academic
year, so each year's training starts undone (`netlify/lib/progress.mjs`); a requirement met by
agreeing to a policy stays met until the policy's version changes (`noticeOutstandingFor`,
`netlify/lib/notice.mjs`). A goal leaves the current list when its deadline passes (`closePastDue`,
`netlify/actions/goals.mjs`). The org chart is read from the roster as it is now (`orgChart`,
`netlify/actions/org.mjs`).

## Taking a copy of the intranet, and putting one back

Written 3 September 2026 with the feature (B-06); rewritten 4 September 2026 after his preflight
review, against the code rather than against the previous version of this section. The **restore
points** in the separate **Connect Restore Points** view (`#/admin/backup/points`) are not an offsite backup:
they live in the same database they protect and they cover the site's content only. The supported backup data can be downloaded as a file you can keep.

**Admin → Restore Points and Downloads** (`#/admin/backup`) lists separate views:
[**Downloads**](https://home.badgersupports.org/#/admin/backup/downloads),
[**Connect Restore Points**](https://home.badgersupports.org/#/admin/backup/points),
[**Restore Connect from a File**](https://home.badgersupports.org/#/admin/backup/restore) and
[**Daily Request Usage**](https://home.badgersupports.org/#/admin/backup/usage). The full-copy download and file
restore remain super-admin-only, and all five actions they use are `super`.

**To take a copy.** Open **Downloads → A Full Copy of Connect**, then press *Download a Copy*. You get one `.json`
file named for today, holding supported site-content rows, people and their profiles, old addresses,
preferences, training progress, events, privacy agreements and notice versions. This is not a complete
database backup: Hiring cycle and lifecycle records and volunteer-signup table records are not included
by the server exporter. **No password is in it, in any form** — not a hash, not a reset code. The people
in it carry each person's whole stored profile: every roster field, and every mark a feature keeps on an
account, such as the test mark, SPILL Admin and SPILL status. A copy made by an older build carries only the
roster fields, the area and the permissions; restoring one leaves every other mark as it is. Keep it somewhere that is not the intranet: a copy inside the thing it
protects is not a copy.

**It arrives in parts, and the screen counts them.** A real copy of this site is several
megabytes — the resource list alone is about half a megabyte and the site keeps twelve stored
versions of it — and neither a request nor a reply may be that big: the site refuses a request
body over 1 MB and the host refuses a reply over 6 MB, with an error page nothing here wrote. So
the site takes the copy in one read, holds it, and hands it over 300,000 characters at a time.
Up to 240 parts, which is far more than this intranet can fill. **Let it finish**: the file is
only written to your downloads once the last part is in, and the message tells you which part it
is on until then.

**To put one back.** Open **Restore Connect from a File**, press *Choose a Saved File* and pick it. The file goes UP
in parts the same way, and then nothing is written: the screen reads it and prints, per part of the site, how many
rows would be **added, changed and removed**. Every line on that list is a thing that will
happen — there is no part of the file a restore does not write. Read it. Then press *Restore Connect*, and only
then does anything move.

**What a restore does, exactly.**

| Part of the site | What happens |
|---|---|
| Site content, announcements, images | replaced to match the file |
| Old addresses, preferences, training progress, events | replaced to match the file |
| People | added and updated, **never removed** |
| Anyone whose permission or account access the file changes | **signed out**, in the same statement as their row, so the change takes effect at once |
| Remembered devices | **left exactly as they are** — not in the file, not restored, not signed out |
| Privacy agreements and notice versions | added from the file; existing records are kept |
| Sign-in history and the edit log | **not in the file at all**, and a restore does not touch them |
| Passwords and live sessions | **never in the file at all** |
| Connect Restore Points (`#/admin/backup/points`) | left alone — a restore must not delete the safety net it is standing on |

People are never removed because deleting a person takes their password and their training
record with them, and nothing else on this site deletes a person — accounts are *paused*. The
preview says how many people are in the site but not in the file, under "left alone", so the
number is on the screen rather than hidden.

The sign-in history is not in the file because a restore was never going to write one: a sign-in
log is a record of what happened, and writing one is falsifying it. It used to travel in the file
anyway, which made every copy bigger for a store nothing could put back. The log itself is
unchanged and is still on Admin → Sign-In Activity.

Remembered devices are not in the file either, and that cuts both ways on purpose. A restore
cannot sign a shared machine back in weeks after somebody signed out of it, and a restore is not
a mass sign-out of every device that is still trusted. Whoever was remembered before a restore is
remembered after it, and nobody else.

**Before it writes anything, it saves the same supported backup data as it is now** — into the database under one
key, and to your downloads as a second `.json` named `…-before-restore-…`, taken through the same
download as the button above. If the restore was the wrong file, that download is the way back:
pick it and restore again.

**And that copy inside the intranet can be read back out.** *It could not be, for a day: the row was
written by every restore and readable by no action, no screen and no script, so the paragraph above
named a safety net with no handle.* Its action is `adminPreviousBackup`, super admin. Open
**Restore Connect from a File** (`#/admin/backup/restore`) and press
**_Download the Copy from Before the Last Restore_**, beside *Choose a Saved File*. It
comes down in parts and lands in your downloads just as *Download a Copy* does, in the shape a restore
takes — so you put it back the ordinary way, with *Choose a Saved File*. It is read out through the
same filter as a fresh copy, so a row taken months ago carries nothing a copy taken today would leave
behind. There is one such copy and each restore replaces it: it is the state before the **last**
restore, not a history — **except in two cases, when the copy already there is kept**: a restore of
that copy itself, and any restore started while the restore the copy was taken before has not
finished (his ruling of 16 October 2026). The confirm panel says which case it is before you press
the button, and the download to your computer is taken either way. If it says there is no copy from before a restore, no restore has ever got as
far as taking one on this site.

**It is the copy that survives when the download does not.** The `…-before-restore-…` file is written
by the browser, before the first row is written, out of the same parts download — so if the tab was
closed, the download was blocked, or the restore was run on a machine that is not yours, your
downloads folder may have no file while the supported before-restore copy remains in the database. This is how you reach it. If the pane
itself will not load, the same thing can be done from the browser console as a super admin:

```js
const call = (b) => fetch("/api", { method: "POST", body: JSON.stringify(b) }).then((r) => r.json());
const first = await call({ action: "adminPreviousBackup" });
if (!first.ok) throw new Error(first.error);
let text = first.text;
for (let n = 1; n < Number(first.parts || 1); n++) {
  const part = await call({ action: "adminPreviousBackup", id: first.id, part: n });
  if (!part.ok) throw new Error(part.error);
  text += part.text;
}
const a = document.createElement("a");
a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
a.download = "badger-supports-intranet-previous.json";
a.click();
setTimeout(() => URL.revokeObjectURL(a.href), 2000);
```

**Download it before you retry.** Putting this copy back is itself a restore, so it overwrites the row
with the part-way state before it starts writing. If that second attempt also fails, what this action
reads is the broken state and the good one is gone. Get the file onto your own machine first, then
restore from the file.

**It runs in steps, and it says which step it is on.** One request cannot write a whole database
— there is no transaction available here at all, and the host stops a function after a few
seconds — so the restore walks ten named steps and the screen reports each one and how many rows
it has written. **The order is the safety**: every row the file carries is written *first*, and
only then is anything that is not in the file removed. So a restore that is interrupted — a
closed laptop, a dropped connection — leaves a database holding everything in the file plus some
rows that should have gone. It is never a database missing something. Pressing *Restore Connect* again carries on
from where it stopped; the place it got to is stored on the site, not in the browser, so a reload loses nothing.

**If the file changes your own account**, that step is done last, once there is nothing left to
abandon, and you are signed out when the restore finishes. The screen says so before it happens
and again when it does.

**If it refuses.** Each of these is refused by name, before anything is written:

* a file from a different version of the site, or one with a part missing;
* a file with nobody in it — restoring it would leave the intranet with no accounts;
* a file with the same row twice in one part of the site;
* a file with a preference, an old address or a training record for somebody the file does not
  carry and the roster does not have — that account is named in the message;
* a file too big to carry back in 240 parts, or one whose parts did not all arrive.

**If it stops part way**, the message names the part of the site it was writing and how far
through it got, and says that nothing was rolled back. Nothing here can roll back, and a restore
that quietly reported success would be worse. Press the button again to carry on.

## The build key, and switching it off

`BOOTSTRAP_SECRET` does two things while the site is being built: it authorises creating the
first accounts, and it is the key that lets a caller see the real text of an error instead of
the generic one. **Delete it once the roster has been imported.** Deleting it switches both off
in one step, and nothing in normal use needs it. *Corrected 16 September 2026 (CONT-14): this
sentence announced three and listed two.*

**And the second one has a consequence worth knowing.** With the key deleted, a production stack
trace is reachable only through the Netlify function log, which needs the team access Nicholas
holds (the ownership table below).

## Who owns what, and how each thing changes hands

Written 3 September 2026 because nothing above said it. A leadership change loses **access**
before it loses knowledge, so every account the site depends on is listed here with the person
who holds it and the step that hands it on. Nicholas holds all five accounts (his answer of 16 October
2026, OWNERS-NAMED); the second person for each is `PENDING`, a name only he can give. This
file is never shipped to members (see `BUILD-AND-DEPLOY.md` §1), so a `PENDING` here reaches
nobody but the next reader.

| Thing | Where it is | Who holds it | How it changes hands |
|---|---|---|---|
| The Netlify team and site | team `6a6ad6f911b8272f878f324d`, site `badger-supports-intranet` (`124fe7f1-2cae-4304-b3f7-4e0bad2c3a88`), plan `nf_team_pro` | Nicholas Sinn, since 16 Oct 2026 (the account that pays) · second: PENDING | Add the successor as a team **Owner** first, confirm they can open the site's deploys, then remove the outgoing owner. Billing moves with the owner. |
| The GitHub organisation and repository | `github.com/nicholas-badgersupports/bss-intranet`, private | Nicholas Sinn, since 16 Oct 2026 · second: PENDING | Add the successor as an organisation owner; Netlify's link to the repository survives as long as one owner's authorisation does — re-link it in Netlify (Build & deploy → Continuous deployment) if pushes stop deploying. |
| The database | Netlify DB (Neon), attached to the site; connection set by Netlify, never written in a file | the Netlify team (above) | Moves with the Netlify team. No copy is kept on any laptop (*Live reads*, below); on handover, rotate the password (Netlify → the database's settings → reset) so no key given for an earlier task still works. |
| `admin@badgersupports.org` and `directors@badgersupports.org` | Google Workspace | Nicholas Sinn, since 16 Oct 2026 (Workspace super-admin) · second: PENDING | Workspace admin console → make the successor a super-admin, then transfer ownership of each shared mailbox. |
| The Drive folders the site links to | Google Drive, organisation account | Nicholas Sinn, since 16 Oct 2026 · second: PENDING | Ownership transfer in Drive; links inside `repo/modules/links.json` and `link-registry.json` do not change. |
| `WALL_NOTES_URL` | Netlify environment variable | the Netlify team | Moves with the site. Whoever owns the Drive document it points at must stay in the organisation. |
| `BOOTSTRAP_SECRET` | Netlify environment variable | the Netlify team | Should not exist after the first account (§ *The build key*). Check it is gone on handover; if a re-seed is ever needed, set a new one, use it, delete it. |
| The domain `badgersupports.org` and the one CNAME for `home` | Squarespace | Nicholas Sinn, since 16 Oct 2026 · second: PENDING | Squarespace → add the successor as a contributor with domain rights. Nothing else about DNS ever changes. |
| The laptop that holds the checkout | `~/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23` | Nicholas | The repository is the copy that matters; a fresh clone plus `git config core.hooksPath .githooks` plus `npm install` rebuilds everything. It holds no database key (*Live reads*, below). |
| Super-admin accounts on the site | the roster (tier `super`) | **Five, measured live 08:50Z 16 September 2026** — a dated snapshot, not a standing figure. Re-count at `#/admin/people`, Role filter → Super admins. | Keep **at least two** active supers at all times, belonging to two different people: since Wave 0 (30 Aug 2026) a super admin is the only person who can reset a director's password, and if the last one is lost the only way back is the direct SQL write in *If every super-admin login is lost*, above. |
| The pairing with Badger SPILL | the four `SPILL_*` variables (*Where the settings live*), in this site's Netlify environment, and their twins in Badger SPILL's | the Netlify team (above), and whoever holds Badger SPILL's Netlify site — PENDING | Moves with the two Netlify teams; no code names a person. To hand it on, change each value on both sites and deploy each, as *Where the settings live* says. Added 10 October 2026 (HANDOVER-ROWS). |
| SPILL Admin | a mark on the profile (`spillAdmin`) of two accounts at most (`SPILL_ADMIN_LIMIT`, `netlify/lib/store.mjs`, which must match Badger SPILL's own limit of two), given and taken at Admin › People › the person's page, **Make SPILL Admin** and **Remove SPILL Admin**, by a super admin (`adminSetSpillAdmin`, `netlify/actions/people.mjs`) | two accounts at most — PENDING | While fewer than two hold it, give it to the successor on their page. While two hold it, giving it to a third is refused, naming both: remove it on the page of the one stepping down first — the button is there while their account is suspended too — then give it. Merging a holder's account into another moves it to the account kept. Badger SPILL adds a step of its own: a new holder has no Admin standing there until one of SPILL's password Admins confirms them (the SPILL session's reply of 11 October 2026). |
| The Concerns Tracker | one address written into the code: `CONCERN_OWNERS` in `netlify/actions/usage.mjs` and its twin `MOCK_CONCERN_OWNERS` in `repo/assets/js/app.js` | one account — PENDING | A code change in both places and a deploy, which is a paid build; nothing on the site can hand it on. Built that way on purpose: a concern row says who walked up to the reporting path, so it opens for one named account, which is asked for its password again each time (`adminConcernUsage`, `netlify/functions/api.mjs`; his ruling of 6 October 2026, AM12-12, quoted above `CONCERN_OWNERS`), and the privacy notice promises "a single designated account". Keep the list at one address; `ops/suite_safety.mjs` fails on two. Merging the holder's account into another closes the tracker to everyone, the account kept included, until the change is deployed. |
| The leaders-list feeder and the email sender | two Google Apps Scripts, pasted by hand into the directors mailbox and never deployed by a push (`BUILD-AND-DEPLOY.md` §7 and §9) | the directors mailbox (the Google Workspace row above) | They move with the mailbox. To move one to another Google account, paste its file there, set its Script Property (`INGEST_KEY` or `MAIL_KEY`) to the value Netlify holds and run its install function (`installNewsletterTrigger`, or `turnSendingOn` then `installMailTrigger`), then run its remove function in the old account (`removeNewsletterTrigger`, `removeMailTrigger`). The feeder reads only what reaches the mailbox it is in, so that account must be on the leaders list (§7); the sender's emails come from the account it is in, or the alias its `FROM_ADDRESS` names. Changing either key: §7 and §9. |

### Live reads — a key given per task

**No database key is kept on the laptop.** The file that used to hold one at the package root,
`.db.env`, went stale and was deleted; the route that sourced it is retired. `.gitignore` still
ignores that name, so a file made by mistake cannot be committed.

**A task that needs the live database starts with Nicholas giving the session a key for it.**
The session keeps it in its shell only (`export PGURL=…` in the command that uses it), writes it
to no file, log, receipt or handoff, and records in the handoff that a key was used and what was
read, never the key. A task without that key does not read the live database: it says so and
stops at that step. Prefer a read-only role for a read.

**Rotate the password when** the laptop changes hands · a key turns up in any file · there is any
suspicion of exposure.

**A stale key fails with `28P01`** (`password authentication failed`). That is not a defect in the
site: ask for a fresh key.

**A `find -name ".db.env"` sweep cannot see an evicted iCloud copy.** On disk that file is named
`..db.env.icloud`; search for both names when checking that no key file has come back. The history
of the old file is in `archive/audit-20260916/2026-09-04/H-04-secret-custody-20260905.md`.

### Five conventions the code assumes and no document states

1. **In the Mock, position is the permission.** A handler above the shared `if (!rec.admin)` line in
   `app.js` is public whatever it says inside; `gates/parity.mjs` reads those lines as text.
2. **The folded preview is generous.** It inlines every data file, so a screen whose data fails to
   load can never be seen there; the published site fetches per page. Prove loading and error
   states against `npm run dev`, not the preview.
3. **A check's result is its stdout, never its exit code.** Empty stdout means *did not run*.
4. **The shipped file is not the fact — a saved override in the database is.** Before explaining
   any live screen, read `kv` for an override of the thing you are looking at.
5. **Publishing is `git push origin HEAD:main`, it is paid, and it is one person's.** Any other
   branch deploys nothing: there are no deploy previews and no branch deploys on this site, so
   there is no preview URL to rely on. *Corrected 16 September 2026 — this line used to hedge it
   as "unless branch deploys are switched on in Netlify", which left the reader to find out.*
