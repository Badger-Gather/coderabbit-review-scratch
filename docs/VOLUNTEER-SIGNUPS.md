# Volunteer Sign-Ups on Connect — a guide for directors, and how it is set up

An event on Connect can take its own volunteer sign-ups: roles, set shifts or flexible windows, places, members
signing up on the event, emails from directors@badgersupports.org, a staffing screen, and a count of the events each
person helped at. Built 19–20 October 2026 (`QUEUE.md` VOL-SIGNUPS). The build-status table below records the
original 20 October snapshot; it is not a current release receipt.

The rules both halves share are in `netlify/lib/volcore.mjs`; the server is `netlify/actions/volunteer.mjs`; the
tables are migration `031_volunteer`; the backup workbook's script is `tools/apps-script/volunteer-backup.gs`.

## Where each part stands

As recorded on 20 October 2026. *Fixture-tested* means proved on fictional data on a local copy of the site.
*Deployed* and *verified live* mean on home.badgersupports.org. No deployment or live verification was recorded in
that snapshot; the navigation corrections in this guide do not establish either.

| Part | Built | Fixture-tested | Deployed | Verified live |
|---|---|---|---|---|
| Making a sign-up in the event wizard and the full editor | yes | yes (walked in a browser, three widths) | no | no |
| Members signing up, changing and cancelling | yes | yes (suite §3, §5, §8; walked) | no | no |
| Presets, with times measured from the event's own start and end | yes | yes (suite §5) | no | no |
| Emails from directors@ | yes | the queue and every rule that holds an email back (suite §6); **the sender script itself has not run** | no | no |
| Admin: staffing screen, messages, records, email settings | yes | yes (suite §5–§8; walked) | no | no |
| The backup workbook | yes | yes, the script run unchanged against a stand-in for Google Sheets (46 of 46); **never run in Google** | no | no |
| The counter (Signed Up · Manually Added · Recorded Events) | yes | yes (suite §5) | no | no |
| Share button on every event | yes | yes (walked at 1280, 390 and 320 wide, and a phone's share sheet) | no | no |
| Migration 031 | yes | applied twice over data on a local Postgres, and its rollback | no | no |

## For directors: running a sign-up

### Making one

When adding an event, the sign-up step offers **Create a Volunteer Signup** beside an outside link and No Sign-Up. In
the full editor the same choice is **Volunteer sign-up on Connect**.

Then **Choose a Starting Point**: one of the presets, or **Start from Scratch**. A preset never carries a time of day.
Its times are measured from the event — "30 minutes before the start", "until the end" — so set the event's date and
times first and the roles lay themselves out. Change the event's time later and they move with it.

Each role has a name, **What they do**, and one or more times. A time is either set (everybody comes for all of it)
or, with **People can come for part of it**, a window members choose any part of, in quarter hours, no shorter than
the **Shortest stay**. **Places** is how many people can be there at once, or **Unlimited**.

Under **Instructions, contact, deadlines and reminders**:

- **Instructions for everybody**, **Meet at**, and a volunteer contact (the event's primary contact unless you name
  somebody else with an active Connect account). Members see the contact's name; the emails carry the address.
- **Sign-ups open**: blank means as soon as it is saved.
- **Sign-ups close**: when the event starts, when it ends (the usual), or at a set date and time.
- **Members can change or cancel**: until their shift starts, or until 1, 2, 6, 12, 24 or 48 hours before it. After
  that they ask the contact.
- **Reminder email**: the site's setting (24 hours unless a super admin changed it), none, or 2 to 72 hours before
  the person's own start.

**Preview the Confirmation Email** shows exactly what a volunteer will receive.

### What members see

The event card shows **Volunteer Sign-Up**. On the event, each role shows its times, how many places are left, and the
names of the people already on it — never their addresses, a director's note or the history. A member picks a time,
presses **Sign Up**, then **Confirm Sign-Up**.

- The last place goes to one person however many press at once. Places count the most people there at once, so two
  people covering 5:30–6:30 and 6:30–7:30 use one place, not two.
- A time that overlaps another of their sign-ups is shown, and they choose **Sign Up for Both** or not.
- Their sign-ups show under **You're Signed Up**, with **Change** and **Cancel** until the change deadline.
- A confirmation email follows. If volunteer email is off they are told no email is coming and their place is saved.

### The staffing screen

Admin › Events › [**Volunteers**](https://home.badgersupports.org/#/admin/volsignups) separates **Sign-Ups**,
**Assignments** and **Participation**. Under **Assignments**, press an event's **Staffing** button to open its own
screen (`#/admin/volsignups/<event id>`). **Past Events** opens the older events. The staffing screen's bar holds
**Close Sign-Ups**, **Download CSV**, **Share Sign-Up Link**, **Edit Roles and Times**, **Pause Emails** and
**Cancel the Sign-Up**.

| You want to | Do this | What happens |
|---|---|---|
| Stop new sign-ups, keep everyone | **Close Sign-Ups** | Everybody already on stays on. **Open Again** reverses it. |
| Change the roles or places | **Edit Roles and Times** | A change that moves or squeezes people already signed up is shown to you (**Check Who Moves**) before it saves. Lowering places never takes anybody off. |
| Take somebody off | tick them, **Remove This Sign-Up**, give a reason | Kept in the record as Removed. You choose whether they are emailed. |
| Write to the volunteers | **Message Volunteers** | Queued from directors@; at most 5 a day per event. The Email Senders, and whoever they add on Volunteer Email, may send. |
| Hold every email for this event | **Pause Emails** | Nothing is lost; they go when you press **Resume Emails**. |
| Call it off | **Cancel the Sign-Up** | You are shown how many people it takes off, and choose whether they are emailed. **Open Again** lets people sign up again; those taken off stay off. |
| Get the list | **Download CSV** | One row per sign-up, including cancelled and removed. |
| Invite people | **Share Sign-Up Link** | Copies the event's link (a phone opens its share sheet). Nothing is recorded about who shares. |

**When the event's times change**, the screen shows **Times Changed**: nobody new can sign up and reminders wait until
a director presses **Apply the New Times**, which moves everybody and emails each of them what changed.

Each sign-up has a **History of This Sign-Up**. The emails list shows each one as Scheduled, Waiting to Send, Sending,
Sent, Failed, Uncertain or Not Sent; a failed one has **Try Again**.

### Records and the counter

In Admin › Events › **Volunteers**, find **Participation** and press **Open** beside
[**Volunteer Records**](https://home.badgersupports.org/#/admin/volrecords). It counts, for each person, over the
school year (from 1 July) or **Between two dates**:

- **Signed Up** — events they signed up for and did not cancel. A sign-up is not proof somebody came.
- **Manually Added** — entries a director added by hand (**Add an Entry**), for an event on the site or one that was
  not (**Not an event on the site**).
- **Recorded Events** — the events in either list, each counted once. Two shifts at one event count once.

A wrong entry is **Correct**ed or **Take**n **Off** with a reason; the old one stays in the history. Hidden events are
left out unless **Count hidden events** is ticked. Merging two accounts carries every sign-up and entry to the one
kept, and counts an event both held once.

### Presets

Admin › Events › **Event Setup** lists [**Signup Presets**](https://home.badgersupports.org/#/admin/volpresets);
press its **Edit** button. Five are built in (below). **New Preset**, **Duplicate**, **Edit**,
**Retire** and **Restore** are there; a built-in one you change shows as "Built in, edited here". An event takes its
own copy when it is made, so editing a preset never changes an event that already used it.

### Volunteer email settings

Admin › Events › [**Volunteer Email**](https://home.badgersupports.org/#/admin/volmail), for super admins, opens
**Message Volunteers**: **Event**, **Recipients**, **Message**, **Preview**, then **Send**. Open
[**Email Setup and Delivery**](https://home.badgersupports.org/#/admin/volmail/setup) for settings, sender details,
**The Backup Workbook** and emails that did not go. An Email Sender (the
[**Who Can Send** list in Mail](https://home.badgersupports.org/#/admin/mail/senders)) switches **Volunteer email** on
or off, sets the site's reminder time, and chooses who else **May message an event's volunteers** (up to 50 directors).
The setup view also shows which account the sender runs as, its version and the emails left today.

## How emails work

Volunteer emails go only when all three hold: **Volunteer email** is on, the event's emails are not paused, and the
intranet's email sender reports that it runs as **directors@badgersupports.org**, version 2 or later. Otherwise they
wait, and the reason is on **Volunteer Email › Email Setup and Delivery**. **Nothing ever falls back to anybody's
own account.**

An email is written at the moment the sender takes it, from the sign-up as it is then, so it never describes a shift
that has since moved. A late sign-up gets no reminder for a time already inside the reminder window. A cancellation
stops that person's waiting reminder. An email that cannot be sent never undoes the sign-up.

Volunteer email starts **off**. A restore point never carries the setting, so a rollback cannot switch sending on.

No open-count picture is in these emails, by his decision of 20 October 2026.

## Setting it up, once

**Is directors@badgersupports.org a real account?** Not checked from here. The intranet's email sender already runs
in that account (`BUILD-AND-DEPLOY.md` §9), which it could not do if it were only an alias or a Group. Step 1 below
proves it either way: the sender prints the account it runs as.

### 1 · The email sender, version 2

1. Sign in to Google as directors@badgersupports.org and open the **Intranet Email Sender** project.
2. **Keep its key first.** The copy running there was set up on 9 October with its key written into its own code, and
   version 2 reads the key only from Project Settings › Script Properties, so pasting over the code would stop every
   email. Paste this at the very end of `Code.gs`, save, choose `keepKeyForVersion2` in the function menu and press
   Run. Its log says **"The key is kept as a Script Property"**. If it says there is no key, stop: nothing has changed.

   ```js
   function keepKeyForVersion2() {
     var k = key_();
     if (!k) throw new Error('This copy has no key, so there is nothing to keep. Stop here: nothing has changed.');
     PropertiesService.getScriptProperties().setProperty('MAIL_KEY', k);
     Logger.log('The key is kept as a Script Property (' + k.length + ' characters). Now paste version 2 over everything.');
   }
   ```

   Skip this step only if Script Properties already lists `MAIL_KEY`.
3. Paste the whole of `tools/apps-script/mail-sender.gs` over everything in `Code.gs` and save.
4. Run `startHere`. The log must say **"Script version 2. Running as directors@badgersupports.org."** If it names
   another account, it warns you and tells you to stop that copy with `removeMailTrigger`; volunteer emails will not
   be handed to it. If it says the key is missing, the key went with the old code: the 9 October key file may still
   be in the Mac's Trash; if not, a new key is set in Netlify, published, and added as `MAIL_KEY`
   (`BUILD-AND-DEPLOY.md` §9, rotating the key). Emails wait on the site meanwhile; none is lost.
5. The schedule, the on/off switch and the other emails stay as they are.

### 2 · Switch volunteer email on

An Email Sender opens Admin › Events › **Volunteer Email › Email Setup and Delivery**
(`#/admin/volmail/setup`), checks it says **Runs as directors@…**, and turns **Volunteer email** on.

### 3 · The backup workbook (optional)

A copy of every sign-up in Google Sheets, one tab per event and a Dashboard, refreshed once a month. Connect is the
record; the workbook is a copy, and **editing it changes nothing on Connect** (the next run may overwrite the edit).

1. In Netlify, set `VOL_BACKUP_KEY` to a long random value (`BUILD-AND-DEPLOY.md` §8), then publish.
2. As directors@, make a new spreadsheet named **Connect Volunteer Sign-Ups**, open Extensions › Apps Script, and
   paste `tools/apps-script/volunteer-backup.gs` over `Code.gs`.
3. Project Settings › Script Properties: add `BACKUP_KEY` with the same value.
4. Run `startHere`. It checks the key and the site and writes nothing.
5. Run `backupNow` and look at the Dashboard tab.
6. Run `installBackupTrigger` (installs the monthly schedule — the 1st at 3 a.m. — and removes any older
   backup schedule, including the every-30-minutes one).

Check **Admin › Events › Volunteer Email › Email Setup and Delivery › The Backup Workbook**
(`#/admin/volmail/setup`). It reports **Up to date** only when configured, without a reported error or changes
waiting for the workbook's next run; otherwise read the setup, error or waiting message there.

**Who may see it.** Each event tab names members and their email addresses. Keep the workbook in directors@, share it
only with directors by name, and never with "Anyone with the link". The script sends no email and reads no mail.

**If something goes wrong.** A deleted tab or row, or a muddled sheet: run `rebuildFromScratch`. It rewrites every
sign-up, matched by its Sign-Up ID, without making duplicates, and removes nothing you added. To stop the copying, run
`removeBackupTrigger`. Tabs are found by a hidden tag, not by name, so renaming a tab is safe.

**Limits.** The copy is up to a month and about half a minute behind. One run stops itself at 4½ minutes (Google
stops scripts at 6) and the next carries on where it left off. One run a month.

## The five built-in presets, and where they came from

Drawn on 19 October 2026 from the OPS sign-up sheets listed in **OPS: Links Directory**, Vol tab. Only what repeated
across several events came across. No names, no venue-only instructions, no pay claims. "S" is the event's start, "E"
its end.

| Preset | Roles (places) |
|---|---|
| Craft Night | Photographer (1, any part, at least 30 min) · Set Up S−30 to S+15 (5) · Check-In Table S−15 to E (2, any part) · Peer Facilitator S to E (8, any part) |
| Dogs on Call (meet at the Student Mental Health Hub) | Photographer (1) · Set Up S−15 to S+15 (2) · Primary Contact S−15 to E+15 (1, "Authorized employees only.") · Check-In S−15 to E+15 (2, any part) · Peer Facilitator S to E (2, any part) |
| Navigating Housing | Photographer (1) · Food Pickup & Set Up S−30 to S+15 (1) · Set Up S−30 to S+30 (3) · Check-In S−15 to S+30 (2, any part) · Presenter S−15 to S+60 (1, eligibility note) · Panel Moderator S−15 to E+15 (1) · Student Panelist S to E (3) · Helper S−15 to E+30 (2, any part) |
| Tabling / Organization Fair (repeats on each day of a multi-day event; meet at the Student Mental Health Hub) | Set Up S−45 to S (2) · Tabling: Shift 1 S to S+90, Shift 2 S+90 to S+150, Shift 3 and clean-up S+150 to 30 min after the day's end (2 each) |
| Open House / General Event | Photographer (1) · Set Up S−60 to S (4) · Event Helper S to E (Unlimited, any part, at least 30 min) |

"Authorized employees only" and the eligibility notes are words members read; Connect does not check them.

**What was read, and what conflicted.** These are observations of the records as read on October 19, 2026, not
certification that every event date, staffing plan, eligibility note, or signup reflects current approval.

- **Craft Night** — six sheets (Vision Board 2 Sep, Nostalgic 14 Sep, Bedazzling 6 Oct, Planter 14 Oct, Pumpkin 20 Oct,
  Painting 18 Nov). Repeated: the "If you can only come for part of the time…" banner, one photographer, five set-up
  at S−30 to S+15, two check-in, eight or nine facilitators. Left out as event-specific: Bedazzling Expert, Rainbow
  Loom, Perler, Shrinky Dink, Planting I–III, Supply Table, Supply Distribution. *Conflict:* on the 5:30–7:30 events
  the check-in and facilitator rows still read "until 8:00 PM", copied from a longer event. The preset runs them to
  the event's end.
- **Dogs on Call** — 1 Oct, 5 Nov and 3 Dec, 6:30–8:00. Repeated across all three. One 1 Oct check-in of 6:15–7:15
  was one person's own choice, not the pattern. *Conflicts:* the February 2027 file's name says 5 February and its
  cell says 4 February; the February and March 2027 files have headers and no roles.
- **Navigating Housing** — sessions 1 (28 Sep), 2 (7 Oct) and 3 (13 Oct) read; session 4 (10 Nov) not read. The food
  pickup instructions name a venue, so the preset leaves them blank. The presenter's eligibility note named a person;
  the name was dropped. *Conflict:* session 1 started set-up 30 and 60 minutes early (an off-site venue); sessions 2
  and 3 used 15 and 30. The preset follows 2 and 3.
- **Tabling** — the fall Org Fair, 9 and 10 Sep, 4:30–8:00. Set-up 45 minutes early with venue directions
  (generalised). *Conflict:* the event ends at 8:00 and the last shift runs to 8:30 for clean-up; the preset keeps the
  clean-up. **Two places per shift is an assumption**: the sheets did not say.
- **Open House** — the Hub Open House (25 Sep) and the Trick or Treat (28 Oct). The free-form "enter the time(s)
  you'll be there" became a flexible window. Left out: the Dogs on Call helper (event-specific) and a mascot role (a
  joke, with a pay claim). *Conflicts:* the directory gives Trick or Treat as 4:30–6:15 and its sheet says 4:15–6:15;
  that sheet's instructions and notes columns are swapped.

No sheet was changed and no historical sign-up was imported.

## Test evidence

All on fictional people at example.org, on a local copy of the site, 20 October 2026. Nothing was sent.

| What | Command | Result |
|---|---|---|
| The volunteer suite, ten sections | `node ops/suite_volunteer.mjs` | 90 passed, 0 failed |
| The full tier-1 check | `npm run check` | one failure: the code map, because the seven new files are not yet known to git. Every other check passed, every action at every tier of caller among them (2,450) |
| Text coverage | inside the full check | 393, equal to its baseline |
| The backup script against a stand-in Google Sheets, over HTTP to the real backup door | a rig in the session's scratch folder, not in this repo | 46 passed, 0 failed |
| Migration 031 applied, replayed over data, rolled back | a PGlite script in the same scratch folder | clean |
| Share, in a browser | a walk in the same scratch folder | every card and event sheet, three widths, no overflow, no page errors |

**Not tested anywhere:** the email sender running in Google, a real email arriving, the workbook in real Google
Sheets, and anything on the live site.

## His answers, 20 October 2026

1. **No open-count picture** in volunteer emails. The other three email types keep theirs.
2. **The privacy notice names volunteer sign-ups**: section 2.2 says who sees a name on a role, and what directors see.
3. **Volunteer email stays off** until he switches it on, after the sender reports version 2.
4. **Hidden events count towards Recorded Events only when Count hidden events is ticked.** It starts unticked.
5. **The backup workbook belongs to directors@badgersupports.org**, shared only with directors by name.
