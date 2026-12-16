# Sending the Compliance Training email

**No mailbox has been touched.** Nothing was drafted or sent. Pick a route below and you
choose the sending account yourself, so there is no chance of a draft full of real
addresses landing in the wrong inbox.

Publish the two pictures first — until then they arrive as alt text.

## Route A — Apps Script (use this if it sends from a shared account)

1. Sign in to Google as the account the email should come **from**.
2. script.google.com → New project → paste `compliance-email.gs` over the default code.
3. Fill `RECIPIENTS`. Check `SUBJECT` and `FROM_NAME` while you are there.
4. Run `whichMailbox()` first. It prints the account and changes nothing. Confirm it is
   the one you want.
5. Run `createComplianceDraft()`. Approve the permission prompt.
6. Open Gmail as that account. The draft is in Drafts. Read it, then send.

The roster goes in **BCC** with the sending address in To, so nobody sees anyone else's
address and reply-all cannot reach the whole list.

## Route B — copy and paste

1. Open `compliance-email.html` **in Chrome as a real tab**, not in a preview pane. A
   preview pane hands over plain text only and the design does not travel.
2. Cmd-A, Cmd-C.
3. Paste into the Gmail compose window.

## What is in each file

| File | What it is |
|---|---|
| `compliance-email.html` | the email. 6.6 KB, well under Gmail's 102 KB clipping limit |
| `compliance-email.txt` | the plain-text alternative, hand-written. Route A sends it automatically |
| `compliance-email.gs` | the Apps Script for Route A |

## Two things to know before you send

**The font will not be Montserrat for most readers.** Gmail strips `@font-face`, so web
fonts never load. The stack is `'Montserrat','Helvetica Neue',Arial,sans-serif` — readers
who already have Montserrat installed see it, everyone else sees Helvetica or Arial. The
lettering that has to be right is drawn into the two pictures, where it is safe.

**Both pictures loop forever**, which is your 20 August ruling. Stated once and then
dropped: motion running past five seconds with no pause control fails WCAG 2.2 SC 2.2.2,
and an inbox provides no pause control. The play-once builds sit in this folder, so
swapping one file at the same address reverses it without touching the email.

## Checked before delivery

- Shell and both images measure 598px in a real browser. No gutters.
- Every block sets its own `bgcolor` **and** inline `background-color`, so Gmail's dark
  mode inverts them as a unit rather than half-way. 8 of 8 section cells.
- No double quote inside any `style` attribute. One would silently truncate the
  declarations after it, including `color`.
- The button is real text in a padded cell, not a picture.
- No image is wrapped in a link, so nothing that matters disappears when images are off.
- Alt text on both pictures.
- Clipboard payload 6.6 KB against 1.6 KB of plain text, so the styling is travelling.
