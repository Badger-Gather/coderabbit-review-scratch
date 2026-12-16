# Connect Form Sync — Apps Script setup

The automated half of the onboarding and application form sync. It reads the EXEC:
Administration workbook's form tabs and pushes each response to Badger Supports Connect
as a dated event. The manual half is in Connect itself (Admin › Form Sync). Both run the
same core; this script only delivers the forms.

## What it reads

- **Onboarding (Form)** — each response becomes an onboarding event. Columns are matched
  by header text (Config.gs › ONBOARDING_HEADERS) to the onboarding string's keys.
- **Applications** — only if the tab exists: applications the workbook tracks outside the
  website. A row whose **Withdrawn** column reads TRUE is sent as a withdrawal. Website
  applications never pass through here; Connect already holds them.

An event's time is the form's own Timestamp, never the sync time. Connect fills blanks
from a form of any age, proposes a change only where the form is genuinely newer than the
Connect value for that field, and files everything else for a person — the script never
overwrites, creates, or decides.

## Setup

1. In the EXEC: Administration workbook: Extensions › Apps Script. Create the project
   "Connect Form Sync" and add the five files: Config.gs, Api.gs, Sync.gs, Menu.gs,
   Install.gs.
2. Project Settings › Script Properties — add:
   - `CONNECT_API_BASE` — `https://home.badgersupports.org`
   - `CONNECT_KEY_ID` — the key id Nicholas issued for this door.
   - `CONNECT_KEY_SECRET` — that key's secret (32+ characters). The matching keyring lives
     in Connect's Netlify environment as `FORM_SYNC_SERVICE_KEYS`:
     `{"<key id>": {"secret": "<secret>"}}`. The secret is set in both places by Nicholas;
     it appears in no file in either repository.
3. Reload the workbook. The **Form Sync** menu appears.
4. Form Sync › **Sync now** — the first run. Check the **Form Sync Status** tab it writes.
5. Form Sync › **Install automatic sync** — adds the form-submit trigger and the
   ten-minute trigger. "Remove automatic sync" takes only this project's triggers out.

## Notes

- A run that cannot reach Connect keeps its events in a pending store and retries on the
  next run; a full re-read of both tabs runs every 24 hours regardless of the high-water
  marks, so an edited mark cannot lose a row quietly.
- Re-sending is harmless: an event's id is its sheet, row and form timestamp, and Connect
  stores each id once.
- The OnboardingString.gs importer is unchanged: it remains the one-off path for a single
  pasted string. This script is the standing path for the workbook's rows.
