Three fixes in the Badger Supports intranet package, all found on 26 August after the Start of
Year push. Work per CLAUDE.md, in the container, and stop at the push as always.

Line numbers below were read off 596750c and they move. Anchor on text. Verify each diagnosis
before you build on it — three of the four are stated precisely enough to be wrong precisely.

────────────────────────────────────────────────────────────────────────────
1 · REMOVE THE START OF YEAR SIDE CARD

The muted card under the five section cards on #/admin. He wants it gone.

  admYearCard()          around app.js:26475 — the renderer
  admYearCard()          around app.js:26252 — the call
  <div class="adm-yearcard" id="adm-yearcard" data-nostamp>   around app.js:26449 — the host
  .adm-yearcard          intranet.css — its rules, including the :empty collapse
  app:admin:ysNudge      "Start of Year: {n} of {total} Areas Remaining" — the only string it drew

Delete all of it, and add the alias row for app:admin:ysNudge in the SAME commit if it is being
retired rather than renamed — key-aliases.js rule 2, and it cannot express a deletion, so record
it in that file's header the way the three Start of Year orphans are recorded.

After this, Start of Year's only presence on the dashboard is its card in Maintenance, with the
shield and the ✨. That is intended. Do not helpfully keep a smaller version of the bar.

────────────────────────────────────────────────────────────────────────────
2 · THE CONTACTS TAB DOWNLOADS EMPTY

Measured in the file he downloaded: Contacts has its nine headers and ZERO rows. So does
Resources — he only noticed one of them. Every other tab has data.

  soyRowsFor("contacts")  reads (DATA.contacts || {}).contacts directly.
  DATA.contacts           is filled ONLY by ensureData("contacts"), and the only two
                          ensureData call sites in the file are for "link-registry".
  the boot payload        fills SRV_CONTACTS, not DATA.contacts — applyServerContacts() copies
                          it across only `if (… && DATA.contacts)`, which is null here.

So going straight to Start of Year after signing in, without opening the Contacts page first,
gives a null and a header-only sheet. Await ensureData("contacts") in soyRowsFor before reading,
and fall back to SRV_CONTACTS. Same audit for every other sheet that reads DATA directly rather
than calling an action — links reads DATA.linkRegistry the same way and only works by luck,
because the boot payload happens to fill that one.

REFUSE RATHER THAN SHIP AN EMPTY SHEET. A tab with headers and no rows is indistinguishable from
an area with nothing in it, and uploading it back would read as "delete everything". If a sheet's
source is unavailable, fail the download by name — the gatherer already has a `failed` list and
already knows how to say so.

────────────────────────────────────────────────────────────────────────────
3 · THE RESOURCES TAB DOWNLOADS EMPTY — a different cause, and the more serious one

  adminResourcesCsv  content.mjs:1788
    const d = body.current || (await kvGet("resources", { items: [] })) || { items: [] };

It reads the kv override store. The SITE displays resources from the published
modules/resources.json whenever kv is empty — the boot payload's own guard says so:
`if (ch.resources && ch.resources.items && ch.resources.items.length)`. So the screen shows 312
resources from the module file while the download reads an empty kv and emits headers only.

**Two sources of truth, and the download reads the one nobody has written to.**

The fix is already a parameter: that action accepts `body.current`. Have soyRowsFor("resources")
send what the client is actually displaying — DATA.modules.resources — so the file matches the
screen. A Netlify function cannot read the static site's data files, which is why the client has
to carry it; the same note is written above search-vocabulary in EXTRA_DATA.

Then check the round trip: uploading that file back must not turn 312 module-file resources into
312 kv creations that then diverge. If it would, say so and stop rather than shipping it.

────────────────────────────────────────────────────────────────────────────
4 · THE BADGER SPILL LINKS SOMETIMES DO NOT APPEAR

Same family as 2, and the reason it is intermittent.

  dpLinkSlot()   around app.js:15152
    if (DATA.linkRegistry || DATA.modules["link-registry"]) return dpLinkList(id, opts);
    ensureData("link-registry").then(function () { dpLinkPaint(id, opts); }, function () {});
    return '<div id="dp-links-' + esc(id) + '"></div>';

When the registry is already loaded it paints synchronously and the links are there. When it is
not, it returns an EMPTY PLACEHOLDER and repaints after a fetch — and **the rejection handler is
an empty function**. A fetch that fails or is slow leaves the placeholder empty forever, with
nothing logged and no retry. That is "sometimes the links aren't showing up".

Worse, when dpLinkPaint does run and finds nothing to show:
    if (card && card.id === "home-spill") card.remove();
it removes the WHOLE SPILL card. So a failed fetch and a genuinely empty registry are the same
outcome on screen, and one of them is a bug.

Make the failure visible and recoverable: do not swallow the rejection, distinguish "the registry
says there are no links" from "the registry could not be read", and never remove a card because a
fetch failed. Retry once before either.

Reproduce it before you fix it — throttle or fail modules/link-registry.json and watch the card
go. A fix for an intermittent fault you have not reproduced is a guess.

────────────────────────────────────────────────────────────────────────────
THE THREAD RUNNING THROUGH 2, 3 AND 4, and worth an observation

Three stores each have TWO possible sources — a kv override and a published module file — with a
`.length` guard choosing between them at boot. Code that reads them sometimes waits and sometimes
does not, and reads sometimes one and sometimes the other. That is one defect class showing up in
three places, and fixing three symptoms without naming it leaves the fourth to be found later.
Look for the others while you are in there: grep for `DATA.modules[` and `DATA.` reads that are
not behind an ensureData, and for every action that reads a kv store the client also has a module
file for.

────────────────────────────────────────────────────────────────────────────
HOW, AND WHERE YOU STOP

One commit per fix, each with its own verify carrying a calibration that goes red on purpose.
Both halves for anything server-side. A check's result is its stdout, never its exit code, and
npm run check needs --browser or it skips the browser tier silently.

Fix 1 is cosmetic and can ship alone. Fixes 2 and 3 mean the Start of Year download is currently
wrong for two of six areas — say plainly in your report whether anyone could have uploaded an
empty sheet back and what that would have done.

Stop at the push. Report at most five numbered things he does next, plain words, no file or
function names, commands in a block underneath, no time estimates.
