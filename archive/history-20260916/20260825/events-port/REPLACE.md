# Events — run one command

Put the `events-port` folder inside the transfer package (beside `repo/` and `netlify/`), open a
terminal there, and run:

```
python3 events-port/port-events.py
```

That is the whole port. It changes six files and stops. **It does not push, does not deploy and
does not touch the network** — publishing is yours, in person, as CLAUDE.md rule 6 requires.

---

## What it does

1. Replaces `repo/assets/js/pages/events.js` with the generated page.
2. Appends the generated styles to `repo/assets/css/components.css`.
3. In `repo/assets/js/app.js` — deletes `adminEvents()`, `adminEventTags()` and
   `adminEventsFile()` (421 lines), adds a six-line pane renderer that mounts the new screen,
   redirects `#/admin/eventsfile` to `#/admin/events`, drops the `eventsfile` pane entry, and adds
   the Mock halves of three new actions.
4. In `netlify/actions/events.mjs` — adds `adminAddEventType`, `adminAddEventRole` and
   `adminSaveWeeklyMeeting`, all tier `admin`, all append-only, and puts the weekly-meeting list in
   the `events` payload.
   *No server action is added for Bulk Add.* `adminEventsCsv`, `adminImportEvents`,
   `eventVersions` and `adminRollbackEvents` all already exist and were already reachable from the
   pane this port deletes. What was missing was a client that called them.
5. Teaches `components.js` and `netlify/lib/evteam.mjs` the eighth team id, `training`.
6. Registers **five Events panes** — `events`, `eventweekly`, `eventtypes`, `eventroles` and
   `eventsfile` (retitled **Bulk Add**) — so `#/admin/section/events` draws them as the site's own
   tool cards, and removes the `#/admin/eventsfile` redirect, since it is a real pane again.
7. Rewrites the workbook's **How to Fill This In** sheet so it says how to add, change and remove
   an event rather than only describing the columns.
8. Publishes `evWorkbookBuild`, `evWorkbookRead`, `evWorkbookToCsv` and `evWorkbookHelp` on
   `window.BSI.host.wb`. They live in `app.js` and stay there — they are a generic `.xlsx`
   writer, not an events thing — but `adminEventsFile()` was their only caller and step 3 deletes
   it. Without this line the Bulk Add card's workbook download would have no builder.

## What protects you

- **It moves off `main` first** onto `events-rebuild`, if you are on `main`.
- **It copies all six files to `.port-backup-events/` before touching anything.**
- **Every edit is asserted before it is made.** If any file is not the shape it expects, it puts
  everything back and exits having changed nothing.
- **Every edited file is re-parsed with `node --check` after the edit.** A syntax error rolls the
  whole thing back.
- **It is idempotent.** Running it twice does what running it once does.
- **It verifies its own work** at the end and names anything that did not take.

To undo:

```
cp -R .port-backup-events/* .
```

**Not `git checkout -- .`.** You have uncommitted work in this tree; that command would take it
with the port. The backup folder puts back exactly the six files the script touched and nothing
else.

---

## If you have already ported once

`repo/assets/js/app.js`, `netlify/actions/events.mjs`, `components.js` and `evteam.mjs` carry a
sentinel from the first port and the script leaves them alone when it sees it. **Two things follow
and both bit me on 19 August:**

1. **A green run does not mean a changed tree.** Every self-check asked *"is the rebuild present"*,
   and on a tree where it already was, eight ticks appeared over a run that changed nothing. The
   checks now also ask *"is THIS build present"* — the Bulk Add card, the colour field, the five
   settings cards, the rebuilt sheet, the workbook on the bridge — and the closing message tells
   you to ask git rather than believing the script.

2. **Overwrite `events.js` and `events.css` before you run it.** Those two are copied in whole,
   every time, with no sentinel — so if the folder holds the previous build, the script faithfully
   re-applies the previous build and `git status` is empty. That is what an unchanged tree after a
   clean run means, every time.

After running, this must not be empty:

```
git status --porcelain -- repo netlify
```

## Then look at it

```
python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html
```

Open that file and click: Events, the month, Weekly Meetings, Add Event, and Admin → Events.

Then, in Admin → Events → Bulk Add: **Download The Workbook**, open it in Excel, and check the
Type column's drop-down lists your event types. Upload the same file back unedited — it must
report *"That file matches the events already on the site."* If it reports changes to a file
nobody edited, stop and tell me: that means the writer and the reader disagree, and no import is
safe until they do not.

## Then the one thing the script cannot do

**The roles migration.** Setup, Teardown, Supplies and Greeter become General Help across every
existing event. It rewrites real records, so it is its own run with a snapshot taken first, and the
order matters — the full spec is `EVENTS-PORT.md` §5. Until it runs, the old ids stay hidden rather
than deleted, and nothing breaks.

---

## Why the port is one command

Nothing that draws a screen touches data. Every write goes through one object, `WRITE`, and every
host lookup through four names. Those are the only things that differ between the approved preview
and the live site, so the code that draws is **identical in both** and the generator can copy it out
byte for byte. `EVENTS-PORT.md` has the reasoning; you do not need it to run the command.

## What the checks found

The generated page was run against the site's own component library and payload shapes before this
was written. That found five things no amount of clicking the preview could have:

- the page read a clock the live payload does not carry, and threw on first paint
- an event's roles are stored as `tags`, not `roles`
- the new team's colour tokens were only in the preview's copy, so the card drew grey
- the shared colour map and the server's closed set had never heard of the eighth team
- arriving at Events straight from Event Settings drew Event Settings again

All five are fixed. The checks that found them ship in this folder.
