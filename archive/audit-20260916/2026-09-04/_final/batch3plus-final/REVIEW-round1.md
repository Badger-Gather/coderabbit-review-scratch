# Adversarial review of the integrated tree — `/home/claude/wr` at `967eaaa`

Everything below was re-driven on this tree. Nothing was fixed. The one deliberate break (item 9)
was reverted in the same step and `git status` is `M MAP.md` and nothing else.

**Where the evidence is.** Every probe is under `/home/claude/wr/out/review/_work/`; its log is the
stdout quoted in each section. Two rigs were used: the folded preview
`/home/claude/wr/preview/Badger_Supports_Intranet_PREVIEW.html` in Chromium, and `ops/dev.mjs` on
ports 8901 (throwaway), 8902 (`--keep`, for the restart tests) and 8903 (the deliberate break).
A **second worktree of the pre-integration tip `a3ca766`** was created at
`out/review/_work/base` and folded, so "differs from its pre-integration behaviour" is a
measurement rather than a reading of the diff. It has been removed again so the repository is left
as it was found; recreate it with
`git worktree add /home/claude/wr/out/review/_work/base a3ca766 --detach` followed by
`python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html` inside it.
Its two walks are preserved as `walk-base.json`.

---

## 1 · Merge damage — **CONFIRMED (no merge damage found), with two pre-existing defects surfaced**

**What I drove.** `out/review/_work/p_walk.mjs`: every one of the 72 addresses in
`gates/routes.json`, at 1280 and 390, signed in as the demo **super** (`director@wisc.edu`) and as
the demo **member** (`volunteer@wisc.edu`) — 292 loads. Then the same walk against the
pre-integration worktree (`p_walk_base.mjs`, 288 loads) and a machine diff of the two
(`walk.json` vs `walk-base.json`).

**What I saw.**

```
walked 72 addresses x 2 widths x 2 principals = 292 loads
console errors: 0 loads
blank outlets: 4          <- all four are my own "(sign-in)" marker row, which measures nothing
member redirected away from 27 addresses (expected — every #/admin/* pane, and #/module/changelog)
```

The base walk: `loads 288  console errors 0`. The diff:

```
base loads 288  new loads 288
differences in landing/painting: 0
addresses whose painted text changed a lot: 0
```

**No address behaves differently from the pre-integration tree.** Zero console errors either side.
`gates/render.mjs` (four widths, R1–R5) is clean in the full run at item 12.

**The one session, driven** (`p_session.mjs`, `p_session2.mjs`, `p_contacts.mjs`):

| | |
|---|---|
| Admin › Announcements ✨ | opens, real `role="progressbar"`, five steps, posts. `ok` |
| Admin › People, tick two rows | the bulk bar rises, says "2 selected", offers actions. `ok` |
| Ctrl-K | opens `#search-ov`, a native `<dialog>` with `open`. `ok` |
| a shoutout Hide → Undo | note leaves at once, Undo restores it, `shoutouts` store still holds it. `ok` |
| the Links pencil → change a row → Save | `lk-msg: "Changes Saved. Linked pages updated."` `ok` |
| **Admin › Contacts → hide one shipped row → Save** | **refused. `ct-msg: "Unable to Save. Complete the description and identification fields for 1 rows, then try again."`** |

The Contacts pane cannot be saved **at all** — pressing "Save the list" on the shipped list with
nothing changed gives the same refusal. Reproduced identically against the `a3ca766` worktree
(`p_contacts_base.mjs`), so it is **not merge damage**; it is a defect this tree carries into the
publish. Detail and file/line in "Defects that block a publish".

Also surfaced by the walk, and also pre-existing (identical on `a3ca766`): seven addresses in
`gates/routes.json` paint a Not Found page, and `gates/render.mjs` calls the walk clean because its
R1 asks only whether `#view` holds visible text.

```
#/links      98 chars  "Page Not Found — The “links” page does not exist…"
#/people     99 chars  "Page Not Found — The “people” page does not exist…"
#/training  101 chars  "Page Not Found — The “training” page does not exist…"
#/module/bizdev · governance · programs-playbook · wellness-practice   28 chars  "Page Not Found"
```

`gates/routes.json`'s own note for the first three says they are "Alias of Home by fall-through" —
they are not; `#/:page` reaches `legacyView` → `renderNotFound`. Non-blocking, listed below.

**Verdict: CONFIRMED** that the three parallel edits to `repo/assets/js/app.js` merged without
damage. Two defects found, neither caused by the merge.

---

## 2 · Lane 6's seam against the ruling — **CONFIRMED, with one DEFECT in the migration**

**What I drove.** `ops/dev.mjs --keep` on 8902.

*Part A* (`p_seam_a.mjs`) — as a super, hide `c2` and change `c3`'s role:

```
the bundle ships 12 contacts: c1 c2 c3 c5 c6 c8 c9 c12 c13 c14 c15 c16
stored override map: {"v":2,"rows":{"c3":{"role":"the Director of Business Development (reviewed)"}},
                      "added":[],"hidden":{"c2":true}}
6 passed, 0 failed
```

Only differences are stored — one row override, one hide, nothing added.

*Part B* (`p_seam_b.mjs`) — I added `c77` to `repo/modules/contacts.json`, re-ran
`node netlify/lib/derive-builtin-lists.mjs`, and restarted the rig **keeping the database**:

```
stored override map now: {"v":2,"rows":{"c3":{…}},"added":[],"hidden":{"c2":true}}
  ok   the stored map is byte-identical to what part A stored — no database change
  ok   the published file now carries the added row c77
what a member is shown: c1 c3 c5 c6 c8 c9 c12 c13 c14 c15 c16 c77
  ok   the ADDED row reaches a member with no database write
  ok   the hidden row c2 stays hidden
  ok   the edited title on c3 holds
6 passed, 0 failed
```

*Links* (`p_seam_links.mjs`) — the same three questions with `adminSetLinkHidden` +
`adminSaveLinks` and a `review-probe-link` row added to `repo/modules/link-registry.json`:
**7 passed, 0 failed**. Both file edits were reverted and `derive-builtin-lists.mjs` re-run.

*The legacy wholesale key* (`p_migrate.mjs`, in-process, own database). For `contacts_list` and
`linkRegistry`: the copy converts to a `v:2` map, the changed row survives as a difference, the
added row survives, the old key is deleted, a second read converts nothing, and the conversion
counts **zero** writes so a member opening a page is not logged. All `ok`.

**The defect.** I seeded the wholesale copy as the pre-3-September code would have left it, and
then asked the question the suite does not ask: what happens to rows the FILE gained *after* that
copy was written?

```
  contacts —
       rows the file gained after the copy: c16 c77
       hidden by the migration:            c16 c77
 FAIL    a row a COMMIT added after the copy still reaches a member
  links —
       rows the file gained after the copy: spill-supporter-overview spill-email-src
       hidden by the migration:            spill-supporter-overview spill-email-src
 FAIL    a row a COMMIT added after the copy still reaches a member
```

`listDiff`'s last line — `netlify/lib/merge.mjs:467`, mirrored in `repo/assets/js/app.js:2925` —
reads "a shipped id the saved list does not carry" as **hidden**. That is right for a SAVE (a
director pressed Remove) and wrong for the MIGRATION at `netlify/actions/content.mjs:336`, where
the list simply predates the row. `netlify/actions/content.mjs:284` states the live database is
expected to be holding a `linkRegistry` wholesale copy ("the Links pencil has been writing one
again since the clean-up"), so on the first read after this deploy every link row added to
`repo/modules/link-registry.json` since the last pencil Save is hidden from members, permanently
and silently — the exact disappearance DATA-002 exists to end.

`gates/parity.mjs`: **clean** (item 12's run).

**Verdict: CONFIRMED for the file-wins seam; DEFECT in the one-time migration.**

---

## 3 · Batch 3's sign-in ceiling against real people — **CONFIRMED**

**What I drove.** `out/review/_work/p_flood.mjs` against `ops/dev.mjs` on 8901, forging
`x-forwarded-for`, starting just after a wall-clock minute boundary so all 61 attempts fall in one
window. Every number and sentence is imported from `netlify/lib/ratelimit.mjs`, never retyped.

```
The sign-in flood ceiling — http://127.0.0.1:8901  (LIMITS.anonPerMinute = 60)
  ok   all 61 attempts landed inside ONE minute window
  ok   attempts 1..59 with the correct password are all accepted
  ok   the 60th correct password still gets in
  ok   the 61th is refused
  ok   …in the ceiling's own sentence
  ok   nothing was refused before the ceiling
  ok   the flooded network is still refused in the same minute
  ok   a DIFFERENT network signs in normally during the refusal
  ok   a caller with no forwarding header at all is not throttled
  ok   after the window the same network signs in again
  ok   the counter restarted at the boundary rather than sliding
11 passed, 0 failed
```

**The judgement, with the arithmetic.** The window is a fixed wall-clock minute (`minuteKey()` is
the ISO string to minutes), so the allowance is 60 `login` calls per network per minute and it
resets on the boundary rather than sliding. `repo/assets/js/app.js:14403` is the only place the
client calls `login`, once per press, and `resume` is not counted — so a room of forty people
signing in at a training session spends **40 of 60** if everyone gets it right first time, leaving
20 spare presses; the refusal arrives only once 21 of those 40 retype something in the same
sixty seconds. That is survivable but not comfortable: a mistyped password, a shared laptop, or a
facilitator saying "everyone sign in now" while half the room fumbles will reach it, and the person
who is refused sees "Too many sign-in attempts from this network. Wait a minute and try again."
For comparison, the fifty-per-network lockout `netlify/lib/auth.mjs:99` tolerates 3.3 failures a
minute, so this ceiling is eighteen times looser and can never be the thing that bites an attacker
first. **60/min is safe for forty people; it is the wrong number for a room of eighty**, and the
fixed window is the mitigation worth knowing about — a burst that straddles a boundary gets two
full allowances, and a refused network is clear again within sixty seconds.

---

## 4 · CSRF absent-header allowance — **CONFIRMED, with the brief's premise NOT REPRODUCED**

**What I drove.** `p_csrf.mjs` and `p_csrf2.mjs` against 8901, with `adminPostAnnouncement` as a
real write.

```
  ok   a WRITE with Sec-Fetch-Site: cross-site is refused 403
  ok   adminPostAnnouncement cross-site is refused 403 and writes nothing
  ok   the same call same-origin succeeds and writes one row
  ok   an Origin that is not this site's is refused
  ok   this site's own Origin is allowed
  ok   a forged Sec-Fetch-Site does not rescue a mismatched Origin
  ok   no headers at all is allowed — this is how every suite calls
  ..   Sec-Fetch-Site: same-site -> 200      Sec-Fetch-Site: none -> 200
```

**The brief expected a READ not to be refused. It is refused, deliberately.**

```
  ..   a READ (me) cross-site  -> 403 {"ok":false,"error":"That did not come from this site…"}
  ..   a READ (me) same-origin -> 200
```

`netlify/functions/api.mjs:166` states the reason — "IT APPLIES TO EVERY ACTION, READS INCLUDED,
and that is a decision rather than an oversight… the day somebody adds a write to a read, the list
is silently wrong." So the code is stricter than the brief's premise, and the premise is what is
wrong. **NOT REPRODUCED**, no defect.

The rig with no headers still passes every suite: item 12's run is clean on all 17 suites,
including `suite_matrix` at 1160 assertions.

**The door a browser CAN send without `Sec-Fetch-Site`: a `<form method=POST>` from an old
browser.** Driven, with `enctype="text/plain"` and a body crafted into valid JSON:

```
  ..   text/plain form POST, with a foreign Origin           -> 403  (refused)
  ..   text/plain form POST, NO Origin and NO Sec-Fetch-Site -> 200
  ok   a headerless text/plain form POST carrying a session cookie DOES write
```

It is covered, in this order: (1) `Sec-Fetch-Site` on every browser since 2019; (2) `Origin`, which
every browser has sent on a cross-origin POST since about 2016 and which this refuses on mismatch;
(3) the session cookie itself — `netlify/lib/auth.mjs:303` sets `HttpOnly; Secure; SameSite=Lax`,
and a cross-site form POST does not carry a Lax cookie, so the request arrives unauthenticated and
every non-public action answers "session ended". (The rig strips `Secure` on purpose,
`ops/dev.mjs:120`, because 127.0.0.1 is not https — the source is unconditional.)
The residual gap is a browser old enough to send **neither** header *and* old enough not to
implement `SameSite` — pre-2016. The code names this limit itself at `api.mjs:157`: "absence is
allowed and that limit is stated rather than hidden." I agree with the trade; it is listed as a
non-blocking note, not a defect.

---

## 5 · PRIV-001 vs the People page and the Wellness PSG card — **CONFIRMED**

**Server** (`p_priv.mjs`, 8901): a roster with hours and PSG slots, one plain member, one
facilitator, one director, all signing in for real.

```
member sees own row:        {…"minHours":"3","maxHours":"8","psg":"Tuesday 6:30","peerFacilitator":"No"…}
member sees a director row: {…"minHours":"","maxHours":"","psg":"","peerFacilitator":"No"…}
member sees a facilitator:  {…"minHours":"","maxHours":"","psg":"Tuesday 6:30","peerFacilitator":"Yes"…}
  ok   the member's own row still carries their OWN hours and PSG slot
  ok   no OTHER person's minHours/maxHours reaches the member
  ok   no OTHER attendee's PSG slot reaches the member
  ok   a facilitator's PSG slot DOES reach the member (the card is built from it)
  ok   the payload's SHAPE is the same for both tiers — blanked, never deleted
  ok   nothing anywhere in the member's boot carries another person's hours
```

(Two lines in that run report FAIL and are my harness, not the code: the People count includes two
people an earlier probe left in the same database, and "a director sees hours for everybody" counts
those two, who have no hours. The director's own rows for the three seeded people read
`["privdir@wisc.edu","6","Thursday 5:00"] ["privfacil@wisc.edu","4","Tuesday 6:30"]
["privmember@wisc.edu","3","Tuesday 6:30"]` — a director sees hours.)

**Client** (`p_priv_ui.mjs`, folded preview, 47-person demo roster):

```
  ..   member: directory rows 47
  ok   member: no other person's hours reach the browser at all
  ok   member: the only other rows carrying a PSG slot are facilitators
  ok   member: the PSG card is not the false empty state
       (PSG card: "Peer Support Groups / Monday 5:00 / Lead Jamie Ashford …")
  ok   member: no console/page error
```

As a super the same two assertions fail by design — hours and every PSG slot are present. That is
the tier split working.

**The People page** is `#/module/people` (4,591 characters, 47 people). `#/people` is the dead
address in item 1's list. Verdict: **CONFIRMED**.

---

## 6 · Export logging vs "reads leave no trace" — **CONFIRMED**

`p_export.mjs`, 8901, with three real people (emails and `608-555-…` phone numbers) on the roster.

```
  ok   10 ordinary reads write no edit-log row at all
       (announcements people boot events adminEdits adminSignins shoutouts links resources me)
  ok   adminRosterExport writes exactly one row   label="The roster, downloaded"      next={"rows":3}
  ok   adminEditsCsv     writes exactly one row   label="The change log, downloaded"  next={"rows":7,"total":7,"filters":{…all empty…}}
  ok   adminEventsCsv    writes exactly one row   next={"rows":0,"weeklyRows":14}
  ok   adminNoticeCsv    writes exactly one row   next={"rows":3,"docId":"legal","version":"2.0"}
  ok   adminTrainingCsv  writes exactly one row   next={"rows":6,"year":2026,"people":3}
  ok   adminSigninsIps   writes exactly one row   next={"rows":71}
  ok   adminSiteBackup   writes exactly one row   next={"kv":7,"prefs":0,"events":0,"people":3,"signins":71,"progress":0,"person_alias":0}
  ok   …each row carries a count           (x7)
  ok   …and no email address or phone number in what the row RECORDS  (x7)
  ok   a refused reveal stores no password in the log
24 passed, 0 failed
```

Two notes for the record. There are **seven** export-flagged actions now, not six: lane 6's
`adminSiteBackup` (`netlify/actions/content.mjs:2441`) declares `_log: { export: true }` too. Its
label is derived — "Site backup" — because it is the one of the seven that is not in
`netlify/lib/editlog.mjs`'s `LABEL` table, so the log does not say what the other six say ("…,
downloaded"). And the only email address anywhere in an export row is the `actor` column, which is
the log doing its job.

---

## 7 · Lane 5a wizards post the same body as the form — **CONFIRMED for what is stored; the bodies are not identical for Add a person**

**Post an announcement** (`p_session2.mjs`). Both routes driven in one browser with identical
entries, and the stored record read back out of the Mock's own row:

```
  ok   the wizard opens with a real progressbar and step 1
  ok   the review step offers Post Announcement
  ok   both routes stored an announcement
  ok   the ✨ and the full form store the same record (type, html, img, by)
  ok   no console error while posting either way
```

Structurally as well: `annPostBody()` (`repo/assets/js/app.js:31312`) has exactly two callers —
the form's submit at 31270 and the wizard's apply at 31516 — so there is one body builder.

**Add a person** (`p_apboth.mjs`). Full form first, then the ✨, same entries:

```
  ok   the full form created the account (dry run, then Apply)
  ok   the ✨ created the account
  ok   the record the ✨ stored and the record the form stored are identical
```

But the **requests are not identical**, and that is a real difference from the brief's wording. The
form posts `adminImportPeople { csv, apply:false }`, paints the import preview, and the person
presses "Apply Changes 1"; the wizard posts `adminImportPeople { csv, apply:true, only:[address] }`
and then `adminResetPassword` (`repo/assets/js/app.js:32524`). Both build the CSV through the same
`oneRowCsv()`, and the stored row is byte-identical — but the wizard mints a starting password and
the form does not, which is stated in `apFinish`'s own comment as the gap it closes. Not a defect;
recorded because "diff the two bodies — they must be identical" is not literally true here.

**Save and resume** (`p_person.mjs`), read through the site's own `BSI.drafts`:

```
  ok   two steps in, the site has stored a draft for this pane   {"type":"post","title":"Draft probe",…}
  ok   the draft survives a page reload
  ok   pressing ✨ again restores it and says so   (the message, and a Discard Draft button)
  ok   finishing clears the draft                  (BSI.drafts.get('announce') === null)
```

---

## 8 · Lane 5b native dialogs — **CONFIRMED**

`p_focus.mjs`, in the open search overlay:

```
dialog state: {"tag":"DIALOG","openProp":true,"openAttr":true,"hide":false,"active":"search-in","focusables":5}
outside: 6 of 40
  tab 5, 11, 17, 28, 34, 40: body  (dialog.open=true)
distinct stops: #search-close  a.search-hit  body  #search-in
```

Every named stop in forty Tabs is inside the dialog. The six `body` readings are Chromium's own
wrap point for a `showModal()` dialog — one step where `document.activeElement` is the body between
cycles — and **no control behind the modal ever took focus**, which is what A11Y-003 replaced the
hand-rolled `trapTab()` to guarantee. Escape closes it (`ok`). The overlay is a real `<dialog>`
with `open` set by `showModal()`.

The walkthrough: `#spot-ov` opens on a first sign-in, `#spot-skip` exists and dismisses it, and
`body[data-tour]` clears — which is exactly the sequence `gates/render.mjs:232-236` performs. That
gate is clean over 72 addresses × 4 widths in item 12's run, so it is still walking rather than
silently blocked by an overlay.

---

## 9 · Lane 4's `suite_matrix` bites — **CONFIRMED**

**The deliberate break.** `netlify/actions/content.mjs:2511`, one word, in the `announcements`
handler: `async run() { boom; return ok({ announcements: await readAnnouncements() }); }`. A fresh
rig on 8903, then `SITE=http://127.0.0.1:8903 node ops/suite_matrix.mjs`:

```
 FAIL  announcements (tier user) threw for a member — the router answered "Something went wrong. Try again."
 FAIL  announcements (tier user) threw for a director — …
 FAIL  announcements (tier user) threw for a director who owns a directorate — …
 FAIL  announcements (tier user) threw for a super admin — …
1156 passed, 4 failed
```

It names the action and each caller. **Reverted immediately** from a copy taken before the edit;
`git status` is `M MAP.md` alone, and item 12's full run was taken after the revert.

**`node ops/audit.mjs --id=rules`** prints a tally:

```
CONTENT  — a rendered string with no copy key, a placeholder in one half only, …
  ok   rules                           92681 ms  1 findings (1 P1, 0 P2)
  92.7 s · 1 clean · 0 with findings · 0 did not run · 0 skipped as broken
1 check ran clean of P0 but printed findings — read the table, not this line: rules (1 findings (1 P1, 0 P2))
```

**`node gates/honest.mjs`**:

```
corpus: 38 checks declared · 85 gate files on disk · 38 calibrations parsed · 60 routes derived ·
        5 route lists compared · 115 router actions read · 1 documents scanned (4 KB) · 1179 KB of source parsed
37 findings (0 P0, 31 P1, 6 P2)
```

**0 P0.** Lane 4's report says 36 findings / 30 P1; this tree has 37 / 31. The extra P1 is an
`H1a` — a check file present on disk and absent from `gates/checks.json`; the two H1a rows in this
run name `gates/_calfp.mjs` and `gates/_calbak.mjs`.

**Why the two former P0s stopped being P0: both were FIXED, neither retired, and in opposite
directions.**

*H6e — the CHECK was wrong and its derivation changed.* `gates/honest.mjs`, dated note above
`readsManifest`:

> "TWO WAYS TO REACH THE ONE MANIFEST, AND BOTH EARN THE SAME CREDIT. **Corrected 3 September
> 2026.** Only the `routelist.mjs` import was recognised, so the gate with the STRONGEST derivation
> in this harness was the one reported as having no enumerable list at all, at P0, on every run:
> gates/render.mjs reads gates/routes.json itself and walks ALL of it… The finding was right about
> the mechanism it looked for and wrong about the sentence it defends, so the DERIVATION is what
> changes — never the finding, and never the file it accused."

*H5 — the CHECK was right and the CALIBRATION changed.* `gates/cal_inplace.mjs`:

> "**H5, 3 September 2026** — gates/honest.mjs reported this file at P0 for exactly this:
> "`baseline` is measured from the clean tree and then only printed — it is never compared", and it
> was right… The comparison is now a DELTA — the tag has to appear on a line the baseline run did
> not print… AND A RED BASELINE IS NOW A FAILURE RATHER THAN A REMARK."

Corroborated by the numbers: `inplace` was 6 P1 in batch 3's baseline and is **clean** in item 12's
run, which is the tree the calibration is now measured against.

---

## 10 · Whole-site backup never carries a password hash — **CONFIRMED**

`p_backup.mjs`, 8901.

```
parts: format takenAt site kv people person_alias prefs progress signins events
counts: {"kv":7,"people":6,"person_alias":0,"prefs":0,"progress":0,"signins":78,"events":0}
  ok   the file carries no pbkdf2
  ok   the file carries no a dollar sign (the crypt/MCF separator)
  ok   the file carries no salt
  ok   the file carries no hash
  ok   the file carries no iterations
  ok   the file carries no any key called password/pass/credential/secret/token
  ok   and it carries no `credentials` array at all
  ok   …while the site does hold accounts that have passwords
```

Then three stores changed — an announcement (`kv`), a preference (`prefs`), a person's name
(`people`, and the edit is asserted to have landed) — and the dry run:

```
{"stores":[{"store":"kv",…,"removed":1,"written":true},
           {"store":"people",…,"changed":1,"written":true},
           {"store":"person_alias",…,"changed":0,…},
           {"store":"prefs",…}]}
  ok   a dry run does not apply
  ok   the dry run lists exactly the three stores that were changed
  ok   the restore applies
  ok   and nothing is left over
  ok   the site is byte-equal to the snapshot after the restore
15 passed, 0 failed
```

---

## 11 · Migration `013_alias_acceptance` — **CONFIRMED**

`p_mig.mjs`, a fresh PGlite, the thirteen migration files applied in `readdirSync().sort()` order —
which is exactly what `netlify/lib/db.mjs:48-53` does on every cold start.

```
  ..   001_init 002_store 003_edits 004_ack 005_alias 006_signin_geo 007_signin_retention
       008_acceptance 009_notice_versions 010_person_area 011_events 012_reset_expiry 013_alias_acceptance
  ok   every migration applies to an empty database
  ok   a SECOND full pass over the same database writes nothing      (full row dump of all 12 tables, compared)
  ok   before the migration runs, readSession's own subquery says the survivor has agreed to nothing
  ok   013 copies the newest acceptance forward under the surviving address
  ok   …so the notice gate now passes for that person
  ok   …and the original row under the absorbed address is untouched
  ok   the copy carries the ORIGINAL facts, not today's
  ok   running every migration AGAIN after the copy writes nothing more
  ok   a survivor who already agreed more recently gains nothing older
9 passed, 0 failed
```

The notice gate is asserted with `readSession`'s own subquery from `netlify/lib/auth.mjs:277-280`,
not a paraphrase of it: `null` before, `"2.0"` after.

---

## 12 · Generated files are current, and the full run — **CONFIRMED, with one documentation defect**

**Refold + rebuild.** `node ops/build_public.mjs` · `python3 repo/scripts/fold_preview.py …` ·
`node netlify/lib/derive-builtin-modules.mjs` · `python3 tools/make_map.py --html`:

```
wrote preview/Badger_Supports_Intranet_PREVIEW.html 10083428 bytes, 81 images, 23 data files, 11 extra scripts, 8 fonts
wrote repo/assets/js/img-manifest.js — 81 path manifest entries
wrote repo/assets/js/copy-index.js — 2120 copy-index entries across 11 routes, 25 route sets, 76618 bytes
wrote repo/modules/resources.json — 0 of 304 resources had `terms` regenerated
derive-builtin-modules: already up to date — skills-guide 40 · competencies 40 · compliance 77 · phishing 21
MAP OK — wrote MAP.md, MAP.html: 444 tracked files, 115 actions, 26 modules, 72 routes, 93 import edges
git status --porcelain →  M MAP.md
```

Nothing but `MAP.md`, as the brief expects.

**But the rebuild list in `docs/BUILD-AND-DEPLOY.md` §3 is now wrong.** It says "Nine things. Six
are committed", and its table and its rebuild commands do not mention
`netlify/lib/builtin-lists.mjs` — a **seventh** committed generated file, added by lane 6
(`netlify/lib/derive-builtin-lists.mjs`). `ops/build_public.mjs` does not regenerate it either;
that file's own header says so ("OWED… ops/build_public.mjs should call this on every build").
Somebody following the document's rebuild would leave it stale, and `gates/drift.mjs` — the gate the
document names as the thing that "fails if the committed copy has gone stale" — covers
`builtin-modules.mjs` and `builtin-notice.mjs` but not this one. `ops/suite_lists.mjs` does catch
it, in `ops/check.mjs`. CLAUDE.md rule 1 says the document "lists every one and the command that
rebuilds it"; it does not.

**`node ops/check.mjs` in `/home/claude/wr`** (run after the item-9 revert, on a tree whose only
difference from `967eaaa` is the regenerated `MAP.md`):

```
everything passed — this is worth a deploy
```


Every gate, beside batch 3's baseline:

| gate | batch 3's report | this run |
|---|---|---|
| `parity` | clean | **clean** |
| `drift` | 16 P1 | **16 P1** |
| `coverage` | 265 P1 | **264 P1** |
| `placeholders` | 2 P1 | **2 P1** |
| `inplace` | 6 P1 | **clean** |
| `portready` | clean | **clean** |
| `security` | clean | **clean** |
| `render` | clean | **clean** |

Two moved, both downward, both explained: `inplace` 6 P1 → clean is lane 4's item 7 (the gate's
findings were what `cal_inplace` had been calibrating against, and both were fixed in the same
commit); `coverage` 265 → 264 is one string that gained a copy key somewhere in the thirty lane
commits. Nothing rose.

The seventeen suites are all `0 failed`, including `every action, every tier of caller — 1160
passed` and `the file against the database, for the three editable lists — 100 passed`. The ten
source checks and the three document checks are clean, `MAP OK — 444 tracked files, 115 actions,
26 modules, matches the tree`, and the publishing build's leak audit is clean over 135 files.

**Note the shape of this.** `ops/check.mjs` says "this is worth a deploy" on a tree whose Contacts
pane cannot be saved and whose list migration hides shipped rows. Neither defect is visible to any
gate: the first is a client-side refusal on a screen no suite drives and no gate presses Save on,
and the second needs a database seeded with a pre-3-September wholesale copy that is one row short
of the current file — a state `ops/suite_lists.mjs` builds but never varies.

---

## Defects that block a publish

**1 · Admin › Contacts cannot be saved at all, so no shipped contact can be hidden or edited.**

*Reproduction* — `out/review/_work/p_contacts.mjs`, folded preview, signed in as
`director@wisc.edu`: open `#/admin/contacts`, change nothing, press "Save the list".

```
Save with no edits -> "Unable to Save. Complete the description and identification fields for 1 rows, then try again."
```

The same after removing a row, and the ✨ ("Add a need step by step") presses this same Save
(`repo/assets/js/app.js:35638`), so it is blocked too. No row is named, so a director cannot find
which one is wrong.

*Cause.* `repo/modules/contacts.json:118-119` ships `c14` with `"need": ""` — the SPILL response
desk, which is rendered from its `label` and `role`. `ctMissing()` at
`repo/assets/js/app.js:35675` requires a `need` on every row, and `#ct-save` at
`repo/assets/js/app.js:35653` refuses the whole save when any row fails it. The **server** does not
agree: `adminSaveContacts` (`netlify/actions/content.mjs:2234`) deliberately keeps a shipped row
with no `need` — "three of them — the SPILL desk's c14, c15 and c16 — carry no `need` at all" — so
the client guard is the only thing refusing, and it never reaches the server.

*Why it blocks.* Lane 6's whole contacts seam ("a shipped row is hidden, never deleted") is
unreachable from the only screen that offers it. Reproduced identically on the pre-integration tip
`a3ca766` (`p_contacts_base.mjs`), so it is not merge damage — but it is shipping.

**2 · The wholesale-list migration hides every row the shipped file gained after the stored copy
was written.**

*Reproduction* — `out/review/_work/p_migrate.mjs`, in-process on its own database. Seed
`linkRegistry` (or `contacts_list`) with a wholesale copy of the shipped list minus its last two
rows — the state a director's pencil left before 3 September — then call the `linkRegistry` route:

```
rows the file gained after the copy: spill-supporter-overview spill-email-src
hidden by the migration:            spill-supporter-overview spill-email-src
```

*Cause.* `netlify/actions/content.mjs:336` migrates with `listDiff(shippedList(kind), rows)`, and
`netlify/lib/merge.mjs:467` (`for (const id of base.keys()) if (!seen.has(id)) hidden[id] = true;`)
treats every shipped id the copy does not carry as deliberately hidden. That reading is correct for
a save and wrong for a migration, where the copy simply predates the row. Mirrored in the Mock at
`repo/assets/js/app.js:2925`.

*Why it blocks.* `netlify/actions/content.mjs:284` says the live database is expected to hold a
`linkRegistry` wholesale copy. The conversion runs once, on whichever member's page load arrives
first after the deploy, writes a `hidden` set into `links_ov`, and deletes the old key — so any
link row added to `repo/modules/link-registry.json` since the last pencil Save disappears from every
member's Links page, permanently, with nothing said. It is the failure DATA-002 was built to end,
reappearing at the moment of the fix.

---

## Defects that do not block

- **`gates/routes.json` lists seven addresses that paint a Not Found page, and `gates/render.mjs`
  reports the walk clean.** `#/links` (98 chars), `#/people` (99), `#/training` (101) render "The
  “X” page does not exist"; `#/module/bizdev`, `#/module/governance`, `#/module/programs-playbook`,
  `#/module/wellness-practice` render "Page Not Found" (28). Reproduce with
  `out/review/_work/p_shortroutes.mjs`. The gate's R1 asks only whether `#view` holds visible text,
  and a 404 has text. `gates/routes.json`'s own notes for the first three still say "Alias of Home
  by fall-through", which the code no longer does — `#/:page` reaches `legacyView` →
  `renderNotFound`. Identical on `a3ca766`, so it is not merge damage.
- **`docs/BUILD-AND-DEPLOY.md` §3 omits `netlify/lib/builtin-lists.mjs`.** Its table says "Nine
  things. Six are committed" and neither the table nor the rebuild block names the seventh
  committed generated file or `node netlify/lib/derive-builtin-lists.mjs`. `gates/drift.mjs` does
  not cover it either (only `builtin-modules.mjs` and `builtin-notice.mjs`); only
  `ops/suite_lists.mjs` does. CLAUDE.md rule 1 promises this document lists every one.
- **"…for 1 rows, then try again."** `repo/assets/js/app.js:35653`, key
  `app:adminContacts:incomplete`. The count is interpolated into a fixed plural, so the sentence a
  director actually meets on the Contacts pane today reads "for 1 rows". CLAUDE.md rule 8.
- **`adminSiteBackup` has no entry in `netlify/lib/editlog.mjs`'s `LABEL` table**, so the seventh
  export logs as the derived "Site backup" while the other six say "…, downloaded". The label's
  stated job (`editlog.mjs:105`) is "to make somebody look", and the whole-site file is the biggest
  copy the site produces.
- **`ops/suite_lists.mjs`'s idempotency assertion is key-order sensitive.**
  `JSON.stringify(again[field]) === JSON.stringify(ov)` compares two jsonb round trips; with more
  than one hidden row Postgres can return the `hidden` object's keys in a different order and the
  assertion fails on nothing. Measured: my own version of that assertion failed for `links` with
  two hidden rows, and the only difference between the two strings was
  `{"spill-supporter-overview":true,"spill-email-src":true}` vs the same pair reversed.
- **The cross-site refusal allows a request that carries neither `Sec-Fetch-Site` nor `Origin`.**
  Stated as a limit in `netlify/functions/api.mjs:157` and covered in practice by `SameSite=Lax`;
  listed so it is a decision on the record rather than a discovery. Driven in item 4.

---

## Claims I could not test and why

- **Anything about the deployed site or the live database.** The commit the brief names as the live
  tip, `b8e835c`, is not an object in this repository, and no network reads of
  `home.badgersupports.org` were made. So "the live database holds a `linkRegistry` wholesale copy"
  is taken from `netlify/actions/content.mjs:284`, not measured; if that copy does not in fact
  exist, blocking defect 2 costs nothing on this deploy and stays a latent one.
- **Whether `013_alias_acceptance` behaves the same on Neon Postgres.** It was applied to PGlite,
  which is what `netlify/lib/db.mjs` uses locally and what every suite runs against. `INSERT …
  SELECT … JOIN LATERAL … WHERE NOT EXISTS` is ordinary SQL, but the platform's own migration runner
  was not exercised.
- **The `adminSiteBackup` restore across a schema change.** `backupRefusal()` refuses a file written
  by "a different version of this site"; I restored a file taken by the same version, so the
  refusal path is unproven here.
- **`gates/ux3.mjs`, `gates/editable.mjs`, `gates/editing.mjs` and the rest of tier 2.** Only
  `--id=rules` was run from `ops/audit.mjs`, per the brief; the tier-2 pass as a whole was not
  re-driven.
- **Whether the two blocking defects are new.** Both were reproduced on the `a3ca766` worktree as
  well as on the integrated tree, so I can say they are not merge damage — but I did not go back
  further than `a3ca766`, so how long they have been true is unknown.
